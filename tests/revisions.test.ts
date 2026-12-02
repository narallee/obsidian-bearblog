import assert from "node:assert/strict";
import test from "node:test";
import { rewriteImages } from "../src/notes.ts";
test("reference images keep their title and use the first link definition", async () => {
  const input = '![alt][p]\n\n[p]: photo.jpg "Photo title"\n[p]: later.jpg';
  const result = await rewriteImages(
    input,
    async (path) => "https://cdn.example/" + path,
  );
  assert.equal(
    result,
    '![alt](https://cdn.example/photo.jpg "Photo title")\n\n[p]: photo.jpg "Photo title"\n[p]: later.jpg',
  );
});

test("import converts referenced website images while preserving titles, external links and examples", async () => {
  const url = "https://media.example/bear.jpg";
  const source =
    "![cover][photo]\n\n[photo]: " +
    url +
    ' "Title"\n\n' +
    "![again](" +
    url +
    ")\n![outside](https://external.example/a.png)\n`![example](" +
    url +
    ")`";
  let saved = 0;
  const body = await rewriteImages(
    source,
    async (path) => {
      if (path !== url) return;
      saved++;
      return "cover%20image.jpg";
    },
    (path) => (path.startsWith("https://") ? path : undefined),
  );
  assert.equal(saved, 1);
  assert.ok(body.includes('![cover](cover%20image.jpg "Title")'));
  assert.ok(body.includes("![again](cover%20image.jpg)"));
  assert.ok(body.includes("![outside](https://external.example/a.png)"));
  assert.ok(body.includes("`![example](" + url + ")`"));
});
