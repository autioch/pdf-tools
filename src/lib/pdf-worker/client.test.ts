import { describe, expect, it } from 'vitest';
import { createPdfWorker, PdfWorkerError } from './client';

class FakeWorker extends EventTarget {
  readonly posted: unknown[] = [];
  terminated = false;
  postMessage(message: unknown): void {
    this.posted.push(message);
  }
  terminate(): void {
    this.terminated = true;
  }
}

describe('createPdfWorker', () => {
  it('fails pending calls with a memory hint when the worker dies, then starts a fresh one', async () => {
    const spawned: FakeWorker[] = [];
    const client = createPdfWorker(() => {
      const worker = new FakeWorker();
      spawned.push(worker);
      return worker as unknown as Worker;
    });

    const pending = client.run('inspect', { name: 'a.pdf', bytes: new Uint8Array(1) });
    spawned[0]?.dispatchEvent(new MessageEvent('message', { data: { ready: true } }));
    spawned[0]?.dispatchEvent(new Event('error'));
    await expect(pending).rejects.toBeInstanceOf(PdfWorkerError);
    await expect(pending).rejects.toMatchObject({ code: 'too-large' });
    expect(spawned[0]?.terminated).toBe(true);

    void client.run('inspect', { name: 'b.pdf', bytes: new Uint8Array(1) }).catch(() => undefined);
    expect(spawned).toHaveLength(2);
    expect(spawned[1]?.posted).toHaveLength(1);
    client.terminate();
  });

  it('says the page needs a reload when the worker never started', async () => {
    const worker = new FakeWorker();
    const client = createPdfWorker(() => worker as unknown as Worker);
    const pending = client.run('inspect', { name: 'a.pdf', bytes: new Uint8Array(1) });
    worker.dispatchEvent(new Event('error'));
    await expect(pending).rejects.toMatchObject({
      message: 'Couldn’t load part of this page. Reload it and try again.',
      code: undefined,
    });
    expect(worker.terminated).toBe(true);
  });

  it('treats an undeliverable reply like a crash', async () => {
    const worker = new FakeWorker();
    const client = createPdfWorker(() => worker as unknown as Worker);
    const pending = client.run('inspect', { name: 'a.pdf', bytes: new Uint8Array(1) });
    worker.dispatchEvent(new Event('messageerror'));
    await expect(pending).rejects.toMatchObject({ code: 'too-large' });
  });

  it('passes progress messages to the caller before the result', async () => {
    const worker = new FakeWorker();
    const client = createPdfWorker(() => worker as unknown as Worker);
    const seen: number[] = [];
    const result = client.run(
      'merge',
      { sources: [] },
      { onProgress: (progress) => seen.push(progress.done) },
    );
    const reply = (data: unknown) => worker.dispatchEvent(new MessageEvent('message', { data }));
    reply({ id: 1, progress: { stage: 'reading', done: 0, total: 1 } });
    reply({ id: 1, progress: { stage: 'saving', done: 1, total: 1 } });
    reply({ id: 1, ok: true, output: 'merged' });
    await expect(result).resolves.toBe('merged');
    expect(seen).toEqual([0, 1]);
  });

  it('stops the worker when the signal aborts, then starts a fresh one', async () => {
    const spawned: FakeWorker[] = [];
    const client = createPdfWorker(() => {
      const worker = new FakeWorker();
      spawned.push(worker);
      return worker as unknown as Worker;
    });
    const controller = new AbortController();
    const merging = client.run('merge', { sources: [] }, { signal: controller.signal });
    controller.abort();
    await expect(merging).rejects.toMatchObject({ name: 'AbortError' });
    expect(spawned[0]?.terminated).toBe(true);

    await expect(
      client.run('merge', { sources: [] }, { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(spawned).toHaveLength(1);

    void client.run('inspect', { name: 'b.pdf', bytes: new Uint8Array(1) }).catch(() => undefined);
    expect(spawned).toHaveLength(2);
    client.terminate();
  });
});
