# Bear Blog Publisher

## Development

Work on `develop` and target it with pull requests. `main` tracks the released plugin. Keep the current version during routine development.

Run `npm run check` before delivery. It runs TypeScript, the Obsidian ESLint rules, the tests, and the production build. For a local installation, run `npm run package`, which runs the same checks and writes the plugin folder and ZIP to `dist/`. See [CONTRIBUTING.md](CONTRIBUTING.md) for test vault setup.

## Language

Use English for identifiers, comments, tests, commit messages, and `README.md`. When documented steps change, update `README.zh-CN.md` as well. Keep the language links between the two editions.

Use **Bear Blog Publisher** for the plugin and **Bear Blog** for the blogging service in every language. Refer to posts as **post** in English and **文章** in Chinese, including local Markdown posts. Use **home page** and **section page** for those page types. Keep plugin UI strings in `src/locales/` for English, Simplified Chinese, and Traditional Chinese. Follow Obsidian’s configured language and fall back to English. Keep Bear Blog API fields, Obsidian command IDs, and frontmatter keys identical across locales.

## Releases

When a release is requested, prepare it on `develop`.

1. Update [CHANGELOG.md](CHANGELOG.md) first. Write exactly one nonempty section for the new version under a heading like `## 0.9.0 — 2026-12-27`. GitHub Actions uses this section as the GitHub Release notes.
2. Update `manifest.json` and the npm package version together, including the lockfile. Preview the notes with `node scripts/release-notes.mjs <version>` using the exact version in `manifest.json`. Fix any missing, empty, or duplicate entry before tagging.
3. Run `npm run check`. Include the changelog and version updates in the tested commit, promote it to `main`, and tag it with the exact version in `manifest.json`.

Pushing the tag triggers the [release workflow](.github/workflows/release.yml). GitHub Actions builds the plugin, then attests and publishes `main.js`, `manifest.json`, and `styles.css`. Keep the ZIP for local installation.
