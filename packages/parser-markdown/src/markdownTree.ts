/**
 * The parts of an mdast tree this package reads.
 * Other Markdown libraries give the same shape, so only `satteri/` knows which one is used.
 * See https://github.com/syntax-tree/mdast.
 */
export interface MarkdownNode {
  readonly type: string;
  readonly position?: { readonly start: { readonly offset?: number }; readonly end: { readonly offset?: number } };
  readonly children?: readonly MarkdownNode[];
  readonly value?: string;
  readonly url?: string;
  readonly title?: string | null;
  readonly alt?: string | null;
  readonly meta?: string | null;
}

export type MarkdownRoot = MarkdownNode;
