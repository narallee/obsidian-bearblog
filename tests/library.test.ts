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
  assert.deepEqual(loaded, [writer, studio]);
  assert.equal(apiEndpoint(loaded[0].subdomain), "https://bearblog.dev/writer/api/v1/");
  assert.equal(blogDomain("https://bearblog.dev/writer/api/v1/"), "writer");
  assert.equal(blogDomain("https://another.example/writer/api/v1/"), "");
});

import { postProperties } from "../src/notes.ts";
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
} from "../src/library.ts";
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
