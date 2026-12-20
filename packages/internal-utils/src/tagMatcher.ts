/** Reports whether a tag pattern matches a tag, or anything above it. */
export type TagMatcher = (tag: string) => boolean;

type SegmentMatcher = (segment: string) => boolean;

/**
 * Creates a matcher that reaches everything below the tag it names.
 *
 * It gives the same answer whether a piece has every level of a tag or only the full one.
 */
export function createTagMatcher(pattern: string): TagMatcher {
  if (!pattern.includes('*')) {
    const below = pattern + '.';
    return (tag) => tag === pattern || tag.startsWith(below);
  }

  const segments = splitTagPattern(pattern);
  // Splits the pattern at each `*` that stands alone, as in `location.*.quote`.
  const runs: SegmentMatcher[][] = [[]];
  for (const segment of segments) {
    if (segment === '*') runs.push([]);
    else runs[runs.length - 1].push(createSegmentMatcher(segment));
  }
  const [firstRun, ...laterRuns] = runs;
  const needsMore = segments[segments.length - 1] === '*';

  return (tag) => {
    const tagSegments = tag.split('.');
    if (!matchesRunAt(firstRun, tagSegments, 0)) return false;
    let end = firstRun.length;
    for (const run of laterRuns) {
      // The earliest place leaves the most room for the runs that follow, so there's no need to try others.
      while (end + run.length <= tagSegments.length && !matchesRunAt(run, tagSegments, end)) ++end;
      end += run.length;
      if (end > tagSegments.length) return false;
    }
    return !needsMore || end < tagSegments.length;
  };
}

/** Splits a tag pattern into the segments between its periods, treating several `*` in a row as one. */
export function splitTagPattern(pattern: string): string[] {
  return pattern.replace(/\*+/g, '*').split('.');
}

function matchesRunAt(run: readonly SegmentMatcher[], tagSegments: readonly string[], start: number): boolean {
  return start + run.length <= tagSegments.length && run.every((matches, i) => matches(tagSegments[start + i]));
}

/** Creates a matcher for one segment, in which each `*` stands for any characters. */
function createSegmentMatcher(pattern: string): SegmentMatcher {
  if (!pattern.includes('*')) return (segment) => segment === pattern;
  const parts = pattern.split('*');
  const prefix = parts[0];
  const suffix = parts[parts.length - 1];
  const middle = parts.slice(1, -1);

  return (segment) => {
    const limit = segment.length - suffix.length;
    if (limit < prefix.length || !segment.startsWith(prefix) || !segment.endsWith(suffix)) return false;
    let end = prefix.length;
    for (const part of middle) {
      const found = segment.indexOf(part, end);
      if (found < 0) return false;
      end = found + part.length;
    }
    return end <= limit;
  };
}
