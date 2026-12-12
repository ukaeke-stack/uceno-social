export const DEFAULT_SESSION_RETENTION_DAYS = 30;
export const MAX_SESSION_RETENTION_DAYS = 3650;

export function normalizeSessionRetentionDays(value = DEFAULT_SESSION_RETENTION_DAYS) {
  if (!Number.isSafeInteger(value) || value < 1 || value > MAX_SESSION_RETENTION_DAYS) {
    throw new RangeError(`Session retention must be an integer from 1 to ${MAX_SESSION_RETENTION_DAYS} days`);
  }
  return value;
}
