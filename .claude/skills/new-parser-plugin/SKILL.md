---
name: new-parser-plugin
description: 'Design and build a new cspell parser plugin package in this repo, from a design document (what and why, file types, tags, scanner or tree-sitter backend, and edge cases) to the package itself with fixtures, samples, README, and passing checks. Use this whenever the user wants to add support for a new language or file type, create a new parser package, or asks to "add a parser for X". For a change to an existing parser package, or a feature that isn''t a new package, use feature-design instead.'
---

# new-parser-plugin

Takes a new parser plugin from idea to package: first the design, then the package built from it. A parser package
bakes decisions into public API from its first release: parser names, `supportedFileTypes`, and tag names all show up in
users' configs. So the design comes first, while it's still cheap to change.

The design half is the `feature-design` skill's process. Read `.claude/skills/feature-design/SKILL.md` before starting.

## Workflow

1. **Name it.** Agree on the package name. It has the form `@cspell/parser-<language>[-<specialization>]`,
   where the optional suffix is a specialization or the AST parser used: `@cspell/parser-typescript`,
   `@cspell/parser-php-strings-comments`, `@cspell/parser-typescript-tree-sitter`. The directory is
   `packages/parser-<name>`, where `<name>` is everything after `parser-`.

2. **Design it** with the `feature-design` skill, using the "A parser" questions in `docs/design-questions.md`.
   - **Review licenses before choosing a backend.** For each candidate dependency, and any grammar, table,
     or code you'd copy, check its license and its dependencies' licenses against
     `docs/dependency-licenses.md`. Record the result with the backend decision. If one would force our MIT license
     to change, or its license is missing or unclear, stop and tell the user before going further, as that
     doc's "When a license is a problem" says: the exact dependency and version, its license, why it
     matters here, what our license would have to become and for which packages, and the alternatives. It
     can be a show stopper, so never assume it's fine.

3. **Agree on the design before building.** Building on a design that's still moving means building parts twice. The
   package can go in the same pull request or in its own, as `docs/feature-design.md`'s "Pull requests" describes.

4. **Build the package.** Follow `docs/guides/new-parser-package.md`'s steps, starting from the
   template chosen in the design. The rules below are the ones most easily missed; `CLAUDE.md` has the rest.
   - Every published file (`index.ts`, `plugin.ts`, `recommended.ts`) needs an entry in both
     `tsdown.config.ts` and `package.json`'s `exports`. Internal modules (`parsers.ts`, `scanner.ts`,
     `tags.ts`) have neither; `src/parsers.ts` is internal even with one parser.
   - `package.json`'s `keywords` name the programming language and its common alternate names. Ask the
     user if unsure.
   - A hand-written scanner emits `parsedTexts` lazily, with generators.
   - `src/tags.ts` is required: every parser emits tags. (A bundle of other packages' parsers has none; its
     tags table is merged from theirs.) Tags emerge while building. Add each one to
     `tagsAndMeaning` as soon as the parser emits it, so the list stays complete; it generates the README's
     tags table and `docs/tags.md`. Follow `docs/tags.md`'s naming conventions, reuse existing tags, and
     review the final set with the user before the PR, since tag names are public API once released.
   - Tests use raw snippets in `fixtures/`. Every special case the README mentions has a test, linked from
     the README with a hidden `<!--- Tested by ... --->` comment.
   - The parser survives any input. cspell can send it a fragment, such as a markdown code block, so `parse`
     never throws on malformed or partial code, and every `range` stays within the content. Fixtures cover
     unterminated constructs, fragments that start or end mid-construct, and text in another language.
   - `samples/` holds real configs and correctly spelled sources, one subfolder per sample. Samples are the
     README's examples, and every config example there is injected from one. They also prove the plugin
     works with cspell: that `recommended` does what it should, and that each feature, tag, and edge condition
     from the design behaves as described. So there are usually more samples than the README uses, each
     demonstrating or exercising one thing. Check each filter sample both ways, with and without its filter,
     using `--no-config-search`.
   - The README is for someone using the plugin. Its intro says what the plugin checks and why to pick it,
     and its links are absolute `https://` URLs.
   - Add the package to the `parser-strings-comments` bundle if the design says so.
   - Repeat the license review on the final dependency tree, with
     `pnpm licenses list --prod --filter <package-name>`, plus whatever tsdown bundles into `dist/` and
     anything copied into `src/`. A new problem stops the build the same way.

5. **Run every check** from the worktree root:

   ```sh
   pnpm install
   pnpm run build && pnpm run build:readme
   pnpm lint
   pnpm run lint-ci && pnpm run typecheck && pnpm test
   pnpm exec cspell --no-progress .
   ```

   `pnpm run lint` also adds the new package to `release-please-config.json`. Never add it to
   `.release-please-manifest.json`. Note the new package's `dist` size for the PR body.

6. **Finish the design.** Follow `docs/feature-design.md`'s "When the feature is done". The last update to the design goes
   in the package's pull request, also when the design was merged in its own.

7. **Get the pull request ready.** When the design and the package share one, the design's draft becomes the package's:
   change its title and rewrite its body. Otherwise, open a new one.
   - The title is `feat(parser-<name>): …`, so the package gets into the release notes.
   - The body is written for users, as `CONTRIBUTING.md`'s "PR descriptions" describes: a Summary of what the plugin checks
     and for whom, and a Feature section with a config example.
   - A closing `<details>` block holds what a reviewer needs: a link to the design, the license review (each production,
     bundled, or copied dependency with its license and verdict), and the package's `dist` size.

8. **After the merge,** remove the worktree and delete the branch.

## Notes

- If the "new parser" turns out to be a new file type for an existing package, stop and say so. That's a
  change to the existing package, designed with `feature-design`.
- Don't let the build quietly change the design. A decision that doesn't survive contact with the code goes back to the
  user. Other findings go in the working notes, as `docs/feature-design.md`'s "While building" describes.
