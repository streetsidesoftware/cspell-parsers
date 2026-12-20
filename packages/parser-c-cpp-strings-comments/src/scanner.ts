import type { ParsedText, SourceMap } from '@cspell/cspell-types';
import type { DecodedText } from '@internal/utils';
import { createCodeTagsEmitter, joinDecodedParts, stripCommentMarkers } from '@internal/utils';

import { decodeEscapes } from './escapes.ts';
import { TAGS } from './tags.ts';

/**
 * Strips a line comment's marker (`//`, or a Doxygen doc marker - `///` or `//!`) - and one following space,
 * if present - from `rawText`. Unlike `@internal/utils`'s `stripCommentMarkers`, this takes the marker's
 * length explicitly, since this scanner has two possible line-comment marker lengths, not just one.
 */
function stripLineMarker(rawText: string, markerLen: number): { text: string; map: SourceMap } {
  let skip = markerLen;
  if (rawText[skip] === ' ') skip++;
  return { text: rawText.slice(skip), map: [skip, 0] };
}

/**
 * Strips a fixed-length opening/closing delimiter pair (quotes, or a raw string's `R"delim(`/`)delim"`) from
 * `rawText`. `hasClose` must come from the scan itself (whether it actually found a closing delimiter, vs.
 * running off the end of the file) - it can't be inferred from `rawText`'s length alone, since a well-formed
 * literal can end exactly at EOF.
 */
function stripDelimited(
  rawText: string,
  openLen: number,
  closeLen: number,
  hasClose: boolean,
): { text: string; map: SourceMap } {
  const contentEnd = hasClose ? rawText.length - closeLen : rawText.length;
  const text = rawText.slice(openLen, contentEnd);
  const map: SourceMap = [openLen, 0];
  if (text.length) map.push(text.length, text.length);
  if (hasClose) map.push(closeLen, 0);
  return { text, map };
}

/**
 * Strips the quotes from `rawText` and decodes its escapes.
 *
 * See `stripDelimited` for `hasClose`.
 */
function decodeQuotedString(rawText: string, hasClose: boolean, isWide: boolean): DecodedText {
  const quoted = hasClose ? rawText.slice(1, -1) : rawText.slice(1);
  const decoded = joinDecodedParts(decodeEscapes(quoted, isWide));
  const map = [1, 0, ...decoded.map];
  if (hasClose) map.push(1, 0);
  return { text: decoded.text, map };
}

/** Matches the quote that opens a literal with the prefix `L`, `u` or `U`, as in `L"text"`. */
const WIDE_QUOTE = /(?<=(?<![A-Za-z0-9_])[LuU])["']/y;

function isWideQuote(content: string, i: number): boolean {
  WIDE_QUOTE.lastIndex = i;
  return WIDE_QUOTE.test(content);
}

/**
 * Matches the `"` that opens a file name, as in `#include "dir\new.h"` or `import "dir\new.h"`.
 *
 * A backslash in a file name isn't an escape.
 */
const FILE_NAME_QUOTE =
  /(?<=#[ \t]*(?:include|include_next|import|embed)[ \t]*|^[ \t]*(?:export[ \t]+)?import[ \t]*|\b__has_(?:include|include_next|embed)[ \t]*\([ \t]*)"/my;

function isFileNameQuote(content: string, i: number): boolean {
  FILE_NAME_QUOTE.lastIndex = i;
  return FILE_NAME_QUOTE.test(content);
}

/**
 * Advances past a backslash and the character after it, without stepping beyond `content.length` - a trailing
 * backslash with nothing after it (an unterminated literal ending mid-escape) has nothing left to escape, so
 * this just lands on the end of `content` instead of one past it.
 */
function skipEscape(content: string, i: number): number {
  return Math.min(i + 2, content.length);
}

/**
 * Finds the quote before `end` that closes the one at `start`, or returns -1.
 *
 * An escaped quote doesn't close it.
 */
function findClosingQuote(content: string, start: number, end: number): number {
  const quote = content[start];
  let i = start + 1;
  while (i < end) {
    if (content[i] === quote) return i;
    i = content[i] === '\\' ? skipEscape(content, i) : i + 1;
  }
  return -1;
}

function isIdentChar(ch: string | undefined): boolean {
  return !!ch && /[A-Za-z0-9_]/.test(ch);
}

/** Matches the `#` of an `#error` or `#warning` directive, at the start of a line. */
const MESSAGE_DIRECTIVE = /(?<=^[ \t]*)#[ \t]*(?:error|warning)\b/my;

/**
 * Finds the end of the line at `i`.
 *
 * A line that ends in a backslash goes on in the next one.
 */
function findLogicalLineEnd(content: string, i: number): number {
  let start = i;
  let end = content.indexOf('\n', start);
  while (end !== -1 && content.slice(start, end).trimEnd().endsWith('\\')) {
    start = end + 1;
    end = content.indexOf('\n', start);
  }
  return end === -1 ? content.length : end;
}

/** Scans C/C++ source for comments and string/char literals, tagging everything else as `code`. */
export class Scanner {
  private i = 0;
  /** The position of the last `'` read as a digit separator, so a run of them is checked in linear time. */
  private lastDigitSeparator = -1;
  /**
   * The end of the last `#error` or `#warning` line.
   *
   * The message on that line is free text, so its quotes don't have to be in pairs.
   */
  private messageEnd = -1;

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
      const rawString = this.tryScanCppRawString();
      if (rawString) {
        yield rawString;
        continue;
      }
      const isInMessage = this.i < this.messageEnd;
      if (c === '#' && !isInMessage) this.checkMessageDirective();
      if (isInMessage && c === '\\' && (n === '"' || n === '\\')) {
        this.i = skipEscape(content, this.i);
        continue;
      }
      if (c === '"' && !(isInMessage && this.isLoneQuoteInMessage())) {
        yield this.scanQuotedString('"');
        continue;
      }
      if (c === "'" && !isInMessage && !this.isDigitSeparator()) {
        yield this.scanQuotedString("'");
        continue;
      }

      this.i++;
    }
  }

  private checkMessageDirective(): void {
    MESSAGE_DIRECTIVE.lastIndex = this.i;
    if (MESSAGE_DIRECTIVE.test(this.content)) this.messageEnd = findLogicalLineEnd(this.content, this.i);
  }

  /**
   * Reports whether the `"` at `i` has no closing `"` in the same message.
   *
   * Such a quote is part of the text, as in `#warning a 5" screen`.
   */
  private isLoneQuoteInMessage(): boolean {
    return findClosingQuote(this.content, this.i, this.messageEnd) === -1;
  }

  /**
   * Reports whether the `'` at `i` is a digit separator (C++14, C23), as in `1'000'000` or `0xFF'FF`.
   * It is when it continues a number: the token before it starts with a digit, or `.` and a digit.
   * The walk back stops at the nearest `'`: if that one was a separator, this is the same number.
   */
  private isDigitSeparator(): boolean {
    const { content, i } = this;
    if (!isIdentChar(content[i + 1])) return false;
    let start = i;
    while (start > 0 && /[A-Za-z0-9_.]/.test(content[start - 1] ?? '')) start--;
    let result: boolean;
    if (start > 0 && content[start - 1] === "'" && start - 1 === this.lastDigitSeparator) {
      result = true;
    } else {
      const first = content[start];
      result = /[0-9]/.test(first ?? '') || (first === '.' && /[0-9]/.test(content[start + 1] ?? ''));
    }
    if (result) this.lastDigitSeparator = i;
    return result;
  }

  /**
   * A `//` line comment, or a Doxygen doc-comment line - `///` (but not a `////`-or-more separator line) or
   * `//!`.
   */
  private scanLineComment(): ParsedText {
    const { content } = this;
    const start = this.i;
    const isTripleSlash = content[start + 2] === '/' && content[start + 3] !== '/';
    const isBangSlash = content[start + 2] === '!';
    const isDoc = isTripleSlash || isBangSlash;
    const markerLen = isDoc ? 3 : 2;
    const newlineIndex = content.indexOf('\n', start);
    const end = newlineIndex === -1 ? content.length : newlineIndex;
    const rawText = content.slice(start, end);
    const { text, map } = stripLineMarker(rawText, markerLen);
    this.i = end;
    return { text, rawText, map, range: [start, end], tags: isDoc ? TAGS.COMMENT_LINE_DOC : TAGS.COMMENT_LINE };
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

  /** A plain `'...'` (char literal) or `"..."` (string literal), no interpolation. */
  private scanQuotedString(quote: string): ParsedText {
    const { content } = this;
    const start = this.i;
    const closeIndex = findClosingQuote(content, start, content.length);
    const closed = closeIndex !== -1;
    const end = closed ? closeIndex + 1 : content.length;
    const rawText = content.slice(start, end);
    const tag = quote === "'" ? TAGS.STRING_SINGLE : TAGS.STRING_DOUBLE;
    const { text, map } = isFileNameQuote(content, start)
      ? stripDelimited(rawText, 1, 1, closed)
      : decodeQuotedString(rawText, closed, isWideQuote(content, start));
    this.i = end;
    return { text, rawText, map, range: [start, end], tags: tag };
  }

  /**
   * A C++11 raw string: optional `u8`/`u`/`U`/`L` prefix, then `R"delim(...)delim"` (`delim` up to 16 chars).
   * Requires a non-identifier character before the prefix so this can't misfire mid-identifier (e.g. one
   * ending in `R`). Returns `undefined` without consuming input on a non-match. Safe to always attempt on
   * `.c` files too - real C never contains this syntax.
   */
  private tryScanCppRawString(): ParsedText | undefined {
    const { content } = this;
    const prev = content[this.i - 1];
    if (isIdentChar(prev)) return undefined;
    const match = /^(?:u8|u|U|L)?R"/.exec(content.slice(this.i, this.i + 4));
    if (!match) return undefined;

    const start = this.i;
    const prefixLen = match[0].length;
    const delimStart = start + prefixLen;
    let j = delimStart;
    while (j < content.length && content[j] !== '(' && j - delimStart < 17) j++;
    if (content[j] !== '(') return undefined;

    const delim = content.slice(delimStart, j);
    const closer = ')' + delim + '"';
    const closeIndex = content.indexOf(closer, j + 1);
    const closed = closeIndex !== -1;
    const end = closed ? closeIndex + closer.length : content.length;
    const rawText = content.slice(start, end);
    const openLen = prefixLen + delim.length + 1;
    const { text, map } = stripDelimited(rawText, openLen, closer.length, closed);
    this.i = end;
    return { text, rawText, map, range: [start, end], tags: TAGS.STRING_RAW };
  }
}
