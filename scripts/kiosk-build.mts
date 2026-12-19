// Dev tool: run the whole kiosk export in Node, without the browser.
// npx tsx scripts/kiosk-build.mts <file.pdf> <out-dir> [labels.json]
// labels.json (optional): { "<page>": PageLabels } to use instead of the rules.
import fs from 'node:fs';
import path from 'node:path';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createCanvas, ImageData } from '@napi-rs/canvas';
import { extractPage } from '../src/lib/kiosk/extract.ts';
import { bodySizeOf, rulesForPage } from '../src/lib/kiosk/rules.ts';
import { assembleArticles } from '../src/lib/kiosk/assemble.ts';
import { readImagePixels } from '../src/lib/kiosk/images.ts';
import { packIssue, zipName } from '../src/lib/kiosk/pack.ts';
import { validateIssue } from '../src/lib/kiosk/validate.ts';
import type { ExtractedPage, PageLabels, IssueMeta } from '../src/lib/kiosk/types.ts';

const [file, outDir, labelsFile] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const pdf = new Uint8Array(fs.readFileSync(file));
const doc = await pdfjs.getDocument({
  data: pdf.slice(),
  fontExtraProperties: true,
  disableFontFace: true,
  standardFontDataUrl: 'node_modules/pdfjs-dist/standard_fonts/',
}).promise;
const OPS = pdfjs.OPS as unknown as Record<string, number>;

const pages: ExtractedPage[] = [];
for (let n = 1; n <= doc.numPages; n++) pages.push(await extractPage(doc, n, OPS));
fs.writeFileSync(path.join(outDir, 'extracted.json'), JSON.stringify(pages));

const body = bodySizeOf(pages);
const given: Record<string, PageLabels> = labelsFile ? JSON.parse(fs.readFileSync(labelsFile, 'utf8')) : {};
const labels = new Map<number, PageLabels>();
for (const p of pages) labels.set(p.page, given[p.page] ?? rulesForPage(p, body));
const kinds: Record<string, number[]> = {};
for (const [n, l] of labels) (kinds[l.page_kind] ||= []).push(n);
console.log('body size', body, 'page kinds', JSON.stringify(kinds));

const articles = assembleArticles(pages, labels);
const meta: IssueMeta = {
  publicationName: 'Polo & Lifestyle – The London Magazine',
  issueName: 'Autumn 2026',
  datePublication: '20260901',
  language: 'en',
  copyrightHolder: '',
  copyrightYear: '',
};
const imageById = new Map(pages.flatMap((p) => p.images).map((i) => [i.id, i]));
const res = await packIssue({
  articles,
  meta,
  pdf,
  encodeImage: async (id) => {
    const ref = imageById.get(id)!;
    const px = await readImagePixels(doc, OPS, ref);
    const canvas = createCanvas(px.width, px.height);
    canvas.getContext('2d').putImageData(new ImageData(px.rgba, px.width, px.height), 0, 0);
    return px.hasAlpha
      ? { bytes: new Uint8Array(await canvas.encode('png')), mime: 'image/png' }
      : { bytes: new Uint8Array(await canvas.encode('jpeg', 88)), mime: 'image/jpeg' };
  },
});
const zipPath = path.join(outDir, zipName(meta));
fs.writeFileSync(zipPath, res.zip);
fs.writeFileSync(path.join(outDir, 'articles.json'), JSON.stringify(articles, null, 1));
const problems = validateIssue(articles, meta, doc.numPages);
console.log(`articles ${res.articleCount}, images ${res.imageCount}, failed images ${res.failedImages.length}`);
console.log(`errors ${problems.filter((p) => p.level === 'error').length}, warnings ${problems.filter((p) => p.level === 'warning').length}`);
for (const p of problems.filter((p) => p.level === 'error')) console.log('ERROR', p.message);
console.log('zip', zipPath, (res.zip.length / 1e6).toFixed(1), 'MB');
