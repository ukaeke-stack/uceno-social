export type Appearance = {
  skin: string;
  hair: string;
  top: string;
  trousers: string;
  shoes: string;
};

export type AppearancePayloadResult =
  | { ok: true; appearance: Appearance; expectedVersion: number }
  | { ok: false; status: 400 | 413; error: string };

export function parseAppearancePayload(
  stream: ReadableStream<Uint8Array> | null,
  declaredContentLength?: number | null
): Promise<AppearancePayloadResult>;
