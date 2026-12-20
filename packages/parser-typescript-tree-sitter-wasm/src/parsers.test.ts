import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { ParsedText } from '@cspell/cspell-types/Parser';
import { describe, expect, it } from 'vitest';

import { plugin } from './plugin.ts';
import { tags } from './tags.ts';

const fixturesDir = join(import.meta.dirname, '../fixtures');

const parser = plugin.getParser('typescript');
const parse = parser._parse;

/** Reads `fixtures/<parser name>/<file>`. */
function readFixture(fixturePath: string): string {
  return readFileSync(join(fixturesDir, fixturePath), 'utf8');
}

/** Parses the fixture with the parser its folder is named after. */
function parseFixture(fixturePath: string): ParsedText[] {
  const content = readFixture(fixturePath);
  return [...plugin.getParser(dirname(fixturePath)).parse(content, `fixtures/${fixturePath}`).parsedTexts];
}

function parseWith(fileType: string, content: string, filename: string): ParsedText[] {
  return [...plugin.getParser(fileType).parse(content, filename).parsedTexts];
}

function find(parsedTexts: ParsedText[], text: string): ParsedText {
  const found = parsedTexts.find((p) => p.text === text);
  if (!found) throw new Error(`Could not find parsed text: ${text}`);
  return found;
}

function findAll(parsedTexts: ParsedText[], text: string): ParsedText[] {
  return parsedTexts.filter((p) => p.text === text);
}

function findByRawText(parsedTexts: ParsedText[], rawText: string): ParsedText {
  const found = parsedTexts.find((p) => p.rawText === rawText);
  if (!found) throw new Error(`Could not find parsed text with rawText: ${rawText}`);
  return found;
}

/** The `identifier.<kind>` tag's kind, or `undefined` if `p` isn't tagged as any kind of identifier. */
function identifierKind(p: ParsedText): string | undefined {
  const key = Object.keys(p.tags ?? {}).find((tag) => tag.startsWith('identifier.'));
  return key?.slice('identifier.'.length);
}

describe('typescript parser', () => {
  it('preserves the filename and full content on the result', () => {
    const content = readFixture('typescript/tags.ts');
    const result = parser.parse(content, 'fixtures/typescript/tags.ts');

    expect(result.filename).toBe('fixtures/typescript/tags.ts');
    expect(result.content).toBe(content);
  });

  describe('tags.ts', () => {
    const parsedTexts = parseFixture('typescript/tags.ts');
    const content = readFixture('typescript/tags.ts');

    it('tags single- and double-quoted strings', () => {
      const single = findByRawText(parsedTexts, "'hello'");
      const double = findByRawText(parsedTexts, '"hello"');
      expect(single.text).toBe('hello');
      expect(single.tags).toEqual({ string: true, 'string.singleQuote': true });
      expect(double.text).toBe('hello');
      expect(double.tags).toEqual({ string: true, 'string.doubleQuote': true });
    });

    it('strips the quotes into rawText/map, leaving only the content in text', () => {
      const str = findByRawText(parsedTexts, "'hello'");
      expect(str.map).toEqual([1, 0, 5, 5, 1, 0]);
    });

    it('computes ranges relative to the original content', () => {
      const str = findByRawText(parsedTexts, "'hello'");
      expect(str.range).toEqual([content.indexOf("'hello'"), content.indexOf("'hello'") + "'hello'".length]);
    });

    it('tags template literal fragments and still walks embedded expressions', () => {
      expect(find(parsedTexts, 'hi ').tags).toEqual({ string: true, 'string.templateLiteral': true });
      expect(find(parsedTexts, ' bye').tags).toEqual({ string: true, 'string.templateLiteral': true });
      expect(find(parsedTexts, 'userName').tags).toEqual({ identifier: true, 'identifier.variable': true });
    });

    it('tags line and doc-block comments', () => {
      expect(find(parsedTexts, 'leading comment').tags).toEqual({ comment: true, 'comment.line': true });
      expect(find(parsedTexts, 'doc comment').tags).toEqual({
        comment: true,
        'comment.block': true,
        'comment.block.doc': true,
      });
    });

    it('strips the comment marker into rawText/map, leaving only the content in text', () => {
      const line = find(parsedTexts, 'leading comment');
      expect(line.rawText).toBe('// leading comment');
      expect(line.map).toEqual([3, 0]);

      const doc = find(parsedTexts, 'doc comment');
      expect(doc.rawText).toBe('/** doc comment */');
      expect(doc.map).toEqual([4, 0, 11, 11, 3, 0]);
    });

    it('tags identifiers with the kind of identifier they are', () => {
      expect(find(parsedTexts, 'Greeter').tags).toEqual({ identifier: true, 'identifier.type': true });
      expect(find(parsedTexts, 'sayHello').tags).toEqual({ identifier: true, 'identifier.property': true });
      expect(find(parsedTexts, 'greeting').tags).toEqual({ identifier: true, 'identifier.variable': true });
    });

    it('does not spell check keywords, punctuation, or numbers', () => {
      expect(parsedTexts.some((p) => p.text === 'const')).toBe(false);
      expect(parsedTexts.some((p) => p.text === '42')).toBe(false);
      expect(parsedTexts.some((p) => p.text === 'total')).toBe(true);
    });
  });

  describe('imports.ts', () => {
    const parsedTexts = parseFixture('typescript/imports.ts');
    const identifiers = parsedTexts.filter((p) => identifierKind(p) !== undefined);

    // cspell:ignore expl

    it('does not check an unaliased import name, at its declaration or anywhere it is referenced', () => {
      // `expl` is the module's own export name (import, re-export, and the `expl as myExport`
      // reference all resolve back to it) - it is never spell checked.
      expect(identifiers.some((p) => p.text === 'expl')).toBe(false);
    });

    it('checks the local alias of a renamed import', () => {
      const myExample = findAll(identifiers, 'myExample');
      expect(myExample.length).toBeGreaterThan(0);
      expect(myExample[0]?.tags).toEqual({ identifier: true, 'identifier.importBinding': true });
    });

    it('checks default and namespace import bindings, since their names are chosen locally', () => {
      expect(find(identifiers, 'defaultExport').tags).toEqual({ identifier: true, 'identifier.importBinding': true });
      expect(find(identifiers, 'namespaceImport').tags).toEqual({ identifier: true, 'identifier.importBinding': true });
    });

    it('checks a renamed export binding', () => {
      expect(find(identifiers, 'myExport').tags).toEqual({ identifier: true, 'identifier.exportBinding': true });
    });

    it('checks references to a renamed import used as a value', () => {
      const myExample = findAll(identifiers, 'myExample');
      expect(myExample.some((p) => identifierKind(p) === 'variable')).toBe(true);
    });

    it('tags a re-export source the same as an import source', () => {
      const specifiers = findAll(parsedTexts, './example.js');
      expect(specifiers.length).toBeGreaterThan(1);
      for (const specifier of specifiers) {
        expect(specifier.tags).toEqual({
          string: true,
          'string.singleQuote': true,
          'string.singleQuote.module': true,
          module: true,
          'module.specifier': true,
          'module.specifier.literal': true,
        });
      }
    });

    it('does not check a property accessed off an imported binding, since it is external to this file', () => {
      for (const external of ['explReal', 'subProp', 'doThing', 'callSomething']) {
        expect(identifiers.some((p) => p.text === external)).toBe(false);
      }
    });

    it('checks a reference to a locally-named import binding used as a call target', () => {
      const defaultExportRefs = findAll(identifiers, 'defaultExport');
      expect(defaultExportRefs.some((p) => identifierKind(p) === 'variable')).toBe(true);
    });

    it('tags a relative dynamic import() specifier as a module specifier', () => {
      expect(find(parsedTexts, './dynamic-module.js').tags).toEqual({
        string: true,
        'string.singleQuote': true,
        'string.singleQuote.module': true,
        module: true,
        'module.specifier': true,
        'module.specifier.literal': true,
      });
    });

    it('does not check a bare dynamic import() specifier, since it resolves through node_modules', () => {
      expect(parsedTexts.some((p) => p.rawText === "'prettier'")).toBe(false);
    });
  });

  describe('imports-and-local-variables.mts', () => {
    const content = readFixture('typescript/imports-and-local-variables.mts');
    const parsedTexts = parseFixture('typescript/imports-and-local-variables.mts');
    const identifiers = parsedTexts.filter((p) => identifierKind(p) !== undefined);
    const explOccurrences = findAll(identifiers, 'expl')
      .map((p) => p.range[0])
      .sort((a, b) => a - b);

    // Six `expl` tokens appear in the source: the top-level import; a local `const expl` inside
    // `check` that shadows it, plus a reference to that local; a reference to the real import inside
    // `checkExpl`; and an arrow function parameter named `expl` (a different shadowing mechanism -
    // parameters, not block declarations), plus a reference to that local. Only the import's own
    // declaration and the genuine reference to it should be excluded - the four shadowing ones checked.
    const localDeclarationIndex = content.indexOf('const expl') + 'const '.length;
    const localReferenceIndex = content.indexOf('expl.toUpperCase');
    const importDeclarationIndex = content.indexOf('{ expl }') + '{ '.length;
    const externalReferenceIndex = content.indexOf('check(expl)') + 'check('.length;
    const paramDeclarationIndex = content.indexOf('(expl: string)') + '('.length;
    const paramReferenceIndex = content.lastIndexOf('expl.toUpperCase');

    it('checks a local declaration that shadows an import of the same name', () => {
      expect(explOccurrences).toContain(localDeclarationIndex);
    });

    it('checks a local reference to the shadowing declaration, not the import', () => {
      expect(explOccurrences).toContain(localReferenceIndex);
    });

    it('checks a function parameter that shadows an import of the same name', () => {
      expect(explOccurrences).toContain(paramDeclarationIndex);
    });

    it('checks a reference to a parameter that shadows an import, not the import itself', () => {
      expect(explOccurrences).toContain(paramReferenceIndex);
    });

    it('still excludes the import declaration and a genuine reference to it elsewhere', () => {
      expect(explOccurrences).not.toContain(importDeclarationIndex);
      expect(explOccurrences).not.toContain(externalReferenceIndex);
      expect(explOccurrences).toHaveLength(4);
    });

    it('checks a property access through a shadowing local, since it is no longer external', () => {
      const toUpperCaseCalls = findAll(identifiers, 'toUpperCase');
      expect(toUpperCaseCalls).toHaveLength(2);
      for (const call of toUpperCaseCalls) expect(call.tags).toEqual({ identifier: true, 'identifier.property': true });
    });

    it('does not check a bare module specifier string, since it resolves through node_modules', () => {
      expect(parsedTexts.some((p) => p.rawText === "'prettier'")).toBe(false);
    });

    it('still checks a relative module specifier string', () => {
      expect(find(parsedTexts, './example.js').tags).toEqual({
        string: true,
        'string.singleQuote': true,
        'string.singleQuote.module': true,
        module: true,
        'module.specifier': true,
        'module.specifier.literal': true,
      });
    });

    it('checks the default import binding for a bare specifier, since the author chose that name', () => {
      expect(find(identifiers, 'prettier').tags).toEqual({ identifier: true, 'identifier.importBinding': true });
    });

    it('does not check a property accessed off a bare-specifier import binding', () => {
      expect(identifiers.some((p) => p.text === 'format')).toBe(false);
    });

    it('still checks an ordinary string argument that is not a module specifier', () => {
      expect(find(parsedTexts, 'typescript').tags).toEqual({ string: true, 'string.singleQuote': true });
    });
  });

  describe('module-bindings.ts', () => {
    const parsedTexts = parseFixture('typescript/module-bindings.ts');
    const identifiers = parsedTexts.filter((p) => identifierKind(p) !== undefined);

    it('checks a variable bound to a dynamic import(), since the author chose that name', () => {
      expect(find(identifiers, 'varPrettier').tags).toEqual({ identifier: true, 'identifier.variable': true });
    });

    it('checks a variable bound to require(), since the author chose that name', () => {
      expect(find(identifiers, 'treeSitter').tags).toEqual({ identifier: true, 'identifier.variable': true });
    });

    it('does not check a property accessed off a variable bound to a dynamic import()', () => {
      expect(identifiers.some((p) => p.text === 'check')).toBe(false);
    });

    it('does not check a property accessed off a variable bound to require()', () => {
      expect(identifiers.some((p) => p.text === 'parse')).toBe(false);
    });
  });

  it('parses tsx files and tags jsx text as jsx.text', () => {
    const parsedTexts = parseFixture('typescriptreact/jsx.tsx');

    expect(find(parsedTexts, 'hello world').tags).toEqual({ jsx: true, 'jsx.text': true });
    expect(find(parsedTexts, 'Greeting').tags).toEqual({ identifier: true, 'identifier.variable': true });
  });

  it('strips the "*" gutter from each line of a multi-line doc comment', () => {
    const content = ['/**', ' * one', ' * two', ' */', 'const x = 1;'].join('\n');
    const parsedTexts = [...parser.parse(content, 'file.ts').parsedTexts];

    const comment = find(parsedTexts, '\none\ntwo\n');
    expect(comment.rawText).toBe('/**\n * one\n * two\n */');
    expect(comment.tags).toEqual({ comment: true, 'comment.block': true, 'comment.block.doc': true });
  });

  it('decodes escape sequences in a string literal', () => {
    // Source text contains a literal 6-character unicode escape and 2-character "\n" escape - not an
    // actual accented character or newline - for the parser itself to decode.
    const content = 'const s = "caf\\u00e9 \\n end";';
    const parsedTexts = [...parser.parse(content, 'file.ts').parsedTexts];

    const str = findByRawText(parsedTexts, '"caf\\u00e9 \\n end"');
    expect(str.text).toBe('café \n end');
    expect(str.map).toEqual([1, 0, 3, 3, 6, 1, 1, 1, 2, 1, 4, 4, 1, 0]);
    expect(str.tags).toEqual({ string: true, 'string.doubleQuote': true });
  });

  it('maps an empty string literal as separate open/close quote spans, not one combined span', () => {
    const content = 'const s = "";';
    const parsedTexts = [...parser.parse(content, 'file.ts').parsedTexts];

    const str = findByRawText(parsedTexts, '""');
    expect(str.text).toBe('');
    expect(str.map).toEqual([1, 0, 1, 0]);
  });

  it.each([
    [String.raw`a\012b`, 'a\nb'],
    [String.raw`\101b`, 'Ab'],
    [String.raw`\400`, '\x200'],
    [String.raw`a\ud83db`, 'a\ufffdb'],
    [String.raw`a\u{D800}b`, 'a\ufffdb'],
    [String.raw`a\u{110000}b`, 'a\ufffdb'],
    [String.raw`\ud83d\ude00`, '😀'],
  ])('decodes %j to %j', (source, text) => {
    const content = `const s = '${source}';\n`;
    const str = parseWith('typescript', content, 'file').find((p) => p.tags?.string);
    expect(str?.text).toBe(text);
    expect(content.slice(...(str?.range ?? []))).toBe(`'${source}'`);
  });

  it('decodes escape sequences in a template literal, split into per-run segments around substitutions', () => {
    const content = 'const s = `caf\\u00e9${name}line\\nbreak`;';
    const parsedTexts = [...parser.parse(content, 'file.ts').parsedTexts];

    const before = find(parsedTexts, 'café');
    expect(before.rawText).toBe('caf\\u00e9');
    expect(before.tags).toEqual({ string: true, 'string.templateLiteral': true });

    const after = find(parsedTexts, 'line\nbreak');
    expect(after.rawText).toBe('line\\nbreak');
    expect(after.tags).toEqual({ string: true, 'string.templateLiteral': true });

    expect(find(parsedTexts, 'name').tags).toEqual({ identifier: true, 'identifier.variable': true });
  });

  describe('String.raw templates', () => {
    const templateTags = { string: true, 'string.templateLiteral': true };

    function templateRuns(content: string, fileType = 'typescript'): ParsedText[] {
      return parseWith(fileType, content, 'file').filter((p) => p.tags?.['string.templateLiteral']);
    }

    it.each(plugin.parserNames())('keeps the backslashes with the %s parser', (fileType) => {
      const content = 'const dir = String.raw`C:\\new`;\n';
      expect(templateRuns(content, fileType)).toEqual([
        { text: 'C:\\new', rawText: 'C:\\new', map: [6, 6], range: [23, 29], tags: templateTags },
      ]);
    });

    it.each([
      ['a space', 'const dir = String.raw `C:\\new`;\n'],
      ['a line break', 'const dir = String.raw\n  `C:\\new`;\n'],
      ['a comment', 'const dir = String.raw /* path */ `C:\\new`;\n'],
    ])('keeps the backslashes when %s comes before the backtick', (_, content) => {
      const [run] = templateRuns(content);
      expect(run.text).toBe('C:\\new');
      expect(content.slice(...run.range)).toBe('C:\\new');
    });

    it('keeps the backslashes in every part around substitutions', () => {
      const content = 'const dir = String.raw`C:\\new ${a} \\temp ${b} \\root`;\n';
      const runs = templateRuns(content);
      expect(runs.map((run) => run.text)).toEqual(['C:\\new ', ' \\temp ', ' \\root']);
      expect(runs.map((run) => content.slice(...run.range))).toEqual(runs.map((run) => run.text));
    });

    describe.each(plugin.parserNames())('with the %s parser', (fileType) => {
      it.each([
        ['C:\\users\\name', ['C:\\users\\name']],
        ['C:\\xml\\name', ['C:\\xml\\name']],
        ['\\users', ['\\users']],
        ['one \\u two ${b} three', ['one \\u two ', ' three']],
        ['\\u{zz} then \\u12', ['\\u{zz} then \\u12']],
        ['C:\\users // all\nnext', ['C:\\users // all\nnext']],
      ])('keeps the text of an incomplete unicode or hex escape in %j', (source, texts) => {
        const content = `const dir = String.raw\`${source}\`;\n`;
        const runs = templateRuns(content, fileType);
        expect(runs.map((run) => run.text)).toEqual(texts);
        expect(runs.map((run) => content.slice(...run.range))).toEqual(texts);
      });
    });

    it('still decodes a template or string nested in a substitution', () => {
      const content = 'const dir = String.raw`C:\\new ${f(`for\\never`, "the\\train")} \\temp`;\n';
      expect(templateRuns(content).map((run) => run.text)).toEqual(['C:\\new ', 'for\never', ' \\temp']);
      expect(findByRawText(parseWith('typescript', content, 'file.ts'), '"the\\train"').text).toBe('the\train');
    });

    it.each([
      ['another tag', 'const s = html`for\\never`;\n'],
      ['a raw function of another object', 'const s = Other.raw`for\\never`;\n'],
      ['another function of String', 'const s = String.other`for\\never`;\n'],
      ['a template passed to String.raw as an argument', 'const s = String.raw(`for\\never`);\n'],
    ])('decodes the escapes with %s', (_, content) => {
      expect(templateRuns(content).map((run) => run.text)).toEqual(['for\never']);
    });
  });

  it('tags the gaps between visited nodes (punctuation, keywords) as code', () => {
    const content = 'const x = 1;\n';
    const parsedTexts = [...parse(content, 'file.ts').parsedTexts];

    const code = parsedTexts.find((p) => p.tags?.code);
    expect(code?.text).toBe('const ');
  });

  it('parser.parse wraps the raw parse export, filtering out code by default', () => {
    const content = 'const x = 1;\n';

    const raw = [...parse(content, 'file.ts').parsedTexts];
    const filtered = [...parser.parse(content, 'file.ts').parsedTexts];

    expect(raw.some((p) => p.tags?.code)).toBe(true);
    expect(filtered.some((p) => p.tags?.code)).toBe(false);
  });

  describe('tags', () => {
    it('declares every tag the walk can emit', () => {
      const content = readFixture('typescript/tags.ts');
      const parsedTexts = [...parse(content, 'file.ts').parsedTexts];
      const emittedTags = new Set(parsedTexts.flatMap((p) => Object.keys(p.tags ?? {})));

      for (const tag of emittedTags) {
        expect(tags).toHaveProperty(tag);
      }
    });

    it('is off by default for code', () => {
      expect(tags.code).toBe(false);
    });

    it('is on by default for everything else', () => {
      for (const [tag, onByDefault] of Object.entries(tags)) {
        if (tag === 'code') continue;
        expect(onByDefault).toBe(true);
      }
    });
  });
});

describe('one parser per file type', () => {
  it('has a parser for each file type, named after it', () => {
    expect(plugin.parserNames()).toEqual(['javascript', 'javascriptreact', 'typescript', 'typescriptreact']);
    for (const name of plugin.parserNames()) {
      expect(plugin.getParser(name).supportedFileTypes).toEqual([name]);
    }
  });

  it('parses JSX in a .js file with the javascript parser', () => {
    const parsedTexts = parseFixture('javascript/jsx-in.js');

    expect(find(parsedTexts, 'hello world').tags).toEqual({ jsx: true, 'jsx.text': true });
    expect(find(parsedTexts, 'Greeting').tags).toEqual({ identifier: true, 'identifier.variable': true });
  });

  it('parses JSX with the javascriptreact parser', () => {
    const parsedTexts = parseWith('javascriptreact', readFixture('javascript/jsx-in.js'), 'file.jsx');
    expect(find(parsedTexts, 'hello world').tags).toEqual({ jsx: true, 'jsx.text': true });
  });

  describe('HTML character references in JSX text', () => {
    it.each([
      ['a&#xD800;b', 'a\ufffdb'],
      ['&#xD83D;&#xDE00;', '😀'],
    ])('decodes %j to %j', (source, expected) => {
      const parsed = parseWith('typescriptreact', `const x = <p>${source}</p>;\n`, 'file');
      expect(parsed.find((p) => p.tags?.['jsx.text'])?.text).toBe(expected);
    });

    const content = 'const x = <p>Caf&eacute; na&#239;ve &#x2014; &amp; &bogus; text</p>;\n';
    const jsxTexts = parseWith('typescriptreact', content, 'file.tsx').filter((p) => p.tags?.jsx);

    it('joins the run into one segment, decoding named, decimal, and hex references', () => {
      expect(jsxTexts.map((p) => p.text)).toEqual(['Café naïve — & &bogus; text']);
    });

    it('keeps the raw source in rawText and range', () => {
      const [text] = jsxTexts;
      expect(text?.rawText).toBe('Caf&eacute; na&#239;ve &#x2014; &amp; &bogus; text');
      expect(text && content.slice(...text.range)).toBe(text?.rawText);
    });

    it('maps each decoded reference back to its raw source', () => {
      expect(jsxTexts[0]?.map).toEqual([3, 3, 8, 1, 3, 3, 6, 1, 3, 3, 8, 1, 1, 1, 5, 1, 1, 1, 7, 7, 5, 5]);
    });
  });

  it('picks the grammar from the parser, not the filename', () => {
    const content = readFixture('typescriptreact/jsx.tsx');
    // The typescriptreact parser reads JSX even when the file is named .ts.
    expect(find(parseWith('typescriptreact', content, 'file.ts'), 'hello world').tags).toEqual({
      jsx: true,
      'jsx.text': true,
    });
    // The typescript parser has no JSX, even when the file is named .tsx.
    expect(parseWith('typescript', content, 'file.tsx').some((p) => p.text === 'hello world')).toBe(false);
  });

  it('reads `a < b > (c)` as comparisons with the javascript grammar', () => {
    const parsedTexts = parseWith('javascript', 'const r = a < b > (c);\n', 'file.js');
    expect(find(parsedTexts, 'b').tags).toEqual({ identifier: true, 'identifier.variable': true });
  });

  it('lets a JavaScript parameter shadow an import of the same name', () => {
    const content = [
      "import { expl } from './example.js';",
      'function f(expl) { return expl.toUpperCase(); }',
      'function g(expl = 1) { return expl.toFixed(); }',
      'expl.check();',
      '',
    ].join('\n');
    const identifiers = parseWith('javascript', content, 'file.js').filter((p) => identifierKind(p) !== undefined);

    expect(findAll(identifiers, 'expl')).toHaveLength(4);
    expect(identifiers.some((p) => p.text === 'toUpperCase')).toBe(true);
    expect(identifiers.some((p) => p.text === 'toFixed')).toBe(true);
    expect(identifiers.some((p) => p.text === 'check')).toBe(false);
  });
});
