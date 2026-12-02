import { App, Modal, SuggestModal, TFile, TFolder } from "obsidian";
import { strings } from "./i18n";
import { action, row } from "./ui";

export function* blogNotes(folder: TFolder | null): Generator<TFile> {
  if (!folder) return;
  for (const child of folder.children) {
    if (child instanceof TFolder) yield* blogNotes(child);
    else if (child instanceof TFile && child.extension === "md") yield child;
  }
}

export function chooseFolder(app: App, select: (path: string) => void) {
  class FolderPicker extends SuggestModal<TFolder> {
    private folders = app.vault
      .getAllFolders()
      .sort((a, b) => a.path.localeCompare(b.path));
    getSuggestions(query: string) {
      return this.folders.filter((f) =>
        f.path.toLowerCase().includes(query.toLowerCase()),
      );
    }
    renderSuggestion(folder: TFolder, el: HTMLElement) {
      el.setText(folder.path);
    }
    onChooseSuggestion(folder: TFolder) {
      select(folder.path);
    }
  }
  const picker = new FolderPicker(app);
  picker.setPlaceholder(strings.folderName);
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

export function reviewImport(
  app: App,
  path: string,
  local: string,
  remote: string,
) {
  return new Promise<boolean>((resolve) => {
    class Review extends Modal {
      onOpen() {
        this.setTitle(strings.reviewImport);
        this.contentEl.createEl("p", { text: path });
        const versions = this.contentEl.createDiv({ cls: "bear-versions" });
        for (const [label, text] of [
          [strings.localVersion, local],
          [strings.websiteVersion, remote],
        ]) {
          const section = versions.createDiv();
          section.createEl("strong", { text: label });
          section.createEl("pre", { text });
        }
        const buttons = row(this.contentEl);
        action(buttons, strings.cancel, () => this.close());
        action(
          buttons,
          strings.useWebsite,
          () => {
            resolve(true);
            this.close();
          },
          "mod-cta",
        );
      }
      onClose() {
        resolve(false);
      }
    }
    new Review(app).open();
  });
}

export function calendarDay(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
