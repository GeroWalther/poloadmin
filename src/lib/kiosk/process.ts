'use client';
// Runs the whole conversion in the browser: read pages, label (AI or rules),
// assemble articles.

import { assembleArticles } from './assemble';
import { blobToBase64, renderPageJpeg } from './browser';
import { neighbourText } from './context';
import { extractPage } from './extract';
import { bodySizeOf, rulesForPage } from './rules';
import type { ArticleDraft, ExtractedPage, PageLabels } from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface Progress {
  stage: 'reading' | 'labelling' | 'assembling';
  done: number;
  total: number;
}

export async function readAllPages(doc: any, ops: Record<string, number>, onProgress: (p: Progress) => void) {
  const pages: ExtractedPage[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    pages.push(await extractPage(doc, n, ops));
    (await doc.getPage(n)).cleanup();
    onProgress({ stage: 'reading', done: n, total: doc.numPages });
  }
  return pages;
}

// Opus 5.5 list prices, USD per token, to show a running estimate.
const PRICE = { input: 4e-6, output: 20e-6, cacheRead: 0.4e-6, cacheWrite: 8e-6 };

export async function labelPages(opts: {
  doc: any;
  pages: ExtractedPage[];
  useAi: boolean;
  getToken: () => Promise<string | null>;
  onProgress: (p: Progress) => void;
  only?: number[]; // relabel just these pages
}): Promise<{ labels: Record<number, PageLabels>; notes: string[]; cost: number }> {
  const { doc, pages, useAi, getToken, onProgress } = opts;
  const body = bodySizeOf(pages);
  const labels: Record<number, PageLabels> = {};
  const notes: string[] = [];
  let cost = 0;
  const todo = (opts.only ?? pages.map((p) => p.page)).slice();
  const total = todo.length;
  let done = 0;
  let stopAi = false;

  async function labelOne(n: number) {
    const idx = n - 1;
    const page = pages[idx];
    const fallback = rulesForPage(page, body);
    if (!useAi || stopAi) {
      labels[n] = fallback;
      return;
    }
    let lastError = '';
    for (let attempt = 0; attempt < 3 && !stopAi; attempt++) {
      try {
        const image = await blobToBase64(await renderPageJpeg(doc, n, 1100, 0.8));
        const token = await getToken();
        const res = await fetch('/api/kiosk/label', {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${token || ''}` },
          body: JSON.stringify({ page, image, fallback, ...neighbourText(pages, idx) }),
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok) {
          labels[n] = json.labels;
          const u = json.usage || {};
          cost +=
            (u.input || 0) * PRICE.input +
            (u.output || 0) * PRICE.output +
            (u.cacheRead || 0) * PRICE.cacheRead +
            (u.cacheWrite || 0) * PRICE.cacheWrite;
          return;
        }
        lastError = json.error || `HTTP ${res.status}`;
        if (res.status === 401 || res.status === 503) {
          // Not allowed or not configured: no point trying other pages.
          stopAi = true;
          notes.push(`AI step stopped: ${lastError} Pages were labelled with the built-in rules instead.`);
          break;
        }
        await new Promise((r) => setTimeout(r, res.status === 429 ? 20_000 : 3_000));
      } catch (e) {
        lastError = e instanceof Error ? e.message : String(e);
        await new Promise((r) => setTimeout(r, 3_000));
      }
    }
    labels[n] = fallback;
    if (!stopAi) notes.push(`Page ${n}: AI failed (${lastError}); built-in rules used. Check this page.`);
  }

  async function worker() {
    for (let n = todo.shift(); n !== undefined; n = todo.shift()) {
      await labelOne(n);
      onProgress({ stage: 'labelling', done: ++done, total });
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  return { labels, notes: [...new Set(notes)], cost };
}

export function buildArticles(pages: ExtractedPage[], labels: Record<number, PageLabels>): ArticleDraft[] {
  return assembleArticles(pages, new Map(Object.entries(labels).map(([k, v]) => [Number(k), v])));
}
