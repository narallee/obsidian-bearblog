import test from "node:test";
import assert from "node:assert/strict";
import { BearApi } from "../src/api.ts";

test("empty media pages and raw defaults", async () => {
  const empty = new BearApi("writer", "key", async () => ({
    status: 200,
    text: JSON.stringify({
      media: [],
      count: 0,
      page: 1,
      page_size: 100,
      next_page: null,
    }),
    headers: {},
  }));
  assert.deepEqual((await empty.listMedia()).media, []);
  const api = new BearApi("writer", "key", async (request) => {
    const form = await new Response(request.body, {
      headers: request.headers,
    }).formData();
    assert.equal(form.has("raw"), false);
    return {
      status: 201,
      headers: {},
      text: JSON.stringify({
        id: "one",
        name: "a",
        url: "https://example.com/a",
        type: "document",
      }),
    };
  });
  await api.upload("a", new ArrayBuffer(1));
  await assert.rejects(
    api.upload("large", new ArrayBuffer(10 * 1024 * 1024 + 1)),
    /10 MB/,
  );
});
