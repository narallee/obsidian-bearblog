import { App, Notice, type TFile } from "obsidian";
import { BearApi, type PostSummary } from "./api";
import { strings } from "./i18n";
import { BearModal, action, paginate, message } from "./ui";

type ImportNote = (uid: string, images: boolean) => Promise<TFile | undefined>;

type PickerAction =
  | { remove: (post: PostSummary) => Promise<void> }
  | {
      importNote: ImportNote;
    };
type PostPage = Awaited<ReturnType<BearApi["listPosts"]>>;

export class PublishedPicker extends BearModal {
  private images = true;
  private selected = new Map<string, string>();
  private errors = new Map<string, string>();

  constructor(
    app: App,
    private api: BearApi,
    private operation: PickerAction,
  ) {
    super(app);
  }
  onOpen() {
    super.onOpen();
    const heading =
      "remove" in this.operation ? strings.deletePublished : strings.importPost;
    this.setTitle(heading);
    this.modalEl.addClass("bear-picker");
    void this.run(() => this.page(1));
  }
  private async page(number: number) {
    const result = await this.api.listPosts(number, "published");
    if (this.active) this.render(result);
  }
  private render(result: PostPage) {
    const el = this.contentEl;
    el.empty();
    el.createDiv({
      cls: "bear-blog-host",
      text: this.api.subdomain + ".bearblog.dev",
    });
    if (!result.posts.length) el.createEl("p", { text: strings.noPublished });
    if ("remove" in this.operation) {
      const { remove } = this.operation;
      for (const post of result.posts) {
        const button = action(el, post.title, () => {
          this.close();
          void remove(post).catch((e) => new Notice(message(e), 8000));
        });
        button.addClass("bear-item");
      }
      this.pagination(el, result);
      return;
    }
    const { importNote } = this.operation;
    const options = el.createDiv({ cls: "bear-picker-options" });
    const all = this.checkbox(options, strings.selectPage);
    const media = this.checkbox(options, strings.downloadImages);
    media.checked = this.images;
    media.onchange = () => {
      this.images = media.checked;
    };

    const list = el.createDiv({ cls: "bear-post-list" });
    const inputs = new Map<string, HTMLInputElement>();
    for (const post of result.posts) {
      const input = this.checkbox(list, post.title, post);
      input.checked = this.selected.has(post.uid);
      input.onchange = () => {
        if (input.checked) this.selected.set(post.uid, post.title);
        else this.selected.delete(post.uid);
        refresh();
      };
      inputs.set(post.uid, input);
    }
    this.pagination(el, result);
    const feedback = el.createDiv({
      cls: "bear-import-feedback",
      attr: { role: "status" },
    });
    for (const error of this.errors.values())
      feedback.createDiv({ text: error });
    const footer = el.createDiv({ cls: "bear-modal-footer" });
    action(footer, strings.cancel, () => this.close());
    const submit = action(
      footer,
      strings.importSelected,
      () => {
        void this.run(() => this.importSelected(result, submit, importNote));
      },
      "mod-cta",
    );
    const refresh = () => {
      const checked = [...inputs.values()].filter(
        (input) => input.checked,
      ).length;
      all.checked = checked > 0 && checked === inputs.size;
      all.indeterminate = checked > 0 && checked < inputs.size;
      all.disabled = inputs.size === 0;
      submit.disabled = this.selected.size === 0;
      submit.setText(
        this.selected.size
          ? strings.importCount(this.selected.size)
          : strings.importSelected,
      );
    };
    all.onchange = () => {
      for (const post of result.posts) {
        inputs.get(post.uid)!.checked = all.checked;
        if (all.checked) this.selected.set(post.uid, post.title);
        else this.selected.delete(post.uid);
      }
      refresh();
    };
    refresh();
  }
  private async importSelected(
    result: PostPage,
    submit: HTMLButtonElement,
    importNote: ImportNote,
  ) {
    const ids = [...this.selected.keys()];
    if (!ids.length) return;
    this.errors.clear();
    let imported = 0;
    let lastFile: TFile | undefined;
    for (const [i, uid] of ids.entries()) {
      if (!this.active) return;
      submit.setText(strings.importProgress(i + 1, ids.length));
      try {
        const file = await importNote(uid, this.images);
        this.selected.delete(uid);
        if (file) {
          imported++;
          lastFile = file;
        }
      } catch (error) {
        this.errors.set(uid, this.selected.get(uid) + " — " + message(error));
      }
    }
    if (!this.active) return;
    if (imported) new Notice(strings.importFinished(imported));
    if (this.errors.size) {
      this.render(result);
      return;
    }
    this.close();
    if (ids.length === 1 && lastFile)
      await this.app.workspace.getLeaf(false).openFile(lastFile);
  }
  private checkbox(parent: HTMLElement, text: string, post?: PostSummary) {
    const label = parent.createEl("label", {
      cls: post ? "bear-post-option" : "bear-check",
    });
    const input = label.createEl("input", { type: "checkbox" });
    label.createSpan({ text });
    if (post?.published_date) {
      const date = new Date(post.published_date);
      if (!Number.isNaN(date.valueOf()))
        label.createEl("time", {
          text: date.toLocaleDateString(
            label.ownerDocument.documentElement.lang || undefined,
          ),
          attr: { datetime: post.published_date },
        });
    }
    return input;
  }
  private pagination(el: HTMLElement, result: PostPage) {
    if (result.next_page !== null || result.page > 1)
      paginate(el, result, (n) => void this.run(() => this.page(n)));
  }
}
