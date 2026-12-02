Use English for source identifiers, comments, tests, commit messages, and the default README. Keep localized UI text in `src/locales/`. Keep the Simplified Chinese README in `README.zh-CN.md` and link both editions to each other.

Use Obsidian’s configured language for plugin-owned UI, and English for unsupported languages. Keep API fields, command IDs, and note metadata keys stable across languages.

Run `npm run check` before delivery.

Develop on `develop`. Keep `main` for stable release code. Keep the development version at `0.1.0` until a release is requested.

Run `npm run package` to build the installable folder and its ZIP under `dist/`. The ZIP is for local installation. The tag workflow builds, attests, and publishes only `main.js`, `manifest.json`, and `styles.css` to GitHub Releases.
