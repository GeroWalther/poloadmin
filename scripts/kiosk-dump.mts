// Dev tool: print what the extractor sees on some pages.
// npx tsx scripts/kiosk-dump.mts <file.pdf> 16,84
import fs from 'node:fs';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { extractPage } from '../src/lib/kiosk/extract.ts';

const [file, pagesArg] = process.argv.slice(2);
const doc = await pdfjs.getDocument({
  data: new Uint8Array(fs.readFileSync(file)),
  fontExtraProperties: true,
  disableFontFace: true,
  standardFontDataUrl: 'node_modules/pdfjs-dist/standard_fonts/',
}).promise;
for (const n of pagesArg.split(',').map(Number)) {
  const p = await extractPage(doc, n, pdfjs.OPS as unknown as Record<string, number>);
  console.log(`=== page ${n}: ${p.blocks.length} blocks, ${p.images.length} images`);
  for (const b of p.blocks)
    console.log(b.id, JSON.stringify(b.bbox), b.size, b.font, b.bold ? 'B' : '', b.italic ? 'I' : '', '|', b.text.slice(0, 110));
  for (const i of p.images) console.log(i.id, JSON.stringify(i.bbox), `${i.pxW}x${i.pxH}`);
}
