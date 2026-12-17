# @cspell/parser-typescript-strings-comments

A lightweight JavaScript, JSX, TypeScript, and TSX parser for [cspell](https://cspell.org) that spell checks
the prose in your code: comments and strings. It has no dependencies, and it gives you control over which
comments and strings get checked, from doc comments to module paths. To check function and variable names too,
use [`@cspell/parser-typescript`](https://www.npmjs.com/package/@cspell/parser-typescript).

## Usage

The quickest way to get started is to import the recommended settings, which registers the plugin and
selects it for every supported file type:

**`cspell.config.jsonc`**

<!--- @@inject: samples/recommended/cspell.config.jsonc#lang=jsonc --->

```jsonc
{
  "import": ["@cspell/parser-typescript-strings-comments/recommended"],
}
```

<!--- @@inject-end: samples/recommended/cspell.config.jsonc#lang=jsonc --->

For more control - for example, to apply it to only some file types, or alongside other settings - wire the
plugin in yourself and choose the language IDs to use it for:

**`cspell.config.jsonc`**

<!--- @@inject: samples/plugin/cspell.config.jsonc#lang=jsonc --->

```jsonc
{
  "import": ["@cspell/parser-typescript-strings-comments"],
  "languageSettings": [
    {
      "languageId": "typescript",
      "parser": "typescript-strings-comments",
    },
  ],
}
```

<!--- @@inject-end: samples/plugin/cspell.config.jsonc#lang=jsonc --->

## Supported file types

The plugin provides these parsers. Where Recommended is `yes`, `recommended` enables the named parser for
files with that Language ID:

<!--- @@inject: docs/language-id-n-parser-name.csv --->

| Language ID     | Parser Name                 | Recommended |
| --------------- | --------------------------- | ----------- |
| javascript      | javascript-strings-comments | yes         |
| javascriptreact | javascript-strings-comments | yes         |
| typescript      | typescript-strings-comments | yes         |
| typescriptreact | typescript-strings-comments | yes         |

<!--- @@inject-end: docs/language-id-n-parser-name.csv --->

## Filtering by tag and file type

By default, every comment and string is spell checked. Use `customizePlugin` to change what gets checked.
See also: [Customization options](#customization-options)

For example, to check only doc comments in TypeScript files, and keep the defaults for other files:

**`cspell.config.ts`** or **`cspell.config.mjs`**

<!--- @@inject: samples/customize/cspell.config.mts#lang=ts --->

```ts
import { customizePlugin } from '@cspell/parser-typescript-strings-comments/plugin';

// TypeScript files: check only doc comments.
// Other files: keep the defaults.
export default customizePlugin()
  .filterTagsForFileType('typescript', { '*': false, 'comment.block.doc': true }, 'ts-doc-comments')
  .defineConfig();
```

<!--- @@inject-end: samples/customize/cspell.config.mts#lang=ts --->

Calling `filterTagsForFileType` gives TypeScript files their own copy of the parser, named `ts-doc-comments`,
with its own filter. TSX files keep the original.

**Why does the copy need a name?**

> In a cspell config, `languageSettings` picks a parser for each file type by its name. Because the copy has its
> own name, TypeScript files can use it while TSX files keep the original. Calling `defineConfig()` writes those
> entries for you.
>
> Every parser in a plugin needs its own name, so `filterTagsForFileType`, `duplicateParser`, and
> `renameParser` always ask you for the new one. Using a name that's already taken is an error, reported when
> cspell loads your config.

**NOTE:**

> Keys in `tags` are used to filter the text sent to the spell checker. They are matched hierarchically
> against the [tags](#tags) below.

Both `customizePlugin` and `plugin.customize()` give you a customized copy of the plugin. Call
[`defineConfig()`](#defineconfig) on it to get a complete cspell config, or keep adjusting it first. For
example, the next config checks TypeScript files as usual, but checks only the comments in JavaScript and JSX
files. JavaScript and JSX files have their own parser, `javascript-strings-comments`, so `filterTags` can
target it by name:

**`cspell.config.ts`** or **`cspell.config.mjs`**

<!--- @@inject: samples/customize-by-file-type/cspell.config.mts#lang=ts --->

```ts
import { customizePlugin } from '@cspell/parser-typescript-strings-comments/plugin';

// JavaScript and JSX files: check only comments.
// TypeScript files: keep the defaults.
export default customizePlugin()
  .filterTags('javascript-strings-comments', { '*': false, comment: true })
  .defineConfig();
```

<!--- @@inject-end: samples/customize-by-file-type/cspell.config.mts#lang=ts --->

**NOTE:**

> The `tags` key `comment` also matches the more specific `comment.line`, `comment.block`, and
> `comment.block.doc`, unless a more specific key overrides it. See:
> [`CustomizePluginOptions`](#customizepluginoptions) and [`TagFilterOptions`](#tagfilteroptions) below.

## Tags

Each part of a file gets its most specific tag plus the more general ones above it. For example, a doc
comment is tagged `comment.block.doc`, `comment.block`, and `comment`, so a filter can use whichever level it
needs.

<!--- @@inject: docs/tags-table.csv#markdown --->

| Tag                         | Meaning                                                                                                                     |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `comment`                   | Any comment                                                                                                                 |
| `comment.line`              | A `//` line comment                                                                                                         |
| `comment.block`             | A `/* ... */` block comment                                                                                                 |
| `comment.block.doc`         | A `/** ... */` doc comment (JSDoc-style)                                                                                    |
| `string`                    | Any string-like literal                                                                                                     |
| `string.singleQuote`        | A `'...'` string literal                                                                                                    |
| `string.doubleQuote`        | A `"..."` string literal                                                                                                    |
| `string.singleQuote.module` | A `'...'` string literal that is also a module specifier                                                                    |
| `string.doubleQuote.module` | A `"..."` string literal that is also a module specifier                                                                    |
| `string.templateLiteral`    | A literal text fragment of a template string (`` `...` ``), excluding `${...}` expressions                                  |
| `module`                    | Any module specifier string                                                                                                 |
| `module.specifier`          | Any module specifier string (same as `module`, for a more specific filter)                                                  |
| `module.specifier.literal`  | The module specifier string of an `import`/`export ... from` statement, a dynamic `import('...')`, or a `require(...)` call |
| `code`                      | Everything else (off by default)                                                                                            |

<!--- @@inject-end: docs/tags-table.csv#markdown --->

### The `code` tag

By default, text tagged `code` is not spell checked. To check it too, use `customizePlugin`:

**`cspell.config.ts`** or **`cspell.config.mjs`**

<!--- @@inject: samples/check-code/cspell.config.mts#lang=ts --->

```ts
import { customizePlugin } from '@cspell/parser-typescript-strings-comments/plugin';

// Also check code, such as identifiers and keywords.
export default customizePlugin({ tags: { code: true } }).defineConfig();
```

<!--- @@inject-end: samples/check-code/cspell.config.mts#lang=ts --->

## Special cases

A few kinds of code are handled in a specific way:

- **Regular expressions aren't spell checked by default.** A regex pattern isn't prose, so these are tagged
  `code`, like the rest of the code:
  - regex literals, such as `/pattern/flags`
  - the pattern and flags passed to `RegExp(...)` or `new RegExp(...)`

  A comment inside a `RegExp(...)` call is still checked. To check regular expressions too, turn on the
  [`code` tag](#the-code-tag).
  <!--- Tested by src/parsers.test.ts: "regex-literals.ts" --->

- **Module specifiers are spell checked by default, but can be filtered out.** The path or package name in
  each of these is tagged `module`, `module.specifier`, and `module.specifier.literal`, as well as with its
  usual string tags:
  - `import x from './mod.js'`
  - `import './side-effect.js'`
  - `export { x } from './mod.js'`
  - `import('./mod.js')`
  - `require('./mod.js')`

  To skip them, for example when relative paths and package names aren't worth checking:

  ```js
  customizePlugin({ tags: { 'module.specifier': false } });
  ```

  <!--- Tested by src/parsers.test.ts: "module-specifiers.ts" --->

## Customization options

Use `customizePlugin(options)` to control which parts of a file get spell checked, based on the [tags](#tags)
the parser gives each part. The filter applies to both parsers.

You can keep adjusting the plugin it returns. A builder call that names a parser changes only that parser.
For example, this renames the TypeScript and TSX parser, and JavaScript and JSX files keep
`javascript-strings-comments`:

```js
customizePlugin().renameParser('typescript-strings-comments', 'my-parser');
```

<!--- @@inject: ../../static/customization-options-intro.md#heading=%60CustomizePluginOptions%60 --->

### `CustomizePluginOptions`

```ts
interface CustomizePluginOptions {
  /** Chooses which tagged segments every parser keeps. */
  tags: TagFilterOptions;
}
```

<!--- @@inject-end: ../../static/customization-options-intro.md#heading=%60CustomizePluginOptions%60 --->

<!--- @@inject: ../../static/customization-options-intro.md#heading=Examples --->

### Examples

**Everything including `code`**

```ts
const option = { tags: { '*': true } };
```

**Everything except `code`**

```ts
const option = { tags: { '*': true, code: false } };
```

**Only comments**

```ts
const option = { tags: { '*': false, comment: true } };
```

<!--- @@inject-end: ../../static/customization-options-intro.md#heading=Examples --->

**Turn off `module.specifier`**

```ts
const option = { tags: { 'module.specifier': false } };
```

### `defineConfig`

Calling `defineConfig(settings)` on the plugin, or on a customized copy, returns your cspell settings with the
plugin added to `plugins` and its parsers added to `languageSettings`. Your own `plugins` and
`languageSettings` entries come after the plugin's, so they win. For example, to also check Astro files with
this parser:

**`cspell.config.ts`** or **`cspell.config.mjs`**

<!--- @@inject: samples/define-config/cspell.config.mts#lang=ts --->

```ts
import { plugin } from '@cspell/parser-typescript-strings-comments/plugin';

// Also check Astro files with this parser.
export default plugin.defineConfig({
  languageSettings: [{ languageId: 'astro', parser: 'typescript-strings-comments' }],
});
```

<!--- @@inject-end: samples/define-config/cspell.config.mts#lang=ts --->

<!--- @@inject: ../../static/customization-options-tag-filter.md --->

### `TagFilterOptions`

Use `TagFilterOptions` to set the filter criteria for the text sent to the spell checker. Each key is a filter, and
its value says whether the text it matches is checked.

A filter reaches everything below the tag it names. For example, `comment: false` also turns off `comment.line`,
unless `'comment.line': true` turns it back on.

A filter can combine tags and use wildcards:

- `&` matches text that has all the tags.
- `!` in front of a tag matches text that doesn't have it.
- `*` on its own between periods, or at the start, stands for any number of names, or none.
- `*` on its own at the end stands for at least one name.
- `*` as part of a name stands for any characters in that name.

For example, to skip every comment except line comments:

```ts
const option = { tags: { 'comment & !comment.line': false } };
```

More filters (not every parser has all of these tags):

| Filter                    | Matches                                                            |
| ------------------------- | ------------------------------------------------------------------ |
| `comment`                 | Every comment                                                      |
| `comment & !comment.line` | Every comment that isn't a line comment                            |
| `*.line`                  | Text with `line` anywhere in a tag, such as `comment.line`         |
| `string.*`                | Every string with a longer tag than `string`, such as `string.raw` |
| `string.*Quote`           | Every string tagged `string.singleQuote` or `string.doubleQuote`   |

When several filters match the same text, only one is applied:

1. The one that names the most tags. A tag with `!` counts, and so does a `*` next to another tag.
1. If they're equal, the one with the most segments, which are the names between the periods: `comment.line` has two,
   and `comment` has one. The segments of all the tags in a filter are added up.
1. If they're still equal, the last one written. The exception is a filter that matches only a part of what the other
   one matches, such as `comment.line` and `comment.l*`. Then the narrower one is applied.

A `*` with nothing else is only used when no other filter matches.

```ts
/**
 * A filter on tags, such as `comment`, `comment.*`, or `comment & !comment.line`.
 */
type TagPattern = string;

interface TagFilterOptions {
  /**
   * Whether to check text that no other filter matches.
   *
   * If not specified, each tag's own default is used.
   */
  '*'?: boolean | undefined;

  /**
   * Whether to check the text that the filter matches.
   */
  [tag: TagPattern]: boolean | undefined;
}
```

<!--- @@inject-end: ../../static/customization-options-tag-filter.md --->

## Known limitations

This scanner isn't a full grammar, so in rare cases it can misjudge whether a `/` starts a regex literal or
is division - most commonly for a regex shaped like `/['"]/`, or one appearing right after an unusual keyword
or a `}` - which can affect whether that spot gets spell checked as prose or skipped as code.

## Requirements

<!--- @@inject: ../../static/requirements.md --->

| Tool                                                                                                            | Version    |
| --------------------------------------------------------------------------------------------------------------- | ---------- |
| [cspell](https://cspell.org)                                                                                    | `>=10.0.0` |
| [Code Spell Checker](https://marketplace.visualstudio.com/items?itemName=streetsidesoftware.code-spell-checker) | `>=4.4.0`  |

<!--- @@inject-end: ../../static/requirements.md --->

## Support Future Development

<!--- @@inject: ../../static/sponsor.md --->

If our tools save you time, please consider supporting their development.

Please show your support through one of the following sites:

<p align="left">
  <a href="https://github.com/sponsors/streetsidesoftware" title="GitHub Sponsor"><picture><source media="(prefers-color-scheme: dark)" srcset="https://streetsidesoftware.com/img/sponsor/github-sponsor-dark.png" /><img alt="GitHub Sponsor" src="https://streetsidesoftware.com/img/sponsor/github-sponsor.png" width="180" /></picture></a> &nbsp; <a href="https://thanks.dev/u/gh/streetsidesoftware" title="thanks.dev"><picture><source media="(prefers-color-scheme: dark)" srcset="https://streetsidesoftware.com/img/sponsor/thanks-dev-dark.png" /><img alt="thanks.dev" src="https://streetsidesoftware.com/img/sponsor/thanks-dev.png" width="180" /></picture></a> &nbsp; <a href="https://opencollective.com/cspell" title="Open Collective"><picture><source media="(prefers-color-scheme: dark)" srcset="https://streetsidesoftware.com/img/sponsor/open-collective-dark.png" /><img alt="Open Collective" src="https://streetsidesoftware.com/img/sponsor/open-collective.png" width="180" /></picture></a> &nbsp; <a href="https://streetsidesoftware.com/sponsor/" title="Street Side Software"><picture><source media="(prefers-color-scheme: dark)" srcset="https://streetsidesoftware.com/img/sponsor/cspell-dark.png" /><img alt="CSpell" src="https://streetsidesoftware.com/img/sponsor/cspell.png" width="180" /></picture></a>
</p>

<!--- @@inject-end: ../../static/sponsor.md --->

<!--- @@inject: ../../static/footer.md --->

<br/>

---

<p align="center">Brought to you by <a href="https://streetsidesoftware.com" title="Street Side Software"><img width="16" alt="Street Side Software Logo" src="https://i.imgur.com/CyduuVY.png" /> Street Side Software</a></p>

<!--- @@inject-end: ../../static/footer.md --->
