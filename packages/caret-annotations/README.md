# @streetsidesoftware/caret-annotations

> [!WARNING]
> This package is a work in progress. It has no usable API yet, and it isn't published.

A library for the `.caret` format. A `.caret` file shows a source file with carets under it that mark what a parser or
a TextMate grammar made of each part. Commit these files next to a parser's tests, and a pull request's diff shows what
a parser change did.

The package:

- defines the `.caret` format;
- provides functions that generate text in that format;
- provides a TextMate grammar that colorizes `.caret` files.

It returns text and doesn't write files: writing them is up to the caller. It has no runtime dependencies.
