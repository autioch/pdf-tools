/**
 * A page's text laid out as plain text, from where pdf.js says each run sits. PDFs store
 * positioned runs, not lines, spaces or tabs, so lines and gaps are rebuilt here. Pure.
 */

/** A run of text on the page as shown: `x` from the left, `y` of its baseline from the top. */
export interface TextRun {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  /** The font's height. */
  readonly size: number;
}

/** Runs closer than this share of their height to a line's baseline belong to that line. */
const SAME_LINE = 0.5;
/** A gap between lines this many times the usual line height starts a new paragraph. */
const PARAGRAPH = 1.8;
/** A horizontal gap this share of a character wide is a space between words. */
const WORD_GAP = 0.2;
/** A gap this many characters wide separates columns, which line up from line to line. OCR text
 * layers space words up to about two characters apart. */
const COLUMN_GAP = 3;

const median = (values: readonly number[], fallback: number): number => {
  const sorted = values.filter((value) => value > 0).sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? fallback;
};

interface Line {
  y: number;
  size: number;
  runs: TextRun[];
}

/** Group runs into lines, top to bottom; each line's runs left to right. */
function lines(runs: readonly TextRun[]): Line[] {
  const sorted = [...runs].sort((a, b) => a.y - b.y || a.x - b.x);
  const result: Line[] = [];
  for (const run of sorted) {
    const line = result.at(-1);
    if (line && Math.abs(run.y - line.y) <= SAME_LINE * Math.min(run.size, line.size)) {
      line.runs.push(run);
      line.size = Math.max(line.size, run.size);
    } else {
      result.push({ y: run.y, size: run.size, runs: [run] });
    }
  }
  for (const line of result) line.runs.sort((a, b) => a.x - b.x);
  return result;
}

/**
 * The page's text: one line of text per line on the page, spaces where the page has gaps (so
 * columns and indents line up roughly), and a blank line between paragraphs.
 */
export function layoutText(runs: readonly TextRun[]): string {
  const visible = runs.filter((run) => run.text.trim() !== '');
  if (visible.length === 0) return '';
  const charWidth = median(
    visible.map((run) => run.width / run.text.length),
    median(
      visible.map((run) => run.size / 2),
      1,
    ),
  );
  const left = Math.min(...visible.map((run) => run.x));
  const lineHeight = median(
    visible.map((run) => run.size),
    1,
  );
  const output: string[] = [];
  let previous: Line | undefined;
  for (const line of lines(visible)) {
    if (previous && line.y - previous.y > PARAGRAPH * lineHeight) output.push('');
    previous = line;
    // Measured per line: a heading's characters are wider than the body's.
    const width = median(
      line.runs.map((run) => run.width / run.text.length),
      charWidth,
    );
    let text = '';
    let end = left;
    for (const run of line.runs) {
      const gap = run.x - end;
      const column = Math.round((run.x - left) / width);
      // An indent or a column lines up by position; a gap between words is one space.
      if ((text === '' || gap > COLUMN_GAP * width) && column > text.length) {
        text = text.padEnd(column);
      } else if (gap > WORD_GAP * width && !text.endsWith(' ')) text += ' ';
      text += run.text;
      end = run.x + run.width;
    }
    output.push(text.trimEnd());
  }
  return output.join('\n');
}
