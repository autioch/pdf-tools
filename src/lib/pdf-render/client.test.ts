import { describe, expect, it } from 'vitest';
import { createPageRenderer } from './client';

class FakeWorker extends EventTarget {
  readonly posted: { id: number; op: string }[] = [];
  terminated = false;
  postMessage(message: { id: number; op: string }): void {
    this.posted.push(message);
  }
  terminate(): void {
    this.terminated = true;
  }
  reply(data: unknown): void {
    this.dispatchEvent(new MessageEvent('message', { data }));
  }
}

describe('createPageRenderer', () => {
  it('does not start the worker until something is drawn', () => {
    let spawned = 0;
    const renderer = createPageRenderer(() => {
      spawned++;
      return new FakeWorker() as unknown as Worker;
    });
    renderer.release('a');
    expect(spawned).toBe(0);
  });

  it('resolves and rejects calls by id', async () => {
    const worker = new FakeWorker();
    const renderer = createPageRenderer(() => worker as unknown as Worker);
    const opened = renderer.open('a', new Uint8Array(4));
    const drawn = renderer.render('a', 1, 128);
    worker.reply({ id: 2, ok: false, message: 'Bad page' });
    worker.reply({ id: 1, ok: true, output: { pageCount: 3 } });
    await expect(opened).resolves.toEqual({ pageCount: 3 });
    await expect(drawn).rejects.toThrow('Bad page');
    expect(worker.posted.map(({ op }) => op)).toEqual(['open', 'render']);
  });

  it('asks for a page image at the resolution and type given', () => {
    const worker = new FakeWorker();
    const renderer = createPageRenderer(() => worker as unknown as Worker);
    void renderer
      .saveImage('a', 2, { dpi: 144, rotation: 90, format: 'png' })
      .catch(() => undefined);
    expect(worker.posted[0]).toMatchObject({
      op: 'image',
      input: { id: 'a', page: 2, scale: 2, rotation: 90, type: 'image/png' },
    });
    renderer.terminate();
  });

  it('fails pending calls when the worker crashes, then starts a fresh one', async () => {
    const spawned: FakeWorker[] = [];
    const renderer = createPageRenderer(() => {
      const worker = new FakeWorker();
      spawned.push(worker);
      return worker as unknown as Worker;
    });
    const drawn = renderer.render('a', 1, 128);
    spawned[0]?.dispatchEvent(new Event('error'));
    await expect(drawn).rejects.toThrow();
    expect(spawned[0]?.terminated).toBe(true);
    void renderer.render('a', 1, 128).catch(() => undefined);
    expect(spawned).toHaveLength(2);
    renderer.terminate();
  });
});
