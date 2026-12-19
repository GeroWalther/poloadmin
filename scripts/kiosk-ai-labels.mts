// Dev tool: label pages with Claude from Node (same code as the API route).
// node --env-file=.env.local --import tsx scripts/kiosk-ai-labels.mts <file.pdf> <out-dir> [pages e.g. 13-18,84]
// Needs <out-dir>/extracted.json from kiosk-build.mts. Writes <out-dir>/labels.json (merged).
import fs from 'node:fs';
import path from 'node:path';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createCanvas } from '@napi-rs/canvas';
import { labelPageWithClaude, MODEL } from '../src/lib/kiosk/ai.ts';
import { bodySizeOf, rulesForPage } from '../src/lib/kiosk/rules.ts';
import { neighbourText } from '../src/lib/kiosk/context.ts';
import type { ExtractedPage, PageLabels } from '../src/lib/kiosk/types.ts';

const [file, outDir, range] = process.argv.slice(2);
const pages: ExtractedPage[] = JSON.parse(fs.readFileSync(path.join(outDir, 'extracted.json'), 'utf8'));
const wanted = new Set<number>();
for (const part of (range || `1-${pages.length}`).split(',')) {
  const [a, b] = part.split('-').map(Number);
  for (let n = a; n <= (b || a); n++) wanted.add(n);
}
const doc = await pdfjs.getDocument({
  data: new Uint8Array(fs.readFileSync(file)),
  standardFontDataUrl: 'node_modules/pdfjs-dist/standard_fonts/',
}).promise;
const body = bodySizeOf(pages);
const labelsPath = path.join(outDir, process.env.KIOSK_LABELS || 'labels.json');
const all: Record<string, PageLabels> = fs.existsSync(labelsPath) ? JSON.parse(fs.readFileSync(labelsPath, 'utf8')) : {};
const totals = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };

async function render(n: number): Promise<string> {
  const page = await doc.getPage(n);
  const vp = page.getViewport({ scale: 1100 / Math.max(page.view[2], page.view[3]) });
  const canvas = createCanvas(Math.round(vp.width), Math.round(vp.height));
  await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport: vp }).promise;
  return Buffer.from(await canvas.encode('jpeg', 80)).toString('base64');
}

const queue = [...wanted].sort((a, b) => a - b);
const started = Date.now();
async function worker() {
  for (let n = queue.shift(); n !== undefined; n = queue.shift()) {
    const idx = n - 1;
    const page = pages[idx];
    try {
      const { labels, usage } = await labelPageWithClaude({
        page,
        imageJpegBase64: await render(n),
        ...neighbourText(pages, idx),
        fallback: rulesForPage(page, body),
      });
      all[n] = labels;
      for (const k of Object.keys(totals) as (keyof typeof totals)[]) totals[k] += usage[k];
      console.log(`page ${n}: ${labels.page_kind}, stories ${labels.stories.map((s) => s.key + (s.continues_from_previous_page ? '<' : '') + (s.continues_on_next_page ? '>' : '')).join(' ')} | in ${usage.input} out ${usage.output} cache ${usage.cacheRead}/${usage.cacheWrite}`);
    } catch (e) {
      console.log(`page ${n}: FAILED ${(e as Error).message}`);
    }
  }
}
await Promise.all([worker(), worker(), worker(), worker()]);
fs.writeFileSync(labelsPath, JSON.stringify(all));
// List prices per 1M tokens (input, output); cache read 0.1x, 1h cache write 2x input.
const PRICES: Record<string, [number, number]> = {
  'claude-opus-5-5': [4, 20],
  'claude-sonnet-5-5': [2, 10],
  'claude-haiku-5-5': [0.1, 0.5],
};
const [pin, pout] = PRICES[MODEL] ?? [4, 20];
const cost = (totals.input * pin + totals.output * pout + totals.cacheRead * pin * 0.1 + totals.cacheWrite * pin * 2) / 1e6;
console.log(`model ${MODEL}, ${wanted.size} pages in ${((Date.now() - started) / 1000).toFixed(0)}s, tokens`, totals, `≈ $${cost.toFixed(3)}`);
