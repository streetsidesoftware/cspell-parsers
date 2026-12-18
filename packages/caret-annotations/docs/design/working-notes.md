# Caret annotations: working notes

Status: in progress

Working notes for [the design](./README.md). They aren't kept current once the feature is finished. The code is the
source of truth.

## To do

- [ ] Agree on the whole overview.
- [ ] Settle [the API](#api): one function or a collector, and the options' names.
- [ ] Build the package and its grammar.
- [ ] Use it in the Markdown parser's tests.

## Later

- A count of columns closer to the width on screen. Wide characters take about 1.7 columns in editors and on GitHub,
  and exactly 2 in terminals.
- A mode that writes every line fully escaped, as a JSON string.
- A test in the Markdown parser's suite that checks every stored caret file still has its input. vitest doesn't notice
  a stored file whose test is gone.

## Settled along the way

- A transform row wraps when wrapping is enabled, by the same break rules, with the whole screen width.
- Wrapping doesn't look for the end of a sentence. Each source line wraps on its own, so an edit only changes how its
  own line wraps.
- Two annotations that overlap and both run past the end of a line: the order of the rows says which `\` belongs to
  which. That's enough for a reader.
- The grammar's scope name is `text.caret`. TextMate uses `text.` for formats that aren't code.

## API

The library's interface, options and defaults. [The caret file format](../format.md) says what a file can contain;
this says what the library writes by default and what a caller can change.

### Open questions

- One function that takes the source, the annotations and the options, or a collector with `add` for each annotation?
  Both need every annotation before writing, since the output is in line order.

### Annotation

The shape, for now. Names other than `labels` are placeholders:

```ts
interface Annotation {
  /** Where the annotation is in the source, as [start, end] offsets. */
  range: [start: number, end: number];
  /** The transformed text, when it differs from the source. */
  text?: string;
  /** How the text maps to the source, as pairs of lengths, the same as cspell's map. */
  map?: number[];
  /** What the text is, shown after the marks in the order given. */
  labels: string[];
  /** Anything else to show, as `name: value` rows after the labels. */
  attributes?: Record<string, string>;
}
```

- A grammar token gives a `range` and its scopes as `labels`.
- A cspell `ParsedText` gives `range`, `text` and `map` as they are, its tags as `labels`, and anything else, such as
  `delegate`, as `attributes`. In cspell-parsers, that conversion goes in `@internal/utils`.
- In cspell's map, a pair of two zeros means the next pair isn't verbatim, even when its two lengths are equal. See the
  doc comment of `SourceMap` in `@cspell/cspell-types`.

### Options

Names are placeholders.

| Option                         | Default           |
| ------------------------------ | ----------------- |
| Character width                | Code point        |
| Tab width                      | 4                 |
| Collapsing                     | Enabled           |
| Lines of context               | 1                 |
| Line numbers                   | Disabled          |
| Mask                           | Disabled          |
| Wrapping                       | Disabled          |
| Screen width, when wrapping    | 120               |
| Room for labels, when wrapping | 40                |
| Replacement map                | The standard ones |

- **Character width:** one column per code point, as in the format, or per extended grapheme cluster (UAX #29), or per
  UTF-16 code unit. Per grapheme cluster, each cluster is written as it is, in one column. A cluster that is a lone mark
  gets `◌` before it, a cluster that is a lone zero-width character becomes `⬚`, and a line never wraps inside a
  cluster.
- **Line numbers:** the library right-aligns them in a margin at least 4 digits wide, which widens from the first line
  that needs more.
- **Tab width:** 4 in the format. Another width expands tabs to its own multiples.
- **Replacement map:** anything with a `get` method, such as a `Map`. The library calls it for each character, as it
  measures one, and shows what it returns. When it returns `undefined`, the standard replacement is used. It doesn't
  change placeholders.

  ```ts
  interface ReplacementMap {
    /** Returns what to show for the character, or undefined for the standard replacement. */
    get(char: string): string | undefined;
  }
  ```

- **Comments and empty lines** aren't options. The library writes one snapshot. Whoever creates the file adds comments
  and empty lines around it.

## Notes

### Lines

- A line with everything emitted gets no mask line. The mask line comes first under the source line, before the caret
  rows.
- With line numbers enabled, the `@@` marker keeps its count, and its margin is blank.
- The margin is at least 4 digits wide, and widens from line 10,000 on.
- Transform rows follow the same rules as source lines, so they need no quotes or escapes.
- A literal `␛` in the source looks the same as an escape character. That's accepted.
- Line endings: a file with `\r\n` gets nothing at the end of each line. A carriage return in the middle of a line is a
  control character, shown as its picture.

### Checked with this repository's tools

- vitest's `toMatchFileSnapshot` writes a missing file locally, fails on a missing file in CI, fails on a difference
  everywhere, and rewrites with `-u`. Node's `t.assert.fileSnapshot` is what the grammar repositories use.
- Prettier and ESLint skip `.caret` files. cspell checks them as plain text, so a caller keeps them where its spell
  check doesn't look, if the input has deliberate misspellings.
- GitHub's Linguist has no `.caret` language. The extension `.snap` is "Jest Snapshot" there.

### Prior art

- `vscode-tmgrammar-test` writes the same `>` and `#` lines to `.snap` files, with no grammar for them.
- Tree-sitter's corpus tests compare a whole syntax tree, and its highlight tests put `^` and `<-` in comments in the
  source.
- vitest's file snapshots compare any text with a stored file.

<!-- cspell:ignore tmgrammar -->
