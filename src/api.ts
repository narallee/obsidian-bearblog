import { strings } from "./i18n.ts";
export const postTextFields = [
  "slug",
  "alias",
  "canonical_url",
  "meta_description",
  "meta_image",
  "class_name",
  "lang",
] as const;
export const blogFields = [
  "title",
  "content",
  "favicon",
  "meta_description",
  "meta_image",
  "nav",
  "custom_styles",
  "robots_txt",
  "date_format",
] as const;
export const mediaTypes = [
  "image",
  "video",
  "audio",
  "document",
  "font",
] as const;
export const uploadLimit = 10 * 1024 * 1024;

export type BlogField = (typeof blogFields)[number];
export type MediaType = (typeof mediaTypes)[number];
export type PostStatus = "draft" | "published" | "scheduled";
export type PostFields = Partial<
  Record<(typeof postTextFields)[number], string>
> & {
  title?: string;
  content?: string;
  publish?: boolean;
  published_date?: string;
  tags?: string[];
  is_page?: boolean;
  discoverable?: boolean;
};
export type PostSummary = Omit<PostFields, "content"> & {
  uid: string;
  url: string;
  title: string;
  publish: boolean;
  last_modified?: string;
  token?: string;
};
export type Post = PostSummary & { content: string };
export type Blog = Partial<Record<BlogField, string>> & {
  last_modified?: string;
};
export type Media = {
  id: string | number;
  url: string;
  name: string;
  type: string;
  tags: string[];
  created_at?: string;
};
type Page = {
  count: number;
  page: number;
  page_size: number;
  next_page: number | null;
};

type Request = {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: string | ArrayBuffer;
};
type Transport = (
  request: Request,
) => Promise<{ status: number; headers: Record<string, string>; text: string }>;
type JsonObject = Record<string, unknown>;

function invalid(field: string): never {
  throw new Error(strings.invalidField(field));
}
export function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function object(value: unknown): JsonObject {
  return isObject(value) ? value : invalid("JSON");
}
function string(value: unknown, field: string) {
  return typeof value === "string" ? value : invalid(field);
}
function optionalString(data: JsonObject, field: string) {
  return data[field] == null ? undefined : string(data[field], field);
}
function stringArray(value: unknown, field: string): string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string")
    ? value
    : invalid(field);
}
function textFields<K extends string>(data: JsonObject, fields: readonly K[]) {
  const result: Partial<Record<K, string>> = {};
  for (const field of fields) {
    if (data[field] != null) result[field] = string(data[field], field);
  }
  return result;
}
function summary(data: JsonObject): PostSummary {
  const result: PostSummary = {
    ...textFields(data, postTextFields),
    uid: string(data.uid, "uid"),
    url: string(data.url, "url"),
    title: string(data.title, "title"),
    publish:
      typeof data.publish === "boolean" ? data.publish : invalid("publish"),
    ...textFields(data, ["published_date", "last_modified", "token"] as const),
  };
  for (const key of ["is_page", "discoverable"] as const) {
    if (data[key] != null)
      result[key] = typeof data[key] === "boolean" ? data[key] : invalid(key);
  }
  if (data.tags != null) result.tags = stringArray(data.tags, "tags");
  return result;
}
function post(value: unknown): Post {
  const data = object(value);
  return { ...summary(data), content: string(data.content, "content") };
}
function media(value: unknown): Media {
  const data = object(value);
  const id = data.id;
  if (typeof id !== "string" && typeof id !== "number") return invalid("id");
  return {
    id,
    name: string(data.name, "name"),
    url: string(data.url, "url"),
    type: string(data.type, "type"),
    tags: stringArray(data.tags ?? [], "tags"),
    created_at: optionalString(data, "created_at"),
  };
}
function blog(value: unknown): Blog {
  return textFields(object(value), [...blogFields, "last_modified"] as const);
}
function pagination(data: JsonObject): Page {
  const { count, page, page_size, next_page } = data;
  if (
    typeof count !== "number" ||
    typeof page !== "number" ||
    typeof page_size !== "number" ||
    !(next_page === null || typeof next_page === "number")
  )
    return invalid(strings.pagination);
  return { count, page, page_size, next_page };
}

export class BearHttpError extends Error {
  readonly status: number;
  constructor(status: number, detail: string) {
    super(detail);
    this.status = status;
  }
}

export class BearApi {
  readonly subdomain: string;
  private readonly key: string;
  private readonly send: Transport;
  constructor(subdomain: string, key: string, send: Transport) {
    this.subdomain = subdomain.trim().toLowerCase();
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(this.subdomain))
      throw new Error(strings.enterSubdomain);
    if (!key.trim()) throw new Error(strings.selectKey);
    this.key = key.trim();
    this.send = send;
  }

  private async request(
    method: string,
    path: string,
    data?: object,
    file?: { bytes: ArrayBuffer; contentType: string },
  ): Promise<unknown> {
    const headers: Record<string, string> = {
      Authorization: "Bearer " + this.key,
    };
    if (data || file)
      headers["Content-Type"] = file?.contentType ?? "application/json";
    const result = await this.send({
      method,
      url: `https://bearblog.dev/${this.subdomain}/api/v1/${path}`,
      headers,
      body: file?.bytes ?? (data ? JSON.stringify(data) : undefined),
    });
    if (result.status < 200 || result.status >= 300) {
      let detail: unknown;
      try {
        const body: unknown = JSON.parse(result.text);
        if (isObject(body)) detail = body.error;
      } catch {
        /* A proxy can return HTML. */
      }
      const hints: Record<number, string> = {
        401: strings.checkKey,
        403: strings.upgradedBlog,
        404: strings.notFound,
        413: strings.tooLarge,
        429: strings.rateLimited,
        502: strings.storageUnavailable,
      };
      const wait = Object.entries(result.headers).find(
        ([name]) => name.toLowerCase() === "retry-after",
      )?.[1];
      throw new BearHttpError(
        result.status,
        [
          `Bear Blog HTTP ${result.status}`,
          hints[result.status],
          typeof detail === "string" ? detail : "",
          result.status === 429 && wait ? strings.retry(wait) : "",
        ]
          .filter(Boolean)
          .join(" · "),
      );
    }
    return method === "DELETE" || !result.text.trim()
      ? undefined
      : JSON.parse(result.text);
  }

  async listPosts(page = 1, status?: PostStatus, isPage?: boolean) {
    const query = new URLSearchParams({ page: String(page) });
    if (status) query.set("status", status);
    if (isPage !== undefined) query.set("is_page", String(isPage));
    const data = object(await this.request("GET", "post/?" + query.toString()));
    if (!Array.isArray(data.posts)) return invalid("posts");
    return {
      ...pagination(data),
      posts: data.posts.map((item: unknown) => summary(object(item))),
    };
  }
  async createPost(fields: PostFields & { title: string }) {
    return summary(object(await this.request("POST", "post/", fields)));
  }
  async getPost(uid: string) {
    return post(await this.request("GET", `post/${encodeURIComponent(uid)}/`));
  }
  async updatePost(uid: string, fields: PostFields) {
    return summary(
      object(
        await this.request("PATCH", `post/${encodeURIComponent(uid)}/`, fields),
      ),
    );
  }
  async deletePost(uid: string) {
    await this.request("DELETE", `post/${encodeURIComponent(uid)}/`);
  }
  async getBlog() {
    return blog(await this.request("GET", "blog/"));
  }
  async updateBlog(fields: Partial<Record<BlogField, string>>) {
    return blog(await this.request("PATCH", "blog/", fields));
  }

  async listMedia(page = 1, type?: MediaType) {
    const query = new URLSearchParams({ page: String(page) });
    if (type) query.set("type", type);
    const data = object(await this.request("GET", "media/?" + query.toString()));
    if (!Array.isArray(data.media)) return invalid("media");
    return { ...pagination(data), media: data.media.map(media) };
  }
  async getMedia(id: Media["id"]) {
    return media(await this.request("GET", `media/${encodeURIComponent(id)}/`));
  }
  async deleteMedia(id: Media["id"]) {
    await this.request("DELETE", `media/${encodeURIComponent(id)}/`);
  }
  async upload(
    name: string,
    bytes: ArrayBuffer,
    mime = "application/octet-stream",
    raw = false,
  ) {
    if (bytes.byteLength > uploadLimit) throw new Error(strings.uploadLimit);
    const form = new FormData();
    form.append("file", new Blob([bytes], { type: mime }), name);
    if (raw) form.append("raw", "true");
    // requestUrl accepts bytes; the Web API generates matching multipart bytes and boundary.
    const multipart = new Response(form);
    return media(
      await this.request("POST", "media/", undefined, {
        bytes: await multipart.arrayBuffer(),
        contentType: multipart.headers.get("content-type")!,
      }),
    );
  }
}

export function webUrl(value: string) {
  const url = new URL(value);
  if (!["https:", "http:"].includes(url.protocol))
    throw new Error(strings.webLink);
  return url;
}
export function postUrl(item: PostSummary) {
  const url = webUrl(item.url);
  if (!item.publish && item.token) url.searchParams.set("token", item.token);
  return url.href;
}
