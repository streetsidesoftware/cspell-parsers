# Architecture Decision Records

Each subdirectory is one feature, named by its feature slug. Inside, ADRs are numbered sequentially
(`0001-...`, `0002-...`) in the order they were decided. See each feature's own `README.md` for its list.

These are earlier decisions. New features are designed with a design document instead. See
[Designing a feature](../feature-design.md).

## Purpose

These ADRs record how earlier features were designed, and what mattered at the time. They aren't a contract: when
building or using a feature shows a better answer, change the design.

## Features

- code-tag-rollout — rolling out PHP's catch-all `code` tag to the other parser packages
- plugin-customization — a designed, immutable `IPlugin`/`IParser` customization model replacing the ad hoc one
- typescript-parser-split — splitting the tree-sitter TypeScript backends into one parser per file type
