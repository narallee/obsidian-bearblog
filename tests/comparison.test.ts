import assert from "node:assert/strict";
import test from "node:test";
import { compareText } from "../src/comparison.ts";

test("a Chinese replacement highlights the individual characters on each side", () => {
  const result = compareText("周五发布。\r\n下周见。", "周六发布。\n下周见。");
  assert.equal(result.local[0].change, "removed");
  assert.equal(result.website[0].change, "added");
  assert.deepEqual(result.local[0].parts.filter(p => p.highlight).map(p => p.text), ["五"]);
  assert.deepEqual(result.website[0].parts.filter(p => p.highlight).map(p => p.text), ["六"]);
  assert.deepEqual(result.local[1], { parts: [{ text: "下周见。" }] });
});

test("both views retain the complete Markdown, including blank and unpaired lines", () => {
  const examples = [
    ["old\n\nhello 🌿\n", "new\n\nhello 🍂\nadded"],
    ["", "first line\n\nlast line"],
    ["a\nb", ""],
    ["same\n", "same\n"],
    ["<img>\n" + "a".repeat(500), "<script>\n" + "b".repeat(500)],
    [Array(300).fill("old").join("\n"), Array(300).fill("new").join("\n")],
  ];
  for (const [local, website] of examples) {
    const result = compareText(local, website);
    for (const side of ["local", "website"] as const) {
      assert.equal(result[side].map(b => b.parts.map(p => p.text).join("")).join("\n"),
        side === "local" ? local : website);
    }
  }
});
