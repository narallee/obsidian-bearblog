# Bear Blog Publisher

[English](README.md) · 简体中文

需要 Obsidian 1.13.0 或更高版本。

## 连接 Bear Blog

[登录 Bear Blog 后台](https://bearblog.dev/accounts/login/)并选择要连接的子域名，在 **Settings → API** 生成密钥，复制 **API URL** 和 **API key**。使用 API 需要在 Bear Blog 开通升级。[官方 API 说明](https://docs.bearblog.dev/api/)

在 Obsidian 的「设置 → Bear Blog Publisher」中粘贴地址和密钥，点击「连接 Bear Blog」。文章文件夹默认与子域名同名，例如 `example/`，也可以自己选择。在 Obsidian 中移动或重命名文件夹后，插件会更新路径。密钥保存在 Obsidian 钥匙串中，可以在插件设置里测试连接或更换密钥。

## 导入已有文章

在插件设置里点击「从 Bear Blog 导入」。第一行是首页，显示它在 Bear Blog 上的标题。可以勾选首页、单篇文章或整个栏目，查看每一项的保存路径。要换文件夹，点「导入到」旁的「更改」，也可以从目标文件夹的右键菜单开始导入。

默认按文章的网址导入。比如 `/ramblings/` 对应 `example/Ramblings/Ramblings.md`，`/reading/winter-light/` 对应 `example/reading/Winter Light/Winter Light.md`。栏目页直接放在栏目文件夹里，如 `example/reading/Reading.md`。配图默认和文章放在一起。再次导入同一篇文章时会沿用原文件。

在 Obsidian 和 Bear Blog 中都可以写 `[冬日微光](/reading/winter-light/)`。在已连接的文件夹内，点击链接会打开已导入的本地文章。其余文章网址、内置文章列表 `/blog/` 和订阅源 `/feed/` 会打开网站，使用已导入或发布的文章所记录的公开域名。Markdown 正文保留网站地址。

首页保存在文章文件夹的根目录，例如 `example/example.md`。修改正文、标题（`title`）或图标（`favicon`）后，点右上角的「更新」即可同步。打开首页时会检查 Bear Blog，之后每五分钟检查一次。两边一致时显示「已是最新」。

![导入窗口中选中的文章及其本地路径](docs/images/import-tree-en.png)

## 写作与发布

打开一个 Markdown 文件，或右键文章文件夹选择「新建文章」。写好后点右上角的「发布」，正文和配图会一起发布到 Bear Blog。

点击博客名称下的「设置」，在「新文章默认值」里选择是否允许文章出现在发现页。语言可以跟随博客、从列表选择，或通过「自定义…」填写语言代码。点击「保存」，这两项会存入该博客的插件配置。「新建文章」会把默认值带入草稿。标签可以在单篇文章的 `tags` 属性中填写。

点击「查看示例」可以打开 `Template/I like Bears.md`，查看填好的 *I like Bears* 文章。新建、发布或导入的文章都使用相同的属性顺序，空字段也会保留。

文章和示例都默认隐藏属性。点右上角「⋯ → 显示文章属性」可以查看示例值，也可以在实时预览中编辑文章属性。使用 Obsidian 的属性控件需要将「设置 → 编辑器 → 笔记属性」设为「显示」。源码模式始终显示完整 YAML。

`slug` 对应 Bear Blog 编辑器里的 `link`。在根目录可以留空，让 Bear Blog 生成网址。在栏目里首次发布时，留空会按文件夹和文章标题生成路径，手写的 Markdown 文章也适用。例如在 `recipes/` 里写「炸酱面」，路径为 `recipes/炸酱面`。手动填写的 `slug` 优先。移动已发布的本地文章会保留原网址。点击「发布」后文章立即公开，并回填最终路径和发布时间。换设备时一并同步插件配置，就能继续更新同一篇文章。

和文章放在一起的图片可以写成 `![成品图](photo.jpg)`。发布时插件会将图片上传到 Bear Blog，把媒体网址写入网站上的正文，本地文章保留原来的附件链接。

- 只改过本地文章时，点「更新」会把修改发到 Bear Blog。只在 Bear Blog 改过时，「更新」会把修改带回本地。如果两边都改过，先对照高亮的差异，选择要使用的「本地」或「Bear Blog」版本，再点「更新」。点「取消」会保留两边的修改。两边一致时显示「已是最新」。
- 点击「删除」并确认后，文章会从 Bear Blog 删除。本地文章和附件会保留。也可以右键本地文章，选择「从 Bear Blog 删除」。

![导入后的文章，右上角显示「已是最新」和「删除」](docs/images/note-actions-en.png)
