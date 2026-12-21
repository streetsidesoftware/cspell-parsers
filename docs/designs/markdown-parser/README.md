# Markdown parser

## Why

cspell checks a Markdown file as one long piece of text. It skips link addresses, but otherwise treats everything alike:

- Inline code and code blocks are checked like ordinary sentences, so names and commands are reported as mistakes.
- Skipping a part of the document, such as code blocks or quotes, takes a regular expression that finds it.
- Nothing tells cspell that a code block is TypeScript, or that a table sits in a quote.

The parser is for people who write documentation in Markdown, mainly on GitHub. It's also for whatever receives its
output. Today that's cspell. Later, it could be a cspell that hands each code block to a parser for its language, or
that uses different settings for different parts of a document, such as French quotes in an English text.

The parser isn't for MDX. An MDX file mustn't make it fail, but supporting MDX well would take a parser of its own.

## Overview

The parser splits a Markdown file into two kinds of pieces, and tags each one:

- **Text:** what people read.
- **Embedded blocks:** pieces in another language, such as code, front matter, math, and HTML that isn't common in
  Markdown.

```markdown
> Run `npm start` in the **server** folder.
>
> | Option   | Meaning    |
> | -------- | ---------- |
> | `--port` | Which port |
```

Here, "in the", "server" and "folder." come out as separate pieces of text, without the `>` and the `**`. The tags say
that "server" is bold. The inline code comes out as its own piece too. Everything is tagged as sitting in a quote.

People choose what's checked by filtering on the tags. The tag names here are placeholders:

```js
// Skip quotes and inline code.
customizePlugin({ tags: { quote: false, 'code.inline': false } });
```

The parts:

- **[Text](#text):** what people read, in small pieces, each with a tag for what it belongs to.
- **[Locations](#locations):** where a piece sits, such as in a list in a quote.
- **[URLs](#urls):** tagged alike, wherever they are.
- **[Inline code](#inline-code):** tagged on its own.
- **[Embedded blocks](#embedded-blocks):** passed on whole, with a hint that says what they are.
- **[HTML](#html):** common HTML is part of the document, and the rest is passed on.
- **[Filtering](#filtering):** a new filter that can combine tags, first used by this parser.

The decisions this rests on:

- **The parser splits, and doesn't merge.** It says what each piece is and where it sits. Merging pieces again, such as
  the parts of a word that's partly bold, is an optional later step.
- **The Markdown is removed.** Each piece comes out as the author meant it, and can be traced to its place in the file.
  A code block in a quote comes out without the `>` on each line. Otherwise, neither a spell checker nor another parser
  could read it.
- **The parser never calls another parser.** It passes a block on whole and says what it is. Whoever receives it decides
  what to do with it, so this parser doesn't need to know which other parsers exist.
- **The tags are useful on their own.** cspell can't hand a block to another parser yet, or choose settings by tag.
  Until it can, people can already filter by tag.
- **Everything that applies is checked by default.** The whole document is what this parser is for, code included. The
  recommended settings leave out inline code, since it's mostly names and commands. Code blocks stay checked, so a typo
  in a code comment is still found. They're as noisy as they are today, unless someone filters them, until cspell can
  hand them to a parser for their language.
- **A piece gets only its full tags.** Text in a list in a quote is tagged `location.quote.list`, and not also
  `location.quote`. The other parsers add every level, so that a filter can look up a tag by its exact name. With
  nesting, that list grows with the square of the depth. The filter can work out the levels itself instead.
- **A new tag filter sits next to the current one.** People need to combine what a text is with where it sits, such as
  "code in quotes", and the current filter can't. This parser is the first to use the new one. Nothing changes for the
  other parsers, so the new filter can be worked out without breaking them. Each can choose it later.

## Text

Text is split wherever the Markdown changes:

- **At formatting.** In `**un**believable`, "un" and "believable" are separate pieces, and the location says that "un"
  is in bold. The `**` isn't a piece of its own. It belongs to the part of the file that "un" came from, so the two
  pieces touch.
- **At HTML entities.** In `caf&eacute;`, "caf" and "é" are separate pieces. The "é" is already converted. It gets the
  same tags as the text around it, because no one has needed to tell entities apart. A tag can be added later.
- **At line breaks.** Checking the spelling doesn't need whole paragraphs.

A backslash escape doesn't split the text: `snake\_case` is one piece, "snake_case". An escape only gives the
punctuation that's already in the file, so splitting there would break up words for nothing.

To check the spelling, "unbelievable" and "café" have to be whole words again. That's up to a later step, which merges
pieces of text that sit right next to each other in the file. It's optional, so the parts aren't lost to anyone who
needs them. It also keeps the parser simple: rebuilding the text there takes a detailed map back to the file, for few
words.

Text is tagged `text`, and nothing more. The word also fits a plain text document, where nothing more is known, so a
filter on `text` works for both.

Where the text sits, such as in a heading or a link, is up to the [location](#locations). A tag after `text` would only
repeat it. It was meant as a shortcut for filters, but two tags that say nearly the same made filters harder to reason
about. It also needed rules of its own, such as which of the things around the text count. The tags of other pieces,
such as `code.inline`, don't name what's around them either. They say what the piece itself is.

A link's address can be in a line of its own, with a label that connects the two:

```markdown
Read the [setup guide][install].

[install]: ./install.md 'How to install'
```

Both labels are text. They don't show up on the page, but people also read the Markdown file itself, and the author
chose the word. In the short form, `[install]`, the same word is the text of the link too.

A paragraph isn't a location. Otherwise, the tags would depend on how someone wrote the same thing. In this cell, both
sentences are in `location.table.c1`:

```html
<td>
  This is some text.

  <p>So is this.</p>
</td>
```

### Joining text

The optional later step joins pieces of text whose ranges touch. If something sits between them in the file, joining
them would put together things that don't belong together.

It only joins the parts of a word, so there's no space where the pieces meet. In `Read **this** now`, the ranges touch
too, but joining them would lose track of what's in bold.

The joined text keeps what the tags share, name by name from the start:

| In the file           | Text         | What it is | Where it sits              |
| --------------------- | ------------ | ---------- | -------------------------- |
| `## **un**believable` | un           | `text`     | `location.heading.h2.bold` |
|                       | believable   | `text`     | `location.heading.h2`      |
| Joined                | unbelievable | `text`     | `location.heading.h2`      |

The whole word is in the heading, but not in bold, and that's what the tags then say. Without the heading, the joined
word has no location, because the two parts share none.

## Locations

A location tag says where a piece sits. It's a path that starts at the outermost container, so text in a list in a quote
is in `location.quote.list`. A piece that isn't inside anything has none. Quotes, lists, tables, headings, links,
images, footnotes, and formatting such as bold are locations.

The location reaches everything in a place, code and links included:

```markdown
> ## Setup
>
> Read this first.
>
> - Install the server
```

| Text               | What it is | Where it sits               |
| ------------------ | ---------- | --------------------------- |
| Setup              | `text`     | `location.quote.heading.h2` |
| Read this first.   | `text`     | `location.quote`            |
| Install the server | `text`     | `location.quote.list`       |

Filtering on `quote` reaches everything in a quote, wherever it is. People need that: a quote can be someone else's
words, and in a multilingual document it can be in another language. Only the words directly in a quote, without its
list, take `text & quote$`.

The path keeps the order, because separate tags can't tell a list in a table from a table in a list. With the order in
the tag, people can write that as one simple filter. The aim is to let people choose what a spell checker looks at, not
to offer selectors as rich as the ones in CSS.

A piece gets only its path, and no extra tag for each place in it. `quote` then reaches every quote, and
`^location.quote` only quotes that aren't inside anything. An extra `location.quote` on a quote in a list would give the
same words two meanings, and would add a tag for every level.

An alert, such as a quote that starts with `[!WARNING]`, is an ordinary quote for now, and its first line is text in it.
GitHub, GitLab, and Obsidian show these in their own way, but Markdown itself only sees a quote. A tag of its own can be
added below the quote's tag later.

A heading's level is part of the path, as in `location.heading.h2`. The path keeps the word `heading`, because `h2`
alone would also find the title of a table's second column.

A table's columns are part of the path, as in `location.table.c1` for the first one. The first column often holds names,
so people may want to skip it, along with the code and links in it.

The title cells are named apart from the rest of their column, as in `location.table.h1`. A column of names can then be
skipped while its title is still checked. The name comes straight after `table`, so it can't be mistaken for a header
inside a normal cell, which an HTML table can have.

A link is part of the path too, followed by the part of the link: `content`, `title`, or `address`. The content is what
people click on, and the title is what shows when hovering over it. In a level 2 heading, the words of a link are in
`location.heading.h2.link.content`. They're often names, so people can skip them without skipping the sentences around
them.

The part between the brackets is `content`, like what's inside a footnote, because it can hold other pieces, such as
bold, code, and images. Markdown's specification calls it the "link text", but `text` is already the tag for text.

The line that gives a label its address is a place of its own, `location.link.definition`, because its parts don't sit
in the sentence:

| In the file                                | Text           | What it is | Where it sits                      |
| ------------------------------------------ | -------------- | ---------- | ---------------------------------- |
| `[setup guide][install]`                   | setup guide    | `text`     | `location.link.content`            |
|                                            | install        | `text`     | `location.link.label`              |
| `[install]: ./install.md "How to install"` | install        | `text`     | `location.link.definition.label`   |
|                                            | ./install.md   | `url`      | `location.link.definition.address` |
|                                            | How to install | `text`     | `location.link.definition.title`   |

People can then skip a long list of addresses at the end of a file. `definition` comes after `link`, so it isn't
mistaken for a definition list.

Images work the same way, with the parts `alt`, `title`, and `address`. An image in a link, such as a badge, has both in
its path: `location.link.content.image.alt`.

Footnotes are built like links with a label, so they get the same tags. What follows the colon is the `content`, because
it can hold anything, such as lists and code blocks:

| In the file                                    | Text                  | What it is | Where it sits                               |
| ---------------------------------------------- | --------------------- | ---------- | ------------------------------------------- |
| `Node 22.[^versions]`                          | versions              | `text`     | `location.footnote.label`                   |
| `[^versions]: Older versions need a **flag**.` | versions              | `text`     | `location.footnote.definition.label`        |
|                                                | Older versions need a | `text`     | `location.footnote.definition.content`      |
|                                                | flag                  | `text`     | `location.footnote.definition.content.bold` |

Bold, italics, and strikethrough are part of the path, because they're one more thing that text can be inside of. They
can hold links and code, and the path keeps the order:

```markdown
## Install **the [server](./server.md)**

Read [the **guide**](./guide.md).
```

| Text   | What it is | Where it sits                           |
| ------ | ---------- | --------------------------------------- |
| the    | `text`     | `location.heading.h2.bold`              |
| server | `text`     | `location.heading.h2.bold.link.content` |
| guide  | `text`     | `location.link.content.bold`            |

A heading's words are then in `location.heading.h2`, whether they're bold or not, and `bold` reaches everything in bold,
such as the names of buttons. The price is that a filter for all links in such a heading needs a `*`, as in
`location.heading.h2.*.link`.

## URLs

Every URL is tagged `url`, whether it's the address of a link, the address of an image, or written out in a sentence.
The location says which one it is, so the tag doesn't repeat it. A URL in a sentence isn't tagged as text, because
nobody reads it as words. One filter on `url` then covers them all.

## Inline code

Inline code gets a tag of its own, `code.inline`, separate from code blocks. Nothing says which language it's in, so the
parser adds nothing more.

## Embedded blocks

Code blocks aren't special. Front matter, math, and the HTML blocks this parser doesn't handle itself are also pieces in
another language, so they all work the same way.

Each block carries a hint for the receiver, in the field cspell's types already have for handing text to another parser:

- **File types.** The receiver should look at these first, because they say directly what the block is. An extension is
  only a clue.
- **A file name under the Markdown file**, such as `./README.md/1.ts`. It places the block in the file system, so the
  right configuration is found.

The code in a code block is tagged with its language, as in `code.block.content.ts`. People can then filter by language
today, before cspell can hand a block to another parser. The language comes last because it can be any word. Everything
before it is a fixed name, so a filter on `code.block.content` reaches all code, whatever its language.

The language in the tag is the word the author wrote, such as `bash`, because that's what people see in their files. The
parser never adds a name of its own, such as `shellscript`: people would have to know it, and it can change as cspell
learns more names. A block with no word is just `code.block.content`, and `code.block.content & !code.block.content.*`
picks out only those.

Code, math, front matter, and HTML each have their own family of tags, as in `code.block.content.ts`, `math.block`, and
`frontMatter.yaml`. Math within a sentence is `math.inline`, next to `code.inline`. They're separate because people
choose differently for each. Someone who skips code may still want the title and description in the front matter
checked.

A piece that truly is two things gets a tag for each. GitHub shows a code block marked `math` as a formula, like `$$`,
so it's both `math.block` and `code.block.content.math`. A filter on `math` then finds every formula.

Authors can put more on a code block than its language, such as `npm2yarn` or `title="src/index.ts"`, for the tool that
builds the page. The parser passes these on too, and people choose whether to check them. They're tagged
`code.block.attribute`, except the title, which is `code.block.title`, because readers see it. It isn't tagged as text,
since most titles are file paths. The parser doesn't guess which ones are sentences.

A code block's file types come from the word the author put on it:

| On the block | File types     | Reason                                                                 |
| ------------ | -------------- | ---------------------------------------------------------------------- |
| `golang`     | `go`, `golang` | Our match, then the author's word, so nothing they said is lost        |
| `go`         | `go`           | Both are the same                                                      |
| `mermaid`    | `mermaid`      | No match, so the author's word is the type, and users can configure it |
| No word      | `plaintext`    | It's a block of text                                                   |

The receiver's configuration decides which parser is used, because only the user knows which parsers they have. The
order of the file types isn't meant to decide it, so this parser doesn't rely on it.

## HTML

People who write Markdown use HTML where Markdown falls short, not to write HTML. A line break in a table cell takes a
`<br>`, and a table that holds lists or code blocks takes an HTML table. So the parser can't treat that HTML as another
language and pass it on, as it does with code: that would lose what the author meant.

The parser handles the HTML itself, from a Markdown point of view. A general HTML parser is a poor fit: a `<details>`
section is often split into an opening piece, ordinary Markdown, and a closing piece, so no single piece is complete
HTML.

- **HTML that's commonly used in Markdown is part of the document.** The HTML tags are removed and the text stays. Where
  Markdown has its own way to write the same thing, both are treated alike: a `<blockquote>` is a quote, and `<code>` is
  inline code. What GitHub supports is the guide to what counts as common.
- **For anything else, the parser follows Markdown's own structure.** If Markdown sees one block, it's passed on as one
  block. If Markdown sees separate pieces, they stay separate.

HTML that has no Markdown equivalent:

- **`<details>`** is a place with two parts, like a footnote: the `<summary>` is in `location.details.summary`, and the
  rest in `location.details.content`.
- **`<kbd>`** is a place, `location.kbd`. What's in it is text, because key names such as "Ctrl" are words, but people
  can skip it.
- **`<sup>` and `<sub>`** are places, `location.sup` and `location.sub`, like bold.
- **`<dl>`** is a place with two parts: a term in `location.dl.dt`, and its description in `location.dl.dd`. These keep
  their HTML names, like `kbd`, because whoever filters on them typed those tags.
- **`<br>`** is a line break, so the text splits there.
- **`<p>`, `<div>`, and `<span>`** aren't places, just as a paragraph isn't one. They say nothing about the text.

An HTML comment is tagged `comment.block`, like a block comment in the other parsers. It's the same kind of thing, a
note for whoever reads the file. Its text comes without the `<!--` and `-->`.

## Filtering

What a text is and where it sits are unrelated, so neither kind of tag is more specific than the other. The current tag
filter was built for tags in a single family, and compares the lengths of their names. That gives arbitrary answers
here.

A filter can therefore name several tags, joined with `&`. This skips quotes, except the inline code in them:

```js
{ quote: false, 'code.inline & quote': true }
```

It matches a piece that has all the tags. A `*` with nothing else in a tag stands for any tag, so `quote & *` covers
everything in a quote.

A name in a filter matches anywhere in a tag, but only as a whole name between periods. `bold` reaches `location.bold`
and `location.heading.h2.bold`, but not a name such as `boldface`. Like a CSS selector, a filter says what to look for,
not the whole path from the start. That only works if the tags never use one name for two things, which is why the part
of a link between its brackets is `content`, and not `text`.

A filter reaches everything below what it names, so `quote` covers text in `location.quote.list`. That's what people get
today from parsers that add every level.

Two marks pin a filter down, as in regular expressions:

- **`^` at the start** matches from the start of the tag. `^location.quote` reaches only quotes that aren't inside
  anything.
- **`$` at the end** means the tag ends there. `bold$` reaches only what's directly in bold, and not a link in bold.

Within a tag, a `*` works on the names between the periods:

- **On its own between periods**, it stands for any number of names, or none. `quote.*.table` reaches a table directly
  in a quote, and one in a list in that quote. Otherwise, people would need a second filter for the simplest case, and
  could easily miss it.
- **At the end**, it stands for everything below, but not the thing itself. `quote.*` reaches `location.quote.list`, but
  not the quote's own words.
- **As part of a name**, it stays within that name. `comment.b*` matches `comment.block`, but `location.*quote` doesn't
  match `location.list.quote`. Otherwise, part of a name would match across nesting by accident.

A `!` in front of a tag means the piece doesn't have it. This skips inline code everywhere, and quotes except for the
lists in them:

```js
{ 'code.inline': false, 'quote & !quote.*.list': false }
```

Without it, those lists would have to be turned back on, which also turns the inline code in them back on. Skipping that
again takes another filter for each kind of text, and one that's forgotten is hard to notice.

There's no way to write "or" within one filter. Separate filters already do that, and most needs take only one or two.
If that gets too long in practice, braces can be added as a shorter way to write the same filters, as in
`location.table.{c1,h1}`.

When more than one filter matches a piece:

1. The one that names the most tags is applied, because it describes the piece most exactly. A `*` next to another tag
   counts here, and so does a tag with `!`.
2. If they name equally many, the one with more segments is applied, because it's the more specific tag: `comment.block`
   has two, and `comment` has one. A `*` that stands for a whole tag adds none, so `quote & code.inline` is applied
   before `quote & *`. Inside a name it counts as usual, so `comment.*` has two.
3. If they're still equal, the last one written is applied. People can see the order, and parsers in cspell work the
   same way.

Two patterns for the same tag, such as `comment.b*` and `comment.*`, are an exception: the longer one is applied, as
today. There, the longer one really is more specific.

A `*` with nothing else is used only when no other filter matches.

The filter also has to accept tags that aren't known in advance. A code block's tag includes its language, and people
can put any word on a block, so there's no complete list.
