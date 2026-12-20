# Changelog

## [1.1.1](https://github.com/streetsidesoftware/cspell-parsers/compare/@cspell/parser-typescript-tree-sitter-wasm@1.1.0...@cspell/parser-typescript-tree-sitter-wasm@1.1.1) (2026-12-20)


### Updates and Bug Fixes

* keep the backslashes of String.raw templates in TypeScript and JavaScript ([#307](https://github.com/streetsidesoftware/cspell-parsers/issues/307)) ([a633afb](https://github.com/streetsidesoftware/cspell-parsers/commit/a633afb10d61a046a200a7fe3c802881b5f0668c))

## [1.1.0](https://github.com/streetsidesoftware/cspell-parsers/compare/@cspell/parser-typescript-tree-sitter-wasm@1.0.4...@cspell/parser-typescript-tree-sitter-wasm@1.1.0) (2026-09-26)


### Features

* **parser-typescript-tree-sitter-wasm:** one parser per file type, each with its own grammar ([#176](https://github.com/streetsidesoftware/cspell-parsers/issues/176)) ([3012c50](https://github.com/streetsidesoftware/cspell-parsers/commit/3012c50885a927b3469dab7dcdcf0fdc43db42f7))
* **parser-typescript-tree-sitter,parser-typescript-tree-sitter-wasm:** add catch-all `code` tag ([#141](https://github.com/streetsidesoftware/cspell-parsers/issues/141)) ([4c57766](https://github.com/streetsidesoftware/cspell-parsers/commit/4c577666de18a9cb324cfe6fcae0059e5ae0a2fd))
* **parser-typescript-tree-sitter:** tag JSX text as jsx.text ([#189](https://github.com/streetsidesoftware/cspell-parsers/issues/189)) ([cbb11e3](https://github.com/streetsidesoftware/cspell-parsers/commit/cbb11e3db272f38285f79d5f845e012a3f4b4559))
* remove the deprecated customization forms ([#194](https://github.com/streetsidesoftware/cspell-parsers/issues/194)) ([0130783](https://github.com/streetsidesoftware/cspell-parsers/commit/01307836f08ee6140b1ce9a58625ec5d120998fa))


### Updates and Bug Fixes

* keep recommendedLanguageSettings in sync when customizePlugin renames a parser ([#155](https://github.com/streetsidesoftware/cspell-parsers/issues/155)) ([3989951](https://github.com/streetsidesoftware/cspell-parsers/commit/3989951a8a1baa5150a94c85bfa237919d904d6b))
* **parser-php-strings-comments:** don't spell check HTML by default ([#153](https://github.com/streetsidesoftware/cspell-parsers/issues/153)) ([4504989](https://github.com/streetsidesoftware/cspell-parsers/commit/4504989092a8ad518cdf09051ebc84d4a47d6028))

## [1.0.4](https://github.com/streetsidesoftware/cspell-parsers/compare/@cspell/parser-typescript-tree-sitter-wasm@1.0.3...@cspell/parser-typescript-tree-sitter-wasm@1.0.4) (2026-09-21)


### Updates and Bug Fixes

* Add PluginParser type ([#98](https://github.com/streetsidesoftware/cspell-parsers/issues/98)) ([ad433fc](https://github.com/streetsidesoftware/cspell-parsers/commit/ad433fcf64f2377ae849914eca4a6fe972d89d97))
* Freeze global tags ([#96](https://github.com/streetsidesoftware/cspell-parsers/issues/96)) ([6795ca3](https://github.com/streetsidesoftware/cspell-parsers/commit/6795ca315e5c2509353e05c90dbf9f4debccc4d5))
* Use `parser-*-string-comments` parsers for `parser-strings-commets` ([#94](https://github.com/streetsidesoftware/cspell-parsers/issues/94)) ([31f48a2](https://github.com/streetsidesoftware/cspell-parsers/commit/31f48a29b6d72d10ffd1059ec3b0ff1a3b7837e3))
* Use a common method to create parsers. ([#99](https://github.com/streetsidesoftware/cspell-parsers/issues/99)) ([f1f34b8](https://github.com/streetsidesoftware/cspell-parsers/commit/f1f34b8da70eec258b3ed0f311b16f81bc7aa8b1))


### Code Refactoring

* **parser-typescript-tree-sitter-wasm:** move tags into tags.ts, generate README table ([#117](https://github.com/streetsidesoftware/cspell-parsers/issues/117)) ([39aac22](https://github.com/streetsidesoftware/cspell-parsers/commit/39aac223a7eaa270971b6a0af5539e5a43c18174))

## [1.0.3](https://github.com/streetsidesoftware/cspell-parsers/compare/@cspell/parser-typescript-tree-sitter-wasm@1.0.2...@cspell/parser-typescript-tree-sitter-wasm@1.0.3) (2026-09-17)


### Updates and Bug Fixes

* Add customizable parser name and example ([#57](https://github.com/streetsidesoftware/cspell-parsers/issues/57)) ([f7990d2](https://github.com/streetsidesoftware/cspell-parsers/commit/f7990d23a79dc124713be6839b0eb716ae53709c))

## [1.0.2](https://github.com/streetsidesoftware/cspell-parsers/compare/@cspell/parser-typescript-tree-sitter-wasm@1.0.1...@cspell/parser-typescript-tree-sitter-wasm@1.0.2) (2026-09-17)


### Updates and Bug Fixes

* Use images from streetsidesoftware.com ([#55](https://github.com/streetsidesoftware/cspell-parsers/issues/55)) ([c8537d8](https://github.com/streetsidesoftware/cspell-parsers/commit/c8537d8049736ed57a6cd1fa14c0dc0f83ff1753))

## [1.0.1](https://github.com/streetsidesoftware/cspell-parsers/compare/@cspell/parser-typescript-tree-sitter-wasm@1.0.0...@cspell/parser-typescript-tree-sitter-wasm@1.0.1) (2026-09-17)


### Updates and Bug Fixes

* Update the sponsor banner. ([#53](https://github.com/streetsidesoftware/cspell-parsers/issues/53)) ([7cb119f](https://github.com/streetsidesoftware/cspell-parsers/commit/7cb119f3d204b4d1a4c72459a8787ef003807a1d))

## 1.0.0 (2026-09-17)


### Updates and Bug Fixes

* initial version of parser-typescript-tree-sitter-wasm ([#50](https://github.com/streetsidesoftware/cspell-parsers/issues/50)) ([1146384](https://github.com/streetsidesoftware/cspell-parsers/commit/114638457d35b73f73aa0441ca0128385e49ac9d))
