# What a parser sends for a string

A string's `text` is the result of the string: what the program holds or shows when it runs. It isn't how the string is
written in the source code.

People want their spelling checked in what ends up on the screen. Escapes are only the format that a programming
language needs to express a string, so the parser decodes them before cspell sees the text.

| Language | Source                | `text`        | Tag                  |
| -------- | --------------------- | ------------- | -------------------- |
| C#       | `@"say ""hello"""`    | `say "hello"` | `string.verbatim`    |
| Python   | `'it\'s a caf\u00e9'` | `it's a café` | `string.singleQuote` |
| Go       | `"\xc3\xa9tudes"`     | `études`      | `string.doubleQuote` |
| Rust     | `r"C:\new"`           | `C:\new`      | `string.raw`         |
| Rust     | `b"caf\xc3\xa9"`      | `café`        | `string.byte`        |

The table shows the most specific tag. Each string also has the more general tag `string`.

## Rules

- **The language decides.** Decode a string by the rules of its own language, not by what another parser does. The same
  escape can mean different things: `"\xc3\xa9"` is `é` in Go and `Ã©` in JavaScript.
- **A kind of string without escapes stays as written**, such as a raw string.
- **The language says what is a byte.** In Python, `\xc3` is a byte in `b'caf\xc3\xa9'` and a character in
  `'caf\xc3\xa9'`, so the second one is `cafÃ©`.
- **Bytes are decoded together, as UTF-8.** Where the language says that an escape such as `\xc3` stands for a byte, it
  isn't a character by itself. Join it with the bytes next to it, then decode them: `b'caf\xc3\xa9'` is `café`.
- **A byte string has a `byte` tag**, so it's clear that the text comes from bytes. It's a string that the language
  itself defines as a byte string, such as `b"..."` in Rust and Python. In the tag, `byte` goes after the quote style,
  if the language tags that: `string.singleQuote.byte` for `b'...'` in Python, `string.byte` in Rust.
- **The text is always valid Unicode.** Use U+FFFD, the replacement character, for anything that isn't a valid
  character, such as half of a surrogate pair.
- **A broken escape is still an escape.** Use U+FFFD for the broken part, and decode the rest as usual. See
  [Broken escapes](#broken-escapes).
- **The `map` leads back to the source**, so an issue is reported at the right place in the file.

What a valid escape means is a fact to look up in the language's reference, not a design choice.

## Broken escapes

A broken escape is one that the language rejects, such as `\x4` in Go, which needs two digits. People check code while
they are typing it, so broken escapes are normal input. Don't send one to cspell as if it were text, and don't give up
on the rest of the string.

| What is wrong                                                               | Replace with U+FFFD      | Source in Go | `text`     |
| --------------------------------------------------------------------------- | ------------------------ | ------------ | ---------- |
| Too few digits, digits without a closing `}`, or a value that isn't allowed | the escape               | `"\x4 word"` | `� word`   |
| An unknown character after the backslash, no digits, or an incomplete name  | only the backslash (`\`) | `"C:\users"` | `C:�users` |

In the second case, what follows the backslash is most likely part of a word, so it stays.

In the first case, the start of a word can be lost when its letters are also hex digits. In `"C:\ubuntu"`, the escape is
`\ub`, so `text` is `C:�untu`.

An escape isn't broken when the language says what it means. Python keeps the backslash in `"\question"`, and JavaScript
drops it, so `text` is `\question` in Python and `question` in JavaScript.

A character name that the parser doesn't know, such as `\N{GRINNING FACE}` in Python, stays as written. Parsers only know
common names, so they can't tell whether the language would reject the name. Keeping it also shows a reader why it wasn't
decoded.

<!-- cspell:ignore tudes untu -->
