/** Unique id for client-side entities (not security-sensitive). */
export function createId(): string {
  return crypto.randomUUID();
}
