// Neighbouring text handed to the AI so it can judge continuations.
import { readingOrder } from './rules';
import type { ExtractedPage } from './types';

function pageText(p: ExtractedPage | undefined): string {
  if (!p) return '';
  return readingOrder(p, p.blocks)
    .map((b) => b.text)
    .join('\n');
}

export function neighbourText(pages: ExtractedPage[], index: number): { prevTail: string; nextHead: string } {
  return {
    prevTail: pageText(pages[index - 1]).slice(-300),
    nextHead: pageText(pages[index + 1]).slice(0, 300),
  };
}
