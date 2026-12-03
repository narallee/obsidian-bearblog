# Bear Blog Publisher

[English](README.md) · 简体中文

## 连接 Bear Blog

[登录 Bear Blog 后台](https://bearblog.dev/accounts/login/)并选择要连接的子域名，在 **Settings → API** 生成密钥，复制 **API URL** 和 **API key**。使用 API 需要在 Bear Blog 开通升级。[官方 API 说明](https://docs.bearblog.dev/api/)

在 Obsidian 的「设置 → Bear Blog Publisher」中粘贴地址和密钥，点击「连接 Bear Blog」。文章文件夹默认与子域名同名，例如 `example/`，也可以自己选择。在 Obsidian 中移动或重命名文件夹后，插件会更新路径。密钥保存在 Obsidian 钥匙串中，可以在插件设置里测试连接或更换密钥。

## 导入已有文章

在插件设置里点击「从 Bear Blog 导入」。第一行是首页，显示它在 Bear Blog 上的标题。可以勾选首页、单篇文章或整个栏目，查看每一项的保存路径。要换文件夹，点「导入到」旁的「更改」，也可以从目标文件夹的右键菜单开始导入。

普通文章和配图放在同名文件夹里，例如 `example/blog/Ramblings/Ramblings.md`。栏目页直接保存在栏目文件夹，如 `example/reading/Reading.md`。配图默认下载到 Markdown 文件旁边。再次导入同一篇文章时会沿用原文件。

首页保存在文章文件夹的根目录，例如 `example/example.md`。修改正文、标题（`title`）或图标（`favicon`）后，点右上角的「更新」即可同步。打开首页时会检查 Bear Blog，之后每五分钟检查一次。两边一致时显示「已是最新」。

![导入窗口中选中的文章及其本地路径](docs/images/import-tree-en.png)

## 写作与发布

打开一个 Markdown 文件，或右键文章文件夹选择「新建文章」。写好后点右上角的「发布」，正文和配图会一起发布到 Bear Blog。

每个连接都有自己的 `Template/Template.md`。在插件设置里点击「模板」，可以修改新文章的默认属性和正文，例如预填标签或常用的小标题。模板里的 `slug` 对应 Bear Blog 编辑器里的 `link`。如需指定发布时间，在 Obsidian 中点 `published_date` 的属性类型图标，选择「日期和时间」。留空时使用实际发布时间。

新文章默认为本地草稿。点击「发布」后，文章会立即公开，文章地址和发布时间会写回文件。单独勾选 `publish` 属性不会发文。

- 只改过本地文章时，点「更新」会把修改发到 Bear Blog。只在 Bear Blog 改过时，「更新」会把修改带回本地。如果两边都改过，先对照高亮的差异，选择要使用的「本地」或「Bear Blog」版本，再点「更新」。点「取消」会保留两边的修改。两边一致时显示「已是最新」。
- 点击「删除」并确认后，文章会从 Bear Blog 删除。本地文章和附件会保留。也可以右键本地文章，选择「从 Bear Blog 删除」。

![导入后的文章，右上角显示「已是最新」和「删除」](docs/images/note-actions-en.png)
