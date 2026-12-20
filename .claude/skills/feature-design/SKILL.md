---
name: feature-design
description: 'Design a feature for this repo with the user, and write it down as a design document: what we want to accomplish, why, and the decisions with their reasons. Use when the user wants to design, plan, or think through a feature or an API change, asks for a design doc, or wants to continue or change an existing design. When a request has more than one reasonable answer that would be hard to undo, suggest a design in one line and let the user decide. For a new parser package, use new-parser-plugin. Not for bug fixes, refactors, or changes that are already fully specified.'
---

# feature-design

Works a design out with the user. The goal is a well-designed feature, not the document.

Read `docs/feature-design.md` first. It holds the process and the templates. `docs/design-questions.md` holds the
questions that come up in this repo. This skill adds only how to run the process with a user.

## 1. Find earlier work

Look for an existing design in `docs/designs/README.md`, and for open pull requests, branches, and worktrees for the same
feature. Another session may have started it. When there is one, read the design and its working notes, and continue from
there.

## 2. Start the design

- Agree with the user on what they want to accomplish, and why, before discussing solutions.
- Work in a worktree of its own, on a new branch from the latest `main`, so the user's checkout stays clean.
- Once the what and the why are written down, open a draft pull request. The user can then read the design as one
  document, not in pieces in the chat.

## 3. Talk it through

- **Discuss before offering options.** Share what you found, and let the user react.
- **Ask one question at a time,** about one decision.
- **Give real options.** Show what a user would write or see for each one. Put your recommendation first, with the
  reason, and describe the others just as fairly.
- **Check the facts first,** in the code or by trying it, and bring what you found to the question.
- **Say what's new in an example.** Otherwise, agreeing to the example seems to agree to all of it.
- **Let the user defer.** Put the question under "Open questions" in the working notes, and bring it back with its part.
- **Don't ask about small details.** When a detail is easy to change later, choose a sensible default, write it in the
  working notes, and tell the user.
- **Confirm a standing rule.** A remark made in passing can apply beyond this feature. Ask if it does, and where it
  should be written down.

Write each decision down when it's made, then commit and push it. Nothing is lost when the session ends, and the draft
pull request shows the user the current design.

## 4. Get a yes on the outline

Before starting on the details, ask the user to agree on the outline: the what, the why, the parts, and the main
decisions.

## 5. Keep a larger feature focused

When the code takes several pull requests, this session keeps the design and coordinates, and other sessions write the
code. A part with a focus of its own, such as a file format, can get its own session too. Suggest the split, and let the
user decide.

## 6. Check the finished design

Give the design to a subagent that knows nothing else about the feature, and that doesn't read the code. Ask it what was
decided, why, and what it had to guess. Fix what's unclear, and bring missing decisions to the user.

## Not this skill

When there turns out to be only one reasonable answer, say so and stop. The change doesn't need a design.
