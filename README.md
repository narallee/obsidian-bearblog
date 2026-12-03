# Bear Blog Publisher

English · [简体中文](README.zh-CN.md)

## Connect your blog

[Sign in to Bear Blog](https://bearblog.dev/accounts/login/), select your blog, and open **Settings → API**. Generate a key and copy the **API URL** and **API key**. API access requires an upgraded blog. [API documentation](https://docs.bearblog.dev/api/)

In Obsidian, paste both into **Settings → Bear Blog Publisher** and click **Connect blog**. The default folder uses your subdomain (for example, `example/`), or you can choose your own. The plugin follows the folder if you move or rename it in Obsidian. The key is stored in the Obsidian keychain. You can test the connection or change the key in the plugin settings.

## Import existing posts

Click **Import from Bear Blog** in the plugin settings. The first row shows the home page under your blog’s title. You can select it, individual posts, or a whole section. Each selected item shows its destination. Use **Change** to choose another parent folder, or start the import by right-clicking that folder.

Each post gets a folder for its note and images, such as `example/blog/Ramblings/Ramblings.md`. A section page lives directly in its section, such as `example/recipes/Recipes.md`. Blog images download beside the note by default. Importing a post again uses its existing note.

The home page lives at the blog root, for example `example/example.md`. Edit the body, blog title (`title`), or icon (`favicon`), then click **Update** at the top right of the note to sync your changes. The plugin checks Bear Blog when you open the home note and every five minutes while it stays active. When both versions match, the button reads **Up to date**.

![Selected section page and recipe with their local paths in the import dialog](docs/images/import-tree-en.png)

## Write and publish

Open an existing note, or right-click your blog folder and choose **New post**. When you're ready, click **Publish** at the top right of the note to publish it with its images.

Each blog has its own `Template/Template.md`. Click **Template** in the plugin settings to edit the properties and text that new posts start with, such as default tags or section headings. The template’s `slug` corresponds to `link` in the Bear editor. To pick a time for `published_date`, click its property type icon in Obsidian and select **Date & time**. Leave it blank to let Bear set the time when you publish.

New notes start as local drafts. **Publish** makes a post public immediately and writes its URL and publication time back to the note. Toggling the `publish` property alone does not send anything to Bear.

After you publish or import a post, you can manage it from the top right of the note.

- Click **Update** to bring edits from Bear Blog into your note. If both versions changed, compare the highlights and select the version to use. Select **Local** and click **Update** to publish your note, or select **Bear Blog** and click **Update** to bring the blog version into Obsidian. **Cancel** keeps both copies as they are. If you edited only the note, **Update** publishes those edits. Once the two match, the button reads **Up to date**.
- **Delete** removes the post from Bear Blog after confirmation. Your local note and images stay in the vault. You can also right-click the note and choose **Delete from Bear Blog**.

![An imported recipe with Up to date and Delete at the top right](docs/images/note-actions-en.png)
