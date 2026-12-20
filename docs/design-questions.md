# Design questions

Questions that come up when [designing a feature](./feature-design.md) in this repo. Use them as a menu: skip what
doesn't apply. Spend time on a question when its answer is hard to undo once it's released, or could change the whole
design. For the rest, choose a sensible default.

## The whole feature

### What and why

- What do we want to accomplish? What can someone do afterwards that they can't do today?
- Why? What goes wrong today, and for whom?
- Why now?
- Who is affected, and what changes for them? Usually some of:
  - people who write a cspell config, in JSON, YAML, JavaScript, or TypeScript;
  - plugin authors, in this repo or outside it;
  - maintainers of this repo;
  - cspell itself, and its VS Code extension.
- What does the feature belong to: an existing package, a new one, or cspell itself?
- What's out of scope?

### What's already fixed

Many questions are settled by what cspell fixes, or by what this repo already decided.

- **cspell's rules:** how parsers are registered, named, and chosen, and what a parser is told. See
  [How cspell uses plugins and parsers](./guides/plugin-author-guide.md#how-cspell-uses-plugins-and-parsers).
- **The design principles:** judge everything by the config a user writes, and change only what the user names. See
  the [plugin author guide](./guides/plugin-author-guide.md).

### The approach

- What does a user write in their config, and what happens?
- Does it change what's checked for people who already use the package?
- Which choices become public as soon as it's released?
- Does it need a new dependency? See [Backend](#backend).

## A parser

### Scope

- Which language or format is it? Show a snippet, with what should be checked and what shouldn't. That finds
  disagreements early.
- Does an existing package already cover it, or come close? A new file type may be a change to that package.
- Is it one parser or several?
- Which existing package is the best one to start from? See
  [Copy a template](./guides/new-parser-package.md#1-copy-a-template).
- Does it belong in the `@cspell/parser-strings-comments` bundle too?

### Names

- What is the package called? The form is `@cspell/parser-<language>[-<specialization>]`.
- What is each parser called? People write that name in `languageSettings`, so it's public from the first release.

### File types

- Which file types does it support, by their VS Code language IDs?
- Which closely related file types are left out for now?

### Tags

Most tags emerge while building the parser, so leave the full list until then. Settle these first:

- Which families in [Tags](./tags.md) apply? Is there a kind of text that none of them covers?
- What should users be able to tell apart, such as doc comments from other comments? Show the code for each.
- What isn't checked by default?

Review the full list against [the naming conventions](./tags.md#naming-conventions) before the release. After it,
renaming a tag breaks people's filters.

### Backend

- Is a hand-written scanner enough, or does it take a syntax tree, such as from tree-sitter?
- What are the licenses of the candidates and their dependencies? Check them first, because
  [a license can rule out an option](./dependency-licenses.md).
- What does it add to the package's size and its production dependencies? Does it need a native build?
- Can each piece of text be traced back to its exact place in the file, also with escapes and multi-byte characters?

### Edge cases

Ask with real input. "What should happen with `/* outer /* inner */ still outer? */`?" gets a better answer than "how do
nested comments work?"

- **Partial input:** a parser can be given a fragment, and it must never fail. What's the best result for a string that
  isn't closed, or for a fragment that starts inside a comment?
- **Nesting:** a comment in a string, or a string in a comment.
- **The start and end of a file:** front matter, a byte order mark, or no line break at the end.
- **Escapes:** which kinds of strings have them, and what does each escape stand for in this language? The text to check is
  [the result of the string](./string-text.md).

### Tests and samples

- Which snippets pin down the exact behavior, as fixtures?
- Which features, tags, and edge cases get a sample that shows they work in cspell?

## Customizing plugins, and shared APIs

- **Identity:** what does the user hold? Does customizing it change the original?
- **Order and conflicts:** when two things claim the same name or file type, which one is used? Can the user see that?
- **Errors:** which mistakes are reported, when, and how does the message reach the user? A JavaScript config gets no
  type errors.
- **Public or internal:** which exports can people rely on?
- **Moving over:** can the new version sit next to the old one? Who uses it first, and what happens to the old one?

## Before it's merged

- Is it a new capability or a fix, and is it breaking? See
  [Commits & pull requests](../CONTRIBUTING.md#commits--pull-requests).
- Is any name still a placeholder?
- Is a new package published?
- Which READMEs, guides, and samples change?
