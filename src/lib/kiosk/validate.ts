// Checks the included articles against Adaptive Channel's spec v1.2 before export.

import type { ArticleDraft, IssueMeta } from './types';

export interface Problem {
  level: 'error' | 'warning';
  articleKey?: string;
  message: string;
}

export function validateIssue(articles: ArticleDraft[], meta: IssueMeta, pageCount: number): Problem[] {
  const out: Problem[] = [];
  const included = articles.filter((a) => a.include);
  if (!included.length) out.push({ level: 'error', message: 'No article is included.' });
  if (meta.datePublication && !/^\d{8}$/.test(meta.datePublication))
    out.push({ level: 'error', message: 'Issue date must be YYYYMMDD, e.g. 20260901.' });
  if (!meta.datePublication) out.push({ level: 'warning', message: 'Issue date is recommended.' });
  if (!meta.publicationName.trim()) out.push({ level: 'warning', message: 'Publication name is recommended.' });
  if (meta.language && !/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(meta.language))
    out.push({ level: 'error', message: 'Language must be a code like en or de.' });

  const ids = new Map<string, number>();
  for (const a of included) ids.set(a.docId, (ids.get(a.docId) || 0) + 1);

  for (const a of included) {
    const name = a.headline.trim() || `article ${a.docId}`;
    const err = (message: string) => out.push({ level: 'error', articleKey: a.key, message: `${name}: ${message}` });
    const warn = (message: string) => out.push({ level: 'warning', articleKey: a.key, message: `${name}: ${message}` });
    if (!a.docId.trim()) err('missing article identifier.');
    else if (!/^[A-Za-z0-9._-]+$/.test(a.docId)) err('identifier may only use letters, digits, dot, dash and underscore.');
    if ((ids.get(a.docId) || 0) > 1) err(`identifier ${a.docId} is used twice.`);
    if (!a.headline.trim()) err('headline is required.');
    if (!a.body.some((n) => n.type === 'p' && n.runs.some((r) => r.text.trim()))) err('needs at least one paragraph.');
    if (!a.pages.length) err('PDF page number is required.');
    for (const p of a.pages) if (p < 1 || p > pageCount) err(`page ${p} is outside the PDF (1–${pageCount}).`);
    if (!a.section.trim()) warn('section is recommended.');
    if (!a.authors.length) warn('no author (recommended when the article has one).');
    if (!a.lead.trim()) warn('no lead paragraph (recommended when the article has one).');
    if (a.headlineFromImage) warn('headline was read from a picture: check it.');
  }
  return out;
}
