# The caret file format

The caret format is a visual representation of annotated text. The annotations can come from a parser, a TextMate
grammar, a colorizer or a compiler's tokenizer. It doesn't aim to be exact. It aims to be good enough to read, and to
work well in a diff. As a snapshot format, it shows how changes to a tool or grammar can impact the output.

## Terms

- **Source:** the text that's annotated.
- **Annotation:** a range of the source, with labels, attributes, and optionally the text it is transformed into.
- **Label:** a name for what an annotation is, such as a tag or a TextMate scope.
- **Attribute:** a `name: value` pair attached to an annotation.
- **Transformed text:** the text an annotation produces, when it differs from its range of the source.
- **Map:** pairs of span lengths, as in cspell's source map: a span of the source, then the span of text it becomes.
  An annotation with transformed text and no map is one pair over its whole range. An annotation with no transformed
  text is copied unchanged.
- **Emitted:** a source character is emitted when its pair's text span isn't empty.
- **Skipped:** the characters of a range before its first emitted character, and after its last. If nothing in
  the range is emitted, every character is skipped. Nothing but the map decides this.

## Example

A Markdown file, with labels such as a Markdown parser could give:

````text
> # Totals
#   ^^^^^^ text.heading.h1
>
> Run `npm start` and say caf&eacute;
# ^^^^ text
#      ^^^^^^^^^ code.inline
#                ^^^^^^^^^^^^^^^^^^^^ \
=                 and say café
> twice. See the [guide](install.md).
# ^^^^^^^^^^^^^^^ text
#                 ^^^^^ text.link.text
#                        ^^^^^^^^^^ url
#                                   ^ text
>
> ```ts
> let a = 1;
# ^^^^^^^^^^ code.block.content.ts
#            language: typescript
> ```
````

## The file

- Holds one or more snapshots, one after another. A snapshot is the output for one source. Nothing in the format marks
  where one ends; comments and empty lines are how the file's creator separates them.
- A file with one snapshot is usually named after its source file, with `.caret` appended: `example.ts.caret`.
- UTF-8. Every line ends with `\n`.
- An empty line has no meaning. It can be used anywhere to separate parts of the file, and a reader can ignore it.
- Every line other than an empty line or a comment starts with a prefix that gives its kind, followed by one space as a
  separator. A line with nothing after the separator ends at the prefix, so an empty source line is `>`. With line
  numbers enabled, the line number margin comes first.
- No line ends with White_Space characters. A source line is trimmed after the replacements in Columns. Carets
  can extend past the trimmed end.

## Line kinds

| Prefix | Line                                        | Position                                      |
| ------ | ------------------------------------------- | --------------------------------------------- |
| `>`    | Source line                                 | In source order                               |
| `\|`   | Continuation of a wrapped source line       | After the previous part and its rows          |
| `#`    | Mask row                                    | Directly under its source line                |
| `#`    | Caret row                                   | Under its source line, after the mask row     |
| `#`    | Label row, when labels wrap                 | Directly under its caret row                  |
| `#`    | Attribute row, `name: value`                | After its annotation's labels                 |
| `=`    | Transform row                               | After its annotation's other rows on the line |
| `@@`   | Marker for omitted lines, `@@ <n> lines @@` | In place of the omitted lines                 |
| `//`   | Comment                                     | Anywhere                                      |

## Comments

- A line that starts with `//`, after any spaces, is a comment. Everything after the `//` is its text, so `/////` is a
  comment too. No space is needed after the `//`.
- A comment has no meaning in the format. Whoever creates the file can add comments anywhere, such as the path of a
  snapshot's source above it.
- A comment doesn't depend on line numbers. It can start at column 0, or be indented with spaces, such as to line up
  with the prefixes below it. No other line kind starts with `//` after spaces, so it can't be mistaken for one.

```text
// fixtures/markdown/intro.md
> # Totals
#   ^^^^^^ text.heading.h1

// fixtures/markdown/links.md
> See the [guide](install.md).
#          ^^^^^ text.link.text
```

## Source lines

- The source is split at `\n` and `\r\n`. The line break isn't part of the line.
- A trailing line break doesn't produce an empty last line.
- An empty source produces an empty snapshot, with no lines.

## Columns

- Columns are counted from the prefix, which is column 0. Column 1 is the separator. Source column `c` is at column
  `c + 2` of every row under the line. With line numbers enabled, the margin comes before column 0.
- The replacement characters below are the defaults. An option maps a code point to a different replacement. A
  replacement is one code point, so it takes one column.
- **Width:** each code point takes one column. Counting by extended grapheme cluster (UAX #29) or by UTF-16 code unit
  is an option.
- **Tab (U+0009):** expands with spaces to the next multiple of the tab width (default 4), counted from source column 0.
- **C0 controls and DEL:** U+0000–U+001F, other than U+0009 and the line breaks, and U+007F are replaced by their
  Control Pictures character, such as `␛` for U+001B. A lone U+000D inside a line is replaced too.
- **C1 controls and line separators:** NEL (U+0085), U+2028 and U+2029 are replaced by `␤` (U+2424). The other C1
  controls, U+0080–U+009F, are replaced by `�` (U+FFFD).
- **Combining marks:** a code point of General_Category Mark (Mn, Mc, Me) that isn't a zero-width character is written
  after `◌` (U+25CC), so it's drawn on its own in its one column: `e` followed by U+0301 is written `e◌́`.
- **Zero-width characters:** a code point with the Default_Ignorable_Code_Point property, other than U+00AD, such as
  U+200B, U+200D or U+FE0F, is replaced by `⬚` (U+2B1A). An emoji sequence is split by this.
- **U+00AD SOFT HYPHEN:** shown as `‧` (U+2027 HYPHENATION POINT), so it isn't mistaken for a hyphen.
- **With grapheme cluster width:** each cluster is written as it is, in one column. A cluster that is a lone mark gets
  `◌` before it, and a cluster that is a lone zero-width character becomes `⬚`.

## Caret rows

An annotation gets one caret row on each source line its range covers at least one character of.

- **Marks** cover the annotation's range on that line, one per column: `-` under skipped characters, `^` under the
  rest. A line that holds only skipped characters gets only `-`.
- **Labels** follow the marks after one space, separated by spaces, in the given order. With no labels, the row ends
  after the marks.
- **Multi-line:** on every line of the range but the last, `\` replaces the labels. Each part of a wrapped line
  counts as a line.
- **Order:** caret rows under a line are sorted by their first mark's column. Ties keep the order the annotations
  were given in.

```text
> let s = 'caf&eacute;';
#         -^^^^^^^^^^^- string
=          café
```

The map is `1, 0, 3, 3, 8, 1, 1, 0`. The quotes are skipped, and `&eacute;` is one pair that becomes `é`.

## Transform rows

- The transformed text is split at its own line breaks. Each resulting line goes under the source line where it
  starts.
- A line gets a row only when it differs from its source: the source from the first emitted character it comes from
  to the last, including non-emitted characters in between. So a range whose only change is skipped characters at its
  ends gets no row.
- A row has the prefix `=`, and the line starts in the column of the annotation's first `^` on that source line, so
  it stands under the source it comes from.
- With wrapping, "source line" here means the part of the wrapped line where the transformed line starts.
- The line is rendered like a source line, by every rule in Columns: tabs expanded, controls replaced, combining marks
  written after `◌`, zero-width characters replaced, trailing White_Space trimmed. No quoting or escaping.
- A line break at the end of the transformed text produces no row.

```text
> Say caf&eacute;
#     ^^^^^^^^^^^ \
=     café
> twice.
# ^^^^^^ text
```

The second line emits `twice.` unchanged, so it has no row. If a parser joined the two lines, the result is one row,
`=     cafétwice.`, and no row under the second line.

The code points of the transformed text show, in their order. A LaTeX accent comes before its letter, and the
Unicode combining accent after it:

```text
> caf\'{e}
# ^^^^^^^^ text
= cafe◌́
```

A parser that produces a precomposed `é` (U+00E9) shows `= café` instead.

## Attribute rows

- One row per attribute, `name: value`, after the row with the annotation's labels.
- Starts in the column of the labels.
- In the given order.

## Labels and attribute values

- Labels, attribute names and attribute values are written as given, rendered like a source line: tabs expanded,
  controls replaced, marks and zero-width characters shown as in Columns. Line breaks are replaced by their Control
  Pictures character too, such as `␊` for U+000A, so every value stays on its row.
- Tabs expand from the start of the label, name or value.
- Trailing White_Space is trimmed, so an empty value writes `name:`.
- A label that contains a space reads as two labels. Keeping labels free of spaces is up to the caller.

## Collapsing

Enabled by default. An option keeps every line.

- Source lines with no caret row and no mask row are omitted, except for context: by default, 1 line before and
  after each line that has rows.
- Each run of 2 or more consecutive omitted lines becomes one marker, `@@ <n> lines @@`, such as `@@ 12 lines @@`.
  This applies at the start and end of the source too.
- A run of 1 line isn't omitted. It's shown like a context line, since a marker wouldn't make the output shorter.

## Line numbers

Disabled by default.

- A margin before the prefix holds the 1-based source line number, right-aligned, followed by a space. It's 4 digits
  wide, or the digit count of the largest line number if that's more.
- Each snapshot numbers its own source from 1, and has its own margin width.
- Rows, continuation lines and markers have a blank margin. Comments and empty lines have none.
- With wrapping enabled, the margin counts toward the screen width, so enabling line numbers can change where lines
  wrap. Nothing else changes.

```text
     @@ 4 lines @@
   5 > function total(values) {
   6 >   // running total
     #   ^^^^^^^^^^^^^^^^ comment.line.double-slash.ts
   7 >   let sum = 0;
     @@ 12 lines @@
```

## Mask

Disabled by default. A mask row shows which characters of a source line no annotation emits.

- A source line with any non-emitted character gets one mask row.
- `-` marks each non-emitted character.
- White_Space characters get a `-` only when the nearest non-White_Space character on each side is non-emitted too.
  Otherwise they're blank. So indentation stays blank, and a non-emitted run is one unbroken line of dashes.

```text
> Two [guide](install.md)s say café.
#     -     --          -  ---------
```

## Wrapping

Disabled by default. Settings: screen width (default 120) and room for labels (default 40). Both count columns from
the start of the output line, the line number margin included.

- A source line wider than the screen width minus the room for labels wraps before the last White_Space character
  that fits, other than the no-break spaces U+00A0, U+2007 and U+202F. The continuation starts with `|`, and each
  part gets its own rows.
- Where a line wraps depends only on the source and the settings, never on the annotations.
- If the labels don't all fit on the caret row, they all move to label rows, one label per row, starting in the
  column of the first mark.
- A label that still doesn't fit is split, after a `.` where possible. The first part ends with `\`. The rest goes on
  the next row, indented two more columns.

With a screen width of 50 and room for labels of 10:

```text
> > - > ## See the [guide](install.md)
#                   ^^^^^
#                   text.link.text
#                   location.quote.list.quote.\
#                     heading.h2.link.text
```

## Options

| Option                         | Default       |
| ------------------------------ | ------------- |
| Character width                | Code point    |
| Tab width                      | 4             |
| Collapsing                     | Enabled       |
| Lines of context               | 1             |
| Line numbers                   | Disabled      |
| Mask                           | Disabled      |
| Wrapping                       | Disabled      |
| Screen width, when wrapping    | 120           |
| Room for labels, when wrapping | 40            |
| Replacement characters         | As in Columns |

<!-- cspell:ignore cafétwice precomposed -->
