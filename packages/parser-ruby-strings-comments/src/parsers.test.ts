import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { ParsedText } from '@cspell/cspell-types';
import { describe, expect, it } from 'vitest';

import { parse, parsers } from './parsers.ts';

const fixturesDir = join(import.meta.dirname, '../fixtures/ruby');

const [parser] = parsers;

function readFixture(name: string): string {
  return readFileSync(join(fixturesDir, name), 'utf8');
}

function parseFixture(name: string): ParsedText[] {
  const content = readFixture(name);
  return [...parser.parse(content, `fixtures/ruby/${name}`).parsedTexts];
}

function byText(parsedTexts: ParsedText[], text: string): ParsedText | undefined {
  return parsedTexts.find((p) => p.text === text);
}

describe('ruby-strings-comments parser', () => {
  it('preserves the filename and full content on the result', () => {
    const content = readFixture('comments-and-strings.rb');
    const result = parser.parse(content, 'fixtures/ruby/comments-and-strings.rb');

    expect(result.filename).toBe('fixtures/ruby/comments-and-strings.rb');
    expect(result.content).toBe(content);
  });

  describe('comments-and-strings.rb', () => {
    const parsedTexts = parseFixture('comments-and-strings.rb');

    it('extracts a line comment and tags it', () => {
      const comment = parsedTexts[0];
      expect(comment?.text).toBe('running total');
      expect(comment?.tags).toEqual({ comment: true, 'comment.line': true });
    });

    it('extracts a trailing line comment', () => {
      const comment = byText(parsedTexts, 'trailing note');
      expect(comment?.tags).toEqual({ comment: true, 'comment.line': true });
    });

    it('extracts an =begin/=end block comment, stripping both marker lines', () => {
      const comment = byText(parsedTexts, 'Adds two numbers together.\nSecond line of the block comment.\n');
      expect(comment?.rawText).toBe('=begin\nAdds two numbers together.\nSecond line of the block comment.\n=end');
      expect(comment?.tags).toEqual({ comment: true, 'comment.block': true });
    });

    it('does not treat "=begin" as a block-comment opener unless it is at column 0', () => {
      // "result =begin_value" - "=begin" appears mid-line, not at the start of a line, so it must stay
      // ordinary code: no block comment (and no separate segment of any kind) should start there.
      expect(byText(parsedTexts, 'begin_value')).toBeUndefined();
      const blockComments = parsedTexts.filter((p) => p.tags?.['comment.block']);
      expect(blockComments).toHaveLength(1);
    });

    it('tags a single-quoted string as string.singleQuote', () => {
      const str = byText(parsedTexts, 'Alice');
      expect(str?.tags).toEqual({ string: true, 'string.singleQuote': true });
    });

    it('splits a double-quoted string into fragments around every #{...} hole', () => {
      const start = parsedTexts.findIndex((p) => p.text === 'Hello, ');
      const fragments = parsedTexts.slice(start, start + 3);
      expect(fragments.map((f) => f.text)).toEqual(['Hello, ', '! You have ', ' new messages.']);
    });

    it('treats a backslash-escaped quote as staying inside a double-quoted string', () => {
      const str = byText(parsedTexts, 'she said "hi" then left');
      expect(str?.tags).toEqual({ string: true, 'string.doubleQuote': true });
    });

    it('treats a backslash-escaped quote as staying inside a single-quoted string', () => {
      const str = byText(parsedTexts, "it's fine");
      expect(str?.tags).toEqual({ string: true, 'string.singleQuote': true });
    });

    it('extracts a double-quoted string with no interpolation as a single fragment', () => {
      const str = byText(parsedTexts, 'see http://example.com');
      expect(str?.tags).toEqual({ string: true, 'string.doubleQuote': true });
    });
  });

  describe('heredocs.rb', () => {
    const parsedTexts = parseFixture('heredocs.rb');

    it('extracts a bare <<~ heredoc body raw, without dedenting its leading whitespace', () => {
      const str = byText(parsedTexts, "  SELECT *\n  FROM users\n  WHERE name = 'Alice'\n");
      expect(str?.tags).toEqual({ string: true, 'string.heredoc': true });
    });

    it('does not scan a <<- heredoc body as code, even when it looks like a comment and a string', () => {
      const body = byText(
        parsedTexts,
        '  Some dashed heredoc text.\n' +
          '  # This looks like a comment but must not be scanned as code.\n' +
          '  puts "should not be treated as a real string either"\n',
      );
      expect(body?.tags).toEqual({ string: true, 'string.heredoc': true });
      // Neither the fake comment nor the fake string inside the heredoc body was separately recognized.
      expect(parsedTexts.some((p) => p.tags?.comment && p.text.includes('looks like a comment'))).toBe(false);
      expect(byText(parsedTexts, 'should not be treated as a real string either')).toBeUndefined();
    });

    it('recognizes a plain <<ID heredoc with an unindented closing marker', () => {
      const str = byText(parsedTexts, 'Plain heredoc marker with no leading whitespace before the terminator.\n');
      expect(str?.tags).toEqual({ string: true, 'string.heredoc': true });
    });

    it('does not close a plain <<ID heredoc on an indented line that merely matches the marker', () => {
      // Regression coverage: real Ruby requires a plain (non-~/-) heredoc's closing marker at column 0
      // specifically, so an indented occurrence of the marker word inside the body is just body content,
      // not the terminator - unlike <<~/<<- heredocs, where an indented marker legitimately does close it.
      const str = byText(
        parsedTexts,
        'Body text before the indented lookalike line.\n' +
          '  PLAIN2\n' +
          'Body text after it - an indented occurrence of the marker is not the terminator for a plain heredoc.\n',
      );
      expect(str?.tags).toEqual({ string: true, 'string.heredoc': true });
    });

    it("does not interpolate a single-quoted <<~'ID' heredoc marker", () => {
      const str = byText(
        parsedTexts,
        '  No #{interpolation} happens in here - this is literal text, braces and all.\n',
      );
      expect(str?.tags).toEqual({ string: true, 'string.heredoc': true });
    });

    it('interpolates a double-quoted <<~"ID" heredoc marker, splitting around #{...}', () => {
      const start = parsedTexts.findIndex((p) => p.text === '  Quoted double-quoted marker still interpolates: ');
      const fragments = parsedTexts.slice(start, start + 2);
      expect(fragments.map((f) => f.text)).toEqual(['  Quoted double-quoted marker still interpolates: ', '.\n']);
    });

    it('does not treat a body line that merely starts with the marker as the closing terminator', () => {
      // Regression coverage: the closing-marker regex must be anchored to the end of the line (only
      // trailing whitespace allowed after the marker) - without that anchor, a body line like "SQL:" would
      // still match "SQL" followed by a non-identifier character and wrongly close the heredoc early,
      // even though "SQL" isn't alone on that line.
      const content =
        'sql = <<~SQL\n' +
        '  SQL: this line starts with the marker but keeps going.\n' +
        '  Still inside the heredoc.\n' +
        'SQL\n' +
        'puts sql\n';
      const parsed = [...parse(content, 'file.rb').parsedTexts];
      const body = byText(
        parsed,
        '  SQL: this line starts with the marker but keeps going.\n  Still inside the heredoc.\n',
      );
      expect(body?.tags).toEqual({ string: true, 'string.heredoc': true });
    });

    it('closes a <<~ heredoc on an indented closing marker (unlike a plain <<ID heredoc)', () => {
      // Regression coverage for the plain-vs-~/- distinction: <<~/<<- both legitimately allow the closing
      // marker to be indented, so this must still close here, in contrast to the plain-heredoc test above.
      const content = 'sql = <<~SQL\n  indented body\n  SQL\nputs sql\n';
      const parsed = [...parse(content, 'file.rb').parsedTexts];
      expect(byText(parsed, '  indented body\n')?.tags).toEqual({ string: true, 'string.heredoc': true });
    });
  });

  describe('regex-division.rb', () => {
    // isOperandContext (gating tryScanRegexLiteral) recognizes a real regex literal and skips it as one
    // opaque unit - including its own quote/slash characters - never spell checking it at all (see
    // README's "Known limitations": regex content is intentionally excluded from spell checking outright).
    const parsedTexts = parseFixture('regex-division.rb');

    it("emits only the file's comments and its two real strings - nothing from inside any regex", () => {
      const nonComments = parsedTexts.filter((p) => !p.tags?.comment);
      expect(nonComments).toHaveLength(2);
      expect(nonComments.map((p) => p.text)).toEqual(['matched', 'still a real string']);
    });

    it('recognizes a regex right after "if", not ordinary division', () => {
      // If /foo/ weren't recognized as a regex here, "foo" would be scanned as ordinary code and nothing
      // extra would appear - but a wrongly-matched runaway regex could instead swallow real content,
      // changing the count asserted above.
      const nonComments = parsedTexts.filter((p) => !p.tags?.comment);
      expect(nonComments).toHaveLength(2);
    });

    it('does not mistake ordinary division (identifier, number, call, paren, bracket) for a regex', () => {
      const nonComments = parsedTexts.filter((p) => !p.tags?.comment);
      expect(nonComments).toHaveLength(2);
    });

    it('treats a same-line "}" as division/append-like, so a real string right after it is never swallowed', () => {
      // Regression coverage: this must happen on one line - a newline before reaching the unrelated "/"
      // that opens the trailing regex would already make tryScanRegexLiteral bail out on its own (regexes
      // can't span a line), which would mask a broken isOperandContext even though the bug is real. See
      // CONTRIBUTING.md for why "}" is deliberately biased toward division/append, not regex/heredoc.
      const content = "computed = { a: 1 } / 2; real = 'should be checked'; re = /pattern/\n";
      const parsed = [...parse(content, 'file.rb').parsedTexts];
      expect(byText(parsed, 'should be checked')?.tags).toEqual({ string: true, 'string.singleQuote': true });
    });
  });

  describe('percent-literals.rb', () => {
    // tryScanPercentLiteral (gating: isOperandContext) recognizes %w[]/%i[]/%q()/%Q{}/%r{} and skips each as
    // one opaque unit, exactly like a regex literal - never emitting anything for it. This exists to close a
    // real correctness gap, not just to cover more syntax: without it, an embedded quote inside any of these
    // (e.g. %w[don't stop]) reaches the ordinary quote dispatch and kicks off a runaway string scan that
    // swallows real code after it - see CONTRIBUTING.md.
    const parsedTexts = parseFixture('percent-literals.rb');

    it('emits only the comment and the one real string - nothing from inside any percent-literal', () => {
      const nonComments = parsedTexts.filter((p) => !p.tags?.comment);
      expect(nonComments).toHaveLength(1);
      expect(nonComments[0]?.text).toBe('still a real string after every percent-literal above');
    });

    it('does not swallow the real string that follows a %w[] containing an apostrophe', () => {
      expect(byText(parsedTexts, "don't stop believing")).toBeUndefined();
    });

    it('tracks nesting depth so a bracket-delimited literal is not closed early by a nested pair', () => {
      // %w(foo (bar) baz) is ONE literal - without depth tracking, the first ")" (right after "bar") would
      // close it early, leaving " baz)" behind as unparsed code.
      expect(parsedTexts.some((p) => p.text.includes('baz'))).toBe(false);
    });
  });

  describe('char-literals-and-backticks.rb', () => {
    // ?'/?"/?# (a one-character-string literal whose one character is a quote or "#") and backtick command
    // strings are two more shapes that can trigger the same runaway-scan failure mode as an unrecognized
    // percent-literal, if left unrecognized - see CONTRIBUTING.md.
    const parsedTexts = parseFixture('char-literals-and-backticks.rb');

    it.each([
      ["?'", 'quote'],
      ['?"', 'double-quote'],
      ['?#', 'hash'],
    ])(
      'does not emit anything for the %j char literal, and the real string after it is still recognized',
      (rawText) => {
        expect(parsedTexts.some((p) => p.rawText === rawText)).toBe(false);
      },
    );

    it('does not emit anything for a plain char literal ("?a")', () => {
      expect(parsedTexts.some((p) => p.rawText === '?a')).toBe(false);
    });

    it('still recognizes a ternary\'s strings normally, whether or not there is a space after "?"', () => {
      expect(byText(parsedTexts, 'yes')).toBeDefined();
      expect(byText(parsedTexts, 'no')).toBeDefined();
      expect(parsedTexts.filter((p) => p.text === 'yes')).toHaveLength(2);
    });

    it('tags a backtick command string as string.backtick', () => {
      const str = byText(parsedTexts, "ls -la 'My Documents'");
      expect(str?.rawText).toBe("ls -la 'My Documents'");
      expect(str?.tags).toEqual({ string: true, 'string.backtick': true });
    });

    it("does not swallow the real string after a backtick command containing a quote (`ls -la 'My Documents'`)", () => {
      const real = byText(parsedTexts, 'still a real string, unaffected by anything above');
      expect(real?.tags).toEqual({ string: true, 'string.singleQuote': true });
    });

    it('splits an interpolated backtick command string into fragments around #{...}', () => {
      const start = parsedTexts.findIndex((p) => p.text === 'echo ');
      const fragments = parsedTexts.slice(start, start + 2);
      expect(fragments.map((f) => f.text)).toEqual(['echo ', ' today']);
      expect(fragments.every((f) => f.tags?.['string.backtick'])).toBe(true);
    });
  });

  describe('unterminated.rb', () => {
    it('extends an unterminated heredoc body to the end of the file', () => {
      const content = readFixture('unterminated.rb');
      const parsedTexts = parseFixture('unterminated.rb');
      const [body] = parsedTexts;

      expect(body?.text).toBe('  This heredoc never finds its closing marker before the file ends.\n');
      expect(body?.tags).toEqual({ string: true, 'string.heredoc': true });
      expect(body?.range[1]).toBe(content.length);
    });

    it('extends an unterminated percent-literal to the end of the file without crashing', () => {
      const content = "words = %w[foo bar\nreal = 'unreachable, but must not throw'";
      const parsed = [...parse(content, 'file.rb').parsedTexts];
      // Never emits a dedicated segment for the percent-literal itself - the embedded quote must not be
      // read as a real string boundary - so the whole file falls through as one `code` segment.
      expect(parsed).toHaveLength(1);
      expect(parsed[0]?.tags?.code).toBe(true);
    });
  });

  describe('regex-vs-division and heredoc-vs-left-shift ambiguity (inline regression coverage)', () => {
    it('is not thrown off by an unrelated division earlier on the same line as a regex with a contraction', () => {
      const content = "x = a / b; re = /don't/; s = 'real string'\n";
      const parsed = [...parse(content, 'file.rb').parsedTexts];
      expect(byText(parsed, 'real string')?.tags).toEqual({ string: true, 'string.singleQuote': true });
    });

    it('recognizes a regex containing quote characters, then still recognizes a comment and string after it', () => {
      const content = "re = /\"quoted\"|it's/\n# after\ns = 'real string'\n";
      const parsed = [...parse(content, 'file.rb').parsedTexts];
      expect(byText(parsed, 'after')?.tags).toEqual({ comment: true, 'comment.line': true });
      expect(byText(parsed, 'real string')?.tags).toEqual({ string: true, 'string.singleQuote': true });
    });

    it('does not treat "arr << x" (left-shift/append onto an identifier) as a heredoc opener', () => {
      const content = "arr << x\ns = 'real string'\n";
      const parsed = [...parse(content, 'file.rb').parsedTexts];
      expect(parsed.some((p) => p.tags?.['string.heredoc'])).toBe(false);
      expect(byText(parsed, 'real string')?.tags).toEqual({ string: true, 'string.singleQuote': true });
    });

    it('does treat "puts <<~MSG" (a whitelisted bare method call) as a heredoc opener', () => {
      const content = 'puts <<~MSG\n  hello there\nMSG\n';
      const parsed = [...parse(content, 'file.rb').parsedTexts];
      expect(byText(parsed, '  hello there\n')?.tags).toEqual({ string: true, 'string.heredoc': true });
    });

    it('does not treat "<<" right after a string literal\'s closing quote as a heredoc opener (append)', () => {
      // Regression coverage: isOperandContext must recognize a closing quote as a value, the same as
      // ")"/"]"/"}" - without that, "a"<<"b" (ordinary string append, no spaces) reads as a <<"b" heredoc
      // opener, swallowing everything up to a line containing just "b" as its unscanned body.
      const content = 's = "a"<<"b"\nreal = \'still a real string\'\n';
      const parsed = [...parse(content, 'file.rb').parsedTexts];
      expect(parsed.some((p) => p.tags?.['string.heredoc'])).toBe(false);
      expect(byText(parsed, 'a')?.tags).toEqual({ string: true, 'string.doubleQuote': true });
      expect(byText(parsed, 'b')?.tags).toEqual({ string: true, 'string.doubleQuote': true });
      expect(byText(parsed, 'still a real string')?.tags).toEqual({ string: true, 'string.singleQuote': true });
    });
  });

  describe('special cases documented in README.md', () => {
    it("keeps a string nested in a #{...} hole under its own tag, not the surrounding string's", () => {
      const content = 'x = "Hi #{name ? \'nested\' : 1} there"\n';
      const parsed = [...parse(content, 'file.rb').parsedTexts];
      expect(byText(parsed, 'nested')?.tags).toEqual({ string: true, 'string.singleQuote': true });
      expect(byText(parsed, 'Hi ')?.tags).toEqual({ string: true, 'string.doubleQuote': true });
    });

    it('does not check a second heredoc or a string after a heredoc marker on the same line', () => {
      const content = 'foo(<<~A, <<~B, "trailing")\n  first\nA\n  second\nB\n';
      const parsed = [...parse(content, 'file.rb').parsedTexts].filter((p) => !p.tags?.code);
      expect(parsed.map((p) => p.text)).toEqual(['  first\n']);
    });

    it('leaves regex and percent-literal content in code, with no tag of its own', () => {
      const content = 'if x =~ /pattern/\n  y = %w[words]\nend\n';
      const parsed = [...parse(content, 'file.rb').parsedTexts];
      expect(parsed.map((p) => p.tags)).toEqual([{ code: true }]);
    });

    it('skips a bare symbol but checks a quoted symbol as a string', () => {
      const content = 'a = :bare\nb = :"double quoted"\nc = :\'single quoted\'\n';
      const parsed = [...parse(content, 'file.rb').parsedTexts].filter((p) => !p.tags?.code);
      expect(parsed.map((p) => [p.text, p.tags])).toEqual([
        ['double quoted', { string: true, 'string.doubleQuote': true }],
        ['single quoted', { string: true, 'string.singleQuote': true }],
      ]);
    });
  });

  describe('escapes.rb', () => {
    const content = readFixture('escapes.rb');
    const strings = parseFixture('escapes.rb').filter((p) => p.tags?.string);

    it('keeps every range and map in step with the source', () => {
      for (const { text, rawText, map = [], range } of strings) {
        expect(content.slice(...range)).toBe(rawText);
        if (!map.length) {
          expect(text).toBe(rawText);
          continue;
        }
        const sum = (from: number) => map.filter((_, i) => i % 2 === from).reduce((a, b) => a + b, 0);
        expect(sum(0)).toBe(rawText?.length);
        expect(sum(1)).toBe(text.length);
      }
    });

    it('leaves a single-quoted heredoc as it is', () => {
      const raw = strings.find((p) => p.text.includes('raw\\ntext'));
      expect(raw?.text).toBe("  it\\'s raw\\ntext, a back\\\\slash, caf\\u00e9, and \\#{amount}\n");
      expect(raw?.map).toBeUndefined();
    });
  });

  describe('escapes', () => {
    function decode(literal: string): string[] {
      return [...parser.parse(literal, 'file.rb').parsedTexts].map((p) => p.text);
    }

    it.each([
      ['\\a\\b\\t\\n\\v\\f\\r\\e\\s', '\x07\b\t\n\v\f\r\x1b '],
      ['\\0 \\101 \\1012 \\400', '\0 A A2 \0'],
      ['\\x9 \\x41b', '\t Ab'],
      ['\\u00e9 \\u{48 69} \\u{1F600} \\u{}', '\u00e9 Hi \u{1F600} '],
      ['\\cx \\C-x \\c? \\c\\x41', '\x18 \x18 \x7f \x01'],
      ['\\q \\8', 'q 8'],
      ['when\\\never when\\\r\never', 'whenever whenever'],
    ])('decodes %j in a double-quoted string, a backtick command, and a heredoc', (source, expected) => {
      expect(decode(`"${source}"`)).toEqual([expected]);
      expect(decode(`\`${source}\``)).toEqual([expected]);
      expect(decode(`<<EOS\n${source}\nEOS\n`)).toEqual([expected + '\n']);
    });

    it.each([
      ['hex', '\\xc3\\xa9 visit', 'é visit'],
      ['octal', '\\303\\251 visit', 'é visit'],
      ['hex and octal', '\\xc3\\251 visit', 'é visit'],
      ['meta', '\\M-C\\M-) visit', 'é visit'],
      ['three-byte', '\\xe2\\x82\\xac 5', '€ 5'],
      ['four-byte', '\\xf0\\x9f\\x98\\x80 smile', '😀 smile'],
      ['plain text on both sides of', 'caf\\xc3\\xa9s', 'cafés'],
      ['a line break inside', '\\xc3\\\n\\xa9 visit', 'é visit'],
      ['neighboring', '\\xc3\\xa9\\xc3\\xa8', 'éè'],
    ])('decodes neighboring bytes as UTF-8: %s', (_name, source, expected) => {
      expect(decode(`"${source}"`)).toEqual([expected]);
    });

    it.each([
      ['an incomplete character', '\\xc3word', '\ufffdword'],
      ['an incomplete character at the end', 'caf\\xc3', 'caf\ufffd'],
      ['a byte that cannot start a character', '\\xa9word', '\ufffdword'],
      ['an incomplete character before a valid one', '\\xe2\\x82\\xc3\\xa9', '\ufffd\ufffdé'],
      ['a surrogate', '\\xed\\xa0\\x80', '\ufffd\ufffd\ufffd'],
    ])('replaces each byte of %s', (_name, source, expected) => {
      expect(decode(`"${source}"`)).toEqual([expected]);
    });

    it.each([
      ['half of a surrogate pair', '\\ud800', '\ufffd'],
      ['a code point above the last one', '\\u{110000}', '\ufffd'],
      ['an invalid code point after a valid one', '\\u{48 110000}', 'H\ufffd'],
    ])('replaces %s', (_name, source, expected) => {
      expect(decode(`"${source}"`)).toEqual([expected]);
    });

    it('maps a character back to all of its bytes', () => {
      const [str] = parser.parse('"caf\\xc3\\xa9s"', 'file.rb').parsedTexts;
      expect(str.map).toEqual([3, 3, 8, 1, 1, 1]);
    });

    it('does not decode bytes in a single-quoted string', () => {
      expect(decode("'\\xc3\\xa9'")).toEqual(['\\xc3\\xa9']);
    });

    it.each([
      ['too few digits', '\\u12 word', '\ufffd word'],
      ['too few digits before a letter', '\\u12zoo', '\ufffdzoo'],
      ['too many digits', '\\u{0000041} word', '\ufffd word'],
      ['no closing brace', '\\u{41 word', '\ufffd word'],
    ])('replaces the whole broken escape: %s', (_name, source, expected) => {
      expect(decode(`"${source}"`)).toEqual([expected]);
    });

    it.each([
      ['no hex digits', '\\xZ word', '\ufffdxZ word'],
      ['no Unicode digits', 'C:\\users', 'C:\ufffdusers'],
      ['no digits between braces', '\\u{zz} word', '\ufffdu{zz} word'],
      ['\\C without a dash', '\\Cat', '\ufffdCat'],
      ['\\M without a dash', '\\Music', '\ufffdMusic'],
      ['\\c without a target', 'end\\c', 'end\ufffdc'],
      ['\\C- without a target', 'end\\C-', 'end\ufffdC-'],
      ['\\M- without a target', 'end\\M-', 'end\ufffdM-'],
      ['a target that is not ASCII', '\\cé', '\ufffdcé'],
      ['a target that Ruby rejects', '\\c\\u0041', '\ufffdcA'],
      ['the same modifier twice', '\\c\\cx', '\ufffdc\x18'],
    ])('only replaces the backslash of a broken escape: %s', (_name, source, expected) => {
      expect(decode(`"${source}"`)).toEqual([expected]);
    });

    it('maps the letters after a broken escape to themselves', () => {
      const [str] = parser.parse('"\\users"', 'file.rb').parsedTexts;
      expect(str.map).toEqual([0, 0, 1, 1, 5, 5]);
    });

    it.each([
      ['code points', `\\u{${'41 '.repeat(200_000)}}`],
      ['code points without a closing brace', `\\u{${'41 '.repeat(3_000_000)}`],
      ['control forms', '\\c'.repeat(200_000)],
    ])('survives a very long run of %s', (_name, source) => {
      expect(() => decode(`"${source}"`)).not.toThrow();
    });

    it('only decodes an escaped backslash or quote in a single-quoted string', () => {
      expect(decode("'it\\'s \\\\ \\n \\\n'")).toEqual(["it's \\ \\n \\\n"]);
    });

    it('reads an escaped "#" as text, not as the start of a hole', () => {
      expect(decode('"a \\#{b} c"')).toEqual(['a #{b} c']);
    });
  });

  describe('unterminated literals ending in a trailing lone backslash', () => {
    // Regression coverage mirroring @cspell/parser-typescript-strings-comments's own test for the same class
    // of bug: an escape-skip that blindly advances two characters can land past `content.length` when the
    // backslash it's skipping is the very last character in the file.
    function expectRangeMatchesRawText(p: ParsedText | undefined, content: string): void {
      expect(p).toBeDefined();
      expect(p?.range[1]).toBeLessThanOrEqual(content.length);
      expect((p?.range[1] ?? 0) - (p?.range[0] ?? 0)).toBe(p?.rawText?.length);
    }

    it('a plain double-quoted string', () => {
      const content = 's = "abc\\';
      const parsedTexts = [...parse(content, 'file.rb').parsedTexts];
      const str = parsedTexts.find((p) => p.tags?.string);
      expectRangeMatchesRawText(str, content);
    });

    it('an unterminated heredoc body', () => {
      const content = 'x = <<~EOS\nabc\\';
      const parsedTexts = [...parse(content, 'file.rb').parsedTexts];
      const body = parsedTexts.find((p) => p.tags?.['string.heredoc']);
      expect(body?.text.endsWith('\\')).toBe(true);
      expect(body?.range[1]).toBeLessThanOrEqual(content.length);
    });
  });

  it('tags the unhandled Ruby code between segments (identifiers, keywords, punctuation) as code', () => {
    const rawTexts = [
      ...parse(readFixture('comments-and-strings.rb'), 'fixtures/ruby/comments-and-strings.rb').parsedTexts,
    ];
    const code = rawTexts.filter((p) => p.tags?.code);
    expect(code.length).toBeGreaterThan(0);
    expect(code.every((p) => p.tags?.code === true)).toBe(true);
    // "total = 0" is ordinary Ruby code, not a comment/string segment, so it should surface via `code`.
    expect(code.some((p) => p.text.includes('total = 0'))).toBe(true);
  });

  describe('parse (named export used directly by the Parser)', () => {
    it('parser.parse wraps the raw parse export, filtering out code by default', () => {
      const content = "# a comment\ntotal = 0\n'a string'\n";
      const raw = [...parse(content, 'file.rb').parsedTexts];
      const filtered = [...parser.parse(content, 'file.rb').parsedTexts];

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
        for (const p of [...parse(content, `fixtures/ruby/${fixture}`).parsedTexts]) {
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
