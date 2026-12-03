import { imageCache, type PublicationTime, type UploadedImage } from "./notes.ts";
import { isObject, webUrl } from "./api.ts";
import { blogHostname, containsPath, type HomeLink } from "./profiles.ts";

export type ArticleLink = {
  domain: string;
  uid: string;
  path: string;
  published: boolean;
  lastModified?: string;
  url?: string;
  syncedMtime?: number;
  syncedRevision?: string;
  publicationTime?: PublicationTime;
  pending?: boolean;
  deleted?: boolean;
};

function websiteRoute(pathname: string) {
  try {
    return decodeURI(pathname).normalize("NFC").replace(/\/$/, "");
  } catch {
    return pathname;
  }
}

export function siteLinkTarget<T>(
  text: string, domain: string, links: ArticleLink[], homes: HomeLink[],
  fileAt: (path: string) => T | null, legacyUrl: (path: string) => unknown,
) {
  const match = /^(\/(?!\/)[^?#\\]*)(?:\?[^#]*)?(#.*)?$/.exec(text);
  if (!match) return;
  const [, pathname, subpath = ""] = match;
  const route = websiteRoute(pathname);
  if (!route) {
    const home = homes.find(home => home.domain === domain);
    const file = home && fileAt(home.path);
    if (file) return { file, subpath };
  }

  let origin: string | undefined;
  for (const link of links) {
    if (link.domain !== domain || !link.published || link.deleted) continue;
    const address = link.url ?? legacyUrl(link.path);
    if (typeof address !== "string") continue;
    let url: URL;
    try { url = webUrl(address); } catch { continue; }
    origin ??= url.origin;
    if (websiteRoute(url.pathname) !== route) continue;
    const file = fileAt(link.path);
    if (file) return { file, subpath };
    return { url: new URL(url.origin + text).href };
  }

  // Keep explicit vault files and existing extensionless note links in Obsidian.
  if (!pathname.endsWith("/") && route !== "/blog" && route !== "/feed" &&
      (/\.[^/]+$/.test(pathname) || fileAt(route.slice(1) + ".md"))) return;
  return { url: new URL((origin ?? "https://" + blogHostname(domain)) + text).href };
}

export function loadArticleLinks(value: unknown): ArticleLink[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (
      !isObject(item) ||
      typeof item.domain !== "string" ||
      typeof item.uid !== "string" ||
      typeof item.path !== "string" ||
      typeof item.published !== "boolean"
    )
      return [];
    return [
      {
        domain: item.domain,
        uid: item.uid,
        path: item.path,
        published: item.published,
        lastModified: typeof item.lastModified === "string" ? item.lastModified : undefined,
        url: typeof item.url === "string" ? item.url : undefined,
        syncedMtime:
          typeof item.syncedMtime === "number" ? item.syncedMtime : undefined,
        syncedRevision: typeof item.syncedRevision === "string" ? item.syncedRevision : undefined,
        publicationTime: isObject(item.publicationTime) && typeof item.publicationTime.instant === "string" &&
          typeof item.publicationTime.local === "string" ? { instant: item.publicationTime.instant, local: item.publicationTime.local } : undefined,
        pending: item.pending === true,
        deleted: item.deleted === true,
      },
    ];
  });
}

export function bindPublishedNote(
  links: ArticleLink[],
  domain: string,
  uid: string,
  path: string,
): ArticleLink {
  const entry = links.find((link) => link.domain === domain && link.uid === uid);
  if (!entry) {
    const created = { domain, uid, path, published: true };
    links.push(created);
    return created;
  }
  // A saved timestamp belongs to the previous file. A publication digest can still
  // be compared with the content of a moved manuscript.
  if (entry.path !== path || !entry.published) entry.syncedMtime = undefined;
  if (!entry.published || entry.deleted) entry.syncedRevision = undefined;
  Object.assign(entry, { path, published: true, pending: false, deleted: false });
  return entry;
}

export function articleForNote(
  links: ArticleLink[],
  path: string,
  props: Record<string, unknown>,
  domain: string,
): ArticleLink | undefined {
  const registered = links.find(l => !l.deleted && l.domain === domain && l.path === path);
  if (registered) return registered;
  if (
    props.bear_blog !== domain ||
    typeof props.bear_uid !== "string" ||
    !props.bear_uid
  )
    return;
  const link = links.find(
    (l) => l.domain === domain && l.uid === props.bear_uid,
  );
  if (link) return !link.deleted && link.path === path ? link : undefined;
  return {
    domain,
    uid: props.bear_uid,
    path,
    published:
      props.bear_status === "published" ||
      props.bear_status === "scheduled" ||
      props.publish === true,
  };
}

export type PostMedia = { domain: string; path: string; images: Record<string, UploadedImage> };

export function moveMediaPaths(images: Record<string, UploadedImage>, oldPath: string, newPath: string) {
  let changed = false;
  for (const path of Object.keys(images)) {
    if (!containsPath(oldPath, path)) continue;
    images[newPath + path.slice(oldPath.length)] = images[path];
    delete images[path];
    changed = true;
  }
  return changed;
}

export function loadPostMedia(value: unknown): PostMedia[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry: unknown) => {
    if (!isObject(entry) || typeof entry.domain !== "string" || typeof entry.path !== "string") return [];
    return [{ domain: entry.domain, path: entry.path, images: Object.fromEntries(imageCache(entry.images)) }];
  });
}
