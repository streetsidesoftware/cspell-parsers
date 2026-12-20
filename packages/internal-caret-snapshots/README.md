# @internal/caret-snapshots

Writes what a parser emits for a source file as a
[`.caret` file](https://github.com/streetsidesoftware/cspell-parsers/blob/main/packages/caret-annotations/docs/format.md),
and lets a test check that the stored file still matches. Check the files in, and a pull request's diff shows what a
parser change did.

This package is private, and only for testing parsers. It's a dev dependency of the repo root, so a parser package uses
it without adding it to its own `package.json`.

## Test a parser

Give each parser its own folder under `fixtures/`. Then put the test in the package's `src/caretFiles.test.ts`, and pass
the parser and its folder:

```ts
import { testCaretFiles } from '@internal/caret-snapshots';

import { plugin } from './plugin.ts';

testCaretFiles(plugin.getParser('php-strings-comments'), new URL('../fixtures/php/', import.meta.url));
```

A package with more than one parser has a call for each:

```ts
testCaretFiles(plugin.getParser('typescript-strings-comments'), new URL('../fixtures/typescript/', import.meta.url));
testCaretFiles(plugin.getParser('javascript-strings-comments'), new URL('../fixtures/javascript/', import.meta.url));
```

Each file in the folder gets a test, except the skipped files below. Its caret file is next to it: `component.jsx` has
`component.jsx.caret`. Folders inside the folder aren't read, and a fixture outside the folders you pass isn't tested.

Some files aren't fixtures:

- `README.md` and `.DS_Store` are always skipped, so a README can describe the fixtures. This also holds for a Markdown
  parser.
- To skip other files, pass their names:

  ```ts
  testCaretFiles(parser, fixturesFolder, { skip: ['cspell.config.mjs'] });
  ```

The tests fail when:

- a caret file doesn't match what the parser emits;
- a caret file is missing, in CI. On your own machine, the test writes it;
- a caret file has no source file, or its source file is skipped. Delete it by hand.

## Update the files

After a change to a parser or to the caret format, build and update the files. Then review the diff.

- For every parser, from the repo root:

  ```sh
  pnpm run build
  pnpm run caret:update
  ```

- For one parser, in its package:

  ```sh
  pnpm exec vitest run --update caretFiles
  ```

## Get the caret text in a test

Use `caretSnapshot` when the source isn't a file in a fixtures folder, such as a short snippet in a test. It returns the
text of the caret file and writes nothing:

```ts
import { caretSnapshot } from '@internal/caret-snapshots';

import { plugin } from './plugin.ts';

const text = caretSnapshot(plugin.getParser('php-strings-comments'), "<?php echo 'hello';", 'snippet.php');
```

## Write a caret file for any source

Use the command to see what a built plugin emits for any file. It writes the caret file next to the source:

```sh
pnpm exec caret-snapshots dist/plugin.js path/to/file.php
```

If the plugin has more than one parser, choose one by name:

```sh
pnpm exec caret-snapshots --parser typescript-strings-comments dist/plugin.js path/to/file.ts
```

## What the files show

- **What cspell gets.** The parser's tag filter applies. To see something else, pass a parser with another filter.
- **Tags** are the labels. Only the enabled ones are shown.
- **The scope and the delegate** are attributes, when the parser gives them.
- **A line that starts with `^`** repeats the source line above it. A line with more than three marked texts has
  one after every three, before the next mark.
- **The raw text** isn't shown. The source line above the marks already has it.
- **The front matter** names the parser and the source. The source has no directory, so it's the same on every machine.
