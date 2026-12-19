# @internal/caret-snapshots

Writes what a parser emits for a source file as a
[`.caret` file](https://github.com/streetsidesoftware/cspell-parsers/blob/main/packages/caret-annotations/docs/format.md),
and lets a test check that the stored file still matches. Check the files in, and a pull request's diff shows what a
parser change did.

This package is private. Parser packages use it as a dev dependency, and only in tests:

```json
"devDependencies": {
  "@internal/caret-snapshots": "workspace:*"
}
```

## Write the files

Run the command in the parser's package, with the module that exports `plugin` and the source files:

```sh
pnpm exec caret-snapshots src/plugin.ts fixtures/*.php
```

It writes each file next to its source: `fixtures/strings.php` gives `fixtures/strings.php.caret`.

If the plugin has more than one parser, choose one by name:

```sh
pnpm exec caret-snapshots --parser typescript-strings-comments src/plugin.ts fixtures/*.ts
```

Files that end with `.caret` are skipped, so `fixtures/*` works too.

## Check the files in a test

Use `caretSnapshot` to get the same text in a test:

```ts
import fs from 'node:fs';

import { caretSnapshot } from '@internal/caret-snapshots';
import { expect, test } from 'vitest';

import { plugin } from './plugin.ts';

const parser = plugin.getParser('php-strings-comments');

test.each(['mixed.php', 'strings.php'])('the caret file of %s', async (name) => {
  const content = fs.readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');
  await expect(caretSnapshot(parser, content, name)).toMatchFileSnapshot(`../fixtures/${name}.caret`);
});
```

The test fails when a stored file doesn't match. Run the command, then review the diff.

## What the files show

- **What cspell gets.** The parser's tag filter applies. To see something else, pass a parser with another filter.
- **Tags** are the labels. Only the enabled ones are shown.
- **The scope and the delegate** are attributes, when the parser gives them.
- **The header** is the file's name without its directory, so it's the same on every machine.

## Stale builds

- The parser is loaded from its TypeScript source, so it doesn't need a build. Its source must be TypeScript that plain
  Node can load, with no syntax such as constructor parameter properties.
- Other packages are loaded through their `exports`. Run `pnpm run build` after changing `caret-annotations`, or a parser
  that the plugin takes from another package, as `parser-typescript` does.
