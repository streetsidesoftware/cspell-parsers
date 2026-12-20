import { describe, expect, it } from 'vitest';

import { lookupUnicodeName } from './unicodeNames.ts';

// cspell:ignore ALEF TSADI LAMDA DIALYTIKA TONOS MADDA DOTLESS SCHWA

describe('lookupUnicodeName', () => {
  it.each`
    name                                                  | expected    | comment
    ${'BULLET'}                                           | ${'\u2022'} | ${'a symbol'}
    ${'NO-BREAK SPACE'}                                   | ${'\u00a0'} | ${'a space'}
    ${'LATIN SMALL LETTER A'}                             | ${'a'}      | ${'a basic letter'}
    ${'LATIN CAPITAL LETTER Z'}                           | ${'Z'}      | ${'a basic capital'}
    ${'LATIN SMALL LETTER E WITH ACUTE'}                  | ${'\u00e9'} | ${'an accent'}
    ${'LATIN CAPITAL LETTER E WITH ACUTE'}                | ${'\u00c9'} | ${'a capital with an accent'}
    ${'LATIN SMALL LETTER A WITH CIRCUMFLEX AND ACUTE'}   | ${'\u1ea5'} | ${'two accents'}
    ${'LATIN SMALL LETTER O WITH STROKE'}                 | ${'\u00f8'} | ${'a listed name with WITH'}
    ${'LATIN SMALL LETTER O WITH STROKE AND ACUTE'}       | ${'\u01ff'} | ${'a listed name with two marks'}
    ${'LATIN CAPITAL LETTER AE WITH ACUTE'}               | ${'\u01fc'} | ${'an accent on a listed letter'}
    ${'LATIN SMALL LETTER SHARP S'}                       | ${'\u00df'} | ${'a small letter without a one-letter capital'}
    ${'LATIN CAPITAL LETTER SHARP S'}                     | ${'\u1e9e'} | ${'its own capital'}
    ${'LATIN SMALL LETTER SCHWA'}                         | ${'\u0259'} | ${'a small letter from another block'}
    ${'LATIN CAPITAL LETTER SCHWA'}                       | ${'\u018f'} | ${'its capital'}
    ${'LATIN SMALL LETTER DOTLESS I'}                     | ${'\u0131'} | ${'a small letter that shares its capital'}
    ${'LATIN CAPITAL LETTER I WITH DOT ABOVE'}            | ${'\u0130'} | ${'a capital whose small letter is two characters'}
    ${'GREEK CAPITAL LETTER LAMDA'}                       | ${'\u039b'} | ${'Greek'}
    ${'GREEK SMALL LETTER IOTA WITH DIALYTIKA AND TONOS'} | ${'\u0390'} | ${'Greek accents'}
    ${'CYRILLIC CAPITAL LETTER ZHE'}                      | ${'\u0416'} | ${'Cyrillic'}
    ${'HEBREW LETTER TSADI'}                              | ${'\u05e6'} | ${'Hebrew'}
    ${'ARABIC LETTER ALEF WITH MADDA ABOVE'}              | ${'\u0622'} | ${'Arabic'}
    ${'COMBINING ACUTE ACCENT'}                           | ${'\u0301'} | ${'a separate accent'}
    ${'COMBINING DIAERESIS'}                              | ${'\u0308'} | ${'a separate accent without ACCENT'}
  `('finds $comment: $name', ({ name, expected }) => {
    expect(lookupUnicodeName(name)).toBe(expected);
  });

  it.each`
    name                                   | comment
    ${''}                                  | ${'an empty name'}
    ${'GRINNING FACE'}                     | ${'a name that is not listed'}
    ${'bullet'}                            | ${'a name in small letters'}
    ${'LATIN CAPITAL LETTER LONG S'}       | ${'a capital that belongs to another letter'}
    ${'LATIN SMALL LETTER Q WITH ACUTE'}   | ${'a letter that has no such accent'}
    ${'LATIN SMALL LETTER E WITH SPARKLE'} | ${'an unknown accent'}
    ${'SNOWMAN WITH ACUTE'}                | ${'an unknown base letter'}
    ${'constructor'}                       | ${'the name of an object property'}
  `('gives undefined for $comment: "$name"', ({ name }) => {
    expect(lookupUnicodeName(name)).toBeUndefined();
  });

  it.each`
    name                                               | comment
    ${'A' + ' CAPITAL '.repeat(10_000) + 'B'}          | ${'CAPITAL'}
    ${'A' + ' CAPITAL '.repeat(1_000) + ' WITH ACUTE'} | ${'CAPITAL, with an accent'}
    ${'A' + ' WITH ACUTE'.repeat(10_000)}              | ${'WITH'}
  `('survives a long name that repeats $comment', ({ name }) => {
    expect(lookupUnicodeName(name)).toBeUndefined();
  });
});
