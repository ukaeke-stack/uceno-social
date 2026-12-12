export type AvatarIdentityPayloadResult =
  | { ok: true; characterId: string; expectedVersion: number }
  | { ok: false; status: 400 | 413; error: string };

export function parseAvatarIdentityPayload(
  stream: ReadableStream<Uint8Array> | null,
  declaredContentLength?: number | null
): Promise<AvatarIdentityPayloadResult>;
