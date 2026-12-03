import type { PostSummary } from "./api.ts";
import { strings } from "./i18n.ts";
import { invalidNameCharacter } from "./profiles.ts";

export function noteName(title: string) {
  const clean = Array.from(title, (character) => invalidNameCharacter(character) ? " " : character)
    .join("")
    .trim()
    .replace(/^[. ]+|[. ]+$/g, "");
  return Array.from(clean).slice(0, 80).join("") || strings.untitledPost;
}

export type SitePost = {
  post: PostSummary;
  sections: string[];
  index: boolean;
};
export type SiteGroup = {
  children: Map<string, SiteGroup>;
  entries: SitePost[];
};

function routeParts(post: PostSummary) {
  let path = post.slug;
  if (!path) {
    try { path = new URL(post.url).pathname; }
    catch { path = ""; }
  }
  return path.split("/").filter(Boolean).map(part => {
    try { return decodeURIComponent(part); }
    catch { return part; }
  });
}

export function sitePosts(posts: PostSummary[]): SitePost[] {
  const routes = posts.map(routeParts);
  const parents = new Set<string>();
  for (const parts of routes) {
    for (let depth = 1; depth < parts.length; depth++)
      parents.add(parts.slice(0, depth).join("/"));
  }
  return posts.map((post, i) => {
    const parts = routes[i];
    const route = parts.join("/");
    const index = !!route && (parents.has(route) || (post.is_page === true && parts.length === 1));
    const sections = (index ? parts : parts.slice(0, -1)).map(noteName);
    // The blog template is a reserved vault directory.
    if (sections[0]?.toLowerCase() === "template") sections[0] += " (site)";
    return { post, sections, index };
  });
}

export function siteTree(entries: SitePost[]) {
  const tree: SiteGroup = { children: new Map(), entries: [] };
  for (const entry of entries) {
    let parent = tree;
    for (const section of entry.sections) {
      let child = parent.children.get(section);
      if (!child) {
        child = { children: new Map(), entries: [] };
        parent.children.set(section, child);
      }
      parent = child;
    }
    if (entry.index) parent.entries.unshift(entry);
    else parent.entries.push(entry);
  }
  return tree;
}

export function manuscriptPath(parent: string, title: string, occupied: (path: string) => boolean) {
  const name = noteName(title);
  let folder = parent + "/" + name;
  for (let n = 2; occupied(folder); n++) folder = parent + "/" + name + " (" + n + ")";
  return folder + "/" + folder.slice(folder.lastIndexOf("/") + 1) + ".md";
}

export function sectionSlug(root: string, folder: string, title: string) {
  if (!folder.startsWith(root + "/")) return;
  const parts = [...folder.slice(root.length + 1).split("/"), title].map(part =>
    part.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, ""),
  );
  if (parts.every(Boolean)) return parts.join("/");
}

export function manuscriptSection(root: string, folder: string, basename: string, isPage: boolean) {
  if (!isPage && folder.startsWith(root + "/") && folder.endsWith("/" + basename))
    return folder.slice(0, folder.lastIndexOf("/"));
  return folder;
}

export function siteNotePath(root: string, entry: SitePost, destination: string | undefined,
  occupied: (path: string) => boolean) {
  const section = entry.sections[entry.sections.length - 1];
  const folder = destination ?? [root, ...entry.sections].join("/");
  if (!entry.index) return manuscriptPath(folder, entry.post.title, occupied);
  const parent = destination && destination.split("/").pop() !== section ? folder + "/" + section : folder;
  const stem = parent + "/" + noteName(entry.post.title);
  let path = stem + ".md";
  for (let n = 2; occupied(path); n++) path = stem + " (" + n + ").md";
  return path;
}
