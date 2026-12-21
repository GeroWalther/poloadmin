// Reads the pixels of an image drawn in the PDF, at its full embedded resolution,
// cut to the part that is visible on the page (Keynote keeps the whole photo and masks it).

import { pageImages } from './extract';
import type { ImageRef } from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */
type PdfDoc = any;

export interface Pixels {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  hasAlpha: boolean;
}

// pdf.js ImageKind
const GRAYSCALE_1BPP = 1;
const RGB_24BPP = 2;
const RGBA_32BPP = 3;

function toRgba(img: { width: number; height: number; kind: number; data: Uint8Array | Uint8ClampedArray }): Pixels {
  const { width, height, kind, data } = img;
  const out = new Uint8ClampedArray(width * height * 4);
  let hasAlpha = false;
  if (kind === RGBA_32BPP) {
    out.set(data.subarray(0, out.length));
    for (let i = 3; i < out.length; i += 4) if (out[i] < 255) {
      hasAlpha = true;
      break;
    }
  } else if (kind === RGB_24BPP) {
    for (let i = 0, j = 0; j < out.length; i += 3, j += 4) {
      out[j] = data[i];
      out[j + 1] = data[i + 1];
      out[j + 2] = data[i + 2];
      out[j + 3] = 255;
    }
  } else if (kind === GRAYSCALE_1BPP) {
    const rowBytes = (width + 7) >> 3;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const bit = (data[y * rowBytes + (x >> 3)] >> (7 - (x & 7))) & 1;
        const v = bit ? 255 : 0;
        const j = (y * width + x) * 4;
        out[j] = out[j + 1] = out[j + 2] = v;
        out[j + 3] = 255;
      }
  } else throw new Error(`Unsupported image kind ${kind}`);
  return { width, height, rgba: out, hasAlpha };
}

/** Cut out the visible part. The crop is in embedded pixels; a bitmap may come at another size. */
function cropPixels(px: Pixels, crop: { x: number; y: number; w: number; h: number }, pxW: number, pxH: number): Pixels {
  const sx = px.width / pxW;
  const sy = px.height / pxH;
  const x0 = Math.max(0, Math.round(crop.x * sx));
  const y0 = Math.max(0, Math.round(crop.y * sy));
  const w = Math.min(px.width - x0, Math.round(crop.w * sx));
  const h = Math.min(px.height - y0, Math.round(crop.h * sy));
  if (w < 1 || h < 1 || (w === px.width && h === px.height)) return px;
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const start = ((y0 + y) * px.width + x0) * 4;
    out.set(px.rgba.subarray(start, start + w * 4), y * w * 4);
  }
  let hasAlpha = false;
  if (px.hasAlpha)
    for (let i = 3; i < out.length; i += 4)
      if (out[i] < 255) {
        hasAlpha = true;
        break;
      }
  return { width: w, height: h, rgba: out, hasAlpha };
}

function getObj(page: any, objId: string): Promise<any> {
  return new Promise((resolve, reject) => {
    const objs = objId.startsWith('g_') ? page.commonObjs : page.objs;
    const timer = setTimeout(() => reject(new Error(`Timed out reading image ${objId}`)), 30_000);
    try {
      objs.get(objId, (v: any) => {
        clearTimeout(timer);
        resolve(v);
      });
    } catch (e) {
      clearTimeout(timer);
      reject(e);
    }
  });
}

/**
 * Pixels of one image. In browsers pdf.js may hand over an ImageBitmap; then
 * `drawBitmap` must turn it into RGBA (it needs a canvas, so the caller gives it).
 */
export async function readImagePixels(
  doc: PdfDoc,
  ops: Record<string, number>,
  ref: ImageRef,
  drawBitmap?: (bitmap: any) => Pixels,
): Promise<Pixels> {
  // Reading the operator list again decodes the images and gives fresh ids.
  const { page, images } = await pageImages(doc, ref.page, ops);
  const hit =
    images.find((i) => i.id === ref.id && i.pxW === ref.pxW && i.pxH === ref.pxH) ??
    images.find((i) => i.pxW === ref.pxW && i.pxH === ref.pxH && Math.abs(i.bbox.x - ref.bbox.x) < 2 && Math.abs(i.bbox.y - ref.bbox.y) < 2);
  if (!hit) throw new Error(`Image ${ref.id} not found on page ${ref.page}`);
  const img = await getObj(page, hit.objId);
  if (!img) throw new Error(`Image ${ref.id} not found on page ${ref.page}`);
  let px: Pixels;
  if (img.bitmap) {
    if (!drawBitmap) throw new Error('Image came as a bitmap and no canvas is available');
    px = drawBitmap(img.bitmap);
  } else if (img.data) px = toRgba(img);
  else throw new Error(`Image ${ref.id} has no pixel data`);
  if (hit.crop) px = cropPixels(px, hit.crop, hit.pxW, hit.pxH);
  // Free the decoded images of the page (we keep our own copy): older Macs have little memory.
  try {
    page.cleanup();
  } catch {
    // a render of this page is running; it will be freed later
  }
  return px;
}
