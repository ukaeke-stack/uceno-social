import test from "node:test";
import assert from "node:assert/strict";
import { parseWardrobePayload } from "../../lib/avatar-wardrobe-payload.js";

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

test("accepts valid owned-item selection envelope including unequip null", async () => {
  const equipped = { hair: "hair_001", top: "shirt-02", shoes: null };
  assert.deepEqual(await parseWardrobePayload(streamFrom(JSON.stringify({ equipped }))),
    { ok: true, equipped });
});

test("rejects unknown envelope fields and invalid slot names", async () => {
  for (const body of [
    { equipped: { hair: "hair_001" }, debug: true },
    { equipped: { face: "face_001" } },
    { equipped: { hair: "UPPERCASE" } },
    { equipped: { hair: "" } },
    { equipped: { hair: "x".repeat(65) } },
  ]) {
    const result = await parseWardrobePayload(streamFrom(JSON.stringify(body)));
    assert.equal(result.ok, false);
    assert.equal(result.status, 400);
  }
});

test("rejects empty and oversized slot maps", async () => {
  for (const equipped of [{}, { hair: "a1", top: "b1", outerwear: "c1",
    bottom: "d1", shoes: "e1", accessory: "f1", extra: "g1" }]) {
    const result = await parseWardrobePayload(streamFrom(JSON.stringify({ equipped })));
    assert.equal(result.ok, false);
    assert.equal(result.status, 400);
  }
});

test("rejects declared oversized bodies before reading", async () => {
  assert.deepEqual(await parseWardrobePayload(streamFrom("{}"), 4097),
    { ok: false, status: 413, error: "Wardrobe payload is too large" });
});

test("rejects streamed oversized bodies without trusting Content-Length", async () => {
  const result = await parseWardrobePayload(streamFrom(" ".repeat(4097), 12));
  assert.equal(result.ok, false);
  assert.equal(result.status, 413);
});

test("rejects malformed JSON and invalid UTF-8", async () => {
  for (const input of ["{", new Uint8Array([0xc3, 0x28])]) {
    const result = await parseWardrobePayload(streamFrom(input));
    assert.equal(result.ok, false);
    assert.equal(result.status, 400);
  }
});
