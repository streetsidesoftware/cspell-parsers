# Feature designs

Each design here says what we want to accomplish, why, and which decisions were made. The code is the source of truth
for how a feature behaves.

To write one, see:

- [Designing a feature](../feature-design.md): when to write a design, what goes in it, and how to work through it.
- [Design questions](../design-questions.md): the questions that come up for features in this repo.

## Designs

A design lives in a folder here, or with its package when the package will move, or has moved, to another repository.

| Feature                                                                                                                       | Description                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| [Caret annotations](https://github.com/streetsidesoftware/toolbox/blob/main/packages/caret-annotations/docs/design/README.md) | A file format and a library for visualizing the output of parsers, grammars, colorizers, etc. |
| [Markdown parser](./markdown-parser/README.md)                                                                                | Split a Markdown file into small pieces of text and embedded blocks, and tag each one.        |
| [Tags and filtering](./tags-and-filtering/README.md)                                                                          | How tags are built, and how a filter picks pieces by them.                                    |
