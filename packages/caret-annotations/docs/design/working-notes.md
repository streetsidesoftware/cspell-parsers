# Caret annotations: working notes

Status: in progress

Working notes for [the design](./README.md). They aren't kept current once the feature is finished. The code is the
source of truth.

## To do

- [ ] [Move the package to the toolbox](#the-move-to-the-toolbox).
- [ ] In the toolbox, build the tool that takes a source file and a TextMate grammar, and writes a caret file. It then
      makes the fixtures of the grammar tests here, and replaces the code in those tests that does the same. Still to
      decide: the tool depends on this package, so a test here that uses the tool makes the two depend on each other.
- [ ] Use caret files in the Markdown parser's tests.

## Later

- Other ways to count columns than one per code point. None is needed now.
  - One per extended grapheme cluster (UAX #29), or one per UTF-16 code unit.
  - Closer to the width on screen. Wide characters take about 1.7 columns in editors and on GitHub, and exactly 2 in
    terminals.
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

- **`frontMatter`:** a string, written as it is between two `---` lines. An empty string writes nothing.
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
function caret(source: string, annotations: Iterable<Annotation>, options?: CaretOptions): string;
```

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
  goes past its range, or an offset inside a surrogate pair.
- The last pair of a map can be left out when it copies the rest of the range.
- Offsets in `range` and lengths in `map` count UTF-16 code units, as JavaScript string indices and cspell do. When
  the source is a whole file, a caller can pass cspell's values as they are. When it's a part of one, the caller
  subtracts the part's offset in the file from `range`.
- A grammar token gives a `range` and its scopes as `labels`.
- A cspell `ParsedText` gives `range`, `text` and `map`, its tags as `labels`, and anything else, such as `delegate`, as
  `attributes`. In cspell-parsers, that conversion is in `@internal/caret-snapshots`.
- In cspell's map, a pair of two zeros means the next pair isn't verbatim, even when its two lengths are equal. See the
  doc comment of `SourceMap` in `@cspell/cspell-types`.

### Options

| Option                     | Default                  | What it sets                                        |
| -------------------------- | ------------------------ | --------------------------------------------------- |
| `frontMatter`              | None                     | The front matter                                    |
| `header`                   | None                     | The comment above the source                        |
| `omittedLinesBefore`       | 0                        | How many lines were left out before the source      |
| `startLineNumberingAt`     | `omittedLinesBefore` + 1 | The number of the first line                        |
| `showLineNumbers`          | Disabled                 | Line numbers                                        |
| `lineNumberMarginWidth`    | 3                        | How many digits the line number margin has room for |
| `collapse`                 | Enabled                  | Collapsing                                          |
| `contextLines`             | 1                        | Lines of context                                    |
| `annotationsPerSourceLine` | 0                        | When to repeat the source line                      |
| `showMask`                 | Disabled                 | The mask                                            |
| `useLineWrapping`          | Disabled                 | Wrapping                                            |
| `lineWrappingWidth`        | 120                      | The width of a whole row, with both margins         |
| `labelMarginWidth`         | 40                       | The columns kept free for labels, on the right      |
| `tabWidth`                 | 4                        | Tab stops                                           |
| `replacements`             | The standard ones        | What to show for a character                        |

- **Names:** an option that enables something starts with `show` or `use`, so it reads as a statement. `collapse` is a
  verb already. Where a number can disable something, 0 does.
- **Repeated source lines:** with 1, every annotation has the source line above it. When the line is wrapped, only the
  piece above is repeated.
- **Mask:** whitespace gets a `-` only when the text on both sides of it has one. So indentation stays blank, and a
  dropped sentence is one solid run.
- **Label margin:** a source line always leaves the 2 columns that a ` \` needs, even with a smaller margin.
- **Where a line wraps:** before a space, or else after punctuation or a symbol, or else anywhere. It only wraps
  at a no-break space, or between a letter and its accent, when nothing else fits.
- **Tabs** expand to the next multiple of `tabWidth`.
- **Replacements:** anything with a `get` method, such as a `Map`. The library calls it for each character, as it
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

## The move to the toolbox

What to know before moving the package:

- `@internal/caret-snapshots` uses the workspace package. It needs a published version afterwards.
- Files that stay here link to this package's docs: `docs/designs/README.md`, `docs/feature-design.md` and the README of
  `@internal/caret-snapshots`.
- The TypeScript and build configs extend files shared in this repository.
- The `repository` field in `package.json` points here, and so does the link to the format in the package's README.
- The toolbox's Prettier and spell checker must skip the fixtures, and git must keep their line endings as LF.
- The package is private, at version `0.0.0`.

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
