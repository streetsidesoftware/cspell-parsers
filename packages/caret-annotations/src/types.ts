/**
 * The start and end offsets of the text range in UTF-16 code units.
 *
 * The end is exclusive.
 */
export type TextRange = readonly [start: number, end: number];

/** A piece of the source text, and what to show for it. */
export interface Annotation {
  /**
   * Where the annotation is in the source.
   */
  readonly range: TextRange;

  /**
   * The text the range is transformed into.
   *
   * It can be left out when it's the same as the source.
   */
  readonly text?: string | undefined;

  /**
   * How the source maps to the transformed text.
   *
   * The values are pairs of lengths in UTF-16 code units: a span of the source, then the span of `text` it becomes.
   * Source that becomes nothing has `0` as its second length.
   *
   * A `0, 0` pair says that the next pair isn't a copy of the source, even when its two lengths are equal.
   *
   * The last pair can be left out when it copies the rest of the range.
   *
   * Without a map, the whole range becomes the whole text.
   */
  readonly map?: readonly number[] | undefined;

  /** What the text is, shown after the marks in the order given. */
  readonly labels: readonly string[];

  /** Anything else to show, as `name: value` rows below the labels. */
  readonly attributes?: Readonly<Record<string, string>> | undefined;
}

/**
 * Chooses how characters are shown.
 *
 * Any object with a `get` method works, such as a `Map`.
 */
export interface ReplacementMap {
  /**
   * Returns what to show for the character, or `undefined` for the standard replacement.
   *
   * The character is a single code point.
   */
  get(char: string): string | undefined;
}

/** The options of `caretText`. */
export interface CaretTextOptions {
  /**
   * Facts about the segment, such as the path of the source, to write at its start between two `---` lines.
   *
   * The text can be in any notation, such as YAML.
   */
  frontMatter?: string | undefined;

  /**
   * Text to write before the source lines and after any front matter, such as the path of the source.
   *
   * Each line of it becomes a `//` comment.
   */
  header?: string | undefined;

  /**
   * The number of lines that were left out before the source.
   *
   * They show as a marker, such as `@@ 19 lines @@`. None of the source is skipped.
   *
   * @default 0
   */
  omittedLinesBefore?: number | undefined;

  /**
   * The line number of the source's first line.
   *
   * By default, it's one more than `omittedLinesBefore`.
   *
   * It only has an effect when `showLineNumbers` is enabled.
   */
  startLineNumberingAt?: number | undefined;

  /**
   * Show the line number of each source line.
   *
   * @default false
   */
  showLineNumbers?: boolean | undefined;

  /**
   * The number of digits that the margin for line numbers has room for.
   *
   * A longer number widens the margin from its line on.
   *
   * @default 3
   */
  lineNumberMarginWidth?: number | undefined;

  /**
   * Omit the source lines that have no marks under them.
   *
   * @default true
   */
  collapse?: boolean | undefined;

  /**
   * The number of lines to keep before and after each line with marks when collapsing.
   *
   * @default 1
   */
  contextLines?: number | undefined;

  /**
   * The number of annotations to write under a source line before the line is repeated for the next ones.
   *
   * A repeated line starts with `^`.
   *
   * With 0, no line is repeated.
   *
   * @default 0
   */
  annotationsPerSourceLine?: number | undefined;

  /**
   * Show the mask: a row of `-` under the source text that no annotation emits.
   *
   * That's text outside every annotation, and text that an annotation's `map` turns into nothing.
   *
   * A line with such text isn't collapsed.
   *
   * @default false
   */
  showMask?: boolean | undefined;

  /**
   * Split the lines that are too wide for `lineWrappingWidth`.
   *
   * Source lines split earlier, to leave a margin for labels on the right.
   *
   * @default false
   */
  useLineWrapping?: boolean | undefined;

  /**
   * The width that lines are wrapped at, with the margins for line numbers and labels.
   *
   * It's a number of columns.
   *
   * It only has an effect when `useLineWrapping` is enabled.
   *
   * @default 120
   */
  lineWrappingWidth?: number | undefined;

  /**
   * The width of the margin for labels, on the right of the source lines.
   *
   * It's a number of columns, and part of `lineWrappingWidth`. Labels that don't fit next to the marks go below them.
   *
   * It only has an effect when `useLineWrapping` is enabled.
   *
   * @default 40
   */
  labelMarginWidth?: number | undefined;

  /**
   * The number of columns between tab stops.
   *
   * @default 4
   */
  tabWidth?: number | undefined;

  /** Characters to show differently from the standard, such as a no-break space to make visible. */
  replacements?: ReplacementMap | undefined;
}
