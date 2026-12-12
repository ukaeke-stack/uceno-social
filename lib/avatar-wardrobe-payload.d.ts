export type WardrobePayloadResult =
  | { ok: true; equipped: Record<string, string | null> }
  | { ok: false; status: 400 | 413; error: string };

export function parseWardrobePayload(
  stream: ReadableStream<Uint8Array> | null,
  declaredContentLength?: number | null
): Promise<WardrobePayloadResult>;
