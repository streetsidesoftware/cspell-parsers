import { accentEntries, nameGroups } from './unicodeNameData.ts';

interface NameTables {
  readonly characters: ReadonlyMap<string, string>;
  readonly accents: ReadonlyMap<string, string>;
}

let tables: NameTables | undefined;

/**
 * Finds the character with a Unicode name, such as `é` for `LATIN SMALL LETTER E WITH ACUTE`.
 *
 * It knows common letters and symbols, not every name. It returns `undefined` for a name it doesn't know.
 *
 * Give the name in capitals.
 */
export function lookupUnicodeName(name: string): string | undefined {
  return lookupDirectly(name) ?? lookupCapitalLetter(name);
}

/** Finds any character that isn't worked out from its small letter. */
function lookupDirectly(name: string): string | undefined {
  return lookupBaseCharacter(name) ?? lookupCombiningAccent(name) ?? composeAccentedLetter(name);
}

/** Finds a listed character or a basic Latin letter. */
function lookupBaseCharacter(name: string): string | undefined {
  return getTables().characters.get(name) ?? lookupBasicLatinLetter(name);
}

function lookupBasicLatinLetter(name: string): string | undefined {
  const [, size, letter] = /^LATIN (SMALL|CAPITAL) LETTER ([A-Z])$/.exec(name) ?? [];
  return size === 'SMALL' ? letter?.toLowerCase() : letter;
}

/** Finds a separate accent, such as `COMBINING ACUTE ACCENT`. */
function lookupCombiningAccent(name: string): string | undefined {
  const prefix = 'COMBINING ';
  if (!name.startsWith(prefix)) return undefined;
  return getTables().accents.get(name.slice(prefix.length).replace(/ ACCENT$/, ''));
}

/** Builds a letter from its base letter and accents, such as `... E WITH CIRCUMFLEX AND ACUTE`. */
function composeAccentedLetter(name: string): string | undefined {
  const separator = ' WITH ';
  const baseEnd = name.indexOf(separator);
  if (baseEnd < 0) return undefined;

  const base = lookupBaseCharacter(name.slice(0, baseEnd));
  if (!base) return undefined;

  const { accents } = getTables();
  const marks = name
    .slice(baseEnd + separator.length)
    .split(' AND ')
    .map((accentName) => accents.get(accentName));
  if (marks.includes(undefined)) return undefined;
  return singleCharacter((base + marks.join('')).normalize('NFC'));
}

/** Finds a capital through its small letter. */
function lookupCapitalLetter(name: string): string | undefined {
  if (!name.includes(' CAPITAL ')) return undefined;
  const small = lookupDirectly(name.replace(' CAPITAL ', ' SMALL '));
  const capital = singleCharacter(small?.toUpperCase());
  // Some small letters share a capital: the capital of `ſ` is `S`.
  return capital !== small && capital?.toLowerCase() === small ? capital : undefined;
}

/**
 * Gives the text back if it is one character.
 *
 * Every character in the data is one UTF-16 code unit.
 */
function singleCharacter(text: string | undefined): string | undefined {
  return text?.length === 1 ? text : undefined;
}

function getTables(): NameTables {
  tables ??= {
    characters: new Map(nameGroups.flatMap(([prefix, entries]) => parseEntries(entries, prefix))),
    accents: new Map(parseEntries(accentEntries, '')),
  };
  return tables;
}

function parseEntries(entries: readonly string[], prefix: string): [name: string, character: string][] {
  const start = prefix && `${prefix} `;
  return entries
    .flatMap((line) => line.split(', '))
    .map((entry) => {
      const [name = '', hex = ''] = entry.split(':');
      return [start + name, String.fromCodePoint(parseInt(hex, 16))];
    });
}
