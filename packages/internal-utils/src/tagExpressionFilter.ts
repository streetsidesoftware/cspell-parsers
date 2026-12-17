import type { ParsedTags, ParsedText } from '@cspell/cspell-types';

import type { TagMatcher } from './tagMatcher.ts';
import { createTagMatcher, splitTagPattern } from './tagMatcher.ts';
import type { ParsedTextFilter, TagFilterOptions } from './types.ts';

/** One tag in a filter, such as `!comment.block` in `comment & !comment.block`. */
interface FilterTag {
  readonly pattern: string;
  readonly negated: boolean;
  readonly matchesTag: TagMatcher;
}

/** One key of the options, with its value. */
interface Filter {
  readonly filterTags: readonly FilterTag[];
  readonly value: boolean;
  readonly segmentCount: number;
}

interface RankedFilter extends Filter {
  /** Filters of the same rank that match only a part of what this one matches, and are applied before it. */
  readonly narrower: readonly Filter[];
}

/**
 * Creates a filter whose keys can combine tags, such as `comment & !comment.line`.
 *
 * It's separate from `createParsedTextFilter`, and reads the keys of `options` differently:
 *
 * - A tag also matches everything below it, even when a piece has only its full tag.
 * - `&` matches a piece that has all the tags.
 * - `!` in front of a tag matches a piece that doesn't have it.
 * - `*` on its own between periods, or at the start, stands for any number of segments, or none.
 * - `*` on its own at the end stands for at least one segment.
 * - `*` as part of a segment stands for any characters in that segment.
 *
 * When several keys match a piece, only one is applied:
 *
 * 1. The one that names the most tags. A tag with `!` counts, and so does a `*` next to another tag.
 * 2. If they're equal, the one with the most segments, added up over all its tags.
 * 3. If they're still equal, the last one written. If one of them matches only a part of what the other matches, that
 *    narrower one is applied instead.
 *
 * A piece that no key matches goes by `'*'`, then by its tags' own defaults, and is kept otherwise.
 */
export function createTagExpressionFilter(
  options: TagFilterOptions,
  knownTagsAndDefaults: Readonly<Record<string, boolean>>,
): ParsedTextFilter {
  const filters = compileFilters(options);
  const wildcard = options['*'];
  const defaults = compileDefaults(knownTagsAndDefaults);
  const answers = new WeakMap<ParsedTags, boolean>();
  const untagged = keepsTags({});

  return (text: ParsedText) => {
    const tags = text.tags;
    if (!tags) return untagged;
    const known = answers.get(tags);
    if (known !== undefined) return known;
    const answer = keepsTags(tags);
    // Parsers share frozen tags between pieces. Other tags can still change.
    if (Object.isFrozen(tags)) answers.set(tags, answer);
    return answer;
  };

  function keepsTags(tags: ParsedTags): boolean {
    const tagNames = Object.keys(tags).filter((tag) => tags[tag]);
    return applyFilters(filters, tagNames) ?? wildcard ?? applyFilters(defaults, tagNames) ?? true;
  }
}

/** Compiles `options`, leaving out `'*'`, which is only used when nothing else matches. */
function compileFilters(options: TagFilterOptions): readonly RankedFilter[] {
  const filters: Filter[] = [];
  for (const [key, value] of Object.entries(options)) {
    // An explicit `undefined` means the same as leaving the key out.
    if (key === '*' || value === undefined) continue;
    const filterTags = key.split('&').map(parseFilterTag);
    // An unfinished filter, such as `comment &`, never matches.
    if (filterTags.some((filterTag) => !filterTag.pattern)) continue;
    filters.push(createFilter(filterTags, value));
  }
  return rankFilters(filters);
}

/** Compiles each tag's built-in default, so it also reaches the tags below it. */
function compileDefaults(knownTagsAndDefaults: Readonly<Record<string, boolean>>): readonly RankedFilter[] {
  const defaults = Object.entries(knownTagsAndDefaults);
  return rankFilters(defaults.map(([tag, value]) => createFilter([parseFilterTag(tag)], value)));
}

function parseFilterTag(text: string): FilterTag {
  const trimmed = text.trim();
  const negated = trimmed.startsWith('!');
  const pattern = negated ? trimmed.slice(1).trim() : trimmed;
  return { pattern, negated, matchesTag: createTagMatcher(pattern) };
}

function createFilter(filterTags: readonly FilterTag[], value: boolean): Filter {
  const segmentCount = filterTags.reduce((sum, filterTag) => sum + countSegments(filterTag.pattern), 0);
  return { filterTags, value, segmentCount };
}

/**
 * Counts the segments used to rank a filter.
 *
 * A `*` that's the whole tag adds none.
 *
 * OPEN: it isn't decided yet whether a `*` between periods counts.
 * For now it doesn't, so `a.*.b` isn't applied before the more exact `a.b`.
 */
function countSegments(pattern: string): number {
  const segments = splitTagPattern(pattern);
  if (segments.length === 1 && segments[0] === '*') return 0;
  return segments.filter((segment, i) => segment !== '*' || i === 0 || i === segments.length - 1).length;
}

/** Puts the filters in the order to try them: most tags, then most segments, then the last one written. */
function rankFilters(filters: readonly Filter[]): readonly RankedFilter[] {
  return filters
    .toReversed()
    .sort(compareRank)
    .map((filter, _, ranked) => ({ ...filter, narrower: ranked.filter((other) => isNarrower(other, filter)) }));
}

function compareRank(a: Filter, b: Filter): number {
  return b.filterTags.length - a.filterTags.length || b.segmentCount - a.segmentCount;
}

/**
 * Reports whether `a` ranks the same as `b`, but matches only a part of what `b` matches.
 *
 * OPEN: it isn't decided yet whether a narrower filter goes first when the wider one has more segments.
 * For now it doesn't, so `module` is never applied next to `*.module`.
 */
function isNarrower(a: Filter, b: Filter): boolean {
  return compareRank(a, b) === 0 && isFilterWithin(a, b) && !isFilterWithin(b, a);
}

/** Reports whether every piece that matches `a` also matches `b`. */
function isFilterWithin(a: Filter, b: Filter): boolean {
  return b.filterTags.every((tagB) => a.filterTags.some((tagA) => isFilterTagWithin(tagA, tagB)));
}

function isFilterTagWithin(a: FilterTag, b: FilterTag): boolean {
  if (a.negated !== b.negated) return false;
  // Matching a pattern's own text treats its `*` as a character that only another `*` can match.
  return a.negated ? a.matchesTag(b.pattern) : b.matchesTag(a.pattern);
}

/** Returns the value of the filter that applies to a piece, or `undefined` if none matches. */
function applyFilters(ranked: readonly RankedFilter[], tagNames: readonly string[]): boolean | undefined {
  return ranked.find(
    (filter) => matchesTags(filter, tagNames) && !filter.narrower.some((other) => matchesTags(other, tagNames)),
  )?.value;
}

/**
 * Reports whether a filter matches a piece with these tags.
 *
 * OPEN: it isn't decided yet whether a tag after `!` also leaves out everything below it.
 * For now it does, so `!comment` leaves out `comment.line`.
 */
function matchesTags(filter: Filter, tagNames: readonly string[]): boolean {
  return filter.filterTags.every((filterTag) => tagNames.some(filterTag.matchesTag) !== filterTag.negated);
}
