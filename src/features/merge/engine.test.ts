import { describe, expect, it, vi } from 'vitest';
import type { TextRecognizer } from '@lib/ocr';
import type { PageRenderer } from '@lib/pdf-render';
import type { PdfWorkerClient } from '@lib/pdf-worker';
import { createMergeEngine, type MergeServices } from './engine';

/** Workers that do nothing but record being stopped. */
function fakeServices() {
  const terminate = vi.fn();
  const services: MergeServices = {
    inspector: { terminate } as unknown as PdfWorkerClient,
    merger: { terminate } as unknown as PdfWorkerClient,
    renderer: { terminate, release: vi.fn() } as unknown as PageRenderer,
    recognizer: { terminate } as unknown as TextRecognizer,
  };
  return { services, terminate };
}

describe('createMergeEngine', () => {
  it('starts empty and tells subscribers about each change', () => {
    const engine = createMergeEngine(fakeServices().services);
    expect(engine.get().items).toEqual([]);
    const seen: string[] = [];
    const unsubscribe = engine.subscribe((state) => seen.push(state.output));
    engine.setOutput('split');
    engine.setOutput('split');
    unsubscribe();
    engine.setOutput('text');
    expect(seen).toEqual(['split']);
    expect(engine.get().output).toBe('text');
  });

  it('changes settings through plain actions', () => {
    const engine = createMergeEngine(fakeServices().services);
    engine.setShrink('smallest');
    engine.setPassword('secret');
    engine.setPageNumbers('bottom-center');
    expect(engine.get()).toMatchObject({
      shrink: 'smallest',
      password: 'secret',
      pageNumbers: 'bottom-center',
    });
  });

  it('releases a page grid only when one was drawn', () => {
    const { services } = fakeServices();
    const engine = createMergeEngine(services);
    engine.releasePages('nothing-open');
    expect(services.renderer.release).not.toHaveBeenCalled();
  });

  it('stops every worker when destroyed', () => {
    const { services, terminate } = fakeServices();
    createMergeEngine(services).destroy();
    expect(terminate).toHaveBeenCalledTimes(4);
  });
});
