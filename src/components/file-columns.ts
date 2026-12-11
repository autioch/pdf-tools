/**
 * What a file card shows, in a fixed order, shared by the card and the table header so the two
 * never disagree. Table column widths for these keys are in global.css (`--file-columns`).
 */

/** Facts about a file. `wide` facts span two columns on a card. */
export const FACTS = [
  { key: 'pages', label: 'Pages' },
  { key: 'pageSize', label: 'Page size' },
  { key: 'fileSize', label: 'File size' },
  { key: 'fileSaved', label: 'File saved' },
  { key: 'title', label: 'Title', wide: true },
  { key: 'author', label: 'Author', wide: true },
  { key: 'madeWith', label: 'Made with' },
  { key: 'version', label: 'Format' },
  { key: 'created', label: 'Created' },
  { key: 'modified', label: 'Modified' },
  { key: 'interactive', label: 'Interactive', wide: true },
  { key: 'accessibility', label: 'Accessibility', wide: true },
] as const;

/** Parts of the size bar. `optional` parts are listed only when the file has them. */
export const SIZE_PARTS = [
  { key: 'images', label: 'Images', color: 'bg-amber-400' },
  { key: 'fonts', label: 'Fonts', color: 'bg-sky-500' },
  { key: 'content', label: 'Text & drawings', color: 'bg-emerald-500' },
  { key: 'attachments', label: 'Attachments', color: 'bg-violet-400', optional: true },
  { key: 'metadata', label: 'Metadata', color: 'bg-rose-300', optional: true },
  { key: 'other', label: 'Structure & other', color: 'bg-neutral-300' },
] as const;

/** The two "Compare" columns, which take the place of "How to split" and "Searchable text". */
export const COMPARE_COLUMNS = [
  { key: 'compare-text', label: 'Text vs. first file' },
  { key: 'compare-looks', label: 'Looks vs. first file' },
] as const;

/**
 * Table header, one entry per column, in the order of `--file-columns`. A `key` lets global.css
 * swap headers for the output mode.
 */
export const TABLE_COLUMNS: readonly {
  readonly label: string;
  readonly hidden?: true;
  readonly key?: string;
}[] = [
  { label: '#' },
  { label: 'File' },
  { label: 'Order' },
  { label: 'Pages to use' },
  { label: 'How to split', key: 'split' },
  { label: 'Searchable text', key: 'ocr' },
  ...COMPARE_COLUMNS,
  { label: 'Signature or stamp' },
  ...FACTS.map(({ label }) => ({ label })),
  { label: 'What takes up space' },
  { label: 'Remove', hidden: true },
];
