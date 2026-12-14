import { App, DropdownComponent, getLanguage, Setting, SettingGroup, TextComponent } from "obsidian";
import { strings } from "./i18n";
import { blogHostname, type BlogProfile } from "./profiles";
import { action, BearModal } from "./ui";

export class PostDefaultsModal extends BearModal {
  constructor(
    app: App, private blog: BlogProfile,
    private saveDefaults: (defaults: BlogProfile["postDefaults"]) => Promise<void>,
  ) {
    super(app);
  }

  onOpen() {
    super.onOpen();
    this.modalEl.addClass("bear-blog-settings");
    this.setTitle(strings.settings);
    this.titleEl.createSpan({ cls: "bear-blog-host", text: blogHostname(this.blog.subdomain) });
    const defaults = { ...this.blog.postDefaults };
    const group = new SettingGroup(this.contentEl).setHeading(strings.newPostDefaults);
    new Setting(group.listEl).setName(strings.discoverable).addToggle(toggle => {
      toggle.toggleEl.setAttribute("aria-label", strings.discoverable);
      toggle.setValue(defaults.discoverable).onChange(value => { defaults.discoverable = value; });
    });
    const language = this.languageField(group.listEl, defaults.lang);
    const buttons = this.contentEl.createDiv({ cls: "modal-button-container" });
    action(buttons, strings.cancel, () => this.close());
    action(buttons, strings.save, () => void this.run(async () => {
      await this.saveDefaults({ ...defaults, lang: language() });
      this.close();
    }), "mod-cta");
  }

  private languageField(group: HTMLElement, current: string) {
    const languageRow = new Setting(group).setName(strings.language);
    languageRow.controlEl.addClass("bear-language-control");
    const select = new DropdownComponent(languageRow.controlEl).addOption("", strings.blogLanguage);
    select.selectEl.setAttribute("aria-label", strings.language);
    const names = new Intl.DisplayNames([getLanguage().replaceAll("_", "-")], { type: "language" });
    const presets = ["en", "zh-CN", "zh-TW", "ja", "ko", "fr", "de", "es"];
    for (const code of presets) {
      const name = code === "zh-CN" ? "zh-Hans" : code === "zh-TW" ? "zh-Hant" : code;
      select.addOption(code, names.of(name) ?? code);
    }
    const custom = current !== "" && !presets.includes(current);
    select.addOption("custom", strings.customLanguage).setValue(custom ? "custom" : current);
    const codeRow = new Setting(group).setName(strings.languageCode);
    codeRow.controlEl.addClass("bear-language-control");
    const code = new TextComponent(codeRow.controlEl).setPlaceholder(strings.languageCodeExample).setValue(custom ? current : "");
    code.inputEl.setAttribute("aria-label", strings.languageCode);
    code.inputEl.spellcheck = false;
    codeRow.settingEl.toggle(custom);
    select.onChange(value => {
      codeRow.settingEl.toggle(value === "custom");
      if (value === "custom") code.inputEl.focus();
    });
    return () => select.getValue() === "custom" ? code.getValue().trim() : select.getValue();
  }
}
