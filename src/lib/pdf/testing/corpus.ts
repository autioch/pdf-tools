import { readFileSync } from 'node:fs';

/** A real-world file from e2e/corpus/ (see its README for where each comes from). */
export interface CorpusFile {
  readonly file: string;
  readonly password?: string;
  /** qpdf errors our output inherits from the source unchanged (we copy streams as they are). */
  readonly inherited?: RegExp;
  /** Form fields the output drops on purpose. */
  readonly dropsFields?: readonly string[];
  /**
   * The output asks viewers to redraw form fields (`NeedAppearances`, see forms.ts), and pdf.js
   * draws them its own way, so pages are compared without annotations.
   */
  readonly redrawsFields?: boolean;
}

export const CORPUS: readonly CorpusFile[] = [
  { file: 'xref_command_missing.pdf' },
  { file: 'helloworld-bad.pdf' },
  { file: 'scan-bad.pdf', inherited: /JPEG data is corrupt/ },
  { file: 'rotation.pdf' },
  { file: 'cmykjpeg.pdf' },
  { file: 'large_jpeg_downscale.pdf' },
  { file: 'jbig2_symbol_offset.pdf' },
  { file: 'perf_codecs_jbig2.pdf' },
  { file: 'nested_outline.pdf' },
  { file: 'form_two_pages.pdf', redrawsFields: true },
  { file: 'annotation-button-widget.pdf', redrawsFields: true },
  { file: 'attachment.pdf' },
  { file: 'encrypted-attachment.pdf', password: '000000' },
  // A signature can't survive the file being rewritten, so its field goes.
  { file: 'signed_verified.pdf', dropsFields: ['Signature1'] },
  { file: 'file_url_link.pdf' },
  { file: 'bad-PageLabels.pdf' },
  { file: 'structure_simple.pdf' },
];

/** The file's bytes, fresh each time: the merge may keep references into them. */
export function readCorpus(file: string): Uint8Array {
  return new Uint8Array(readFileSync(new URL(`../../../../e2e/corpus/${file}`, import.meta.url)));
}
