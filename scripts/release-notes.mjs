import { readFileSync } from "node:fs";
import manifest from "../manifest.json" with { type: "json" };

export function releaseNotes(changelog, version) {
  const entries = changelog.split(/^##[ \t]+/m).slice(1)
    .filter(entry => entry.split(/\s/, 1)[0] === version);
  if (entries.length !== 1) {
    throw new Error(`Expected one heading for ${version} in CHANGELOG.md, found ${entries.length}.`);
  }
  const [, ...lines] = entries[0].split(/\r?\n/);
  const notes = lines.join("\n").trim();
  if (!notes) throw new Error(`The CHANGELOG.md entry for ${version} is empty.`);
  return notes;
}

if (import.meta.main) {
  const tag = process.argv[2];
  if (tag !== manifest.version) {
    throw new Error(`Tag ${tag} does not match manifest.json version ${manifest.version}.`);
  }
  console.log(releaseNotes(readFileSync("CHANGELOG.md", "utf8"), tag));
}
