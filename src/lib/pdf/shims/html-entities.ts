// Stands in for `html-entities` in the PDF worker (see docs/pdf-libraries.md § Shims). pdf-lib calls
// only `encode(text)`, whose default escapes exactly these five characters; the real package
// ships every named HTML entity, which the worker never needs.
const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};

export function encode(text: string | null | undefined): string {
  return text ? text.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char) : '';
}
