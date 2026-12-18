# Caret annotations

## Why

A parser or a grammar decides which parts of a file it marks, what text they become, and what they're labeled. Nobody
can see that for a whole file today:

- **Tests only show what someone thought to check.** If a parser misses a comment or gives it the wrong tag, no test
  fails unless it looks for that piece.
- **A review can't show what a change does.** The diff shows the parser's code, not which text is now checked
  differently. The same goes for a change to a tag filter.
- **Users can't see what's checked in their own files.** Someone who wants to know how cspell reads their Markdown or
  code has no way to look.

Grammar repositories such as `hunspell.tmLanguage` and `avro.tmLanguage` already write snapshots of a grammar's scopes,
each with its own copy of the code. The format there is a good start, but it can't show text that a parser changes, a
piece that runs over several lines, or long lines.

## Overview

A caret file shows a source file with what a parser or grammar found in it. Each line of the source is followed by
carets under the text that was marked, and the labels it got:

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

The package `@streetsidesoftware/caret-annotations` is the format and a library that writes it. Whoever calls it gives
it the source and the annotations, and gets back the text of the caret file. A test then compares that text with a
stored file, and a pull request's diff shows what changed.

The parts:

- **[Lines](#lines):** the kinds of lines, and what each shows.
- **[Characters](#characters):** how the carets line up with text that isn't one column per character.
- **[Long lines](#long-lines):** optional wrapping.
- **[Collapsing](#collapsing):** leaving out lines where nothing was marked.
- **[Text that isn't marked](#text-that-isnt-marked):** an optional mask.
- **[The interface](#the-interface):** what a caller hands over.
- **[The package](#the-package):** where it lives, and what comes with it.

The decisions this rests on:

- **It's for people to read, not to be read back.** A caret file is written one way. Nothing has to be rebuilt from it,
  so it can leave out what would only add noise. A change in what a parser emits must still show up in the diff.
- **It knows nothing about cspell or TextMate.** A parser's tags and a grammar's scopes are both labels. Anything else
  is an attribute, with a name and a value the caller chooses. So the same package serves parsers here and grammars in
  other repositories.
- **It writes no files.** It returns text. The caller's test runner compares and updates the stored file, so it works
  with vitest and with Node's own test runner.
- **No setting is right for everyone.** Where nothing fits every viewer or file, such as how to count characters,
  there's a sensible default and an option.
- **Signs people already know.** Where the format needs a sign, it uses one people already read the same way: `>` and
  `#` from existing grammar snapshots, `\` for "goes on", `=` for what the text becomes, and `@@` for lines left out.
- **The extension is `.caret`,** as in `example.ts.caret`. It points to the package that writes the files. The extension
  `.snap` is taken by Jest, vitest and others for different content.

## Lines

Every line starts with a sign that says what kind it is:

- **`>`:** a line of the source.
- **`#`:** a caret row, under the source line it marks. Marks cover the annotation's range: `-` under what the map
  skips at either end, `^` under the rest, and the labels follow them.
- **`=`:** a transform row, with the text an annotation becomes when it differs from the source. Each line of it goes
  under the source line where it starts. It's written like a source line, not quoted or escaped. Removed markup, a
  decoded entity and a dropped line break all show here. A grammar never needs it.
- **`#` with `name: value`:** an attribute, after the labels.
- **`|`:** the rest of a wrapped source line, when wrapping is enabled.
- **`@@`:** lines that were left out.

Labels are written as the caller gives them, separated by spaces, in their order. A parser that gives every level, such
as `comment comment.block comment.block.doc`, and one that gives only the full tag look different, and both are shown as
they are.

An annotation that runs over several lines gets a caret row on each line. The rows before the last end with `\` in place
of the labels, and the labels come on the last line of the range. A `\` is how many languages say a line goes on,
so it needs no explanation. A changed label then changes one line of the diff, however long the annotation is. A row
with labels alone can't tell one annotation from two that sit next to each other, which is why the `\` is there.

## Characters

The carets line up with the source only if each character takes one column. No rule works in every viewer, so:

- **Carets count visible characters by default.** A letter and its accent get one caret, even when they're two
  characters in the string. JavaScript string length is an option, simple and exact. A count closer to the width on
  screen could come later. Wide characters take about 1.7 columns in an editor, and two in a terminal.
- **Tabs become spaces,** up to the next tab stop, counted from the start of the line in the file. The width is 4 by
  default, and can be set. A tab kept as a tab would land on different stops than in the file, because the line starts
  after a sign.
- **Control characters are shown as their pictures from Unicode,** such as `␛` for the escape character. Shown raw, some
  would recolor a terminal or reorder a line. C1 controls, which have no picture, show as `�`, except NEL, which
  shows as `␤` like U+2028 and U+2029.
- **Other invisible characters are left out** when they stand on their own, except a few that change how text is
  shown, such as the soft hyphen. One inside a visible character, such as an emoji's joiner, stays. Making every
  character visible isn't the job of this format. A mode that writes every line fully escaped could be
  added later.

## Long lines

Lines aren't wrapped by default. Editors can scroll sideways, and the right width depends on the viewer.

Wrapping can be enabled, with two settings: the screen width, 120 by default, and the room kept for labels, 40 by
default. A source line is wrapped at a word within the screen width minus that room, and the rest starts with `|`. Where
lines wrap depends only on the source and the settings, so a changed label never moves it. Otherwise, the rest of a
paragraph would show as changed in the diff.

When wrapping is enabled, labels that don't fit go below the carets, one per line, lined up with the start of the
carets, so each stays under the text it describes. A label that's still too long is split, with a `\` attached to its
end, and the rest indented by two spaces. A `\` on its own after the carets still means the annotation goes on.

## Collapsing

Lines where nothing is marked are collapsed by default. Files can be large, such as a user's own file with few comments,
and those lines would bury what was marked. One line of context is kept before and after each marked line, and the
number can be set. An option shows every line.

Collapsed lines become `@@ 29 lines @@`, the sign diffs use for a jump in the file. It gives a count, not line numbers,
so a line added near the top doesn't change every marker after it.

Line numbers are an option, in a margin on the left. Enabling them only adds the margin, and changes nothing else.

## Text that isn't marked

For a parser that should emit nearly everything, such as a Markdown parser, text it drops is usually a bug. An option
adds a mask line under each source line that has text that isn't emitted:

```text
> Two [guide](install.md)s say café.
#     -     --          -  ---------
```

A `-` stands under each character that isn't emitted. Whitespace inside a stretch that isn't emitted is a `-` too, so a
dropped sentence is one solid run. Next to emitted text, and in indentation, it stays blank. A line with a mask isn't
collapsed. The mask is disabled by default, because a code parser skips most of a file on purpose, and the mask would be
noise there.

## The interface

An annotation is what a caller hands over for each piece it marks: where it is in the source, the transformed text
when it differs, the map between the two, its labels, and its attributes.

The map uses cspell's form: pairs of lengths, each saying how much of the source becomes how much of the text. cspell's
parsers already produce it, so they don't need a second way to say the same thing. The map says which characters are
emitted, for the mask and for comparing transformed text with its source, and lets each line show its own part of the
text.

Turning a cspell parser's output into annotations belongs to the caller, not to this package.

## The package

- **Built here first.** The first user is the Markdown parser's tests in this repository. The package isn't published
  from here.
- **Moved to the toolbox,** and published there, once it's mature. Grammar repositories can then use it instead of their
  own copies. This design moves with it.
- **No runtime dependencies,** like most toolbox packages.
- **It comes with a TextMate grammar for caret files,** so that each kind of line is colored on its own.
- **A tool that runs any TextMate grammar over a file** and writes a caret file could come later, as a package of its
  own.
