# Bear Blog Publisher

[English](README.md) · 简体中文

## 连接博客

[登录 Bear Blog 后台](https://bearblog.dev/accounts/login/)并选择博客，在 **Settings → API** 生成密钥，复制 **API URL** 和 **API key**。API 仅向已升级的博客开放。[官方 API 说明](https://docs.bearblog.dev/api/)

在 Obsidian 的「设置 → Bear Blog Publisher」中粘贴地址和密钥，点击「连接博客」。默认目录与博客子域名同名，例如 `example/`，也可以自己选择。在 Obsidian 中移动或重命名博客文件夹后，插件会更新目录。密钥保存在 Obsidian 钥匙串中，可以在插件设置里测试连接或更换密钥。

## 导入已有文章

在插件设置里点击「从 Bear Blog 导入」。第一行是首页，显示博客的原始标题。可以勾选首页、单篇文章或整个栏目，查看笔记将保存到哪里。要换目录，点「导入到」旁的「更改」，也可以从目标文件夹的右键菜单开始导入。

普通文章和配图放在同名文件夹里，例如 `example/blog/Ramblings/Ramblings.md`。栏目页直接保存在栏目目录，如 `example/recipes/Recipes.md`。配图默认下载到笔记旁边，再次导入已有文章时会沿用原位置。

首页保存在博客根目录，例如 `example/example.md`。笔记属性中的 `title` 和 `favicon` 对应后台的博客名称和图标。编辑这两个属性或正文后，点右上角的「更新」即可同步。打开首页时会检查 Bear Blog，之后每五分钟检查一次。两边都没有改动时显示「已是最新」。

![英文导入窗口中选中的栏目页、食谱及其本地路径](docs/images/import-tree-en.png)

## 写作与发布

打开已有笔记，或右键博客文件夹选择「新建文章」。写好后点击笔记右上角的「发布」，正文和配图会一起发布到博客。

每个博客都有自己的 `Template/Template.md`。在插件设置里点击「模板」，就能修改新文章的默认属性和正文，例如预填标签或常用的小标题。模板里的 `slug` 对应 Bear 编辑器里的 `link`。如需用时间选择器填写 `published_date`，可在 Obsidian 中点属性类型图标，选择「日期和时间」。留空时由 Bear 在发布时填写。

新建文章先保存在笔记库。点「发布」会立即发布到 Bear Blog，单独勾选笔记里的 `publish` 不会发文。文章地址和发布时间会写回笔记。

发布或导入后，可以在笔记右上角管理文章。

- 在 Bear Blog 后台改过文章，点「更新」即可把改动带回笔记。如果两边都改过，先对照高亮的差异，再选要使用的版本。选「本地」后点「更新」，会把笔记发到博客。选「Bear Blog」则会把博客版本写回笔记。点「取消」会保留两边的修改。只改了本地笔记时，点「更新」会把修改发到 Bear Blog。两边一致时显示「已是最新」。
- 点击「删除」并确认，会从 Bear Blog 删除文章。本地笔记和配图都会保留。也可以右键笔记，选择「从 Bear Blog 删除」。

![导入后的食谱笔记，右上角显示「已是最新」和「删除」](docs/images/note-actions-en.png)
