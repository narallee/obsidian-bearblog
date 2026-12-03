import { build, context } from "esbuild";
import { readFile } from "node:fs/promises";

const bundledPackages = ["@lezer/markdown", "@lezer/common", "@lezer/highlight", "diff"];
const notices = await Promise.all(
  bundledPackages.map(async (name) => {
    const license = await readFile(new URL(`./node_modules/${name}/LICENSE`, import.meta.url), "utf8");
    return `/* ${name}\n${license}\n*/`;
  }),
);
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
