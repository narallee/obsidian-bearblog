import test from "node:test";
import assert from "node:assert/strict";
import { blogHomeFields, noteFields, noteHomeFields, postProperties, publicationRevision, publicationTime, rewriteImages } from "../src/notes.ts";

test("the home status compares the same title, favicon and Markdown as home sync", async () => {
  const remote = blogHomeFields({ title: "Home", favicon: "🌿", content: "Hello\r\nworld", nav: "/posts/" });
  const revision = (fields: typeof remote) => publicationRevision(fields, () => null);
  const baseline = await revision(remote);
  assert.equal(await revision(noteHomeFields({ tags: ["local"] }, "Hello\nworld", remote)), baseline);
  for (const key of ["title", "favicon", "content"] as const) {
    assert.notEqual(await revision({ ...remote, [key]: "" }), baseline);
  }
});

test("note properties only contribute API fields with their original types", () => {
  assert.deepEqual(
    noteFields(
      {
        secret: "private",
        bear_uid: "A",
        is_page: false,
        tags: ["Travel"],
        slug: "abc",
        meta_image: "",
        publish: true,
      },
      "File",
      "Body",
    ),
    {
      title: "File",
      content: "Body",
      is_page: false,
      tags: ["Travel"],
      slug: "abc",
      meta_image: "",
    },
  );
  assert.equal(noteFields({ published_date: "2026-12-01T12:00" }, "File", "").published_date,
    new Date(2026, 11, 1, 12, 0).toISOString());
  assert.throws(() => noteFields({ published_date: "2026-02-30" }, "File", ""));
  assert.throws(() => noteFields({ is_page: "false" }, "File", ""), /is_page/);
});

test("editable local minutes preserve the original Bear Blog instant until the date is edited", () => {
  const instant = new Date(2026, 11, 3, 11, 37, 32, 757).toISOString();
  const time = publicationTime(instant);
  const imported = postProperties({}, "Post", { published_date: instant });
  assert.equal(imported.published_date, "2026-12-03T11:37");
  assert.equal(noteFields(imported, "Post", "Edited body", time).published_date, instant);
  const edited = { ...imported, published_date: "2026-12-03T11:45" };
  assert.equal(noteFields(edited, "Post", "", time).published_date, new Date(2026, 11, 3, 11, 45).toISOString());
  const savedElsewhere = { instant, local: "2026-12-03T03:37" };
  assert.equal(publicationTime(instant, savedElsewhere), savedElsewhere);
  assert.equal(noteFields({ published_date: savedElsewhere.local }, "Post", "", savedElsewhere).published_date, instant);
});

test("image replacement handles wikilinks, inline Markdown, duplicate refs, and literal code", async () => {
  const source =
    "![[海边.jpg|照片]] ![风景](<photos/海 边.png>) ![[海边.jpg]]\n`![[demo.png]]`\n```md\n![[not.png]]\n```\n![](https://example.com/a.jpg)";
  const seen: string[] = [];
  const result = await rewriteImages(source, async (path) => {
    seen.push(path);
    return "https://cdn.example/" + seen.length;
  });
  assert.deepEqual(seen, ["海边.jpg", "photos/海 边.png"]);
  assert.match(result, /!\[照片\]\(https:\/\/cdn.example\/1\)/);
  assert.match(result, /!\[风景\]\(https:\/\/cdn.example\/2\)/);
  assert.match(result, /`!\[\[demo.png\]\]`/);
  assert.match(result, /!\[\[not.png\]\]/);
  assert.match(source, /!\[\[海边.jpg\]\]/);
});

test("publication status follows the outgoing note fields and the images it uses", async () => {
  const photo = { path: "Blog/photo.png", stat: { mtime: 10, size: 128 } };
  const cover = { path: "Blog/cover.jpg", stat: { mtime: 20, size: 256 } };
  const body = "My post\n![[photo.png]]\n`![[example.png]]`";
  const props = { meta_image: "[[cover.jpg]]", tags: ["travel"] };
  const resolveImage = (path: string) => {
    if (path === "photo.png") return photo;
    assert.equal(path, "cover.jpg");
    return cover;
  };
  const revision = (fields = props, text = body, title = "Trip") =>
    publicationRevision(noteFields(fields, title, text), resolveImage);
  const original = await revision();
  const privateEdit = { ...props, bear_last_modified: "changed", private_note: "mine" };
  assert.equal(await revision(privateEdit), original);
  assert.notEqual(await revision(props, body + "!"), original);
  assert.notEqual(await revision(props, body, "Another title"), original);
  assert.notEqual(await revision({ ...props, tags: ["writing"] }), original);
  photo.stat.size++;
  assert.notEqual(await revision(), original);
  photo.stat.size--;
  cover.stat.mtime++;
  assert.notEqual(await revision(), original);
  cover.stat.mtime--;
  assert.equal(await revision(), original);
});

test("an imported CRLF post stays current in the LF editor with a 0.4.0 or newer baseline", async () => {
  const image = { path: "Blog/photo.webp", stat: { mtime: 100, size: 256 } };
  const lf = "First\n\n![photo](photo.webp)";
  const crlf = lf.replaceAll("\n", "\r\n");
  const revision = (text: string, previous?: string) =>
    publicationRevision(noteFields({ title: "Recipe" }, "Recipe", text), () => image, previous);
  const legacy = "20a2fa33a813cb8613d66228be22df748f06ba870bcd482175a5d279ddad31b0";
  const baseline = await revision(crlf);
  assert.equal(await revision(lf), baseline);
  assert.equal(await revision(lf, legacy), legacy);
  assert.notEqual(await revision(lf + "!", legacy), legacy);
  image.stat.mtime++;
  assert.notEqual(await revision(lf, legacy), legacy);
  assert.notEqual(await revision(lf, baseline), baseline);
});
