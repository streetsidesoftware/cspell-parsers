import type { ParsedText, SourceMap } from '@cspell/cspell-types';
import { createCodeTagsEmitter, joinDecodedParts } from '@internal/utils';

import type { StringKind } from './escapes.ts';
import { decodeEscapes, namedEscapeLength } from './escapes.ts';
import type { Tags } from './tags.ts';
import { TAGS } from './tags.ts';

/**
 * Composes a base quote-style tag with the `string.raw`/`string.interpolated` flags for a given prefix,
 * instead of declaring all twelve quote/raw/interpolated combinations as separate constants - `isRaw`/
 * `isInterpolated` are known once per string literal, not per character, so this costs nothing extra.
 */
function stringTags(base: Tags, isRaw: boolean, isInterpolated: boolean): Tags {
  if (!isRaw && !isInterpolated) return base;
  return {
    ...base,
    ...(isRaw ? TAGS.STRING_RAW_FLAG : undefined),
    ...(isInterpolated ? TAGS.STRING_INTERPOLATED_FLAG : undefined),
  };
}

/**
 * Strips a `#` line comment's marker - and one following space, if present - from `rawText`. Python has no
 * block-comment syntax, so unlike `@internal/utils`'s `stripCommentMarkers` (which handles both `//` and
 * `/* *\/`), this only ever needs the one-character line form.
 */
function stripLineComment(rawText: string): { text: string; map: SourceMap } {
  let skip = 1; // '#'
  if (rawText[skip] === ' ') skip++;
  return { text: rawText.slice(skip), map: [skip, 0] };
}

/**
 * Returns the index after the backslash at `content[i]` and the character it escapes.
 *
 * - A `\r\n` counts as one character.
 * - The index is never past the end of `content`, even when the backslash is the last character.
 *
 * Used for every string form, including raw (`r`-prefixed) ones - see `CONTRIBUTING.md` for why a raw
 * string's backslash still needs to be treated as "protecting" the next character when looking for the
 * closing quote, even though a raw string doesn't interpret the escape semantically.
 */
function skipEscape(content: string, i: number): number {
  const escapedLen = content.startsWith('\r\n', i + 1) ? 2 : 1;
  return Math.min(i + 1 + escapedLen, content.length);
}

/**
 * Returns the index after the escape that the backslash at `content[i]` starts in an f-string.
 *
 * A backslash doesn't escape a brace, so only the backslash is skipped when a brace follows it.
 */
function skipFStringEscape(content: string, i: number): number {
  const next = content[i + 1];
  return next === '{' || next === '}' ? i + 1 : skipEscape(content, i);
}

function isIdentChar(ch: string | undefined): boolean {
  return !!ch && /[A-Za-z0-9_]/.test(ch);
}

function isQuoteChar(ch: string | undefined): boolean {
  return ch === "'" || ch === '"';
}

/** First character of every valid string prefix - checked before the (slightly pricier) `detectStringPrefix`. */
const PREFIX_START_CHARS = new Set(['r', 'R', 'u', 'U', 'f', 'F', 'b', 'B']);

/**
 * The only string prefixes Python actually recognizes (case-insensitive) - a bare `r`/`u`/`f`/`b`, or a
 * 2-letter raw+bytes/raw+f-string combination in either order. `u` (a legacy Python-2-compatibility marker)
 * and no prefix at all behave identically today, so it's included here purely so it's recognized as a
 * prefix at all - `detectStringPrefix` never sets `isRaw`/`isF` for it, so it never affects tagging.
 */
const VALID_STRING_PREFIXES = new Set(['r', 'u', 'f', 'b', 'rb', 'br', 'rf', 'fr']);

interface StringPrefixInfo extends StringKind {
  /** Length of the prefix itself (0, 1, or 2) - callers add this to find the opening quote. */
  readonly prefixLen: number;
}

const NO_PREFIX: StringPrefixInfo = { prefixLen: 0, isRaw: false, isBytes: false, isF: false };

/**
 * Detects a valid string prefix starting at `content[i]`, immediately followed by a quote character, with a
 * word boundary before it (`content[i - 1]` isn't an identifier character) - so an ordinary identifier that
 * merely ends in `r`/`f`/`b`/`u` right before an unrelated quote elsewhere in the file is never mistaken
 * for a prefix. Mirrors the boundary-guarded prefix-detection pattern
 * `@cspell/parser-typescript-strings-comments`'s `tryScanRegExpCallArgs` uses for `RegExp(...)`.
 *
 * Tries the 2-letter combination first (greedily) so `rb`/`br`/`rf`/`fr` aren't cut short at their first
 * letter; a 1-letter prefix is only considered once the 2-letter one doesn't match a quote right after it.
 */
function detectStringPrefix(content: string, i: number): StringPrefixInfo | undefined {
  if (isIdentChar(content[i - 1])) return undefined;
  for (const prefixLen of [2, 1]) {
    const candidate = content.slice(i, i + prefixLen);
    if (candidate.length !== prefixLen) continue;
    const lower = candidate.toLowerCase();
    if (VALID_STRING_PREFIXES.has(lower) && isQuoteChar(content[i + prefixLen])) {
      return {
        prefixLen,
        isRaw: lower.includes('r'),
        isBytes: lower.includes('b'),
        isF: lower.includes('f'),
      };
    }
  }
  return undefined;
}

/** The closing delimiter of a string literal: `length` copies of `quote`. */
interface Delimiter {
  readonly quote: string;
  readonly length: number;
}

/** `true` if `delimiter` is at `content[i]`. */
function isClosingDelimiterAt(content: string, i: number, delimiter: Delimiter): boolean {
  const { quote, length } = delimiter;
  if (content[i] !== quote) return false;
  if (length === 1) return true;
  return content[i + 1] === quote && content[i + 2] === quote;
}

/** Scans Python source for comments and string literals, tagging everything else as `code`. */
export class Scanner {
  private i = 0;

  constructor(private readonly content: string) {}

  run(): Iterable<ParsedText> {
    const codeInjector = createCodeTagsEmitter(TAGS.CODE, this.content);
    return codeInjector(this.scanCode());
  }

  /**
   * Scans code from `this.i` to the end of the content, or to the end of an f-string's `{...}` hole.
   *
   * To scan a hole, give the closing delimiter of the f-string it's in. The scan then ends:
   *
   * - after the hole's `}`, or
   * - before the f-string's closing delimiter, when the hole's format spec is unterminated.
   */
  private *scanCode(fStringDelimiter?: Delimiter): Generator<ParsedText> {
    const { content } = this;
    let braceDepth = 0;
    // Counted apart from braces, so that an unclosed `(` or `[` doesn't hide the `}` that ends the hole.
    let bracketDepth = 0;
    let canStartFormatSpec = !!fStringDelimiter;

    while (this.i < content.length) {
      const c = content[this.i];

      if (c === '{') {
        braceDepth++;
        this.i++;
        continue;
      }
      if (c === '}') {
        if (fStringDelimiter && braceDepth === 0) {
          this.i++;
          return;
        }
        braceDepth--;
        this.i++;
        continue;
      }

      if (c === '(' || c === '[') {
        bracketDepth++;
        this.i++;
        continue;
      }
      if (c === ')' || c === ']') {
        bracketDepth = Math.max(0, bracketDepth - 1);
        this.i++;
        continue;
      }

      if (c === ':' && fStringDelimiter && canStartFormatSpec && braceDepth === 0 && bracketDepth === 0) {
        this.i++;
        const isHoleDone = yield* this.scanFormatSpec(fStringDelimiter);
        if (isHoleDone) return;
        canStartFormatSpec = false;
        continue;
      }

      if (c === '#') {
        yield this.scanLineComment();
        continue;
      }

      if (isQuoteChar(c)) {
        yield* this.scanString(NO_PREFIX);
        continue;
      }

      if (PREFIX_START_CHARS.has(c)) {
        const prefix = detectStringPrefix(content, this.i);
        if (prefix) {
          yield* this.scanString(prefix);
          continue;
        }
      }

      this.i++;
    }
  }

  /**
   * Scans a hole's format spec, from after its `:` through the `}` that ends the hole.
   *
   * - Only a nested `{...}` hole is code. The rest is literal text, so a `#` doesn't start a comment.
   * - Doubled braces aren't escapes here. They are only in the f-string's own text.
   * - An unterminated spec ends before the f-string's closing delimiter.
   * - A line break ends the spec but not the hole, unless it is escaped or the f-string is triple-quoted.
   *
   * Returns `false` when the hole goes on after the spec.
   */
  private *scanFormatSpec(fStringDelimiter: Delimiter): Generator<ParsedText, boolean> {
    const { content } = this;
    while (this.i < content.length) {
      const c = content[this.i];
      if (isClosingDelimiterAt(content, this.i, fStringDelimiter)) return true;
      if (c === '\\') {
        this.i = skipFStringEscape(content, this.i);
        continue;
      }
      this.i++;
      if (c === '}') return true;
      if (c === '\n' && fStringDelimiter.length === 1) return false;
      if (c === '{') yield* this.scanCode(fStringDelimiter);
    }
    return true;
  }

  private scanLineComment(): ParsedText {
    const { content } = this;
    const start = this.i;
    const newlineIndex = content.indexOf('\n', start);
    const end = newlineIndex === -1 ? content.length : newlineIndex;
    const rawText = content.slice(start, end);
    const { text, map } = stripLineComment(rawText);
    this.i = end;
    return { text, rawText, map, range: [start, end], tags: TAGS.COMMENT_LINE };
  }

  /** A string literal at `this.i`: the prefix's first character, or the opening quote when there's no prefix. */
  private *scanString(prefix: StringPrefixInfo): Generator<ParsedText> {
    const { content } = this;
    const { prefixLen, isRaw, isF } = prefix;
    const start = this.i;
    const quote = content[start + prefixLen];
    const isTriple = content[start + prefixLen + 1] === quote && content[start + prefixLen + 2] === quote;
    const delimiter: Delimiter = { quote, length: isTriple ? 3 : 1 };
    const openLen = prefixLen + delimiter.length;
    const baseTag = isTriple ? TAGS.STRING_TRIPLE : quote === "'" ? TAGS.STRING_SINGLE : TAGS.STRING_DOUBLE;
    const tag = stringTags(baseTag, isRaw, isF);

    this.i = start + openLen;
    if (isF) {
      yield* this.scanInterpolatedStringBody(start, openLen, delimiter, prefix, tag);
    } else {
      yield this.scanPlainStringBody(start, openLen, delimiter, prefix, tag);
    }
  }

  /**
   * A plain (non-`f`) string's body, scanned to the closing delimiter or EOF (see `skipEscape` for why raw
   * strings still escape-skip). A non-triple string doesn't stop early at a literal newline - real Python
   * would reject one, but this parser keeps scanning to the matching quote or EOF regardless.
   */
  private scanPlainStringBody(
    start: number,
    openLen: number,
    delimiter: Delimiter,
    kind: StringKind,
    tag: Tags,
  ): ParsedText {
    const { content } = this;
    let i = start + openLen;
    let closed = false;
    while (i < content.length) {
      if (content[i] === '\\') {
        i = skipEscape(content, i);
        continue;
      }
      if (isClosingDelimiterAt(content, i, delimiter)) {
        closed = true;
        break;
      }
      i++;
    }
    const end = closed ? i + delimiter.length : i;
    const rawText = content.slice(start, end);
    const { text, map } = joinDecodedParts([
      { rawText: content.slice(start, start + openLen), text: '' },
      ...decodeEscapes(content.slice(start + openLen, i), kind),
      { rawText: content.slice(i, end), text: '' },
    ]);
    this.i = end;
    return { text, rawText, map, range: [start, end], tags: tag };
  }

  /**
   * An `f`-prefixed string's body, split into fragments around `{...}` interpolation holes. Python f-strings
   * use bare `{`/`}`; a doubled `{{`/`}}` is a literal brace, not a hole.
   */
  private *scanInterpolatedStringBody(
    start: number,
    openLen: number,
    delimiter: Delimiter,
    kind: StringKind,
    tag: Tags,
  ): Generator<ParsedText> {
    const { content } = this;
    let i = start + openLen;
    let fragStart = i;
    for (;;) {
      if (i >= content.length) {
        yield* this.emitFragment(fragStart, i, kind, tag);
        this.i = i;
        return;
      }
      const c = content[i];
      if (c === '\\') {
        // The braces of a `\N{...}` escape aren't a hole. A raw f-string has no escapes.
        const namedLength = kind.isRaw ? 0 : namedEscapeLength(content, i);
        i = namedLength ? i + namedLength : skipFStringEscape(content, i);
        continue;
      }
      if (isClosingDelimiterAt(content, i, delimiter)) {
        yield* this.emitFragment(fragStart, i, kind, tag);
        i += delimiter.length;
        this.i = i;
        return;
      }
      if (c === '{') {
        if (content[i + 1] === '{') {
          i += 2;
          continue;
        }
        yield* this.emitFragment(fragStart, i, kind, tag);
        i++;
        this.i = i;
        yield* this.scanCode(delimiter);
        i = this.i;
        fragStart = i;
        continue;
      }
      if (c === '}' && content[i + 1] === '}') {
        i += 2;
        continue;
      }
      i++;
    }
  }

  /** Emits the part of an f-string's own text in `[start, end)`, unless it's empty. */
  private *emitFragment(start: number, end: number, kind: StringKind, tags: Tags): Generator<ParsedText> {
    if (end <= start) return;
    const rawText = this.content.slice(start, end);
    const { text, map } = joinDecodedParts(decodeEscapes(rawText, kind));
    yield { text, rawText, map, range: [start, end], tags };
  }
}
