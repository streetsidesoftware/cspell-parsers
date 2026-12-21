# Tags and filtering

## What

Every parser tags the pieces it emits, so people can choose what's checked. This design is about how tags are built, and
how a filter picks pieces by them. The [Markdown parser](../markdown-parser/README.md) is the first to use it.

```markdown
> Run `npm start` in the **server** folder.
```

| Piece     | What it is    | Where it sits         |
| --------- | ------------- | --------------------- |
| Run       | `text`        | `location.quote`      |
| npm start | `code.inline` | `location.quote`      |
| server    | `text`        | `location.quote.bold` |

```js
// Skip quotes, but check the inline code in them.
customizePlugin({ tags: { quote: false, 'code.inline & quote': true } });
```

## Why

The current filter was built for tags in a single family, such as `comment.block.doc`, and compares the lengths of their
names. That works for strings and comments. Markdown also needs to say where a piece sits, such as in a list in a quote,
and people need to combine the two, such as "code in quotes". The current filter can't, and comparing lengths gives
arbitrary answers across families.

The other parsers could use the same tags and filter later.

## Decisions

- **Tags have dimensions, each with its own top-level name.** The element says what a piece is, as in `text` or
  `code.inline`. Its name is left off for convenience, so these tags have no prefix. The location says where the piece
  sits, under `location`. Any other fact about a piece goes under `info`, as in `info.languageId.ts` for a code block's
  language. A parser adds new facts under `info`, so the top level stays the same for every parser.
- **What a piece is and where it sits are told apart by what they hold.** Something is a place when it can hold other
  pieces, such as a quote, a list, or bold. It's an element when it holds nothing but itself: text, or something that
  isn't read like a sentence, such as code or a URL. Text is just `text`, because the location already says what's
  around it.
- **A piece gets only its full tags.** Text in a list in a quote is in `location.quote.list`, and not also in
  `location.quote`. The current parsers add every level, so that a filter can look up a tag by its exact name. Each
  piece's list grows with its depth, so with text at every level, the total grows with the square of the depth. The
  filter works out the levels itself instead.
- **A name means one thing.** A filter matches a name anywhere in a tag, so a place or a part mustn't share its name
  with an element. That's why the part between a link's brackets is `content`, and not `text`.
- **Locations start with `location`, in full.** People rarely type it, because a filter matches anywhere: they write
  `quote`, and only `^location.quote` needs the word. The long part of a location is its path, not the word.
- **The new filter sits next to the current one.** Nothing changes for the other parsers, so the new one can be worked
  out without breaking them. Each can choose it later.

## Filters

What a text is and where it sits are unrelated, so neither dimension is more specific than the other. The current tag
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

- **At the start**, it adds nothing, because a filter already matches anywhere. `*.module` is the same as `module`.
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
`location.{quote,table}`.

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
