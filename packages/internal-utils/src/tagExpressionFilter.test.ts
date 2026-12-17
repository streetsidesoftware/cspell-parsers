import type { ParsedTags, ParsedText } from '@cspell/cspell-types';
import { describe, expect, it } from 'vitest';

import { createTagExpressionFilter } from './tagExpressionFilter.ts';
import type { TagFilterOptions } from './types.ts';

function mkText(content: string, tags: ParsedTags | undefined): ParsedText {
  return { text: content, range: [0, content.length], tags };
}

describe('createTagExpressionFilter', () => {
  /** Returns whether a piece with `tags` is kept, with every level of each tag and with only the full ones. */
  function isKept(options: TagFilterOptions, ...tags: string[]): boolean {
    const filter = createTagExpressionFilter(options, { code: false });
    const fullTags = Object.fromEntries(tags.map((tag) => [tag, true]));
    const everyLevel = Object.fromEntries(
      tags.flatMap((tag) => tag.split('.').map((_, i, names) => [names.slice(0, i + 1).join('.'), true])),
    );
    const kept = filter(mkText('x', fullTags));
    expect(filter(mkText('x', everyLevel))).toBe(kept);
    return kept;
  }

  /** Returns whether `pattern` matches a piece with `tags`. */
  function matches(pattern: string, ...tags: string[]): boolean {
    const matched = isKept({ '*': false, [pattern]: true }, ...tags);
    expect(isKept({ '*': true, [pattern]: false }, ...tags)).toBe(!matched);
    return matched;
  }

  it.each`
    pattern                     | tag                              | expected
    ${'comment'}                | ${'comment.block.doc'}           | ${true}
    ${'comment.block'}          | ${'comment.block.doc'}           | ${true}
    ${'comment.block.doc'}      | ${'comment.block'}               | ${false}
    ${'comment'}                | ${'comments'}                    | ${false}
    ${'comment'}                | ${'a.comment'}                   | ${false}
    ${'code.block.content'}     | ${'code.block.content.any-word'} | ${true}
    ${'code.block.content.c++'} | ${'code.block.content.c++'}      | ${true}
    ${'location.*.quote'}       | ${'location.quote'}              | ${true}
    ${'location.*.quote'}       | ${'location.list.quote'}         | ${true}
    ${'location.*.quote'}       | ${'location.a.b.quote.list'}     | ${true}
    ${'location.*.quote'}       | ${'location.list'}               | ${false}
    ${'location.*.quote'}       | ${'location.blockquote'}         | ${false}
    ${'location.*.a.b'}         | ${'location.a.x.a.b'}            | ${true}
    ${'location.*.a.*.b'}       | ${'location.b.a'}                | ${false}
    ${'location.*.*.quote'}     | ${'location.quote'}              | ${true}
    ${'*.doc'}                  | ${'doc'}                         | ${true}
    ${'*.doc'}                  | ${'comment.block.doc'}           | ${true}
    ${'*.block'}                | ${'comment.block.doc'}           | ${true}
    ${'*.doc'}                  | ${'comment.block'}               | ${false}
    ${'text.*'}                 | ${'text.heading'}                | ${true}
    ${'text.*'}                 | ${'text.heading.h2'}             | ${true}
    ${'text.*'}                 | ${'text'}                        | ${false}
    ${'location.*.quote.*'}     | ${'location.list.quote'}         | ${false}
    ${'location.*.quote.*'}     | ${'location.list.quote.heading'} | ${true}
    ${'comment.b*'}             | ${'comment.block'}               | ${true}
    ${'comment.b*'}             | ${'comment.block.doc'}           | ${true}
    ${'comment.b*'}             | ${'comment.line'}                | ${false}
    ${'comment*'}               | ${'comment.block'}               | ${true}
    ${'comment*'}               | ${'comments'}                    | ${true}
    ${'comment.*doc'}           | ${'comment.block.doc'}           | ${false}
    ${'location.*quote'}        | ${'location.list.quote'}         | ${false}
    ${'location.*quote'}        | ${'location.blockquote'}         | ${true}
    ${'string.*Quote.module'}   | ${'string.singleQuote.module'}   | ${true}
    ${'string.s*e*Quote'}       | ${'string.singleQuote'}          | ${true}
    ${'string.s*Quote*Quote'}   | ${'string.singleQuote'}          | ${false}
    ${'string.sing*gleQuote'}   | ${'string.singleQuote'}          | ${false}
    ${'comment.**'}             | ${'comment.block'}               | ${true}
    ${'comment.**'}             | ${'comment'}                     | ${false}
  `('pattern "$pattern" on tag "$tag": $expected', ({ pattern, tag, expected }) => {
    expect(matches(pattern, tag)).toBe(expected);
  });

  it('matches a piece that has all the tags joined with "&"', () => {
    const pattern = 'code.inline & location.*.quote';
    expect(matches(pattern, 'code.inline', 'location.list.quote')).toBe(true);
    expect(matches(pattern, 'code.inline')).toBe(false);
    expect(matches(pattern, 'text', 'location.list.quote')).toBe(false);
  });

  it.each(['a&!b', 'a & !b', ' a  &  ! b '])('ignores the spaces in "%s"', (pattern) => {
    expect(matches(pattern, 'a', 'c')).toBe(true);
    expect(matches(pattern, 'a', 'b')).toBe(false);
  });

  it('matches a piece without the tag after "!"', () => {
    expect(matches('text & !text.heading', 'text')).toBe(true);
    expect(matches('text & !text.heading', 'text.list')).toBe(true);
    expect(matches('text & !text.heading', 'text.heading.h2')).toBe(false);
    expect(matches('!text', 'text.heading')).toBe(false);
    expect(matches('!text', 'code')).toBe(true);
  });

  it('picks out a tag with nothing below it', () => {
    expect(matches('text & !text.*', 'text', 'location.quote')).toBe(true);
    expect(matches('text & !text.*', 'text.heading')).toBe(false);
    expect(matches('code.block.content & !code.block.content.*', 'code.block.content')).toBe(true);
    expect(matches('code.block.content & !code.block.content.*', 'code.block.content.mermaid')).toBe(false);
  });

  it('never matches an unfinished filter', () => {
    for (const pattern of ['', 'text &', '& text', '!', 'text & !']) {
      expect(matches(pattern, 'text')).toBe(false);
    }
  });

  it('treats an `undefined` value as leaving the key out', () => {
    expect(isKept({ '*': false, comment: undefined }, 'comment')).toBe(false);
    expect(isKept({ '*': false, comment: true, 'comment.block': undefined }, 'comment.block')).toBe(true);
  });

  it('ignores tags that are set to false', () => {
    const filter = createTagExpressionFilter({ '*': false, comment: true }, {});
    expect(filter(mkText('x', { comment: false }))).toBe(false);
  });

  it('treats a piece without tags as having none of them', () => {
    const untagged = mkText('x', undefined);
    expect(createTagExpressionFilter({}, {})(untagged)).toBe(true);
    expect(createTagExpressionFilter({ '*': false }, {})(untagged)).toBe(false);
    expect(createTagExpressionFilter({ '!comment': false }, {})(untagged)).toBe(false);
    expect(createTagExpressionFilter({ 'comment & !string': false }, {})(untagged)).toBe(true);
  });

  describe('when several filters match', () => {
    it('applies the one that names the most tags', () => {
      const piece = ['code.inline', 'location.quote.list'];
      expect(isKept({ 'code.inline & location': true, 'location.quote.list': false }, ...piece)).toBe(true);
      expect(isKept({ 'location & *': true, 'location.quote.list': false }, ...piece)).toBe(true);
      expect(isKept({ 'location & !text': true, 'location.quote.list': false }, ...piece)).toBe(true);
    });

    it('then applies the one with the most segments', () => {
      expect(isKept({ 'a.b': true, comment: false }, 'a.b', 'comment')).toBe(true);
      expect(isKept({ '*.doc': true, comment: false }, 'comment.block.doc')).toBe(true);
      expect(isKept({ 'comment.*': true, comment: false }, 'comment.line')).toBe(true);
      expect(isKept({ 'a & b.c': true, 'a & b': false }, 'a', 'b.c')).toBe(true);
    });

    it('counts no segment for a "*" that is the whole tag', () => {
      const piece = ['code.inline', 'location.quote'];
      expect(isKept({ 'location.quote & code.inline': true, 'location.quote & *': false }, ...piece)).toBe(true);
    });

    it('then applies the last one written', () => {
      const piece = ['string.singleQuote.module', 'module.specifier'];
      expect(isKept({ 'string.singleQuote': true, 'module.specifier': false }, ...piece)).toBe(false);
      expect(isKept({ 'module.specifier': false, 'string.singleQuote': true }, ...piece)).toBe(true);
    });

    it.each([
      ['comment.b*', 'comment.*'],
      ['comment.block', 'comment.b*'],
      ['comment.block', 'comment.block*'],
      ['comment.block & string', 'comment.b* & string'],
      ['comment.block & string', 'string & comment.b*'],
      ['comment.block & !text.*', 'comment.block & !text.b*'],
    ])('applies "%s" before "%s", whichever is written last', (narrow, wide) => {
      const piece = ['comment.block.doc', 'string'];
      expect(isKept({ [narrow]: true, [wide]: false }, ...piece)).toBe(true);
      expect(isKept({ [wide]: false, [narrow]: true }, ...piece)).toBe(true);
    });

    it('applies the last one written among unrelated tags, after leaving out the wider patterns', () => {
      const options = { 'string.s*': true, 'module.specifier': false, 'string.*': true };
      expect(isKept(options, 'string.singleQuote', 'module.specifier')).toBe(false);
      expect(isKept(options, 'string.raw', 'module.specifier')).toBe(true);
    });

    // OPEN: the design doesn't settle this. This is the current choice.
    it('applies the last one written of two patterns that only overlap', () => {
      expect(isKept({ 'comment.*': false, '*.doc': true }, 'comment.block.doc')).toBe(true);
      expect(isKept({ '*.doc': true, 'comment.*': false }, 'comment.block.doc')).toBe(false);
    });

    // OPEN: see `countSegments`. This is the current choice, not a settled one.
    it('counts no segment for a "*" between periods', () => {
      const piece = ['location.quote.table', 'code.inline.x'];
      expect(isKept({ 'location.quote.table': true, 'location.quote.*.table': false }, ...piece)).toBe(true);
      expect(isKept({ 'location.quote.*.table': false, 'location.quote.table': true }, ...piece)).toBe(true);
      expect(isKept({ 'location.quote.*.table': false, 'code.inline.x': true }, ...piece)).toBe(true);
      expect(isKept({ 'code.inline.x': true, 'location.quote.*.table': false }, ...piece)).toBe(false);
    });

    it('uses a lone "*" only when nothing else matches', () => {
      expect(isKept({ '!text': true, '*': false }, 'code')).toBe(true);
      expect(isKept({ '*.*': true, '*': false }, 'code')).toBe(true);
      expect(isKept({ 'text.heading': true, '*': false }, 'code')).toBe(false);
    });
  });

  describe('built-in defaults', () => {
    const defaults = { code: false, 'code.block': true };
    const keeps = (options: TagFilterOptions, tag: string) =>
      createTagExpressionFilter(options, defaults)(mkText('x', { [tag]: true }));

    it('reach the tags below them, and the longest one is applied', () => {
      expect(keeps({}, 'code.inline')).toBe(false);
      expect(keeps({}, 'code.block.content.mermaid')).toBe(true);
    });

    it('are only used when no filter matches', () => {
      expect(keeps({ '*': true }, 'code.inline')).toBe(true);
      expect(keeps({ 'code.inline': true }, 'code.inline')).toBe(true);
      expect(keeps({ text: true }, 'code.inline')).toBe(false);
    });
  });

  it('gives the same answer again for a frozen tags object, and follows changes to one that is not frozen', () => {
    const filter = createTagExpressionFilter({ '*': true, comment: false }, {});
    const frozen = mkText('x', Object.freeze({ comment: true }));
    expect([filter(frozen), filter(frozen)]).toEqual([false, false]);
    const tags = { comment: true };
    expect(filter(mkText('x', tags))).toBe(false);
    tags.comment = false;
    expect(filter(mkText('x', tags))).toBe(true);
  });
});
