// Shared types for the kiosk (Adaptive Channel article mode) export.
// Coordinates are PDF points with the origin at the TOP-left of the page.

export interface BBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A piece of text with one style. */
export interface Run {
  text: string;
  bold: boolean;
  italic: boolean;
}

/** One paragraph of text as laid out in the PDF. */
export interface TextBlock {
  id: string; // unique within the issue, e.g. "p16-b3"
  page: number; // 1-based PDF page
  bbox: BBox;
  size: number; // dominant font size in pt
  font: string; // dominant font name without subset prefix
  bold: boolean; // whole block is bold
  italic: boolean; // whole block is italic
  runs: Run[];
  text: string; // plain text of all runs
}

/** A raster image drawn on a page. */
export interface ImageRef {
  id: string; // unique within the issue, e.g. "p16-i1"
  page: number;
  bbox: BBox;
  objId: string; // pdf.js object id, used to read pixels again at export
  pxW: number;
  pxH: number;
  /** Part of the embedded image that is visible on the page, in image pixels (Keynote masks photos). */
  crop?: { x: number; y: number; w: number; h: number };
}

export interface ExtractedPage {
  page: number;
  width: number;
  height: number;
  blocks: TextBlock[];
  images: ImageRef[];
}

// ---------------------------------------------------------------------------
// Labels: what each block and image on a page is. Produced by the AI step or,
// without AI, by the rules in rules.ts. Same shape either way.

export const PAGE_KINDS = [
  'article', // anything with editorial or advertorial text: becomes an article
  'advertisement', // a paid ad: no article file
  'cover', // the front cover: no article file (Adaptive Channel spec)
  'contents', // table of contents: no article file (Adaptive Channel spec)
  'no_text', // no running text at all (logo wall, photo-only page)
] as const;
export type PageKind = (typeof PAGE_KINDS)[number];

export const BLOCK_ROLES = [
  'headline',
  'subtitle',
  'section_label', // e.g. "TRAVEL", "London" above a headline
  'byline',
  'lead', // standfirst / intro shown above the body
  'body',
  'subheading',
  'question', // interview question
  'pull_quote',
  'quote_credit',
  'caption',
  'photo_credit',
  'list_item', // bullet
  'numbered_item',
  'closing_credits',
  'ignore', // page furniture, ad text, "Shop now" buttons, page numbers, URLs alone
] as const;
export type BlockRole = (typeof BLOCK_ROLES)[number];

export const IMAGE_ROLES = [
  'photo',
  'graphic', // map, table, chart: sent as an image
  'headline_graphic', // the headline itself is a picture
  'ignore', // logos, decoration, ad artwork
] as const;
export type ImageRole = (typeof IMAGE_ROLES)[number];

export interface StoryLabel {
  key: string; // "A", "B"... unique on the page
  continues_from_previous_page: boolean;
  continues_on_next_page: boolean;
  section: string | null;
  headline_from_image: string | null; // text read from a headline_graphic
}

export interface BlockLabel {
  id: string;
  story: string | null;
  role: BlockRole;
}

export interface ImageLabel {
  id: string;
  story: string | null;
  role: ImageRole;
  caption_block: string | null;
  credit_block: string | null;
}

export interface PageLabels {
  page_kind: PageKind;
  stories: StoryLabel[];
  blocks: BlockLabel[]; // in reading order
  images: ImageLabel[];
  source: 'ai' | 'rules';
}

// ---------------------------------------------------------------------------
// The editable article model the review screen works on.

export type BodyNode =
  | { type: 'p'; runs: Run[]; blockIds: string[] }
  | { type: 'hl2'; text: string; blockIds: string[] }
  | { type: 'media'; imageId: string; caption: string; credit: string }
  | { type: 'bq'; text: string; credit: string; blockIds: string[] }
  | { type: 'ul' | 'ol'; items: string[]; blockIds: string[] };

export interface ArticleDraft {
  key: string; // stable key inside the draft
  include: boolean;
  docId: string;
  pages: number[];
  section: string;
  headline: string;
  headlineFromImage: boolean; // headline was read from a picture: check it
  subtitle: string;
  authors: string[];
  lead: string;
  body: BodyNode[];
  credits: string;
  warnings: string[];
}

export interface IssueMeta {
  publicationName: string;
  issueName: string; // as printed, e.g. "Autumn 2026"
  datePublication: string; // YYYYMMDD
  language: string; // en
  copyrightHolder: string;
  copyrightYear: string;
}
