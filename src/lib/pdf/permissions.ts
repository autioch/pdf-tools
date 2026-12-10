import { PDFDict, PDFDocument, PDFName, PDFNumber } from '@cantoo/pdf-lib';

/**
 * What a reader may do with a file, from its encryption dictionary (ISO 32000-2, table 22).
 * Viewers that honor it grey out the matching commands.
 */
export interface PdfPermissions {
  readonly printing: 'none' | 'low' | 'high';
  readonly modifying: boolean;
  readonly copying: boolean;
  readonly annotating: boolean;
  readonly fillingForms: boolean;
  readonly contentAccessibility: boolean;
  readonly documentAssembly: boolean;
}

export const ALL_ALLOWED: PdfPermissions = {
  printing: 'high',
  modifying: true,
  copying: true,
  annotating: true,
  fillingForms: true,
  contentAccessibility: true,
  documentAssembly: true,
};

const bit = (p: number, position: number) => (p & (1 << (position - 1))) !== 0;

/** The permissions in the `/P` bit field. Revision 2 files have only bits 3 to 6. */
export function fromBits(p: number, revision: number): PdfPermissions {
  const print = bit(p, 3);
  const modifying = bit(p, 4);
  const copying = bit(p, 5);
  const annotating = bit(p, 6);
  if (revision < 3) {
    // Revision 2 had no separate bits for these; the older ones cover them.
    return {
      printing: print ? 'high' : 'none',
      modifying,
      copying,
      annotating,
      fillingForms: annotating,
      contentAccessibility: copying,
      documentAssembly: modifying,
    };
  }
  return {
    printing: !print ? 'none' : bit(p, 12) ? 'high' : 'low',
    modifying,
    copying,
    annotating,
    fillingForms: bit(p, 9),
    contentAccessibility: bit(p, 10),
    documentAssembly: bit(p, 11),
  };
}

export const allAllowed = (permissions: PdfPermissions): boolean =>
  (Object.keys(ALL_ALLOWED) as (keyof PdfPermissions)[]).every(
    (key) => permissions[key] === ALL_ALLOWED[key],
  );

const PRINT_ORDER = ['none', 'low', 'high'] as const;

/** Only what both allow: several restricted files keep the tightest limits of each. */
export function strictest(a: PdfPermissions, b: PdfPermissions): PdfPermissions {
  const printing =
    PRINT_ORDER[Math.min(PRINT_ORDER.indexOf(a.printing), PRINT_ORDER.indexOf(b.printing))] ??
    'none';
  return {
    printing,
    modifying: a.modifying && b.modifying,
    copying: a.copying && b.copying,
    annotating: a.annotating && b.annotating,
    fillingForms: a.fillingForms && b.fillingForms,
    contentAccessibility: a.contentAccessibility && b.contentAccessibility,
    documentAssembly: a.documentAssembly && b.documentAssembly,
  };
}

/** Whether a file is encrypted, and the limits it sets (null when none). */
export interface EncryptionInfo {
  readonly encrypted: boolean;
  readonly restrictions: PdfPermissions | null;
}

/**
 * Read the encryption dictionary without decrypting anything: it's stored in the clear, and
 * pdf-lib drops it once it decrypts.
 */
export async function readEncryption(bytes: Uint8Array): Promise<EncryptionInfo> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  const encrypt = doc.context.lookup(doc.context.trailerInfo.Encrypt);
  if (!(encrypt instanceof PDFDict)) return { encrypted: false, restrictions: null };
  const p = encrypt.lookup(PDFName.of('P'));
  const revision = encrypt.lookup(PDFName.of('R'));
  if (!(p instanceof PDFNumber)) return { encrypted: true, restrictions: null };
  const permissions = fromBits(
    p.asNumber(),
    revision instanceof PDFNumber ? revision.asNumber() : 2,
  );
  return { encrypted: true, restrictions: allAllowed(permissions) ? null : permissions };
}

/** The limits an encrypted file sets, or null when it sets none. */
export async function readRestrictions(bytes: Uint8Array): Promise<PdfPermissions | null> {
  return (await readEncryption(bytes)).restrictions;
}

/** In the shape `PDFDocument.encrypt` takes. */
export const toEncryptPermissions = (permissions: PdfPermissions) => ({
  printing:
    permissions.printing === 'high'
      ? ('highResolution' as const)
      : permissions.printing === 'low'
        ? ('lowResolution' as const)
        : false,
  modifying: permissions.modifying,
  copying: permissions.copying,
  annotating: permissions.annotating,
  fillingForms: permissions.fillingForms,
  contentAccessibility: permissions.contentAccessibility,
  documentAssembly: permissions.documentAssembly,
});
