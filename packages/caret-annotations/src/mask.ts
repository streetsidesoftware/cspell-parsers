const regExpSpace = /\s/;

/**
 * Returns which code units of a line the mask shows: the text that isn't emitted.
 *
 * Whitespace that isn't emitted only counts between two characters that the mask shows.
 */
export function maskLine(text: string, isEmitted: boolean[]): boolean[] {
  const mask: boolean[] = [];
  let isTextBeforeMasked = false;

  while (mask.length < text.length) {
    const start = mask.length;
    let end = start;
    while (end < text.length && regExpSpace.test(text[end])) ++end;
    const isBetweenMaskedText = isTextBeforeMasked && end < text.length && !isEmitted[end];
    for (let i = start; i < end; ++i) mask.push(isBetweenMaskedText && !isEmitted[i]);
    if (end === text.length) break;
    isTextBeforeMasked = !isEmitted[end];
    mask.push(isTextBeforeMasked);
  }

  return mask;
}
