const SLOTS = new Set(["hair", "top", "outerwear", "bottom", "shoes", "accessory"]);
const MAX_WARDROBE_BODY_BYTES = 4096;

function validEquipment(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const entries = Object.entries(value);
  return entries.length > 0 && entries.length <= SLOTS.size &&
    entries.every(([slot, id]) => SLOTS.has(slot) &&
      (id === null || (typeof id === "string" && /^[a-z0-9][a-z0-9_-]{1,63}$/.test(id))));
}

/** Reads and validates the bounded wardrobe PUT envelope before database access. */
export async function parseWardrobePayload(stream, declaredContentLength = null) {
  if (Number.isFinite(declaredContentLength) && declaredContentLength > MAX_WARDROBE_BODY_BYTES) {
    return { ok: false, status: 413, error: "Wardrobe payload is too large" };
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
      if (totalBytes > MAX_WARDROBE_BODY_BYTES) {
        await reader.cancel();
        return { ok: false, status: 413, error: "Wardrobe payload is too large" };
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
      Object.keys(body).length !== 1 ||
      !Object.prototype.hasOwnProperty.call(body, "equipped") ||
      !validEquipment(body.equipped)) {
    return { ok: false, status: 400, error: "Invalid wardrobe selection" };
  }
  return { ok: true, equipped: body.equipped };
}
