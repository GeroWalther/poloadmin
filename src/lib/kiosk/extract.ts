// Reads text paragraphs and images, with positions and styles, from a PDF page.
// Works in the browser and in Node: the caller passes a loaded pdf.js document
// and the pdf.js OPS table, so this file does not import pdf.js itself.
// Open documents with { fontExtraProperties: true } so real font names are known.

import type { BBox, ExtractedPage, ImageRef, Run, TextBlock } from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */
type PdfDoc = any;
type PdfPage = any;
type Ops = Record<string, number>;
/* eslint-enable @typescript-eslint/no-explicit-any */

type Matrix = [number, number, number, number, number, number];

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

function multiply(m1: Matrix, m2: Matrix): Matrix {
  // Same convention as pdf.js Util.transform(m1, m2): apply m2 first, then m1.
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function apply(m: Matrix, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

function cleanFontName(name: string | undefined): string {
  if (!name) return '';
  return name.replace(/^[A-Z]{6}\+/, '');
}

function styleOf(font: string): { bold: boolean; italic: boolean } {
  return {
    bold: /bold|black|heavy|semibold|demi/i.test(font),
    italic: /italic|oblique/i.test(font),
  };
}

interface Piece {
  text: string;
  x: number;
  baseline: number; // top-down
  width: number;
  size: number;
  font: string;
  bold: boolean;
  italic: boolean;
  eol: boolean;
}

interface Line {
  pieces: Piece[];
  x0: number;
  x1: number;
  baseline: number;
  size: number;
  breakBefore: boolean; // Keynote marks a new paragraph with an empty item
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Collapse runs with the same style and normalise whitespace. */
function normaliseRuns(runs: Run[]): Run[] {
  const merged: Run[] = [];
  for (const r of runs) {
    const last = merged[merged.length - 1];
    if (last && last.bold === r.bold && last.italic === r.italic) {
      last.text += r.text;
    } else {
      merged.push({ ...r });
    }
  }
  // Collapse spaces, trim the whole thing, drop empty runs.
  for (const r of merged) r.text = r.text.replace(/[ \t ]+/g, ' ');
  if (merged.length) {
    merged[0].text = merged[0].text.replace(/^\s+/, '');
    merged[merged.length - 1].text = merged[merged.length - 1].text.replace(/\s+$/, '');
  }
  // Avoid double spaces across run borders.
  for (let i = 1; i < merged.length; i++) {
    if (merged[i - 1].text.endsWith(' ') && merged[i].text.startsWith(' ')) {
      merged[i].text = merged[i].text.slice(1);
    }
  }
  return merged.filter((r) => r.text.length > 0);
}

function dominant<T>(values: { v: T; weight: number }[]): T {
  const totals = new Map<T, number>();
  for (const { v, weight } of values) totals.set(v, (totals.get(v) || 0) + weight);
  let best: T = values[0].v;
  let bestW = -1;
  for (const [v, w] of totals) {
    if (w > bestW) {
      best = v;
      bestW = w;
    }
  }
  return best;
}

function linesToBlock(lines: Line[], page: number, index: number): TextBlock | null {
  const runs: Run[] = [];
  lines.forEach((line, li) => {
    if (li > 0) {
      const prev = runs[runs.length - 1];
      // Join wrapped lines with a space (Keynote does not hyphenate).
      runs.push({ text: ' ', bold: prev ? prev.bold : false, italic: prev ? prev.italic : false });
    }
    let lastEnd: number | null = null;
    for (const p of line.pieces) {
      // pdf.js sometimes leaves no space item between words drawn apart.
      if (lastEnd !== null && p.x - lastEnd > p.size * 0.15 && !/^\s/.test(p.text)) {
        const prev = runs[runs.length - 1];
        if (prev && !/\s$/.test(prev.text)) runs.push({ text: ' ', bold: p.bold, italic: p.italic });
      }
      runs.push({ text: p.text, bold: p.bold, italic: p.italic });
      lastEnd = p.x + p.width;
    }
  });
  const norm = normaliseRuns(runs);
  const text = norm.map((r) => r.text).join('');
  if (!text.trim()) return null;

  const pieces = lines.flatMap((l) => l.pieces).filter((p) => p.text.trim());
  const weights = pieces.map((p) => ({ p, weight: p.text.length }));
  const size = dominant(weights.map(({ p, weight }) => ({ v: round(p.size), weight })));
  const font = dominant(weights.map(({ p, weight }) => ({ v: p.font, weight })));
  const letters = norm.filter((r) => /\S/.test(r.text));
  const bold = letters.length > 0 && letters.every((r) => r.bold);
  const italic = letters.length > 0 && letters.every((r) => r.italic);

  const x0 = Math.min(...lines.map((l) => l.x0));
  const x1 = Math.max(...lines.map((l) => l.x1));
  const top = lines[0].baseline - lines[0].size * 0.9;
  const bottom = lines[lines.length - 1].baseline + lines[lines.length - 1].size * 0.25;
  return {
    id: `p${page}-b${index}`,
    page,
    bbox: { x: round(x0), y: round(top), w: round(x1 - x0), h: round(bottom - top) },
    size,
    font,
    bold,
    italic,
    runs: norm,
    text,
  };
}

function lineStyle(line: Line): 'bold' | 'italic' | 'plain' {
  const real = line.pieces.filter((p) => p.text.trim());
  if (real.length && real.every((p) => p.bold)) return 'bold';
  if (real.length && real.every((p) => p.italic)) return 'italic';
  return 'plain';
}

async function extractText(page: PdfPage, pageNo: number, vt: Matrix): Promise<TextBlock[]> {
  const tc = await page.getTextContent();
  const pieces: (Piece | 'break')[] = [];
  for (const it of tc.items as { str?: string; transform: number[]; width: number; fontName: string; hasEOL: boolean }[]) {
    if (typeof it.str !== 'string') continue;
    if (it.str === '') {
      pieces.push('break');
      continue;
    }
    const t = it.transform;
    const size = Math.hypot(t[2], t[3]) || Math.hypot(t[0], t[1]);
    if (size < 3) continue; // invisible or tiny
    let font = '';
    try {
      font = cleanFontName(page.commonObjs.get(it.fontName)?.name);
    } catch {
      font = '';
    }
    const { bold, italic } = styleOf(font);
    const [x, baseline] = apply(vt, t[4], t[5]);
    pieces.push({
      text: it.str,
      x,
      baseline,
      width: it.width,
      size,
      font,
      bold,
      italic,
      eol: it.hasEOL,
    });
  }

  // Pieces -> lines (in content-stream order, which is box by box in Keynote).
  const lines: Line[] = [];
  let current: Line | null = null;
  let pendingBreak = true;
  let prevEol = false;
  for (const p of pieces) {
    if (p === 'break') {
      pendingBreak = true;
      prevEol = true;
      continue;
    }
    const sameLine =
      current &&
      !prevEol &&
      Math.abs(current.baseline - p.baseline) < Math.max(current.size, p.size) * 0.35 &&
      p.x >= current.x0 - 1;
    if (sameLine && current) {
      current.pieces.push(p);
      current.x1 = Math.max(current.x1, p.x + p.width);
      current.size = Math.max(current.size, p.size);
    } else {
      current = {
        pieces: [p],
        x0: p.x,
        x1: p.x + p.width,
        baseline: p.baseline,
        size: p.size,
        breakBefore: pendingBreak,
      };
      lines.push(current);
      pendingBreak = false;
    }
    prevEol = p.eol;
  }

  // Lines -> paragraphs.
  const blocks: TextBlock[] = [];
  let para: Line[] = [];
  const flush = () => {
    if (para.length) {
      const b = linesToBlock(para, pageNo, blocks.length + 1);
      if (b) blocks.push(b);
    }
    para = [];
  };
  for (const line of lines) {
    const prev = para[para.length - 1];
    if (prev) {
      const gap = line.baseline - prev.baseline;
      const sizeChange = Math.abs(line.size - prev.size) > 0.6;
      const tooFar = gap <= 0 || gap > Math.max(line.size, prev.size) * 1.75;
      const noOverlap = line.x0 > prev.x1 || line.x1 < prev.x0;
      const endsSentence = /[.?!:"”’)]\s*$/.test(prev.pieces.map((p) => p.text).join('').trimEnd());
      const styleFlip =
        lineStyle(line) !== lineStyle(prev) &&
        (lineStyle(line) === 'bold' || lineStyle(prev) === 'bold') &&
        endsSentence;
      // Keynote also emits paragraph markers inside a paragraph (links, style
      // changes). Only trust the marker if the previous line did not wrap.
      const paraRight = Math.max(...para.map((l) => l.x1));
      const prevWrapped = prev.x1 > paraRight - prev.size * 4 && gap <= Math.max(line.size, prev.size) * 1.35;
      const realBreak = line.breakBefore && !(prevWrapped && !endsSentence);
      if (realBreak || sizeChange || tooFar || noOverlap || styleFlip) flush();
    }
    para.push(line);
  }
  flush();
  return blocks;
}

function boxOf(m: Matrix, x0: number, y0: number, x1: number, y1: number): BBox {
  const corners = [apply(m, x0, y0), apply(m, x1, y0), apply(m, x0, y1), apply(m, x1, y1)];
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}

function intersect(a: BBox, b: BBox | null): BBox | null {
  if (!b) return a;
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  if (x2 <= x || y2 <= y) return null;
  return { x, y, w: x2 - x, h: y2 - y };
}

/**
 * The part of an image that is visible inside `visible` (page coordinates), in
 * image pixels. `m` maps the image's unit square to the page; image row 0 is
 * at the top (unit y = 1). Null when (almost) the whole image is visible.
 */
function visibleCrop(m: Matrix, visible: BBox, pxW: number, pxH: number): { x: number; y: number; w: number; h: number } | null {
  const [a, b, c, d, e, f] = m;
  const det = a * d - b * c;
  if (!det) return null;
  const toPixel = (x: number, y: number) => {
    const u = (d * (x - e) - c * (y - f)) / det;
    const v = (-b * (x - e) + a * (y - f)) / det;
    return [u * pxW, (1 - v) * pxH];
  };
  const corners = [
    toPixel(visible.x, visible.y),
    toPixel(visible.x + visible.w, visible.y),
    toPixel(visible.x, visible.y + visible.h),
    toPixel(visible.x + visible.w, visible.y + visible.h),
  ];
  const xs = corners.map((p) => p[0]);
  const ys = corners.map((p) => p[1]);
  const x0 = Math.max(0, Math.floor(Math.min(...xs)));
  const y0 = Math.max(0, Math.floor(Math.min(...ys)));
  const x1 = Math.min(pxW, Math.ceil(Math.max(...xs)));
  const y1 = Math.min(pxH, Math.ceil(Math.max(...ys)));
  const w = x1 - x0;
  const h = y1 - y0;
  if (w < 1 || h < 1) return null;
  // Ignore rounding noise: only crop when at least 1% (or 4px) is hidden.
  if (w >= pxW - Math.max(4, pxW * 0.01) && h >= pxH - Math.max(4, pxH * 0.01)) return null;
  return { x: x0, y: y0, w, h };
}

async function extractImages(page: PdfPage, pageNo: number, ops: Ops, vt: Matrix, pageBox: BBox): Promise<ImageRef[]> {
  const list = await page.getOperatorList();
  const images: ImageRef[] = [];
  // Graphics state we follow: transform and clip rectangle (Keynote crops photos with clips).
  type State = { ctm: Matrix; clip: BBox | null };
  const stack: State[] = [];
  let st: State = { ctm: IDENTITY, clip: pageBox };
  let pendingClip = false;
  const seen = new Set<string>();
  for (let i = 0; i < list.fnArray.length; i++) {
    const fn = list.fnArray[i];
    const args = list.argsArray[i];
    if (fn === ops.save) stack.push(st);
    else if (fn === ops.restore) st = stack.pop() || { ctm: IDENTITY, clip: pageBox };
    else if (fn === ops.transform) st = { ...st, ctm: multiply(st.ctm, args as Matrix) };
    else if (fn === ops.clip || fn === ops.eoClip) pendingClip = true;
    else if (fn === ops.constructPath) {
      // pdf.js gives [op, data, minMax] with minMax = [minX, minY, maxX, maxY] in user space.
      const mm = args?.[2];
      if (pendingClip && mm && mm.length === 4 && Number.isFinite(mm[0])) {
        const box = boxOf(multiply(vt, st.ctm), mm[0], mm[1], mm[2], mm[3]);
        st = { ...st, clip: intersect(box, st.clip) ?? { x: 0, y: 0, w: 0, h: 0 } };
      }
      pendingClip = false;
    } else if (fn === ops.paintFormXObjectBegin) {
      stack.push(st);
      if (Array.isArray(args?.[0]) && args[0].length === 6) st = { ...st, ctm: multiply(st.ctm, args[0] as Matrix) };
    } else if (fn === ops.paintFormXObjectEnd) st = stack.pop() || { ctm: IDENTITY, clip: pageBox };
    else if (fn === ops.paintImageXObject) {
      const objId = args[0] as string;
      const pxW = args[1] as number;
      const pxH = args[2] as number;
      const drawn = boxOf(multiply(vt, st.ctm), 0, 0, 1, 1);
      const visible = intersect(drawn, st.clip);
      if (!visible) continue;
      const bbox: BBox = { x: round(visible.x), y: round(visible.y), w: round(visible.w), h: round(visible.h) };
      const key = `${objId}@${bbox.x},${bbox.y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      // Skip specks: tiny on the page or tiny in pixels.
      if (bbox.w * bbox.h < 900 || pxW < 40 || pxH < 40) continue;
      const crop = visibleCrop(multiply(vt, st.ctm), visible, pxW, pxH);
      images.push({ id: `p${pageNo}-i${images.length + 1}`, page: pageNo, bbox, objId, pxW, pxH, ...(crop ? { crop } : {}) });
    }
  }
  return images;
}

/**
 * The images of a page with their current pdf.js object ids. pdf.js gives an
 * image a new id each time it reads the page again, so ids from extractPage
 * go stale; image ids like "p84-i1" stay the same.
 */
export async function pageImages(doc: PdfDoc, pageNo: number, ops: Ops): Promise<{ page: PdfPage; images: ImageRef[] }> {
  const page = await doc.getPage(pageNo);
  const viewport = page.getViewport({ scale: 1 });
  const pageBox: BBox = { x: 0, y: 0, w: viewport.width, h: viewport.height };
  return { page, images: await extractImages(page, pageNo, ops, viewport.transform as Matrix, pageBox) };
}

export async function extractPage(doc: PdfDoc, pageNo: number, ops: Ops): Promise<ExtractedPage> {
  const page = await doc.getPage(pageNo);
  const viewport = page.getViewport({ scale: 1 });
  // Images first: getOperatorList also loads the fonts, so names are known for text.
  const pageBox: BBox = { x: 0, y: 0, w: viewport.width, h: viewport.height };
  const images = await extractImages(page, pageNo, ops, viewport.transform as Matrix, pageBox);
  const blocks = await extractText(page, pageNo, viewport.transform as Matrix);
  return { page: pageNo, width: round(viewport.width), height: round(viewport.height), blocks, images };
}
