# Bear Blog Publisher

English · [简体中文](README.zh-CN.md)

Requires Obsidian 1.13.0 or later.

## Connect to Bear Blog

[Sign in to Bear Blog](https://bearblog.dev/accounts/login/), choose the subdomain you want to connect, and open **Settings → API**. Generate a key and copy the **API URL** and **API key**. API access requires a Bear Blog upgrade. [API documentation](https://docs.bearblog.dev/api/)

In Obsidian, paste both into **Settings → Bear Blog Publisher** and click **Connect to Bear Blog**. The post folder defaults to your subdomain (for example, `example/`), or you can choose your own. If you move or rename the folder in Obsidian, the plugin follows it. Your key is stored in the Obsidian keychain. You can test the connection or change the key in the plugin settings.

## Import existing posts

Click **Import from Bear Blog** in the plugin settings. The first row shows your home page with its original title. Select the home page, individual posts, or a whole section to see where each will be saved. Click **Change** to choose another folder, or start the import by right-clicking that folder.

The default import location follows the post’s URL. A post at `/ramblings/` goes into `example/Ramblings/Ramblings.md`. A post at `/reading/winter-light/` goes into `example/reading/Winter Light/Winter Light.md`. A section page lives directly in its section, such as `example/reading/Reading.md`. Images download beside the Markdown file by default. Importing a post again uses its existing file.

Use the same site links in Obsidian and Bear Blog, for example `[Winter Light](/reading/winter-light/)`. Inside the connected folder, the link opens the local post if you have imported it. Other post URLs and the built-in `/blog/` list and `/feed/` open on the website. The plugin uses the public domain from your imported or published posts. The Markdown keeps the website address for publishing.

The home page lives at the root of the post folder, for example `example/example.md`. Edit the body, title (`title`), or icon (`favicon`), then click **Update** at the top right. The plugin checks Bear Blog when you open the home page and every five minutes while it stays active. When both versions match, the button reads **Up to date**.

![Selected posts and their local paths in the import dialog](docs/images/import-tree-en.png)

## Write and publish

Open a Markdown file, or right-click your post folder and choose **New post**. Click **Publish** at the top right to publish the post and its images to Bear Blog.

Click **Settings** under your blog. In **New post defaults**, choose whether posts can appear in the discovery feed. Set the language to **Use blog language**, pick a language, or choose **Custom…** to enter a language code. Click **Save** to store both defaults in the plugin configuration for that blog. **New post** uses them for each new draft. Add tags to individual posts in their `tags` property.

Click **View example** to open the completed *I like Bears* example at `Template/I like Bears.md`. New, published, and imported posts show the same properties in the same order, including empty fields.

Posts and the example hide their properties by default. Choose **⋯ → Show post properties** to see the example values or edit a post’s properties in Live Preview. Set Obsidian’s property display to **Visible** to use its property controls. Source mode always shows the YAML.

`slug` corresponds to `link` in the Bear Blog editor. At the root, leave it blank to let Bear Blog generate the URL. In a section, a blank slug on first publication uses the folder and title, including for posts written by hand. For example, *Winter Light* in `reading/` gets `reading/winter-light`. An explicit slug takes precedence. Moving a published post in Obsidian keeps its website address. **Publish** makes the post public and fills in the final slug and publication time. To update the same posts on another device, sync the plugin settings alongside your posts.

For a photo beside the post, write `![Photo](photo.jpg)`. On publication the plugin uploads the image to Bear Blog and sends its media URL in the website copy. The local post keeps the attachment link.

- **Update** publishes local edits to Bear Blog or brings Bear Blog edits into the local post. If both versions changed, compare the highlights, choose **Local** or **Bear Blog**, then click **Update** to use that version. **Cancel** keeps both versions. When they match, the button reads **Up to date**.
- **Delete** removes the post from Bear Blog after confirmation. Your local post and its attachments stay in Obsidian. You can also right-click the local post and choose **Delete from Bear Blog**.

![An imported post with Up to date and Delete at the top right](docs/images/note-actions-en.png)
