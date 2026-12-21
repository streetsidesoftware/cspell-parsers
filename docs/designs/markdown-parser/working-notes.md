# Markdown parser: working notes

Status: in progress

Working notes for [the design](./README.md). They aren't kept current once the feature is finished. The code is the
source of truth.

## To do

- [ ] Agree on the whole overview.
- [ ] Work through each part, with its open questions below.
- [ ] Decide on the two licenses in the wasm that `docs/dependency-licenses.md` does not cover yet, before it ships.
- [ ] Build the new tag filter next to the current one in `@internal/utils`.
- [ ] Build the parser package or packages.
- [ ] Put the design in the order of [the guide](../../feature-design.md), which starts with "What", once the tags are
      settled.
- [ ] Test the parser with caret files, like the other parsers, once it emits tags.
- [ ] Let [the tag guide](../../tags.md) allow for emitting only the full tag. It now says to emit every ancestor.
- [ ] Build the optional step that merges pieces next to each other.

## Approaches

### What a piece is, and where it sits (being explored)

The text tag names the closest container, as in `text.heading.h2`, but the tags for code and URLs don't, as in
`code.inline` in `location.heading.h2`. The location already holds every container down to the part, so the text tag
may not need them. It needed rules of its own, such as which wrappers count.

Two tests for whether something is a place or a kind of piece:

|                                         | Holds other pieces | Read like a sentence | So it's                |
| --------------------------------------- | ------------------ | -------------------- | ---------------------- |
| Quote, list, heading, table, bold       | yes                | yes                  | a place                |
| Link text, footnote content             | yes                | yes                  | a place, with its part |
| `code.inline`, `code.block`             | no                 | no                   | a kind                 |
| `url`, `math`, `frontMatter`, `comment` | no                 | no                   | a kind                 |

Markdown formats nothing inside code, so code holds nothing but its own characters. If it were a place, `text` would
also reach code.

The tests don't agree on:

- A link label, such as `install`: it holds nothing, but it's a word the author chose.
- An image's alt text: it holds nothing, and it's read like a sentence.
- A code block's title, such as `src/index.ts`: it holds nothing, and it's usually a path.
- `<kbd>Ctrl</kbd>`: in HTML it can hold other tags, but it's a key name.
- `<code>` in HTML: unlike inline code in Markdown, it can hold `<b>` and links.

## Open questions

Tag names in the design and in these notes are placeholders.

### Tags

- Can a column also be named by its title? What number does a cell get in an HTML table where cells span columns?
- Which other kinds of `text` are there?
- How are definition lists tagged? Standard Markdown has none, so they're usually written in HTML.
- An idea for later: split a URL into its parts, such as `url.protocol`, `url.host`, and `url.query`. A filter on `url`
  would still reach all of them.
- What are HTML tags and attributes tagged as?
- What are the tags called? In the other parsers, `code` means everything that isn't a string or a comment.

### Filtering and defaults

- Should a narrower filter be applied before a wider one, whatever their segments? By the design's order, some narrower
  filters are never applied. In `{ '*.module': false, module: true }`, the second one isn't, because `*.module` also
  matches everything that `module` matches, and has more segments. Filters with `!` have the same problem, since a longer
  tag after `!` leaves out less. Comparing filters pair by pair can go around in a circle, so the wider ones have to be
  dropped first, among those that match the piece. This would also settle the next question.
- Does a `*` between periods count as a segment? If it does, `location.quote.*.table` is applied before
  `location.quote.table`, although the second is more exact. The rule that the longer pattern for the same tag is applied
  has the same problem.
- Which of two patterns is applied when they only overlap, such as `comment.*` and `*.doc`? Neither is more specific.
  Today it's `comment.*`, whatever the order.
- Ideas for later, if people need them, for use between periods: `?` or `*?` for exactly one name, and `*+` for at least
  one.
- Turning a longer filter back on also turns on what was skipped by kind. With `code.inline` and `location.quote` skipped,
  and `location.quote.list` checked, inline code in those lists is checked. Is that acceptable, now that `!` gives people
  a way around it?
- Is inline code left out only in the recommended settings? Someone who replaces them with a filter of their own gets it
  checked again.

### Joining text

- Does a filter come before or after joining? With bold text skipped, `**un**believable` leaves "believable" when the
  filter comes first. When joining comes first, it leaves "unbelievable", which no longer counts as bold.

### Embedded blocks

- Where does the list that matches names to file types live: in `@cspell/filetypes`, or in a new library it uses?
- Which extension does a block's file name get? The proposal is the one for our match, so a `golang` block becomes
  `1.go`. A word with no match, such as `mermaid`, needs one too, because cspell's type requires it.
- What is the second file type for front matter called, next to `yaml`? Does math get a second one too?

### HTML and links

- When is a `$` math? GitHub shows `$x^2$` as a formula, but `cost $5 and $10` as plain text. Sätteri reads the second one
  as math too, unless math with a single `$` is turned off.
  The trial can tell them apart: check each formula against GitHub's behavior, hide the `$` of the ones that don't fit,
  and parse again. That agreed with GitHub on 32 of 33 realistic lines. Do we want it?
- Which HTML tags are on the list of common ones? Is `<img>` treated like a Markdown image, with its alt text as text people read?
- What happens with link addresses? cspell skips them by looking for the `](` in front, which no longer works once the
  address is a piece of its own.

### Packages and scope

- Which Markdown files are covered? VS Code gives `SKILL.md` the file type `skill`.
- Is Sätteri the right library? If so, how are a native and a wasm package shipped?
- Does the new tag filter go in on its own, or together with the parser that uses it?

### For cspell, when it hands blocks to other parsers

- With several file types, cspell 10.7.0 goes by the order of the types to pick a parser, not by the order of the
  settings. The last type that has a parser is used, so `go,golang` uses the one for `golang`.
- An override for `*.md` also matches `README.md/1.ts`. If it sets a `languageId`, that replaces the block's own type.

## Notes

### The hint in cspell's types

- The field is `delegate` on `ParsedText`, with `filename`, `originFilename`, `extension`, and an optional `fileType`. Our
  filter passes it through unchanged. Nothing in `cspell-lib` 10.7.0 was found to read it, or to read tags.
- Tag values are only true or false, so a language can't be a tag's value.
- `fileType` is a single string. cspell accepts several types in one, separated by commas.
- `plaintext` has the extension `.txt`. cspell doesn't know `.text`.
- cspell accepts settings for a file type it doesn't know, such as `mermaid`.

### Matching names to file types

- `@cspell/filetypes` looks up extensions, not names.
  - It finds `ts` and `py`.
  - It doesn't find `python` or `rust`, although those are its own names for file types.
  - It has nothing for `golang`, `shell`, `c#`, or `console`.
- GitHub's [Linguist](https://github.com/github-linguist/linguist) has 869 languages, with about 1,330 names and aliases
  and their extensions. It's MIT licensed. It covers `golang`, `shell`, `c#`, and
  `console`, which it calls ShellSession.

### Text

- An HTML entity that doesn't stand for a valid character, such as `&#xD800;`, becomes U+FFFD. The text of every parser
  has to be valid Unicode.
- `joinDecodedParts` in `@internal/utils` joins decoded parts and maps them back to the file. The step that merges pieces
  may be able to use it.
- No specification covers footnotes. Neither CommonMark nor GitHub's has them, and GitHub's docs don't name the parts. In
  the Markdown tree, the line is a "footnote definition" with a label and children.

### HTML in Markdown

- In the tree, an opening tag, the Markdown after it, and the closing tag are siblings. The parser has to connect them
  to know what is inside a `<blockquote>`.
- The same goes for a Markdown list in a cell of an HTML table. A Markdown table's cells can't hold lists, quotes, or
  other tables, so only HTML puts those in a table.
- Without a blank line after the opening tag, the whole section is one HTML block, and Markdown in it isn't formatted.
  GitHub renders it the same way.

### What isn't words to read

- **Written in another language:** code, math, front matter, and HTML. In Sätteri, math has to be turned on.
- **Only meant for software:** URLs, HTML tags and attributes, and the line
  that starts a code block. cspell skips URLs today, and checks footnote keys and HTML attributes.
- **Looks like a word in a sentence:** GitHub names, emoji codes such as `:rocket:`, and `[!NOTE]`. Sätteri gives these as
  ordinary text. cspell checks the names and the emoji codes today.
- What follows the language on a code block comes out as one string. Markdown gives it no meaning, so `title="…"` is only
  a convention. Docusaurus uses it, along with `{1,3-5}`, `showLineNumbers`, `live`, and `npm2yarn`.
- A URL written out in a sentence comes out as a link whose text is the URL.

### Link titles

A title comes after the address, as `"title"`, `'title'`, or `(title)`. Sätteri reads all three.

### Tag names elsewhere

- [Vale](https://docs.vale.sh/topics/scopes.md), a checker for writing style, calls its general scope `text`. Links,
  inline code, bold, and italic are siblings of it, not kinds of it. Scopes combine with `&`, and `~` means "not".
- The Markdown tree that Sätteri gives (mdast) calls it `text` too.
- Syntax highlighters, such as VS Code's, use `markup`. That says how something is written, so it doesn't fit plain text.

### Filter

- The filter in [pull request 272](https://github.com/streetsidesoftware/cspell-parsers/pull/272) keeps its answer for each
  frozen set of tags. The parser should share those sets between pieces where it can.
- One full tag and a filter that reaches everything below it gives the same answers as a tag for every level. A scratch
  version compared 15 filters on about 5,600 tags.
- With one piece of text at each level of nested quotes, 100 levels take 5,150 tags when every level is added, and 100
  when only the full tag is. At 1,000 levels, it's 501,500 and 1,000.
- Anything else that reads the tags needs the same matching, such as cspell when it gets settings by tag.
- A filter applied to a set of tags gives the same answer every time, so the answer can be kept. A scratch version took
  about 40 ms for 5 million pieces.

### Sätteri 0.11.7

The trial is in [pull request 273](https://github.com/streetsidesoftware/cspell-parsers/pull/273). It maps the text back
to the file, and ships the wasm in our own package.

[Sätteri](https://github.com/bruits/satteri) is a candidate for the Markdown library. It's MIT licensed.

|                               | Native                        | Wasm                     |
| ----------------------------- | ----------------------------- | ------------------------ |
| This repo's 97 Markdown files | All text positions correct    | Identical output         |
| 778 fragments of a test file  | No failures                   | 3 positions past the end |
| 668 fragments of an MDX file  | No failures                   | No failures              |
| 147,000 characters            | 6.5 ms                        | 8.7 ms                   |
| Load time                     | About 11 ms                   | About 27 ms              |
| Size                          | 3.3 MB, prebuilt per platform | 3.2 MB                   |

- npm refuses to install the wasm package as a normal dependency, because it's marked `cpu: wasm32`. We would probably
  ship the `.wasm` file ourselves.
- Node prints an `ExperimentalWarning` about WASI when the wasm build loads.
- The wasm build goes one position too far when a fragment ends in the middle of an emoji.
- A reference link in an image's alt text, as in `![the [guide][1]](address)`, can't be mapped exactly. A mistake in it is
  reported on the whole image.
- Two licenses in the wasm aren't covered by `docs/dependency-licenses.md` yet: Zlib, and a choice between Boost and
  Apache-2.0 with the LLVM exception. A third one, Unicode-3.0, is fine when its notice is in `licenses/`.
- It gives the cleaned-up text and its position, but no map between the two. Link addresses, link titles, and image alt
  text have no positions of their own.

<!-- cspell:ignore Sätteri Sätteri's -->
