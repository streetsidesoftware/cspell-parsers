# @streetsidesoftware/caret-annotations

> [!WARNING]
> This package is a work in progress. It has no usable API yet, and it isn't published.

A file format and a library for visualizing the output of parsers, grammars, colorizers, etc. A `.caret` file shows the
source text, with carets under each annotated part and its labels next to them. Commit these files next to a parser's
tests, and a pull request's diff shows what a parser change did.

The package:

- defines the `.caret` format;
- provides functions that generate text in that format;
- provides a TextMate grammar that colorizes `.caret` files.

It returns text. Writing files is up to the caller. It has no runtime dependencies.
