import { strings } from "./i18n.ts";
import { isObject, postTextFields } from "./api.ts";
import type { Blog, PostFields } from "./api.ts";

export type Properties = Record<string, unknown>;
export type PublicationTime = { instant: string; local: string };

export function publicationTime(value: unknown, previous?: PublicationTime): PublicationTime | undefined {
  if (typeof value !== "string" || !/(Z|[+-]\d\d:\d\d)$/i.test(value)) return;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return;
  if (previous?.instant === value) return previous;
  // Obsidian recognizes a local time to the minute as an editable datetime property.
  const pad = (n: number) => String(n).padStart(2, "0");
  const local = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return { instant: value, local };
}

const postDefaults = {
  title: null, slug: null, alias: null, canonical_url: null, published_date: null,
  is_page: false, meta_description: null, meta_image: null, lang: null,
  tags: [], discoverable: false, class_name: null,
};
export const writingFields = Object.keys(postDefaults) as (keyof typeof postDefaults)[];
const managedProperties = new Set(["publish", "bear_blog", "bear_uid", "bear_url", "bear_status",
  "bear_last_modified", "bear_media_blog", "bear_media"]);

export function postProperties(local: Properties, title: string, remote?: PostFields, time = publicationTime(remote?.published_date)): Properties {
  const source = remote ?? local;
  const props: Properties = { ...postDefaults, title: title || null, tags: [] };
  for (const key of writingFields) {
    const value = source[key];
    if (value != null && value !== "") props[key] = value;
  }
  if (remote && time) props.published_date = time.local;
  for (const [key, value] of Object.entries(local)) {
    if (!Object.prototype.hasOwnProperty.call(postDefaults, key) && !managedProperties.has(key)) props[key] = value;
  }
  return props;
}

export type HomeFields = { title: string; favicon: string; content: string };
export const homeProperties = ["title", "favicon"] as const;

export function blogHomeFields(blog: Blog): HomeFields {
  return { title: blog.title ?? "", favicon: blog.favicon ?? "", content: blog.content ?? "" };
}

export function noteHomeFields(props: Properties, content: string, website = blogHomeFields({})): HomeFields {
  const fields = { ...website, content };
  for (const key of homeProperties) {
    if (!(key in props)) continue;
    const value = props[key] ?? "";
    if (typeof value !== "string") throw Error(strings.textRequired(key));
    fields[key] = value;
  }
  return fields;
}

function dateWithZone(value: unknown) {
  if (typeof value !== "string") throw new Error(strings.dateWithZone);
  if (/(Z|[+-]\d\d:\d\d)$/i.test(value) && Number.isFinite(Date.parse(value))) return value;

  // Obsidian's native date and time editor stores a local timestamp without an offset.
  const local = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2})(?::(\d{2}))?)?$/.exec(value);
  if (local) {
    const date = new Date(local[1] + "T" + (local[2] ?? "00:00") + ":" + (local[3] ?? "00"));
    if (Number.isFinite(date.getTime()) && date.getDate() === Number(local[1].slice(-2))) return date.toISOString();
  }
  throw new Error(strings.dateWithZone);
}
export function noteFields(
  props: Properties,
  filename: string,
  content: string,
  time?: PublicationTime,
) {
  const title = props.title ?? filename;
  if (typeof title !== "string" || !title.trim() || [...title].length > 200)
    throw new Error(strings.titleLength);
  const result: PostFields & { title: string } = { title, content };
  for (const key of postTextFields) {
    if (!(key in props)) continue;
    if (props[key] == null) result[key] = "";
    else if (typeof props[key] === "string") result[key] = props[key];
    else throw new Error(strings.textRequired(key));
  }
  for (const key of ["is_page", "discoverable"] as const) {
    if (!(key in props)) continue;
    if (typeof props[key] !== "boolean")
      throw new Error(strings.booleanRequired(key));
    result[key] = props[key];
  }
  if ("tags" in props) {
    const tags =
      typeof props.tags === "string" ? [props.tags] : (props.tags ?? []);
    if (!Array.isArray(tags) || !tags.every((tag) => typeof tag === "string"))
      throw new Error(strings.tagsList);
    result.tags = tags;
  }
  if (props.published_date)
    result.published_date = time && time.local === props.published_date ? time.instant : dateWithZone(props.published_date);
  return result;
}
export type UploadedImage = { mtime: number; size: number; url: string };
export function imageCache(value: unknown) {
  const images = new Map<string, UploadedImage>();
  if (!isObject(value)) return images;
  for (const [path, item] of Object.entries(value)) {
    if (
      isObject(item) &&
      typeof item.mtime === "number" &&
      typeof item.size === "number" &&
      typeof item.url === "string"
    ) {
      images.set(path, { mtime: item.mtime, size: item.size, url: item.url });
    }
  }
  return images;
}
export function localImagePath(link: string) {
  if (/^(?:[a-z][\w+.-]*:|\/\/|#)/i.test(link)) return;
  const path = link.replace(/^<|>$/g, "").replace(/\\([() ])/g, "$1");
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

const imageMimes: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  svg: "image/svg+xml",
  webp: "image/webp",
  avif: "image/avif",
  bmp: "image/bmp",
  heic: "image/heic",
  heif: "image/heif",
  tif: "image/tiff",
  tiff: "image/tiff",
  ico: "image/x-icon",
};

export function coverPath(cover: string) {
  return localImagePath(cover.trim().replace(/^!?\[\[([^\]|]+)(?:\|[^\]]*)?\]\]$/, "$1"));
}

export function imageMime(path: string) {
  return imageMimes[path.split(".").pop()?.toLowerCase() ?? ""];
}

export async function publicationRevision(
  fields: ReturnType<typeof noteFields>,
  resolveImage: (path: string) => { path: string; stat: { mtime: number; size: number } } | null,
  previous?: string,
) {
  const content = fields.content ?? "";
  const paths = new Set<string>();
  if (content.includes("![")) {
    const { imageReferences } = await import("./images.ts");
    for (const ref of imageReferences(content)) paths.add(ref.path);
  }
  const cover = fields.meta_image && coverPath(fields.meta_image);
  if (cover) paths.add(cover);
  const images: ([string, number, number] | null)[] = [];
  for (const path of paths) {
    if (!imageMime(path)) continue;
    const image = resolveImage(path);
    images.push(image ? [image.path, image.stat.mtime, image.stat.size] : null);
  }
  const hash = async (body: string) => {
    const bytes = new TextEncoder().encode(JSON.stringify([{ ...fields, content: body }, images]));
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  };
  const lf = content.replace(/\r\n/g, "\n");
  const digest = await hash(lf);
  // Unprefixed revisions could be hashed with either the website's
  // CRLF or the editor's LF. Recognize either saved digest without a reimport.
  if (previous && !previous.includes(":")) {
    if (previous === digest) return previous;
    if (content !== lf && previous === await hash(content)) return previous;
    const crlf = lf.replace(/\n/g, "\r\n");
    if (crlf !== lf && crlf !== content && previous === await hash(crlf)) return previous;
  }
  return "lf:" + digest;
}

export async function rewriteImages(
  content: string,
  upload: (path: string) => Promise<string | undefined>,
  resolvePath = localImagePath,
) {
  if (!content.includes("![")) return content;
  const { imageReferences } = await import("./images.ts");
  const resolved = new Map<string, string | undefined>();
  let output = "",
    end = 0;
  for (const ref of imageReferences(content, resolvePath)) {
    if (!resolved.has(ref.path)) resolved.set(ref.path, await upload(ref.path));
    const url = resolved.get(ref.path);
    if (!url) continue;
    const escaped = url.replace(/\(/g, "%28").replace(/\)/g, "%29");
    output += content.slice(end, ref.from) + ref.replace(escaped);
    end = ref.to;
  }
  return output + content.slice(end);
}
