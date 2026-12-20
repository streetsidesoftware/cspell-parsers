# Designing a feature

A design helps you think a feature through before you build it. It says what you want to accomplish, why, and which
decisions were made along the way, each with its reason. It's for whoever builds the feature, whoever reviews it, and
anyone who later wonders why it's shaped the way it is.

The code is the source of truth for how a feature behaves. A design isn't a contract: when building or using the feature
shows a better answer, change the design.

This guide is advice, and each piece of it comes with a reason. When the reason doesn't hold for your feature, do what
works better.

## When to write one

A design is never required. It's worth writing when a feature has more than one reasonable answer, especially when the
choice is hard to undo once it's released:

- a parser's name, the file types it supports, or its tags, since people use these in their cspell config;
- how people customize a plugin;
- what a parser emits, or what's checked by default;
- the API of a published package;
- a new package, or a new dependency in a published one.

Bug fixes, refactors, dependency updates, and changes that are already fully specified don't need one.

## Where it lives

A design has its own folder, `docs/designs/<feature>/`, named by a short kebab-case slug such as `markdown-parser`.

The exception is a package that will move to another repository. Its design lives in that package's `docs/design/`
folder, so it moves along with the package.

The folder holds:

- **`README.md`:** the design.
- **`working-notes.md`:** what's left to do, the approaches explored, open questions, and details tied to the code. See
  [Working notes](#working-notes).
- **A file for a part** that can be read on its own, when the design gets long. The `README.md` links to it.

Add each design to the list in [`docs/designs/README.md`](./designs/README.md), wherever it lives, so people can find
it.

A file format, or anything else that people look up on its own, gets its own file, in the docs of the package that
implements it. That file says what something means now, while the design says why it's that way. For example,
[the caret file format](https://github.com/streetsidesoftware/toolbox/blob/main/packages/caret-annotations/docs/format.md)
sits apart from
[its design](https://github.com/streetsidesoftware/toolbox/blob/main/packages/caret-annotations/docs/design/README.md).

## The design

```markdown
# <Feature>

## What

<What we want to accomplish, in a line or two. Once it's agreed, what the feature is and its main parts, with an example
of what people write or see.>

## Why

<The problem, who has it, and what they can't do today.>

## Decisions

<The decisions the whole feature rests on, each with its reason.>

## <Part>

<One section per part, with its decisions and their reasons.>
```

The what comes first, because a reason is hard to follow when you don't know yet what it's for.

What goes in:

- **Decisions and reasons.** A decision without a reason can't be weighed again later.
- **What's out of scope,** when a reader would otherwise expect it.
- **"For now",** when that's what a choice is. Otherwise, a later reader takes it as a lasting rule.
- **An idea that wasn't chosen,** only when it's a lesson that saves the next person from repeating it.

What stays out:

- **Names from the code,** unless users see them, such as a tag or an export. They change with the code, and the design
  would have to follow.
- **How the code works.** The code already says it.

Add a new term that's used across the repo to the [glossary](./glossary.md).

## Working notes

The working notes keep the details out of the design, and let the next person or session pick up where the last one
stopped. They change often, so keep them short and current.

```markdown
# <Feature>: working notes

Working notes for [the design](./README.md). The code is the source of truth.

## To do

- [ ] <What's left to design or build.>

## Approaches

- <An approach, and why it was or wasn't chosen.>

## Open questions

- <A question to settle later, or a detail parked until its part comes up.>

## Changes to make in the design

- <What building the feature showed, and which decision it affects.>

## Notes

<Names, small defaults, edge cases, and findings, grouped by part.>
```

## How to design

Work from the outline to the details. The outline is what the feature is, its parts, and the decisions it rests on. A
detail settled while the outline is still moving often has to be settled again.

No answer is final until the whole design is agreed. A later part can change an earlier answer, and people answer more
freely when they know they can come back to it.

### 1. Say what and why

Write down what you want to accomplish in a line or two, then ask why. Who has the problem, and what goes wrong for them
today? If the "what" is already a solution, such as "we need an option", keep asking why until you reach the need behind
it. The answer can change the "what".

Check what the feature belongs to as well. Something that starts as a piece of one parser can turn out to be useful on
its own, and then it's a different design.

### 2. Explore approaches

Look at the approaches that could work, before choosing one. The [design questions](./design-questions.md) help to
compare them.

- **Show what people would write or see** for each approach, such as a cspell config. That's easier to judge than a
  description.
- **Show each approach at its best.** An approach described only by its drawbacks isn't a real choice.
- **Include one in the middle.** The best answer often lies between two extremes.
- **Consider doing nothing, or not now.** Both are good outcomes. A feature that isn't built has nothing to maintain, and
  waiting often shows what's really needed.
- **Write the approaches down** in the working notes, with why each was or wasn't chosen. The design stays readable, and
  reviewers and later sessions can see what the choice was made between.
- **Check the facts first.** Try out how cspell or a library behaves when an option depends on it.

### 3. Agree on the outline

Choose an approach, and write the What, the Why, and the Decisions. Read them as one piece with whoever reviews the
design. Start on the details once you agree on them.

### 4. Work through the parts

Take one part at a time, exploring before deciding.

- **Spend time on what's hard to undo,** such as a name people will use. Choose a sensible default for the rest, and
  write it in the working notes.
- **Settle how something works before its default.** A default is hard to judge when it isn't clear yet what it's a
  default for.
- **Offer a default and an option** when no choice is right for everyone.
- **Design only the feature itself.** What people do with it in their own projects, such as where they keep the files it
  makes, is up to them.

When a detail shows that the outline is wrong, go back to step 2 or 3, and then look again at the details that depend on
it.

### 5. Read it as a whole

Read the design from start to finish. Better still, ask someone who's new to the feature to read it. They should be able
to say what was decided, why, and how it fits together.

### Examples while designing

An example can easily seem to settle more than the question it belongs to.

- Show only what's agreed, plus the one thing in question, and say which part is new.
- Say so when a name is a placeholder.
- Generate an example with a script when its columns or output have to be exact. They're easy to get wrong by hand.

## Pull requests

A small feature can have its design and code in one pull request. For a larger one, the design and the code often move
at their own pace, so let them have their own.

A pull request with only a design is a `docs:` one. Open it as a draft early on, so reviewers can read the design as one
document while it grows.

## Larger features

A feature that takes several pull requests goes better when one person or Claude Code session owns the design. Whoever
tries to do everything at once does each part less well than someone with a single focus.

- **The owner of the design** keeps it whole, and coordinates with whoever writes the code. The owner doesn't write the
  code.
- **Whoever writes the code** works on one piece, and passes findings about the design back through the working notes.
- **A part that needs a focus of its own,** such as a file format, can be designed separately. The owner makes sure it
  still fits the rest.

## While building

Hold off on editing the design while you build. Small edits made along the way are written to fit the code at hand, and
the document stops reading as a whole.

- Write what you find under "Changes to make in the design" in the working notes.
- If a finding goes against a decision, raise it right away with whoever decided it. Otherwise, more code gets built on
  a decision that may change.
- Update the design in one go, at a natural pause or when the feature is done. Read it from start to finish, work in
  everything on the list, and clear the list.

An edge case or a small default rarely changes a decision. It goes in the code and its tests.

## When the feature is done

- Work the last changes into the design, and read it as a whole once more.
- Go through the [questions to answer before it's merged](./design-questions.md#before-its-merged), such as whether it's
  breaking and which docs change.
- Settle or drop each open question. Open an issue for a real problem that someone would act on.
- Move anything in the working notes that's still worth knowing to the design, a code comment, or a doc. Then delete the
  notes. Nobody keeps them current anymore, and old notes are easily mistaken for how the code works.

After that, update the design only when a decision or its reason changes, not each time the code does. Rewrite the
decision in place. For a larger change, start new working notes.

## Keep security details out

Designs, working notes, and pull requests are public as soon as they're pushed. Leave out anything that could help an
attacker, such as a vulnerability that isn't fixed yet, or a weakness in the release process. Report those privately, as
[`SECURITY.md`](../SECURITY.md) describes.
