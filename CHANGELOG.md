# Bear Blog Publisher changelog

## 0.9.0 — 2026-12-27

Requires **Obsidian 1.13.0 or later**.

- Updated the library that highlights differences between a local post and its Bear Blog version, along with the plugin’s build tools.
- The plugin now uses the main Obsidian workspace’s document to refresh post actions when you hide or restore the window.
- Simplified the styling of the language picker and custom language field in **New post defaults**.
- Shortened the English and Simplified Chinese setup guides and placed each screenshot next to the step it illustrates.

[Full changelog](https://github.com/narallee/obsidian-bearblog/compare/0.8.0...0.9.0)

## 0.8.0 — 2026-12-09

Requires **Obsidian 1.13.0 or later**.

- Open **Settings** under each connected blog to choose a default language and whether new posts can appear in the discovery feed. New posts follow the blog’s language and stay out of the discovery feed by default.
- Choose a preset language or enter a custom language code such as `pt-BR`. Each blog saves its own defaults.
- **New post** starts with an empty body and applies the blog’s saved defaults. It no longer reads `Template/Template.md`. If you used that file, move your language and discovery settings to **New post defaults** and add tags to individual posts.
- **View example** replaces **Template** and opens the completed *I like Bears* post.

[Full changelog](https://github.com/narallee/obsidian-bearblog/compare/0.7.0...0.8.0)
