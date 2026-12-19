// Server only: asks Claude to label one page. Claude returns block ids and
// roles, never text, so the exported wording always comes from the PDF.

import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { BLOCK_ROLES, IMAGE_ROLES, PAGE_KINDS, type ExtractedPage, type PageLabels } from './types';

export const MODEL = process.env.KIOSK_MODEL || 'claude-opus-5-5';
type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';
const EFFORT = (process.env.KIOSK_EFFORT as Effort) || 'low';

const LabelsSchema = z.object({
  page_kind: z.enum(PAGE_KINDS),
  stories: z.array(
    z.object({
      key: z.string(),
      continues_from_previous_page: z.boolean(),
      continues_on_next_page: z.boolean(),
      section: z.string().nullable(),
      headline_from_image: z.string().nullable(),
    }),
  ),
  blocks: z.array(z.object({ id: z.string(), story: z.string().nullable(), role: z.enum(BLOCK_ROLES) })),
  images: z.array(
    z.object({
      id: z.string(),
      story: z.string().nullable(),
      role: z.enum(IMAGE_ROLES),
      caption_block: z.string().nullable(),
      credit_block: z.string().nullable(),
    }),
  ),
});

// Stable across every page and issue, so it is cached.
const SYSTEM = `You label pages of a print magazine (exported from Keynote to PDF) so its articles can be delivered as NITF article files to a digital newsstand's "article mode", where readers read the text on a phone.

For each page you get a picture of the page, its text blocks (one block = one paragraph, with id, position in points from the top-left, font, size, bold/italic and the text) and its images (id, position, pixel size). You also get the end of the previous page's text and the start of the next page's text, to judge continuations.

Return labels only. Never rewrite, summarise or correct text: you refer to blocks by id.

PAGE KIND (the publisher's rule: only advertisements are not articles; everything else is):
- advertisement: a paid ad or house ad for a brand, product, event or the magazine's own app/club, typically a campaign image with a logo, slogan, URL. No article file.
- cover: the front cover. contents: the table of contents. No article file for either.
- no_text: no running text at all (a photo-only page, a wall of partner logos with no sentences).
- article: everything else with text: features, interviews, news, columns, the editor's letter, advertorials and sponsored features, shopping/product pages, award pages, partner or club presentations, travel and property pieces.
When unsure between advertisement and article, choose article if the page has sentences a reader would read; choose advertisement if the text is only brand names, slogans, addresses or calls to action.

STORIES: a page can hold several separate articles (two news items, a product page with independent blurbs that belong to one shopping feature counts as ONE story). Give each a key "A", "B", ... in reading order.
- continues_from_previous_page: true if this story is the continuation of an article from an earlier page (no new headline, the text carries on, or it is the second page of a spread with the same topic and no headline of its own). An intervening ad page does not break a continuation.
- continues_on_next_page: true if the text visibly carries on after this page.
- section: the section/category if printed or obvious (e.g. Travel, Polo, Fashion, Beauty, Jewellery & Watches, Interiors, Real Estate, Business, Lifestyle); else null.
- headline_from_image: if the headline of a NEW story is part of an image (not a text block), copy it from the picture in normal sentence or title case (not ALL CAPS); if the picture also holds a subtitle, add it after " | ", e.g. "London Hilton on Park Lane | A legendary hotel that needs little introduction". Else null.

BLOCKS: list EVERY block id of the page exactly once, in reading order (columns top to bottom, left column first, unless the layout clearly says otherwise). story: the key of the story it belongs to, or null for text that belongs to no story (ads, page furniture). Roles:
- headline: the article's main title (can be several blocks; list them in order). On a continuation page a new title-like block is usually a subheading.
- subtitle: a second title under the headline. section_label: a kicker/category above the headline (e.g. "TRAVEL", "London" in large type above the story).
- byline: the author's name(s) ("By ...", "Words: ...", or a name signing a letter). A job title on its own line (e.g. "Editor-in-Chief") is ignore. lead: the standfirst/intro paragraph set apart above or beside the body (different size or style).
- body: running text paragraphs. subheading: a heading inside the text (short, often bold). question: an interview question (often bold).
- pull_quote: a quotation pulled out and displayed large or set apart; quote_credit: who said it.
- caption: text describing a photo; photo_credit: the photographer/agency credit.
- list_item / numbered_item: bullet or numbered list entries (ingredients, practical info, product lists).
- closing_credits: small print at the end of an article (photo credits for the whole piece, thanks, addresses, websites, prices, "available at ...").
- ignore: page numbers, running heads, "Shop now"/"Discover" buttons, ad text, logos as text, repeated magazine name, decorative text.

IMAGES: for each image id: photo (an editorial photo or product shot belonging to a story), graphic (map, table, chart, infographic), headline_graphic (the headline itself is a picture), ignore (logos, decoration, ad artwork, background textures). story: the story key or null. caption_block / credit_block: the id of the caption or photo_credit block that belongs to this image, or null.`;

function describePage(page: ExtractedPage, prevTail: string, nextHead: string): string {
  return JSON.stringify({
    page: page.page,
    size_pt: [page.width, page.height],
    previous_page_text_end: prevTail || null,
    next_page_text_start: nextHead || null,
    blocks: page.blocks.map((b) => ({
      id: b.id,
      box: [Math.round(b.bbox.x), Math.round(b.bbox.y), Math.round(b.bbox.w), Math.round(b.bbox.h)],
      font: b.font,
      size: b.size,
      style: [b.bold && 'bold', b.italic && 'italic'].filter(Boolean).join(' ') || 'regular',
      text: b.text,
    })),
    images: page.images.map((i) => ({
      id: i.id,
      box: [Math.round(i.bbox.x), Math.round(i.bbox.y), Math.round(i.bbox.w), Math.round(i.bbox.h)],
      pixels: [i.pxW, i.pxH],
    })),
  });
}

/** Make sure every block and image is labelled exactly once, with valid ids. */
export function reconcile(page: ExtractedPage, raw: z.infer<typeof LabelsSchema>, fallback: PageLabels): PageLabels {
  const storyKeys = new Set(raw.stories.map((s) => s.key));
  const blockIds = new Set(page.blocks.map((b) => b.id));
  const imageIds = new Set(page.images.map((i) => i.id));
  const seen = new Set<string>();
  const blocks = raw.blocks
    .filter((b) => blockIds.has(b.id) && !seen.has(b.id) && seen.add(b.id))
    .map((b) => ({ ...b, story: b.story && storyKeys.has(b.story) ? b.story : null }));
  // A block the model left out keeps the rules' role, attached to the first story.
  for (const f of fallback.blocks)
    if (!seen.has(f.id))
      blocks.push({ id: f.id, role: f.role, story: raw.page_kind === 'article' && raw.stories[0] ? raw.stories[0].key : null });
  const seenImg = new Set<string>();
  const images = raw.images
    .filter((i) => imageIds.has(i.id) && !seenImg.has(i.id) && seenImg.add(i.id))
    .map((i) => ({
      ...i,
      story: i.story && storyKeys.has(i.story) ? i.story : null,
      caption_block: i.caption_block && blockIds.has(i.caption_block) ? i.caption_block : null,
      credit_block: i.credit_block && blockIds.has(i.credit_block) ? i.credit_block : null,
    }));
  for (const img of page.images)
    if (!seenImg.has(img.id)) images.push({ id: img.id, story: null, role: 'ignore', caption_block: null, credit_block: null });
  return { page_kind: raw.page_kind, stories: raw.stories, blocks, images, source: 'ai' };
}

export interface LabelUsage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

export async function labelPageWithClaude(opts: {
  page: ExtractedPage;
  imageJpegBase64: string;
  prevTail: string;
  nextHead: string;
  fallback: PageLabels;
}): Promise<{ labels: PageLabels; usage: LabelUsage }> {
  // Stay under the 60 s server limit (Vercel Hobby). A page usually takes a
  // few seconds; the browser retries a page that fails.
  const client = new Anthropic({ timeout: 50_000, maxRetries: 0 });
  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: EFFORT, format: betaZodOutputFormat(LabelsSchema) },
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral', ttl: '1h' } }],
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: opts.imageJpegBase64 } },
          { type: 'text', text: describePage(opts.page, opts.prevTail, opts.nextHead) },
        ],
      },
    ],
  });
  if (response.stop_reason === 'refusal') throw new Error('The AI declined this page.');
  if (response.stop_reason === 'max_tokens') throw new Error('The AI answer was cut off.');
  const parsed = response.parsed_output;
  if (!parsed) throw new Error('The AI answer could not be read.');
  const u = response.usage;
  return {
    labels: reconcile(opts.page, parsed, opts.fallback),
    usage: {
      input: u.input_tokens,
      output: u.output_tokens,
      cacheRead: u.cache_read_input_tokens ?? 0,
      cacheWrite: u.cache_creation_input_tokens ?? 0,
    },
  };
}
