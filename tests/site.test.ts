import assert from "node:assert/strict";
import test from "node:test";
import type { PostSummary } from "../src/api.ts";
import { manuscriptPath, manuscriptSection, sectionSlug, siteNotePath, sitePosts, siteTree } from "../src/site.ts";

function summary(title: string, slug: string, is_page = false): PostSummary {
  return { uid: title, title, publish: true, slug, is_page, url: "https://writer.example/" + slug + "/" };
}
const free = () => false;

test("flat posts, section pages and nested leaves share the same tree and storage layout", () => {
  const entries = sitePosts([summary("Ramblings", "ramblings"), summary("Noodles", "recipes/noodles", true),
    summary("Recipes", "recipes", true), summary("Travel", "notes/travel", true),
    summary("Kyoto", "notes/travel/kyoto")]);
  const tree = siteTree(entries);
  assert.deepEqual(tree.entries.map(e => e.post.title), ["Ramblings"]);
  assert.deepEqual([...tree.children.keys()], ["recipes", "notes"]);
  assert.deepEqual(tree.children.get("recipes")?.entries.map(e => e.post.title), ["Recipes", "Noodles"]);
  assert.deepEqual(entries.map(entry => siteNotePath("Writer", entry, undefined, free)), [
    "Writer/Ramblings/Ramblings.md", "Writer/recipes/Noodles/Noodles.md", "Writer/recipes/Recipes.md",
    "Writer/notes/travel/Travel.md", "Writer/notes/travel/Kyoto/Kyoto.md",
  ]);
});

test("only an explicit section supplies a URL prefix for a new post", () => {
  assert.equal(sectionSlug("Sites/Writer", "Sites/Writer", "Winter Light"), undefined);
  assert.equal(sectionSlug("Sites/Writer", "Sites/Writer/Reading", "Winter Light"), "reading/winter-light");
  assert.equal(sectionSlug("Writer", "Writer/Reading/随笔", "初 雪"), "reading/随笔/初-雪");
  assert.equal(sectionSlug("Writer", "Writer/blog", "A post"), "blog/a-post");
  assert.equal(sectionSlug("Writer", "Writer copy/reading", "My post"), undefined);
  assert.equal(manuscriptSection("Writer", "Writer/reading/Winter Light", "Winter Light", false), "Writer/reading");
  assert.equal(manuscriptSection("Writer", "Writer/reading", "reading", true), "Writer/reading");
  assert.equal(manuscriptSection("Writer", "Writer", "Writer", false), "Writer");
  const [post] = sitePosts([summary("Winter Light", "reading/winter-light")]);
  assert.equal(siteNotePath("Writer", post, undefined, free), "Writer/reading/Winter Light/Winter Light.md");
});

test("a chosen folder is the parent and an index reuses its own section", () => {
  const [entry, index] = sitePosts([summary("Noodles", "recipes/noodles"), summary("Recipes", "recipes", true)]);
  assert.equal(siteNotePath("Writer", entry, "Writer/Favorites", free), "Writer/Favorites/Noodles/Noodles.md");
  assert.equal(siteNotePath("Writer", index, "Writer/recipes", free), "Writer/recipes/Recipes.md");
  assert.equal(siteNotePath("Writer", entry, "Writer", free), "Writer/Noodles/Noodles.md");
  assert.equal(manuscriptPath("Writer/blog", "First", path => path.endsWith("/First")),
    "Writer/blog/First (2)/First (2).md");
});

test("remote path components stay within the blog and outside its template directory", () => {
  const recipe = summary("Soup", "", true);
  recipe.url = "https://writer.example/recipes/%E9%9D%A2/soup/";
  const [entry, template] = sitePosts([recipe, summary("Example", "Template/example")]);
  assert.equal(siteNotePath("Writer", entry, undefined, free), "Writer/recipes/面/Soup/Soup.md");
  assert.equal(siteNotePath("Writer", template, undefined, free), "Writer/Template (site)/Example/Example.md");
  const [odd] = sitePosts([summary("../outside", "../%2Fout")]);
  assert.ok(siteNotePath("Writer", odd, undefined, free).split("/").every(part => part && part !== ".."));
});
