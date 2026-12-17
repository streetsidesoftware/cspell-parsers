# @cspell/parser-typescript

A full-fledged JavaScript, JSX, TypeScript, and TSX parser for [cspell](https://cspell.org). It gives you
control over which parts of your code get spell checked, from comments and strings to function and variable
names. It also lets you skip module imports and other code that isn't under your control.

This plugin leverages the parsers exported from
[`@cspell/parser-typescript-tree-sitter-wasm`](https://www.npmjs.com/package/@cspell/parser-typescript-tree-sitter-wasm),
which runs on WebAssembly, so it installs without a native build step.

## Install

```sh
npm install --save-dev @cspell/parser-typescript
```

## Usage

The quickest way to get started is to import the recommended settings, which registers the plugin and
selects its parsers for every supported file type:

**`cspell.config.jsonc`**

<!--- @@inject: samples/recommended/cspell.config.jsonc#lang=jsonc --->

```jsonc
{
  "import": ["@cspell/parser-typescript/recommended"],
}
```

<!--- @@inject-end: samples/recommended/cspell.config.jsonc#lang=jsonc --->

For more control - for example, to apply it to only some file types, or alongside other settings - wire the
plugin in yourself and choose the language IDs to use it for:

**`cspell.config.jsonc`**

<!--- @@inject: samples/plugin/cspell.config.jsonc#lang=jsonc --->

```jsonc
{
  "import": ["@cspell/parser-typescript"],
  "languageSettings": [
    { "languageId": "typescript", "parser": "typescript" },
    { "languageId": "typescriptreact", "parser": "typescriptreact" },
  ],
}
```

<!--- @@inject-end: samples/plugin/cspell.config.jsonc#lang=jsonc --->

## Supported file types

The plugin has one parser per file type, named after it. Where Recommended is `yes`, `recommended` enables
the named parser for files with that Language ID:

<!--- @@inject: docs/language-id-n-parser-name.csv --->

| Language ID     | Parser Name     | Recommended |
| --------------- | --------------- | ----------- |
| javascript      | javascript      | yes         |
| javascriptreact | javascriptreact | yes         |
| typescript      | typescript      | yes         |
| typescriptreact | typescriptreact | yes         |

<!--- @@inject-end: docs/language-id-n-parser-name.csv --->

Each parser reads its file type's own syntax, whatever the file is called. A file you map to
`typescriptreact` is read as TSX, even if it's named `.ts`.

## Filtering by tag

By default, identifiers, strings, comments, and JSX text are spell checked, and the rest of the code isn't.
Use `customizePlugin` to change what gets checked. For example, to check only line comments and doc
comments:

**`cspell.config.ts`** or **`cspell.config.mjs`**

<!--- @@inject: samples/customize/cspell.config.mts#lang=ts --->

```ts
import { customizePlugin } from '@cspell/parser-typescript/plugin';

// Check only line comments and doc comments.
export default customizePlugin({
  tags: { '*': false, comment: true, 'comment.block': false, 'comment.block.doc': true },
}).defineConfig();
```

<!--- @@inject-end: samples/customize/cspell.config.mts#lang=ts --->

**NOTE:**

> Keys in `tags` are matched hierarchically against the [tags](#tags) below. For example, the key `comment`
> also matches the more specific `comment.block.doc`, unless a more specific key overrides it. A key can also
> use `*` as a wildcard, such as `comment.*`, or a bare `*` for everything not otherwise matched.

Calling `customizePlugin` gives you a customized copy of the plugin. Call `defineConfig()` on it to get a
complete cspell config, or keep adjusting it first.

## Filtering by file type

Every file type has its own parser, so each one can have its own filter. For example, to check only the
comments in JavaScript files, and keep the defaults for the others:

**`cspell.config.ts`** or **`cspell.config.mjs`**

<!--- @@inject: samples/filter-by-file-type/cspell.config.mts#lang=ts --->

```ts
import { customizePlugin } from '@cspell/parser-typescript/plugin';

// JavaScript files: check only comments.
// Other files: keep the defaults.
export default customizePlugin().filterTags('javascript', { '*': false, comment: true }).defineConfig();
```

<!--- @@inject-end: samples/filter-by-file-type/cspell.config.mts#lang=ts --->

## Tags

Each part of a file gets its most specific tag plus the more general ones above it. For example, a doc
comment is tagged `comment.block.doc`, `comment.block`, and `comment`, so a filter can use whichever level it
needs.

<!--- @@inject: docs/tags-table.csv#markdown --->

| Tag                            | Meaning                                                                                                  |
| ------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `string`                       | A string literal (fallback for a quote style that's neither `'` nor `"`)                                 |
| `string.singleQuote`           | A `'...'` string literal                                                                                 |
| `string.doubleQuote`           | A `"..."` string literal                                                                                 |
| `string.module`                | A module specifier string literal (fallback for a quote style that's neither `'` nor `"`)                |
| `string.singleQuote.module`    | A `'...'` string literal that is also a module specifier                                                 |
| `string.doubleQuote.module`    | A `"..."` string literal that is also a module specifier                                                 |
| `string.templateLiteral`       | A literal text fragment of a template string (`` `...` ``), excluding `${...}` substitutions             |
| `module`                       | Any module specifier string                                                                              |
| `module.specifier`             | Any module specifier string (same as `module`, for a more specific filter)                               |
| `module.specifier.literal`     | The module specifier string of an `import`/`export ... from` statement or a dynamic `import('...')` call |
| `comment`                      | Any comment                                                                                              |
| `comment.line`                 | A `//` line comment                                                                                      |
| `comment.block`                | A `/* ... */` block comment                                                                              |
| `comment.block.doc`            | A `/** ... */` doc comment                                                                               |
| `identifier`                   | Any identifier                                                                                           |
| `identifier.variable`          | A variable name                                                                                          |
| `identifier.property`          | An object or class property name                                                                         |
| `identifier.privateProperty`   | A `#private` class property name                                                                         |
| `identifier.type`              | A type name                                                                                              |
| `identifier.shorthandProperty` | A shorthand object property name (the `foo` in `{ foo }`)                                                |
| `identifier.label`             | A statement label                                                                                        |
| `identifier.importBinding`     | A renamed import alias, default import name, or namespace import name                                    |
| `identifier.exportBinding`     | A renamed export alias (`export { x as y }`)                                                             |
| `jsx`                          | Any JSX text (JSX attribute strings and names keep their `string` and `identifier` tags)                 |
| `jsx.text`                     | The text between JSX tags, such as the `Hello` in `<p>Hello</p>`                                         |
| `code`                         | Everything else (off by default)                                                                         |

<!--- @@inject-end: docs/tags-table.csv#markdown --->

In JSX text, character references are decoded, so `Caf&eacute;` is checked as `Café`. This covers the named
references JSX supports, as well as decimal (`&#233;`) and hex (`&#xE9;`) references. An unknown reference,
such as `&bogus;`, is left as it is.

<!--- Tested by ../parser-typescript-tree-sitter-wasm/src/parsers.test.ts: "joins the run into one segment, decoding named, decimal, and hex references" --->

### The `code` tag

By default, keywords, punctuation, numbers, and everything else tagged `code` aren't spell checked. To check
them too:

```js
customizePlugin({ tags: { code: true } }).defineConfig();
```

## Special cases

- **JSX in a `.js` file is read as JSX.** VS Code gives `.js` files the `javascript` file type even when they
  contain JSX, and the `javascript` parser handles it.
  <!--- Tested by packages/parser-typescript-tree-sitter-wasm/src/parsers.test.ts: "parses JSX in a .js file with the javascript parser" --->

- **Package names aren't spell checked.** The package name in an `import`, `export ... from`, `import(...)`,
  or `require(...)`, such as `'lodash'`, `'@scope/pkg'`, or `'node:fs'`, isn't spelling you wrote. A relative
  path such as `'./utils.js'` is still checked.
  <!--- Tested by packages/parser-typescript-tree-sitter-wasm/src/parsers.test.ts: "imports.ts" and "imports-and-local-variables.mts" --->

- **Names that come from an imported package aren't spell checked.** That includes a named import's original
  name and properties read from an imported value. A name you chose, such as a renamed import's alias or a
  default import's name, is checked.
  <!--- Tested by packages/parser-typescript-tree-sitter-wasm/src/parsers.test.ts: "imports.ts" and "module-bindings.ts" --->

- **A local name that reuses an import's name is checked.** A variable or parameter that shadows an import is
  your own name, so it's checked where it's in scope.
  <!--- Tested by packages/parser-typescript-tree-sitter-wasm/src/parsers.test.ts: "imports-and-local-variables.mts" and "lets a JavaScript parameter shadow an import of the same name" --->

<!--- @@inject: ../../static/customization-options-intro.md#value=given-by:parsers give each part. The filter applies to every parser in the plugin. --->

## Customization options

Use `customizePlugin(options)` to control which parts of a file get spell checked, based on the [tags](#tags)
the parsers give each part. The filter applies to every parser in the plugin.

### `CustomizePluginOptions`

```ts
interface CustomizePluginOptions {
  /** Chooses which tagged segments every parser keeps. */
  tags: TagFilterOptions;
}
```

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

<!--- @@inject-end: ../../static/customization-options-intro.md#value=given-by:parsers give each part. The filter applies to every parser in the plugin. --->

**Turn off `identifier.type`**

```ts
const option = { tags: { 'identifier.type': false } };
```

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

## Notes

- Uses [`@cspell/parser-typescript-tree-sitter-wasm`](https://www.npmjs.com/package/@cspell/parser-typescript-tree-sitter-wasm),
  which runs on WebAssembly, so it doesn't need a native compiler toolchain to install.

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
