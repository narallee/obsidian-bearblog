# Contributing to Bear Blog Publisher

Open pull requests against `develop`. The `main` branch tracks the released plugin.

## Local development

Use Node.js 22.18 or later. From the repository root, run `npm ci` to install dependencies and `npm run dev` to rebuild the plugin as you edit.

To try a change in Obsidian, run `npm run package` and copy the resulting `dist/bear-blog-publisher/` folder into a test vault’s `.obsidian/plugins/` directory. Enable **Bear Blog Publisher** in the community plugin settings. Use a Bear Blog test site for changes that publish or delete posts.

Before opening a pull request, run `npm run check` for type checking, linting, tests, and a production build. Describe how you tested the change. Keep plugin labels in `src/locales/` and update both README editions when the documented steps change.

## Release notes

Add a section to [CHANGELOG.md](CHANGELOG.md) when you bump the plugin version. Use a heading such as `## 0.9.0 — 2026-12-27`. Preview the body with `node scripts/release-notes.mjs 0.9.0`, using the version in `manifest.json`.

The release workflow copies the text below that heading up to the next level-two heading. A missing, empty, or duplicate entry stops the release. Rerunning the workflow replaces the GitHub Release notes with the entry from the tagged commit.

## Reporting a bug

Include your Obsidian and plugin versions, platform, steps to reproduce, and what you expected to happen. Remove API keys from logs and screenshots before attaching them to an issue.
