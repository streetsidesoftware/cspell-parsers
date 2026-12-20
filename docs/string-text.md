# What a parser sends for a string

A string's `text` is the result of the string: what the program holds or shows when it runs. It isn't how the string is
written in the source code.

People want their spelling checked in what ends up on the screen. Escapes are only the format that a programming
language needs to express a string, so the parser decodes them before cspell sees the text.

| Language | Source                | `text`        |
| -------- | --------------------- | ------------- |
| C#       | `@"say ""hello"""`    | `say "hello"` |
| Python   | `'it\'s a caf\u00e9'` | `it's a café` |
| Go       | `"\xc3\xa9tudes"`     | `études`      |
| Rust     | `r"C:\new"`           | `C:\new`      |

## Rules

- **The language decides.** Decode a string by the rules of its own language, not by what another parser does. The same
  escape can mean different things: `"\xc3\xa9"` is `é` in Go and `Ã©` in JavaScript.
- **A kind of string without escapes stays as written**, such as a raw string.
- **The language says what is a byte.** The sign has to be clear: the `b` prefix in Python, or the language's own
  definition of `\xc3` as a byte, as in Go. Never guess it from the escapes. In Python, `'caf\xc3\xa9'` is `cafÃ©`,
  because without the prefix each escape is a character.
- **Bytes are decoded together, as UTF-8.** Where the language says that an escape such as `\xc3` stands for a byte, it
  isn't a character by itself. Join it with the bytes next to it, then decode them: `b'caf\xc3\xa9'` is `café`.
- **The text is always valid Unicode.** Use U+FFFD, the replacement character, for anything that isn't a valid
  character, such as half of a surrogate pair.
- **The `map` leads back to the source**, so an issue is reported at the right place in the file.

How a string should be decoded is a fact to look up in the language's reference, not a design choice.

<!-- cspell:ignore tudes -->
