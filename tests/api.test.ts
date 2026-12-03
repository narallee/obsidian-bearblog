import test from "node:test";
import assert from "node:assert/strict";
import { BearApi } from "../src/api.ts";

function fixture(reply: unknown = {}) {
  const calls: {
    url: string;
    method: string;
    headers: Record<string, string>;
    body?: string | ArrayBuffer;
  }[] = [];
  const api = new BearApi("writer", "test-key", async (request) => {
    calls.push(request);
    return { status: 200, headers: {}, text: JSON.stringify(reply) };
  });
  return { api, calls };
}

test("eleven public operations use the documented paths and partial writes", async () => {
  const post = {
    uid: "a1",
    title: "Title",
    content: "Text",
    url: "https://writer.bearblog.dev/story/",
    publish: false,
  };
  const first = fixture(post);
  await first.api.createPost({ title: "Title", content: "Text" });
  await first.api.getPost("a1");
  await first.api.updatePost("a1", { publish: true });
  await first.api.deletePost("a1");
  assert.deepEqual(
    first.calls.map((c) => [c.method, new URL(c.url).pathname]),
    [
      ["POST", "/writer/api/v1/post/"],
      ["GET", "/writer/api/v1/post/a1/"],
      ["PATCH", "/writer/api/v1/post/a1/"],
      ["DELETE", "/writer/api/v1/post/a1/"],
    ],
  );
  assert.deepEqual(JSON.parse(String(first.calls[2].body)), { publish: true });
  assert.equal(first.calls[0].headers.Authorization, "Bearer test-key");
  const list = fixture({
    posts: [post],
    count: 21,
    page: 1,
    page_size: 20,
    next_page: 2,
  });
  assert.equal((await list.api.listPosts(1, "scheduled", false)).next_page, 2);
  assert.equal(new URL(list.calls[0].url).searchParams.get("is_page"), "false");
  assert.equal(
    new URL(list.calls[0].url).searchParams.get("status"),
    "scheduled",
  );
  const blog = fixture({ title: "Blog", content: "Home" });
  await blog.api.getBlog();
  await blog.api.updateBlog({ nav: "" });
  assert.deepEqual(
    blog.calls.map((c) => c.method),
    ["GET", "PATCH"],
  );
  assert.deepEqual(JSON.parse(String(blog.calls[1].body)), { nav: "" });
  const media = {
    id: 23,
    name: "海边.jpg",
    url: "https://example.com/1.webp",
    type: "image",
    tags: [],
  };
  const files = fixture({
    media: [media],
    count: 1,
    page: 1,
    page_size: 100,
    next_page: null,
  });
  assert.equal((await files.api.listMedia(1, "image")).media[0].id, 23);
  assert.equal(new URL(files.calls[0].url).searchParams.get("type"), "image");
  const upload = fixture(media);
  await upload.api.upload(
    "海边.jpg",
    new Uint8Array([0, 255, 4]).buffer,
    "image/jpeg",
    true,
  );
  await upload.api.getMedia(23);
  await upload.api.deleteMedia(23);
  assert.deepEqual(
    upload.calls.map((c) => [c.method, new URL(c.url).pathname]),
    [
      ["POST", "/writer/api/v1/media/"],
      ["GET", "/writer/api/v1/media/23/"],
      ["DELETE", "/writer/api/v1/media/23/"],
    ],
  );
  const req = upload.calls[0];
  const form = await new Response(req.body, {
    headers: { "Content-Type": req.headers["Content-Type"] },
  }).formData();
  assert.equal(form.get("raw"), "true");
  const file = form.get("file") as File;
  assert.equal(file.name, "海边.jpg");
  assert.deepEqual([...new Uint8Array(await file.arrayBuffer())], [0, 255, 4]);
});

test("empty DELETE responses and Retry-After from the server", async () => {
  const empty = new BearApi("writer", "key", async () => ({
    status: 204,
    headers: {},
    text: "",
  }));
  await empty.deletePost("one");
  const limited = new BearApi("writer", "key", async () => ({
    status: 429,
    headers: { "Retry-After": "12" },
    text: '{"error":"slow down"}',
  }));
  await assert.rejects(limited.getBlog(), /429.*12/s);
  assert.throws(
    () =>
      new BearApi("../elsewhere", "key", async () => {
        throw Error();
      }),
  );
});

test("unexpected HTTP error bodies retain the status and the localized hint", async () => {
  for (const text of ["null", "[]", '{"error":{}}', "<html>Unavailable</html>"]) {
    const api = new BearApi("writer", "key", async () => ({ status: 403, headers: {}, text }));
    await assert.rejects(api.getBlog(), /Bear Blog HTTP 403.*requires a Bear Blog upgrade/i);
  }
});
