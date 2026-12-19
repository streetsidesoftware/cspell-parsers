import type { ReplacementMap } from './types.ts';

export interface RenderSettings {
  tabWidth: number;
  replacements: ReplacementMap | undefined;
}

export interface RenderedText {
  text: string;
  /** The column of each UTF-16 code unit of the original, and of its end. */
  columns: number[];
  /** The offset in `text` of each UTF-16 code unit of the original, and of its end. */
  offsets: number[];
}

const placeholder = '\u25cc';

const regExpVisibleMark = /^[\p{Mark}--\p{Default_Ignorable_Code_Point}]$/v;
const regExpIgnorable = /^\p{Default_Ignorable_Code_Point}$/v;

/** Renders text as it's shown in a caret file. */
export function renderText(text: string, startColumn: number, settings: RenderSettings): RenderedText {
  const columns: number[] = [];
  const offsets: number[] = [];
  let rendered = '';
  let column = startColumn;

  for (const char of text) {
    for (let i = 0; i < char.length; ++i) {
      columns.push(column);
      offsets.push(rendered.length);
    }
    const shown = settings.replacements?.get(char) ?? standardReplacement(char, column, settings.tabWidth);
    // The placeholder is drawn together with its mark, so it takes no column of its own.
    rendered += needsPlaceholder(char) ? placeholder + shown : shown;
    column += countCodePoints(shown);
  }

  columns.push(column);
  offsets.push(rendered.length);
  return { text: rendered, columns, offsets };
}

/** Renders each text on its own, then joins them with a separator that's shown as it is. */
export function renderJoined(texts: readonly string[], separator: string, settings: RenderSettings): RenderedText {
  const columns: number[] = [];
  const offsets: number[] = [];
  let rendered = '';
  let column = 0;

  for (const [index, text] of texts.entries()) {
    if (index) {
      for (let i = 0; i < separator.length; ++i) {
        columns.push(column++);
        offsets.push(rendered.length + i);
      }
      rendered += separator;
    }
    const part = renderText(text, 0, settings);
    for (let i = 0; i < text.length; ++i) {
      columns.push(column + part.columns[i]);
      offsets.push(rendered.length + part.offsets[i]);
    }
    rendered += part.text;
    column += part.columns[text.length];
  }

  columns.push(column);
  offsets.push(rendered.length);
  return { text: rendered, columns, offsets };
}

/** Writes one output line: the prefix, then the text at its column. */
export function formatRow(prefix: string, column: number, text: string): string {
  return `${prefix} ${' '.repeat(column)}${text}`.trimEnd();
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
  return char > '\u007f' && regExpVisibleMark.test(char);
}

function countCodePoints(text: string): number {
  let count = 0;
  for (const _ of text) ++count;
  return count;
}
