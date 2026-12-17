# @cspell/parser-markdown

A trial of a Markdown parser for cspell. It isn't published, and its API and output will change.

The parser gives cspell the text of a Markdown file without the formatting, so `**un**believable` is checked as
"unbelievable". Every mistake is still reported where it's written in the file.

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
