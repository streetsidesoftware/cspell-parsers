import type { ParsedText } from '@cspell/cspell-types';
import type { DecodedPart, DecodedText } from '@internal/utils';
import { createCodeTagsEmitter, joinDecodedParts, stripCommentMarkers } from '@internal/utils';

import { TAGS } from './tags.ts';

/**
 * Advances past a backslash escape (`\x` as one unit) without stepping beyond `content.length` - a trailing
 * backslash with nothing after it (an unterminated literal ending mid-escape) has nothing left to escape, so
 * this just lands on the end of `content` instead of one past it.
 */
function skipEscape(content: string, i: number): number {
  return Math.min(i + 2, content.length);
}

/**
 * Scans Go source for comments and string/rune/raw-string literals, tagging everything else as `code`.
 *
 * Emits lazily via a generator rather than an array - nothing here needs eager draining to release a resource.
 */
export class Scanner {
  private i = 0;

  constructor(private readonly content: string) {}

  run(): Iterable<ParsedText> {
    const codeInjector = createCodeTagsEmitter(TAGS.CODE, this.content);
    return codeInjector(this.scanTagged());
  }

  private *scanTagged(): Generator<ParsedText> {
    const { content } = this;

    while (this.i < content.length) {
      const c = content[this.i];
      const n = content[this.i + 1];

      if (c === '/' && n === '/') {
        yield this.scanLineComment();
        continue;
      }
      if (c === '/' && n === '*') {
        yield this.scanBlockComment();
        continue;
      }
      if (c === '`') {
        yield this.scanGoRawString();
        continue;
      }
      if (c === '"' || c === "'") {
        yield this.scanQuotedString(c);
        continue;
      }

      this.i++;
    }
  }

  private scanLineComment(): ParsedText {
    const { content } = this;
    const start = this.i;
    const newlineIndex = content.indexOf('\n', start);
    const end = newlineIndex === -1 ? content.length : newlineIndex;
    const rawText = content.slice(start, end);
    const { text, map } = stripCommentMarkers(rawText);
    this.i = end;
    return { text, rawText, map, range: [start, end], tags: TAGS.COMMENT_LINE };
  }

  private scanBlockComment(): ParsedText {
    const { content } = this;
    const start = this.i;
    const closeIndex = content.indexOf('*/', start + 2);
    const end = closeIndex === -1 ? content.length : closeIndex + 2;
    const rawText = content.slice(start, end);
    const isDoc = rawText.startsWith('/**') && rawText.length >= 5;
    const { text, map } = stripCommentMarkers(rawText);
    this.i = end;
    return { text, rawText, map, range: [start, end], tags: isDoc ? TAGS.COMMENT_BLOCK_DOC : TAGS.COMMENT_BLOCK };
  }

  /** A `'...'` rune literal or `"..."` interpreted string literal - both use the same backslash-escape rules. */
  private scanQuotedString(quote: string): ParsedText {
    const { content } = this;
    const start = this.i;
    let i = start + 1;
    let closed = false;
    while (i < content.length) {
      if (content[i] === quote) {
        closed = true;
        break;
      }
      if (content[i] === '\\') {
        i = skipEscape(content, i);
        continue;
      }
      i++;
    }
    const end = closed ? i + 1 : i;
    const rawText = content.slice(start, end);
    const isRune = quote === "'";
    const tag = isRune ? TAGS.STRING_SINGLE : TAGS.STRING_DOUBLE;
    const { text, map } = stripQuotes(rawText, closed, isRune ? decodeRune : decodeString);
    this.i = end;
    return { text, rawText, map, range: [start, end], tags: tag };
  }

  /**
   * A Go raw string literal (`` `...` ``): no escapes and no interpolation. Go's own grammar disallows a
   * literal backtick inside a raw string at all, so the next backtick is unambiguously the close, with
   * nothing to skip over - notably simpler than a JS/TS template literal's backtick handling, which also has
   * to watch for `${...}` interpolation holes.
   */
  private scanGoRawString(): ParsedText {
    const { content } = this;
    const start = this.i;
    const closeIndex = content.indexOf('`', start + 1);
    const closed = closeIndex !== -1;
    const end = closed ? closeIndex + 1 : content.length;
    const rawText = content.slice(start, end);
    const { text, map } = stripQuotes(rawText, closed, keepAsWritten);
    this.i = end;
    return { text, rawText, map, range: [start, end], tags: TAGS.STRING_RAW };
  }
}

/**
 * Strips the quotes or backticks from a literal, and splits what's between them with `splitContent`.
 *
 * `hasClose` must come from the scan itself: an unterminated string can also end with a quote character, such as `"abc\"`.
 */
function stripQuotes(
  rawText: string,
  hasClose: boolean,
  splitContent: (content: string) => DecodedPart[],
): DecodedText {
  const contentEnd = hasClose ? rawText.length - 1 : rawText.length;
  return joinDecodedParts([
    { rawText: rawText.slice(0, 1), text: '' },
    ...splitContent(rawText.slice(1, contentEnd)),
    { rawText: rawText.slice(contentEnd), text: '' },
  ]);
}

/** Keeps the content of a raw string as one part, because it has no escapes. */
function keepAsWritten(content: string): DecodedPart[] {
  return [{ rawText: content, text: content }];
}

/** Decodes the escapes in a rune, where a byte escape is a whole character: `'\xe9'` is `é`. */
function decodeRune(content: string): DecodedPart[] {
  return decodeEscapes(content, (escapes) =>
    escapes.map((rawText) => ({ rawText, text: String.fromCharCode(byteValue(rawText)) })),
  );
}

/** Decodes the escapes in a string, where byte escapes are UTF-8: `"\xc3\xa9"` is `é`. */
function decodeString(content: string): DecodedPart[] {
  return decodeEscapes(content, decodeUtf8);
}

/**
 * The form of the escapes in the Go specification: a run of byte escapes above ASCII, or any other single escape.
 *
 * - Text that doesn't have this form, such as `\q` or `\x4`, stays as written.
 * - The value of a `\u` or `\U` escape is checked by `decodeCodePoint`.
 */
const ESCAPES =
  /((?:\\(?:[23][0-7]{2}|x[89a-fA-F][0-9a-fA-F]))+|\\(?:[abfnrtv\\'"]|[01][0-7]{2}|x[0-7][0-9a-fA-F]|u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}))/;

/** Splits `content` into plain text and decoded escapes, with `decodeBytes` for each run of byte escapes above ASCII. */
function decodeEscapes(content: string, decodeBytes: (escapes: string[]) => DecodedPart[]): DecodedPart[] {
  // Splitting on a capture group puts the escapes at the odd indexes.
  return content.split(ESCAPES).flatMap((rawText, i) => {
    if (i % 2 === 0) return [{ rawText, text: rawText }];
    if (/^\\(?:[23]|x[89a-fA-F])/.test(rawText)) return decodeBytes(splitByteEscapes(rawText));
    return [{ rawText, text: decodeEscape(rawText) }];
  });
}

/** Splits a run of byte escapes, each of which is 4 characters long. */
function splitByteEscapes(run: string): string[] {
  return run.match(/.{4}/g) ?? [];
}

const utf8Decoder = new TextDecoder('utf-8', { ignoreBOM: true });

/** Decodes byte escapes as UTF-8, with U+FFFD for each byte that isn't part of a valid character. */
function decodeUtf8(escapes: string[]): DecodedPart[] {
  const bytes = Uint8Array.from(escapes, byteValue);
  const parts: DecodedPart[] = [];
  let i = 0;
  while (i < bytes.length) {
    const end = i + utf8Length(bytes[i]);
    const text = end <= bytes.length ? utf8Decoder.decode(bytes.subarray(i, end)) : '';
    const isCharacter = [...text].length === 1;
    const next = isCharacter ? end : i + 1;
    parts.push({ rawText: escapes.slice(i, next).join(''), text: isCharacter ? text : '\ufffd' });
    i = next;
  }
  return parts;
}

/** The number of bytes in a UTF-8 character that starts with `firstByte`. */
function utf8Length(firstByte: number): number {
  if (firstByte >= 0xf0) return 4;
  if (firstByte >= 0xe0) return 3;
  if (firstByte >= 0xc0) return 2;
  return 1;
}

/** The value of an octal or `\x` escape. */
function byteValue(escape: string): number {
  return escape[1] === 'x' ? parseInt(escape.slice(2), 16) : parseInt(escape.slice(1), 8);
}

const SIMPLE_ESCAPES: Readonly<Record<string, string>> = {
  a: '\u0007',
  b: '\b',
  f: '\f',
  n: '\n',
  r: '\r',
  t: '\t',
  v: '\v',
  '\\': '\\',
  "'": "'",
  '"': '"',
};

/** Decodes one escape that isn't a byte above ASCII. */
function decodeEscape(escape: string): string {
  const kind = escape[1];
  if (kind in SIMPLE_ESCAPES) return SIMPLE_ESCAPES[kind];
  if (kind === 'u' || kind === 'U') return decodeCodePoint(escape);
  return String.fromCharCode(byteValue(escape));
}

/**
 * Decodes a `\u` or `\U` escape.
 *
 * Go doesn't allow surrogates or values past U+10FFFF, so they stay as written.
 */
function decodeCodePoint(escape: string): string {
  const codePoint = parseInt(escape.slice(2), 16);
  const isValid = codePoint <= 0x10ffff && !(codePoint >= 0xd800 && codePoint <= 0xdfff);
  return isValid ? String.fromCodePoint(codePoint) : escape;
}

// cspell:ignore abfnrtv
