// Characters invalid in file names on common platforms, plus control chars.
// eslint-disable-next-line no-control-regex
const INVALID = /[<>:"/\\|?*\u0000-\u001f]/g;

/**
 * Turn user input into a safe file name with the given extension,
 * e.g. `("  report ", "pdf")` → `"report.pdf"`. Falls back to `fallback`.
 */
export function toFilename(input: string, extension: string, fallback: string): string {
  const ext = `.${extension.toLowerCase()}`;
  let base = input.replace(INVALID, '').trim();
  if (base.toLowerCase().endsWith(ext)) base = base.slice(0, -ext.length).trim();
  base = base.replace(/^\.+/, '');
  return `${base || fallback}${ext}`;
}
