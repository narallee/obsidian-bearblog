import { App, requestUrl, TFile } from "obsidian";
import type { BearApi, Post } from "./api";
import { rewriteImages, type UploadedImage } from "./notes";
import { attachmentPath } from "./posts";

const extensions = new Map(
  Object.entries({
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/gif": "gif",
    "image/webp": "webp",
    "image/svg+xml": "svg",
    "image/avif": "avif",
    "image/tiff": "tif",
    "image/bmp": "bmp",
    "image/x-icon": "ico",
    "image/heic": "heic",
    "image/heif": "heif",
  }),
);

export async function importImages(
  app: App,
  api: BearApi,
  post: Pick<Post, "content" | "meta_image">,
  folder: string,
  images?: Record<string, UploadedImage>,
) {
  const cache = new Map(Object.entries(images ?? {}));
  const known = new Map<string, TFile>();
  for (const [path, item] of cache) {
    const file = app.vault.getFileByPath(path);
    if (file && file.stat.mtime === item.mtime && file.stat.size === item.size)
      known.set(item.url, file);
  }
  const media = new Map<string, string>();
  let page: number | null = 1;
  let failed = 0;
  const remoteUrl = (link: string) =>
    /^https:\/\//i.test(link) ? link : undefined;
  const download = async (url: string) => {
    let file = known.get(url);
    if (!file) {
      // Only fetch URLs listed by this blog. Other embeds keep their original URL.
      while (page !== null && !media.has(url)) {
        const result = await api.listMedia(page, "image");
        for (const item of result.media) media.set(item.url, item.name);
        page = result.next_page;
      }
      const name = media.get(url);
      if (!name) return;
      try {
        const response = await requestUrl({ url, throw: false });
        const mime = Object.entries(response.headers).find(
          ([k]) => k.toLowerCase() === "content-type",
        )?.[1];
        const ext = extensions.get(
          mime?.split(";")[0].trim().toLowerCase() ?? "",
        );
        if (response.status !== 200 || !ext) {
          failed++;
          return;
        }
        const path = attachmentPath(app, folder, name, ext);
        file = await app.vault.createBinary(path, response.arrayBuffer);
        known.set(url, file);
        cache.set(path, { mtime: file.stat.mtime, size: file.stat.size, url });
      } catch {
        failed++;
        return;
      }
    }
    const path = file.parent?.path === folder ? file.name : file.path;
    return path.split("/").map(encodeURIComponent).join("/");
  };
  const content = await rewriteImages(post.content, download, remoteUrl);
  const cover = post.meta_image && remoteUrl(post.meta_image);
  const metaImage = cover ? (await download(cover)) ?? cover : post.meta_image;
  return { content, metaImage, images: cache.size ? Object.fromEntries(cache) : undefined, failed };
}
