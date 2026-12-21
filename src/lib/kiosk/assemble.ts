// Turns labelled pages into article drafts. Text is always copied from the PDF
// blocks: labels only say what each block is, never what it says.

import type {
  ArticleDraft,
  BlockLabel,
  BodyNode,
  ExtractedPage,
  ImageLabel,
  ImageRef,
  PageLabels,
  Run,
  TextBlock,
} from './types';

export const MIN_IMAGE_WIDTH = 1000;

const BULLET = /^\s*[•·▪●◦\-–]\s+/;
const NUMBERED = /^\s*\d{1,2}[.)]\s+/;
const BYLINE_PREFIX = /^(by|words by|text by|written by|interview by|von)\s+/i;
const CREDIT_PREFIX = /^(photo(s|graphy)?|image(s)?|credit|©)\s*(by)?\s*[:\-–]?\s*/i;

function endsSentence(text: string): boolean {
  return /[.?!:"”’)…]\s*$/.test(text.trim());
}

function startsLower(text: string): boolean {
  return /^[a-zà-ÿ]/.test(text.trim());
}

function plain(runs: Run[]): string {
  return runs.map((r) => r.text).join('');
}

/** Split "Ana Ribeiro and Thomas Keller" into names. */
export function splitAuthors(text: string): string[] {
  return text
    .replace(BYLINE_PREFIX, '')
    .split(/\s*(?:,|&|\band\b|\bund\b)\s*/i)
    .map((s) => s.trim())
    .filter((s) => s.length > 1 && s.length < 60);
}

interface Part {
  page: number;
  blocks: { block: TextBlock; label: BlockLabel }[];
  images: { image: ImageRef; label: ImageLabel }[];
  headlineFromImage: string | null;
  section: string | null;
}

function emptyDraft(key: string): ArticleDraft {
  return {
    key,
    include: true,
    docId: '',
    pages: [],
    section: '',
    headline: '',
    headlineFromImage: false,
    subtitle: '',
    authors: [],
    lead: '',
    body: [],
    credits: '',
    warnings: [],
  };
}

/** Position of an image in the reading order: before the first block below it in its column. */
function imageSlot(part: Part, image: ImageRef): number {
  const centre = image.bbox.x + image.bbox.w / 2;
  for (let i = 0; i < part.blocks.length; i++) {
    const b = part.blocks[i].block.bbox;
    const sameColumn = centre >= b.x - 10 && centre <= b.x + b.w + 10;
    if (sameColumn && b.y >= image.bbox.y + image.bbox.h * 0.5) return i;
  }
  return part.blocks.length;
}

function addPart(draft: ArticleDraft, part: Part, pageById: Map<string, TextBlock>, isFirst: boolean) {
  if (!draft.pages.includes(part.page)) draft.pages.push(part.page);
  if (!draft.section && part.section) draft.section = part.section;

  const slots = new Map<number, { image: ImageRef; label: ImageLabel }[]>();
  for (const img of part.images) {
    const s = imageSlot(part, img.image);
    slots.set(s, [...(slots.get(s) || []), img]);
  }

  const pushMedia = (list: { image: ImageRef; label: ImageLabel }[] | undefined) => {
    for (const { image, label } of list || []) {
      const caption = label.caption_block ? pageById.get(label.caption_block)?.text.trim() || '' : '';
      const credit = label.credit_block
        ? (pageById.get(label.credit_block)?.text.trim() || '').replace(CREDIT_PREFIX, '')
        : '';
      draft.body.push({ type: 'media', imageId: image.id, caption, credit });
      const shownW = image.crop?.w ?? image.pxW;
      if (shownW < MIN_IMAGE_WIDTH)
        draft.warnings.push(`Photo on page ${image.page} is only ${shownW}px wide (Adaptive Channel asks for 1000px when possible).`);
    }
  };

  part.blocks.forEach(({ block, label }, i) => {
    pushMedia(slots.get(i));
    const text = block.text.trim();
    const last = draft.body[draft.body.length - 1];
    switch (label.role) {
      case 'headline':
        if (!draft.headline) draft.headline = text;
        else if (isFirst && draft.headline && !draft.body.length) draft.headline += ' ' + text;
        else draft.body.push({ type: 'hl2', text, blockIds: [block.id] });
        break;
      case 'subtitle':
        if (!draft.subtitle && !draft.body.length) draft.subtitle = text;
        else draft.body.push({ type: 'hl2', text, blockIds: [block.id] });
        break;
      case 'section_label':
        if (!draft.section) draft.section = text;
        break;
      case 'byline':
        for (const a of splitAuthors(text)) if (!draft.authors.includes(a)) draft.authors.push(a);
        break;
      case 'lead':
        draft.lead = draft.lead ? `${draft.lead} ${text}` : text;
        break;
      case 'subheading':
        draft.body.push({ type: 'hl2', text, blockIds: [block.id] });
        break;
      case 'question':
        draft.body.push({ type: 'p', runs: [{ text, bold: false, italic: true }], blockIds: [block.id] });
        break;
      case 'pull_quote':
        draft.body.push({ type: 'bq', text, credit: '', blockIds: [block.id] });
        break;
      case 'quote_credit':
        if (last && last.type === 'bq' && !last.credit) last.credit = text.replace(/^[—–-]\s*/, '');
        break;
      case 'list_item':
      case 'numbered_item': {
        const type = label.role === 'list_item' ? 'ul' : 'ol';
        // One block can hold several items on separate lines; split on bullets.
        const items = text
          .split(type === 'ul' ? /\s*[•·▪●◦]\s+/ : /\s+(?=\d{1,2}[.)]\s)/)
          .map((s) => s.replace(type === 'ul' ? BULLET : NUMBERED, '').trim())
          .filter(Boolean);
        if (last && last.type === type) {
          last.items.push(...items);
          last.blockIds.push(block.id);
        } else draft.body.push({ type, items, blockIds: [block.id] });
        break;
      }
      case 'closing_credits':
        draft.credits = draft.credits ? `${draft.credits} ${text}` : text;
        break;
      case 'body': {
        // A paragraph cut by a column or page end continues in the next block.
        if (last && last.type === 'p' && !endsSentence(plain(last.runs)) && startsLower(text)) {
          last.runs.push({ text: ' ', bold: false, italic: false }, ...block.runs);
          last.blockIds.push(block.id);
        } else draft.body.push({ type: 'p', runs: block.runs.map((r) => ({ ...r })), blockIds: [block.id] });
        break;
      }
      default:
        break; // caption, photo_credit (used by media), ignore
    }
  });
  pushMedia(slots.get(part.blocks.length));

  if (isFirst && !draft.headline && part.headlineFromImage) {
    const [title, ...rest] = part.headlineFromImage.split('|').map((s) => s.trim());
    draft.headline = title;
    if (!draft.subtitle && rest.length) draft.subtitle = rest.join(' ');
    draft.headlineFromImage = true;
  }
}

function hasText(d: ArticleDraft): boolean {
  return d.body.some((n) => (n.type === 'p' && plain(n.runs).trim()) || ((n.type === 'ul' || n.type === 'ol') && n.items.length));
}

function finish(draft: ArticleDraft) {
  draft.pages.sort((a, b) => a - b);
  draft.warnings = [...new Set(draft.warnings)];
  if (!draft.headline) {
    // Promote the first subheading, or flag it.
    const first = draft.body.findIndex((n) => n.type === 'hl2');
    if (first === 0) {
      draft.headline = (draft.body[0] as { text: string }).text;
      draft.body.shift();
    } else draft.warnings.unshift('No headline found: please type one.');
  }
  if (draft.headlineFromImage) draft.warnings.unshift('Headline was read from a picture: check the spelling.');
  if (!hasText(draft)) {
    // Section openers and picture pages: left out unless she adds text.
    draft.include = false;
    draft.warnings.unshift('Not included: no article text (section opener or picture page). Add a paragraph to include it.');
  } else if (!draft.body.some((n) => n.type === 'p'))
    draft.warnings.unshift('No paragraph text: Adaptive Channel needs at least one paragraph.');
}

export function assignDocIds(drafts: ArticleDraft[]) {
  const used = new Map<number, number>();
  for (const d of drafts) {
    const start = d.pages[0] ?? 0;
    const n = (used.get(start) || 0) + 1;
    used.set(start, n);
    d.docId = String(start).padStart(4, '0') + (n > 1 ? `-${n}` : '');
  }
}

/** Build the article drafts of the issue from pages and their labels. */
export function assembleArticles(pages: ExtractedPage[], labels: Map<number, PageLabels>): ArticleDraft[] {
  const drafts: ArticleDraft[] = [];
  const pageById = new Map<string, TextBlock>();
  for (const p of pages) for (const b of p.blocks) pageById.set(b.id, b);
  // The article(s) still open after the last article page, for continuations.
  let open: { draft: ArticleDraft; lastPage: number; continues: boolean }[] = [];
  let counter = 0;

  for (const page of pages) {
    const l = labels.get(page.page);
    if (!l) continue;
    // Photo-only pages may continue an article (e.g. a hotel gallery), never start one.
    const photoOnly = l.page_kind === 'no_text';
    if (l.page_kind !== 'article' && !photoOnly) continue;
    const blockMap = new Map(page.blocks.map((b) => [b.id, b]));
    const imageMap = new Map(page.images.map((i) => [i.id, i]));
    const nowOpen: typeof open = [];

    for (const story of l.stories) {
      const part: Part = {
        page: page.page,
        blocks: l.blocks
          .filter((b) => b.story === story.key && blockMap.has(b.id))
          .map((label) => ({ block: blockMap.get(label.id)!, label })),
        images: l.images
          .filter((i) => i.story === story.key && (i.role === 'photo' || i.role === 'graphic') && imageMap.has(i.id))
          .map((label) => ({ image: imageMap.get(label.id)!, label })),
        headlineFromImage: story.headline_from_image,
        section: story.section,
      };
      const useful = part.blocks.some((b) => b.label.role !== 'ignore') || part.images.length > 0;
      if (!useful) continue;
      if (photoOnly && !(story.continues_from_previous_page && open.length)) continue;

      let target: ArticleDraft | null = null;
      if (story.continues_from_previous_page && open.length) {
        // Prefer the article that said it continues; else the last one.
        target = (open.find((o) => o.continues) || open[open.length - 1]).draft;
        // A section opener (title page without text) is not continued by a
        // story with its own headline: that is a new article.
        const hasHeadline = part.blocks.some((b) => b.label.role === 'headline');
        if (hasHeadline && !hasText(target)) target = null;
      }
      if (target) addPart(target, part, pageById, false);
      else {
        target = emptyDraft(`a${++counter}`);
        addPart(target, part, pageById, true);
        drafts.push(target);
      }
      nowOpen.push({ draft: target, lastPage: page.page, continues: story.continues_on_next_page });
    }
    if (nowOpen.length) open = nowOpen;
  }

  drafts.forEach(finish);
  // Articles without a section take the title of the last section opener.
  let opener = '';
  for (const d of drafts) {
    if (!d.include && !hasText(d)) {
      // Only short titles are section names ("TRAVEL", "Style"), not product names.
      const name = d.section || d.headline;
      if (name && name.length <= 30 && name.split(/\s+/).length <= 4) opener = name;
    }
    else if (!d.section && opener) d.section = opener;
  }
  assignDocIds(drafts);
  return drafts;
}

export function bodyText(nodes: BodyNode[]): string {
  return nodes
    .map((n) => {
      if (n.type === 'p') return plain(n.runs);
      if (n.type === 'hl2' || n.type === 'bq') return n.text;
      if (n.type === 'media') return n.caption;
      return n.items.join(' ');
    })
    .join('\n');
}
