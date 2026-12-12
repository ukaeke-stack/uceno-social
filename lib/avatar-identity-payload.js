const MAX_BODY_BYTES = 1024;
const CHARACTER_ID = /^[a-z0-9][a-z0-9_-]{1,63}$/;

/**
 * Bounded, strict parser for account default-avatar selection.
 * @param {ReadableStream<Uint8Array> | null} stream
 * @param {number | null} declaredContentLength
 */
export async function parseAvatarIdentityPayload(stream, declaredContentLength = null) {
  if (Number.isFinite(declaredContentLength) && declaredContentLength > MAX_BODY_BYTES) {
    return { ok: false, status: 413, error: "Avatar identity payload is too large" };
  }
  if (!stream) return { ok: false, status: 400, error: "Invalid JSON" };

  const reader = stream.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel();
        return { ok: false, status: 413, error: "Avatar identity payload is too large" };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON" };
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let body;
  try {
    body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON" };
  }

  if (!body || typeof body !== "object" || Array.isArray(body) ||
      Object.keys(body).length !== 2 ||
      !Object.prototype.hasOwnProperty.call(body, "characterId") ||
      !Object.prototype.hasOwnProperty.call(body, "expectedVersion") ||
      typeof body.characterId !== "string" ||
      !CHARACTER_ID.test(body.characterId) ||
      !Number.isSafeInteger(body.expectedVersion) ||
      body.expectedVersion < 0) {
    return { ok: false, status: 400, error: "Invalid avatar identity payload or expected version" };
  }

  return { ok: true, characterId: body.characterId, expectedVersion: body.expectedVersion };
}
