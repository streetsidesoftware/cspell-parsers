import { parseMarkdown } from './parseMarkdown.ts';

/** More than HTML's 2,125 names, so a normal document never fills it. */
const MAX_CACHED_ENTITIES = 4096;
const knownEntities = new Map<string, string>();

/**
 * Decodes an HTML entity, such as `&eacute;`.
 *
 * Returns it unchanged if it isn't one, such as `&nope;`.
 *
 * Asks Sätteri, so both always agree, and there's no table of names to ship.
 */
export function decodeEntity(entity: string): string {
  const known = knownEntities.get(entity);
  if (known !== undefined) return known;
  // The letters keep a decoded space from being trimmed.
  const decoded = parseMarkdown(`x${entity}x`).children?.[0]?.children?.[0]?.value?.slice(1, -1) ?? entity;
  if (knownEntities.size >= MAX_CACHED_ENTITIES) knownEntities.clear();
  knownEntities.set(entity, decoded);
  return decoded;
}
