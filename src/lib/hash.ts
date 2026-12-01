/**
 * Short, stable fingerprint of a text (FNV-1a, 32 bit). Used in URLs of cached
 * speech so that editing a text produces a new URL, and the CDN never serves
 * audio of an old version. Not for security.
 */
export function textFingerprint(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}
