'use client';
// Phase 2: publishes an issue to the website reader (Supabase tables
// reader_issues / reader_articles and the public "reader" bucket).
// The app's magazines/articles tables are never touched here.

import type { SupabaseClient } from '@supabase/supabase-js';
import { photoPixels, renderPageWebp } from './browser';
import type { ArticleDraft, BodyNode, ImageRef } from './types';
import type { IssueDraft } from './store';

/* eslint-disable @typescript-eslint/no-explicit-any */

const BUCKET = 'reader';
const PAGE_SIZE = 1600; // longest side of page pictures, in pixels
const THUMB_SIZE = 400;
const PHOTO_SIZE = 1600; // longest side of article photos on the website

/** What the WordPress plugin renders. Text only: it is escaped when shown. */
export type WebNode =
  | { t: 'p'; runs: { text: string; i?: boolean }[] }
  | { t: 'h2'; text: string }
  | { t: 'quote'; text: string; credit?: string }
  | { t: 'ul' | 'ol'; items: string[] }
  | { t: 'img'; src: string; w: number; h: number; caption?: string; credit?: string };

export function slugify(s: string): string {
  return (
    s
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'article'
  );
}

function canvasBlob(canvas: HTMLCanvasElement, type: string, q: number): Promise<Blob> {
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('encode failed'))), type, q));
}

/** A photo resized for the web (longest side PHOTO_SIZE), as JPEG. */
async function webPhoto(doc: any, ref: ImageRef): Promise<{ blob: Blob; w: number; h: number }> {
  const px = await photoPixels(doc, ref);
  const full = document.createElement('canvas');
  full.width = px.width;
  full.height = px.height;
  full.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(px.rgba), px.width, px.height), 0, 0);
  const scale = Math.min(1, PHOTO_SIZE / Math.max(px.width, px.height));
  const out = document.createElement('canvas');
  out.width = Math.round(px.width * scale);
  out.height = Math.round(px.height * scale);
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = '#ffffff'; // transparent PNGs get a white background
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(full, 0, 0, out.width, out.height);
  const blob = await canvasBlob(out, 'image/jpeg', 0.85);
  full.width = full.height = out.width = out.height = 0;
  return { blob, w: Math.round(px.width * scale), h: Math.round(px.height * scale) };
}

async function upload(supabase: SupabaseClient, path: string, blob: Blob): Promise<string> {
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
    upsert: true,
    contentType: blob.type,
    cacheControl: '31536000',
  });
  if (error) throw new Error(`Upload of ${path} failed: ${error.message}`);
  // Version the URL so a republished picture is not served from old caches.
  return `${supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl}?v=${Date.now().toString(36)}`;
}

function ext(blob: Blob) {
  return blob.type === 'image/webp' ? 'webp' : 'jpg';
}

export interface ReaderStatus {
  ready: boolean;
  message?: string;
}

/** Checks that the reader tables exist and this login may publish. */
export async function checkReaderSetup(supabase: SupabaseClient): Promise<ReaderStatus> {
  const { error } = await supabase.from('reader_issues').select('id').limit(1);
  if (error) {
    if (/relation .* does not exist|schema cache|not find the table/i.test(error.message))
      return { ready: false, message: 'The website reader tables are not set up yet (see SETUP in the project).' };
    return { ready: false, message: error.message };
  }
  const { data, error: rpcError } = await supabase.rpc('is_reader_admin');
  if (rpcError) return { ready: false, message: rpcError.message };
  if (!data) return { ready: false, message: 'Please sign in again to publish.' };
  return { ready: true };
}

export async function publishIssue(opts: {
  supabase: SupabaseClient;
  draft: IssueDraft;
  doc: any;
  publish: boolean; // true: visible on the website; false: saved as hidden draft
  onProgress: (text: string) => void;
}): Promise<string> {
  const { supabase, draft, doc, publish, onProgress } = opts;
  const articles = draft.articles.filter((a) => a.include && a.headline.trim());
  const slug = slugify(draft.meta.issueName || draft.fileName.replace(/\.pdf$/i, ''));
  const date = /^\d{8}$/.test(draft.meta.datePublication)
    ? `${draft.meta.datePublication.slice(0, 4)}-${draft.meta.datePublication.slice(4, 6)}-${draft.meta.datePublication.slice(6, 8)}`
    : null;
  const first = draft.pages[0];

  // 1. The issue row (hidden until the end).
  onProgress('Saving the issue…');
  const row = {
    slug,
    title: draft.meta.issueName || draft.fileName,
    publication_name: draft.meta.publicationName || null,
    date_publication: date,
    language: draft.meta.language || 'en',
    page_count: draft.pageCount,
    page_width: first?.width ?? null,
    page_height: first?.height ?? null,
    updated_at: new Date().toISOString(),
  };
  let issueId = draft.publishedIssueId;
  if (issueId) {
    const { error } = await supabase.from('reader_issues').update(row).eq('id', issueId);
    if (error) throw new Error(error.message);
  } else {
    const { data, error } = await supabase
      .from('reader_issues')
      .insert({ ...row, status: 'draft' })
      .select('id')
      .single();
    if (error) {
      if (/duplicate key/i.test(error.message))
        throw new Error(`An issue called "${row.title}" is already on the website. Use a different issue name.`);
      throw new Error(error.message);
    }
    issueId = data.id as string;
  }

  // 2. Page pictures and thumbnails.
  const pages: { n: number; src: string; w: number; h: number }[] = [];
  const thumbs: { n: number; src: string }[] = [];
  for (const p of draft.pages) {
    onProgress(`Page pictures ${p.page} / ${draft.pageCount}…`);
    const n = String(p.page).padStart(3, '0');
    const big = await renderPageWebp(doc, p.page, PAGE_SIZE);
    const scale = PAGE_SIZE / Math.max(p.width, p.height);
    pages.push({
      n: p.page,
      src: await upload(supabase, `${issueId}/pages/${n}.${ext(big)}`, big),
      w: Math.round(p.width * scale),
      h: Math.round(p.height * scale),
    });
    const small = await renderPageWebp(doc, p.page, THUMB_SIZE, 0.75);
    thumbs.push({ n: p.page, src: await upload(supabase, `${issueId}/thumbs/${n}.${ext(small)}`, small) });
  }

  // 3. Articles and their photos.
  const imageById = new Map(draft.pages.flatMap((p) => p.images).map((i) => [i.id, i]));
  const usedSlugs = new Set<string>();
  const rows = [];
  let photoCount = 0;
  const totalPhotos = articles.reduce((n, a) => n + a.body.filter((x) => x.type === 'media').length, 0);
  for (const [sort, a] of articles.entries()) {
    let s = slugify(a.headline);
    for (let k = 2; usedSlugs.has(s); k++) s = `${slugify(a.headline)}-${k}`;
    usedSlugs.add(s);
    const body: WebNode[] = [];
    for (const n of a.body as BodyNode[]) {
      if (n.type === 'p') {
        const runs = n.runs
          .filter((r) => r.text)
          .map((r) => (r.italic ? { text: r.text, i: true } : { text: r.text }));
        if (runs.some((r) => r.text.trim())) body.push({ t: 'p', runs });
      } else if (n.type === 'hl2' && n.text.trim()) body.push({ t: 'h2', text: n.text.trim() });
      else if (n.type === 'bq' && n.text.trim())
        body.push({ t: 'quote', text: n.text.trim(), ...(n.credit.trim() ? { credit: n.credit.trim() } : {}) });
      else if ((n.type === 'ul' || n.type === 'ol') && n.items.some((x) => x.trim()))
        body.push({ t: n.type, items: n.items.map((x) => x.trim()).filter(Boolean) });
      else if (n.type === 'media') {
        const ref = imageById.get(n.imageId);
        if (!ref) continue;
        onProgress(`Article photos ${++photoCount} / ${totalPhotos}…`);
        try {
          const photo = await webPhoto(doc, ref);
          const src = await upload(supabase, `${issueId}/images/${a.docId}-${String(photoCount).padStart(3, '0')}.jpg`, photo.blob);
          body.push({
            t: 'img',
            src,
            w: photo.w,
            h: photo.h,
            ...(n.caption.trim() ? { caption: n.caption.trim() } : {}),
            ...(n.credit.trim() ? { credit: n.credit.trim() } : {}),
          });
        } catch (e) {
          console.warn('Photo skipped', n.imageId, e);
        }
      }
    }
    rows.push(articleRow(issueId, a, s, sort, body));
  }

  onProgress('Saving the articles…');
  const { error: delError } = await supabase.from('reader_articles').delete().eq('issue_id', issueId);
  if (delError) throw new Error(delError.message);
  if (rows.length) {
    const { error } = await supabase.from('reader_articles').insert(rows);
    if (error) throw new Error(error.message);
  }

  // 4. Pictures and visibility last, so readers never see a half-done issue.
  const { error } = await supabase
    .from('reader_issues')
    .update({
      pages,
      thumbs,
      cover_url: pages[0]?.src ?? null,
      status: publish ? 'published' : 'draft',
      updated_at: new Date().toISOString(),
    })
    .eq('id', issueId);
  if (error) throw new Error(error.message);
  onProgress(publish ? 'Published.' : 'Saved (hidden from readers).');
  return issueId;
}

function articleRow(issueId: string, a: ArticleDraft, slug: string, sort: number, body: WebNode[]) {
  const firstImage = body.find((n): n is Extract<WebNode, { t: 'img' }> => n.t === 'img');
  return {
    issue_id: issueId,
    doc_id: a.docId,
    slug,
    sort,
    pages: a.pages,
    section: a.section.trim() || null,
    headline: a.headline.trim(),
    subtitle: a.subtitle.trim() || null,
    authors: a.authors.map((x) => x.trim()).filter(Boolean),
    lead: a.lead.trim() || null,
    body,
    credits: a.credits.trim() || null,
    image_url: firstImage?.src ?? null,
  };
}

export async function setIssueStatus(supabase: SupabaseClient, issueId: string, status: 'draft' | 'published') {
  const { error } = await supabase
    .from('reader_issues')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', issueId);
  if (error) throw new Error(error.message);
}
