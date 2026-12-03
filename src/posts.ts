import { App, TFile, getFrontMatterInfo, parseYaml } from "obsidian";
import { BearApi, isObject, uploadLimit } from "./api";
import { invalidNameCharacter } from "./profiles";
import { strings } from "./i18n";
import { coverPath, imageCache, imageMime, type noteFields, rewriteImages } from "./notes";
import type { Properties } from "./notes";

export function readNote(text: string) {
  const info = getFrontMatterInfo(text);
  const props: unknown = info.exists ? (parseYaml(info.frontmatter) ?? {}) : {};
  if (!isObject(props)) throw new Error(strings.invalidProperties);
  return { props, content: text.slice(info.contentStart) };
}
export function resolveNoteImage(app: App, file: TFile, path: string) {
  // A downloaded sibling already exists in the vault before the link index catches up.
  const folder = file.parent?.path;
  return app.vault.getFileByPath(folder && folder !== "/" ? folder + "/" + path : path)
    ?? app.metadataCache.getFirstLinkpathDest(path, file.path);
}
export async function preparePublication(
  app: App,
  api: BearApi,
  file: TFile,
  props: Properties,
  fields: ReturnType<typeof noteFields>,
) {
  const content = fields.content ?? "";
  if (!content.trim()) throw new Error(strings.emptyBody);
  // The publish button always makes the article public immediately.
  if (fields.published_date && Date.parse(fields.published_date) > Date.now())
    delete fields.published_date;
  const cache = imageCache(
    (props.bear_media_blog ?? props.bear_blog) === api.subdomain
      ? props.bear_media
      : undefined,
  );
  const upload = async (path: string) => {
    const mime = imageMime(path);
    if (!mime) return;
    const attachment = resolveNoteImage(app, file, path);
    if (!attachment) throw new Error(strings.missingImage(path));
    const { mtime, size } = attachment.stat;
    const cached = cache.get(attachment.path);
    if (cached?.mtime === mtime && cached.size === size) return cached.url;
    if (size > uploadLimit) throw new Error(strings.oversizeImage(path));
    const result = await api.upload(
      attachment.name,
      await app.vault.readBinary(attachment),
      mime,
    );
    cache.set(attachment.path, { mtime, size, url: result.url });
    // Keep successful uploads for a retry if a later attachment or post fails.
    await app.fileManager.processFrontMatter(file, (fm: Properties) => {
      fm.bear_media_blog = api.subdomain;
      fm.bear_media = Object.fromEntries(cache);
    });
    return result.url;
  };
  fields.content = await rewriteImages(content, upload);
  if (fields.meta_image) {
    const path = coverPath(fields.meta_image);
    if (path) fields.meta_image = (await upload(path)) ?? fields.meta_image;
  }
  return { ...fields, publish: true };
}

export function noteName(title: string) {
  const clean = Array.from(title, (character) => invalidNameCharacter(character) ? " " : character)
    .join("")
    .trim()
    .replace(/^[. ]+|[. ]+$/g, "");
  return Array.from(clean).slice(0, 80).join("") || strings.untitledPost;
}

export function notePath(app: App, folder: string, title: string) {
  const name = noteName(title);
  const base = folder ? folder + "/" + name : name;
  let path = base + ".md";
  for (let index = 2; app.vault.getAbstractFileByPath(path); index++)
    path = base + " (" + index + ").md";
  return path;
}

// Only intercept an image-only paste/drop in the connected writing folder.
export function pastedImages(transfer: DataTransfer | null) {
  if (transfer?.getData("text/plain")) return [];
  const files = Array.from(transfer?.files ?? []);
  return files.length &&
    files.every((file) => imageMime(file.name))
    ? files
    : [];
}

export function attachmentPath(
  app: App,
  folder: string,
  name: string,
  extension: string,
) {
  const stem = noteName(name.replace(/\.[a-z0-9]{2,5}$/i, ""));
  const base = folder === "/" ? stem : folder + "/" + stem;
  let path = base + "." + extension;
  for (let i = 2; app.vault.getAbstractFileByPath(path); i++)
    path = base + " (" + i + ")." + extension;
  return path;
}

export async function storeAttachments(app: App, note: TFile, images: File[]) {
  const folder = note.parent?.path;
  if (!folder || folder === "/") return "";
  const links: string[] = [];
  for (const image of images) {
    const ext = image.name.slice(image.name.lastIndexOf(".") + 1).toLowerCase();
    const path = attachmentPath(app, folder, image.name, ext);
    const attachment = await app.vault.createBinary(
      path,
      await image.arrayBuffer(),
    );
    const link = app.fileManager.generateMarkdownLink(attachment, note.path);
    links.push(link.startsWith("!") ? link : "!" + link);
  }
  return links.join("\n");
}
