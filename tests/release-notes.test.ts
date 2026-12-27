import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import manifest from "../manifest.json" with { type: "json" };
import { releaseNotes } from "../scripts/release-notes.mjs";

test("release notes match the exact version and preserve the Markdown body", () => {
  const notes = "### Changes\n\n- Fixed **Publish**.\n\n[Full changelog](https://example.com)";
  const changelog = [
    "# Changelog", "## 0.9.10 — 2026-12-28", "Later release",
    "## 0.9.1 — 2026-12-27", notes, "## 0.9.0", "Earlier release",
  ].join("\n\n");
  assert.equal(releaseNotes(changelog, "0.9.1"), notes);
  assert.equal(releaseNotes(changelog, "0.9.0"), "Earlier release");
});

test("missing, duplicate, or empty release notes stop publication", () => {
  assert.throws(() => releaseNotes("## 0.9.10\nOther release", "0.9.1"), /found 0/);
  assert.throws(() => releaseNotes("## 0.9.1\nA\n## 0.9.1\nB", "0.9.1"), /found 2/);
  assert.throws(() => releaseNotes("## 0.9.1 — 2026-12-27\r\n \r\n## 0.9.0\r\nOld", "0.9.1"), /empty/);
});

test("the release command requires notes for the manifest version and rejects a different tag", () => {
  const prepare = (tag: string) => execFileSync(process.execPath, ["scripts/release-notes.mjs", tag], {
    encoding: "utf8",
    stdio: "pipe",
  });
  assert.ok(prepare(manifest.version).trim());
  assert.throws(() => prepare(`v${manifest.version}`), /does not match manifest.json/);
});
