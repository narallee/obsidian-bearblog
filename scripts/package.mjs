import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { zipSync } from "fflate";

const { id, version } = JSON.parse(await readFile("manifest.json", "utf8"));
const folder = join("dist", id);
await mkdir(folder, { recursive: true });

const entries = {};
for (const name of ["main.js", "manifest.json", "styles.css"]) {
  const content = await readFile(name);
  await writeFile(join(folder, name), content);
  entries[id + "/" + name] = content;
}

const archive = join("dist", id + "-" + version + ".zip");
await writeFile(archive, zipSync(entries));
console.log(folder, archive);
