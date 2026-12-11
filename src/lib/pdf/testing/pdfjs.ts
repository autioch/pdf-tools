import { fileURLToPath } from 'node:url';
import { createCanvas } from '@napi-rs/canvas';
import {
  AnnotationMode,
  getDocument,
  Util,
  type PDFDocumentProxy,
} from 'pdfjs-dist/legacy/build/pdf.mjs';
import { vi } from 'vitest';

// pdf.js reads our output independently of pdf-lib. Tests only: never shipped.
const assets = (folder: string) =>
  fileURLToPath(new URL(`../../../../node_modules/pdfjs-dist/${folder}/`, import.meta.url));

/** What a reader sees in a file: the facts our output must keep, and what it must not gain. */
export interface PdfFacts {
  readonly pages: readonly {
    readonly width: number;
    readonly height: number;
    readonly rotate: number;
    readonly text: string;
    readonly annotations: readonly string[];
    /** Roles in the page's structure tree, depth first ("Document > P"); empty when untagged. */
    readonly roles: readonly string[];
  }[];
  readonly outline: readonly string[];
  readonly fields: readonly string[];
  readonly attachments: number;
  readonly scripts: number;
  /** Title and author from the document info, and from the XMP packet as pdf.js parses it. */
  readonly info: { readonly title: unknown; readonly author: unknown };
  readonly xmp: { readonly title: unknown; readonly author: unknown } | null;
  /** The document's language (`/Lang`), as pdf.js reads it. */
  readonly language: unknown;
  /** Everything pdf.js warned about while reading every page. */
  readonly warnings: readonly string[];
}

async function open<T>(
  bytes: Uint8Array,
  password: string | undefined,
  use: (doc: PDFDocumentProxy) => Promise<T>,
): Promise<{ result: T; warnings: string[] }> {
  const warnings: string[] = [];
  const spy = vi.spyOn(console, 'warn').mockImplementation((...parts: unknown[]) => {
    warnings.push(parts.join(' '));
  });
  const task = getDocument({
    data: bytes.slice(),
    ...(password === undefined ? {} : { password }),
    standardFontDataUrl: assets('standard_fonts'),
    wasmUrl: assets('wasm'),
    useSystemFonts: false,
  });
  try {
    return { result: await use(await task.promise), warnings };
  } finally {
    spy.mockRestore();
    await task.destroy();
  }
}

/** pdf.js returns some lists as a Map and others as a plain object, or null when empty. */
function keys(value: unknown): string[] {
  if (value instanceof Map) return [...value.keys()].map(String);
  return value && typeof value === 'object' ? Object.keys(value) : [];
}

function titles(items: readonly { title: string; items: readonly unknown[] }[] | null): string[] {
  return (items ?? []).flatMap((item) => [
    item.title,
    ...titles(item.items as { title: string; items: unknown[] }[]),
  ]);
}

/** A run of text as a viewer shows it: distances in points from the displayed page's edges. */
export interface PlacedText {
  readonly text: string;
  readonly left: number;
  readonly bottom: number;
  readonly right: number;
  /** Reads left to right, the right way up on the displayed page. */
  readonly upright: boolean;
}

/** Where pdf.js puts each run of text on page `index`, after `/Rotate` and the crop box. */
export async function placedText(
  bytes: Uint8Array,
  index: number,
): Promise<{ width: number; height: number; items: PlacedText[] }> {
  const { result } = await open(bytes, undefined, async (doc) => {
    const page = await doc.getPage(index + 1);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const items = content.items.flatMap((item) => {
      if (!('str' in item) || item.str.trim() === '') return [];
      const [a = 0, b = 0, , , e = 0, f = 0] = Util.transform(viewport.transform, item.transform);
      return [
        {
          text: item.str,
          left: e,
          bottom: viewport.height - f,
          right: viewport.width - e - item.width,
          // Viewport space has y pointing down: upright text has a positive scale and no skew.
          upright: a > 0 && Math.abs(b) < 1e-6,
        },
      ];
    });
    return { width: viewport.width, height: viewport.height, items };
  });
  return result;
}

/** Reads `bytes` with pdf.js and lists what a viewer would show. */
interface StructNode {
  readonly role?: string;
  readonly children?: readonly StructNode[];
}

function structureRoles(root: StructNode | null): string[] {
  const roles: string[] = [];
  const visit = (node: StructNode, path: readonly string[]) => {
    const here = node.role && node.role !== 'Root' ? [...path, node.role] : path;
    if (here !== path) roles.push(here.join(' > '));
    for (const child of node.children ?? []) visit(child, here);
  };
  if (root) visit(root, []);
  return roles;
}

export async function readFacts(bytes: Uint8Array, password?: string): Promise<PdfFacts> {
  const { result, warnings } = await open(bytes, password, async (doc) => {
    const pages = [];
    for (let number = 1; number <= doc.numPages; number++) {
      const page = await doc.getPage(number);
      const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = page.view;
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join('')
        .replace(/\s+/g, ' ')
        .trim();
      const annotations = (await page.getAnnotations()).map(
        (annotation: { subtype: string }) => annotation.subtype,
      );
      const roles = structureRoles((await page.getStructTree()) as StructNode | null);
      pages.push({
        width: x2 - x1,
        height: y2 - y1,
        rotate: page.rotate,
        text,
        annotations,
        roles,
      });
    }
    const metadata = await doc.getMetadata();
    return {
      pages,
      outline: titles(await doc.getOutline()),
      fields: keys(await doc.getFieldObjects()).sort(),
      attachments: keys(await doc.getAttachments()).length,
      scripts: keys(await doc.getJSActions()).length,
      info: {
        title: (metadata.info as { Title?: string }).Title,
        author: (metadata.info as { Author?: string }).Author,
      },
      language: (metadata.info as { Language?: string }).Language,
      xmp: metadata.metadata && {
        title: metadata.metadata.get('dc:title') ?? undefined,
        author: (metadata.metadata.get('dc:creator') as string[] | null)?.[0],
      },
    };
  });
  return { ...result, warnings };
}

/** A page drawn by pdf.js as RGBA pixels. */
export interface Rendered {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

export async function renderPage(
  bytes: Uint8Array,
  index: number,
  {
    scale = 0.5,
    extraRotation = 0,
    password,
    annotations = true,
  }: {
    scale?: number;
    /** Turn added to the page's own rotation. */
    extraRotation?: number;
    password?: string | undefined;
    /** Draw annotations (form fields included) with their appearances, or leave them out. */
    annotations?: boolean;
  } = {},
): Promise<Rendered> {
  const { result } = await open(bytes, password, async (doc) => {
    const page = await doc.getPage(index + 1);
    const viewport = page.getViewport({ scale, rotation: (page.rotate + extraRotation) % 360 });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const context = canvas.getContext('2d');
    await page.render({
      canvas: canvas as unknown as HTMLCanvasElement,
      canvasContext: context as unknown as CanvasRenderingContext2D,
      viewport,
      annotationMode: annotations ? AnnotationMode.ENABLE : AnnotationMode.DISABLE,
    }).promise;
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    return { width: canvas.width, height: canvas.height, data };
  });
  return result;
}

/** True when the pixel at `at` is not near-white paper. */
const inked = (data: Uint8ClampedArray, at: number) =>
  (data[at] ?? 255) < 235 || (data[at + 1] ?? 255) < 235 || (data[at + 2] ?? 255) < 235;

/**
 * Share of inked pixels (in either image) that differ by more than `threshold` in any channel;
 * 1 if the sizes differ. Counting only ink keeps a mostly blank page from hiding a change.
 */
export function pixelDifference(a: Rendered, b: Rendered, threshold = 48): number {
  if (a.width !== b.width || a.height !== b.height) return 1;
  let ink = 0;
  let different = 0;
  for (let at = 0; at < a.data.length; at += 4) {
    if (!inked(a.data, at) && !inked(b.data, at)) continue;
    ink++;
    for (let channel = 0; channel < 3; channel++) {
      if (Math.abs((a.data[at + channel] ?? 0) - (b.data[at + channel] ?? 0)) > threshold) {
        different++;
        break;
      }
    }
  }
  return ink === 0 ? 0 : different / ink;
}
