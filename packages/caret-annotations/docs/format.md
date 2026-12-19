# The caret file format

A caret file is a visual representation of annotated text. The annotations can come from a parser, a TextMate grammar, a
colorizer or a compiler's tokenizer. The file shows each line of the source text, with marks under the parts that are
annotated, and what each part is.

It's meant for people to read, and to work well in a diff. As a snapshot, it shows how a change to a tool or grammar
impacts the output.

A caret file is plain text, encoded as UTF-8.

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

How to read it:

- The lines with `>` are the Markdown file itself.
- The word `Run` and the space after it are labeled `text`. The code `npm start`, without its backticks, is labeled
  `code.inline`.
- The text ` and say caf&eacute;` continues on the next line, so its row ends with `\`. Its label, `text`, is there.
- The parser turned `caf&eacute;` into `café`. The line with `=` shows the result.
- The code block has an attribute, `language`, with the value `typescript`.

## Line kinds

The start of each line tells what it is.

| Prefix | What the line shows                                     |
| ------ | ------------------------------------------------------- |
| `>`    | A line of the source                                    |
| `\|`   | The rest of a source line that was too long             |
| `#`    | Marks under the source line, and what the text is       |
| `=`    | The text an annotation becomes, when it's different     |
| `^`    | The source line above, repeated                         |
| `@@`   | Source lines that were left out, as in `@@ 12 lines @@` |
| `//`   | A comment                                               |
| `---`  | The start or end of [front matter](#front-matter)       |

Empty lines have no meaning.

## Marks and labels

Most annotations cover part of one line. An annotation has a row of marks under each source line that it covers,
followed by its labels:

- `^` is under the annotated text.
- `-` is under text that's part of the annotation, but that the tool dropped at the start or end of the line.
- `\` in place of the labels means that the annotation continues on the next line.

Spaces at the end of a source line aren't shown, so the marks can go past the end of the text.

In this doc comment, the parser dropped the comment's delimiters and the `*` at the start of each line:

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

Annotations can overlap. Each has its own row:

```text
> let total = 1;
# ^^^^^^^^^ declaration
#     ^^^^^^^^^ assignment
```

An annotation that covers no text has a single `^` where it is. Here, a parser inserts a semicolon at the end of the
line:

```text
> return total
#             ^ semicolon.inserted
=             ;
```

## Transformed text

A tool can turn the source into different text. A line with `=` shows that text, under the source it comes from:

```text
> let s = 'caf&eacute;';
#         -^^^^^^^^^^^- string
=          café
```

In an annotation of several lines, each transformed line can have its own `=` line:

```text
> Say caf&eacute;
#     ^^^^^^^^^^^ \
=     café
> twice.
# ^^^^^^ text
```

An annotation over several lines can also become a single line of text. That text is shown under the first source line:

```text
> Read this
# ^^^^^^^^^ \
= Read this guide twice.
> guide twice.
# ^^^^^^^^^^^^ text
```

A line break that isn't in the source, such as one from an escape, is shown as `␊`:

```text
> const s = 'one\ntwo';
#           -^^^^^^^^- string
=            one␊two
```

## Attributes

An attribute gives more information about an annotation, as a name and a value. It's on a line below the labels:

```text
> let a = 1;
# ^^^^^^^^^^ code.block.content.ts
#            language: typescript
```

## Special characters

Some characters can't be seen, or would move the marks away from the text they belong to. They're shown as a symbol:

| Shown as | Stands for                                                               |
| -------- | ------------------------------------------------------------------------ |
| `␛`, `␀` | A control character. Each has its own symbol                             |
| `␊`      | A line break inside a text, label or value                               |
| `␤`      | A less common line separator, such as U+2028                             |
| `⬚`      | A character with no width, such as a zero-width space or an emoji joiner |
| `‧`      | A soft hyphen                                                            |
| `�`      | Another control character, one that has no symbol of its own             |
| `◌`      | Not a character of the text. It's drawn with the accent or mark after it |

Tabs are shown as spaces.

A letter and an accent that are separate characters are shown apart, so it's visible which comes first. Here, the parser
put the accent after the `e`:

```text
> caf\'{e}
# ^^^^^^^^ text
= cafe◌́
```

With a single `é` character, the last line is `= café`.

## Lines left out

A line such as `@@ 12 lines @@` stands for source lines that aren't shown. Usually they have no annotations.

```text
> # Totals
#   ^^^^^^ text.heading.h1
@@ 12 lines @@
> Two files.
# ^^^^^^^^^^ text
```

## Repeated source lines

When a line has many annotations, the source line can be repeated between them, to keep the marks close to the text.
The repeat starts with `^`:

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

## Line numbers

A file can have the source's line numbers on the left:

```text
    @@ 4 lines @@
  5 > function total(values) {
  6 >   // running total
    #   ^^^^^^^^^^^^^^^^ comment.line.double-slash.ts
  7 >   let sum = 0;
    @@ 12 lines @@
```

## The mask

A file can have a mask, which shows the source text that was dropped. It's a row of `-` without a label, directly under
the source line. Text with a `-` under it is either in no annotation, or in one that leaves it out, such as the quotes
around a string. Here, the parser dropped the link's punctuation and the last words:

```text
> Two [guide](install.md)s say café.
#     -     --          -  ---------
```

## Long lines

A long source line can be split into pieces. Each piece after the first starts with `|`, and has its own marks. When
the labels and attributes don't all fit next to the marks, they're all below the marks, each on its own line. A
long label is split with a `\`:

```text
> Spell checking reads every
|  comment and string in each
#  ^^^^^^^
#  text.paragraph.list.item.blockquote.emphasis.\
#    strong
|  file.
```

Long transformed text is split too, into more lines with `=`. Here, one line of text takes two:

```text
> %SUMMARY% Done.
# ^^^^^^^^^^^^^^^ text
= The parser checked twelve files
=  and found no errors. Done.
```

## Front matter

A [segment](#segments) of the file can start with front matter: facts about the whole segment, between two `---` lines.
They can be in any notation, such as YAML:

```text
---
source: fixtures/markdown/intro.md
fileType: markdown
---
> # Totals
#   ^^^^^^ text.heading.h1
```

## Segments

A caret file has one or more segments. Each segment shows one source, or a part of one, and can have its own front
matter and comments. Front matter, a comment or an empty line usually shows where the next one starts. In this file, the
first two segments come from the same source:

```text
---
source: docs/intro.md
---
// The title
> # Totals
#   ^^^^^^ text.heading.h1

---
source: docs/intro.md
---
// The end of the file
@@ 40 lines @@
> Two files.
# ^^^^^^^^^^ text

---
source: docs/links.md
---
> See the [guide](install.md).
#          ^^^^^ text.link.text
```

Front matter is optional. In this file, a comment says where each source comes from:

```text
// docs/intro.md
> # Totals
#   ^^^^^^ text.heading.h1

// docs/links.md
> See the [guide](install.md).
#          ^^^^^ text.link.text
```

Line numbers are those of the segment's own source, so they can start again in each segment.

A file with one segment is usually named after its source, with `.caret` added: `example.ts.caret`.
