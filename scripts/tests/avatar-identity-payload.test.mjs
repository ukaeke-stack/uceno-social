import test from "node:test";
import assert from "node:assert/strict";
import { parseAvatarIdentityPayload } from "../../lib/avatar-identity-payload.js";

const valid = { characterId: "uceno_default_humanoid", expectedVersion: 0 };

function streamFrom(value, chunkSize = 128) {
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

test("accepts the exact first-selection envelope", async () => {
  assert.deepEqual(
    await parseAvatarIdentityPayload(streamFrom(JSON.stringify(valid))),
    { ok: true, characterId: valid.characterId, expectedVersion: 0 },
  );
});

test("accepts an existing identity version", async () => {
  const result = await parseAvatarIdentityPayload(streamFrom(JSON.stringify({
    characterId: "approved_humanoid_02", expectedVersion: 17,
  })));
  assert.equal(result.ok, true);
  assert.equal(result.expectedVersion, 17);
});

test("rejects extra envelope keys and invalid character identifiers", async () => {
  for (const body of [
    { ...valid, debug: true },
    { ...valid, characterId: "../untrusted" },
    { ...valid, characterId: "A capitalized id" },
    { ...valid, characterId: "" },
  ]) {
    const result = await parseAvatarIdentityPayload(streamFrom(JSON.stringify(body)));
    assert.equal(result.ok, false);
    assert.equal(result.status, 400);
  }
});

test("rejects missing, negative, fractional, unsafe, and string versions", async () => {
  for (const expectedVersion of [undefined, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, "0"]) {
    const result = await parseAvatarIdentityPayload(streamFrom(JSON.stringify({
      characterId: valid.characterId, expectedVersion,
    })));
    assert.equal(result.ok, false);
    assert.equal(result.status, 400);
  }
});

test("enforces the 1 KiB limit from both headers and streamed bytes", async () => {
  assert.deepEqual(
    await parseAvatarIdentityPayload(streamFrom("{}"), 1025),
    { ok: false, status: 413, error: "Avatar identity payload is too large" },
  );
  const result = await parseAvatarIdentityPayload(streamFrom(" ".repeat(1025), 64));
  assert.equal(result.ok, false);
  assert.equal(result.status, 413);
});

test("rejects malformed JSON and invalid UTF-8", async () => {
  assert.equal((await parseAvatarIdentityPayload(streamFrom("{"))).status, 400);
  assert.equal((await parseAvatarIdentityPayload(streamFrom(new Uint8Array([0xc3, 0x28])))).status, 400);
});
