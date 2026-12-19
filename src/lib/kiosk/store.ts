'use client';
// Drafts are kept in the browser (IndexedDB), so work survives a reload and
// nothing is written to the database until "Publish to website".

import { del, get, set } from 'idb-keyval';
import type { ArticleDraft, ExtractedPage, IssueMeta, PageLabels } from './types';

export interface IssueDraft {
  id: string;
  fileName: string;
  pageCount: number;
  meta: IssueMeta;
  pages: ExtractedPage[];
  labels: Record<number, PageLabels>;
  articles: ArticleDraft[];
  notes: string[]; // e.g. pages the AI could not label
  aiCost: number; // USD estimate
  createdAt: number;
  updatedAt: number;
  publishedIssueId?: string;
  publishedAt?: number;
}

export interface DraftSummary {
  id: string;
  fileName: string;
  issueName: string;
  articleCount: number;
  updatedAt: number;
  publishedAt?: number;
}

const INDEX = 'kiosk:index';
const draftKey = (id: string) => `kiosk:draft:${id}`;
const pdfKey = (id: string) => `kiosk:pdf:${id}`;

export async function listDrafts(): Promise<DraftSummary[]> {
  return ((await get<DraftSummary[]>(INDEX)) || []).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveDraft(d: IssueDraft): Promise<void> {
  d.updatedAt = Date.now();
  await set(draftKey(d.id), d);
  const index = (await get<DraftSummary[]>(INDEX)) || [];
  const summary: DraftSummary = {
    id: d.id,
    fileName: d.fileName,
    issueName: d.meta.issueName,
    articleCount: d.articles.filter((a) => a.include).length,
    updatedAt: d.updatedAt,
    publishedAt: d.publishedAt,
  };
  await set(INDEX, [summary, ...index.filter((s) => s.id !== d.id)]);
}

export const loadDraft = (id: string) => get<IssueDraft>(draftKey(id));
export const savePdf = (id: string, bytes: Uint8Array) => set(pdfKey(id), new Blob([bytes as BlobPart], { type: 'application/pdf' }));

export async function loadPdf(id: string): Promise<Uint8Array | null> {
  const blob = await get<Blob>(pdfKey(id));
  return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
}

export async function deleteDraft(id: string): Promise<void> {
  await del(draftKey(id));
  await del(pdfKey(id));
  const index = (await get<DraftSummary[]>(INDEX)) || [];
  await set(INDEX, index.filter((s) => s.id !== id));
}

const META_KEY = 'kiosk:last-meta';
export const loadLastMeta = () => get<IssueMeta>(META_KEY);
export const saveLastMeta = (m: IssueMeta) => set(META_KEY, m);
