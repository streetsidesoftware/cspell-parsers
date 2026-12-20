# Changelog

## [1.3.2](https://github.com/streetsidesoftware/cspell-parsers/compare/@cspell/parser-typescript@1.3.1...@cspell/parser-typescript@1.3.2) (2026-12-20)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @cspell/parser-typescript-tree-sitter-wasm bumped to 1.1.1

## [1.3.1](https://github.com/streetsidesoftware/cspell-parsers/compare/@cspell/parser-typescript@1.3.0...@cspell/parser-typescript@1.3.1) (2026-10-01)


### Updates and Bug Fixes

* parser-typescript and parser-javascript reject a file type passed to customizePlugin ([#201](https://github.com/streetsidesoftware/cspell-parsers/issues/201)) ([d2a64d5](https://github.com/streetsidesoftware/cspell-parsers/commit/d2a64d5d117333f84ae965e3bf970a2b4c2bc53d))

## [1.3.0](https://github.com/streetsidesoftware/cspell-parsers/compare/@cspell/parser-typescript@1.2.0...@cspell/parser-typescript@1.3.0) (2026-09-26)


### Features

* **parser-typescript-tree-sitter-wasm:** one parser per file type, each with its own grammar ([#176](https://github.com/streetsidesoftware/cspell-parsers/issues/176)) ([3012c50](https://github.com/streetsidesoftware/cspell-parsers/commit/3012c50885a927b3469dab7dcdcf0fdc43db42f7))
* **parser-typescript-tree-sitter,parser-typescript-tree-sitter-wasm:** add catch-all `code` tag ([#141](https://github.com/streetsidesoftware/cspell-parsers/issues/141)) ([4c57766](https://github.com/streetsidesoftware/cspell-parsers/commit/4c577666de18a9cb324cfe6fcae0059e5ae0a2fd))
* **parser-typescript-tree-sitter:** tag JSX text as jsx.text ([#189](https://github.com/streetsidesoftware/cspell-parsers/issues/189)) ([cbb11e3](https://github.com/streetsidesoftware/cspell-parsers/commit/cbb11e3db272f38285f79d5f845e012a3f4b4559))
* remove the deprecated customization forms ([#194](https://github.com/streetsidesoftware/cspell-parsers/issues/194)) ([0130783](https://github.com/streetsidesoftware/cspell-parsers/commit/01307836f08ee6140b1ce9a58625ec5d120998fa))


### Updates and Bug Fixes

* keep recommendedLanguageSettings in sync when customizePlugin renames a parser ([#155](https://github.com/streetsidesoftware/cspell-parsers/issues/155)) ([3989951](https://github.com/streetsidesoftware/cspell-parsers/commit/3989951a8a1baa5150a94c85bfa237919d904d6b))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @cspell/parser-typescript-tree-sitter-wasm bumped to 1.1.0

## [1.2.0](https://github.com/streetsidesoftware/cspell-parsers/compare/@cspell/parser-typescript@1.1.5...@cspell/parser-typescript@1.2.0) (2026-09-21)


### Features

* **parser-typescript-tree-sitter,parser-typescript:** publish tags.ts as a ./tags export ([#120](https://github.com/streetsidesoftware/cspell-parsers/issues/120)) ([3f496b5](https://github.com/streetsidesoftware/cspell-parsers/commit/3f496b59c573ee4ae1c89b15ea10cccaf2bcbfe8))


### Updates and Bug Fixes

* Use `parser-*-string-comments` parsers for `parser-strings-commets` ([#94](https://github.com/streetsidesoftware/cspell-parsers/issues/94)) ([31f48a2](https://github.com/streetsidesoftware/cspell-parsers/commit/31f48a29b6d72d10ffd1059ec3b0ff1a3b7837e3))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @cspell/parser-typescript-tree-sitter-wasm bumped to 1.0.4

## [1.1.5](https://github.com/streetsidesoftware/cspell-parsers/compare/@cspell/parser-typescript@1.1.4...@cspell/parser-typescript@1.1.5) (2026-09-17)


### Updates and Bug Fixes

* Add customizable parser name and example ([#57](https://github.com/streetsidesoftware/cspell-parsers/issues/57)) ([f7990d2](https://github.com/streetsidesoftware/cspell-parsers/commit/f7990d23a79dc124713be6839b0eb716ae53709c))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @cspell/parser-typescript-tree-sitter bumped to 1.0.4

## [1.1.4](https://github.com/streetsidesoftware/cspell-parsers/compare/@cspell/parser-typescript@1.1.3...@cspell/parser-typescript@1.1.4) (2026-09-17)


### Updates and Bug Fixes

* Use images from streetsidesoftware.com ([#55](https://github.com/streetsidesoftware/cspell-parsers/issues/55)) ([c8537d8](https://github.com/streetsidesoftware/cspell-parsers/commit/c8537d8049736ed57a6cd1fa14c0dc0f83ff1753))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @cspell/parser-typescript-tree-sitter bumped to 1.0.3

## [1.1.3](https://github.com/streetsidesoftware/cspell-parsers/compare/@cspell/parser-typescript@1.1.2...@cspell/parser-typescript@1.1.3) (2026-09-17)


### Updates and Bug Fixes

* Update the sponsor banner. ([#53](https://github.com/streetsidesoftware/cspell-parsers/issues/53)) ([7cb119f](https://github.com/streetsidesoftware/cspell-parsers/commit/7cb119f3d204b4d1a4c72459a8787ef003807a1d))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @cspell/parser-typescript-tree-sitter bumped to 1.0.2

## [1.1.2](https://github.com/streetsidesoftware/cspell-parsers/compare/@cspell/parser-typescript@1.1.1...@cspell/parser-typescript@1.1.2) (2026-09-17)


### Code Refactoring

* Make typescript an alias of typescript-tree-sitter ([#46](https://github.com/streetsidesoftware/cspell-parsers/issues/46)) ([23ff2ca](https://github.com/streetsidesoftware/cspell-parsers/commit/23ff2caf9568cb517dbc7831db1a26d7d6826c91))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @cspell/parser-typescript-tree-sitter bumped to 1.0.1

## [1.1.1](https://github.com/streetsidesoftware/cspell-parsers/compare/@cspell/parser-typescript@1.1.0...@cspell/parser-typescript@1.1.1) (2026-09-16)


### Updates and Bug Fixes

* Add customize docs ([#35](https://github.com/streetsidesoftware/cspell-parsers/issues/35)) ([670662e](https://github.com/streetsidesoftware/cspell-parsers/commit/670662e2d26bfd50c42d06a22ed3f578058234ac))
* Add keywords to packages ([#39](https://github.com/streetsidesoftware/cspell-parsers/issues/39)) ([6605844](https://github.com/streetsidesoftware/cspell-parsers/commit/6605844d3026a09dbdb7126fcd6490be0045d6c8))
* Add list of supported file types ([#37](https://github.com/streetsidesoftware/cspell-parsers/issues/37)) ([fdeeea5](https://github.com/streetsidesoftware/cspell-parsers/commit/fdeeea55026a273db39adbf09d50054c715a2a4f))
* take control over the customization options ([#42](https://github.com/streetsidesoftware/cspell-parsers/issues/42)) ([5f18527](https://github.com/streetsidesoftware/cspell-parsers/commit/5f18527070e808d0e784dbea20b2309a0665bd2c))
* Transform comments ([#40](https://github.com/streetsidesoftware/cspell-parsers/issues/40)) ([5294d26](https://github.com/streetsidesoftware/cspell-parsers/commit/5294d264bac8d1b744536e0ed9b392787e2fbccb))
* Transform strings ([#41](https://github.com/streetsidesoftware/cspell-parsers/issues/41)) ([c4f38a5](https://github.com/streetsidesoftware/cspell-parsers/commit/c4f38a56cc3b6e7b0362ba1fdc1297f2e52e16dd))

## [1.1.0](https://github.com/streetsidesoftware/cspell-parsers/compare/@cspell/parser-typescript@1.0.2...@cspell/parser-typescript@1.1.0) (2026-09-15)


### Features

* Be able to customize plugins ([#34](https://github.com/streetsidesoftware/cspell-parsers/issues/34)) ([e86c7f7](https://github.com/streetsidesoftware/cspell-parsers/commit/e86c7f7fa213a464e94cc9a5f3a03be009952269))


### Updates and Bug Fixes

* Move cspell-types to a dev dep. ([#32](https://github.com/streetsidesoftware/cspell-parsers/issues/32)) ([d4edda0](https://github.com/streetsidesoftware/cspell-parsers/commit/d4edda0d08ec0b6df8cc09c6e861a02451919104))

## [1.0.2](https://github.com/streetsidesoftware/cspell-parsers/compare/@cspell/parser-typescript@1.0.1...@cspell/parser-typescript@1.0.2) (2026-09-15)


### Updates and Bug Fixes

* Update README.md ([#29](https://github.com/streetsidesoftware/cspell-parsers/issues/29)) ([7eb7d4b](https://github.com/streetsidesoftware/cspell-parsers/commit/7eb7d4b5ff96ed9651ed04acb50c65c31ce48f2c))

## [1.0.1](https://github.com/streetsidesoftware/cspell-parsers/compare/@cspell/parser-typescript@1.0.0...@cspell/parser-typescript@1.0.1) (2026-09-15)


### Updates and Bug Fixes

* Update package repository and files ([#26](https://github.com/streetsidesoftware/cspell-parsers/issues/26)) ([2079870](https://github.com/streetsidesoftware/cspell-parsers/commit/2079870bc582fcd8ed3749d8f9a19a9dfd3f669d))

## 1.0.0 (2026-09-15)


### Updates and Bug Fixes

* Add samples ([#10](https://github.com/streetsidesoftware/cspell-parsers/issues/10)) ([c7ede5b](https://github.com/streetsidesoftware/cspell-parsers/commit/c7ede5bd3ae1b728356baf6b02d9ed8be1f0e143))
* Add tags to README ([#16](https://github.com/streetsidesoftware/cspell-parsers/issues/16)) ([8a30639](https://github.com/streetsidesoftware/cspell-parsers/commit/8a30639c811bd93deaeca712b590da0b8b241d9a))
* first pass at a TypeScript parser. ([#7](https://github.com/streetsidesoftware/cspell-parsers/issues/7)) ([be0668c](https://github.com/streetsidesoftware/cspell-parsers/commit/be0668ca538ff14b7da7c781d6eb891a44d54e22))
* Improve tags ([#14](https://github.com/streetsidesoftware/cspell-parsers/issues/14)) ([d3bce96](https://github.com/streetsidesoftware/cspell-parsers/commit/d3bce9668bbb0a9ccfa0ae1484ea0d02b63fee55))
* Remove scope ([#15](https://github.com/streetsidesoftware/cspell-parsers/issues/15)) ([14dd0c1](https://github.com/streetsidesoftware/cspell-parsers/commit/14dd0c15640b334987199db7fb66f7146e01c0ab))
* Restructure the TypeScript plugin ([#9](https://github.com/streetsidesoftware/cspell-parsers/issues/9)) ([fb7771a](https://github.com/streetsidesoftware/cspell-parsers/commit/fb7771a6e08fed07de1da5617e37b78709089651))
