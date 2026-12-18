# @streetsidesoftware/caret-annotations

> [!WARNING]
> This package is a work in progress. It has no usable API yet, and it isn't published.

A library that writes `.caret` files. A `.caret` file shows a source file with carets under it that mark what a
parser or a TextMate grammar made of each part. Commit these files next to a parser's tests, and a pull request's
diff shows what a parser change did.

The library returns text and writes no files. It has no runtime dependencies.
