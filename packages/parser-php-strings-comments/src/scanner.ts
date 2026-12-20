import type { ParsedText, SourceMap } from '@cspell/cspell-types';
import type { DecodedPart, DecodedText } from '@internal/utils';
import { joinDecodedParts, stripCommentMarkers } from '@internal/utils';

import type { EscapedStringKind } from './escapes.ts';
import { decodeEscape, readEscape } from './escapes.ts';
import { TAGS } from './tags.ts';

/**
 * Strips a line comment's marker - PHP's own markers aren't a fixed length: `#` is 1 character, `//` is 2 -
 * and one following space, if present, from `rawText`. Unlike `@internal/utils`'s `stripCommentMarkers`
 * (used for block comments, whose marker is always `/*`), this takes the marker's length explicitly.
 */
function stripLineMarker(rawText: string, markerLen: number): { text: string; map: SourceMap } {
  let skip = markerLen;
  if (rawText[skip] === ' ') skip++;
  return { text: rawText.slice(skip), map: [skip, 0] };
}

/**
 * Strips a fixed-length opening/closing delimiter pair from `rawText` (quotes, or a heredoc/nowdoc's
 * `<<<ID\n` header and `ID` footer), and decodes the escapes between them by the rules of `kind`.
 * A nowdoc has no `kind`, since it has no escapes. A `closeLen` of 0 means the literal is unterminated.
 */
function decodeDelimited(
  rawText: string,
  openLen: number,
  closeLen: number,
  kind: EscapedStringKind | undefined,
): DecodedText {
  const contentEnd = rawText.length - closeLen;
  const content = rawText.slice(openLen, contentEnd);
  return joinDecodedParts([
    { rawText: rawText.slice(0, openLen), text: '' },
    ...(kind ? decodeContent(content, kind) : [{ rawText: content, text: content }]),
    { rawText: rawText.slice(contentEnd), text: '' },
  ]);
}

/** Splits the content of a string into plain text and decoded escapes. The code in a `{$...}` hole stays as is. */
function* decodeContent(content: string, kind: EscapedStringKind): Generator<DecodedPart> {
  let plainStart = 0;
  let i = 0;
  while (i < content.length) {
    if (kind !== 'single' && content.startsWith('{$', i)) {
      i = skipPhpBraceInterpolation(content, i);
      continue;
    }
    if (content[i] !== '\\') {
      i++;
      continue;
    }
    const rawText = readEscape(content, i);
    const text = decodeEscape(rawText, kind);
    if (text !== rawText) {
      const plain = content.slice(plainStart, i);
      yield { rawText: plain, text: plain };
      yield { rawText, text };
      plainStart = i + rawText.length;
    }
    i += rawText.length;
  }
  const plain = content.slice(plainStart);
  yield { rawText: plain, text: plain };
}

function isIdentChar(ch: string | undefined): boolean {
  return !!ch && /[A-Za-z0-9_]/.test(ch);
}

/**
 * Advances past a backslash escape (`\x` as one unit) without stepping beyond `content.length` - a trailing
 * backslash with nothing after it (an unterminated literal ending mid-escape) has nothing left to escape, so
 * this just lands on the end of `content` instead of one past it. Every backslash-skip in this file goes
 * through here so a `range`/`map` built from the resulting index never exceeds `content.length`.
 */
function skipEscape(content: string, i: number): number {
  return Math.min(i + 2, content.length);
}

/** Skips a single `'...'`/`"..."` run (backslash-escaping the next character), used inside PHP's `{$...}`. */
function skipSimpleQuoted(content: string, start: number, quote: string): number {
  let i = start + 1;
  while (i < content.length && content[i] !== quote) {
    i = content[i] === '\\' ? skipEscape(content, i) : i + 1;
  }
  return i < content.length ? i + 1 : i;
}

/**
 * Skips a PHP complex-interpolation `{$...}` hole inside a double-quoted string or heredoc, respecting
 * brace depth and any nested quotes (e.g. `"{$arr['key']}"`) - without this, the `'` in `'key'` would look
 * like the string's own closing quote to a naive scan. The hole's contents are skipped over as part of the
 * same string, not split out into their own `ParsedText` - see `CONTRIBUTING.md` for why.
 */
function skipPhpBraceInterpolation(content: string, start: number): number {
  let i = start;
  let depth = 0;
  while (i < content.length) {
    const c = content[i];
    if (c === '{') {
      depth++;
      i++;
      continue;
    }
    if (c === '}') {
      depth--;
      i++;
      if (depth === 0) return i;
      continue;
    }
    if (c === '"' || c === "'") {
      i = skipSimpleQuoted(content, i, c);
      continue;
    }
    if (c === '\\') {
      i = skipEscape(content, i);
      continue;
    }
    i++;
  }
  return i;
}

/**
 * Finds the next PHP open tag at or after `from`: `<?php` (case-insensitively, with a word-boundary check
 * so it doesn't misfire mid-identifier), `<?=` (short-echo), or a bare `<?`. Returns where the tag itself
 * starts and where PHP code starts right after it, or `undefined` if there's no more `<?` in the file.
 */
function findPhpOpenTag(content: string, from: number): { tagStart: number; codeStart: number } | undefined {
  const idx = content.indexOf('<?', from);
  if (idx === -1) return undefined;
  if (content.slice(idx, idx + 5).toLowerCase() === '<?php' && !isIdentChar(content[idx + 5])) {
    return { tagStart: idx, codeStart: idx + 5 };
  }
  if (content.startsWith('<?=', idx)) {
    return { tagStart: idx, codeStart: idx + 3 };
  }
  return { tagStart: idx, codeStart: idx + 2 };
}

/**
 * Scans PHP source for comments and string/heredoc/nowdoc literals (each tagged with its own specific tag),
 * and passes everything else through too - HTML markup as `html`, and any PHP code that isn't a comment or
 * string literal (identifiers, keywords, punctuation, numbers, tag delimiters) as `code` - so every byte of
 * the file ends up in exactly one `ParsedText`.
 *
 * PHP alone among this repo's split-out language families has a genuine two-mode structure: a file toggles
 * between HTML markup (passed through as `html`) and PHP code at `<?php`/`<?=`/`<?` and `?>` boundaries.
 * `run`/`scanPhpDocument` drive that toggle; `scanCode` handles everything inside a PHP region. `run` also
 * fills in the `code`-tagged gaps between what `scanPhpDocument`/`scanCode` themselves yield, via `j` - a
 * second cursor trailing `i`, marking how far the emitted segments have covered so far.
 */
export class Scanner {
  private j = 0;
  private i = 0;

  constructor(private readonly content: string) {}

  *run(): Generator<ParsedText> {
    for (const parsed of this.scanPhpDocument()) {
      const codeSegment = this.emitCodeSegment(parsed);
      if (codeSegment) yield codeSegment;
      yield parsed;
    }
    if (this.j < this.content.length) {
      const text = this.content.slice(this.j, this.content.length);
      yield { text, rawText: text, range: [this.j, this.content.length], tags: TAGS.CODE };
      this.j = this.content.length;
      this.i = this.content.length;
    }
  }

  private emitCodeSegment(t: ParsedText): ParsedText | undefined {
    if (t.range[0] === this.j) {
      this.j = t.range[1];
      return undefined;
    }
    const text = this.content.slice(this.j, t.range[0]);
    const p: ParsedText = { text, rawText: text, range: [this.j, t.range[0]], tags: TAGS.CODE };
    this.j = t.range[1];
    return p;
  }

  /**
   * Alternates between HTML markup (everything up to the next `<?php`/`<?=`/`<?`, tagged `html`) and a PHP
   * code region (handed to `scanCode` in `phpAware` mode, which returns control here as soon as it sees a
   * top-level `?>`, or otherwise runs to the end of the file).
   */
  private *scanPhpDocument(): Generator<ParsedText> {
    const { content } = this;
    while (this.i < content.length) {
      const tag = findPhpOpenTag(content, this.i);
      const htmlEnd = tag ? tag.tagStart : content.length;
      if (htmlEnd > this.i) {
        const text = content.slice(this.i, htmlEnd);
        yield { text, rawText: text, range: [this.i, htmlEnd], tags: TAGS.HTML };
      }
      if (!tag) {
        this.i = content.length;
        return;
      }
      this.i = tag.codeStart;
      yield* this.scanCode(true);
    }
  }

  /**
   * Scans PHP code from `this.i` to the end of the file, or until a top-level `?>` drops back to HTML
   * markup mode (leaving `this.i` just past the `?>`). Unlike a JS template literal or a C#-style
   * interpolated string, nothing here ever recurses back into `scanCode` for an interpolation hole - a
   * `"..."` string's or heredoc's `{$...}` hole is skipped over as opaque text by
   * `skipPhpBraceInterpolation`, not parsed as code - so there's no need to track brace depth at this level
   * at all.
   */
  private *scanCode(phpAware: boolean): Generator<ParsedText> {
    const { content } = this;

    while (this.i < content.length) {
      const c = content[this.i];

      if (phpAware && c === '?' && content[this.i + 1] === '>') {
        this.i += 2;
        return;
      }

      if (c === '/' && content[this.i + 1] === '/') {
        const result = this.scanLineComment(phpAware, false);
        yield result.parsedText;
        if (result.closesPhp) return;
        continue;
      }
      // "#[" is a PHP 8 attribute (#[Attribute]), not a comment - only a bare "#" starts a line comment.
      if (c === '#' && content[this.i + 1] !== '[') {
        const result = this.scanLineComment(phpAware, true);
        yield result.parsedText;
        if (result.closesPhp) return;
        continue;
      }
      if (c === '/' && content[this.i + 1] === '*') {
        yield this.scanBlockComment();
        continue;
      }
      if (c === '"' || c === "'") {
        yield this.scanQuotedString(c);
        continue;
      }
      if (content.startsWith('<<<', this.i)) {
        yield* this.scanHeredoc();
        continue;
      }

      this.i++;
    }
  }

  /**
   * A `//` or `#` line comment. Also handles a `?>` appearing mid-comment: PHP's own dialect drops back to
   * HTML mode right there, ending the comment early (without consuming the `?>` as part of its text) -
   * `closesPhp` tells the caller to stop `scanCode` immediately rather than keep looping.
   */
  private scanLineComment(phpAware: boolean, isHash: boolean): { parsedText: ParsedText; closesPhp: boolean } {
    const { content } = this;
    const start = this.i;
    const markerLen = isHash ? 1 : 2;

    let end = content.length;
    let closesPhp = false;
    for (let j = this.i; j < content.length; j++) {
      const ch = content[j];
      if (ch === '\n') {
        end = j;
        break;
      }
      if (phpAware && ch === '?' && content[j + 1] === '>') {
        end = j;
        closesPhp = true;
        break;
      }
    }

    const rawText = content.slice(start, end);
    const { text, map } = stripLineMarker(rawText, markerLen);
    this.i = closesPhp ? end + 2 : end;
    return { parsedText: { text, rawText, map, range: [start, end], tags: TAGS.COMMENT_LINE }, closesPhp };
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

  /**
   * A plain `'...'` string (no interpolation at all) or a `"..."` string (interpolation-aware: a `{$...}`
   * complex-interpolation hole is detected and skipped over as part of the same string, not split into a
   * separate fragment - see `CONTRIBUTING.md` for why).
   */
  private scanQuotedString(quote: string): ParsedText {
    const { content } = this;
    const start = this.i;
    const allowInterpolation = quote === '"';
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
      if (allowInterpolation && content[i] === '{' && content[i + 1] === '$') {
        i = skipPhpBraceInterpolation(content, i);
        continue;
      }
      i++;
    }
    const end = closed ? i + 1 : i;
    const rawText = content.slice(start, end);
    const tag = allowInterpolation ? TAGS.STRING_DOUBLE : TAGS.STRING_SINGLE;
    const { text, map } = decodeDelimited(rawText, 1, closed ? 1 : 0, allowInterpolation ? 'double' : 'single');
    this.i = end;
    return { text, rawText, map, range: [start, end], tags: tag };
  }

  /**
   * PHP `<<<ID ... ID` heredoc (interpolated, like a double-quoted string - same `{$...}`-skip-not-split
   * behavior) or `<<<'ID' ... ID` nowdoc (literal, like a single-quoted string - no interpolation at all).
   * Unlike a quoted string, the closing marker is matched as a whole line (`ID` at the start of a line, not
   * immediately followed by another identifier character, per PHP's flexible heredoc syntax), so nested
   * quotes/braces in the body never need the same nested-quote handling `scanQuotedString`'s interpolation
   * does.
   */
  private *scanHeredoc(): Generator<ParsedText> {
    const { content } = this;
    const start = this.i;
    let i = start + 3;
    while (content[i] === ' ' || content[i] === '\t') i++;

    let quote: string | undefined;
    if (content[i] === "'" || content[i] === '"') {
      quote = content[i];
      i++;
    }
    const idStart = i;
    while (i < content.length && /[A-Za-z0-9_]/.test(content[i])) i++;
    const id = content.slice(idStart, i);
    if (!id) {
      // Not a real heredoc after all - just consume the '<' and let ordinary scanning re-examine the rest.
      this.i = start + 1;
      return;
    }
    if (quote && content[i] === quote) i++;

    const lineEnd = content.indexOf('\n', i);
    const bodyStart = lineEnd === -1 ? content.length : lineEnd + 1;

    const closeRe = new RegExp(`^[ \\t]*${id}(?![A-Za-z0-9_])`, 'm');
    const rest = content.slice(bodyStart);
    const found = closeRe.exec(rest);
    const bodyEnd = found ? bodyStart + found.index : content.length;
    const markerEnd = found ? bodyEnd + found[0].length : content.length;

    const rawText = content.slice(start, markerEnd);
    const headerLen = bodyStart - start;
    const footerLen = markerEnd - bodyEnd;
    const isNowdoc = quote === "'";
    const { text, map } = decodeDelimited(rawText, headerLen, footerLen, isNowdoc ? undefined : 'heredoc');
    this.i = markerEnd;
    yield {
      text,
      rawText,
      map,
      range: [start, markerEnd],
      tags: isNowdoc ? TAGS.STRING_NOWDOC : TAGS.STRING_HEREDOC,
    };
  }
}
