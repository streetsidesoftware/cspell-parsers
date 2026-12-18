# The caret file format

A caret file shows a text, called the source, with annotations on it. An annotation marks a stretch of the source, says
what text it becomes, and gives it labels and attributes. Caret files are for people to read and to compare in a diff.
They're not meant to be read back.

A caret file is named after its source, with `.caret` added, as in `example.ts.caret`.

## Terms

- **Source:** the text that's annotated.
- **Annotation:** a stretch of the source, the text it becomes, its labels and its attributes.
- **Emitted text:** the text an annotation becomes. It's the source itself, unless the annotation says otherwise.
- **Label:** a name that says what an annotation is, such as a tag or a scope.
- **Attribute:** a name and a value shown with an annotation.

## Example

A Markdown file, with labels such as a Markdown parser could give:

````text
># Totals
#  ^^^^^^ text.heading.h1
>
>Run `npm start` in the **ser**ver
#^^^^ text
#     ^^^^^^^^^ code.inline
#               ^^^^^^^^^^^^^^^^^^ \
>folder. See the [guide](install.md).
#^^^^^^^^^^^^^^^^ text
#=  in the server
#= folder. See the
#                 ^^^^^ text.link.text
#                        ^^^^^^^^^^ url
#                                   ^ text
>
>```ts
>let a = 1;
#^^^^^^^^^^ code.block.content.ts
#           language: typescript
>```
````

## The file

- The file is UTF-8 text, with `\n` at the end of every line, the last one included.
- Every line starts with a sign that says what kind of line it is. With line numbers enabled, the margin comes first.
- No line ends with whitespace, meaning any character Unicode counts as white space, such as a space or a no-break
  space. Whitespace at the end of a source line is left out after control characters become pictures, so editors that
  trim it don't change the file. Carets under it still show where it is.

## Kinds of lines

| Sign | Line                                  | Comes                                     |
| ---- | ------------------------------------- | ----------------------------------------- |
| `>`  | A line of the source                  | In the order of the source                |
| `\|` | The rest of a folded source line      | After the part before it, and its rows    |
| `#`  | A mask row                            | First, right under its source line        |
| `#`  | A caret row                           | Under its source line, after the mask row |
| `#`  | A label row, when labels wrap         | Right under its caret row                 |
| `#`  | An attribute row, `name: value`       | After the labels of its annotation        |
| `#`  | A text row, `= …`                     | After its annotation's attribute rows     |
| `@@` | A marker for lines that were left out | In place of those lines                   |

## Columns

Every row under a source line lines up with it: the character under a position in a row belongs to the character at
that position in the source line. The sign takes the first column, so the source starts in the second.

How many columns a character of the source takes:

- **Counting:** by default, one column per visible character. A letter and its accent count as one, even when they're
  two characters in the string, and so does an emoji made of several characters. Counting by JavaScript string length
  is an option.
- **Tabs:** a tab becomes spaces up to the next tab stop. Tab stops are counted from the start of the line in the
  source, not from the sign. The tab width is 4 by default, and can be set.
- **Control characters:** each one from U+0000 to U+001F, other than a tab or a line break, and U+007F, is shown as its
  picture from Unicode, such as `␛` for the escape character. A carriage return in the middle of a line counts too.
- **Other invisible characters,** such as a zero-width space or a mark that changes the direction of text, are left out
  and take no column, when they stand on their own. One that's part of a visible character, such as the joiner inside
  an emoji made of several characters, stays, so the emoji still counts as one.
- **Shown anyway:** the soft hyphen, as `-`, since it can change how a word is shown.

The source line is shown with these changes, so that the rows under it line up.

## Source lines

- The source is split into lines at `\n` and `\r\n`. The line break isn't part of the line.
- A source that ends with a line break has no empty line after it.
- An empty source gives an empty caret file.

## Caret rows

An annotation gets one caret row on each source line where it emits text.

- **The carets** run from the first to the last character on that line that emits text. A character at the start or end
  that emits nothing, such as the quote of a string, gets no caret. Characters in between get one, even if they emit
  nothing, such as the `**` in `**ser**ver`.
- **Then a space, and the labels,** separated by spaces, in the order given. An annotation with no labels ends after the
  carets.
- **On every line but the last,** a `\` stands in place of the labels, meaning that the annotation goes on. The labels
  come on the last line where it emits text. A folded part of a line counts as a line here.
- **Order:** the caret rows under a line are sorted by where their carets start. Rows that start at the same place keep
  the order in which their annotations were given.

## Text rows

When an annotation emits text that differs from its source, the text it emits is shown on text rows. Its source here
runs from the first character that emits text to the last, line breaks included. The rows come after the
annotation's last caret row, its labels and its attribute rows.

- **One row per line** of the emitted text: `=`, a space, and that line.
- **The `=` stands under the first caret** of the annotation's last caret row.
- **The text is written the way a source line is:** tabs become spaces, control characters become pictures, and
  whitespace at the end is left out. It isn't quoted or escaped.
- **A line break at the very end** of the emitted text gives no row of its own.
- **Every line of the emitted text is shown,** not only the ones that differ. So a line break that a parser drops or
  adds shows up as a change in the rows.

```text
>Say caf&eacute; twice.
#^^^^^^^^^^^^^^^^^^^^^^ text
#= Say café twice.
```

The example at the top shows an annotation over two lines. Its text rows come after its last caret row, and the
first one starts with two spaces, because the emitted text starts with a space. A parser that joined the two lines
would give one row instead: `#=  in the serverfolder. See the`.

## Attribute rows

Each attribute gets a row, `name: value`, after the row with its annotation's labels. It starts where the labels start.
The attributes come in the order given.

## Collapsing

A source line is marked if it has a caret row or a mask row.

- **By default, unmarked lines are left out.** One line before and one after each marked line are kept as context. The
  number can be set. An option keeps every line.
- **A stretch of left-out lines becomes a marker,** `@@ 12 lines @@`, or `@@ 1 line @@` for a single one. A stretch at
  the start or end of the source gets one too.
- **Context lines** are shown as source lines, without rows.

## Line numbers

Line numbers are an option, disabled by default.

- They come in a margin before the sign, right-aligned, followed by a space. The margin is as wide as the largest line
  number in the source.
- A line without a number of its own, such as a row, a folded part or a marker, has a blank margin.
- Enabling line numbers adds the margin and changes nothing else.

```text
   @@ 4 lines @@
 5 >function total(values) {
 6 >  // running total
   #     ^^^^^^^^^^^^^ comment comment.line
 7 >  let sum = 0;
   @@ 12 lines @@
```

## The mask

The mask is an option, disabled by default. It shows which characters of a source line no annotation emits.

- A source line with something not emitted gets one mask row, right under it.
- A `-` stands under each character that isn't emitted.
- Whitespace gets a `-` when the nearest character on each side, other than whitespace, isn't emitted either.
  Otherwise, it stays blank. So a run of text that isn't emitted is one unbroken line of dashes, and indentation stays
  blank.
- A source line where everything is emitted gets no mask row.
- A line with a mask row is marked, so it isn't collapsed.

```text
>Two [guide](install.md)s say café.
#    -     --          -  ---------
```

## Wrapping

Wrapping is an option, disabled by default. It has two settings: the screen width, 120 by default, and the room kept for
labels, 40 by default.

- **Source lines** longer than the screen width minus the room for labels are folded. A fold falls before the last
  whitespace that fits, so the whitespace starts the next part. The rest of the line starts with `|`, and each part
  gets its own rows.
- **Where a fold falls** depends only on the source and the settings, never on the annotations.
- **When the labels don't all fit** on the caret row, they all go on label rows below it, one label per row, starting
  where the carets start.
- **A label that still doesn't fit** is split. The first part ends with `\`, and the rest goes on the next row,
  indented by two more spaces. It's split after a `.` where possible.

With a screen width of 50 and room for labels of 10:

```text
>> - > ## See the [guide](install.md)
#                  ^^^^^
#                  text.link.text
#                  location.quote.list.quote.\
#                    heading.h2.link.text
```

## Options

| Option                         | Default            |
| ------------------------------ | ------------------ |
| How characters are counted     | Visible characters |
| Tab width                      | 4                  |
| Collapse unmarked lines        | Enabled            |
| Lines of context               | 1                  |
| Line numbers                   | Disabled           |
| Mask                           | Disabled           |
| Wrapping                       | Disabled           |
| Screen width, when wrapping    | 120                |
| Room for labels, when wrapping | 40                 |

<!-- cspell:ignore serverfolder -->
