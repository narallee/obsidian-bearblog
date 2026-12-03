# Bear Blog Publisher

English · [简体中文](README.zh-CN.md)

## Connect to Bear Blog

[Sign in to Bear Blog](https://bearblog.dev/accounts/login/), choose the subdomain you want to connect, and open **Settings → API**. Generate a key and copy the **API URL** and **API key**. API access requires a Bear Blog upgrade. [API documentation](https://docs.bearblog.dev/api/)

In Obsidian, paste both into **Settings → Bear Blog Publisher** and click **Connect to Bear Blog**. The post folder defaults to your subdomain (for example, `example/`), or you can choose your own. If you move or rename the folder in Obsidian, the plugin follows it. Your key is stored in the Obsidian keychain. You can test the connection or change the key in the plugin settings.

## Import existing posts

Click **Import from Bear Blog** in the plugin settings. The first row shows your home page with its original title. Select the home page, individual posts, or a whole section to see where each will be saved. Click **Change** to choose another folder, or start the import by right-clicking that folder.

The default import location follows the post’s URL. A post at `/ramblings/` goes into `example/Ramblings/Ramblings.md`. A post at `/reading/winter-light/` goes into `example/reading/Winter Light/Winter Light.md`. A section page lives directly in its section, such as `example/reading/Reading.md`. Images download beside the Markdown file by default. Importing a post again uses its existing file.

The home page lives at the root of the post folder, for example `example/example.md`. Edit the body, title (`title`), or icon (`favicon`), then click **Update** at the top right. The plugin checks Bear Blog when you open the home page and every five minutes while it stays active. When both versions match, the button reads **Up to date**.

![Selected posts and their local paths in the import dialog](docs/images/import-tree-en.png)

## Write and publish

Open a Markdown file, or right-click your post folder and choose **New post**. Click **Publish** at the top right to publish the post and its images to Bear Blog.

Click **Template** in settings to import and open the completed *I like Bears* example at `Template/I like Bears.md`. Clicking **Template** again opens the same file. **New post** starts a separate draft with the title you enter. New, published, and imported posts show the same properties in the same order, including empty fields.

The editor shows the post title and body by default. Choose **⋯ → Show post properties** to edit the properties in Live Preview with Obsidian’s property display set to **Visible**. Source mode always shows the YAML. The template displays its example properties.

`slug` corresponds to `link` in the Bear Blog editor. For a new post at the root, leave it blank to let Bear Blog generate the URL. Creating *Winter Light* inside `reading/` prefills `reading/winter-light`, which you can edit before publishing. **Publish** makes the post public and fills in the final slug and publication time. To update the same posts on another device, sync the plugin settings alongside your posts.

- **Update** publishes local edits to Bear Blog or brings Bear Blog edits into the local post. If both versions changed, compare the highlights, choose **Local** or **Bear Blog**, then click **Update** to use that version. **Cancel** keeps both versions. When they match, the button reads **Up to date**.
- **Delete** removes the post from Bear Blog after confirmation. Your local post and its attachments stay in Obsidian. You can also right-click the local post and choose **Delete from Bear Blog**.

![An imported post with Up to date and Delete at the top right](docs/images/note-actions-en.png)
