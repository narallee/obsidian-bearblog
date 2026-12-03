import { App, Modal, stringifyYaml, SuggestModal, TFile, TFolder } from "obsidian";
import { strings } from "./i18n";
import type { Properties } from "./notes";
import { action, row } from "./ui";

export function* blogNotes(folder: TFolder | null): Generator<TFile> {
  if (!folder) return;
  for (const child of folder.children) {
    if (child instanceof TFolder) yield* blogNotes(child);
    else if (child instanceof TFile && child.extension === "md") yield child;
  }
}

function importFolderPaths(app: App, root: string) {
  const parent = app.vault.getFolderByPath(root);
  const folders = parent ? [parent] : [];
  for (const folder of folders) {
    for (const child of folder.children) {
      if (child instanceof TFolder && child.path !== root + "/Template")
        folders.push(child);
    }
  }
  return parent ? folders.map(folder => folder.path) : [root];
}

export function chooseFolder(
  app: App,
  select: (path: string) => void,
  root?: string,
) {
  const paths = root ? importFolderPaths(app, root) : app.vault.getAllFolders().map(f => f.path);
  paths.sort((a, b) => a.localeCompare(b));
  class FolderPicker extends SuggestModal<string> {
    getSuggestions(query: string) {
      const search = query.toLowerCase();
      return paths.filter(path => path.toLowerCase().includes(search));
    }
    renderSuggestion(path: string, el: HTMLElement) { el.setText(path); }
    onChooseSuggestion(path: string) { select(path); }
  }
  const picker = new FolderPicker(app);
  picker.setPlaceholder(root ? strings.importTo : strings.folderName);
  picker.open();
}

export function askTitle(app: App) {
  return new Promise<string | undefined>((resolve) => {
    class TitleModal extends Modal {
      onOpen() {
        this.setTitle(strings.newPost);
        const form = this.contentEl.createEl("form", {
          cls: "bear-title-form",
        });
        const input = form.createEl("input", {
          type: "text",
          placeholder: strings.articleTitle,
          attr: { required: "true", "aria-label": strings.articleTitle },
        });
        form.createEl("button", {
          text: strings.create,
          cls: "mod-cta",
          type: "submit",
        });
        form.onsubmit = (event) => {
          event.preventDefault();
          if (!input.value.trim()) return;
          resolve(input.value.trim());
          this.close();
        };
        input.focus();
      }
      onClose() {
        resolve(undefined);
      }
    }
    new TitleModal(app).open();
  });
}

export function chooseManuscript(app: App, files: TFile[]) {
  return new Promise<TFile | "new" | undefined>((resolve) => {
    class MatchModal extends Modal {
      onOpen() {
        this.setTitle(strings.linkExisting);
        this.contentEl.createEl("p", { text: strings.keepLocalText });
        for (const file of files) {
          action(this.contentEl, file.path, () => {
            resolve(file);
            this.close();
          }).addClass("bear-item");
        }
        const buttons = row(this.contentEl);
        action(buttons, strings.cancel, () => this.close());
        action(buttons, strings.importSeparate, () => {
          resolve("new");
          this.close();
        });
        this.modalEl.addClass("bear-panel");
      }
      onClose() {
        resolve(undefined);
      }
    }
    new MatchModal(app).open();
  });
}

export async function reviewVersions(
  app: App, path: string,
  local: { props: Properties; content: string }, remote: { props: Properties; content: string },
  fields: readonly string[],
) {
  const { compareText, renderComparison } = await import("./comparison");
  const changed = fields.filter(key =>
    JSON.stringify(local.props[key] ?? "") !== JSON.stringify(remote.props[key] ?? ""),
  );
  const yaml = (props: Properties) => stringifyYaml(
    Object.fromEntries(changed.map(key => [key, props[key] ?? null])),
  ).trimEnd();
  const properties = changed.length ? compareText(yaml(local.props), yaml(remote.props)) : null;
  const body = compareText(local.content, remote.content);
  return new Promise<"local" | "website" | undefined>((resolve) => {
    class Review extends Modal {
      onOpen() {
        this.modalEl.addClass("bear-review");
        this.setTitle(strings.reviewImport);
        this.contentEl.createDiv({ text: path, cls: "bear-blog-host" });
        const form = this.contentEl.createEl("form");
        const versions = form.createDiv({ cls: "bear-versions",
          attr: { role: "radiogroup", "aria-label": strings.reviewImport } });
        let selected: "local" | "website" | undefined;
        for (const [label, side] of [
          [strings.localVersion, "local"], [strings.websiteVersion, "website"],
        ] as const) {
          const option = versions.createEl("label", { cls: "bear-version-option" });
          const radio = option.createEl("input", { type: "radio",
            attr: { name: "version", value: side, "aria-label": label } });
          const card = option.createSpan({ cls: "bear-version-card" });
          card.createEl("strong", { text: label, cls: "bear-version-heading" });
          const preview = card.createSpan({ cls: "bear-version-preview" });
          if (properties) renderComparison(preview.createSpan({ cls: "bear-diff-properties" }), properties[side]);
          renderComparison(preview, body[side]);
          radio.onchange = () => {
            selected = side;
            update.disabled = false;
          };
        }
        const buttons = form.createDiv({ cls: "bear-modal-footer" });
        const cancel = action(buttons, strings.cancel, () => this.close());
        const update = buttons.createEl("button", { text: strings.updateShort, attr: { type: "submit" }, cls: "mod-cta" });
        update.disabled = true;
        form.onsubmit = (event) => {
          event.preventDefault();
          if (!selected) return;
          resolve(selected);
          this.close();
        };
        cancel.focus();
      }
      onClose() { resolve(undefined); }
    }
    new Review(app).open();
  });
}
