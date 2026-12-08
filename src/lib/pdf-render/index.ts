/**
 * Draws PDF pages with pdf.js in a Web Worker, with scripting, eval and system fonts off.
 * The only module that may import `pdfjs-dist`.
 */
export { createPageRenderer, type PageRenderer } from './client';
