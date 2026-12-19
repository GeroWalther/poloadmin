'use client';
// Browser side: pdf.js loading, page pictures and image encoding with canvas.
// Uses the pdf.js "legacy" build so older Safari/Chrome versions work too.

import type { EncodedImage } from './pack';
import type { Pixels } from './images';
import { readImagePixels } from './images';
import type { ImageRef } from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */
type PdfJs = typeof import('pdfjs-dist/legacy/build/pdf.mjs');
let pdfjsPromise: Promise<PdfJs> | null = null;

export function loadPdfJs(): Promise<PdfJs> {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist/legacy/build/pdf.mjs').then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
        import.meta.url,
      ).toString();
      return pdfjs;
    });
  }
  return pdfjsPromise;
}

export async function openPdf(bytes: Uint8Array): Promise<{ doc: any; ops: Record<string, number> }> {
  const pdfjs = await loadPdfJs();
  // pdf.js takes ownership of the buffer it gets: hand it a copy.
  const doc = await pdfjs.getDocument({ data: bytes.slice(), fontExtraProperties: true }).promise;
  return { doc, ops: pdfjs.OPS as unknown as Record<string, number> };
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode image'))), type, quality),
  );
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Renders a page to a canvas whose longest side is `maxSide` pixels. */
export async function renderPage(doc: any, pageNo: number, maxSide: number): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(pageNo);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: maxSide / Math.max(base.width, base.height) });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: ctx, viewport }).promise;
  return canvas;
}

export async function renderPageJpeg(doc: any, pageNo: number, maxSide: number, quality = 0.8): Promise<Blob> {
  const canvas = await renderPage(doc, pageNo, maxSide);
  const blob = await canvasToBlob(canvas, 'image/jpeg', quality);
  canvas.width = canvas.height = 0; // free memory early on older machines
  return blob;
}

export async function renderPageWebp(doc: any, pageNo: number, maxSide: number, quality = 0.82): Promise<Blob> {
  const canvas = await renderPage(doc, pageNo, maxSide);
  let blob = await canvasToBlob(canvas, 'image/webp', quality);
  // Older Safari has no WebP encoder and silently returns PNG.
  if (blob.type !== 'image/webp') blob = await canvasToBlob(canvas, 'image/jpeg', quality);
  canvas.width = canvas.height = 0;
  return blob;
}

function bitmapToPixels(bitmap: any): Pixels {
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  let hasAlpha = false;
  for (let i = 3; i < data.length; i += 4)
    if (data[i] < 255) {
      hasAlpha = true;
      break;
    }
  return { width: canvas.width, height: canvas.height, rgba: data, hasAlpha };
}

// A second copy of the document used only to read photo pixels. With
// isOffscreenCanvasSupported off, pdf.js hands over raw pixels instead of
// ImageBitmaps (which it may close after drawing them on screen).
const pixelDocs = new WeakMap<object, Promise<any>>();

function pixelDoc(doc: any): Promise<any> {
  let p = pixelDocs.get(doc);
  if (!p) {
    p = (async () => {
      const pdfjs = await loadPdfJs();
      const data: Uint8Array = await doc.getData();
      return pdfjs.getDocument({ data, isOffscreenCanvasSupported: false, isImageDecoderSupported: false } as any).promise;
    })();
    pixelDocs.set(doc, p);
  }
  return p;
}

/** Raw pixels of one photo, at the resolution embedded in the PDF. */
export async function photoPixels(doc: any, ref: ImageRef): Promise<Pixels> {
  const pdfjs = await loadPdfJs();
  return readImagePixels(await pixelDoc(doc), pdfjs.OPS as unknown as Record<string, number>, ref, bitmapToPixels);
}

/** One photo from the PDF at full resolution, as JPEG (or PNG if transparent). */
export async function encodeImage(doc: any, ref: ImageRef): Promise<EncodedImage & { blob: Blob }> {
  const px = await photoPixels(doc, ref);
  const canvas = document.createElement('canvas');
  canvas.width = px.width;
  canvas.height = px.height;
  const ctx = canvas.getContext('2d')!;
  ctx.putImageData(new ImageData(new Uint8ClampedArray(px.rgba), px.width, px.height), 0, 0);
  const mime = px.hasAlpha ? 'image/png' : 'image/jpeg';
  const blob = await canvasToBlob(canvas, mime, mime === 'image/jpeg' ? 0.88 : undefined);
  canvas.width = canvas.height = 0;
  return { bytes: new Uint8Array(await blob.arrayBuffer()), mime, blob };
}

export function downloadBytes(bytes: Uint8Array, name: string, type = 'application/zip') {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// Page pictures for the review screen, rendered once per page and size.
const pageImageCache = new Map<string, Promise<string>>();

export function pageImageUrl(doc: any, pageNo: number, maxSide: number): Promise<string> {
  const key = `${doc.fingerprints?.[0] || ''}:${pageNo}:${maxSide}`;
  let p = pageImageCache.get(key);
  if (!p) {
    p = renderPageJpeg(doc, pageNo, maxSide, 0.85).then((blob) => URL.createObjectURL(blob));
    pageImageCache.set(key, p);
  }
  return p;
}
