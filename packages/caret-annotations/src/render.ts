import type { ReplacementMap } from './types.ts';

export interface RenderSettings {
  tabWidth: number;
  replacements: ReplacementMap | undefined;
}

interface RenderedText {
  text: string;
  /** The column of each UTF-16 code unit of the original, and of its end. */
  columns: number[];
}

const placeholder = '\u25cc';

const regExpMark = /^\p{Mark}$/u;
const regExpIgnorable = /^\p{Default_Ignorable_Code_Point}$/u;
const regExpTrailingSpace = /(?<!\p{White_Space})\p{White_Space}+$/u;

/** Renders text as it's shown in a row, by the rules in "Columns" of the format. */
export function renderText(text: string, startColumn: number, settings: RenderSettings): RenderedText {
  const columns: number[] = [];
  let rendered = '';
  let column = startColumn;

  for (const char of text) {
    for (let i = 0; i < char.length; ++i) columns.push(column);
    const shown = settings.replacements?.get(char) ?? standardReplacement(char, column, settings.tabWidth);
    // The placeholder is drawn together with its mark, so it takes no column of its own.
    rendered += needsPlaceholder(char) ? placeholder + shown : shown;
    column += countCodePoints(shown);
  }

  columns.push(column);
  return { text: rendered, columns };
}

/** Writes one output line: the prefix, then the text at its column. */
export function formatRow(prefix: string, column: number, text: string): string {
  return trimEndSpace(`${prefix} ${' '.repeat(column)}${text}`);
}

/** Removes the White_Space characters at the end of a text. `trimEnd` uses a slightly different set. */
export function trimEndSpace(text: string): string {
  return text.replace(regExpTrailingSpace, '');
}

function standardReplacement(char: string, column: number, tabWidth: number): string {
  const code = char.codePointAt(0) ?? 0;
  if (code >= 0x20 && code < 0x7f) return char;
  if (code === 0x09) return ' '.repeat(tabWidth - (column % tabWidth));
  if (code < 0x20) return String.fromCodePoint(0x2400 + code);
  if (code === 0x7f) return '\u2421';
  if (code === 0x85 || code === 0x2028 || code === 0x2029) return '\u2424';
  if (code < 0xa0) return '\ufffd';
  if (code === 0xad) return '\u2027';
  return regExpIgnorable.test(char) ? '\u2b1a' : char;
}

function needsPlaceholder(char: string): boolean {
  return char > '\u007f' && regExpMark.test(char) && !regExpIgnorable.test(char);
}

function countCodePoints(text: string): number {
  let count = 0;
  for (const _ of text) ++count;
  return count;
}
