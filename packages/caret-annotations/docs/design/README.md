# Caret annotations

## What

The package `@streetsidesoftware/caret-annotations` is a file format and a library for visualizing the output of
parsers, grammars, colorizers, etc. It has three parts:

- **A file format,** `.caret`, described in [The caret file format](../format.md).
- **A library** that takes a source and its annotations, and returns the text of a caret file.
- **A TextMate grammar** that colors caret files.

A caret file is a visual representation of annotated text. Each source line is followed by marks under the text each
annotation covers, its labels, and the text it becomes when that differs:

```text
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
```

A test compares the library's text with a stored file, and a pull request's diff shows what changed.

This document records the decisions behind the format and the package.

## Why

Each of these tools decides which parts of a file it annotates, what text they become, and what they're labeled. Nobody
can see that for a whole file today:

- **Tests only show what someone thought to check.** If a parser misses a comment or gives it the wrong tag, no test
  fails unless it looks for that piece.
- **A review can't show what a change does.** The diff shows the parser's code, not which text is now checked
  differently. The same goes for a change to a tag filter or a grammar.
- **Users can't see how a tool reads their own files.** Someone who wants to know how cspell reads their Markdown or
  code has no way to look.

Grammar repositories such as `hunspell.tmLanguage` and `avro.tmLanguage` already write snapshots of a grammar's scopes,
each with its own copy of the code. The format there is a good start, but it can't show text that a tool changes, an
annotation that runs over several lines, or long lines.

## Decisions

- **It's for people to read, not to be read back.** A caret file is written one way. Nothing has to be rebuilt from it,
  so it can leave out what would only add noise, and it doesn't aim to be exact.
- **It shows real changes, not every detail.** It gives people an idea of what a tool did with their text. It doesn't
  replace the tool's own tests, so rare cases aren't worth extra rules or code.
- **Annotations are a flat list.** They aren't nested, and most cover part of one line. The aim is to show how source
  becomes text, not to rebuild the original from the annotations.
- **It knows nothing about cspell or TextMate.** A parser's tags and a grammar's scopes are both labels. Anything else
  is an attribute, with a name and a value the caller chooses. So the same package serves parsers here and grammars in
  other repositories.
- **It writes no files.** It returns text. The caller's test runner compares and updates the stored file, so it works
  with vitest and with Node's own test runner.
- **No setting is right for everyone.** Where nothing fits every viewer or file, such as how wide a line can be, there's
  a sensible default and an option.
- **Symbols people already know.** `>` and `#` come from existing grammar snapshots, `\` means "goes on", `=` is what
  the text becomes, `^` points at what's above it, `@@` marks lines left out, as in a diff, and `//` is a comment. Each
  prefix but `//` is followed by a space, so the text after it lines up across line kinds.
- **The extension is `.caret`,** as in `example.ts.caret` for a file with one segment. It points to the package that
  writes the files. The extension `.snap` is taken by Jest, vitest and others for different content.

## What a row shows

- **Marks cover an annotation's whole range.** Everything inside the range gets the label, so the row shows where the
  annotation starts and ends.
- **Dashes show what the map skips at either end of a line.** A string's range includes its quotes, but its text
  doesn't. A `-` under the skipped ends shows both the range and the part that became text, without an `=` row
  under every string. The same goes for each line of a longer annotation, such as the `*` in a doc comment or the `>` of
  a quote. Only the map decides this, never the characters themselves, so a parser that changes what it skips changes
  the row.
- **An annotation that runs over several lines** gets a row on each line, with `\` in place of the labels until its
  last line. A changed label then changes one line of the diff, and two annotations next to each other can't be read
  as one.
- **A source line can be repeated between its rows.** With many annotations on one line, the last marks are far from
  the text they point at. The `^` in front of a repeat means the same as under a character: look at what's above. It's
  disabled by default, because a new annotation moves every repeat below it, which adds noise to a diff.
- **Labels and attribute values are written as given,** with the same rules as source text. Keeping labels free of
  spaces is the caller's job.

## Transformed text

- **It goes in its own row, under the source it comes from.** The `=` prefix leaves the text free to start in the same
  column as its source, so a decoded entity stands right under the entity.
- **It's written like a source line,** with no quotes or escapes. Quoting brought a chain of escaping rules for line
  breaks, quotes and wrapping, and a reader doesn't need them. A line break that the source doesn't have, such as one
  from a decoded escape, is shown as `␊`, like any other control character.
- **Each transformed line goes under the source line where it starts,** and only where it differs. Text that
  covers several source lines but has no line breaks of its own shows once, under the first of them. When wrapping is
  enabled, a long `=` row wraps too.
- **Each annotation gets its own row,** so a change stays next to the annotation it belongs to, and overlapping
  annotations need no extra rule.

## Columns

The marks line up with the source only if each column holds one character.

- **One column per code point,** since parsers, transforms and colorizers work on code points. Seeing every combining
  mark matters most in the scripts that have many of them. A combining mark is drawn on a dotted circle, so it gets a
  column of its own, and a transformation that reorders a letter and its accent shows.
- **Zero-width characters are shown as `⬚`.** Kept as they are, they'd take a column but draw nothing, and every mark
  after them would shift. Dropping them would hide them. A dotted square doesn't look like an encoding error.
- **A soft hyphen is shown as `‧`,** the hyphenation point. Shown as `-`, it would look like a real hyphen or a mask
  dash.
- **The caller can replace any code point,** through a map: to swap a standard replacement for one that suits a viewer
  or a font better, or to make another character visible, such as a no-break space.
- **The dotted circle before a mark is a placeholder, not a replacement.** It replaces nothing, so the caller's map
  doesn't change it.
- **Control characters are shown as their Control Pictures,** such as `␛`. Shown raw, some would recolor a terminal or
  reorder a line. Line separators would split a row in two, so they show as `␤`. C1 controls,
  which have no picture, show as `�`.
- **Tabs become spaces,** width 4 by default. A tab kept as a tab would land on different stops than in the source,
  because the line starts after a prefix.
- **Trailing whitespace isn't kept.** Editors strip it, so a format that relied on it would break on the first save.

## Long lines

Lines aren't wrapped by default. Editors scroll sideways, and the right width depends on the viewer.

When wrapping is enabled, a line wraps at a space, then after punctuation or a symbol, and only then inside a word, so
every line can wrap, even a long URL. Where a line wraps depends only on the source and the settings, so a changed label
never moves it.

- **The width is for the whole row.** It includes the margin for line numbers on the left, and the margin for labels on
  the right, which source lines stay out of. So one number says how wide the output is.
- **Labels and attributes stay together.** When one of them doesn't fit next to the marks, they all go below, lined up
  with the marks. Each stays under the text it describes.
- **Every piece of a wrapped line has some text.** When nothing else fits, such as after very deep indentation, a
  row is wider than the width. A row that's too wide is easier to read than one without text.

## Collapsing

Lines with no annotations are collapsed by default. Files can be large, and those lines would bury what matters. One
line of context is kept on each side, and the count can be set. It counts source lines, so a wrapped line counts as one.

Omitted lines become `@@ <n> lines @@`, with a count rather than line numbers, so a line added near the top doesn't
change every marker after it. A single line is never collapsed: the marker would take as much room as the line, and
only cost the reader a look.

A source can be a part of a file. The caller can say how many lines were left out before it, and they get a marker too,
so the reader sees that something is missing. That's the one case where a marker stands for a single line, because the
library doesn't have the line to show.

Line numbers are an option, in a margin on the left. The margin has room for 3 digits by default, and the
width can be set. A longer line number widens it from that line on, so only the lines past 999 shift, and nothing has to
be known ahead of time.

## Text that isn't emitted

For a parser that should emit nearly everything, such as a Markdown parser, dropped text is usually a bug. An optional
mask row shows it, with a `-` under each character that isn't emitted. Whitespace between two dropped characters gets a
`-` too, so a dropped sentence is one solid run. The mask is disabled by default, because a code parser skips most of a
file on purpose, and the mask would be noise there.

## Front matter

Attributes belong to one annotation. Front matter holds the facts about a whole segment, such as its source's path, the
file type, or the parser's settings. When a changed setting changes the annotations, the diff shows both.

- **It goes between `---` lines,** as in Markdown files. People recognize it, and no other line in the format starts
  with `---`.
- **The caller writes what's in it,** as YAML, TOML or anything else. The library puts the text between the `---` lines
  as it is. It doesn't choose a notation, format anything or check it.

## Segments

A caret file is made of one or more segments. A segment shows a source with its annotations: a whole file, or a part of
one. Segments can come from different files, so everything a parser made of a folder can go into one caret file.

- **Each segment stands on its own.** It has its own front matter and comments, and its line numbers can start again
  at 1. Nothing in it depends on the segment before it.
- **One segment in, one complete text out.** The caller hands over one segment at a time, and joins the results or
  writes them out as they come. Nobody needs all the files, or the whole caret file, in memory. Joining text is simple,
  so the library has no function for several segments or for streaming.
- **Comments belong to whoever creates the file.** The library only writes a comment that the caller gives it, above the
  source's lines.
- **Comments don't depend on line numbers.** Whoever adds them doesn't know the margin's width, so a comment can start
  at column 0 or be indented with any whitespace.
- **Empty lines have no meaning,** so they can separate segments, or parts of one, freely.

## The interface

An annotation is what a caller hands over for each piece it annotates: where it is in the source, the transformed text
when it differs, the map between the two, its labels, and its attributes.

The map uses cspell's form: pairs of lengths, each saying how much of the source becomes how much of the text. cspell's
parsers already produce it, so they don't need a second way to say the same thing. The map decides which characters are
skipped and emitted, and lets each source line show its own part of the transformed text.

Turning a tool's output into annotations belongs to the caller, not to this package.

## The package

- **Built here first,** for the tests of this repository's parsers. The package isn't published from here.
- **Moved to the toolbox,** and published there, once it's mature. Grammar repositories can then use it instead of their
  own copies. This design moves with it.
- **No runtime dependencies,** like most toolbox packages.
- **It comes with a TextMate grammar for caret files,** so that each kind of line is colored on its own.
- **A tool for TextMate grammars is a package of its own,** built in the toolbox after the move. It takes a source file
  and any TextMate grammar, and writes a caret file. This package's own grammar tests will use it too.
