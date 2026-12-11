import { describe, expect, it } from 'vitest';
import { layoutText, type TextRun } from './text-layout';

/** A run in a font where every character is 5 wide and 10 high. */
const run = (text: string, x: number, y: number): TextRun => ({
  text,
  x,
  y,
  width: text.length * 5,
  size: 10,
});

describe('layoutText', () => {
  it('puts runs on one baseline on one line, with a space for a word gap', () => {
    expect(layoutText([run('world', 32, 20), run('Hello', 0, 21)])).toBe('Hello world');
    // Runs that touch are one word.
    expect(layoutText([run('Hel', 0, 20), run('lo', 15, 20)])).toBe('Hello');
  });

  it('keeps columns apart with spaces, measured from the leftmost text', () => {
    const page = [
      run('Name', 100, 20),
      run('Total', 200, 20),
      run('Paper', 100, 32),
      run('12', 200, 32),
    ];
    expect(layoutText(page)).toBe('Name                Total\nPaper               12');
  });

  it('spaces a heading by its own, wider characters', () => {
    const big = (text: string, x: number): TextRun => ({
      text,
      x,
      y: 0,
      width: text.length * 20,
      size: 40,
    });
    const page = [big('BIG', 0), big('TITLE', 80), run('small', 0, 50), run('print', 30, 50)];
    expect(layoutText(page)).toBe('BIG TITLE\nsmall print');
  });

  it('adds a blank line between paragraphs, not between lines', () => {
    const page = [run('One', 0, 10), run('two', 0, 22), run('Three', 0, 60)];
    expect(layoutText(page)).toBe('One\ntwo\n\nThree');
  });

  it('gives nothing for a page without text', () => {
    expect(layoutText([])).toBe('');
    expect(layoutText([run(' ', 0, 0)])).toBe('');
  });
});
