/** A part of a text, as offsets in UTF-16 code units. */
export interface Span {
  start: number;
  /** The offset after the last character. */
  end: number;
}
