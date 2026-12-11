// Stands in for `node-html-better-parser` in the PDF worker (see docs/pdf-libraries.md § Shims).
// pdf-lib parses markup only to draw SVG and to read XFA forms, neither of which we do.
export enum NodeType {
  ELEMENT_NODE = 1,
  TEXT_NODE = 3,
  COMMENT_NODE = 8,
}

export function parse(): never {
  throw new Error('SVG and HTML drawing aren’t supported');
}
