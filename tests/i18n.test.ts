import assert from "node:assert/strict";
import test from "node:test";
import { strings, setLanguage } from "../src/i18n.ts";
import { BearApi } from "../src/api.ts";

test("localizes commands, settings and generated messages using Obsidian locale codes", () => {
  for (const [locale, button, previous] of [
    ["en", "Test connection", "Previous page"],
    ["zh", "测试连接", "上一页"],
    ["zh_CN", "测试连接", "上一页"],
    ["zh-TW", "測試連線", "上一頁"],
    ["zh-Hant-HK", "測試連線", "上一頁"],
    ["fr", "Test connection", "Previous page"],
  ]) {
    setLanguage(locale);
    assert.equal(strings.testConnection, button);
    assert.equal(strings.previousPage, previous);
    for (const label of [strings.importPost, strings.publishCurrent, strings.updateCurrent, strings.deletePublished])
      assert.ok(label.includes("Bear Blog"), label);
    assert.ok(strings.connected("My blog").includes("My blog"));
    assert.ok(strings.paginationLabel(2, 25).includes("25"));
  }
});

test("localizes client-side errors and preserves Bear's response detail", async () => {
  const api = new BearApi("writer", "fixture", async () => ({
    status: 429,
    headers: { "Retry-After": "10" },
    text: '{"error":"service detail"}',
  }));
  for (const [locale, expected] of [
    ["en", "Try again in 10 seconds."],
    ["zh", "请在 10 秒后重试。"],
  ]) {
    setLanguage(locale);
    await assert.rejects(
      api.getBlog(),
      (err: Error) =>
        err.message.includes(expected) &&
        err.message.includes("service detail"),
    );
  }
  setLanguage("en");
});
