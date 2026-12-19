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
  text is copied unchanged. A pair of equal lengths maps character by character, unless a `0, 0` pair comes before it.
  All the text of any other pair starts where the pair's source starts.
- **Emitted:** a source character is emitted when its pair's text span isn't empty.
- **Skipped:** on each source line, the characters of a range before the first one that's emitted, and after the last.
  If none on the line is emitted, they're all skipped. Nothing but the map decides this.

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
  separator. A line with nothing after the separator ends at the prefix, so an empty source line is `>`. In a snapshot
  with line numbers, the line number margin comes first.
- No line ends with White_Space characters. A source line is trimmed after the replacements and placeholders in Columns.
  Carets can extend past the trimmed end.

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
| `^`    | Repeat of the source line                   | Between the rows of two annotations           |
| `@@`   | Marker for omitted lines, `@@ <n> lines @@` | In place of the omitted lines                 |
| `//`   | Comment                                     | Anywhere                                      |

## Comments

- A line that starts with `//`, after any White_Space, is a comment. Everything after the `//` is its text, so `/////`
  is a comment too. No space is needed after the `//`.
- A comment has no meaning in the format. Whoever creates the file can add comments anywhere, such as the path of a
  snapshot's source above it.
- A comment doesn't depend on line numbers. It can start at column 0, or be indented with any White_Space, such as to
  line up with the prefixes below it. No other line kind starts with `//` after White_Space, so it can't be mistaken for
  one.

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
- An empty source has no lines. Lines left out before it still get a marker.

## Columns

- Columns are counted from the prefix, which is column 0. Column 1 is the separator. Source column `c` is at column
  `c + 2` of every row under the line. In a wrapped line, each part counts from its own first character at column 2.
  In a snapshot with line numbers, the margin comes before column 0.
- **Character width:** each code point takes one column.
- **Tab (U+0009):** expands with spaces to the next multiple of 4, counted from source column 0.

### Replacements

These characters are shown as another character, in their own column.

- **C0 controls and DEL:** U+0000–U+001F, other than U+0009 and the line breaks, and U+007F are replaced by their
  Control Pictures character, such as `␛` for U+001B. A lone U+000D inside a line is replaced too.
- **C1 controls and line separators:** NEL (U+0085), U+2028 and U+2029 are replaced by `␤` (U+2424). The other C1
  controls, U+0080–U+009F, are replaced by `�` (U+FFFD).
- **Zero-width characters:** a code point with the Default_Ignorable_Code_Point property, other than U+00AD, such as
  U+200B, U+200D or U+FE0F, is replaced by `⬚` (U+2B1A). An emoji sequence is split by this.
- **U+00AD SOFT HYPHEN:** shown as `‧` (U+2027 HYPHENATION POINT), so it isn't mistaken for a hyphen.

### Placeholders

A placeholder is inserted before a character. It replaces nothing.

- **Combining marks:** a code point of General_Category Mark (Mn, Mc, Me) that isn't a zero-width character is written
  after `◌` (U+25CC), so it's drawn on its own in its one column: `e` followed by U+0301 is written `e◌́`.

## Caret rows

An annotation gets one caret row on each source line its range covers at least one character of.

- **Marks** cover the annotation's range on that line, one per column: `-` under skipped characters, `^` under the
  rest. A line that holds only skipped characters gets only `-`.
- **Labels** follow the marks after one space, separated by spaces, in the given order. With no labels, the row ends
  after the marks.
- **Multi-line:** on every line of the range but the last, `\` replaces the labels. Each part of a wrapped line
  counts as a line.
- **Order:** caret rows under a line are in the order of the annotations, normally by where each one starts.
- **Overlap:** ranges can overlap, and one can start in the middle of another. Each annotation still gets its own rows.
- **Empty range:** a range that covers no characters, such as the place where a parser inserts text, gets one `^` at its
  position. At the end of a line, that's the column after the last character. A position after a trailing line
  break is shown at the end of the last line. A range that covers only line breaks is shown like an empty range at its
  start.

```text
> let s = 'caf&eacute;';
#         -^^^^^^^^^^^- string
=          café
```

The map is `1, 0, 3, 3, 8, 1, 1, 0`. The quotes are skipped, and `&eacute;` is one pair that becomes `é`.

A doc comment, where a parser drops the comment's delimiters and the `*` at the start of each line:

```text
> /**
# --- \
>  * one
# ---^^^ \
>  * two
# ---^^^ \
>  */
# --- comment.block.doc
```

Two ranges that overlap:

```text
> let total = 1;
# ^^^^^^^^^ declaration
#     ^^^^^^^^^ assignment
```

An empty range at the end of a line, where a parser inserts a semicolon:

```text
> return total
#             ^ semicolon.inserted
=             ;
```

## Transform rows

- The transformed text is split at a line break when the source of its pair has a line break too, and the text after it
  starts on a later source line than the line break does. Each resulting line goes under the source line where it
  starts.
- Any other line break in the text is shown like other control characters: `␊` for `\n`, and `␍␊` for `\r\n`.
- A line gets a row only when it differs from its source: the source from the first emitted character it comes from
  to the last, including non-emitted characters in between. So a line whose only change is skipped characters gets no
  row. The line break that a line ends at isn't compared. If its pair doesn't map character by character, the rest of
  the pair is, other than White_Space dropped or added next to the line break. White_Space that's shown as a symbol,
  such as `␌` or an added `␊`, still counts.
- A row has the prefix `=`, and the line starts in the column of the annotation's first `^` on that source line, so
  it stands under the source it comes from. If the annotation has no `^` there, the row goes under its next source line
  that has one. If there is none, it goes under the annotation's last line, in the column of its first mark.
- Each part of a wrapped source line counts as a line here: the row goes under the part where the transformed line
  starts, in the column of the first `^` on that part.
- When lines are wrapped, a row wider than the screen width wraps by the same break rules as a source line, with the
  whole screen width, since a transform row has no labels. Each continuation is another `=` row, with its text starting
  in the same column. Like a part of a source line, it starts with the White_Space it wrapped before.
- The line is rendered like a source line, by every rule in Columns: tabs expanded, controls replaced, combining marks
  written after `◌`, zero-width characters replaced, trailing White_Space trimmed. No quoting or escaping.
- A line break at the end of the transformed text isn't shown when the source of its pair ends with a line break too.
- A row with nothing left after trimming is a bare `=`, such as when a line break becomes a space.

```text
> Say caf&eacute;
#     ^^^^^^^^^^^ \
=     café
> twice.
# ^^^^^^ text
```

The second line emits `twice.` unchanged, so it has no row. If a parser joined the two lines, the result is one row,
`=     cafétwice.`, and no row under the second line.

A decoded escape gives a line break that the source doesn't have, so the text stays in one row:

```text
> const s = 'one\ntwo';
#           -^^^^^^^^- string
=            one␊two
```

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

## Repeated source lines

A source line can be repeated between its rows, so that the marks of a long list stay close to the text they point at.

- A repeat has the prefix `^` and the same text as the source line above it. It adds nothing new.
- It comes between the rows of two annotations, never between the rows of one.
- When the line is wrapped, a repeat shows only the part above it.

```text
> export const total = price * count;
# ^^^^^^ keyword.export
#        ^^^^^ storage.type
#              ^^^^^ variable.constant
^ export const total = price * count;
#                    ^ operator.assignment
#                      ^^^^^ variable.read
#                            ^ operator.arithmetic
^ export const total = price * count;
#                              ^^^^^ variable.read
```

## Labels and attribute values

- Labels, attribute names and attribute values are written as given, rendered like a source line: tabs expanded,
  controls replaced, marks and zero-width characters shown as in Columns. Line breaks are replaced by their Control
  Pictures character too, such as `␊` for U+000A, so every value stays on its row.
- Tabs expand from the start of the label, name or value.
- Trailing White_Space is trimmed, so an empty value writes `name:`.
- A label that contains a space reads as two labels. Keeping labels free of spaces is up to the caller.

## Collapsing

A snapshot may be collapsed. Then:

- Source lines with no caret row and no mask row are omitted, except for context: the same number of lines before and
  after each line that has rows, throughout the snapshot.
- Each run of 2 or more consecutive omitted lines becomes one marker, `@@ <n> lines @@`, such as `@@ 12 lines @@`.
  This applies at the start and end of the source too.
- A run of 1 line isn't omitted. It's shown like a context line, since a marker wouldn't make the output shorter.

A snapshot can also leave out lines because whoever wrote it didn't have them, such as the lines between two parts of a
file. These are omitted lines too, whether or not the snapshot is collapsed. They join any omitted lines next to them in
one marker. If that's a single line, the marker is `@@ 1 line @@`, since there's no line to show instead.

## Line numbers

A snapshot may have line numbers. Then:

- A margin before the prefix holds the line's number in its source, counted from 1, followed by a space. The number is
  usually padded with spaces on the left, so the prefixes line up.
- Rows, repeats, continuation lines and markers have a blank margin of spaces. Comments and empty lines have none.
- A source line and the rows under it have margins of the same width, so the carets stay under the characters they mark.
- When lines are wrapped, the margin counts toward the screen width. Nothing else changes.

```text
     @@ 4 lines @@
   5 > function total(values) {
   6 >   // running total
     #   ^^^^^^^^^^^^^^^^ comment.line.double-slash.ts
   7 >   let sum = 0;
     @@ 12 lines @@
```

## Mask

A snapshot may have mask rows. A mask row shows which characters of a source line no annotation emits. Then:

- A source line with any non-emitted character gets one mask row.
- `-` marks each non-emitted character.
- White_Space characters get a `-` only when the nearest non-White_Space character on each side is non-emitted too.
  Otherwise they're blank. So indentation stays blank, and a non-emitted run is one unbroken line of dashes.

```text
> Two [guide](install.md)s say café.
#     -     --          -  ---------
```

## Wrapping

A snapshot may wrap long lines. Wrapping uses two widths, the same throughout the snapshot: the screen width and the
room for labels. Both count columns from the start of the output line, the line number margin included. Then:

- A source line wider than the screen width minus the room for labels wraps at the last break that fits and leaves the
  part at least one character that isn't White_Space, of the first kind in this list that has one:
  1. Before a White_Space character, other than the no-break spaces U+00A0, U+2007 and U+202F.
  2. After a code point that isn't White_Space, a letter (L), a mark (M) or a digit (N), such as `.`, `/`, `(` or `,`.
  3. Between any two code points.
- A break never falls before a mark, so a mark stays on the line of the letter it belongs to.
- The continuation starts with `|`, and each part gets its own rows. A part starts at column 2, like a source line,
  so the White_Space it wrapped before is its first character.
- Where a line wraps depends only on the source and the settings, never on the annotations.
- If the labels don't all fit on the caret row, they all move to label rows, one label per row, starting in the
  column of the first mark.
- A label that still doesn't fit is split, after a `.` where possible. The first part ends with `\`. The rest goes on
  the next row, indented two more columns.

With a screen width of 50 and room for labels of 20, each part of a source line fits in 30 columns. The annotation on
`comment` has one label, too long for its caret row and for one label row:

```text
> Spell checking reads every
|  comment and string in each
#  ^^^^^^^
#  text.paragraph.list.item.blockquote.emphasis.\
#    strong
|  file.
```

<!-- cspell:ignore cafétwice precomposed -->
