import type { ParsedText } from '@cspell/cspell-types';
import type { DecodedText } from '@internal/utils';
import { createCodeTagsEmitter, joinDecodedParts, stripCommentMarkers } from '@internal/utils';

import { decodeEscapes, findEscapeEnd } from './escapes.ts';
import { TAGS } from './tags.ts';

const TEXT_BLOCK_QUOTES = '"""';

/**
 * Strips the quotes from the `rawText` of a literal and decodes its escapes.
 *
 * `hasClose` must come from the scan itself: an unterminated literal can also end with a quote character, such as `"abc\"`.
 */
function decodeLiteral(rawText: string, quotes: string, hasClose: boolean): DecodedText {
  const contentEnd = hasClose ? rawText.length - quotes.length : rawText.length;
  return joinDecodedParts([
    { rawText: quotes, text: '' },
    ...decodeEscapes(rawText.slice(quotes.length, contentEnd), quotes === TEXT_BLOCK_QUOTES),
    { rawText: rawText.slice(contentEnd), text: '' },
  ]);
}

/**
 * Scans Java source for comments and character/string/text-block literals, tagging everything else as
 * `code`.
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
      // A `"` starts a text block only when followed by two more `"` characters (a fixed 3-quote opening
      // delimiter); otherwise it falls through to an ordinary `"..."` string. See CONTRIBUTING.md for why
      // the look-ahead needs both extra characters.
      if (c === '"') {
        if (n === '"' && content[this.i + 2] === '"') {
          yield this.scanJavaTextBlock();
        } else {
          yield this.scanQuotedString('"');
        }
        continue;
      }
      if (c === "'") {
        yield this.scanQuotedString("'");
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

  /** A `/* ... *\/` block comment. `/** ... *\/` (Javadoc) is additionally tagged `comment.block.doc`. */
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

  /** A plain `'...'` char literal or `"..."` string literal - no interpolation in either form. */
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
        i = findEscapeEnd(content, i);
        continue;
      }
      i++;
    }
    const end = closed ? i + 1 : i;
    const rawText = content.slice(start, end);
    const tag = quote === "'" ? TAGS.STRING_SINGLE : TAGS.STRING_DOUBLE;
    const { text, map } = decodeLiteral(rawText, quote, closed);
    this.i = end;
    return { text, rawText, map, range: [start, end], tags: tag };
  }

  /** A Java 15+ text block: `"""..."""`, a fixed 3-quote delimiter on both ends. */
  private scanJavaTextBlock(): ParsedText {
    const { content } = this;
    const start = this.i;
    let i = start + 3;
    let closed = false;
    while (i < content.length) {
      if (content[i] === '\\') {
        i = findEscapeEnd(content, i);
        continue;
      }
      if (content[i] === '"' && content[i + 1] === '"' && content[i + 2] === '"') {
        i += 3;
        closed = true;
        break;
      }
      i++;
    }
    const end = i;
    const rawText = content.slice(start, end);
    const { text, map } = decodeLiteral(rawText, TEXT_BLOCK_QUOTES, closed);
    this.i = end;
    return { text, rawText, map, range: [start, end], tags: TAGS.STRING_TEXT_BLOCK };
  }
}
