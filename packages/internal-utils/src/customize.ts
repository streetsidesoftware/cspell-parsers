import type { ParsedTags, ParsedText } from '@cspell/cspell-types';

import type { TagMatcher } from './tagMatcher.ts';
import { createTagMatcher, splitTagPattern } from './tagMatcher.ts';
import type { TagFilterOptions, TagsFilter } from './types.ts';

/** One tag in a filter, such as `!comment.block` in `comment & !comment.block`. */
interface Term {
  readonly pattern: string;
  readonly negated: boolean;
  readonly matchesTag: TagMatcher;
}

interface Filter {
  readonly terms: readonly Term[];
  readonly value: boolean;
  readonly segments: number;
  /** Filters that rank the same as this one, but match only a part of what it matches. */
  narrower: readonly Filter[];
}

function parseTerm(text: string): Term {
  const trimmed = text.trim();
  const negated = trimmed.startsWith('!');
  const pattern = negated ? trimmed.slice(1).trim() : trimmed;
  return { pattern, negated, matchesTag: createTagMatcher(pattern) };
}

/**
 * Counts the segments used to rank a filter.
 * A `*` that's the whole tag adds none.
 *
 * OPEN: whether a `*` between periods counts isn't decided yet.
 * For now it doesn't, so `a.*.b` doesn't rank above the more exact `a.b`.
 */
function countSegments(pattern: string): number {
  const names = splitTagPattern(pattern);
  if (names.length === 1 && names[0] === '*') return 0;
  return names.filter((name, i) => name !== '*' || i === 0 || i === names.length - 1).length;
}

function createFilter(terms: readonly Term[], value: boolean): Filter {
  const segments = terms.reduce((sum, term) => sum + countSegments(term.pattern), 0);
  return { terms, value, segments, narrower: [] };
}

/** Reports whether every piece that matches `a` also matches `b`. */
function isTermWithin(a: Term, b: Term): boolean {
  if (a.negated !== b.negated) return false;
  // Matching a pattern's own text treats its `*` as a character that only another `*` can match.
  return a.negated ? a.matchesTag(b.pattern) : b.matchesTag(a.pattern);
}

function isFilterWithin(a: Filter, b: Filter): boolean {
  return b.terms.every((termB) => a.terms.some((termA) => isTermWithin(termA, termB)));
}

/** Puts the filters in the order to try them: most tags, then most segments, then the last one written. */
function rankFilters(filters: readonly Filter[]): readonly Filter[] {
  const ranked = filters.toReversed().sort((a, b) => b.terms.length - a.terms.length || b.segments - a.segments);
  for (const filter of ranked) {
    filter.narrower = ranked.filter(
      (other) =>
        other.terms.length === filter.terms.length &&
        other.segments === filter.segments &&
        isFilterWithin(other, filter) &&
        !isFilterWithin(filter, other),
    );
  }
  return ranked;
}

function matchesPiece(filter: Filter, tags: readonly string[]): boolean {
  return filter.terms.every((term) => tags.some(term.matchesTag) !== term.negated);
}

/** Returns the value of the filter that applies to a piece, or `undefined` if none matches. */
function applyFilters(ranked: readonly Filter[], tags: readonly string[]): boolean | undefined {
  return ranked.find(
    (filter) => matchesPiece(filter, tags) && !filter.narrower.some((other) => matchesPiece(other, tags)),
  )?.value;
}

/** Compiles `options`, leaving out `'*'`, which is only used when nothing else matches. */
function compileFilters(options: TagFilterOptions): readonly Filter[] {
  const filters: Filter[] = [];
  for (const [key, value] of Object.entries(options)) {
    // An explicit `undefined` means the same as leaving the key out.
    if (key === '*' || value === undefined) continue;
    const terms = key.split('&').map(parseTerm);
    // An unfinished filter, such as `comment &`, never matches.
    if (terms.some((term) => !term.pattern)) continue;
    filters.push(createFilter(terms, value));
  }
  return rankFilters(filters);
}

/** Compiles each tag's built-in default, so it also reaches the tags below it. */
function compileDefaults(knownTagsAndDefaults: Readonly<Record<string, boolean>>): readonly Filter[] {
  return rankFilters(Object.entries(knownTagsAndDefaults).map(([tag, value]) => createFilter([parseTerm(tag)], value)));
}

/** Creates a filter that keeps each answer it gives for a frozen tags object, since parsers share those. */
function cacheByTags(decide: (tags: ParsedTags) => boolean): (tags: ParsedTags) => boolean {
  const answers = new WeakMap<ParsedTags, boolean>();
  return (tags) => {
    const known = answers.get(tags);
    if (known !== undefined) return known;
    const answer = decide(tags);
    if (Object.isFrozen(tags)) answers.set(tags, answer);
    return answer;
  };
}

/**
 * Compiles `options` into a function that decides whether a piece of text is kept.
 * A piece that no filter matches goes by `'*'`, then by its tags' own defaults, and is kept otherwise.
 */
export function createParsedTextFilter(
  options: TagFilterOptions,
  knownTagsAndDefaults: Readonly<Record<string, boolean>>,
): (text: ParsedText) => boolean {
  const filters = compileFilters(options);
  const wildcard = options['*'];
  const defaults = wildcard === undefined ? compileDefaults(knownTagsAndDefaults) : [];

  const decide = (names: readonly string[]): boolean =>
    applyFilters(filters, names) ?? wildcard ?? applyFilters(defaults, names) ?? true;

  const untagged = decide([]);
  const decideTags = cacheByTags((tags) => decide(Object.keys(tags).filter((tag) => tags[tag])));
  const tagFilter: TagsFilter = (tags) => (tags ? decideTags(tags) : untagged);
  return (text) => tagFilter(text.tags);
}
