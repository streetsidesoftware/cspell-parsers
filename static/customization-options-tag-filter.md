### `TagFilterOptions`

Use `TagFilterOptions` to set the filter criteria for the text sent to the spell checker. Each key is a filter, and
its value says whether the text it matches is checked.

A filter reaches everything below the tag it names. For example, `comment: false` also turns off `comment.line`,
unless `'comment.line': true` turns it back on.

A filter can combine tags and use wildcards:

- `&` matches text that has all the tags.
- `!` in front of a tag matches text that doesn't have it.
- `*` on its own between periods, or at the start, stands for any number of names, or none.
- `*` on its own at the end stands for at least one name.
- `*` as part of a name stands for any characters in that name.

For example, to skip every comment except line comments:

```ts
const option = { tags: { 'comment & !comment.line': false } };
```

More filters (not every parser has all of these tags):

| Filter                    | Matches                                                            |
| ------------------------- | ------------------------------------------------------------------ |
| `comment`                 | Every comment                                                      |
| `comment & !comment.line` | Every comment that isn't a line comment                            |
| `*.line`                  | Text with `line` anywhere in a tag, such as `comment.line`         |
| `string.*`                | Every string with a longer tag than `string`, such as `string.raw` |
| `string.*Quote`           | Every string tagged `string.singleQuote` or `string.doubleQuote`   |

When several filters match the same text, only one is applied:

1. The one that names the most tags. A tag with `!` counts, and so does a `*` next to another tag.
2. If they're equal, the one with the most segments, which are the names between the periods: `comment.line` has two,
   and `comment` has one. The segments of all the tags in a filter are added up.
3. If they're still equal, the last one written. The exception is a filter that matches only a part of what the other
   one matches, such as `comment.line` and `comment.l*`. Then the narrower one is applied.

A `*` with nothing else is only used when no other filter matches.

```ts
/**
 * A filter on tags, such as `comment`, `comment.*`, or `comment & !comment.line`.
 */
type TagPattern = string;

interface TagFilterOptions {
  /**
   * Whether to check text that no other filter matches.
   *
   * If not specified, each tag's own default is used.
   */
  '*'?: boolean | undefined;

  /**
   * Whether to check the text that the filter matches.
   */
  [tag: TagPattern]: boolean | undefined;
}
```
