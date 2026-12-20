# @cspell/parser-markdown

A trial of a Markdown parser for cspell. It isn't published, and its API and output will change.

The parser splits a Markdown file into pieces, such as text, link addresses, inline code, and code blocks. Mistakes are
reported where they're written in the file.

Text is split at formatting, at HTML entities, and at line breaks. In `**un**believable`, "un" and "believable" are two
pieces, and the `**` belongs to "un".

## Usage

**`cspell.config.jsonc`**

<!--- @@inject: samples/plugin/cspell.config.jsonc#lang=jsonc --->

```jsonc
{
  "import": ["@cspell/parser-markdown"],
  "languageSettings": [
    {
      "languageId": "markdown",
      "parser": "markdown",
    },
  ],
}
```

<!--- @@inject-end: samples/plugin/cspell.config.jsonc#lang=jsonc --->

## Supported file types

<!--- @@inject: docs/language-id-n-parser-name.csv --->

| Language ID | Parser Name | Recommended |
| ----------- | ----------- | ----------- |
| markdown    | markdown    | yes         |

<!--- @@inject-end: docs/language-id-n-parser-name.csv --->
