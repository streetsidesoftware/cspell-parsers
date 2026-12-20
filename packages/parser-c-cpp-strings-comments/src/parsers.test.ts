import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { ParsedText } from '@cspell/cspell-types';
import { describe, expect, it } from 'vitest';

import { parse, parsers } from './parsers.ts';

const fixturesDir = join(import.meta.dirname, '../fixtures/c-cpp');

const [parser] = parsers;

function readFixture(name: string): string {
  return readFileSync(join(fixturesDir, name), 'utf8');
}

function parseFixture(name: string, parseFn = parser.parse): ParsedText[] {
  const content = readFixture(name);
  return [...parseFn(content, `fixtures/c-cpp/${name}`).parsedTexts];
}

function byText(parsedTexts: ParsedText[], text: string): ParsedText | undefined {
  return parsedTexts.find((p) => p.text === text);
}

describe('c-cpp-strings-comments parser', () => {
  it('preserves the filename and full content on the result', () => {
    const content = readFixture('comments-and-strings.c');
    const result = parser.parse(content, 'fixtures/c-cpp/comments-and-strings.c');

    expect(result.filename).toBe('fixtures/c-cpp/comments-and-strings.c');
    expect(result.content).toBe(content);
  });

  describe('comments-and-strings.c', () => {
    const content = readFixture('comments-and-strings.c');
    const parsedTexts = parseFixture('comments-and-strings.c');

    it('extracts a line comment and tags it', () => {
      const comment = parsedTexts[0];
      expect(comment?.text).toBe('running total');
      expect(comment?.tags).toEqual({ comment: true, 'comment.line': true });
      expect(comment?.range).toEqual([content.indexOf('//'), content.indexOf('//') + '// running total'.length]);
    });

    it('extracts a single-line block comment and tags it', () => {
      const comment = byText(parsedTexts, 'approximate');
      expect(comment?.rawText).toBe('/* approximate */');
      expect(comment?.tags).toEqual({ comment: true, 'comment.block': true });
    });

    it('tags a /** */ comment as a doc comment, stripping the "*" gutter', () => {
      const comment = byText(parsedTexts, '\nAdds two numbers together.\n');
      expect(comment?.tags).toEqual({ comment: true, 'comment.block': true, 'comment.block.doc': true });
    });

    it('extracts a double-quoted string', () => {
      const str = byText(parsedTexts, 'see http://example.com');
      expect(str?.rawText).toBe('"see http://example.com"');
      expect(str?.tags).toEqual({ string: true, 'string.doubleQuote': true });
    });

    it('does not split the fake "/* nope */" inside a real line comment into its own segment', () => {
      expect(byText(parsedTexts, 'nope')).toBeUndefined();
    });

    it('keeps the rest of a line comment even when it contains quote characters', () => {
      const comment = byText(parsedTexts, 'not a real comment: "/* nope */"');
      expect(comment?.tags).toEqual({ comment: true, 'comment.line': true });
    });

    it('tags a single-quoted char literal as string.singleQuote', () => {
      const str = byText(parsedTexts, 'A');
      expect(str?.tags).toEqual({ string: true, 'string.singleQuote': true });
    });

    it('treats a backslash-escaped quote as staying inside the string', () => {
      const str = byText(parsedTexts, 'she said "hi" then left');
      expect(str).toBeDefined();
    });

    it('tags the unhandled C/C++ code between segments (identifiers, keywords, punctuation) as code', () => {
      const rawTexts = parseFixture('comments-and-strings.c', parse);
      const code = rawTexts.filter((p) => p.tags?.code);
      expect(code.length).toBeGreaterThan(0);
      expect(code.every((p) => p.tags?.code === true)).toBe(true);
      // "int total" is ordinary C code, not a comment/string segment, so it should surface via `code`.
      expect(code.some((p) => p.text.includes('int total'))).toBe(true);
    });
  });

  it('extends an unterminated block comment to the end of the file', () => {
    const content = readFixture('unterminated.c');
    const [comment] = parseFixture('unterminated.c');

    expect(comment?.text).toBe('never closed');
    expect(comment?.rawText).toBe('/* never closed');
    expect(comment?.tags).toEqual({ comment: true, 'comment.block': true });
    expect(comment?.range).toEqual([content.indexOf('/*'), content.length]);
  });

  describe('raw-strings.cpp', () => {
    // tryScanCppRawString's delimiter matching is the trickiest part of this parser: it must find the exact
    // ")delim\"" closer, not just the next occurrence of ")" or "\"" - this fixture exercises a delimiter
    // containing a substring (")DEL") that looks almost, but not quite, like the real closer (")DELIM").
    const parsedTexts = parseFixture('raw-strings.cpp');

    it('extracts a plain R"(...)" raw string without treating its contents as escapes/comments', () => {
      const str = byText(parsedTexts, 'C:\\path\\to\\file "quoted" // not a comment');
      expect(str?.tags).toEqual({ string: true, 'string.raw': true });
    });

    it('honors a custom delimiter, matching only ")DELIM\\"" as the close - not the near-miss ")DEL"', () => {
      const str = byText(parsedTexts, "has a ) paren and even )DEL which isn't quite the closer");
      expect(str).toBeDefined();
      expect(str?.tags).toEqual({ string: true, 'string.raw': true });
    });

    it('extracts a second raw string after the first one closes', () => {
      expect(byText(parsedTexts, 'second raw string')).toBeDefined();
    });

    it('does not treat "notRaw" as an R"..." prefix', () => {
      expect(parsedTexts.some((p) => p.text.includes('notRaw'))).toBe(false);
    });

    it('recognizes the u/U/L/u8 encoding prefixes on a raw string', () => {
      const str = byText(parsedTexts, "has a ) paren and even )DEL which isn't quite the closer");
      expect(str?.rawText?.startsWith('uR"DELIM(')).toBe(true);
    });
  });

  it('extends an unterminated raw string to the end of the file when its closing delimiter is never found', () => {
    const content = readFixture('unterminated-raw-string.cpp');
    const parsedTexts = parseFixture('unterminated-raw-string.cpp');
    const str = byText(parsedTexts, 'this raw string never finds its closer');

    expect(str).toBeDefined();
    expect(str?.tags).toEqual({ string: true, 'string.raw': true });
    expect(str?.range).toEqual([content.indexOf('R"'), content.length]);
  });

  describe('digit-separators.cpp', () => {
    const parsedTexts = parseFixture('digit-separators.cpp');
    const strings = parsedTexts.filter((p) => p.tags?.string).map((p) => p.text);

    it("does not read a digit separator (1'000'000, 0xFF'FF, 3.141'592) as a char literal", () => {
      expect(strings).toEqual(["'", 'w', 'a real string after the numbers']);
    });

    it("still reads a prefixed char literal (u'w') as a char literal", () => {
      expect(byText(parsedTexts, 'w')?.tags).toEqual({ string: true, 'string.singleQuote': true });
    });
  });

  describe('digit separators vs. char literals (inline)', () => {
    const stringsIn = (content: string) =>
      [...parse(content, 'file.cpp').parsedTexts].filter((p) => p.tags?.string).map((p) => p.rawText);

    it.each(["1'000'000", "0xFF'FF", ".5'5", "1.5e+1'0", "0x1.8p1'0", "1'000_km"])('reads %s as a number', (num) => {
      expect(stringsIn(`x = ${num};\n`)).toEqual([]);
    });

    it.each([
      ["x1'a'", ["'a'"]],
      ["obj.a1'b'", ["'b'"]],
      ["u8'x'", ["'x'"]],
      ["L'y'", ["'y'"]],
      ["U'z'", ["'z'"]],
      ["'1''a'", ["'1'", "'a'"]],
      ["1' '", ["' '"]],
    ])('still opens a char literal in %s', (code, expected) => {
      expect(stringsIn(`x = ${code};\n`)).toEqual(expected);
    });

    it("starts a new token after a char literal, so 1'2 in 'a'1'2 is a number", () => {
      expect(stringsIn("x = 'a'1'2;\n")).toEqual(["'a'"]);
    });

    it('scans a long run of digit separators in linear time', () => {
      const content = `x = ${"1'".repeat(100_000)}1; // the end\n`;
      const start = performance.now();
      const parsedTexts = [...parse(content, 'file.cpp').parsedTexts];
      expect(performance.now() - start).toBeLessThan(1000);
      expect(parsedTexts.some((p) => p.text === 'the end')).toBe(true);
    });
  });

  describe('#error and #warning messages', () => {
    const textsIn = (content: string) => [...parser.parse(content, 'file.c').parsedTexts].map((p) => p.text);
    const after = '\nint x; // after\nchar *s = "next";\n';

    it.each(["#error don't", "  # warning\tit isn't", "#error it isn't \\\nwhat you'd expect", "#error don't\r"])(
      'does not start a char literal at the apostrophe in %j',
      (directive) => {
        expect(textsIn(directive + after)).toEqual(['after', 'next']);
      },
    );

    it.each(['#warning a 5" screen', '#error "foo \\" bar', '#warning a 5" or 6\\" screen', '#error \\"foo\\"'])(
      'does not start a string at a quote that is not closed in %j',
      (directive) => {
        expect(textsIn(directive + after)).toEqual(['after', 'next']);
      },
    );

    it.each([
      ['#error "a quoted message"', 'a quoted message'],
      ['#error "say \\"hi\\" isn\'t"', 'say "hi" isn\'t'],
      ["#error don't // a comment", 'a comment'],
      ['#error path\\// note', 'note'],
      ['#error path\\/* note */ b', 'note'],
    ])('still reads the string or comment in %j', (directive, text) => {
      expect(textsIn(directive + after)).toEqual([text, 'after', 'next']);
    });

    it('still reads the strings of other directives', () => {
      expect(textsIn('#include "file.h"\n#define NAME "text"\n#errors \'a\'')).toEqual(['file.h', 'text', 'a']);
    });

    it.each([
      ['continued #error lines', '#error x\\\n'.repeat(100_000)],
      ['escaped quotes', `#error ${'\\"'.repeat(100_000)}`],
    ])('scans a long run of %s in linear time', (_, message) => {
      const start = performance.now();
      const texts = textsIn(`${message}\n\n// the end\n`);
      expect(performance.now() - start).toBeLessThan(1000);
      expect(texts).toEqual(['the end']);
    });
  });

  describe('header.hpp', () => {
    // A header file has no special handling of its own (this parser doesn't dialect-detect by extension at
    // all), but it's a realistic file to run the full scanner over end-to-end: a line comment, a block doc
    // comment, and no strings at all.
    const parsedTexts = parseFixture('header.hpp');

    it('extracts a line comment', () => {
      expect(byText(parsedTexts, 'Represents a rectangle with a width and a height.')?.tags).toEqual({
        comment: true,
        'comment.line': true,
      });
    });

    it('tags the /** */ comment as a doc comment', () => {
      const comment = byText(parsedTexts, '\nComputes the area of the rectangle.\n');
      expect(comment?.tags).toEqual({ comment: true, 'comment.block': true, 'comment.block.doc': true });
    });
  });

  describe('Doxygen line-doc comments ("///" and "//!")', () => {
    it('tags a "///" line as comment.line.doc', () => {
      const content = '/// a doc comment\n';
      const parsed = [...parse(content, 'file.c').parsedTexts];
      expect(byText(parsed, 'a doc comment')?.tags).toEqual({
        comment: true,
        'comment.line': true,
        'comment.line.doc': true,
      });
    });

    it('tags a "//!" line as comment.line.doc', () => {
      const content = '//! a doc comment\n';
      const parsed = [...parse(content, 'file.c').parsedTexts];
      expect(byText(parsed, 'a doc comment')?.tags).toEqual({
        comment: true,
        'comment.line': true,
        'comment.line.doc': true,
      });
    });

    it('does not tag a "////" separator line (four-or-more slashes) as a doc comment', () => {
      const content = '//// a plain separator, not a doc comment\n';
      const parsed = [...parse(content, 'file.c').parsedTexts];
      const line = parsed[0];
      expect(line?.text.startsWith('//')).toBe(true);
      expect(line?.tags).toEqual({ comment: true, 'comment.line': true });
    });

    it('tags a plain "//" comment as comment.line, not comment.line.doc', () => {
      const content = '// a plain comment\n';
      const parsed = [...parse(content, 'file.c').parsedTexts];
      expect(byText(parsed, 'a plain comment')?.tags).toEqual({ comment: true, 'comment.line': true });
    });
  });

  describe('unterminated literals ending in a trailing lone backslash', () => {
    // Regression coverage for a Copilot review finding on @cspell/parser-strings-comments PR #60: an
    // escape-skip that blindly advances two characters (`i += 2`) can land past `content.length` when the
    // backslash it's skipping is the very last character in the file, producing a `range`/`map` that doesn't
    // match `rawText`'s actual length.
    function expectRangeMatchesRawText(p: ParsedText | undefined, content: string): void {
      expect(p).toBeDefined();
      expect(p?.range[1]).toBeLessThanOrEqual(content.length);
      expect((p?.range[1] ?? 0) - (p?.range[0] ?? 0)).toBe(p?.rawText?.length);
    }

    it('a plain double-quoted string', () => {
      const content = 'const char *s = "abc\\';
      const parsedTexts = [...parse(content, 'file.c').parsedTexts];
      const str = parsedTexts.find((p) => p.tags?.string);
      expectRangeMatchesRawText(str, content);
    });

    it('a plain single-quoted char literal', () => {
      const content = "char c = 'a\\";
      const parsedTexts = [...parse(content, 'file.c').parsedTexts];
      const str = parsedTexts.find((p) => p.tags?.string);
      expectRangeMatchesRawText(str, content);
    });
  });

  describe('escape sequences', () => {
    function parseString(content: string): ParsedText {
      const found = [...parse(content, 'file.cpp').parsedTexts].find((p) => p.tags?.string);
      if (!found) throw new Error('No string found');
      return found;
    }

    /** The source offset of `offset` in `parsed.text`, found through its `map`. */
    function toSourceOffset(parsed: ParsedText, offset: number): number {
      const map = parsed.map ?? [];
      let source = parsed.range[0];
      let text = 0;
      for (let i = 0; i < map.length && text + map[i + 1] <= offset; i += 2) {
        source += map[i];
        text += map[i + 1];
      }
      return source + offset - text;
    }

    /** The source text that `word` in `parsed.text` maps back to. */
    function sourceOf(content: string, parsed: ParsedText, word: string): string {
      const start = toSourceOffset(parsed, parsed.text.indexOf(word));
      return content.slice(start, start + word.length);
    }

    const escapes = [
      [String.raw`for\never`, 'for\never', 'ever'],
      [String.raw`the\train`, 'the\train', 'rain'],
      [String.raw`\a\b\e\f\r\v word`, '\x07\b\x1b\f\r\v word', 'word'],
      [String.raw`\Ebold word`, '\x1bbold word', 'word'],
      [String.raw`it\'s \"quoted\" here\?`, 'it\'s "quoted" here?', 'quoted'],
      [String.raw`back\\slash`, 'back\\slash', 'slash'],
      [String.raw`\0word`, '\0word', 'word'],
      [String.raw`\1011 word`, 'A1 word', 'word'],
      [String.raw`\o{101}live tree`, 'Alive tree', 'tree'],
      [String.raw`\x00000041 tree`, 'A tree', 'tree'],
      [String.raw`\x{41}bout time`, 'About time', 'time'],
      [String.raw`caf\u00e9 visit`, 'caf\u00e9 visit', 'visit'],
      [String.raw`caf\u00e9s visit`, 'caf\u00e9s visit', 'visit'],
      [String.raw`\u{1F600} smile`, '\u{1F600} smile', 'smile'],
      [String.raw`\U0001F600 smile`, '\u{1F600} smile', 'smile'],
      [String.raw`\xc3\xa9tudes`, '\u00e9tudes', 'tudes'],
      [String.raw`\303\251tudes`, '\u00e9tudes', 'tudes'],
      [String.raw`caf\o{303}\x{a9}s visit`, 'caf\u00e9s visit', 's visit'],
      [String.raw`\xe2\x80\x94\xc3\xa9tudes`, '\u2014\u00e9tudes', 'tudes'],
      [String.raw`\xf0\x9f\x98\x80 smile`, '\u{1F600} smile', 'smile'],
      [String.raw`\xef\xbb\xbfword`, '\ufeffword', 'word'],
      ['\\xc3\\\n\\xa9tudes', '\u00e9tudes', 'tudes'],
      ['when\\\never', 'whenever', 'ever'],
      ['when\\\r\never', 'whenever', 'ever'],
      ['when\\ \t\never', 'whenever', 'ever'],
    ];

    describe.each(['"', "'"])('in a %s literal', (quote) => {
      it.each(escapes)('decodes %j to %j, and maps %j back to the source', (source, text, word) => {
        const content = `x = ${quote}${source}${quote};\n`;
        const str = parseString(content);
        expect(str.text).toBe(text);
        expect(sourceOf(content, str, word)).toBe(word);
        expect(toSourceOffset(str, text.length)).toBe(str.range[1]);
      });

      it.each([
        [String.raw`caf\xc3 word`, 'caf\ufffd word'],
        [String.raw`\xe2\x82s word`, '\ufffd\ufffds word'],
        [String.raw`\xc3\xc3\xa9s word`, '\ufffd\u00e9s word'],
        [String.raw`\xa9\xc0\x80 word`, '\ufffd\ufffd\ufffd word'],
        [String.raw`\377 \o{303} \x{c3} word`, '\ufffd \ufffd \ufffd word'],
        [String.raw`\x41b word`, '\ufffd word'],
        [String.raw`caf\N{LATIN SMALL LETTER E WITH ACUTE} word`, 'caf\ufffd word'],
        [String.raw`\ud800 \U00110000 \u{FFFFFFFFFFFF} word`, '\ufffd \ufffd \ufffd word'],
      ])('replaces each escape in %j that is not a valid character, or is named', (source, text) => {
        const content = `x = ${quote}${source}${quote};\n`;
        const str = parseString(content);
        expect(str.text).toBe(text);
        expect(sourceOf(content, str, 'word')).toBe('word');
      });

      it.each([
        [String.raw`\xZ word`, 'xZ word'],
        [String.raw`\x{} word`, 'x{} word'],
        [String.raw`\u12 word`, 'u12 word'],
        [String.raw`\u{ word`, 'u{ word'],
        [String.raw`\U0001F60 word`, 'U0001F60 word'],
        [String.raw`\o{9} word`, 'o{9} word'],
        [String.raw`\N{e} word`, 'N{e} word'],
        [String.raw`\d \8 word`, 'd 8 word'],
      ])('drops only the backslash of the unknown or malformed escape in %j', (source, text) => {
        const content = `x = ${quote}${source}${quote};\n`;
        const str = parseString(content);
        expect(str.text).toBe(text);
        expect(sourceOf(content, str, 'word')).toBe('word');
      });

      it.each(['\\', 'abc\\', 'abc\\u', 'abc\\u{4', 'abc\\x4', 'abc\\N{A', 'abc\\\r', `abc\\${quote}`])(
        'keeps the range and map of the unterminated %j within the content',
        (source) => {
          const content = `x = ${quote}${source}`;
          const str = parseString(content);
          expect(str.range[1]).toBe(content.length);
          expect(toSourceOffset(str, str.text.length)).toBe(content.length);
        },
      );
    });

    it.each([
      '#include ',
      '# include_next\t',
      '#import ',
      '#embed ',
      '#if __has_include(',
      'import ',
      'export import ',
    ])('keeps the backslashes of the file name after %j', (directive) => {
      const str = parseString(`${directive}"dir\\new.h"`);
      expect(str.text).toBe('dir\\new.h');
      expect(str.map).toEqual([1, 0, 9, 9, 1, 0]);
    });

    it.each(['#define NAME ', '#pragma message ', 'include ', 'reimport '])(
      'decodes the escapes of a string after %j',
      (code) => {
        expect(parseString(`${code}"for\\never"`).text).toBe('for\never');
      },
    );

    it('maps each character of neighboring byte escapes to its own bytes', () => {
      const str = parseString(String.raw`x = "\xe2\x80\x94\xc3\xa9tudes";`);
      expect(str.map).toEqual([1, 0, 12, 1, 8, 1, 5, 5, 1, 0]);
    });

    it.each([
      [String.raw`L"caf\xe9 visit"`, 'caf\u00e9 visit'],
      [String.raw`u"\351 \x{416}"`, '\u00e9 \u0416'],
      [String.raw`U"\x1F600 smile"`, '\u{1F600} smile'],
      [String.raw`L'\xe9'`, '\u00e9'],
      [String.raw`u"\xD83D\xDE00 smile"`, '\u{1F600} smile'],
      [String.raw`u"\xD83D smile \xDE00"`, '\ufffd smile \ufffd'],
      [String.raw`L"\xc3\xa9"`, '\u00c3\u00a9'],
    ])('decodes each value in %s as a character', (literal, text) => {
      expect(parseString(`x = ${literal};`).text).toBe(text);
    });

    it.each(['u8', 'SMALL', '_L'])('decodes the bytes after the prefix %s as UTF-8', (prefix) => {
      expect(parseString(`x = ${prefix}"\\xc3\\xa9tudes";`).text).toBe('\u00e9tudes');
    });

    it('keeps the backslashes of a raw string', () => {
      expect(parseString('x = R"(for\\never \\u00e9)";').text).toBe('for\\never \\u00e9');
    });
  });

  describe('parse (named export used directly by the Parser)', () => {
    it('parser.parse wraps the raw parse export, filtering out code by default', () => {
      const content = '// a comment\nint total = 0;\n"a string"\n';
      const raw = [...parse(content, 'file.c').parsedTexts];
      const filtered = [...parser.parse(content, 'file.c').parsedTexts];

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
        for (const p of parseFixture(fixture, parse)) {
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

// cspell:ignore tudes
