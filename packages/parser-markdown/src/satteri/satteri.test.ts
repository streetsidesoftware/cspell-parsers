import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { commonmark } from 'commonmark.json';
import { markdownToMdast } from 'satteri';
import { describe, expect, it, vi } from 'vitest';

import { parseMdastWire } from './binding.ts';
import { decodeCharacterReference } from './characterReference.ts';
import { parseMarkdown } from './parseMarkdown.ts';

const varied = readFileSync(join(import.meta.dirname, '../../fixtures/varied.md'), 'utf8');

describe('parseMarkdown', () => {
  // Under Node.js, the `satteri` package runs the native build.
  it('gives the same tree as the native build', () => {
    for (const markdown of [varied, ...commonmark.map((example) => example.markdown)]) {
      expect(parseMarkdown(markdown)).toEqual(markdownToMdast(markdown, { features: { math: true } }));
    }
  });

  it('counts a byte order mark', () => {
    expect(parseMarkdown('\uFEFFone').children?.[0]?.position?.end.offset).toBe(4);
  });

  it('loads without a warning', async () => {
    const emitWarning = vi.spyOn(process, 'emitWarning');
    vi.resetModules();
    const fresh = await import('./parseMarkdown.ts');
    expect(fresh.parseMarkdown('one').children).toHaveLength(1);
    expect(emitWarning).not.toHaveBeenCalled();
  });
});

describe('parseMdastWire', () => {
  it('works again after an error, and leaves no listener behind', () => {
    const listeners = process.listenerCount('beforeExit');
    expect(() => parseMdastWire(undefined as never, 0)).toThrow();
    expect(parseMdastWire('one', 0).length).toBeGreaterThan(0);
    expect(process.listenerCount('beforeExit')).toBe(listeners);
  });
});

describe('decodeCharacterReference', () => {
  it.each([
    ['&eacute;', 'é'],
    ['&CounterClockwiseContourIntegral;', '∳'],
    ['&NotEqualTilde;', '≂̸'],
    ['&#32;', ' '],
    ['&Tab;', '\t'],
    ['&#0;', '�'],
    ['&nope;', '&nope;'],
  ])('%s is %j', (reference, text) => {
    expect(decodeCharacterReference(reference)).toBe(text);
  });
});
