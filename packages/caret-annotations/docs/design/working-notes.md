# Caret annotations: working notes

Status: in progress

Working notes for [the design](./README.md). They aren't kept current once the feature is finished. The code is the
source of truth.

## To do

- [ ] Build [what's left of the library](#not-built-yet).
- [ ] Use it in the Markdown parser's tests.

## Later

- [Streaming segments](#streaming-segments).
- A count of columns closer to the width on screen. Wide characters take about 1.7 columns in editors and on GitHub,
  and exactly 2 in terminals.
- A mode that writes every line fully escaped, as a JSON string.
- A test in the Markdown parser's suite that checks every stored caret file still has its input. vitest doesn't notice
  a stored file whose test is gone.

## Settled along the way

- Wrapping doesn't look for the end of a sentence. Each source line wraps on its own, so an edit only changes how its
  own line wraps.
- Two annotations that overlap and both run past the end of a line: the order of the rows says which `\` belongs to
  which. That's enough for a reader.
- The grammar's scope name is `text.caret`. TextMate uses `text.` for formats that aren't code.

## API

The library's interface, options and defaults. [The caret file format](../format.md) explains to a reader what a file
means. This says what the library writes, and what a caller can change.

### Writing a segment

A function takes a source, its annotations and the options, and returns one segment as a string. A caller can call it
for each segment and join the results into one `.caret` file.

Two options put something at the start of the segment, the front matter first:

- **`frontMatter`:** a string, written as it is between two `---` lines.
- **`header`:** text such as the source's path, written as `// ` comment lines. An empty line of it is written `//`.

The source can be a part of a file. Two options say where it is. Neither skips any of the source.

- **`startLineNumberingAt`:** the number of the source's first line, such as 40. It doesn't enable line numbers, which
  are an option of their own.
- **`omittedLinesBefore`:** how many lines were left out before the source, such as 19. They show as a marker before it,
  `@@ 19 lines @@`. They're omitted lines, so they join any lines that collapsing omits next to them.

What each combination gives:

| Given                  | Number of the first line         | Lines left out before it |
| ---------------------- | -------------------------------- | ------------------------ |
| Neither                | 1                                | None                     |
| `omittedLinesBefore`   | The one after the lines left out | As given                 |
| `startLineNumberingAt` | As given                         | None                     |
| Both                   | As given                         | As given                 |

So `omittedLinesBefore: 19` alone makes the first line number 20.

```ts
/** Returns one segment: a source text and its annotations, in the caret format. */
function caretText(source: string, annotations: Iterable<Annotation>, options?: CaretTextOptions): string;
```

### Streaming segments

Not built for now. The function and its types have no names yet.

- The function takes an iterable of segments, and returns an iterable of strings, one complete string for each segment.
- It reads a segment only when the caller asks for its result.
- A segment has a source, its annotations, its front matter, its header, and the two options that say where the source
  is in its file. The other options, such as the tab width, are the same for all segments.
- Offsets in the annotations are relative to the segment's source, so the caller doesn't need the rest of the file.
- An annotation stays within its segment.
- A segment is done before the next one is read. So lines left out at its end have their own marker, and those before
  the next segment show at the start of that one.
- Line numbers never continue from one segment to the next. When two segments come from the same file, the caller gives
  the second one's first line number.
- The caller also decides what `omittedLinesBefore` counts in a second segment: the lines since the previous segment, or
  since the start of the file. When it's since the previous one, the first line number has to be given too.

### Annotation

The shape:

```ts
interface Annotation {
  /** Where the annotation is in the source, as [start, end] offsets. The end is exclusive. */
  range: [start: number, end: number];
  /** The transformed text. Can be left out when it's the same as the source in the range. */
  text?: string;
  /** How the text maps to the source, as pairs of lengths, the same as cspell's map. */
  map?: number[];
  /** What the text is, shown after the marks in the order given. */
  labels: string[];
  /** Anything else to show, as `name: value` rows after the labels, in the object's key order. */
  attributes?: Record<string, string>;
}
```

- The caller sorts the annotations by where they start. The library doesn't sort them. It writes the rows under a
  line in the order it's given.
- Ranges can overlap, and one can start in the middle of another. It isn't common, but the library handles it.
- The library doesn't check its input. Bad input gives bad output, such as from a range outside its source, a map that
  doesn't add up to its range, or an offset inside a surrogate pair.
- Offsets in `range` and lengths in `map` count UTF-16 code units, as JavaScript string indices and cspell do. When
  the source is a whole file, a caller can pass cspell's values as they are. When it's a part of one, the caller
  subtracts the part's offset in the file from `range`.
- A grammar token gives a `range` and its scopes as `labels`.
- A cspell `ParsedText` gives `range`, `text` and `map`, its tags as `labels`, and anything else, such as `delegate`, as
  `attributes`. In cspell-parsers, that conversion is in `@internal/caret-snapshots`.
- In cspell's map, a pair of two zeros means the next pair isn't verbatim, even when its two lengths are equal. See the
  doc comment of `SourceMap` in `@cspell/cspell-types`.

### Options

These options exist: `header`, `omittedLinesBefore`, `tabWidth`, `collapse`, `contextLines` and `replacements`. Two have
a name but no code yet: `frontMatter` and `startLineNumberingAt`. The others have no name yet.

| Option                         | Default           |
| ------------------------------ | ----------------- |
| Character width                | Code point        |
| Tab width                      | 4                 |
| Collapsing                     | Enabled           |
| Lines of context               | 1                 |
| Line numbers                   | Disabled          |
| Repeated source lines          | Disabled          |
| Mask                           | Disabled          |
| Wrapping                       | Disabled          |
| Screen width, when wrapping    | 120               |
| Room for labels, when wrapping | 40                |
| Replacement map                | The standard ones |

- **Character width:** one column per code point, or per extended grapheme cluster (UAX #29), or per
  UTF-16 code unit. Per grapheme cluster, each cluster is written as it is, in one column. A cluster that is a lone mark
  gets `◌` before it, a cluster that is a lone zero-width character becomes `⬚`, and a line never wraps inside a
  cluster.
- **Line numbers:** the library right-aligns them in a margin at least 4 digits wide, which widens from the first line
  that needs more.
- **Repeated source lines:** a number of annotations. The library repeats the source line after each group of that many,
  when more annotations follow on the line. With 1, every annotation has the source line above it.
- **Tab width:** tabs expand to the next multiple of it.
- **Replacement map:** anything with a `get` method, such as a `Map`. The library calls it for each character, as it
  measures one, and shows what it returns. When it returns `undefined`, the standard replacement is used. It doesn't
  change placeholders.

  ```ts
  interface ReplacementMap {
    /** Returns what to show for the character, or undefined for the standard replacement. */
    get(char: string): string | undefined;
  }
  ```

- **Empty lines, and comments other than the `header`,** aren't options. The library writes one segment. Whoever
  creates the file adds them around it.

## Not built yet

What the library will do for the options that have no code yet. Each part goes once its code exists.

### Front matter

- The library adds the `---` lines, and a line break after the text when it doesn't end with one.
- With line numbers, front matter has no margin.

### Line numbers

- The margin is before the prefix: the number, then a space. A source line and the rows under it have margins of the
  same width.
- Rows, repeats, continuation lines and markers have a blank margin. The lines of the `header` have none.

### Repeated source lines

- A repeat goes between the rows of two annotations, not between the rows of one.
- When the line is wrapped, it repeats only the part above it.

### Mask

- A source line with text that no annotation emits gets one mask row, directly under it.
- Collapsing keeps a line that has a mask row, even when it has no annotations.
- Whitespace gets a `-` only when the text on both sides of it has one. So indentation stays blank, and a dropped
  sentence is one solid run.

### Wrapping

- A source line wraps when it's wider than the screen width minus the room for labels. The line number margin counts
  toward the width.
- It wraps at the last place that fits: before a space, or else after punctuation or a symbol, or else anywhere. It
  doesn't wrap at a no-break space, or between a letter and its accent.
- Each part has some text, not only whitespace. It gets its own rows, and starts at the same column as a source line.
- An annotation that continues in the next part has `\` in place of its labels, as on separate lines.
- If the labels don't all fit next to the marks, they all go below them, one per row, starting at the first mark.
- A label that still doesn't fit is split, after a `.` where possible. The first part ends with `\`, and the rest is
  indented two more columns.
- An `=` row goes under the part where its text starts. It wraps the same way, with the whole screen width. Each
  continuation is another `=` row, starting in the same column.

## Notes

### Lines

- The `=` rows follow the same rules as source lines, so they need no quotes or escapes.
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
