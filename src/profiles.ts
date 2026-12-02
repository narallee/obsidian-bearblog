import { isObject } from "./api.ts";

export type BlogProfile = {
  subdomain: string;
  secretName: string;
  root: string;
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
    blogs.push({ subdomain, root, secretName });
  }
  return blogs;
}

export const postTemplate = [
  "---",
  "title:",
  "slug:",
  "alias:",
  "tags: []",
  "is_page: false",
  "discoverable: false",
  "lang:",
  "published_date:",
  "canonical_url:",
  "meta_description:",
  "meta_image:",
  "class_name:",
  "publish: false",
  "---",
  "",
  "",
].join("\n");
