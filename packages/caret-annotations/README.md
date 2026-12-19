# @streetsidesoftware/caret-annotations

> [!WARNING]
> This package is a work in progress, and it isn't published. Its API can still change.

A file format and a library for visualizing the output of parsers, grammars, colorizers, etc. A `.caret` file shows the
source text, with carets under each annotated part and its labels next to them. Commit these files next to a parser's
tests, and a pull request's diff shows what a parser change did.

## Usage

Use `caret` to turn a source text and its annotations into a segment of a `.caret` file:

```ts
import { caret } from '@streetsidesoftware/caret-annotations';

const source = "let s = 'caf&eacute;';\n";

const segment = caret(
  source,
  [
    { range: [0, 3], labels: ['storage.type'] },
    {
      range: [8, 21],
      text: 'café',
      map: [1, 0, 3, 3, 8, 1, 1, 0],
      labels: ['string'],
      attributes: { quote: 'single' },
    },
  ],
  { header: 'example.ts' },
);
```

The segment is:

```text
// example.ts
> let s = 'caf&eacute;';
# ^^^ storage.type
#         -^^^^^^^^^^^- string
#                       quote: single
=          café
```

The function returns text. A `.caret` file has one or more segments, so join the results to put several in one file.
Writing the file is up to the caller, such as a test runner's file snapshots:

```ts
await expect(segment).toMatchFileSnapshot('snapshots/example.ts.caret');
```

### Annotations

| Property     | Meaning                                                                            |
| ------------ | ---------------------------------------------------------------------------------- |
| `range`      | Where it is in the source, as `[start, end]` string offsets. The end is exclusive. |
| `labels`     | What the text is, shown after the marks.                                           |
| `text`       | The text the range is transformed into. Leave it out when it's the same.           |
| `map`        | Pairs of lengths: a span of the source, then the span of `text` it becomes.        |
| `attributes` | Anything else to show, as `name: value` rows.                                      |

Sort the annotations by where they start. The rows under a line are in the order given. Ranges can overlap.

### Options

| Option                     | Default | Meaning                                                                                    |
| -------------------------- | ------- | ------------------------------------------------------------------------------------------ |
| `frontMatter`              |         | Text, such as YAML, to write between two `---` lines at the start of the segment.          |
| `header`                   |         | Text to write as `//` comments, after any front matter.                                    |
| `omittedLinesBefore`       | `0`     | How many lines were left out before the source. They show as a marker.                     |
| `startLineNumberingAt`     |         | The line number of the first line. By default, one more than `omittedLinesBefore`.         |
| `showLineNumbers`          | `false` | Show the line number of each source line.                                                  |
| `lineNumberMarginWidth`    | `3`     | The number of digits to leave room for. A longer number widens the margin.                 |
| `collapse`                 | `true`  | Omit the source lines that have no marks under them.                                       |
| `contextLines`             | `1`     | The number of lines to keep around each line with marks when collapsing.                   |
| `annotationsPerSourceLine` | `0`     | How many annotations to write before repeating the source line, or `0` to never repeat it. |
| `showMask`                 | `false` | Show the mask: a row of `-` under the source text that no annotation emits.                |
| `useLineWrapping`          | `false` | Split the lines that are too wide for `lineWrappingWidth`.                                 |
| `lineWrappingWidth`        | `120`   | The number of columns to wrap lines at, with the margins for line numbers and labels.      |
| `labelMarginWidth`         | `40`    | The columns of `lineWrappingWidth` to leave free for labels, on the right.                 |
| `tabWidth`                 | `4`     | The number of columns between tab stops.                                                   |
| `replacements`             |         | A `Map` from a character to what to show for it, in place of the standard one.             |

The mask shows what was dropped: text outside every annotation, and text that a `map` turns into nothing.

## The format

[The caret file format](https://github.com/streetsidesoftware/cspell-parsers/blob/main/packages/caret-annotations/docs/format.md)
describes what a `.caret` file contains.

## Colors

The package includes a TextMate grammar that colors `.caret` files. Its scope name is `text.caret`.

Import it as `@streetsidesoftware/caret-annotations/caret.tmLanguage.json`. A VS Code extension needs the path of the
file instead, relative to the extension.
