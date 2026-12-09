import { PDFName, type PDFDocument } from '@cantoo/pdf-lib';

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isoDate(date: Date | undefined): string | undefined {
  return date ? date.toISOString().replace(/\.\d{3}Z$/, 'Z') : undefined;
}

/**
 * Store an XMP packet that repeats the document info (title, author, tool, dates). PDF 2.0
 * readers prefer XMP to the info dictionary, and a packet that disagrees with it is a defect, so
 * both are written from the same values. Call after the info has been set.
 */
export function writeXmp(doc: PDFDocument): void {
  const title = doc.getTitle();
  const author = doc.getAuthor();
  const producer = doc.getProducer();
  const creator = doc.getCreator();
  const created = isoDate(doc.getCreationDate());
  const modified = isoDate(doc.getModificationDate());
  const fields = [
    title &&
      `<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${escapeXml(title)}</rdf:li></rdf:Alt></dc:title>`,
    author && `<dc:creator><rdf:Seq><rdf:li>${escapeXml(author)}</rdf:li></rdf:Seq></dc:creator>`,
    producer && `<pdf:Producer>${escapeXml(producer)}</pdf:Producer>`,
    creator && `<xmp:CreatorTool>${escapeXml(creator)}</xmp:CreatorTool>`,
    created && `<xmp:CreateDate>${created}</xmp:CreateDate>`,
    modified && `<xmp:ModifyDate>${modified}</xmp:ModifyDate>`,
  ].filter(Boolean);
  const packet = [
    '<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>',
    '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
    '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
    '<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"' +
      ' xmlns:pdf="http://ns.adobe.com/pdf/1.3/" xmlns:xmp="http://ns.adobe.com/xap/1.0/">',
    ...fields,
    '</rdf:Description>',
    '</rdf:RDF>',
    '</x:xmpmeta>',
    '<?xpacket end="w"?>',
  ].join('\n');
  // Left uncompressed, as the XMP spec asks, so tools that scan for the packet find it.
  const stream = doc.context.stream(new TextEncoder().encode(packet), {
    Type: 'Metadata',
    Subtype: 'XML',
  });
  doc.catalog.set(PDFName.of('Metadata'), doc.context.register(stream));
}
