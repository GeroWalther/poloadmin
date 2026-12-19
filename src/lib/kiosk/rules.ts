// Labels a page without AI, from font sizes, styles and positions.
// Used as the fallback when the AI step is off or fails, and as a hint for it.

import type { BlockLabel, BlockRole, ExtractedPage, ImageLabel, PageKind, PageLabels, TextBlock } from './types';

/** The body text size of the issue: the size with the most characters. */
export function bodySizeOf(pages: ExtractedPage[]): number {
  const totals = new Map<number, number>();
  for (const p of pages)
    for (const b of p.blocks) totals.set(b.size, (totals.get(b.size) || 0) + b.text.length);
  let best = 10;
  let bestN = -1;
  for (const [size, n] of totals) {
    if (n > bestN) {
      best = size;
      bestN = n;
    }
  }
  return best;
}

const BUTTON = /^(shop now|buy now|discover( more)?|learn more|read more|apply now|book now|download|available on the app store)$/i;
const BYLINE = /^(by|words by|text by|written by|interview by|von)\s+\S/i;
const BULLET = /^\s*[•·▪●◦\-–]\s+/;
const NUMBERED = /^\s*\d{1,2}[.)]\s+/;

/** Reading order: full-width blocks at the top, then columns left to right, then full-width below. */
export function readingOrder(page: ExtractedPage, blocks: TextBlock[]): TextBlock[] {
  const half = page.width / 2;
  const wide = (b: TextBlock) => b.bbox.w > page.width * 0.6;
  const narrow = blocks.filter((b) => !wide(b));
  const firstColumnTop = narrow.length ? Math.min(...narrow.map((b) => b.bbox.y)) : Infinity;
  const top = blocks.filter((b) => wide(b) && b.bbox.y < firstColumnTop).sort((a, b) => a.bbox.y - b.bbox.y);
  const bottom = blocks.filter((b) => wide(b) && b.bbox.y >= firstColumnTop).sort((a, b) => a.bbox.y - b.bbox.y);
  const col = (b: TextBlock) => (b.bbox.x + b.bbox.w / 2 < half ? 0 : 1);
  const middle = narrow.sort((a, b) => col(a) - col(b) || a.bbox.y - b.bbox.y);
  return [...top, ...middle, ...bottom];
}

function roleOf(b: TextBlock, body: number, biggest: number, isFirstBig: boolean): BlockRole {
  const t = b.text.trim();
  if (BUTTON.test(t) || /^\d{1,3}$/.test(t)) return 'ignore';
  if (/^(https?:\/\/|www\.)\S+$/i.test(t) || /^@\w+$/.test(t)) return 'ignore';
  if (b.size >= body + 5) return isFirstBig && b.size >= biggest - 0.5 ? 'headline' : 'subtitle';
  if (BYLINE.test(t) && t.length < 80) return 'byline';
  if (b.size < body - 1.2) return t.length < 160 ? 'caption' : 'closing_credits';
  if (b.bold && t.length < 140) return t.endsWith('?') ? 'question' : 'subheading';
  if (BULLET.test(t)) return 'list_item';
  if (NUMBERED.test(t) && t.length < 400) return 'numbered_item';
  return 'body';
}

export function rulesForPage(page: ExtractedPage, body: number): PageLabels {
  const ordered = readingOrder(page, page.blocks);
  const bodyChars = page.blocks
    .filter((b) => Math.abs(b.size - body) <= 2.5)
    .reduce((n, b) => n + b.text.length, 0);
  const allText = page.blocks.map((b) => b.text).join(' ');
  const hasButtons = page.blocks.some((b) => BUTTON.test(b.text.trim()));

  let kind: PageKind = 'article';
  if (page.page === 1) kind = 'cover';
  else if (page.page <= 8 && /\bcontents\b/i.test(allText) && page.blocks.length > 4 && bodyChars < 1500) kind = 'contents';
  else if (allText.trim().length < 25) kind = 'no_text';
  else if (bodyChars < 120 && allText.length < 250 && !hasButtons) kind = 'advertisement';

  const big = ordered.filter((b) => b.size >= body + 5);
  const biggest = big.length ? Math.max(...big.map((b) => b.size)) : 0;
  const firstBig = big.find((b) => b.size >= biggest - 0.5);
  const blocks: BlockLabel[] = ordered.map((b) => ({
    id: b.id,
    story: kind === 'article' ? 'A' : null,
    role: kind === 'article' ? roleOf(b, body, biggest, b === firstBig) : 'ignore',
  }));

  const pageArea = page.width * page.height;
  const images: ImageLabel[] = page.images.map((img) => {
    const area = img.bbox.w * img.bbox.h;
    const photo = kind === 'article' && area > pageArea * 0.03;
    // Nearest caption-sized block just below or above the image.
    let caption: string | null = null;
    let best = 40;
    for (const l of blocks) {
      if (l.role !== 'caption') continue;
      const b = page.blocks.find((x) => x.id === l.id)!;
      const overlapX = Math.min(b.bbox.x + b.bbox.w, img.bbox.x + img.bbox.w) - Math.max(b.bbox.x, img.bbox.x);
      if (overlapX <= 0) continue;
      const below = b.bbox.y - (img.bbox.y + img.bbox.h);
      const above = img.bbox.y - (b.bbox.y + b.bbox.h);
      const d = below >= -4 ? below : above >= -4 ? above : Infinity;
      if (d < best) {
        best = d;
        caption = b.id;
      }
    }
    return {
      id: img.id,
      story: photo ? 'A' : null,
      role: photo ? 'photo' : 'ignore',
      caption_block: photo ? caption : null,
      credit_block: null,
    };
  });

  const hasHeadline = blocks.some((b) => b.role === 'headline');
  return {
    page_kind: kind,
    stories:
      kind === 'article'
        ? [
            {
              key: 'A',
              continues_from_previous_page: !hasHeadline,
              continues_on_next_page: false,
              section: null,
              headline_from_image: null,
            },
          ]
        : [],
    blocks,
    images,
    source: 'rules',
  };
}
