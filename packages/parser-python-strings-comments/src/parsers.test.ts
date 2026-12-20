// cspell:ignore dotless numbr pple sepa stanbul tsadi tudes
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { ParsedText } from '@cspell/cspell-types';
import { describe, expect, it } from 'vitest';

import { parse, parsers } from './parsers.ts';

const fixturesDir = join(import.meta.dirname, '../fixtures/python');

const [parser] = parsers;

function readFixture(name: string): string {
  return readFileSync(join(fixturesDir, name), 'utf8');
}

function parseFixture(name: string): ParsedText[] {
  const content = readFixture(name);
  return [...parser.parse(content, `fixtures/python/${name}`).parsedTexts];
}

function byText(parsedTexts: ParsedText[], text: string): ParsedText | undefined {
  return parsedTexts.find((p) => p.text === text);
}

/**
 * The interpolated fragments whose range falls within the single line of `content` that starts with
 * `needle` - a fragment's own `rawText`/`text` is just that fragment's slice, not the whole f-string literal
 * it came from, so fragments belonging to one literal can't be found by matching against `rawText` directly.
 */
function fragmentsOnLine(parsedTexts: ParsedText[], content: string, needle: string): ParsedText[] {
  const start = content.indexOf(needle);
  const newlineIndex = content.indexOf('\n', start);
  const end = newlineIndex === -1 ? content.length : newlineIndex;
  return parsedTexts.filter((p) => p.tags?.['string.interpolated'] && p.range[0] >= start && p.range[1] <= end);
}

describe('python-strings-comments parser', () => {
  it('preserves the filename and full content on the result', () => {
    const content = readFixture('comments-and-strings.py');
    const result = parser.parse(content, 'fixtures/python/comments-and-strings.py');

    expect(result.filename).toBe('fixtures/python/comments-and-strings.py');
    expect(result.content).toBe(content);
  });

  describe('comments-and-strings.py', () => {
    const content = readFixture('comments-and-strings.py');
    const parsedTexts = parseFixture('comments-and-strings.py');

    it('extracts a line comment and tags it', () => {
      const comment = parsedTexts[0];
      expect(comment?.text).toBe('running total');
      expect(comment?.tags).toEqual({ comment: true, 'comment.line': true });
      expect(comment?.range).toEqual([content.indexOf('#'), content.indexOf('#') + '# running total'.length]);
    });

    it('extracts a trailing line comment after code', () => {
      const comment = byText(parsedTexts, 'trailing note');
      expect(comment?.rawText).toBe('# trailing note');
      expect(comment?.tags).toEqual({ comment: true, 'comment.line': true });
    });

    it('keeps the rest of a comment even when it contains quote characters', () => {
      const comment = byText(parsedTexts, "not a real string: 'still just a comment'");
      expect(comment?.tags).toEqual({ comment: true, 'comment.line': true });
    });

    it('does not treat a "#" inside a real string as the start of a comment', () => {
      const str = byText(parsedTexts, 'a # b');
      expect(str?.rawText).toBe('"a # b"');
      expect(str?.tags).toEqual({ string: true, 'string.doubleQuote': true });
    });

    it('tags a triple-quoted string as string.tripleQuote without detecting it as a docstring', () => {
      // Per README's "Known limitations": this parser never treats a triple-quoted string differently
      // based on whether it's the first statement in a module/class/function body - it always gets the
      // same string.tripleQuote tag, regardless of position.
      const str = byText(parsedTexts, 'Adds two numbers together.');
      expect(str?.rawText).toBe('"""Adds two numbers together."""');
      expect(str?.tags).toEqual({ string: true, 'string.tripleQuote': true });
    });

    it('extracts a double-quoted string', () => {
      const str = byText(parsedTexts, 'see http://example.com');
      expect(str?.rawText).toBe('"see http://example.com"');
      expect(str?.tags).toEqual({ string: true, 'string.doubleQuote': true });
    });

    it('tags a single-quoted string as string.singleQuote', () => {
      const str = byText(parsedTexts, 'A');
      expect(str?.tags).toEqual({ string: true, 'string.singleQuote': true });
    });

    it('treats a backslash-escaped quote as staying inside the string', () => {
      const str = byText(parsedTexts, 'she said "hi" then left');
      expect(str).toBeDefined();
      expect(str?.tags).toEqual({ string: true, 'string.doubleQuote': true });
    });

    it('lets a triple-quoted string span multiple literal lines', () => {
      const str = byText(parsedTexts, '\nfirst line\nsecond line\n');
      expect(str?.rawText).toBe('"""\nfirst line\nsecond line\n"""');
      expect(str?.tags).toEqual({ string: true, 'string.tripleQuote': true });
    });
  });

  describe('f-strings.py', () => {
    const content = readFixture('f-strings.py');
    const parsedTexts = parseFixture('f-strings.py');

    it('splits a simple f-string into fragments around its one hole', () => {
      const fragments = fragmentsOnLine(parsedTexts, content, 'greeting =');
      expect(fragments.map((f) => f.text)).toEqual(['Hello, ', '!']);
      expect(fragments[0]?.tags).toEqual({ string: true, 'string.doubleQuote': true, 'string.interpolated': true });
    });

    it('splits an f-string with two holes into three fragments, dropping the empty edges', () => {
      const fragments = fragmentsOnLine(parsedTexts, content, 'report =');
      // The leading fragment (before the first hole) is empty and so isn't emitted at all.
      expect(fragments.map((f) => f.text)).toEqual([' of ', ' done']);
    });

    it('reads {{ and }} as single braces, not holes', () => {
      const fragments = fragmentsOnLine(parsedTexts, content, 'literal_braces =');
      expect(fragments.map((f) => f.text)).toEqual(['{not a hole} but ', ' is']);
    });

    it('recurses into a hole to find a nested function call, without emitting the call itself', () => {
      const fragments = fragmentsOnLine(parsedTexts, content, 'nested_call =');
      expect(fragments.map((f) => f.text)).toEqual(['Value: ']);
      expect(parsedTexts.some((p) => p.text.includes('compute'))).toBe(false);
    });

    it('recurses into a hole to find a real comment nested inside it', () => {
      const comment = byText(parsedTexts, 'the value');
      expect(comment?.tags).toEqual({ comment: true, 'comment.line': true });
    });

    it('recurses into a hole to find a real string literal nested inside it', () => {
      const str = byText(parsedTexts, 'nested');
      expect(str?.tags).toEqual({ string: true, 'string.singleQuote': true });
    });

    it('splits a triple-quoted f-string into fragments the same way, including a literal {{...}} run', () => {
      const fragments = parsedTexts.filter((p) => p.tags?.['string.interpolated'] && p.tags?.['string.tripleQuote']);
      expect(fragments.map((f) => f.text)).toEqual(['\nMulti-line: ', '\nBraces: {literal}\n']);
      expect(fragments[0]?.tags).toEqual({
        string: true,
        'string.tripleQuote': true,
        'string.interpolated': true,
      });
    });
  });

  describe('f-string-format-specs.py', () => {
    const content = readFixture('f-string-format-specs.py');
    const parsedTexts = parseFixture('f-string-format-specs.py');

    it.each`
      line                     | expected
      ${'hexadecimal ='}       | ${[' hex']}
      ${'conversion ='}        | ${[' converted']}
      ${'nested_width ='}      | ${[' nested width']}
      ${'nested_alternate ='}  | ${[' nested alternate']}
      ${'nested_string ='}     | ${[' nested string']}
      ${'quote_in_triple ='}   | ${[' quoted']}
      ${'escaped_quote ='}     | ${[' escaped']}
      ${'walrus_lookalike ='}  | ${[' equals']}
      ${'slice_then_spec ='}   | ${[' slice spec']}
      ${'dict_then_spec ='}    | ${[' dict spec']}
      ${'lambda_then_spec ='}  | ${[' lambda spec']}
      ${':#x} after the comm'} | ${[' after the comment']}
    `('emits only the text around the hole: $line', ({ line, expected }) => {
      expect(fragmentsOnLine(parsedTexts, content, line).map((f) => f.text)).toEqual(expected);
    });

    it('keeps the lines after a format spec in a triple-quoted f-string', () => {
      expect(byText(parsedTexts, ' line\nsecond line\n')?.tags).toHaveProperty('string.interpolated');
      expect(byText(parsedTexts, 'after triple')?.tags).toEqual({ string: true, 'string.doubleQuote': true });
    });

    it('finds only the real comments', () => {
      const comments = parsedTexts.filter((p) => p.tags?.comment).map((p) => p.text);
      expect(comments).toEqual([
        'note',
        'These colons don\'t start a format spec, so each "#" after them starts a real comment.',
        'slice comment',
        'dict comment',
        'string comment',
        'lambda comment',
        'before the spec',
        'the end',
      ]);
    });
  });

  describe('malformed format specs', () => {
    it.each`
      content                         | expected
      ${'f"{v:#x" + "next"  # note'}  | ${['next', 'note']}
      ${'f"{v:{w" + "next"  # note'}  | ${[' + ', '  # note']}
      ${'f"{v:{w:#" + "next"  # n'}   | ${['next', 'n']}
      ${'f"{foo(v} a" + "next"  # n'} | ${[' a', 'next', 'n']}
      ${'f"{v):#x} a" + "next"  # n'} | ${[' a', 'next', 'n']}
      ${'f"{v:\\{w}} a" + "next"'}    | ${[' a', 'next']}
      ${'f"{v:#x'}                    | ${[]}
      ${'f"{v:'}                      | ${[]}
      ${'f"{v:\\'}                    | ${[]}
      ${'f"{v:{'}                     | ${[]}
      ${'f"{v:{w}'}                   | ${[]}
      ${'f"{:}} a"'}                  | ${['} a']}
    `('$content', ({ content, expected }) => {
      const parsedTexts = [...parser.parse(content, 'file.py').parsedTexts];
      expect(parsedTexts.map((p) => p.text)).toEqual(expected);
    });

    it.each`
      content                                                        | expected
      ${'f"{v:>10\nname = "next"  # note\nmore = "more"  # note2\n'} | ${['next', 'note', 'more', 'note2']}
      ${'f"{v:>10\r\nname = "next"  # note'}                         | ${['next', 'note']}
      ${'f"{v:>10\nif name:\n  name: str = "next"  # note\n'}        | ${['next', 'note']}
      ${'f"{v:>10\n} a"  # n'}                                       | ${[' a', 'n']}
      ${'f"""{v:#x\n#} a"""  # n'}                                   | ${[' a', 'n']}
      ${'f"{v:\\\n#x} a"  # n'}                                      | ${[' a', 'n']}
      ${'f"{v:\\\r\n#x} a"  # n'}                                    | ${[' a', 'n']}
    `('ends a spec at a line break, unless triple-quoted or escaped: $content', ({ content, expected }) => {
      const parsedTexts = [...parser.parse(content, 'file.py').parsedTexts];
      expect(parsedTexts.map((p) => p.text)).toEqual(expected);
    });

    it('parses a long file after an unterminated spec', () => {
      const content = 'f"{v:>10\n' + 'if name:\n'.repeat(20_000) + '# end';
      const parsedTexts = [...parser.parse(content, 'file.py').parsedTexts];
      expect(parsedTexts.map((p) => p.text)).toEqual(['end']);
    });

    it('keeps every range within the content, in order, for any truncated fixture', () => {
      const content = readFixture('f-string-format-specs.py');
      for (let end = 0; end <= content.length; end++) {
        let last = 0;
        for (const { range } of parse(content.slice(0, end), 'file.py').parsedTexts) {
          expect(range[0]).toBeGreaterThanOrEqual(last);
          expect(range[1]).toBeGreaterThanOrEqual(range[0]);
          last = range[1];
        }
        expect(last).toBeLessThanOrEqual(end);
      }
    });
  });

  describe('escapes', () => {
    function textsOf(content: string): string[] {
      return [...parser.parse(content, 'file.py').parsedTexts].map((p) => p.text);
    }

    it.each([
      [String.raw`"\\ \' \""`, `\\ ' "`],
      [String.raw`"\a\b\f\n\r\t\v"`, '\x07\b\f\n\r\t\v'],
      [String.raw`"\101 \0 \18 \0123 \777 \501"`, 'A \0 \x018 \n3 \u01ff \u0141'],
      [String.raw`"\x41 \u00e9 \U0001f600"`, 'A \u00e9 \u{1f600}'],
      [String.raw`"caf\xc3\xa9"`, 'caf\u00c3\u00a9'],
      [String.raw`u"caf\u00e9"`, 'caf\u00e9'],
      [String.raw`"\ud83d\ude00"`, '\ufffd\ufffd'],
      ['"sepa\\\nrated"', 'separated'],
      ['"sepa\\\r\nrated"', 'separated'],
      ['"sepa\\\rrated"', 'separated'],
      [String.raw`"""a\"""b"""`, 'a"""b'],
    ])('decodes %s', (content, expected) => {
      expect(textsOf(content)).toEqual([expected]);
    });

    it.each([String.raw`\q \8 \. \{`, String.raw`\N{GRINNING FACE} \N{NO SUCH NAME}`, '{{literal}}', '\\\u{1f600}'])(
      'keeps %s as written',
      (text) => {
        expect(textsOf(`"${text}"`)).toEqual([text]);
      },
    );

    it.each([
      [String.raw`"caf\N{LATIN SMALL LETTER E WITH ACUTE}"`, 'caf\u00e9'],
      [String.raw`"caf\N{latin small letter e with acute}"`, 'caf\u00e9'],
      [String.raw`"\N{LATIN CAPITAL LETTER I WITH DOT ABOVE}stanbul"`, '\u0130stanbul'],
      [String.raw`"\N{latin small letter dotless i}"`, '\u0131'],
      [String.raw`"\N{BULLET} \N{HEBREW LETTER TSADI}"`, '\u2022 \u05e6'],
    ])('decodes the named character in %s', (content, expected) => {
      expect(textsOf(content)).toEqual([expected]);
    });

    it.each([
      [String.raw`"a \x4 word"`, 'a \ufffd word'],
      [String.raw`"a \u12 \u00e word"`, 'a \ufffd \ufffd word'],
      [String.raw`"\U0001f60 \U00110000"`, '\ufffd \ufffd'],
      [String.raw`"\x4g \xZ \x"`, '\ufffdg \ufffdxZ \ufffdx'],
      [String.raw`"C:\users C:\Users"`, 'C:\ufffdusers C:\ufffdUsers'],
      [String.raw`"\u{zz} \Nope \N{} \N"`, '\ufffdu{zz} \ufffdNope \ufffdN{} \ufffdN'],
      [String.raw`"\x4 caf\u00e9"`, '\ufffd caf\u00e9'],
      [String.raw`f"\x4 C:\users"`, '\ufffd C:\ufffdusers'],
      [String.raw`b"\x4 \xZ \xc3\xa9"`, '\ufffd \ufffdxZ \u00e9'],
      [String.raw`b"\xc3\x4"`, '\ufffd\ufffd'],
      [String.raw`b"\u12 C:\users \Nope"`, String.raw`\u12 C:\users \Nope`],
      [String.raw`r"\x4 C:\users"`, String.raw`\x4 C:\users`],
    ])('replaces the broken escapes in %s', (content, expected) => {
      expect(textsOf(content)).toEqual([expected]);
    });

    it.each([
      [String.raw`b"caf\xc3\xa9"`, 'caf\u00e9'],
      [String.raw`b"caf\303\251 \703\651"`, 'caf\u00e9 \u00e9'],
      [String.raw`B'\xc3\xa9tudes'`, '\u00e9tudes'],
      [String.raw`b"\xe2\x82\xac\xf0\x9f\x98\x80"`, '\u20ac\u{1f600}'],
      ['b"\\xc3\\\n\\xa9"', '\u00e9'],
      [String.raw`b"\xef\xbb\xbfword"`, '\ufeffword'],
      [String.raw`b"caf\xc3 word"`, 'caf\ufffd word'],
      [String.raw`b"\xe2\x82word"`, '\ufffd\ufffdword'],
      [String.raw`b"\xc3\xc3\xa9 \xa9"`, '\ufffd\u00e9 \ufffd'],
      [String.raw`b"\x41 \101 \n"`, 'A A \n'],
      [String.raw`b"\501pple \400"`, 'Apple \0'],
      [String.raw`b"\u00e9 \U0001f600 \N{BULLET}"`, String.raw`\u00e9 \U0001f600 \N{BULLET}`],
    ])('decodes the bytes of %s together', (content, expected) => {
      expect(textsOf(content)).toEqual([expected]);
    });

    it.each([String.raw`r"caf\u00e9 {{x}}"`, String.raw`rb"caf\xc3\xa9"`])(
      'keeps the raw string %s as written',
      (content) => {
        expect(textsOf(content)).toEqual([content.slice(content.indexOf('"') + 1, -1)]);
      },
    );

    it.each([
      [String.raw`f"{{caf\u00e9}} {v}"`, ['{caf\u00e9} ']],
      [String.raw`f"\{v} a"`, ['\\', ' a']],
      [String.raw`f"\\{v} a"`, ['\\', ' a']],
      [String.raw`f"\{{v}} a"`, ['\\{v} a']],
      [String.raw`f"\N{BULLET} a {v}"`, ['\u2022 a ']],
      [String.raw`f"{{\N{BULLET}}} a"`, ['{\u2022} a']],
      [String.raw`rf"\N{v} a"`, [String.raw`\N`, ' a']],
      [String.raw`rf"\{v} a"`, ['\\', ' a']],
      [String.raw`rf"\d{{3}} \u00e9"`, [String.raw`\d{3} \u00e9`]],
    ])('decodes the f-string %s', (content, expected) => {
      expect(textsOf(content)).toEqual(expected);
    });

    it('finds the comment after an f-string that ends in a backslash and a hole', () => {
      expect(textsOf(String.raw`f'{v}\{{ z'  # end`)).toEqual([String.raw`\{ z`, 'end']);
    });

    it('maps each decoded piece back to its source', () => {
      const content = String.raw`b"a\xc3\xa9b\n"`;
      const [string] = parse(content, 'file.py').parsedTexts;
      expect(string).toEqual({
        text: 'a\u00e9b\n',
        rawText: content,
        map: [2, 0, 1, 1, 8, 1, 1, 1, 2, 1, 1, 0],
        range: [0, content.length],
        tags: { string: true, 'string.doubleQuote': true },
      });
    });
  });

  describe('raw-strings.py', () => {
    const content = readFixture('raw-strings.py');
    const parsedTexts = parseFixture('raw-strings.py');

    it('tags a plain r-prefixed string as string.raw, keeping backslashes literal', () => {
      const str = byText(parsedTexts, 'C:\\Users\\test');
      expect(str?.rawText).toBe('r"C:\\Users\\test"');
      expect(str?.tags).toEqual({ string: true, 'string.doubleQuote': true, 'string.raw': true });
    });

    it('tags a single-quoted raw string the same way', () => {
      const str = byText(parsedTexts, 'no escapes here \\n stays literal');
      expect(str?.tags).toEqual({ string: true, 'string.singleQuote': true, 'string.raw': true });
    });

    it('still boundary-skips a backslash-quote in a raw string, so it does not end the string early', () => {
      // r"a\"b" - the \" must NOT close the string (Python's own tokenizer treats \<char> as a
      // boundary-skip unit for every string form when finding the end, even in a raw string, which
      // doesn't interpret the escape semantically) - the real close is the final " after "b".
      const str = byText(parsedTexts, 'a\\"b');
      expect(str).toBeDefined();
      expect(str?.rawText).toBe('r"a\\"b"');
      expect(str?.tags).toEqual({ string: true, 'string.doubleQuote': true, 'string.raw': true });
    });

    it('tags a plain b-prefixed (bytes) string the same as an ordinary string of the same quote length', () => {
      const str = byText(parsedTexts, 'raw bytes example');
      expect(str?.tags).toEqual({ string: true, 'string.doubleQuote': true });
    });

    it('tags rb and br the same way regardless of letter order', () => {
      expect(byText(parsedTexts, '\\x00\\x01')?.tags).toEqual({
        string: true,
        'string.doubleQuote': true,
        'string.raw': true,
      });
      expect(byText(parsedTexts, '\\x02\\x03')?.tags).toEqual({
        string: true,
        'string.doubleQuote': true,
        'string.raw': true,
      });
    });

    it('tags rf and fr as both raw and interpolated, regardless of letter order', () => {
      const rf = fragmentsOnLine(parsedTexts, content, 'raw_f_string_rf =');
      const fr = fragmentsOnLine(parsedTexts, content, 'raw_f_string_fr =');
      expect(rf.map((f) => f.text)).toEqual(['path: ']);
      expect(fr.map((f) => f.text)).toEqual(['path: ']);
      expect(rf[0]?.tags).toEqual({
        string: true,
        'string.doubleQuote': true,
        'string.raw': true,
        'string.interpolated': true,
      });
      expect(fr[0]?.tags).toEqual(rf[0]?.tags);
    });

    it('does not mistake a prefix-like substring in the middle of a longer identifier for a real prefix', () => {
      // "numbr" ends in "br" (a valid 2-letter prefix), directly followed by a quote - but "br" isn't at
      // a word boundary here (it's the tail of a longer identifier), so detectStringPrefix must reject it
      // and fall back to treating the quote as an ordinary, unprefixed string.
      const str = byText(parsedTexts, 'not a prefix - numbr ends in br, but br is mid-identifier here');
      expect(str?.rawText).toBe('"not a prefix - numbr ends in br, but br is mid-identifier here"');
      expect(str?.tags).toEqual({ string: true, 'string.doubleQuote': true });
    });
  });

  describe('unterminated.py', () => {
    const content = readFixture('unterminated.py');
    const parsedTexts = parseFixture('unterminated.py');

    it('extracts the properly closed string first', () => {
      const str = byText(parsedTexts, 'this one is fine');
      expect(str?.tags).toEqual({ string: true, 'string.doubleQuote': true });
    });

    it('extends an unterminated triple-quoted string to the end of the file', () => {
      const str = parsedTexts.find((p) => p.tags?.['string.tripleQuote']);
      expect(str?.text).toBe('this triple-quoted string\nnever gets closed before the end of the file\n');
      expect(str?.rawText).toBe("'''this triple-quoted string\nnever gets closed before the end of the file\n");
      expect(str?.tags).toEqual({ string: true, 'string.tripleQuote': true });
      expect(str?.range).toEqual([content.indexOf("'''"), content.length]);
    });

    it('extends an unterminated single-quoted string to the end of the file', () => {
      // Inline content, rather than a fixture: an unterminated triple-quoted literal already consumes the
      // rest of a file to EOF, so a single-quoted-at-EOF case needs its own tiny standalone snippet.
      const inlineContent = "x = 'abc";
      const parsedTexts = [...parse(inlineContent, 'file.py').parsedTexts];
      const str = parsedTexts.find((p) => p.tags?.string);
      expect(str?.text).toBe('abc');
      expect(str?.rawText).toBe("'abc");
      expect(str?.range).toEqual([4, 8]);
      expect(str?.tags).toEqual({ string: true, 'string.singleQuote': true });
    });
  });

  describe('unterminated literal ending in a trailing lone backslash', () => {
    // Regression coverage for the same class of bug Copilot's review found in
    // @cspell/parser-strings-comments PR #60: an escape-skip that blindly advances two characters
    // (`i += 2`) can land past `content.length` when the backslash it's skipping is the very last
    // character in the file, producing a `range`/`map` that doesn't match `rawText`'s actual length.
    it('a plain double-quoted string', () => {
      const content = 'x = "abc\\';
      const parsedTexts = [...parse(content, 'file.py').parsedTexts];
      const str = parsedTexts.find((p) => p.tags?.string);
      expect(str?.range[1]).toBeLessThanOrEqual(content.length);
      expect((str?.range[1] ?? 0) - (str?.range[0] ?? 0)).toBe(str?.rawText?.length);
    });

    it('a triple-quoted string', () => {
      const content = 'x = """abc\\';
      const parsedTexts = [...parse(content, 'file.py').parsedTexts];
      const str = parsedTexts.find((p) => p.tags?.string);
      expect(str?.range[1]).toBeLessThanOrEqual(content.length);
      expect((str?.range[1] ?? 0) - (str?.range[0] ?? 0)).toBe(str?.rawText?.length);
    });
  });

  it('tags the unhandled Python code between segments (identifiers, keywords, punctuation) as code', () => {
    const rawTexts = [
      ...parse(readFixture('comments-and-strings.py'), 'fixtures/python/comments-and-strings.py').parsedTexts,
    ];
    const code = rawTexts.filter((p) => p.tags?.code);
    expect(code.length).toBeGreaterThan(0);
    expect(code.every((p) => p.tags?.code === true)).toBe(true);
    // "def add(a, b):" is ordinary Python code, not a comment/string segment, so it should surface via `code`.
    expect(code.some((p) => p.text.includes('def add(a, b):'))).toBe(true);
  });

  describe('parse (named export used directly by the Parser)', () => {
    it('parser.parse wraps the raw parse export, filtering out code by default', () => {
      const content = '# a comment\ntotal = 0\n"a string"\n';
      const raw = [...parse(content, 'file.py').parsedTexts];
      const filtered = [...parser.parse(content, 'file.py').parsedTexts];

      expect(raw.some((p) => p.tags?.code)).toBe(true);
      expect(filtered.some((p) => p.tags?.code)).toBe(false);
      expect(filtered).toEqual(raw.filter((p) => !p.tags?.code));
    });
  });

  describe('tags', () => {
    it('declares every tag the Scanner actually emits, across every fixture', () => {
      // Regression coverage for a tag silently becoming impossible to filter: a tag filter only
      // knows about tags listed in `parser.tags`, so a tag the Scanner emits but `tags` doesn't declare
      // would never be reachable via `customizePlugin`'s `tags` option, with no error to
      // catch the mistake.
      const emittedTags = new Set<string>();
      for (const fixture of readdirSync(fixturesDir).filter((name) => !name.endsWith('.caret'))) {
        const content = readFixture(fixture);
        for (const p of [...parse(content, `fixtures/python/${fixture}`).parsedTexts]) {
          for (const tag in p.tags) emittedTags.add(tag);
        }
      }

      expect(emittedTags.size).toBeGreaterThan(0); // sanity check the fixtures actually exercised something
      for (const tag of emittedTags) {
        expect(parser.tags).toHaveProperty(tag);
      }
    });

    it('is off by default for "code", the one tag a consumer has to opt into', () => {
      expect(parser.tags.code).toBe(false);
    });

    it('is on by default for every other declared tag', () => {
      const { code: _code, ...rest } = parser.tags;
      expect(Object.values(rest).every((value) => value === true)).toBe(true);
    });
  });
});
