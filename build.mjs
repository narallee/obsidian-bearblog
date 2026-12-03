import { build, context } from "esbuild";
import { readFile } from "node:fs/promises";

const bundledPackages = ["@lezer/markdown", "@lezer/common", "@lezer/highlight", "diff"];
const notices = await Promise.all(
  bundledPackages.map(async (name) => {
    const license = await readFile(new URL(`./node_modules/${name}/LICENSE`, import.meta.url), "utf8");
    return `/* ${name}\n${license}\n*/`;
  }),
);
// monkey-around declares ISC in package.json and ships without a separate license file.
notices.push(`/* monkey-around · Copyright PJ Eby · ISC License
Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
*/`);
const pluginLicense = await readFile(new URL("./LICENSE", import.meta.url), "utf8");
const options = {
  entryPoints: ["src/main.ts"],
  outfile: "main.js",
  bundle: true,
  platform: "browser",
  format: "cjs",
  target: "es2020",
  external: ["obsidian"],
  footer: { js: [`/* Bear Blog Publisher\n${pluginLicense}*/`, ...notices].join("\n") },
  logLevel: "info",
  minify: !process.argv.includes("--watch"),
};
if (process.argv.includes("--watch")) {
  await (await context(options)).watch();
} else {
  await build(options);
}
