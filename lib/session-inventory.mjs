/**
 * Convert a database session row into the minimal public session inventory shape.
 * Raw browser metadata, IP addresses and database-only fields are never returned.
 */
export function serializeSessionInventoryRow(row, currentSessionId, now = Date.now()) {
  const expiresAt = new Date(row.expiresAt).getTime();
  const revokedAt = row.revokedAt ?? null;
  return {
    id: row.id,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    revokedAt,
    device: row.deviceLabel || "unknown",
    current: row.id === currentSessionId,
    active: revokedAt === null && Number.isFinite(expiresAt) && expiresAt > now,
  };
}
