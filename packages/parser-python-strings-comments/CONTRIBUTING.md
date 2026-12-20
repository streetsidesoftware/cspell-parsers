# Contributing to @cspell/parser-python-strings-comments

This is a contributor-facing walkthrough of how `src/parsers.ts` actually works. `README.md` is written for
someone using the plugin; this file is for someone changing it. See the repo root `CONTRIBUTING.md` for the
general package shape (`parsers.ts`/`plugin.ts`/`index.ts`/`recommended.ts`, `fixtures/`, `samples/`) - this
file only covers what's specific to this package's parsing logic.

## Shape of the parser

This parser is a single hand-written scanner (`Scanner`) with no AST or tokenizer - `Scanner.scanCode` walks
`content` character by character, recognizing only comments and string literals. The `run` method wraps it
with `createCodeTagsEmitter`, which emits everything between them (identifiers, keywords, punctuation,
numbers) as a `code` segment. `code` is `false` in `tags`, so the default filter built by
`createPluginParserWithFilterTags` drops it, and a user can turn it back on with `customizePlugin`.

### `scanCode`'s recursion for f-string holes

`scanCode(fStringDelimiter)` is called recursively, with the enclosing f-string's delimiter, to scan an f-string's `{...}`
interpolation hole. The hole's end isn't known up front, only "the matching `}`", which is tracked with a
brace-depth counter. Because it's the same function used for ordinary code, nested constructs such as
`f"{d['key']}"` are handled with no separate expression scanner to keep in sync.

### Format specs aren't code

A `:` outside any bracket or nested string ends the hole's expression and starts its format spec, as in Python's
own tokenizer. That includes the `:` of `:=` and of a lambda without parentheses. `scanFormatSpec` scans the spec:

- The spec's text is literal, so the `#` in `f"{value:#x}"` isn't a comment.
- A nested replacement field, as in `f"{value:{width}}"`, is scanned as a hole of its own.
- Doubled braces aren't escapes in a spec: the `}}` above closes both holes.
- The f-string's closing quote ends an unterminated spec.
- A line break ends the spec, unless it is escaped or the f-string is triple-quoted. The rest of the hole is
  scanned as code, so an f-string that's still being typed doesn't hide the strings and comments after it.

The spec gets the `code` tag, like the rest of the hole.

### Prefix detection and its word-boundary check

`detectStringPrefix(content, i)` requires `content[i - 1]` not be an identifier character, so a longer
identifier that merely _ends_ in a prefix-like letter (`r`, `u`, `f`, `b`, or a 2-letter combination) is never
misread as starting one - see `parsers.test.ts`'s "prefix-like substring in the middle of a longer identifier"
test (`numbr"..."`: "br" is a valid prefix but isn't at a word boundary here).

This guards prefix detection only; `scanCode` treats any bare `'`/`"` it meets as an ordinary string
regardless of context - unlike the JS/TS family's `canPrecedeString`, Python has no regex-vs-division
ambiguity for this scanner to resolve.

2-letter combinations (`rb`/`br`/`rf`/`fr`) are tried before 1-letter ones (`detectStringPrefix` loops
`[2, 1]`), so a 2-letter prefix is never cut short at its first letter.

### Raw strings use the same escape-skip as every other string form - deliberately

Every string body scan calls `skipEscape` on every backslash, **including in `r`-prefixed strings**. This is
how Python's own tokenizer behaves: a raw string doesn't _interpret_ `\n`/`\t`/etc. as escapes, but the
backslash still "protects" the character after it from ending the string while the tokenizer looks for the
closing quote. That's why `r'\''` is an unterminated-string error in real Python, while `r'\\'` is valid and
contains one literal backslash. So `isRaw` never changes how a backslash protects a quote. Regression
coverage: `parsers.test.ts`'s "still boundary-skips a backslash-quote in a raw string" test, against
`fixtures/python/raw-strings.py`'s `r"a\"b"`.

### Escapes are decoded

A string's text is its result, as [What a parser sends for a string](../../docs/string-text.md) describes.
`src/escapes.ts` decodes the escapes in the
[Python reference](https://docs.python.org/3/reference/lexical_analysis.html#escape-sequences):

- An unknown escape, such as `\q`, keeps its backslash, as it does in Python.
- An escape that Python rejects becomes U+FFFD: the whole escape when it has too few digits or too large a value, as
  in `\x4`, and only the backslash when it has no digits, as in `"C:\users"`.
- In a bytes string, neighboring byte escapes are decoded together as UTF-8. A byte that isn't part of a valid
  character becomes U+FFFD. `\u`, `\U` and `\N` aren't escapes there.
- In any other string, `\xc3` is a character of its own.
- Half of a surrogate pair becomes U+FFFD.
- A raw string has no escapes. A raw f-string still has doubled braces.
- A `\N{...}` escape is decoded with `lookupUnicodeName` from `@internal/utils`, which knows common letters and
  symbols. An unknown name stays as written.

### Triple-quote detection

A delimiter is 3 quote characters, not 1, only when the three characters at the opening quote position (after
any prefix) are all the same quote character - a direct peek (`isClosingDelimiterAt` reuses it for the
closing delimiter too), not a scan-ahead. Mirrors `@cspell/parser-strings-comments`'s C# quote-run detection
and Java's text-block scanning, simplified to Python's fixed 3-or-1 lengths.

A non-triple string doesn't stop early at a literal newline - real Python would reject one, but matching
every sibling package's plain-string scan was judged more valuable than modeling that one syntax-error case.

### f-strings: fragment splitting and brace doubling

Python f-strings use bare `{`/`}` rather than `` `${` ``/`}`, and a doubled `{{`/`}}` is a literal brace, not
a hole. Each fragment between the holes is decoded on its own, so a doubled brace becomes a single one.

Two escapes need care when looking for a hole:

- A backslash doesn't escape a brace, so `f"\{value}"` is a backslash and then a hole.
- The braces of `\N{BULLET}` belong to the escape. In a raw f-string there are no escapes, so they are a hole.

`scanString` computes the `delimiter` (1 or 3 quotes) once and passes it to both body scanners, so the triple-vs-single
and f-string-vs-plain distinctions are fully orthogonal.

## Tags

Same convention as every other package: a tag is a dot-separated hierarchical name, and every segment carries
its whole ancestor chain (`string.singleQuote` also carries `string`). This package composes
`string.raw`/`string.interpolated` onto a quote-style base tag via `stringTags` rather than declaring all
twelve combinations as named constants - `isRaw`/`isInterpolated` are known once per literal, so this costs a
few extra object spreads, not a per-character cost. See `README.md`'s [Tags](README.md#tags) table for what
each tag means to a consumer.

## Why `customizePlugin` works with any cspell version

`customizePlugin` is a thin wrapper around `@internal/utils`'s `customizePluginWith`
(`packages/internal-utils/src/plugin.ts`). `createPluginParserWithFilterTags` (`parserDef.ts`) builds the
default filter from `tags`. Every filter, a consumer's included, is compiled against the parser's unfiltered
output and its `tags`, never on top of an earlier filter. The filtering happens inside the parser before
cspell sees the result, so it works with any cspell version, including one too old to filter `ParsedText.tags`
itself.

## Known limitation: no docstring detection

A "docstring" is a triple-quoted string that happens to be the first statement in a module, class, or
function body - not distinct syntax. Recognizing that position would require tracking statement/indentation
context this scanner deliberately doesn't have. Every triple-quoted string gets the plain `string.tripleQuote`
tag regardless of position - see `parsers.test.ts`'s docstring test and `README.md`'s
[Known limitations](README.md#known-limitations) section.

## Testing

- `parsers.test.ts` reads fixtures from `fixtures/python/` rather than embedding source inline for most cases - real
  Python source is easier to read than an escaped string literal. `fixtures/` is excluded from
  `tsc`/ESLint/Prettier (see [Build and packaging](../../docs/build-and-packaging.md#fixtures-and-samples)) since a fixture's exact bytes (quote style, spacing, a missing
  closing delimiter) are often what's being asserted on. Malformed input, such as an unterminated string
  or format spec, mostly uses inline `content` strings instead, since it changes how the rest of a fixture is
  read.
- `samples/` is a real end-to-end check via `pnpm run test:cspell` (`cspell .` from the package root).
  `samples/customize` proves the `customizePlugin` tag filter does something real (a genuine misspelling in a
  segment the filter excludes). Check it both ways: run cspell with the sample's config and with
  `plugin.defineConfig()`, each with `--no-config-search`, so the sample's own config doesn't apply to both runs.

## Using this package as a template

This package is a reasonable starting point for a new `-strings-comments` parser: copy `src/parsers.ts`,
`src/plugin.ts`, `src/index.ts`, and `src/recommended.ts` into a new package under `packages/` and replace
the parsing logic with your own. See `docs/guides/new-parser-package.md` for the full
steps, and `packages/parser-typescript-strings-comments` for the canonical, more fully-featured template.

<!-- cspell:ignore numbr -->
