// Writes one article as NITF 3.6, following Adaptive Channel's template v1.2.

import type { ArticleDraft, IssueMeta, Run } from './types';

export function esc(s: string): string {
  return s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '') // not allowed in XML 1.0
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function clean(s: string | undefined | null): string {
  return (s || '').replace(/\s+/g, ' ').trim();
}

function attrs(pairs: [string, string | undefined][]): string {
  return pairs
    .filter(([, v]) => v !== undefined && clean(v) !== '')
    .map(([k, v]) => ` ${k}="${esc(clean(v))}"`)
    .join('');
}

/** Inline text: italics become <em>. Bold has no NITF element and stays plain. */
function inline(runs: Run[]): string {
  const merged: { text: string; italic: boolean }[] = [];
  for (const r of runs) {
    const last = merged[merged.length - 1];
    if (last && last.italic === r.italic) last.text += r.text;
    else merged.push({ text: r.text, italic: r.italic });
  }
  // Keep spaces outside <em> so "a <em>b</em> c" reads right.
  return merged
    .map((m) => {
      const text = m.text.replace(/\s+/g, ' ');
      if (!m.italic || !text.trim()) return esc(text);
      const lead = text.match(/^\s*/)![0];
      const trail = text.match(/\s*$/)![0];
      return `${lead}<em>${esc(text.trim())}</em>${trail}`;
    })
    .join('')
    .trim();
}

export interface ImageFile {
  fileName: string; // e.g. 0016-01.jpg
  mime: 'image/jpeg' | 'image/png';
}

export function articleFileName(docId: string): string {
  return `article-${docId}.xml`;
}

export function buildNitf(a: ArticleDraft, meta: IssueMeta, images: Map<string, ImageFile>): string {
  const L: string[] = [];
  const ind = (n: number) => '  '.repeat(n);
  L.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  L.push(
    `<nitf xmlns="http://iptc.org/std/NITF/2006-10-18/" version="-//IPTC//DTD NITF 3.6//EN"${attrs([['baselang', meta.language]])}>`,
  );
  L.push(`${ind(1)}<head>`);
  L.push(`${ind(2)}<docdata>`);
  L.push(`${ind(3)}<doc-id${attrs([['id-string', a.docId]])}/>`);
  if (clean(meta.copyrightHolder))
    L.push(`${ind(3)}<doc.copyright${attrs([['holder', meta.copyrightHolder], ['year', meta.copyrightYear]])}/>`);
  L.push(`${ind(2)}</docdata>`);
  L.push(
    `${ind(2)}<pubdata${attrs([
      ['type', 'print'],
      ['name', meta.publicationName],
      ['issue', meta.issueName],
      ['date.publication', meta.datePublication],
      ['position.section', a.section],
      ['position.sequence', a.pages.join(',')],
    ])}/>`,
  );
  L.push(`${ind(1)}</head>`);
  L.push(`${ind(1)}<body>`);
  L.push(`${ind(2)}<body.head>`);
  L.push(`${ind(3)}<hedline>`);
  L.push(`${ind(4)}<hl1>${esc(clean(a.headline))}</hl1>`);
  if (clean(a.subtitle)) L.push(`${ind(4)}<hl2>${esc(clean(a.subtitle))}</hl2>`);
  L.push(`${ind(3)}</hedline>`);
  for (const author of a.authors.map(clean).filter(Boolean))
    L.push(`${ind(3)}<byline><person>${esc(author)}</person></byline>`);
  if (clean(a.lead)) L.push(`${ind(3)}<abstract><p>${esc(clean(a.lead))}</p></abstract>`);
  L.push(`${ind(2)}</body.head>`);
  L.push(`${ind(2)}<body.content>`);
  for (const n of a.body) {
    if (n.type === 'p') {
      const html = inline(n.runs);
      if (html) L.push(`${ind(3)}<p>${html}</p>`);
    } else if (n.type === 'hl2') {
      if (clean(n.text)) L.push(`${ind(3)}<hl2>${esc(clean(n.text))}</hl2>`);
    } else if (n.type === 'bq') {
      if (!clean(n.text)) continue;
      L.push(`${ind(3)}<bq>`);
      L.push(`${ind(4)}<block><p>${esc(clean(n.text))}</p></block>`);
      if (clean(n.credit)) L.push(`${ind(4)}<credit>${esc(clean(n.credit))}</credit>`);
      L.push(`${ind(3)}</bq>`);
    } else if (n.type === 'ul' || n.type === 'ol') {
      const items = n.items.map(clean).filter(Boolean);
      if (!items.length) continue;
      L.push(`${ind(3)}<${n.type}>`);
      for (const it of items) L.push(`${ind(4)}<li>${esc(it)}</li>`);
      L.push(`${ind(3)}</${n.type}>`);
    } else if (n.type === 'media') {
      const file = images.get(n.imageId);
      if (!file) continue;
      L.push(`${ind(3)}<media media-type="image">`);
      L.push(`${ind(4)}<media-reference${attrs([['source', file.fileName], ['mime-type', file.mime]])}/>`);
      if (clean(n.caption)) L.push(`${ind(4)}<media-caption>${esc(clean(n.caption))}</media-caption>`);
      if (clean(n.credit)) L.push(`${ind(4)}<media-producer>${esc(clean(n.credit))}</media-producer>`);
      L.push(`${ind(3)}</media>`);
    }
  }
  L.push(`${ind(2)}</body.content>`);
  if (clean(a.credits)) {
    L.push(`${ind(2)}<body.end>`);
    L.push(`${ind(3)}<tagline>${esc(clean(a.credits))}</tagline>`);
    L.push(`${ind(2)}</body.end>`);
  }
  L.push(`${ind(1)}</body>`);
  L.push(`</nitf>`);
  return L.join('\n') + '\n';
}
