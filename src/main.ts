import {
  App,
  type Editor,
  debounce,
  getLanguage,
  MarkdownView,
  type Menu,
  Notice,
  Plugin,
  PluginSettingTab,
  type SettingDefinitionRender,
  requestUrl,
  SuggestModal,
  type TAbstractFile,
  TFile,
  TFolder,
} from "obsidian";
import { around } from "monkey-around";
import { BearApi, BearHttpError, isObject } from "./api";
import type { Post, PostSummary } from "./api";
import { setLanguage, strings } from "./i18n";
import {
  apiEndpoint,
  blogDomain,
  blogHostname,
  loadConnections,
  loadHomeLinks,
  containsPath,
  validRoot,
  overlappingRoots,
} from "./profiles";
import type { BlogProfile, HomeLink } from "./profiles";
import { articleForNote, bindPublishedNote, loadArticleLinks, loadPostMedia, moveMediaPaths, siteLinkTarget, type PostMedia } from "./library";
import type { ArticleLink } from "./library";
import {
  documentText,
  notePath,
  pastedImages,
  storeAttachments,
  preparePublication,
  readNote,
  resolveNoteImage,
} from "./posts";
import { blogHomeFields, noteHomeFields, type HomeFields, type Properties, postProperties, writingFields, type UploadedImage, imageCache, imageMime, noteFields, publicationRevision, publicationTime } from "./notes";
import { confirmAction, confirmDeletion, message } from "./ui";
import { PublishedPicker, SiteImportPicker } from "./picker";
import { manuscriptPath, manuscriptSection, sectionSlug, siteNotePath, sitePosts, type SitePost } from "./site";

import {
  askTitle,
  blogNotes,
  chooseFolder,
  chooseManuscript,
  reviewVersions,
} from "./workspace";

type WebsiteCheck = {
  file: TFile;
  blog: BlogProfile;
  uid?: string; // The blog home page has no post UID.
  homeFields?: HomeFields;
  baseline: string;
  status?: "current" | "changed" | "unavailable" | "offline";
  checking?: boolean;
  timer?: number;
};

export default class BearPublisher extends Plugin {
  settings = {
    blogs: [] as BlogProfile[],
    links: [] as ArticleLink[],
    homes: [] as HomeLink[],
    postMedia: [] as PostMedia[],
  };
  private saving = Promise.resolve();
  private busy = false;
  private revisions = new WeakMap<TFile, {
    text?: string;
    homeFields?: HomeFields;
    path: string;
    mtime: number;
    synced: string;
    clean: boolean;
  }>();
  private website?: WebsiteCheck;
  private expandedProperties = new WeakMap<MarkdownView, TFile>();
  private actions = new Map<MarkdownView, {
    file: TFile;
    uid?: string;
    blog?: BlogProfile;
    clean: boolean;
    websiteStatus?: WebsiteCheck["status"];
    watch?: WebsiteCheck;
    buttons: HTMLElement[];
  }>();

  async onload() {
    setLanguage(getLanguage());
    const loaded: unknown = await this.loadData();
    const data = isObject(loaded) ? loaded : {};
    this.settings.blogs = loadConnections(data.blogs);
    this.settings.links = loadArticleLinks(data.links);
    this.settings.postMedia = loadPostMedia(data.postMedia);
    this.settings.homes = loadHomeLinks(data.homes, data.blogs);
    const settingsTab = new BearSettings(this);
    this.addSettingTab(settingsTab);
    this.addCommand({
      id: "publish",
      name: strings.publishCurrent,
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveViewOfType(MarkdownView)?.file;
        if (
          !file ||
          this.isTemplate(file.path) ||
          this.isHomeNote(file) ||
          this.localLink(file)?.published
        )
          return false;
        if (!checking)
          this.perform(() => this.exclusive(() => this.publish(file)));
        return true;
      },
    });
    this.addCommand({
      id: "new-post",
      name: strings.newPost,
      callback: () =>
        this.perform(async () => {
          const file = this.app.workspace.getActiveFile();
          const blog = await this.selectBlog(file);
          if (blog) {
            const section = file?.parent && manuscriptSection(blog.root, file.parent.path, file.basename, this.properties(file).is_page === true);
            await this.newPost(blog, section || blog.root);
          }
        }),
    });
    this.addCommand({
      id: "import-published",
      name: strings.importPost,
      callback: () =>
        this.perform(async () => {
          const blog = await this.selectBlog(
            this.app.workspace.getActiveFile(),
          );
          if (blog) this.openImport(blog);
        }),
    });
    this.addCommand({
      id: "update-post",
      name: strings.updateShort,
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveViewOfType(MarkdownView)?.file;
        if (!file) return false;
        const primary = this.articleActions(file).items[0];
        if (!primary || primary.disabled || primary.id !== "update") return false;
        if (!checking) this.perform(() => this.exclusive(primary.run));
        return true;
      },
    });
    this.addCommand({
      id: "delete-published",
      name: strings.deletePublished,
      callback: () =>
        this.perform(async () => {
          const file = this.app.workspace.getActiveViewOfType(MarkdownView)?.file;
          const blog = await this.selectBlog(file);
          if (!blog) return;
          const link = file && this.localLink(file);
          if (file && link?.published && link.domain === blog.subdomain)
            await this.exclusive(() => this.removePublishedNote(blog, link.uid, file));
          else
            new PublishedPicker(this.app, this.api(blog), post =>
              this.exclusive(() => this.removePublished(blog, post)),
            ).open();
        }),
    });
    this.app.workspace.onLayoutReady(() => {
      const { workspace, vault, metadataCache } = this.app;
      // Reading view and the editor both open links here, before Obsidian creates a missing note.
      this.register(around(workspace, {
        openLinkText: next => async (text, sourcePath, newLeaf, state) => {
          const target = this.blogLink(text, sourcePath);
          if (!target) return next.call(workspace, text, sourcePath, newLeaf, state);
          if (!target.file) {
            window.open(target.url, "_blank", "noopener");
            return;
          }
          await workspace.getLeaf(newLeaf).openFile(target.file, target.subpath
            ? { ...state, eState: { ...state?.eState, subpath: target.subpath } } : state);
        },
        trigger: next => (name, ...args) => {
          if (name === "hover-link") {
            const [hover] = args;
            if (isObject(hover) && typeof hover.linktext === "string" && typeof hover.sourcePath === "string") {
              const target = this.blogLink(hover.linktext, hover.sourcePath);
              if (target?.url) return;
              if (target?.file) args[0] = { ...hover, linktext: target.file.path + target.subpath };
            }
          }
          next.call(workspace, name, ...args);
        },
      }));
      const attach = (
        event: Event,
        data: DataTransfer | null,
        editor: Editor,
        file: TFile | null,
      ) => {
        if (
          event.defaultPrevented ||
          !file ||
          !this.forPath(file.path) ||
          this.isTemplate(file.path)
        )
          return;
        const images = pastedImages(data);
        if (!images.length) return;
        event.preventDefault();
        this.perform(async () => {
          editor.replaceSelection(
            await storeAttachments(this.app, file, images),
          );
        });
      };
      this.registerEvent(
        workspace.on("editor-paste", (event, editor, info) =>
          attach(event, event.clipboardData, editor, info.file),
        ),
      );
      this.registerEvent(
        workspace.on("editor-drop", (event, editor, info) =>
          attach(event, event.dataTransfer, editor, info.file),
        ),
      );
      this.registerEvent(
        workspace.on("file-menu", (menu, file, _source, leaf) => {
          if (file instanceof TFolder) {
            if (this.isTemplate(file.path)) return;
            const blog = this.forPath(file.path);
            if (!blog) return;
            menu.addItem((item) =>
              item
                .setTitle(strings.newPost)
                .setIcon("file-plus")
                .onClick(() =>
                  this.perform(() => this.newPost(blog, file.path)),
                ),
            );
            menu.addItem((item) =>
              item
                .setTitle(strings.importPost)
                .setIcon("download")
                .onClick(() => this.perform(async () => this.openImport(blog, file.path))),
            );
          } else if (file instanceof TFile) {
            this.addArticleActions(menu, file);
            const view = leaf?.view ?? workspace.getActiveViewOfType(MarkdownView);
            if (view instanceof MarkdownView && view.file === file && this.compactPost(file)) {
              const expanded = this.expandedProperties.get(view) === file;
              menu.addItem(item => item.setTitle(expanded ? strings.hidePostProperties : strings.showPostProperties)
                .setIcon("list").onClick(() => {
                  if (expanded) this.expandedProperties.delete(view);
                  else this.expandedProperties.set(view, file);
                  this.refreshActions();
                }));
            }
          }
        }),
      );
      this.registerEvent(
        workspace.on("editor-menu", (menu, _editor, info) => {
          if (info.file) this.addArticleActions(menu, info.file);
        }),
      );
      this.registerEvent(
        workspace.on("layout-change", () => this.refreshActions()),
      );
      const openPost = (file: TFile | null) => {
        this.refreshActions();
        if (file && !this.busy) this.perform(() => this.upgradeOpenPost(file));
      };
      this.registerEvent(workspace.on("file-open", openPost));
      this.registerEvent(workspace.on("active-leaf-change", () => this.refreshActions()));
      this.registerDomEvent(document, "visibilitychange", () => this.refreshActions());
      const refreshAfterEdit = debounce(() => this.refreshActions(), 120, true);
      this.register(() => refreshAfterEdit.cancel());
      this.registerEvent(workspace.on("editor-change", refreshAfterEdit));
      const attachmentChanged = (file: TAbstractFile) => {
        if (file instanceof TFile && imageMime(file.name)) {
          this.revisions = new WeakMap();
          refreshAfterEdit();
        }
      };
      this.registerEvent(vault.on("modify", (file) => {
        if (file instanceof TFile && file.extension === "md") refreshAfterEdit();
        else attachmentChanged(file);
      }));
      this.registerEvent(vault.on("create", attachmentChanged));
      this.registerEvent(vault.on("delete", file => {
        attachmentChanged(file);
        if (file instanceof TFile && file.extension !== "md") return;
        const links = this.settings.links.filter(link => !link.deleted && containsPath(file.path, link.path));
        const media = this.settings.postMedia.filter(item => !containsPath(file.path, item.path));
        const homes = this.settings.homes.filter(home => !containsPath(file.path, home.path));
        if (links.length || media.length !== this.settings.postMedia.length || homes.length !== this.settings.homes.length) {
          for (const link of links) Object.assign(link, { deleted: true, pending: false, published: false });
          this.settings.postMedia = media;
          this.settings.homes = homes;
          this.perform(() => this.persist());
        }
      }));
      this.registerEvent(
        metadataCache.on("changed", (file) => {
          if (file === workspace.getActiveFile()) this.refreshActions();
        }),
      );
      this.registerEvent(
        vault.on("rename", (file, old) => {
          attachmentChanged(file);
          let changed = false;
          if (file instanceof TFolder) {
            for (const blog of this.settings.blogs) {
              const root = blog.root;
              if (containsPath(old, root)) {
                blog.root = file.path + root.slice(old.length);
                settingsTab.updateFolderLabel(blog);
                changed = true;
              }
            }
          }
          for (const home of this.settings.homes) {
            if (containsPath(old, home.path)) {
              home.path = file.path + home.path.slice(old.length);
              changed = true;
            }
          }
          for (const link of [...this.settings.links, ...this.settings.postMedia])
            if (link.path === old || link.path.startsWith(old + "/")) {
              link.path = file.path + link.path.slice(old.length);
              changed = true;
            }
          if (file instanceof TFolder || imageMime(old) || imageMime(file.name)) {
            for (const post of this.settings.postMedia) {
              if (moveMediaPaths(post.images, old, file.path)) changed = true;
            }
            for (const home of this.settings.homes) {
              if (home.media && moveMediaPaths(home.media, old, file.path)) changed = true;
            }
          }
          if (changed) this.perform(() => this.persist());
          this.refreshActions();
        }),
      );
      openPost(workspace.getActiveFile());
      this.perform(async () => {
        for (const blog of this.settings.blogs) {
          await this.ensureFolder(blog.root);
          const link = this.settings.homes.find(home => home.domain === blog.subdomain);
          if (link && !link.remoteRevision) {
            const file = vault.getFileByPath(link.path);
            if (file) await this.syncHomePage(blog, "migrate", false);
          }
        }
      });
    });
  }
  onunload() {
    this.stopWebsiteCheck();
    this.revisions = new WeakMap();
    this.app.workspace.iterateAllLeaves(({ view }) => {
      if (view instanceof MarkdownView) view.containerEl.removeClass("bear-compact-properties");
    });
    for (const { buttons } of this.actions.values()) buttons.forEach(button => button.remove());
    this.actions.clear();
  }
  persist() {
    this.saving = this.saving
      .catch(() => {})
      .then(() => this.saveData(this.settings));
    return this.saving;
  }
  perform(job: () => Promise<void>) {
    void job().catch((e) => new Notice(message(e), 8000));
  }
  private async exclusive<T>(job: () => Promise<T>) {
    if (this.busy) throw Error(strings.noteBusy);
    this.busy = true;
    try {
      return await job();
    } finally {
      this.busy = false;
      this.refreshActions();
    }
  }
  async ensureFolder(path: string) {
    if (!this.app.vault.getFolderByPath(path))
      await this.app.vault.createFolder(path);
  }
  async importExample(blog: BlogProfile) {
    const folder = blog.root + "/Template";
    await this.ensureFolder(folder);
    const title = "I like Bears";
    const path = `${folder}/${title}.md`;
    const content = documentText(
      postProperties({
        slug: "i-like-bears", alias: "2012/01/02/cool-post.html",
        canonical_url: "https://example.com/i-like-bears", published_date: "2022-12-30",
        meta_description: "Bears are pretty cool, according to science.",
        meta_image: "https://i.imgur.com/3jxqrKP.jpeg", lang: "en", tags: ["bears", "writing", "thoughts"],
        discoverable: true, class_name: "bear",
      }, title),
      "\nHere is my article outlining why bears are dope.\n",
    );
    const { vault, fileManager } = this.app;
    let example = vault.getFileByPath(path);
    const oldExample = vault.getFileByPath(folder + "/Example.md");
    if (oldExample && (await vault.read(oldExample)).replaceAll("\r\n", "\n") === content) {
      if (example) await fileManager.trashFile(oldExample);
      else {
        await fileManager.renameFile(oldExample, path);
        example = oldExample;
      }
    }
    example ??= await vault.create(path, content);

    // Only retire the blank file shipped by the plugin. User-edited templates still supply draft defaults.
    const blank = vault.getFileByPath(folder + "/Template.md");
    if (blank) {
      const source = (await vault.read(blank)).replaceAll("\r\n", "\n").trimEnd();
      const defaults = postProperties({}, "");
      if (source === documentText(defaults, "").trimEnd() ||
          source === documentText({ ...defaults, publish: false }, "").trimEnd())
        await fileManager.trashFile(blank);
    }
    await this.app.workspace.getLeaf(false).openFile(example);
  }
  private async newPost(blog: BlogProfile, context?: string) {
    const title = await askTitle(this.app);
    if (!title) return;
    await this.ensureFolder(blog.root);
    const root = blog.root;
    const parent = context && containsPath(root, context) && !this.isTemplate(context) ? context : root;
    const path = manuscriptPath(parent, title, candidate => !!this.app.vault.getAbstractFileByPath(candidate));
    const folder = path.slice(0, path.lastIndexOf("/"));
    await this.ensureFolder(folder);
    const template = this.app.vault.getFileByPath(root + "/Template/Template.md");
    const note = readNote(template ? await this.app.vault.read(template) : "");
    const props = postProperties({ ...note.props, title }, title);
    props.slug ??= sectionSlug(root, parent, title) ?? null;
    const file = await this.app.vault.create(path, documentText(props, note.content));
    await this.app.workspace.getLeaf(false).openFile(file);
  }
  openImport(blog: BlogProfile, folder?: string) {
    const paths = new Map(this.settings.links.filter(link => link.domain === blog.subdomain && !link.deleted)
      .map(link => [link.uid, link.path]));
    const { vault } = this.app;
    const home = this.settings.homes.find(link => link.domain === blog.subdomain);
    new SiteImportPicker(this.app, this.api(blog), {
      root: blog.root,
      folder: folder === blog.root ? undefined : folder,
      preview: (item, destination, reserved) => {
        if (!item) {
          if (home && vault.getFileByPath(home.path)) return home.path;
          return notePath(this.app, blog.root, blog.root.split("/").pop() ?? blog.subdomain);
        }
        const known = paths.get(item.post.uid);
        if (known && vault.getFileByPath(known)) return known;
        return siteNotePath(blog.root, item, destination, path => reserved.has(path) || !!vault.getAbstractFileByPath(path));
      },
      importNote: (item, images, destination) => this.exclusive(async () => {
        if (item) return this.importPost(blog, item.post.uid, images, destination, item);
        return this.syncHomePage(blog, "import", images);
      }),
    }).open();
  }
  private isHomeNote(file: TFile) {
    return this.settings.homes.some(home => home.path === file.path) || this.properties(file).bear_home === true;
  }
  private async syncHomePage(blog: BlogProfile, action: "import" | "update" | "migrate", images: boolean) {
    const { vault } = this.app;
    const known = this.settings.homes.find(home => home.domain === blog.subdomain);
    let file = known ? vault.getFileByPath(known.path) : null;
    const title = blog.root.split("/").pop() ?? blog.subdomain;
    if (!file) {
      if (action !== "import") return;
      await this.ensureFolder(blog.root);
      const candidate = vault.getFileByPath(blog.root + "/" + title + ".md");
      if (candidate) {
        const props = this.properties(candidate);
        if (props.bear_home === true && props.bear_blog === blog.subdomain) file = candidate;
      }
    }
    if (file) await this.saveOpenNote(file);
    const home = known ?? { domain: blog.subdomain, path: "" };
    home.path = file?.path ?? notePath(this.app, blog.root, title);
    const { syncHome } = await import("./home");
    const result = await syncHome(this.app, this.api(blog), home, file, action, images, () => {
      if (!known && !this.settings.homes.includes(home)) this.settings.homes.push(home);
      return this.persist();
    });
    if (result && action !== "migrate" && this.website?.file === result) {
      if (this.website.status !== "current" && this.website.baseline === home.remoteRevision) this.stopWebsiteCheck();
      this.refreshActions();
    }
    return result;
  }
  private async importPost(
    blog: BlogProfile,
    uid: string,
    images: boolean,
    destination?: string,
    entry?: SitePost,
  ) {
    const { importImages } = await import("./import");
    const api = this.api(blog),
      post = await api.getPost(uid);
    if (!post.publish) throw Error(strings.notPublished);
    const { vault } = this.app;
    const root = blog.root;
    const link = this.settings.links.find(
      (item) =>
        !item.deleted && item.uid === uid && item.domain === blog.subdomain,
    );
    const stored = link && vault.getFileByPath(link.path);
    let file = stored ?? undefined;
    const candidates: TFile[] = [];
    if (!file) {
      const matches: TFile[] = [];
      // The link registry is updated before Obsidian indexes a freshly imported note.
      const otherManuscripts = new Set(this.settings.links
        .filter(item => !item.deleted && (item.domain !== blog.subdomain || item.uid !== uid))
        .map(item => item.path));
      for (const note of blogNotes(vault.getFolderByPath(root))) {
        const fm = this.properties(note);
        if (fm.bear_uid === uid && fm.bear_blog === blog.subdomain) {
          matches.push(note);
          continue;
        }
        if (fm.bear_uid || this.isHomeNote(note) || this.isTemplate(note.path) || otherManuscripts.has(note.path)) continue;
        if (note.basename === post.title || fm.title === post.title || (post.slug && fm.slug === post.slug))
          candidates.push(note);
      }
      if (matches.length === 1) file = matches[0];
      else if (matches.length > 1) {
        const selected = await chooseManuscript(this.app, matches);
        if (!selected) return;
        if (selected !== "new") file = selected;
      }
    }
    if (file) {
      await this.saveOpenNote(file);
      const local = readNote(await vault.read(file));
      if (
        post.last_modified &&
        (link?.lastModified ?? local.props.bear_last_modified) === post.last_modified
      ) {
        let writeMetadata = !link?.lastModified || !!link.pending;
        let revision = link?.syncedRevision;
        if (images && file.parent) {
          const cover =
            typeof local.props.meta_image === "string"
              ? local.props.meta_image
              : "";
          const clean = revision
            ? revision === await this.noteRevision(file, local, revision)
            : link?.syncedMtime === file.stat.mtime;
          const result = await importImages(
            this.app,
            api,
            { ...post, content: local.content, meta_image: cover },
            file.parent.path,
            this.mediaFor(blog, file.path, local.props),
          );
          if (result.images) await this.savePostMedia(blog, file.path, result.images);
          local.props.meta_image = result.metaImage ?? null;
          if (
            result.content !== local.content ||
            (local.props.meta_image ?? "") !== cover
          ) {
            await vault.modify(file, documentText(local.props, result.content));
            revision = clean
              ? await this.noteRevision(file, { props: local.props, content: result.content })
              : undefined;
            writeMetadata = true;
          }
          if (result.failed)
            new Notice(strings.imagesKeptOnline(result.failed));
        }
        if (writeMetadata) {
          if (revision && revision === await this.noteRevision(file, local, revision))
            revision = await this.noteRevision(file, { props: postProperties(local.props, file.basename), content: local.content });
          await this.recordPublished(file, blog, post, revision);
        } else if (!link?.published || link.path !== file.path) {
          bindPublishedNote(this.settings.links, blog.subdomain, uid, file.path);
          await this.persist();
        }
        return file;
      }
      return this.syncChangedPost(blog, post, file, local, images, link?.syncedRevision);
    } else if (candidates.length) {
      const choice = await chooseManuscript(this.app, candidates);
      if (!choice) return;
      if (choice !== "new") {
        await this.recordPublished(choice, blog, post);
        return choice;
      }
    }
    const path = siteNotePath(root, entry ?? sitePosts([post])[0], destination,
      candidate => !!vault.getAbstractFileByPath(candidate));
    return this.applyWebsitePost(blog, post, images, path);
  }
  private async syncChangedPost(
    blog: BlogProfile, post: Post, file: TFile, local: ReturnType<typeof readNote>,
    images: boolean, synced?: string,
  ) {
    if (!synced || synced !== await this.noteRevision(file, local, synced)) {

      const time = publicationTime(post.published_date, this.localLink(file, local.props, blog.subdomain)?.publicationTime);
      const choice = await reviewVersions(this.app, file.path, local,
        { props: postProperties({}, post.title, post, time), content: post.content },
        writingFields);
      if (!choice) return;
      if (choice === "local") {
        await this.writePost(file, blog, local, post, synced);
        return file;
      }
    }
    return this.applyWebsitePost(blog, post, images, { file, local });
  }
  private async applyWebsitePost(
    blog: BlogProfile,
    post: Post,
    images: boolean,
    target: string | { file: TFile; local: ReturnType<typeof readNote> },
  ) {
    const { importImages } = await import("./import");
    const { vault } = this.app;
    const existing = typeof target === "string" ? undefined : target;
    const path = typeof target === "string" ? target : target.file.path;
    const folder = existing?.file.parent?.path ?? path.slice(0, path.lastIndexOf("/"));
    await this.ensureFolder(folder);
    const time = publicationTime(post.published_date, existing && this.localLink(existing.file, existing.local.props, blog.subdomain)?.publicationTime);
    const props = postProperties(existing?.local.props ?? {}, post.title, post, time);
    const result = images
      ? await importImages(this.app, this.api(blog), post, folder, this.mediaFor(blog, path, existing?.local.props))
      : { content: post.content, metaImage: post.meta_image, images: undefined, failed: 0 };
    props.meta_image = result.metaImage || null;
    if (result.images) await this.savePostMedia(blog, path, result.images);
    const text = documentText(props, result.content);
    const file = existing?.file ?? await vault.create(path, text);
    if (existing) await vault.modify(file, text);
    const revision = await this.noteRevision(file, { props, content: result.content }, undefined, time);
    await this.recordPublished(file, blog, post, revision);
    if (result.failed) new Notice(strings.imagesKeptOnline(result.failed));
    return file;
  }
  private isTemplate(path: string) {
    return this.settings.blogs.some((blog) =>
      containsPath(blog.root + "/Template", path),
    );
  }
  private compactPost(file: TFile) {
    return this.isTemplate(file.path) || !!this.boundDomain(file) ||
      (!!this.forPath(file.path) && "slug" in this.properties(file));
  }
  private blogLink(text: string, sourcePath: string) {
    if (!text.startsWith("/") || text.startsWith("//") || this.isTemplate(sourcePath)) return;
    const file = this.app.vault.getFileByPath(sourcePath);
    if (!file) return;
    const owner = this.boundDomain(file) ?? this.settings.homes.find(home => home.path === sourcePath)?.domain;
    const blog = owner ? this.settings.blogs.find(profile => profile.subdomain === owner) : this.forPath(sourcePath);
    if (!blog) return;
    return siteLinkTarget(text, blog.subdomain, this.settings.links, this.settings.homes,
      path => this.app.vault.getFileByPath(path), path => {
        const legacy = this.app.vault.getFileByPath(path);
        return legacy && this.properties(legacy).bear_url;
      });
  }
  private forPath(path: string) {
    return this.settings.blogs.find((blog) =>
      containsPath(blog.root, path),
    );
  }
  private properties(file: TFile): Properties {
    return this.app.metadataCache.getFileCache(file)?.frontmatter ?? {};
  }
  private async upgradeOpenPost(file: TFile) {
    if (file.extension !== "md" || this.isHomeNote(file) || this.isTemplate(file.path)) return;
    const blog = this.settings.blogs.find(item => item.subdomain === this.boundDomain(file)) ?? this.forPath(file.path);
    if (!blog) return;
    const cached = this.app.metadataCache.getFileCache(file);
    const header = cached?.frontmatter;
    if (cached && !header?.bear_uid && !header?.bear_media && header?.publish === undefined &&
        !publicationTime(header?.published_date)) return;
    const note = readNote(await this.app.vault.cachedRead(file));
    const link = this.localLink(file, note.props, blog.subdomain);
    const time = link && publicationTime(note.props.published_date, link.publicationTime);
    if (!time && !("publish" in note.props || "bear_uid" in note.props || "bear_media" in note.props)) return;
    const revision = link?.syncedRevision;
    const clean = revision ? revision === await this.noteRevision(file, note, revision)
      : link?.syncedMtime === file.stat.mtime;
    if (link) {
      if (!this.settings.links.includes(link)) this.settings.links.push(link);
      if (!link.lastModified && typeof note.props.bear_last_modified === "string") link.lastModified = note.props.bear_last_modified;
      if (!link.url && typeof note.props.bear_url === "string") link.url = note.props.bear_url;
      if (time) link.publicationTime = time;
    }
    const media = this.mediaFor(blog, file.path, note.props);
    if (media) await this.savePostMedia(blog, file.path, media);
    await this.persist();
    const props = postProperties(note.props, file.basename);
    if (time) props.published_date = time.local;
    const baseline = clean ? await this.noteRevision(file, { props, content: note.content }) : undefined;
    await this.normalizeFrontmatter(file, fm => {
      if (time && fm.published_date === time.instant) fm.published_date = time.local;
    });
    if (link && baseline) {
      link.syncedRevision = baseline;
      await this.persist();
    }
    this.refreshActions();
  }
  private async normalizeFrontmatter(file: TFile, apply?: (fm: Properties) => void) {
    await this.app.fileManager.processFrontMatter(file, (fm: Properties) => {
      apply?.(fm);
      const writing = postProperties(fm, file.basename);
      for (const key of Object.keys(fm)) delete fm[key];
      Object.assign(fm, writing);
    });
  }
  private mediaFor(blog: BlogProfile, path: string, props?: Properties) {
    const stored = this.settings.postMedia.find(entry => entry.domain === blog.subdomain && entry.path === path);
    if (stored) return stored.images;
    if (props?.bear_media && (props.bear_media_blog ?? props.bear_blog) === blog.subdomain)
      return Object.fromEntries(imageCache(props.bear_media));
  }
  private async savePostMedia(blog: BlogProfile, path: string, images: Record<string, UploadedImage>) {
    const stored = this.settings.postMedia.find(entry => entry.domain === blog.subdomain && entry.path === path);
    if (stored?.images === images) return;
    if (stored) stored.images = images;
    else this.settings.postMedia.push({ domain: blog.subdomain, path, images });
    await this.persist();
  }
  private boundDomain(file: TFile) {
    return this.settings.links.find(link => !link.deleted && link.path === file.path)?.domain;
  }
  private async selectBlog(file?: TFile | null) {
    const props =
      file && this.properties(file);
    const owner = file && props && this.boundDomain(file);
    if (owner) {
      const connected = this.settings.blogs.find(
        (blog) => blog.subdomain === owner,
      );
      if (!connected) throw Error(strings.wrongBlog(blogHostname(owner)));
      return connected;
    }
    const folder = file && this.forPath(file.path);
    if (folder) return folder;
    const domain = props && props.bear_blog;
    const prior = this.settings.blogs.find((b) => b.subdomain === domain);
    if (prior) return prior;
    if (!this.settings.blogs.length) throw Error(strings.enableFirst);
    if (this.settings.blogs.length === 1) return this.settings.blogs[0];
    return pickBlog(this.app, this.settings.blogs);
  }
  private localLink(
    file: TFile,
    props = this.properties(file),
    domain?: string,
  ) {
    const blog =
      domain ??
      this.boundDomain(file) ??
      this.forPath(file.path)?.subdomain ??
      (typeof props.bear_blog === "string" ? props.bear_blog : undefined) ??
      this.settings.links.find((l) => l.pending && l.path === file.path)
        ?.domain;
    if (!blog) return;
    const link = articleForNote(this.settings.links, file.path, props, blog);
    if (
      link &&
      !this.settings.links.some((l) => l.domain === blog && l.uid === link.uid)
    ) {
      const profile = this.forPath(file.path);
      if (profile?.subdomain !== blog) return;
      for (const other of blogNotes(this.app.vault.getFolderByPath(profile.root))) {
        if (other === file) continue;
        const fm = this.properties(other);
        if (fm.bear_blog === blog && fm.bear_uid === link.uid) return;
      }
    }
    return link;
  }
  private revisionForFields(file: TFile, fields: ReturnType<typeof noteFields>, previous?: string) {
    return publicationRevision(fields, (path) => resolveNoteImage(this.app, file, path), previous);
  }
  private async noteRevision(file: TFile, note: ReturnType<typeof readNote>, previous?: string,
    time = this.localLink(file, note.props)?.publicationTime) {
    // Imported manuscripts can include local properties that are invalid for publication.
    try {
      return await this.revisionForFields(file, noteFields(note.props, file.basename, note.content, time), previous);
    } catch {
      return undefined;
    }
  }
  private isUpToDate(file: TFile, link: ArticleLink | HomeLink, homeFields?: HomeFields) {
    const post = "uid" in link ? link : undefined;
    if (post && (!post.published || post.pending)) return false;
    const view = this.app.workspace.getLeavesOfType("markdown")
      .map((leaf) => leaf.view)
      .find((view): view is MarkdownView =>
        view instanceof MarkdownView && view.file === file && view.getMode() === "source",
      );
    const text = view?.getViewData();
    const { path, stat: { mtime } } = file;
    const synced = "uid" in link ? link.syncedRevision : link.localRevision;
    const saved = post?.syncedMtime === mtime && (!view || text === view.data);
    if (!synced) {
      if (!saved) return false;
      const media = this.settings.postMedia.find(item => item.domain === post?.domain && item.path === path)?.images
        ?? this.properties(file).bear_media;
      for (const [path, previous] of imageCache(media)) {
        const image = this.app.vault.getFileByPath(path);
        if (image?.stat.mtime !== previous.mtime || image.stat.size !== previous.size) return false;
      }
      return true;
    }
    const cached = this.revisions.get(file);
    if (cached && cached.path === path && cached.mtime === mtime &&
        cached.text === text && cached.synced === synced && cached.homeFields === homeFields) return cached.clean;

    // Keep the last known state visible while comparing a new editor snapshot.
    const entry = { path, mtime, text, synced, homeFields, clean: cached?.synced === synced ? cached.clean : saved };
    this.revisions.set(file, entry);
    const compare = async () => {
      const note = readNote(text ?? await this.app.vault.cachedRead(file));
      if (post) return synced === await this.noteRevision(file, note, synced);
      const fields = noteHomeFields(note.props, note.content, homeFields);
      return synced === await this.revisionForFields(file, fields, synced);
    };
    void compare().catch(() => false).then((clean) => {
      if (this.revisions.get(file) !== entry || entry.clean === clean) return;
      entry.clean = clean;
      this.refreshActions();
    });
    return entry.clean;
  }
  private stopWebsiteCheck() {
    window.clearTimeout(this.website?.timer);
    this.website = undefined;
  }
  private watchActiveFile() {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    const file = view?.file;
    if (!view || !file || view.containerEl.ownerDocument.hidden) {
      this.stopWebsiteCheck();
      return;
    }
    const props = this.properties(file);
    const home = this.settings.homes.find(link => link.path === file.path);
    const link = home ? undefined : this.localLink(file, props);
    const baseline = home ? home.remoteRevision : link?.lastModified ?? props.bear_last_modified;
    const uid = link?.uid;
    const domain = home?.domain ?? link?.domain;
    const previous = this.website;
    if (previous?.file === file && previous.uid === uid && previous.baseline === baseline &&
        previous.blog.subdomain === domain && this.settings.blogs.includes(previous.blog) &&
        (home || (link?.published && !link.pending))) return;
    this.stopWebsiteCheck();
    if (typeof baseline !== "string" || (!home && (!link?.published || link.pending))) return;
    const blog = this.settings.blogs.find(profile => profile.subdomain === domain);
    if (!blog) return;
    this.website = { file, blog, uid, baseline };
    void this.checkWebsite(this.website);
  }
  private async checkWebsite(watch: WebsiteCheck) {
    if (watch !== this.website || watch.checking) return;
    window.clearTimeout(watch.timer);
    watch.checking = true;
    try {
      const api = this.api(watch.blog);
      if (watch.uid === undefined) {
        const fields = blogHomeFields(await api.getBlog());
        const revision = await publicationRevision(fields, () => null);
        watch.homeFields = fields;
        watch.status = revision === watch.baseline ? "current" : "changed";
      } else {
        const post = await api.getPost(watch.uid);
        if (!post.publish) watch.status = "unavailable";
        else if (!post.last_modified) watch.status = "offline";
        else watch.status = post.last_modified === watch.baseline ? "current" : "changed";
      }
    } catch (error) {
      watch.status = watch.uid !== undefined && error instanceof BearHttpError && error.status === 404 ? "unavailable" : "offline";
    } finally {
      watch.checking = false;
    }
    if (this.website !== watch) return;
    this.refreshActions();
    if (this.website !== watch) return;
    watch.timer = window.setTimeout(() => {
      this.watchActiveFile();
      if (this.website === watch) void this.checkWebsite(watch);
    }, 5 * 60_000);
  }
  private articleActions(file: TFile) {
    const home = this.settings.homes.find(link => link.path === file.path);
    const isHome = !!home || this.properties(file).bear_home === true;
    const link = isHome ? undefined : this.localLink(file);
    const uid = link?.published ? link.uid : undefined;
    const domain = home?.domain ?? (uid && link?.domain);
    const blog = domain ? this.settings.blogs.find(profile => profile.subdomain === domain) : undefined;
    const watch = this.website?.file === file ? this.website : undefined;
    const clean = home ? this.isUpToDate(file, home, watch?.homeFields) :
      !!link?.published && this.isUpToDate(file, link);
    const websiteStatus = watch?.status;
    const upToDate = clean && websiteStatus !== "changed" && (!home || websiteStatus === "current");
    const updateTitle = home ? strings.updateShort : websiteStatus === "changed" ? strings.updateFromWebsite : strings.updateCurrent;
    const primary = upToDate
      ? { id: "current", icon: "check", title: strings.upToDate, label: strings.upToDate }
      : uid || home
        ? { id: "update", icon: "refresh-cw", title: updateTitle, label: strings.updateShort }
        : { id: "publish", icon: "send", title: strings.publishCurrent, label: strings.publishShort };
    const run = async () => {
      if (home && blog) await this.syncHomePage(blog, "update", !!home.media);
      else await this.publish(file);
    };
    const items = isHome && !blog ? [] : [{ ...primary, disabled: upToDate, run }];
    if (watch && (websiteStatus === "unavailable" || (websiteStatus === "offline" && (clean || !!home)))) {
      items[0] = {
        id: "retry", icon: "cloud-off", title: strings.retryWebsiteCheck,
        label: websiteStatus === "offline" ? strings.retryWebsiteCheck : strings.websiteUnavailable,
        disabled: false, run: () => this.checkWebsite(watch),
      };
    }
    if (uid && blog)
      items.push({
        disabled: false,
        id: "delete", icon: "trash-2",
        title: strings.deletePublished,
        label: strings.deleteItem,
        run: () => this.removePublishedNote(blog, uid, file),
      });
    return { uid, blog, clean, watch, websiteStatus, items };
  }
  private addArticleActions(menu: Menu, file: TFile) {
    if (
      file.extension !== "md" ||
      !this.settings.blogs.length ||
      this.isTemplate(file.path)
    )
      return;
    for (const action of this.articleActions(file).items)
      menu.addItem((item) =>
        item
          .setTitle(action.title)
          .setIcon(action.icon)
          .setDisabled(action.disabled)
          .onClick(() => this.perform(() => this.exclusive(action.run))),
      );
  }
  refreshActions() {
    this.watchActiveFile();
    const active = new Set<MarkdownView>();
    this.app.workspace.iterateAllLeaves((leaf) => {
      const view = leaf.view;
      if (!(view instanceof MarkdownView)) return;
      const file = view.file;
      if (this.expandedProperties.get(view) !== file) this.expandedProperties.delete(view);
      view.containerEl.toggleClass("bear-compact-properties", !!file && this.expandedProperties.get(view) !== file && this.compactPost(file));
      if (!file || this.isTemplate(file.path)) return;

      active.add(view);
      const { uid, blog, clean, watch, websiteStatus, items } = this.articleActions(file);
      const previous = this.actions.get(view);
      if (
        previous?.file === file &&
        previous.uid === uid &&
        previous.blog === blog &&
        previous.clean === clean &&
        previous.watch === watch && previous.websiteStatus === websiteStatus &&
        previous.buttons.length === items.length && previous.buttons.every((button) => button.isConnected)
      )
        return;
      previous?.buttons.forEach((button) => button.remove());
      // Obsidian prepends each action to the note header.
      const buttons = items.reverse().map((action) => {
        const button = view.addAction(action.icon, action.title, () => {
          if (!action.disabled && view.file === file)
            this.perform(() => this.exclusive(action.run));
        });
        if (action.disabled) {
          button.setAttribute("aria-disabled", "true");
          button.tabIndex = -1;
        }
        button.addClass("bear-article-action");
        button.createSpan({ text: action.label });
        return button;
      });
      this.actions.set(view, { file, uid, blog, clean, watch, websiteStatus, buttons });
    });
    for (const [view, { buttons }] of this.actions)
      if (!active.has(view)) {
        buttons.forEach((button) => button.remove());
        this.actions.delete(view);
      }
  }
  private async saveOpenNote(file: TFile) {
    const workspace = this.app.workspace;
    const active = workspace.getActiveViewOfType(MarkdownView);
    if (active?.file === file) return active.save();
    for (const leaf of workspace.getLeavesOfType("markdown")) {
      if (leaf.view instanceof MarkdownView && leaf.view.file === file)
        return leaf.view.save();
    }
  }
  private async publish(file: TFile) {
    if (this.isTemplate(file.path)) return;
    const profile = await this.selectBlog(file);
    if (!profile) return;
    await this.saveOpenNote(file);
    const api = this.api(profile),
      { props, content } = readNote(await this.app.vault.read(file));
    if (this.isHomeNote(file)) return;
    const link = this.localLink(file, props, profile.subdomain);
    let previous: Post | undefined;
    if (link) {
      try {
        previous = await api.getPost(link.uid);
      } catch (e) {
        if (!(e instanceof BearHttpError && e.status === 404)) throw e;
      }
    }
    if (link?.published && !previous) {
      const keptLocalPost = await this.unlinkDeletedPost(profile, link.uid, file);
      new Notice(strings.alreadyRemoved(keptLocalPost));
      return;
    }
    if (link?.pending && previous?.publish) {
      await this.recordPublished(file, profile, previous);
      return;
    }
    if (link?.published && previous && !previous.publish) {
      new Notice(strings.notPublished);
      return;
    }
    const lastModified = link?.lastModified ?? props.bear_last_modified;
    if (link?.published && previous?.last_modified && previous.last_modified !== lastModified) {
      await this.saveOpenNote(file);
      const local = readNote(await this.app.vault.read(file));
      const images = !!this.mediaFor(profile, file.path, local.props);
      await this.syncChangedPost(profile, previous, file, local, images, link.syncedRevision);
      return;
    }
    if (previous && !link?.published && typeof lastModified === "string" &&
        previous.last_modified !== lastModified &&
        !(await confirmAction(this.app, strings.remoteChanged, strings.overwriteBody, strings.publishShort))) return;
    await this.writePost(file, profile, { props, content }, previous,
      link?.syncedRevision, !!link?.published && !link.pending);
  }
  private async writePost(file: TFile, profile: BlogProfile, { props, content }: ReturnType<typeof readNote>,
    previous?: Post, baseline?: string, skipUnchanged = false) {
    const api = this.api(profile);
    const previousTime = this.localLink(file, props, profile.subdomain)?.publicationTime;
    const localFields = noteFields(props, file.basename, content, previousTime);
    if (!previous && !localFields.slug && file.parent) {
      const folder = manuscriptSection(profile.root, file.parent.path, file.basename, props.is_page === true);
      const slug = sectionSlug(profile.root, folder, localFields.title);
      if (slug) localFields.slug = slug;
    }
    const revision = await this.revisionForFields(file, localFields, baseline);
    if (skipUnchanged && baseline === revision) return;
    const fields = await preparePublication(
      this.app,
      api,
      file,
      this.mediaFor(profile, file.path, props),
      { ...localFields },
      media => this.savePostMedia(profile, file.path, media),
    );
    if (
      previous?.published_date &&
      Date.parse(previous.published_date) > Date.now()
    )
      fields.published_date = new Date().toISOString();
    if (!fields.slug) delete fields.slug;
    const saved = previous
      ? await api.updatePost(previous.uid, fields)
      : await api.createPost(fields);
    // Bear fills the slug and publication time when a note leaves them blank.
    const assigned: { slug?: string; published_date?: string } = {};
    if (saved.slug && saved.slug !== props.slug) assigned.slug = saved.slug;
    const time = publicationTime(saved.published_date, previousTime);
    const displayedDate = time?.local ?? saved.published_date;
    if (displayedDate && displayedDate !== props.published_date) assigned.published_date = displayedDate;
    const savedProps = postProperties({ ...props, ...assigned }, file.basename);
    const synced = await this.revisionForFields(file, noteFields(savedProps, file.basename, content, time), baseline);
    await this.recordPublished(file, profile, saved, synced, fm => {
      if (assigned.slug && fm.slug === props.slug) fm.slug = assigned.slug;
      if (assigned.published_date && fm.published_date === props.published_date)
        fm.published_date = assigned.published_date;
    });
    new Notice(previous?.publish ? strings.updated : strings.publishedNotice);
  }
  private async recordPublished(
    file: TFile,
    blog: BlogProfile,
    post: PostSummary,
    revision?: string,
    applyAssigned?: (fm: Properties) => void,
  ) {
    const entry = bindPublishedNote(this.settings.links, blog.subdomain, post.uid, file.path);
    entry.pending = true;
    entry.lastModified = post.last_modified;
    entry.url = post.url;
    entry.publicationTime = publicationTime(post.published_date, entry.publicationTime);
    const media = this.mediaFor(blog, file.path, this.properties(file));
    if (media) await this.savePostMedia(blog, file.path, media);
    await this.persist();
    await this.normalizeFrontmatter(file, applyAssigned);
    entry.pending = false;
    entry.syncedMtime = revision ? file.stat.mtime : undefined;
    entry.syncedRevision = revision;
    await this.persist();
  }
  private removePublishedNote(blog: BlogProfile, uid: string, file: TFile) {
    const title = this.properties(file).title;
    return this.removePublished(blog, {
      uid,
      title: typeof title === "string" && title.trim() ? title.trim() : file.basename,
    }, file);
  }
  private async removePublished(
    blog: BlogProfile,
    { uid, title }: Pick<PostSummary, "uid" | "title">,
    file?: TFile,
  ) {
    if (!(await confirmDeletion(this.app, title, blogHostname(blog.subdomain), !!file)))
      return;
    const api = this.api(blog);
    if (file) await this.saveOpenNote(file);
    let post: PostSummary | undefined;
    let deleted = false;
    try {
      post = await api.getPost(uid);
    } catch (e) {
      if (!(e instanceof BearHttpError && e.status === 404)) throw e;
    }
    if (post) {
      if (
        !post.publish ||
        (post.published_date && Date.parse(post.published_date) > Date.now())
      ) {
        if (file) {
          const link = this.settings.links.find(
            (l) => l.domain === blog.subdomain && l.uid === uid,
          );
          if (link) {
            link.published = false;
            link.pending = false;
            await this.persist();
          }
        }
        new Notice(post.publish ? strings.scheduledNoDelete : strings.notPublished);
        return;
      }
      try {
        await api.deletePost(uid);
        deleted = true;
      } catch (e) {
        if (!(e instanceof BearHttpError && e.status === 404)) throw e;
      }
    }
    const keptLocalPost = await this.unlinkDeletedPost(blog, uid, file);
    new Notice(deleted ? strings.postDeleted(keptLocalPost) : strings.alreadyRemoved(keptLocalPost));
  }
  private async unlinkDeletedPost(blog: BlogProfile, uid: string, file?: TFile) {
    const entry = this.settings.links.find(
      (l) => l.domain === blog.subdomain && l.uid === uid,
    );
    let owner = file ?? (entry && this.app.vault.getFileByPath(entry.path));
    if (!owner) {
      for (const note of blogNotes(this.app.vault.getFolderByPath(blog.root))) {
        const fm = this.properties(note);
        if (fm.bear_blog === blog.subdomain && fm.bear_uid === uid) {
          owner = note;
          break;
        }
      }
    }
    if (entry) {
      entry.deleted = true;
      entry.pending = false;
      entry.published = false;
      await this.persist();
    }
    if (owner) {
      const { props } = readNote(await this.app.vault.read(owner));
      if (entry?.path === owner.path || (props.bear_blog === blog.subdomain && props.bear_uid === uid)) {
        if ("bear_uid" in props || "publish" in props) {
          const media = this.mediaFor(blog, owner.path, props);
          if (media) await this.savePostMedia(blog, owner.path, media);
          await this.normalizeFrontmatter(owner);
        }
        return true;
      }
    }
    return false;
  }
  api(profile: BlogProfile, key?: string) {
    return new BearApi(
      profile.subdomain,
      key ?? this.app.secretStorage.getSecret(profile.secretName) ?? "",
      (request) => requestUrl({ ...request, throw: false }),
    );
  }
}
function pickBlog(app: App, blogs: BlogProfile[]) {
  return new Promise<BlogProfile | undefined>((resolve) => {
    class Pick extends SuggestModal<BlogProfile> {
      getSuggestions(query: string) {
        return blogs.filter((b) => b.subdomain.includes(query.toLowerCase()));
      }
      renderSuggestion(blog: BlogProfile, el: HTMLElement) {
        el.setText(blog.subdomain);
      }
      onChooseSuggestion(blog: BlogProfile) {
        resolve(blog);
      }
      onClose() {
        super.onClose();
        window.setTimeout(() => resolve(undefined), 0);
      }
    }
    const modal = new Pick(app);
    modal.setPlaceholder(strings.chooseBlog);
    modal.open();
  });
}

class BearSettings extends PluginSettingTab {
  private adding = false;
  constructor(private owner: BearPublisher) {
    super(owner.app, owner);
  }
  getSettingDefinitions() {
    const aliases = [strings.apiUrl, strings.apiKey, strings.folderName, strings.chooseFolder];
    const connection = (blog?: BlogProfile): SettingDefinitionRender => ({
      name: blog ? blogHostname(blog.subdomain) : strings.connectBlog,
      aliases: blog ? [...aliases, strings.testConnection, strings.changeKey, strings.importPost, strings.template, strings.disconnect] : aliases,
      render: (setting) => {
        setting.settingEl.addClass("bear-settings-row");
        this.connection(setting.controlEl, blog);
      },
    });
    const rows = this.owner.settings.blogs.map(connection);
    if (this.adding || !rows.length) rows.push(connection());
    else rows.push({
      name: strings.addBlog,
      render: (setting) => {
        setting.settingEl.addClass("bear-add-blog");
        setting.addButton((button) => button.setButtonText(strings.addBlog).onClick(() => {
          this.adding = true;
          this.update();
        }));
      },
    });
    return rows;
  }

  updateFolderLabel(blog: BlogProfile) {
    const selector = `[data-bear-blog-folder="${blog.subdomain}"]`;
    this.containerEl?.querySelectorAll<HTMLElement>(selector).forEach(label => label.setText(blog.root));
  }

  private connection(containerEl: HTMLElement, blog?: BlogProfile) {
    const { owner } = this;
    containerEl.addClass("bear-settings");
    if (blog) {
      this.connectedBlog(containerEl, blog);
      return;
    }
    const form = containerEl.createEl("form", { cls: "bear-connection" });
    const fields = form.createDiv({ cls: "bear-credentials" });
    const domain = fields
      .createEl("label", { text: strings.apiUrl })
      .createEl("input", {
        type: "text", placeholder: apiEndpoint("writer"),
        attr: { required: "true", spellcheck: "false" },
      });
    const key = this.keyInput(fields, strings.apiKey);
    const hint = fields.createEl("small", {
      cls: "bear-key-hint", text: strings.keyStorage,
      attr: { id: "bear-key-hint-" + crypto.randomUUID() },
    });
    key.setAttribute("aria-describedby", hint.id);
    const folderRow = form.createDiv({ cls: "bear-folder-row" });
    const folder = folderRow.createEl("label", { text: strings.folderName }).createEl("input", {
      type: "text", placeholder: strings.sameAsDomain,
    });
    const browse = folderRow.createEl("button", { text: strings.chooseFolder, attr: { type: "button" } });
    browse.onclick = () => chooseFolder(this.app, path => { folder.value = path; });
    const actions = form.createDiv({ cls: "bear-form-actions" });
    if (owner.settings.blogs.length) {
      actions.createEl("button", { text: strings.cancel, attr: { type: "button" } }).onclick = () => {
        this.adding = false;
        this.update();
      };
    }
    const submit = actions.createEl("button", {
      text: strings.connectBlog,
      cls: "mod-cta", attr: { type: "submit" },
    });
    let connecting = false;
    const refreshControls = () => {
      const name = blogDomain(domain.value);
      const disabled = connecting || !name || !key.value.trim();
      folder.placeholder = name || strings.sameAsDomain;
      folder.disabled = disabled;
      browse.disabled = disabled;
      submit.disabled = disabled;
    };
    fields.oninput = refreshControls;
    refreshControls();
    form.onsubmit = (e) => {
      e.preventDefault();
      if (submit.disabled) return;
      owner.perform(async () => {
        connecting = true;
        refreshControls();
        try {
          const name = blogDomain(domain.value);
          if (!name) throw Error(strings.enterSubdomain);
          const root = folder.value.trim() || name;
          if (!validRoot(root)) throw Error(strings.invalidFolder);
          if (
            owner.settings.blogs.some(
              (b) => b.subdomain === name || overlappingRoots(b.root, root),
            )
          )
            throw Error(strings.duplicateBlog);
          if (this.app.vault.getFileByPath(root))
            throw Error(strings.invalidFolder);
          const profile: BlogProfile = {
            subdomain: name,
            root,
            secretName: `bear-blog-${name}`,
          };
          const value = key.value.trim();
          await owner.api(profile, value).getBlog();
          if (value !== this.app.secretStorage.getSecret(profile.secretName))
            this.app.secretStorage.setSecret(profile.secretName, value);
          owner.settings.blogs.push(profile);
          await owner.persist();
          new Notice(strings.connected(blogHostname(profile.subdomain)));
          this.adding = false;
          this.update();
          await owner.ensureFolder(profile.root);
        } finally {
          connecting = false;
          refreshControls();
        }
      });
    };
  }

  private keyInput(container: HTMLElement, label: string) {
    return container.createEl("label", { text: label }).createEl("input", {
      type: "password", attr: { autocomplete: "off", required: "true", spellcheck: "false" },
    });
  }

  private storedKey(container: HTMLElement, blog: BlogProfile) {
    container.empty();
    const hasKey = Boolean(this.app.secretStorage.getSecret(blog.secretName));
    const row = container.createDiv({ cls: "bear-key-row" });
    const status = row.createDiv({ cls: "bear-key-state" });
    status.createSpan({ text: strings.apiKey });
    const entry = status.createDiv({ text: hasKey ? strings.keychainEntry : strings.keyMissing });
    entry.createSpan({ text: blog.secretName, cls: "bear-key-name" });
    const buttons = row.createDiv({ cls: "bear-form-actions" });
    const test = buttons.createEl("button", { type: "button", text: strings.testConnection });
    test.disabled = !hasKey;
    test.onclick = () => this.owner.perform(async () => {
      test.disabled = true;
      try {
        await this.owner.api(blog).getBlog();
        new Notice(strings.connected(blogHostname(blog.subdomain)));
      } finally {
        test.disabled = false;
      }
    });
    const edit = buttons.createEl("button", {
      type: "button", text: hasKey ? strings.changeKey : strings.enterKey,
    });
    edit.onclick = () => this.editKey(container, blog);
    return edit;
  }

  private editKey(container: HTMLElement, blog: BlogProfile) {
    container.empty();
    const form = container.createEl("form", { cls: "bear-connection bear-key-row" });
    const key = this.keyInput(form, strings.newKey);
    const buttons = form.createDiv({ cls: "bear-form-actions" });
    buttons.createEl("button", { attr: { type: "button" }, text: strings.cancel }).onclick =
      () => this.storedKey(container, blog).focus();
    const submit = buttons.createEl("button", {
      attr: { type: "submit" }, cls: "mod-cta", text: strings.verifyAndSave,
    });
    form.onsubmit = event => {
      event.preventDefault();
      if (submit.disabled) return;
      this.owner.perform(async () => {
        submit.disabled = true;
        key.readOnly = true;
        try {
          const value = key.value.trim();
          await this.owner.api(blog, value).getBlog();
          if (!form.isConnected) return;
          this.app.secretStorage.setSecret(blog.secretName, value);
          this.storedKey(container, blog).focus();
        } finally {
          submit.disabled = false;
          key.readOnly = false;
        }
      });
    };
    key.focus();
  }

  private connectedBlog(containerEl: HTMLElement, blog: BlogProfile) {
    const { owner } = this;
    this.storedKey(containerEl.createDiv(), blog);
    const row = containerEl.createDiv({ cls: "bear-folder-row" });
    const location = row.createDiv({ cls: "bear-current-folder" });
    location.createSpan({ text: strings.folderName });
    location.createEl("strong", {
      text: blog.root, attr: { "data-bear-blog-folder": blog.subdomain },
    });
    const select = row.createEl("button", {
      text: strings.chooseFolder,
    });
    select.onclick = () =>
      chooseFolder(this.app, (path) =>
        owner.perform(async () => {
          if (
            !validRoot(path) ||
            owner.settings.blogs.some(
              (b) => b !== blog && overlappingRoots(b.root, path),
            )
          )
            throw Error(strings.duplicateBlog);
          blog.root = path;
          await owner.ensureFolder(blog.root);
          await owner.persist();
          owner.refreshActions();
          this.update();
        }),
      );
    const info = containerEl.createDiv({ cls: "bear-blog-actions" });
    const importButton = info.createEl("button", {
      text: strings.importPost,
    });
    importButton.onclick = () => owner.perform(async () => owner.openImport(blog));
    const template = info.createEl("button", { text: strings.template });
    template.onclick = () => owner.perform(() => owner.importExample(blog));
    const remove = info.createEl("button", {
      text: strings.disconnect,
      cls: "mod-warning",
    });
    remove.onclick = () =>
      owner.perform(async () => {
        const confirmed = await confirmAction(
          this.app,
          strings.disconnectTitle(blogHostname(blog.subdomain)),
          strings.disconnectEffect,
          strings.disconnect,
        );
        if (!confirmed) return;
        owner.settings.blogs = owner.settings.blogs.filter((b) => b !== blog);
        await owner.persist();
        owner.refreshActions();
        this.update();
      });
  }
}
