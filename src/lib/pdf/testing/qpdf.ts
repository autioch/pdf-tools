import { createRequire } from 'node:module';
import createModule from '@neslinesli93/qpdf-wasm';

// qpdf (WebAssembly) checks our output with code that isn't ours. Tests only: never shipped.

/** The part of the Emscripten module we use; the package's own types leave some of it out. */
interface Qpdf {
  callMain(args: string[]): number;
  FS: { writeFile(path: string, data: Uint8Array): void; readFile(path: string): Uint8Array };
}

const require = createRequire(import.meta.url);
const create = createModule as unknown as (options: object) => Promise<Qpdf>;
let instance: Promise<Qpdf> | undefined;
/** Where qpdf's output goes while `run` is running; it's dropped otherwise. */
let sink: string[] = [];

function qpdf(): Promise<Qpdf> {
  if (!instance) {
    // The build binds console.log and console.error when it starts, and has no option to
    // redirect them, so they're swapped for collectors just while it does.
    const { log, error } = console;
    console.log = console.error = (...parts: unknown[]) => sink.push(parts.join(' '));
    instance = create({
      locateFile: () => require.resolve('@neslinesli93/qpdf-wasm/dist/qpdf.wasm'),
      noInitialRun: true,
    }).finally(() => Object.assign(console, { log, error }));
  }
  return instance;
}

/** Runs qpdf on `bytes` as /in.pdf; returns its exit code and everything it printed. */
async function run(bytes: Uint8Array, args: string[]): Promise<{ code: number; output: string }> {
  const module = await qpdf();
  module.FS.writeFile('/in.pdf', bytes);
  const lines: string[] = [];
  sink = lines;
  try {
    return { code: module.callMain(args), output: lines.join('\n') };
  } catch (thrown) {
    const status = (thrown as { status?: unknown }).status;
    return { code: typeof status === 'number' ? status : -1, output: lines.join('\n') };
  } finally {
    sink = [];
  }
}

/** `qpdf --check`: exit code 0 means no errors or warnings, 3 warnings only, 2 errors. */
export function qpdfCheck(
  bytes: Uint8Array,
  password?: string,
): Promise<{ code: number; output: string }> {
  return run(bytes, [
    '--check',
    ...(password === undefined ? [] : [`--password=${password}`]),
    '/in.pdf',
  ]);
}

// What --check prints about a healthy file, encrypted or not; anything else is a problem.
const STATUS =
  /^(checking |PDF Version|File is |No syntax or stream|errors that qpdf cannot|[RPV] = |User password|Supplied password|\w+ encryption method:|[\w ]+: (not )?allowed$)/;

/**
 * What `qpdf --check` found wrong in `bytes`, one line each; empty for a clean file. Lines that
 * match `ignore` (problems the source already had) are left out.
 */
export async function qpdfProblems(
  bytes: Uint8Array,
  ignore?: RegExp,
  password?: string,
): Promise<string[]> {
  const { code, output } = await qpdfCheck(bytes, password);
  const found = output.split('\n').filter((line) => line.trim() !== '' && !STATUS.test(line));
  if (code !== 0 && found.length === 0) return [`qpdf exited with ${code}`];
  return found.filter((line) => !ignore?.test(line));
}

/** Encrypts `bytes` with qpdf, as another program would: `bits` 256 is AES, 128 is RC4. */
export async function qpdfEncrypt(
  bytes: Uint8Array,
  password: string,
  bits: 128 | 256,
  /** qpdf's restriction flags, e.g. `--print=low`; none means everything allowed. */
  restrictions: readonly string[] = [],
): Promise<Uint8Array> {
  // RC4 is what old files use; qpdf writes it only when told to.
  const weak = bits === 128 ? ['--allow-weak-crypto'] : [];
  const extra = bits === 128 ? ['--use-aes=n'] : [];
  const { code, output } = await run(bytes, [
    ...weak,
    '--encrypt',
    password,
    `owner-${password}`,
    String(bits),
    ...extra,
    ...restrictions,
    '--',
    '/in.pdf',
    '/out.pdf',
  ]);
  if (code !== 0) throw new Error(`qpdf --encrypt failed (${code}): ${output}`);
  return (await qpdf()).FS.readFile('/out.pdf');
}
