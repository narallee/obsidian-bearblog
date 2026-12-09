import assert from "node:assert/strict";
import test from "node:test";
import {
  apiEndpoint,
  blogDomain,
  containsPath,
  loadConnections,
  loadHomeLinks,
  overlappingRoots,
  validRoot,
} from "../src/profiles.ts";

test("loads addresses and key references from valid, distinct blog connections", () => {
  const writer = { subdomain: "writer", root: "Blog", secretName: "writer-key" };
  const studio = { subdomain: "studio", root: "Studio", secretName: "studio-key" };
  const loaded = loadConnections([
    { ...writer, apiKey: "private-value" },
    studio,
    { ...writer, root: "Elsewhere" },
    { ...studio, subdomain: "third", root: "blog/Recipes" },
    { ...studio, subdomain: "", root: "Missing domain" },
  ]);
  assert.deepEqual(loaded, [writer, studio].map(profile => ({
    ...profile, postDefaults: { discoverable: false, lang: "" },
  })));
  assert.equal(apiEndpoint(loaded[0].subdomain), "https://bearblog.dev/writer/api/v1/");
  assert.equal(blogDomain("https://bearblog.dev/writer/api/v1/"), "writer");
  assert.equal(blogDomain("https://another.example/writer/api/v1/"), "");
});

import { postProperties } from "../src/notes.ts";
test("new posts use only the discovery and language defaults saved for their blog", () => {
  const [writer, studio] = loadConnections([
    { subdomain: "writer", root: "Blog", secretName: "writer-key",
      postDefaults: { discoverable: true, lang: "pt-BR", tags: ["old"], title: "Old title" } },
    { subdomain: "studio", root: "Studio", secretName: "studio-key",
      postDefaults: { discoverable: "true", lang: null } },
  ]);
  assert.deepEqual(writer.postDefaults, { discoverable: true, lang: "pt-BR" });
  assert.deepEqual(studio.postDefaults, { discoverable: false, lang: "" });
  const draft = postProperties(writer.postDefaults, "A walk");
  assert.equal(draft.title, "A walk");
  assert.equal(draft.discoverable, true);
  assert.equal(draft.lang, "pt-BR");
  assert.deepEqual(draft.tags, []);
});

test("drafts, published posts, and imports expose the same ordered writing properties", () => {
  const keys = ["title", "slug", "alias", "canonical_url", "published_date", "is_page",
    "meta_description", "meta_image", "lang", "tags", "discoverable", "class_name"];
  const draft = postProperties({ title: "My walk", tags: ["travel"], publish: false }, "My walk");
  const published = postProperties({ ...draft, slug: "my-walk", published_date: "2026-12-01",
    bear_uid: "u1", bear_blog: "writer", bear_media: {}, publish: true }, "My walk");
  const imported = postProperties({ ...published, personal: "keep" }, "My walk",
    { title: "My walk", slug: "my-walk", published_date: "2026-12-01", tags: ["travel"] });
  assert.deepEqual(Object.keys(draft), keys);
  assert.deepEqual(Object.keys(published), keys);
  assert.deepEqual(imported, { ...published, personal: "keep" });
  assert.equal(draft.alias, null);
  assert.equal(draft.discoverable, false);
  assert.deepEqual(postProperties({}, "").tags, []);
});

import {
  articleForNote,
  bindPublishedNote,
  loadArticleLinks,
  loadPostMedia,
  moveMediaPaths,
  siteLinkTarget,
} from "../src/library.ts";

test("moving a post folder or renaming a photo keeps the uploaded media for reuse", () => {
  const recipe = { url: "https://media.example/recipe.webp", size: 12, mtime: 20 };
  const cover = { url: "https://media.example/cover.webp", size: 15, mtime: 30 };
  const images = { "Blog/Post/photo.png": recipe, "Blog/Postcard/cover.png": cover };
  moveMediaPaths(images, "Blog/Post", "Archive/Recipe");
  assert.deepEqual(images, { "Archive/Recipe/photo.png": recipe, "Blog/Postcard/cover.png": cover });
  moveMediaPaths(images, "Archive/Recipe/photo.png", "Archive/Recipe/dinner.png");
  assert.deepEqual(images, { "Archive/Recipe/dinner.png": recipe, "Blog/Postcard/cover.png": cover });
});

test("a Bear Blog route opens its registered local post or home page", () => {
  const path = "mechakucha/recipes/炸酱面/炸酱面.md";
  const post = { domain: "cook", published: true, uid: "recipe", path,
    url: "https://cook.example/recipes/%E7%82%B8%E9%85%B1%E9%9D%A2/" };
  const links = [{ ...post, domain: "other", path: "Other/Recipe.md", url: "https://other.example/recipes/炸酱面/" },
    { ...post, uid: "old", deleted: true, path: "Old.md" }, post];
  const homes = [{ domain: "cook", path: "mechakucha/mechakucha.md" }];
  const files = new Set([path, "Elsewhere/My dinner.md", "mechakucha/mechakucha.md", "Notes/local.md"]);
  const resolve = (text: string) => siteLinkTarget(text, "cook", links, homes,
    path => files.has(path) ? path : null, () => undefined);
  assert.deepEqual(resolve("/recipes/炸酱面/"), { file: path, subpath: "" });
  post.path = "Elsewhere/My dinner.md";
  assert.deepEqual(resolve("/recipes/%E7%82%B8%E9%85%B1%E9%9D%A2?print=1#材料"),
    { file: post.path, subpath: "#材料" });
  assert.deepEqual(resolve("/#Recipes"), { file: "mechakucha/mechakucha.md", subpath: "#Recipes" });
  assert.deepEqual(resolve("/missing/"), { url: "https://cook.example/missing/" });
  assert.deepEqual(resolve("/unimported"), { url: "https://cook.example/unimported" });
  assert.deepEqual(resolve("/blog/?q=recipe#posts"), { url: "https://cook.example/blog/?q=recipe#posts" });
  assert.deepEqual(resolve("/feed"), { url: "https://cook.example/feed" });
  files.delete(post.path);
  assert.deepEqual(resolve("/recipes/炸酱面/"), { url: post.url });
  assert.deepEqual(siteLinkTarget("/blog/", "new-blog", links, [], () => null, () => undefined),
    { url: "https://new-blog.bearblog.dev/blog/" });
  for (const text of ["//outside.example/", "/Notes/local", "/Notes/local.md", "local", "#材料"])
    assert.equal(resolve(text), undefined);
});

test("a post imported before website URLs moved out of frontmatter still opens", () => {
  const post = { domain: "cook", published: true, uid: "recipe", path: "Recipes/Dinner.md" };
  const result = siteLinkTarget("/recipes/dinner/", "cook", [post], [], path => path,
    path => path === post.path ? "https://cook.example/recipes/dinner/" : undefined);
  assert.deepEqual(result, { file: post.path, subpath: "" });
});
test("copied notes never inherit the registered source note's publication", () => {
  const owner = {
    domain: "writer",
    uid: "p1",
    path: "My story.md",
    published: true,
  };
  const props = { bear_blog: "writer", bear_uid: "p1", publish: true };
  assert.equal(articleForNote([owner], "My story.md", props, "writer"), owner);
  assert.equal(
    articleForNote([owner], "My copy.md", props, "writer"),
    undefined,
  );
  assert.equal(
    articleForNote([owner], "My story.md", props, "another"),
    undefined,
  );
  assert.equal(
    articleForNote(
      [{ ...owner, deleted: true }],
      "My story.md",
      props,
      "writer",
    ),
    undefined,
  );
});
test("a pending publication stays linked until local metadata has been written", () => {
  const [link] = loadArticleLinks([{
    domain: "writer", uid: "u1", path: "Note.md", published: true, pending: true,
  }]);
  assert.equal(articleForNote([link], "Note.md", {}, "writer"), link);
});

test("private sync state survives reload without putting identity on a copied post", () => {
  const [link] = loadArticleLinks([{ domain: "writer", uid: "one", path: "My walk.md",
    lastModified: "2026-12-01", url: "https://example.com/walk", published: true }]);
  assert.equal(articleForNote([link], "My walk.md", {}, "writer")?.lastModified, "2026-12-01");
  assert.equal(articleForNote([link], "My copy.md", {}, "writer"), undefined);
  assert.equal(articleForNote([{ ...link, deleted: true }], "My walk.md", {}, "writer"), undefined);
  const entry = { domain: "writer", path: "My walk.md",
    images: { "cover.png": { size: 12, mtime: 42, url: "https://example.com/cover.webp" } } };
  assert.deepEqual(loadPostMedia([entry, null]), [entry]);
});

test("writing folders stay inside the vault and cannot overlap", () => {
  const root = "Writing/My Blog";
  assert.ok(validRoot(root));
  assert.ok(!validRoot("../Blog"));
  assert.ok(!validRoot(".obsidian/Blog"));
  for (const char of ['[', ']', '^', '#', String.fromCharCode(0), String.fromCharCode(31)])
    assert.ok(!validRoot("Blog/Bad" + char + "name"));
  assert.ok(validRoot("文章/旅行 🌱"));
  assert.ok(overlappingRoots("Writing", "writing/My Blog"));
  assert.ok(!containsPath("Blog", "Blogging/Note.md"));
});

test("rebinding a moved manuscript updates the existing post and keeps its content baseline", () => {
  const [owner] = loadArticleLinks([{
    domain: "writer", uid: "p1", path: "Blog/Before.md", published: true,
    syncedMtime: 42, syncedRevision: "published-revision",
  }]);
  const links = [owner];
  const props = { bear_blog: "writer", bear_uid: "p1", publish: true };
  const moved = "Blog/After.md";
  assert.equal(bindPublishedNote(links, "writer", "p1", moved), owner);
  assert.equal(links.length, 1);
  assert.equal(owner.syncedRevision, "published-revision");
  assert.equal(owner.syncedMtime, undefined);
  assert.equal(articleForNote(links, moved, props, "writer"), owner);
  assert.equal(articleForNote(links, "Blog/Before.md", props, "writer"), undefined);
});

test("keeps the home note binding across reconnects and reads the earlier profile path", () => {
  const profile = { subdomain: "writer", root: "Blog", homePath: "Blog/Blog.md" };
  const migrated = loadHomeLinks(undefined, [profile]);
  assert.deepEqual(migrated, [{ domain: "writer", path: "Blog/Blog.md" }]);
  const saved = { domain: "writer", path: "Writing/Home.md", remoteRevision: "site", localRevision: "note",
    media: { "Writing/photo.png": { url: "https://example.com/photo.png", mtime: 7, size: 42 } } };
  assert.deepEqual(loadHomeLinks([saved], [profile]), [saved]);
  assert.deepEqual(loadHomeLinks([saved], []), [saved]);
});
