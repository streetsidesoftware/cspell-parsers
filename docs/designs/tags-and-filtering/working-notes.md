# Tags and filtering: working notes

Working notes for [the design](./README.md). The code is the source of truth.

## To do

- [ ] Build the new filter next to the current one in `@internal/utils`. [Pull request 272](https://github.com/streetsidesoftware/cspell-parsers/pull/272) has a first version, with the older syntax.
- [ ] Let [the tag guide](../../tags.md) allow for emitting only the full tag. It now says to emit every ancestor.
- [ ] Find a form for tags that can't all be listed, such as a code block's language. The repo's
      rule is that `tagsAndMeaning` lists every tag a parser emits, and the README tags table is generated from it.

## Approaches

### What a piece is, and where it sits

The text tag names the closest container, as in `text.heading.h2`, but the tags for code and URLs don't, as in
`code.inline` in `location.heading.h2`. The location already holds every container down to the part. Chosen: the text
tag is just `text`. The tests below are what led there, and help sort out the cases where they don't agree.

Two tests for whether something is a place or an element other than text:

|                                         | Holds other pieces | Read like a sentence | So it's                |
| --------------------------------------- | ------------------ | -------------------- | ---------------------- |
| Quote, list, heading, table, bold       | yes                | yes                  | a place                |
| Link content, footnote content          | yes                | yes                  | a place, with its part |
| `code.inline`, `code.block`             | no                 | no                   | an element             |
| `url`, `math`, `frontMatter`, `comment` | no                 | no                   | an element             |

Markdown formats nothing inside code, so code holds nothing but its own characters. If it were a place, `text` would
also reach code.

The tests don't agree on:

- A link label, such as `install`: it holds nothing, but it's a word the author chose.
- An image's alt text: it holds nothing, and it's read like a sentence.
- A code block's title, such as `src/index.ts`: it holds nothing, and it's usually a path.
- `<kbd>Ctrl</kbd>`: in HTML it can hold other tags, but it's a key name.
- `<code>` in HTML: unlike inline code in Markdown, it can hold `<b>` and links.

### What goes under info

`info` holds facts about a piece with a small set of values, not people's own data:

| Parser     | Fact                                                   | Tag                    |
| ---------- | ------------------------------------------------------ | ---------------------- |
| Markdown   | A code block's language                                | `info.languageId.ts`   |
| Markdown   | A table cell's row and column, if people ask for it    | `info.table.col2`      |
| YAML       | An embedded language, such as a GitHub Actions `run:`  | `info.languageId.bash` |
| TypeScript | An embedded language, such as SQL in a tagged template | `info.languageId.sql`  |

- A YAML parser would take the word from the step's `shell:`. Where nothing names the language, the parser would have to
  pick a word itself, which the Markdown parser never does. Which word it picks is open, because a filter has to match it.
- In an i18n JSON file, the keys are usually English and the values in another language. Key or value is what the piece
  is, so it's an element. The natural language comes from the user's settings, not the parser.
- The key a value belongs to stays out of `info`. Keys are people's data, there can be thousands, and their periods
  clash with the tag's.
- `meta` was turned down because it means something beyond the thing, and this narrows it. `attrib` reads like an
  element in JSON, YAML, and HTML, and sits close to `code.block.attribute`.

### Long locations in deep code

Markdown stays shallow, but code, especially generated code, can nest hundreds of levels deep. Making a tag once is
cheap, but each piece sends its tag across to cspell. People only filter on the first and last few names, so a long
location could keep those and mark the gap with an empty segment:

```text
location.class.method.if.for.while.if.block.call
location.class.method.if..if.block.call
```

- `^` and `$` still work, and a `*` between periods covers the gap. Only a name in the gap can't be matched.
- Deep pieces that end alike get the same tag, so the filter's cache shares one answer for them.
- With 4 names kept at each end, Markdown would need more than 8 levels before anything is left out.

To decide when a code parser first emits locations. Whether code parsers should emit them at all, such as braces inside
an `if`, is open too.

## Open questions

- Should a narrower filter be applied before a wider one, whatever their segments? By the design's order, some narrower
  filters are never applied. In `{ 'quote.*.list': false, 'quote.list': true }`, the second one isn't, if a `*` counts as a
  segment: `quote.*.list` also matches everything that `quote.list` matches, and has more segments. Filters with `!` have the same problem, since a longer
  tag after `!` leaves out less. Comparing filters pair by pair can go around in a circle, so the wider ones have to be
  dropped first, among those that match the piece. This would also settle the next question.
- How do `^` and `$` count? In `{ bold: false, 'bold$': true }`, both have one segment, so the order decides, though
  `bold$` is narrower. And `quote` and `location.quote` match the same pieces, with one segment against two.
- Does a `*` between periods count as a segment? If it does, `location.quote.*.table` is applied before
  `location.quote.table`, although the second is more exact. The rule that the longer pattern for the same tag is applied
  has the same problem.
- Which of two patterns is applied when they only overlap, such as `comment.*` and `*.doc`? Neither is more specific.
  Today it's `comment.*`, whatever the order.
- Ideas for later, if people need them, for use between periods: `?` or `*?` for exactly one name, and `*+` for at least
  one.
- Turning a longer filter back on also turns on what was skipped by element. With `code.inline` and `location.quote` skipped,
  and `location.quote.list` checked, inline code in those lists is checked. Is that acceptable, now that `!` gives people
  a way around it?

## Notes

- The filter in [pull request 272](https://github.com/streetsidesoftware/cspell-parsers/pull/272) keeps its answer for each
  frozen set of tags. The parser should share those sets between pieces where it can.
- One full tag and a filter that reaches everything below it gives the same answers as a tag for every level. A scratch
  version compared 15 filters on about 5,600 tags.
- With one piece of text at each level of nested quotes, 100 levels take 5,150 tags when every level is added, and 100
  when only the full tag is. At 1,000 levels, it's 501,500 and 1,000.
- Anything else that reads the tags needs the same matching, such as cspell when it gets settings by tag.
- A filter applied to a set of tags gives the same answer every time, so the answer can be kept. A scratch version took
  about 40 ms for 5 million pieces.
