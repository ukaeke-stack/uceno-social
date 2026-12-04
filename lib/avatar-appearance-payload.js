const KEYS = ["skin", "hair", "top", "trousers", "shoes"];
const MAX_APPEARANCE_BODY_BYTES = 4096;

function validAppearance(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  return keys.length === KEYS.length &&
    KEYS.every((key) => typeof value[key] === "string" && /^#[0-9a-fA-F]{6}$/.test(value[key]));
}

/**
 * Reads at most 4 KiB from an untrusted request stream and validates the
 * existing five-colour envelope before callers perform any database writes.
 */
export async function parseAppearancePayload(stream, declaredContentLength = null) {
  if (Number.isFinite(declaredContentLength) && declaredContentLength > MAX_APPEARANCE_BODY_BYTES) {
    return { ok: false, status: 413, error: "Appearance payload is too large" };
  }
  if (!stream) return { ok: false, status: 400, error: "Invalid JSON" };

  const reader = stream.getReader();
  const chunks = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_APPEARANCE_BODY_BYTES) {
        await reader.cancel();
        return { ok: false, status: 413, error: "Appearance payload is too large" };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON" };
  }

  const bytes = new Uint8Array(totalBytes);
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
      !Object.prototype.hasOwnProperty.call(body, "appearance") ||
      !Object.prototype.hasOwnProperty.call(body, "expectedVersion") ||
      !validAppearance(body.appearance) ||
      !Number.isSafeInteger(body.expectedVersion) || body.expectedVersion < 0) {
    return { ok: false, status: 400, error: "Invalid appearance payload or expected version" };
  }

  return { ok: true, appearance: body.appearance, expectedVersion: body.expectedVersion };
}
