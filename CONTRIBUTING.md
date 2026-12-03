# Contributing to Bear Blog Publisher

Open pull requests against `develop`. The `main` branch tracks the released plugin.

## Local development

Use Node.js 22.18 or later. From the repository root, run `npm ci` to install dependencies and `npm run dev` to rebuild the plugin as you edit.

To try a change in Obsidian, run `npm run package` and copy the resulting `dist/bear-blog-publisher/` folder into a test vault’s `.obsidian/plugins/` directory. Enable **Bear Blog Publisher** in the community plugin settings. Use a Bear Blog test site for changes that publish or delete posts.

Before opening a pull request, run `npm run check` for type checking, linting, tests, and a production build. Describe how you tested the change. Keep plugin labels in `src/locales/` and update both README editions when the documented steps change.

## Reporting a bug

Include your Obsidian and plugin versions, platform, steps to reproduce, and what you expected to happen. Remove API keys from logs and screenshots before attaching them to an issue.
