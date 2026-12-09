import { isObject } from "./api.ts";
import { imageCache, type UploadedImage } from "./notes.ts";

export const defaultPostSettings = { discoverable: false, lang: "" };

export type BlogProfile = {
  subdomain: string;
  secretName: string;
  root: string;
  postDefaults: typeof defaultPostSettings;
};
export const domainPattern = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
export function invalidNameCharacter(character: string) {
  return character.charCodeAt(0) < 32 || '\\/:*?"<>|#[]^'.includes(character);
}

export function validFolder(name: string) {
  return !!name && !Array.from(name).some(invalidNameCharacter) && !/^[. ]|[. ]$/.test(name);
}

export function validRoot(path: string) {
  return path.split("/").every(validFolder);
}

export function containsPath(root: string, path: string) {
  return path === root || path.startsWith(root + "/");
}

export function overlappingRoots(first: string, second: string) {
  const left = first.toLowerCase(),
    right = second.toLowerCase();
  return containsPath(left, right) || containsPath(right, left);
}

export function blogDomain(input: string) {
  const value = input.trim().toLowerCase();
  if (domainPattern.test(value)) return value;
  const domain = /^https:\/\/bearblog\.dev\/([a-z0-9-]+)\/api\/v1\/?$/.exec(
    value,
  )?.[1];
  return domain && domainPattern.test(domain) ? domain : "";
}
export function blogHostname(subdomain: string) {
  return subdomain + ".bearblog.dev";
}
export function apiEndpoint(domain: string) {
  return `https://bearblog.dev/${domain}/api/v1/`;
}

export function loadConnections(value: unknown): BlogProfile[] {
  if (!Array.isArray(value)) return [];
  const blogs: BlogProfile[] = [];
  for (const row of value) {
    if (
      !isObject(row) ||
      typeof row.subdomain !== "string" ||
      !domainPattern.test(row.subdomain) ||
      typeof row.secretName !== "string" ||
      !row.secretName ||
      typeof row.root !== "string" ||
      !validRoot(row.root)
    )
      continue;
    const { subdomain, root, secretName } = row;
    if (blogs.some((blog) =>
      blog.subdomain === subdomain || overlappingRoots(blog.root, root),
    ))
      continue;
    const defaults = isObject(row.postDefaults) ? row.postDefaults : {};
    const postDefaults = {
      discoverable: typeof defaults.discoverable === "boolean" ? defaults.discoverable : defaultPostSettings.discoverable,
      lang: typeof defaults.lang === "string" ? defaults.lang : defaultPostSettings.lang,
    };
    blogs.push({ subdomain, root, secretName, postDefaults });
  }
  return blogs;
}

export type HomeLink = {
  domain: string;
  path: string;
  remoteRevision?: string;
  localRevision?: string;
  media?: Record<string, UploadedImage>;
};

export function loadHomeLinks(value: unknown, profiles: unknown): HomeLink[] {
  const links: HomeLink[] = [];
  if (Array.isArray(value)) {
    for (const item of value) {
      if (!isObject(item) || typeof item.domain !== "string" || typeof item.path !== "string") continue;
      links.push({
        domain: item.domain, path: item.path,
        remoteRevision: typeof item.remoteRevision === "string" ? item.remoteRevision : undefined,
        localRevision: typeof item.localRevision === "string" ? item.localRevision : undefined,
        media: item.media ? Object.fromEntries(imageCache(item.media)) : undefined,
      });
    }
  }
  // Earlier development builds stored the home path on the connection.
  if (Array.isArray(profiles)) {
    for (const profile of profiles) {
      if (isObject(profile) && typeof profile.homePath === "string" && typeof profile.subdomain === "string" &&
          !links.some(link => link.domain === profile.subdomain))
        links.push({ domain: profile.subdomain, path: profile.homePath });
    }
  }
  return links;
}
