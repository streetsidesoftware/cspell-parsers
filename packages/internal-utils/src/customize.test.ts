import type { ParsedTags, ParsedText } from '@cspell/cspell-types';
import { describe, expect, it } from 'vitest';

import { createParsedTextFilter } from './customize.ts';
import { createPluginParserWithFilterTags } from './parserDef.ts';
import { createPlugin } from './plugin.ts';
import type { IParser, TagFilterOptions } from './types.ts';

function mkText(content: string, tags: ParsedText['tags']): ParsedText {
  return { text: content, range: [0, content.length], tags };
}

/** Creates a parser that declares every tag in `parsedTexts`, all checked by default. */
function fakeParser(parsedTexts: ParsedText[]): IParser {
  const tags: Record<string, boolean> = {};
  for (const { tags: parsedTags } of parsedTexts) {
    for (const tag in parsedTags) tags[tag] = true;
  }
  return createPluginParserWithFilterTags({
    name: 'fake',
    parse: (content, filename) => ({ content, filename, parsedTexts }),
    supportedFileTypes: [],
    tags,
  });
}

/** Applies `tags` to `parser` through a plugin builder, the way `customizePlugin` does. */
function filterTags(parser: IParser, tags: TagFilterOptions): IParser {
  return createPlugin({ name: 'fake', parsers: [parser] })
    .customize()
    .filterTags(parser.name, tags)
    .getParser(parser.name);
}

describe('tag filtering', () => {
  it('keeps everything by default (no tag keys at all)', () => {
    const parsedTexts = [mkText('a', { comment: true }), mkText('b', undefined)];
    const parser = filterTags(fakeParser(parsedTexts), {});
    expect([...parser.parse('', 'f').parsedTexts]).toEqual(parsedTexts);
  });

  it('"*": false excludes everything not otherwise matched', () => {
    const parsedTexts = [mkText('a', { comment: true }), mkText('b', undefined)];
    const parser = filterTags(fakeParser(parsedTexts), { '*': false });
    expect([...parser.parse('', 'f').parsedTexts]).toEqual([]);
  });

  it('an exact tag key overrides the "*" default', () => {
    const parsedTexts = [mkText('a', { string: true }), mkText('b', { comment: true }), mkText('c', undefined)];
    const parser = filterTags(fakeParser(parsedTexts), { '*': false, string: true });
    expect([...parser.parse('', 'f').parsedTexts]).toEqual([parsedTexts[0]]);
  });

  it('a broader key matches a more specific tag hierarchically', () => {
    const docComment = mkText('a', { comment: true, 'comment.block': true, 'comment.block.doc': true });
    const parser = filterTags(fakeParser([docComment]), { '*': false, comment: true });
    expect([...parser.parse('', 'f').parsedTexts]).toEqual([docComment]);
  });

  it('a more specific key overrides a broader key for the same segment', () => {
    const blockComment = mkText('a', { comment: true, 'comment.block': true });
    const docComment = mkText('b', { comment: true, 'comment.block': true, 'comment.block.doc': true });
    const tags = { '*': true, 'comment.block': false, 'comment.block.doc': true };
    const parser = filterTags(fakeParser([blockComment, docComment]), tags);
    expect([...parser.parse('', 'f').parsedTexts]).toEqual([docComment]);
  });

  it('supports trailing wildcard patterns like "comment.block.*"', () => {
    const docComment = mkText('a', { comment: true, 'comment.block': true, 'comment.block.doc': true });
    const lineComment = mkText('b', { comment: true, 'comment.line': true });
    const tags = { '*': false, 'comment.block.*': true };
    const parser = filterTags(fakeParser([docComment, lineComment]), tags);
    expect([...parser.parse('', 'f').parsedTexts]).toEqual([docComment]);
  });

  it('supports prefix wildcard patterns like "comment*"', () => {
    const docComment = mkText('a', { comment: true, 'comment.block': true, 'comment.block.doc': true });
    const identifier = mkText('b', { identifier: true, 'identifier.variable': true });
    const tags = { '*': false, 'comment*': true };
    const parser = filterTags(fakeParser([docComment, identifier]), tags);
    expect([...parser.parse('', 'f').parsedTexts]).toEqual([docComment]);
  });

  it('ignores tags explicitly set to false when deciding which tags a segment "has"', () => {
    const parsedTexts = [mkText('a', { comment: false })];
    const parser = filterTags(fakeParser(parsedTexts), { '*': false, comment: true });
    expect([...parser.parse('', 'f').parsedTexts]).toEqual([]);
  });

  it('preserves other ParseResult fields', () => {
    const parser = filterTags(fakeParser([]), {});
    const result = parser.parse('content', 'file.ts');
    expect(result.content).toBe('content');
    expect(result.filename).toBe('file.ts');
  });
});

describe('createParsedTextFilter pattern matching', () => {
  const docComment: ParsedTags = { comment: true, 'comment.block': true, 'comment.block.doc': true };
  const lineComment: ParsedTags = { comment: true, 'comment.line': true };
  const identifier: ParsedTags = { identifier: true, 'identifier.variable': true };
  const code: ParsedTags = { code: true };

  // Every tag used below is known and on by default, so only the patterns and "*" decide.
  const knownTags = Object.fromEntries(
    [docComment, lineComment, identifier, code, { string: true, 'string.singleQuote': true }].flatMap((tags) =>
      Object.keys(tags).map((tag) => [tag, true]),
    ),
  );

  function compile(options: TagFilterOptions) {
    const filter = createParsedTextFilter(options, knownTags);
    return (tags: ParsedTags | undefined) => filter(mkText('x', tags));
  }

  it('returns the default for undefined tags, with no exact/prefix/general rules at all', () => {
    expect(compile({})(undefined)).toBe(true);
    expect(compile({ '*': false })(undefined)).toBe(false);
  });

  it('treats an explicit `undefined` value the same as the key being absent', () => {
    expect(compile({ '*': false, comment: undefined })(docComment)).toBe(false);
    expect(compile({ '*': false, comment: true, 'comment.block': undefined })(docComment)).toBe(true);
    expect(compile({ '*': false, 'comment*': undefined })(docComment)).toBe(false);
    expect(compile({ '*': false, '*.doc': undefined })(docComment)).toBe(false);
    expect(compile({ '*': true, '*.doc': undefined })(docComment)).toBe(true);
  });

  describe('exact-only patterns (no "*" anywhere but the default key)', () => {
    const isIncluded = compile({ '*': false, 'comment.block.doc': true, comment: true });

    it('matches an own tag exactly', () => {
      expect(isIncluded({ 'comment.block.doc': true })).toBe(true);
    });

    it('lets the more specific exact key win over a shorter one on the same segment', () => {
      expect(isIncluded(docComment)).toBe(true);
      expect(isIncluded({ ...docComment, 'comment.block.doc': false })).toBe(true); // still matches "comment"
    });

    it('falls back to the default for a tag with no exact match', () => {
      expect(isIncluded(identifier)).toBe(false);
    });

    it('returns the default for an empty/undefined tags object', () => {
      expect(isIncluded({})).toBe(false);
      expect(isIncluded(undefined)).toBe(false);
    });
  });

  describe('prefix-only patterns (every "*" is a single trailing wildcard)', () => {
    const isIncluded = compile({ '*': false, 'comment.block.*': true, 'string*': true });

    it('matches via startsWith on the literal prefix', () => {
      expect(isIncluded(docComment)).toBe(true);
      expect(isIncluded({ string: true })).toBe(true);
      expect(isIncluded({ 'string.singleQuote': true })).toBe(true);
    });

    it('does not match a tag that only shares a partial prefix', () => {
      expect(isIncluded(lineComment)).toBe(false);
    });

    it('lets the longer (more specific) prefix win when more than one matches', () => {
      const isIncluded2 = compile({ '*': true, 'comment.*': false, 'comment.block.*': true });
      expect(isIncluded2(docComment)).toBe(true);
      expect(isIncluded2(lineComment)).toBe(false); // only matches the shorter "comment.*"
      expect(isIncluded2(code)).toBe(true); // matches neither prefix, so "*" decides
    });

    it('lets the more specific rule win even when it is the prefix, not the exact key', () => {
      const isIncluded2 = compile({ '*': false, 'comment.*': true, comment: false });
      // Both match lineComment, and "comment.*" has more segments.
      expect(isIncluded2(lineComment)).toBe(true);
    });
  });

  describe('general patterns ("*" in the middle, or more than one "*")', () => {
    it('matches a leading wildcard', () => {
      const isIncluded = compile({ '*': false, '*.doc': true });
      expect(isIncluded(docComment)).toBe(true);
      expect(isIncluded(lineComment)).toBe(false);
    });

    it('matches a wildcard in the middle', () => {
      const isIncluded = compile({ '*': false, 'comment.*.doc': true });
      expect(isIncluded(docComment)).toBe(true);
      expect(isIncluded(lineComment)).toBe(false);
    });

    it('still applies exact and prefix rules alongside general ones', () => {
      const isIncluded = compile({
        '*': false,
        '*.doc': true,
        'identifier*': true,
        comment: false,
      });
      expect(isIncluded(docComment)).toBe(true); // "*.doc" has more segments than "comment"
      expect(isIncluded(identifier)).toBe(true); // prefix "identifier*" match
      expect(isIncluded(lineComment)).toBe(false); // only "comment" matches
    });
  });
});

describe('createParsedTextFilter', () => {
  const docComment: ParsedTags = { comment: true, 'comment.block': true, 'comment.block.doc': true };
  const lineComment: ParsedTags = { comment: true, 'comment.line': true };
  const code: ParsedTags = { code: true };

  // Every known tag defaults to emitted-and-checked, except "code" - mirrors a parser like
  // @cspell/parser-php-strings-comments, whose `code` tag is emitted but not spell checked unless asked for.
  const knownTagsAndDefaults = {
    comment: true,
    'comment.line': true,
    'comment.block': true,
    'comment.block.doc': true,
    identifier: true,
    'identifier.variable': true,
    code: false,
  };

  function isIncludedWith(options: Parameters<typeof createParsedTextFilter>[0]) {
    const filter = createParsedTextFilter(options, knownTagsAndDefaults);
    return (tags: ParsedTags) => filter(mkText('x', tags));
  }

  it('lets a more specific key override a broader one', () => {
    const isIncluded = isIncludedWith({ '*': true, 'comment.block': false, 'comment.block.doc': true });
    expect(isIncluded(docComment)).toBe(true); // "comment.block.doc" (more specific) wins over "comment.block"
    expect(isIncluded(lineComment)).toBe(true); // untouched by either rule, falls back to "*": true
  });

  it('supports prefix and general wildcard patterns', () => {
    const prefixFilter = isIncludedWith({ '*': false, 'comment.block.*': true });
    expect(prefixFilter(docComment)).toBe(true);
    expect(prefixFilter(lineComment)).toBe(false);

    const generalFilter = isIncludedWith({ '*': false, '*.doc': true });
    expect(generalFilter(docComment)).toBe(true);
    expect(generalFilter(lineComment)).toBe(false);
  });

  it("falls back to a known tag's own default when no option addresses it at all", () => {
    const isIncluded = isIncludedWith({});
    expect(isIncluded(code)).toBe(false); // code's own default
    expect(isIncluded(docComment)).toBe(true); // comment's own default
  });

  it('lets an explicit "*" override a known tag\'s own default', () => {
    expect(isIncludedWith({ '*': true })(code)).toBe(true);
    expect(isIncludedWith({ '*': false })(docComment)).toBe(false);
  });

  it('lets an explicit tag rule beat both "*" and the tag\'s own default', () => {
    expect(isIncludedWith({ '*': true, code: false })(code)).toBe(false); // exact rule wins over "*": true
    expect(isIncludedWith({ '*': false, code: true })(code)).toBe(true); // exact rule wins over "*": false
  });

  it('is unaffected by rules that target unrelated tags, keeping its own default', () => {
    const isIncluded = isIncludedWith({ comment: false });
    expect(isIncluded(code)).toBe(false); // still code's own default, "comment: false" doesn't reach it
  });

  it('falls back to the overall default (true) for a tag not in knownTagsAndDefaults at all', () => {
    expect(isIncludedWith({})({ unknownTag: true })).toBe(true);
  });

  it('returns the default for an undefined tags object', () => {
    const filter = createParsedTextFilter({}, knownTagsAndDefaults);
    expect(filter(mkText('x', undefined))).toBe(true);
  });
});

describe('combined tag filters', () => {
  /** Returns whether a piece with `tags` is kept, with every level of each tag and with only the full ones. */
  function isKept(options: TagFilterOptions, ...tags: string[]): boolean {
    const filter = createParsedTextFilter(options, { code: false });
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

  it('treats a piece without tags as having none of them', () => {
    const untagged = mkText('x', undefined);
    expect(createParsedTextFilter({ '!comment': false }, {})(untagged)).toBe(false);
    expect(createParsedTextFilter({ 'comment & !string': false }, {})(untagged)).toBe(true);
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
      createParsedTextFilter(options, defaults)(mkText('x', { [tag]: true }));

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
    const filter = createParsedTextFilter({ '*': true, comment: false }, {});
    const frozen = mkText('x', Object.freeze({ comment: true }));
    expect([filter(frozen), filter(frozen)]).toEqual([false, false]);
    const tags = { comment: true };
    expect(filter(mkText('x', tags))).toBe(false);
    tags.comment = false;
    expect(filter(mkText('x', tags))).toBe(true);
  });
});
