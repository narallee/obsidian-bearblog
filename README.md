# Bear Blog Publisher

English · [简体中文](README.zh-CN.md)

## Connect your blog

Bear Blog offers API access for upgraded blogs. Sign in, select the blog you want to connect, and open **Settings → API**. Generate a key, then copy the **API URL** and **API key**. [Sign in to Bear Blog](https://bearblog.dev/accounts/login/) · [API documentation](https://docs.bearblog.dev/api/)

In Obsidian, open **Settings → Bear Blog Publisher** and enter the URL and key. Click **Connect blog** to use your Bear subdomain as a folder at the top of the vault (for example, `testapi/`), or choose your own folder first. Moving or renaming that folder in Obsidian also updates its path in the plugin settings.

The API key is stored in the Obsidian keychain. The plugin saves the entry name in its settings and shows it under **API key**. Use **Test connection** to check the saved key. To replace it, choose **Change key**, enter the new API key, then click **Verify and save**.

## Import existing posts

Right-click the blog folder and choose **Import from Bear Blog**. Select the published posts you want to import. To keep a local copy of images hosted on your blog, select **Download post images**. Click **Import selected** to save each post as a Markdown note.

If you edit a post in the Bear Blog dashboard, import it again to compare the website version with your local note. Choose **Apply website version** to bring those edits into Obsidian.

## Publish and update posts

Open an existing note, or right-click the blog folder and choose **New post**. When the post is ready, click **Publish** at the top right of the note to publish it with its images.

After import or publication, the note shows **Up to date**. Editing a publishable field or the body, or replacing a local image, changes the button to **Update**.

When you open a published note, the plugin checks its website version. It checks again every five minutes while that note is active and visible. If the website copy has changed, click **Review website changes** to compare the two versions. Your note is only replaced when you choose **Apply website version**.

To take a post down, right-click its note, choose **Delete from Bear Blog**, and confirm. The manuscript and its images stay in your vault.
