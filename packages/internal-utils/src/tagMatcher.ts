/** Reports whether a tag pattern matches a tag, or anything above it. */
export type TagMatcher = (tag: string) => boolean;

type NameMatcher = (name: string) => boolean;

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

  const names = splitTagPattern(pattern);
  // Splits the pattern at each `*` that stands alone, as in `location.*.quote`.
  const runs: NameMatcher[][] = [[]];
  for (const name of names) {
    if (name === '*') runs.push([]);
    else runs[runs.length - 1].push(createNameMatcher(name));
  }
  const [firstRun, ...laterRuns] = runs;
  const needsMore = names[names.length - 1] === '*';

  return (tag) => {
    const tagNames = tag.split('.');
    if (!matchesRunAt(firstRun, tagNames, 0)) return false;
    let end = firstRun.length;
    for (const run of laterRuns) {
      // The earliest place leaves the most room for the runs that follow, so there's no need to try others.
      while (end + run.length <= tagNames.length && !matchesRunAt(run, tagNames, end)) ++end;
      end += run.length;
      if (end > tagNames.length) return false;
    }
    return !needsMore || end < tagNames.length;
  };
}

/** Splits a tag pattern into the names between its periods, treating several `*` in a row as one. */
export function splitTagPattern(pattern: string): string[] {
  return pattern.replace(/\*+/g, '*').split('.');
}

function matchesRunAt(run: readonly NameMatcher[], tagNames: readonly string[], start: number): boolean {
  return start + run.length <= tagNames.length && run.every((matches, i) => matches(tagNames[start + i]));
}

/** Creates a matcher for one name, in which each `*` stands for any characters. */
function createNameMatcher(pattern: string): NameMatcher {
  if (!pattern.includes('*')) return (name) => name === pattern;
  const parts = pattern.split('*');
  const prefix = parts[0];
  const suffix = parts[parts.length - 1];
  const middle = parts.slice(1, -1);

  return (name) => {
    const limit = name.length - suffix.length;
    if (limit < prefix.length || !name.startsWith(prefix) || !name.endsWith(suffix)) return false;
    let end = prefix.length;
    for (const part of middle) {
      const found = name.indexOf(part, end);
      if (found < 0) return false;
      end = found + part.length;
    }
    return end <= limit;
  };
}
