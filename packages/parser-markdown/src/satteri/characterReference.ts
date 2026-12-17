import { parseMarkdown } from './parseMarkdown.ts';

/** More than HTML's 2,125 names, so a normal document never fills it. */
const MAX_CACHED_REFERENCES = 4096;
const characterReferences = new Map<string, string>();

/**
 * Decodes a character reference, such as `&eacute;`.
 *
 * Returns it unchanged if it isn't one, such as `&nope;`.
 *
 * Asks Sätteri, so both always agree, and there's no table of names to ship.
 */
export function decodeCharacterReference(reference: string): string {
  const known = characterReferences.get(reference);
  if (known !== undefined) return known;
  // The letters keep a decoded space from being trimmed.
  const decoded = parseMarkdown(`x${reference}x`).children?.[0]?.children?.[0]?.value?.slice(1, -1) ?? reference;
  if (characterReferences.size >= MAX_CACHED_REFERENCES) characterReferences.clear();
  characterReferences.set(reference, decoded);
  return decoded;
}
