# Bear Blog Publisher

English · [简体中文](README.zh-CN.md)

## Connect to Bear Blog

[Sign in to Bear Blog](https://bearblog.dev/accounts/login/), choose the subdomain you want to connect, and open **Settings → API**. Generate a key and copy the **API URL** and **API key**. API access requires a Bear Blog upgrade. [API documentation](https://docs.bearblog.dev/api/)

In Obsidian, paste both into **Settings → Bear Blog Publisher** and click **Connect to Bear Blog**. The post folder defaults to your subdomain (for example, `example/`), or you can choose your own. If you move or rename the folder in Obsidian, the plugin follows it. Your key is stored in the Obsidian keychain. You can test the connection or change the key in the plugin settings.

## Import existing posts

Click **Import from Bear Blog** in the plugin settings. The first row shows your home page with its original title. Select the home page, individual posts, or a whole section to see where each will be saved. Click **Change** to choose another folder, or start the import by right-clicking that folder.

Each post gets a folder for its Markdown file and images, such as `example/blog/Ramblings/Ramblings.md`. A section page lives directly in its section, such as `example/reading/Reading.md`. Images download beside the Markdown file by default. Importing a post again uses the existing file.

The home page lives at the root of the post folder, for example `example/example.md`. Edit the body, title (`title`), or icon (`favicon`), then click **Update** at the top right. The plugin checks Bear Blog when you open the home page and every five minutes while it stays active. When both versions match, the button reads **Up to date**.

![Selected posts and their local paths in the import dialog](docs/images/import-tree-en.png)

## Write and publish

Open a Markdown file, or right-click your post folder and choose **New post**. Click **Publish** at the top right to publish the post and its images to Bear Blog.

Each connection has its own `Template/Template.md`. Click **Template** in the plugin settings to edit the default properties and text for new posts, such as tags or section headings. The template’s `slug` corresponds to `link` in the Bear Blog editor. To choose a time for `published_date`, click its property type icon in Obsidian and select **Date & time**. Leave it blank to use the time you publish.

New posts start as local drafts. Clicking **Publish** makes the post public and saves its URL and publication time to the file. Changing the `publish` property alone does not publish the post.

- **Update** publishes local edits to Bear Blog or brings Bear Blog edits into the local post. If both versions changed, compare the highlights, choose **Local** or **Bear Blog**, then click **Update** to use that version. **Cancel** keeps both versions. When they match, the button reads **Up to date**.
- **Delete** removes the post from Bear Blog after confirmation. Your local post and its attachments stay in Obsidian. You can also right-click the local post and choose **Delete from Bear Blog**.

![An imported post with Up to date and Delete at the top right](docs/images/note-actions-en.png)
