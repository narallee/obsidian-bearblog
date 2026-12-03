import { strings } from "./i18n.ts";
import { App, Modal, Notice } from "obsidian";

export function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
export function action(
  parent: HTMLElement,
  label: string,
  click: () => void,
  style?: "mod-cta" | "mod-warning",
) {
  const button = parent.createEl("button", { text: label, cls: style });
  button.type = "button";
  button.onclick = click;
  return button;
}
export function row(parent: HTMLElement) {
  return parent.createDiv({ cls: "bear-actions" });
}
export function paginate(
  parent: HTMLElement,
  data: { page: number; next_page: number | null; count: number },
  load: (page: number) => void,
) {
  const bar = row(parent);
  action(bar, strings.previousPage, () => load(data.page - 1)).disabled =
    data.page === 1;
  bar.createSpan({ text: strings.paginationLabel(data.page, data.count) });
  const next = data.next_page;
  action(bar, strings.nextPage, () => {
    if (next !== null) load(next);
  }).disabled = next === null;
}

export class BearModal extends Modal {
  private busy = false;
  protected active = false;
  onOpen() {
    this.active = true;
    this.modalEl.addClass("bear-panel");
  }
  onClose() {
    this.active = false;
    this.contentEl.empty();
  }
  protected async run(work: () => Promise<void>) {
    if (this.busy) return;
    this.busy = true;
    this.contentEl.inert = true;
    this.contentEl.setAttribute("aria-busy", "true");
    try {
      await work();
    } catch (error) {
      new Notice(message(error), 8000);
      if (this.active && this.contentEl.childElementCount === 0)
        this.contentEl.createEl("p", { text: message(error) });
    } finally {
      this.busy = false;
      this.contentEl.inert = false;
      this.contentEl.removeAttribute("aria-busy");
    }
  }
}

export function confirmAction(
  app: App,
  title: string,
  detail: string | ((el: HTMLElement) => void),
  label: string,
) {
  return new Promise<boolean>((resolve) => {
    class Confirm extends Modal {
      onOpen() {
        this.setTitle(title);
        this.modalEl.addClass("bear-confirm");
        if (typeof detail === "string")
          this.contentEl.createEl("p", { text: detail });
        else detail(this.contentEl);
        const buttons = this.contentEl.createDiv({ cls: "bear-modal-footer" });
        const cancel = action(buttons, strings.cancel, () => this.close());
        cancel.focus();
        action(
          buttons,
          label,
          () => {
            resolve(true);
            this.close();
          },
          "mod-warning",
        );
      }
      onClose() {
        this.contentEl.empty();
        resolve(false);
      }
    }
    new Confirm(app).open();
  });
}

export function confirmDeletion(app: App, title: string, host: string, hasLocalPost: boolean) {
  return confirmAction(
    app,
    strings.deletePost,
    (el) => {
      const article = el.createDiv({ cls: "bear-delete-target" });
      article.createEl("strong", { text: title });
      article.createSpan({ text: host, cls: "bear-blog-host" });
      el.createEl("p", { text: strings.deleteEffect(hasLocalPost) });
    },
    strings.deleteItem,
  );
}
