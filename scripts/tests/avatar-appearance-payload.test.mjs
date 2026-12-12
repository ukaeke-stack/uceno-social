import test from "node:test";
import assert from "node:assert/strict";
import { parseAppearancePayload } from "../../lib/avatar-appearance-payload.js";

const valid = {
  appearance: {
    skin: "#AABBCC",
    hair: "#112233",
    top: "#445566",
    trousers: "#778899",
    shoes: "#DDEEFF",
  },
  expectedVersion: 3,
};

function streamFrom(value, chunkSize = 1024) {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  let offset = 0;
  return new ReadableStream({
    pull(controller) {
      if (offset >= bytes.length) return controller.close();
      const end = Math.min(offset + chunkSize, bytes.length);
      controller.enqueue(bytes.slice(offset, end));
      offset = end;
    },
  });
}

test("accepts the existing exact five-colour appearance envelope", async () => {
  const result = await parseAppearancePayload(streamFrom(JSON.stringify(valid)));
  assert.deepEqual(result, { ok: true, appearance: valid.appearance, expectedVersion: 3 });
});

test("rejects unknown envelope fields", async () => {
  const result = await parseAppearancePayload(streamFrom(JSON.stringify({ ...valid, debug: true })));
  assert.equal(result.ok, false);
  assert.equal(result.status, 400);
});

test("rejects missing, negative, fractional, and unsafe expected versions", async () => {
  for (const expectedVersion of [undefined, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, "3"]) {
    const result = await parseAppearancePayload(streamFrom(JSON.stringify({ ...valid, expectedVersion })));
    assert.equal(result.ok, false);
    assert.equal(result.status, 400);
  }
});

test("rejects missing, extra, and malformed palette values", async () => {
  for (const appearance of [
    { ...valid.appearance, extra: "#000000" },
    { ...valid.appearance, shoes: undefined },
    { ...valid.appearance, skin: "red" },
  ]) {
    const result = await parseAppearancePayload(streamFrom(JSON.stringify({ appearance })));
    assert.equal(result.ok, false);
    assert.equal(result.status, 400);
  }
});

test("rejects a declared body larger than 4 KiB before reading", async () => {
  const result = await parseAppearancePayload(streamFrom("{}"), 4097);
  assert.deepEqual(result, { ok: false, status: 413, error: "Appearance payload is too large" });
});

test("rejects a streamed body larger than 4 KiB even without Content-Length", async () => {
  const result = await parseAppearancePayload(streamFrom(" ".repeat(4097), 127));
  assert.equal(result.ok, false);
  assert.equal(result.status, 413);
});

test("accepts a body exactly at the 4 KiB limit when it is valid JSON", async () => {
  const prefix = JSON.stringify(valid).slice(0, -1);
  const padded = prefix + " ".repeat(4096 - new TextEncoder().encode(prefix + "}").length) + "}";
  assert.equal(new TextEncoder().encode(padded).length, 4096);
  const result = await parseAppearancePayload(streamFrom(padded, 257));
  assert.equal(result.ok, true);
});

test("rejects malformed JSON and invalid UTF-8", async () => {
  const malformed = await parseAppearancePayload(streamFrom("{"));
  assert.equal(malformed.ok, false);
  assert.equal(malformed.status, 400);

  const invalidUtf8 = await parseAppearancePayload(streamFrom(new Uint8Array([0xc3, 0x28])));
  assert.equal(invalidUtf8.ok, false);
  assert.equal(invalidUtf8.status, 400);
});
