import { type App, Notice, type TFile } from "obsidian";
import type { BearApi, Blog } from "./api";
import { strings } from "./i18n";
import { documentText, importImages } from "./import";
import { imageCache, publicationRevision, type Properties } from "./notes";
import { prepareImages, readNote, resolveNoteImage } from "./posts";
import type { HomeLink } from "./profiles";
import { reviewVersions } from "./workspace";

const homeProperties = ["title", "favicon"] as const;
const legacyProperties = ["bear_home", "bear_blog", "bear_home_revision", "bear_media_blog", "bear_media"];
type HomeFields = { title: string; favicon: string; content: string };
type HomeAction = "import" | "update" | "migrate";

function websiteFields(blog: Blog): HomeFields {
  return { title: blog.title ?? "", favicon: blog.favicon ?? "", content: blog.content ?? "" };
}

function noteFields(props: Properties, content: string, website: HomeFields): HomeFields {
  const fields = { ...website, content };
  for (const key of homeProperties) {
    if (!(key in props)) continue;
    const value = props[key] ?? "";
    if (typeof value !== "string") throw Error(strings.textRequired(key));
    fields[key] = value;
  }
  return fields;
}

async function legacyRevision(body: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body.replace(/\r\n/g, "\n")));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function syncHome(
  app: App, api: BearApi, home: HomeLink, file: TFile | null, action: HomeAction,
  images: boolean, save: () => Promise<void>,
) {
  const original = file ? await app.vault.read(file) : "";
  const note = readNote(original);
  const legacy = note.props.bear_home === true && note.props.bear_blog === api.subdomain;
  if (action === "migrate" && !legacy) return file ?? undefined;
  const website = websiteFields(await api.getBlog());
  const local = noteFields(note.props, note.content, website);
  const resolveImage = (path: string) => file ? resolveNoteImage(app, file, path) : null;
  const remoteRevision = await publicationRevision(website, () => null);
  const localRevision = await publicationRevision(local, resolveImage);
  const props = { ...note.props };
  if (legacy) {
    if (await legacyRevision(website.content) === props.bear_home_revision) home.remoteRevision = remoteRevision;
    if (await legacyRevision(local.content) === props.bear_home_revision) home.localRevision = localRevision;
    if (props.bear_media) home.media = Object.fromEntries(imageCache(props.bear_media));
    for (const key of legacyProperties) delete props[key];
  }
  const write = async (fields: HomeFields) => {
    const text = documentText({ ...props, title: fields.title, favicon: fields.favicon }, fields.content);
    if (!file) file = await app.vault.create(home.path, text);
    else if (text !== original) await app.vault.modify(file, text);
    return file;
  };
  if (action === "migrate") {
    await save();
    return write(local);
  }
  const remoteChanged = home.remoteRevision !== remoteRevision;
  const localChanged = home.localRevision !== localRevision;
  if (file && !legacy && action === "update" && !remoteChanged && !localChanged) return file;
  let source: "website" | "local" = "website";
  if (file && remoteChanged && localChanged && localRevision !== remoteRevision) {
    const choice = await reviewVersions(app, file.path,
      { props: local, content: local.content }, { props: website, content: website.content }, homeProperties);
    if (!choice) return;
    source = choice;
  } else if (file && !remoteChanged && localChanged) {
    if (action === "import") {
      if (legacy) { await save(); await write(local); }
      return file;
    }
    source = "local";
  }

  const media: Properties = { bear_media_blog: api.subdomain, bear_media: home.media };
  if (source === "local" && file) {
    const fields = { ...local };
    await prepareImages(app, api, file, media, fields, async entries => {
      home.media = entries;
      await save();
    });
    const patch: Partial<HomeFields> = {};
    for (const key of ["title", "favicon", "content"] as const) {
      if (fields[key] !== website[key]) patch[key] = fields[key];
    }
    const saved = Object.keys(patch).length ? { ...fields, ...await api.updateBlog(patch) } : website;
    const result = websiteFields(saved);
    const localResult = { ...result, content: local.content };
    await write(localResult);
    home.remoteRevision = await publicationRevision(result, () => null);
    home.localRevision = await publicationRevision(localResult, resolveImage);
    await save();
    new Notice(strings.homeUpdated);
    return file;
  }

  const folder = file?.parent?.path ?? home.path.slice(0, home.path.lastIndexOf("/"));
  const downloaded = images ? await importImages(app, api, website, folder, media) : { content: website.content, failed: 0 };
  const imported = { ...website, content: downloaded.content };
  const manuscript = await write(imported);
  if (media.bear_media) home.media = Object.fromEntries(imageCache(media.bear_media));
  home.remoteRevision = remoteRevision;
  home.localRevision = await publicationRevision(imported, resolveImage);
  await save();
  if (downloaded.failed) new Notice(strings.imagesKeptOnline(downloaded.failed));
  return manuscript;
}
