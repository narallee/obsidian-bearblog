import en from "./locales/en.ts";
import zhHans from "./locales/zh-Hans.ts";
import zhHant from "./locales/zh-Hant.ts";

export let strings = en;

export function setLanguage(language: string) {
  const [base, ...parts] = language
    .toLowerCase()
    .replaceAll("_", "-")
    .split("-");
  if (base !== "zh") {
    strings = en;
    return;
  }
  const traditional =
    parts.includes("hant") ||
    (!parts.includes("hans") &&
      parts.some((part) => ["tw", "hk", "mo"].includes(part)));
  strings = traditional ? zhHant : zhHans;
}
