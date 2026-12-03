import { App, Notice, setIcon, type TFile } from "obsidian";
import { BearApi, type PostSummary } from "./api";
import { strings } from "./i18n";
import { blogHostname } from "./profiles";
import { sitePosts, siteTree, type SiteGroup, type SitePost } from "./site";
import { BearModal, action, paginate, message } from "./ui";
import { chooseFolder } from "./workspace";

export class PublishedPicker extends BearModal {
  constructor(app: App, private api: BearApi, private remove: (post: PostSummary) => Promise<void>) {
    super(app);
  }
  onOpen() {
    super.onOpen();
    this.setTitle(strings.deletePublished);
    void this.run(() => this.page(1));
  }
  private async page(page: number) {
    const result = await this.api.listPosts(page, "published");
    if (!this.active) return;
    const el = this.contentEl;
    el.empty();
    el.createDiv({ cls: "bear-blog-host", text: blogHostname(this.api.subdomain) });
    if (!result.posts.length) el.createEl("p", { text: strings.noPublished });
    for (const post of result.posts) {
      action(el, post.title, () => {
        this.close();
        void this.remove(post).catch(error => new Notice(message(error), 8000));
      }).addClass("bear-item");
    }
    if (result.next_page !== null || page > 1)
      paginate(el, result, n => void this.run(() => this.page(n)));
  }
}

type Item = SitePost | null; // The home page has no post UID.
type ImportOptions = {
  root: string;
  folder?: string;
  preview: (item: Item, folder: string | undefined, reserved: Set<string>) => string;
  importNote: (item: Item, images: boolean, folder?: string) => Promise<TFile | undefined>;
};

export class SiteImportPicker extends BearModal {
  private tree?: SiteGroup;
  private homeTitle = "";
  private images = true;
  private selected = new Set<Item>();
  private collapsed = new Set<string>();
  private errors = new Map<Item, string>();
  constructor(app: App, private api: BearApi, private options: ImportOptions) { super(app); }

  onOpen() {
    super.onOpen();
    this.setTitle(strings.importPost);
    this.modalEl.addClass("bear-picker");
    void this.run(async () => {
      const loading = this.contentEl.createDiv({ text: strings.loadingPosts, attr: { role: "status" } });
      try {
        // A failed home-page lookup should not prevent importing published posts.
        const [blog] = await Promise.all([this.api.getBlog().catch(() => undefined), this.loadTree()]);
        this.homeTitle = blog?.title?.trim() || this.api.subdomain;
      }
      finally { loading.remove(); }
      if (this.active) this.render();
    });
  }

  private async loadTree() {
    const posts: PostSummary[] = [];
    let page: number | null = 1;
    while (page !== null && this.active) {
      const result = await this.api.listPosts(page, "published");
      posts.push(...result.posts);
      page = result.next_page;
    }
    if (this.active) this.tree = siteTree(sitePosts(posts));
  }

  private render() {
    if (!this.tree) return;
    const el = this.contentEl;
    el.empty();
    const header = el.createDiv({ cls: "bear-import-header" });
    header.createDiv({ cls: "bear-blog-host", text: blogHostname(this.api.subdomain) });
    const destination = header.createDiv({ cls: "bear-import-destination" });
    const location = destination.createDiv();
    location.createDiv({ cls: "bear-field-caption", text: strings.importTo });
    const trail = location.createDiv({ cls: "bear-import-path" });
    setIcon(trail.createSpan(), "folder");
    const { root } = this.options;
    const path = trail.createSpan({ text: this.options.folder ?? root });
    action(destination, strings.changeFolder, () => chooseFolder(this.app, folder => {
      this.options.folder = folder;
      path.setText(folder);
      refresh();
    }, root));

    const bar = header.createDiv({ cls: "bear-picker-options" });
    const all = this.checkbox(bar, strings.selectAll);
    bar.createSpan({ cls: "bear-field-caption", text: strings.datePublished });
    const list = el.createDiv({ cls: "bear-post-list" });
    const rows = new Map<Item, { input: HTMLInputElement; path: HTMLElement }>();
    const groups = new Map<HTMLInputElement, Item[]>();
    const addRow = (parent: HTMLElement, item: Item) => {
      const label = parent.createEl("label", { cls: "bear-post-option" });
      const input = label.createEl("input", { type: "checkbox" });
      const text = label.createSpan({ cls: "bear-tree-title" });
      text.createSpan({ cls: "bear-tree-name", text: item?.post.title ?? this.homeTitle });
      const preview = text.createEl("small", { cls: "bear-tree-path" });
      rows.set(item, { input, path: preview });
      if (item?.post.published_date) {
        const date = new Date(item.post.published_date);
        if (Number.isFinite(+date))
          label.createEl("time", { text: date.toLocaleDateString(label.ownerDocument.documentElement.lang || undefined),
            attr: { datetime: item.post.published_date } });
      }
      input.onchange = () => select([item], input.checked);
    };
    const addGroup = (parent: HTMLElement, group: SiteGroup, name: string, key: string): Item[] => {
      const details = parent.createEl("details", { cls: "bear-tree-group" });
      details.open = !this.collapsed.has(key);
      details.ontoggle = () => {
        if (details.open) this.collapsed.delete(key);
        else this.collapsed.add(key);
      };
      const heading = details.createEl("summary");
      const input = this.checkbox(heading, name);
      const entries: Item[] = [...group.entries];
      for (const entry of group.entries) addRow(details, entry);
      for (const [childName, child] of group.children)
        entries.push(...addGroup(details, child, childName, key + "/" + childName));
      groups.set(input, entries);
      input.onchange = () => select(entries, input.checked);
      return entries;
    };
    addRow(list, null);
    for (const entry of this.tree.entries) addRow(list, entry);
    for (const [name, group] of this.tree.children) addGroup(list, group, name, name);
    const items = [...rows.keys()];
    groups.set(all, items);
    all.onchange = () => select(items, all.checked);
    const feedback = el.createDiv({ cls: "bear-import-feedback", attr: { role: "status" } });
    for (const error of this.errors.values()) feedback.createDiv({ text: error });
    const footer = el.createDiv({ cls: "bear-modal-footer" });
    const media = this.checkbox(footer, strings.downloadImages);
    media.checked = this.images;
    media.onchange = () => { this.images = media.checked; };
    const buttons = footer.createDiv({ cls: "bear-import-buttons" });
    action(buttons, strings.cancel, () => this.close());
    const submit = action(buttons, strings.importSelected, () => void this.run(() => this.importSelected(submit)), "mod-cta");
    const refresh = () => {
      const reserved = new Set<string>();
      for (const item of this.selected) {
        const target = this.options.preview(item, this.options.folder, reserved);
        rows.get(item)?.path.setText(target);
        reserved.add(target);
        reserved.add(target.slice(0, target.lastIndexOf("/")));
      }
      for (const [item, row] of rows) {
        const checked = this.selected.has(item);
        row.input.checked = checked;
        row.input.parentElement?.toggleClass("is-selected", checked);
        row.path.hidden = !checked;
      }
      for (const [input, entries] of groups) {
        const count = entries.filter(item => this.selected.has(item)).length;
        input.checked = count === entries.length;
        input.indeterminate = count > 0 && count < entries.length;
      }
      submit.disabled = this.selected.size === 0;
      submit.setText(this.selected.size
        ? strings.importCount(this.selected.size, this.selected.has(null))
        : strings.importSelected);
    };
    const select = (entries: Item[], checked: boolean) => {
      for (const item of entries) {
        if (checked) this.selected.add(item);
        else this.selected.delete(item);
      }
      refresh();
    };
    refresh();
  }

  private checkbox(parent: HTMLElement, text: string) {
    const label = parent.createEl("label", { cls: "bear-check" });
    const input = label.createEl("input", { type: "checkbox" });
    label.createSpan({ text });
    return input;
  }

  private async importSelected(submit: HTMLButtonElement) {
    const items = [...this.selected];
    this.errors.clear();
    let imported = 0;
    let importedHome = false;
    let lastFile: TFile | undefined;
    for (const [i, item] of items.entries()) {
      if (!this.active) return;
      submit.setText(strings.importProgress(i + 1, items.length));
      try {
        const file = await this.options.importNote(item, this.images, this.options.folder);
        this.selected.delete(item);
        if (file) {
          imported++;
          if (item === null) importedHome = true;
          lastFile = file;
        }
      } catch (error) {
        this.errors.set(item, (item?.post.title ?? this.homeTitle) + " — " + message(error));
      }
    }
    if (!this.active) return;
    if (imported) new Notice(strings.importFinished(imported, importedHome));
    if (this.errors.size) { this.render(); return; }
    this.close();
    if (items.length === 1 && lastFile) await this.app.workspace.getLeaf(false).openFile(lastFile);
  }
}
