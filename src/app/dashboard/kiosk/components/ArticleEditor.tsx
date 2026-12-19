'use client';

import { useMemo, useState } from 'react';
import type { ArticleDraft, BodyNode, ExtractedPage, Run } from '@/lib/kiosk/types';
import { PageCrop, PageWithBoxes, type Highlight } from './PageImage';

/* eslint-disable @typescript-eslint/no-explicit-any */

const input = 'mt-1 block w-full rounded border border-gray-300 px-2 py-1.5 text-sm text-gray-900';
const label = 'block text-xs font-medium text-gray-600 uppercase tracking-wide';
const smallBtn = 'px-2 py-0.5 text-xs rounded border border-gray-300 text-gray-700 hover:bg-gray-100 disabled:opacity-40';

const NODE_NAMES: Record<BodyNode['type'], string> = {
  p: 'Paragraph',
  hl2: 'Subheading',
  bq: 'Pull quote',
  ul: 'Bullet list',
  ol: 'Numbered list',
  media: 'Photo',
};

function plain(runs: Run[]) {
  return runs.map((r) => r.text).join('');
}

function nodeText(n: BodyNode): string {
  if (n.type === 'p') return plain(n.runs);
  if (n.type === 'hl2' || n.type === 'bq') return n.text;
  if (n.type === 'ul' || n.type === 'ol') return n.items.join('\n');
  return '';
}

/** Change a node's type, keeping its text. */
function convert(n: BodyNode, type: BodyNode['type']): BodyNode {
  if (n.type === 'media' || type === 'media') return n;
  const blockIds = 'blockIds' in n ? n.blockIds : [];
  const text = nodeText(n);
  if (type === 'p') return { type, runs: [{ text: text.replace(/\n/g, ' '), bold: false, italic: false }], blockIds };
  if (type === 'hl2') return { type, text: text.replace(/\n/g, ' '), blockIds };
  if (type === 'bq') return { type, text: text.replace(/\n/g, ' '), credit: n.type === 'bq' ? n.credit : '', blockIds };
  return { type, items: text.split(/\n+/).map((s) => s.trim()).filter(Boolean), blockIds };
}

function withText(n: BodyNode, text: string): BodyNode {
  if (n.type === 'p') {
    if (text === plain(n.runs)) return n;
    const italic = n.runs.length > 0 && n.runs.every((r) => r.italic);
    return { ...n, runs: [{ text, bold: false, italic }] };
  }
  if (n.type === 'hl2' || n.type === 'bq') return { ...n, text };
  if (n.type === 'ul' || n.type === 'ol') return { ...n, items: text.split('\n') };
  return n;
}

export default function ArticleEditor({
  article,
  doc,
  pages,
  canMerge,
  onChange,
  onMergeWithPrevious,
  onSplitAt,
}: {
  article: ArticleDraft;
  doc: any;
  pages: ExtractedPage[];
  canMerge: boolean;
  onChange: (a: ArticleDraft) => void;
  onMergeWithPrevious: () => void;
  onSplitAt: (nodeIndex: number) => void;
}) {
  const [focus, setFocus] = useState<number | null>(null);
  const [previewPage, setPreviewPage] = useState<number>(article.pages[0] ?? 1);
  const pageOf = (n: number) => pages[n - 1];
  const blockIndex = useMemo(() => {
    const m = new Map<string, { page: number; bbox: Highlight['bbox'] }>();
    for (const p of pages) {
      for (const b of p.blocks) m.set(b.id, { page: p.page, bbox: b.bbox });
      for (const i of p.images) m.set(i.id, { page: p.page, bbox: i.bbox });
    }
    return m;
  }, [pages]);

  const set = <K extends keyof ArticleDraft>(k: K, v: ArticleDraft[K]) => onChange({ ...article, [k]: v });
  const setNode = (i: number, n: BodyNode) => set('body', article.body.map((x, j) => (j === i ? n : x)));
  const move = (i: number, d: -1 | 1) => {
    const body = article.body.slice();
    const [n] = body.splice(i, 1);
    body.splice(i + d, 0, n);
    set('body', body);
  };

  const shownPage = article.pages.includes(previewPage) ? previewPage : article.pages[0];
  const highlights: Highlight[] = [];
  article.body.forEach((n, i) => {
    const ids = n.type === 'media' ? [n.imageId] : n.blockIds;
    for (const id of ids) {
      const hit = blockIndex.get(id);
      if (hit && hit.page === shownPage)
        highlights.push({ bbox: hit.bbox, kind: i === focus ? 'focus' : n.type === 'media' ? 'image' : 'text' });
    }
  });

  return (
    <div className='grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]'>
      <div className='space-y-4'>
        {article.warnings.length > 0 && (
          <ul className='rounded border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900 list-disc list-inside'>
            {article.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        )}
        <div className='flex flex-wrap items-center gap-3'>
          <label className='flex items-center gap-2 text-sm font-medium text-gray-800'>
            <input type='checkbox' checked={article.include} onChange={(e) => set('include', e.target.checked)} />
            Include this article
          </label>
          <button className={smallBtn} disabled={!canMerge} onClick={onMergeWithPrevious}>
            Merge with previous article
          </button>
        </div>
        <div className='grid gap-3 sm:grid-cols-2'>
          <div className='sm:col-span-2'>
            <label className={label}>Headline *</label>
            <input className={input} value={article.headline} onChange={(e) => set('headline', e.target.value)} />
          </div>
          <div className='sm:col-span-2'>
            <label className={label}>Subtitle</label>
            <input className={input} value={article.subtitle} onChange={(e) => set('subtitle', e.target.value)} />
          </div>
          <div>
            <label className={label}>Section</label>
            <input className={input} value={article.section} onChange={(e) => set('section', e.target.value)} />
          </div>
          <div>
            <label className={label}>Author(s), separated by commas</label>
            <input
              className={input}
              value={article.authors.join(', ')}
              onChange={(e) => set('authors', e.target.value.split(',').map((s) => s.trimStart()))}
              onBlur={() => set('authors', article.authors.map((s) => s.trim()).filter(Boolean))}
            />
          </div>
          <div>
            <label className={label}>PDF pages *</label>
            <input
              className={input}
              value={article.pages.join(', ')}
              onChange={(e) =>
                set(
                  'pages',
                  e.target.value
                    .split(/[ ,]+/)
                    .map(Number)
                    .filter((n) => Number.isInteger(n) && n > 0),
                )
              }
            />
          </div>
          <div>
            <label className={label}>Article ID *</label>
            <input className={input} value={article.docId} onChange={(e) => set('docId', e.target.value.trim())} />
          </div>
          <div className='sm:col-span-2'>
            <label className={label}>Lead paragraph</label>
            <textarea className={input} rows={2} value={article.lead} onChange={(e) => set('lead', e.target.value)} />
          </div>
        </div>

        <div>
          <h3 className='text-sm font-semibold text-gray-800 mb-2'>Text and photos, in reading order</h3>
          <ol className='space-y-2'>
            {article.body.map((n, i) => (
              <li
                key={i}
                onMouseEnter={() => {
                  setFocus(i);
                  const id = n.type === 'media' ? n.imageId : n.blockIds[0];
                  const hit = id && blockIndex.get(id);
                  if (hit) setPreviewPage(hit.page);
                }}
                className={`rounded border bg-white p-2 ${focus === i ? 'border-orange-400' : 'border-gray-200'}`}>
                <div className='flex flex-wrap items-center gap-1 mb-1'>
                  {n.type === 'media' ? (
                    <span className='text-xs font-medium text-emerald-700'>Photo</span>
                  ) : (
                    <select
                      className='text-xs border border-gray-300 rounded px-1 py-0.5 text-gray-800'
                      value={n.type}
                      onChange={(e) => setNode(i, convert(n, e.target.value as BodyNode['type']))}>
                      {(['p', 'hl2', 'bq', 'ul', 'ol'] as const).map((t) => (
                        <option key={t} value={t}>
                          {NODE_NAMES[t]}
                        </option>
                      ))}
                    </select>
                  )}
                  <span className='flex-1' />
                  <button className={smallBtn} disabled={i === 0} onClick={() => move(i, -1)} title='Move up'>
                    ↑
                  </button>
                  <button
                    className={smallBtn}
                    disabled={i === article.body.length - 1}
                    onClick={() => move(i, 1)}
                    title='Move down'>
                    ↓
                  </button>
                  <button
                    className={smallBtn}
                    disabled={i === 0}
                    onClick={() => onSplitAt(i)}
                    title='Start a new article from here'>
                    New article from here
                  </button>
                  <button
                    className={`${smallBtn} text-red-700`}
                    onClick={() => set('body', article.body.filter((_, j) => j !== i))}>
                    Remove
                  </button>
                </div>
                {n.type === 'media' ? (
                  (() => {
                    const hit = blockIndex.get(n.imageId);
                    const page = hit ? pageOf(hit.page) : null;
                    return (
                      <div className='flex gap-3'>
                        {hit && page && (
                          <PageCrop doc={doc} pageNo={hit.page} pageW={page.width} bbox={hit.bbox} width={110} />
                        )}
                        <div className='flex-1 space-y-1'>
                          <input
                            className={input}
                            placeholder='Caption (optional)'
                            value={n.caption}
                            onChange={(e) => setNode(i, { ...n, caption: e.target.value })}
                          />
                          <input
                            className={input}
                            placeholder='Photographer / credit (optional)'
                            value={n.credit}
                            onChange={(e) => setNode(i, { ...n, credit: e.target.value })}
                          />
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <>
                    <textarea
                      className={`${input} ${n.type === 'hl2' ? 'font-semibold' : ''} ${
                        n.type === 'p' && n.runs.length && n.runs.every((r) => r.italic) ? 'italic' : ''
                      }`}
                      rows={n.type === 'hl2' ? 1 : n.type === 'p' ? Math.min(8, Math.ceil(nodeText(n).length / 90) + 1) : 3}
                      value={nodeText(n)}
                      onChange={(e) => setNode(i, withText(n, e.target.value))}
                    />
                    {n.type === 'bq' && (
                      <input
                        className={input}
                        placeholder='Person quoted (optional)'
                        value={n.credit}
                        onChange={(e) => setNode(i, { ...n, credit: e.target.value })}
                      />
                    )}
                  </>
                )}
              </li>
            ))}
          </ol>
          <button
            className={`${smallBtn} mt-2`}
            onClick={() => set('body', [...article.body, { type: 'p', runs: [{ text: '', bold: false, italic: false }], blockIds: [] }])}>
            + Add paragraph
          </button>
        </div>
        <div>
          <label className={label}>Closing credits</label>
          <textarea className={input} rows={2} value={article.credits} onChange={(e) => set('credits', e.target.value)} />
        </div>
      </div>

      <div className='xl:sticky xl:top-4 self-start'>
        <div className='flex flex-wrap gap-1 mb-2'>
          {article.pages.map((p) => (
            <button
              key={p}
              onClick={() => setPreviewPage(p)}
              className={`px-2 py-0.5 text-xs rounded ${p === shownPage ? 'bg-indigo-600 text-white' : 'bg-white border border-gray-300 text-gray-700'}`}>
              Page {p}
            </button>
          ))}
        </div>
        {shownPage && pageOf(shownPage) && (
          <PageWithBoxes
            doc={doc}
            pageNo={shownPage}
            pageW={pageOf(shownPage).width}
            pageH={pageOf(shownPage).height}
            width={420}
            highlights={highlights}
          />
        )}
        <p className='mt-2 text-xs text-gray-500'>
          Blue: text used. Green: photos used. Orange: the item under your mouse.
        </p>
      </div>
    </div>
  );
}
