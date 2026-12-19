import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import oniguruma from 'vscode-oniguruma';
import type { IGrammar } from 'vscode-textmate';
import textmate from 'vscode-textmate';

import { caretText } from './caretText.ts';
import type { Annotation } from './types.ts';

const grammarPath = fileURLToPath(new URL('../caret.tmLanguage.json', import.meta.url));
const fixturePath = fileURLToPath(new URL('../fixtures/grammar/line-kinds.caret', import.meta.url));

test('gives each part of a caret file its scopes', async (t) => {
  const grammar = await loadGrammar();
  const source = readFileSync(fixturePath, 'utf8');
  const snapshot = caretText(source, scopeAnnotations(grammar, source), { collapse: false });
  t.assert.fileSnapshot(snapshot, `${fixturePath}.caret`, { serializers: [String] });
});

async function loadGrammar(): Promise<IGrammar> {
  await oniguruma.loadWASM(readFileSync(fileURLToPath(import.meta.resolve('vscode-oniguruma/release/onig.wasm'))));
  const rawGrammar = textmate.parseRawGrammar(readFileSync(grammarPath, 'utf8'), grammarPath);
  const registry = new textmate.Registry({
    onigLib: Promise.resolve(oniguruma),
    loadGrammar: async (scopeName) => (scopeName === rawGrammar.scopeName ? rawGrammar : null),
  });
  const grammar = await registry.loadGrammar('text.caret');
  assert(grammar);
  return grammar;
}

/** Returns an annotation for each token, without the scope that the whole file has. */
function* scopeAnnotations(grammar: IGrammar, source: string): Generator<Annotation> {
  let ruleStack = textmate.INITIAL;
  let lineStart = 0;
  for (const line of source.split('\n')) {
    const result = grammar.tokenizeLine(line, ruleStack);
    ruleStack = result.ruleStack;
    for (const { startIndex, endIndex, scopes } of result.tokens) {
      const labels = scopes.slice(1);
      const end = Math.min(endIndex, line.length);
      if (labels.length && end > startIndex) yield { range: [lineStart + startIndex, lineStart + end], labels };
    }
    lineStart += line.length + 1;
  }
}

// cspell:ignore onig
