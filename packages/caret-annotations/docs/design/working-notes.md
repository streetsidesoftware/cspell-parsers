# Caret annotations: working notes

Status: in progress

Working notes for [the design](./README.md). They aren't kept current once the feature is finished. The code is the
source of truth.

## To do

- [ ] Agree on the whole overview.
- [ ] Decide how a caller hands over the annotations: one function, or a collector.
- [ ] Name the options.
- [ ] Build the package and its grammar.
- [ ] Use it in the Markdown parser's tests.

## Open questions

- One function that takes the source, the annotations and the options, or a collector with `add` for each annotation?
  Both need every annotation before writing, since the output is in line order.
- Which invisible characters are shown? The soft hyphen is one. Which others change how text is drawn?
- What does a count of carets closer to the width on screen look like? Wide characters take about 1.7 columns in
  editors and on GitHub, and exactly 2 in terminals. Narrower Unicode spaces as a nudge depend on the font, and VS Code
  may highlight them.
- A mode that writes every line fully escaped, as a JSON string: wanted, and how does it look?
- A word longer than the wrapping width, such as a long URL: cut it, or let it run past?
- Can wrapping prefer the end of a sentence, so an edit only changes where its own sentence wraps?
- Should a transform row wrap when wrapping is enabled? It holds a whole line of transformed text, which can be much
  longer than its part of the source, such as a paragraph a parser joins into one line.
- Two annotations that overlap and both run past the end of a line: the order of the rows says which `\` belongs to
  which. Is that clear enough?
- A test that checks every stored caret file still has its input. vitest doesn't notice a stored file whose test is
  gone.
- What's the grammar's scope name? The language is `caret`.

## Notes

### Interface

The shape, for now. Names other than `labels` are placeholders:

```ts
interface Annotation {
  /** Where the annotation is in the source, as [start, end] offsets. */
  range: [start: number, end: number];
  /** The transformed text, when it differs from the source. */
  text?: string;
  /** How the text maps to the source, as pairs of lengths, the same as cspell's map. */
  map?: number[];
  /** What the text is, shown after the carets in the order given. */
  labels: string[];
  /** Anything else to show, as `name: value` lines after the labels. */
  attributes?: Record<string, string>;
}
```

- A grammar token gives a `range` and its scopes as `labels`.
- A cspell `ParsedText` gives `range`, `text` and `map` as they are, its tags as `labels`, and anything else, such as
  `delegate`, as `attributes`. In cspell-parsers, that conversion goes in `@internal/utils`.
- In cspell's map, a pair of two zeros means the next pair isn't verbatim, even when its two lengths are equal. See the
  doc comment of `SourceMap` in `@cspell/cspell-types`.

### Defaults

| Setting               | Default                 |
| --------------------- | ----------------------- |
| Counting carets       | Visible characters      |
| Tab width             | 4                       |
| Wrapping              | Disabled                |
| Screen width          | 120                     |
| Room for labels       | 40                      |
| Collapsing            | Enabled                 |
| Context around marks  | 1 line before and after |
| Line numbers          | Disabled                |
| Mask of unmarked text | Disabled                |

### Lines

- A line with everything emitted gets no mask line. The mask line comes first under the source line, before the caret
  rows.
- With line numbers enabled, the `@@` marker keeps its count, and its margin is blank.
- The margin's width follows the largest line number in the file.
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
- The Diff language colors `#` lines as comments and `@@` lines as ranges. It colors a `>` line as added only when it's
  empty or a space follows the `>`, which the separator after `>` now gives every source line. Lines that start with `|` get no color either.

### Prior art

- `vscode-tmgrammar-test` writes the same `>` and `#` lines to `.snap` files, with no grammar for them.
- Tree-sitter's corpus tests compare a whole syntax tree, and its highlight tests put `^` and `<-` in comments in the
  source.
- vitest's file snapshots compare any text with a stored file.

<!-- cspell:ignore tmgrammar -->
