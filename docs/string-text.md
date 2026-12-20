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
- **A broken escape is still an escape.** People check code while they are typing it, so broken strings are normal
  input. See [Broken escapes](#broken-escapes).
- **The `map` leads back to the source**, so an issue is reported at the right place in the file.

How a string should be decoded is a fact to look up in the language's reference, not a design choice.

## Broken escapes

A broken escape is one that the language rejects, such as `\x4` in Go, which needs two digits. Don't send it to cspell
as if it were text, and don't give up on the rest of the string. Replace the broken part with U+FFFD, and decode
everything around it as usual.

| What is wrong                        | Replace                  | Source in Go | `text`     |
| ------------------------------------ | ------------------------ | ------------ | ---------- |
| Too few digits, or a value too large | the escape               | `"\x4 word"` | `� word`   |
| An unknown letter, or no digits      | only the backslash (`\`) | `"C:\users"` | `C:�users` |

In the second case, the letters after the backslash are most likely part of a word, so they stay.

An escape isn't broken when the language says what it means. Python keeps the backslash in `"\question"`, and JavaScript
drops it, so `text` is `\question` in Python and `question` in JavaScript.

<!-- cspell:ignore tudes -->
