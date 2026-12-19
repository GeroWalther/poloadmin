'use client';

import { useMemo, useState } from 'react';
import { assignDocIds } from '@/lib/kiosk/assemble';
import type { IssueDraft } from '@/lib/kiosk/store';
import type { ArticleDraft, PageLabels } from '@/lib/kiosk/types';
import { validateIssue } from '@/lib/kiosk/validate';
import { buildArticles } from '@/lib/kiosk/process';
import ArticleEditor from './ArticleEditor';
import ExportPanel from './ExportPanel';
import PagesPanel from './PagesPanel';
import WebsitePanel from './WebsitePanel';

/* eslint-disable @typescript-eslint/no-explicit-any */

type Tab = 'articles' | 'pages' | 'export' | 'website';

export default function ReviewView({
  draft,
  doc,
  onChange,
  onRelabel,
  onClose,
}: {
  draft: IssueDraft;
  doc: any;
  onChange: (d: IssueDraft) => void;
  onRelabel: (pages: number[]) => Promise<Record<number, PageLabels> | undefined>;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>('articles');
  const [selected, setSelected] = useState<string | null>(draft.articles[0]?.key ?? null);
  const [filter, setFilter] = useState<'all' | 'included' | 'problems'>('all');

  const problems = useMemo(
    () => validateIssue(draft.articles, draft.meta, draft.pageCount),
    [draft.articles, draft.meta, draft.pageCount],
  );
  const errorsByKey = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of problems) if (p.level === 'error' && p.articleKey) m.set(p.articleKey, (m.get(p.articleKey) || 0) + 1);
    return m;
  }, [problems]);

  const setArticles = (articles: ArticleDraft[]) => onChange({ ...draft, articles });
  const index = draft.articles.findIndex((a) => a.key === selected);
  const article = index >= 0 ? draft.articles[index] : null;

  const visible = draft.articles.filter((a) =>
    filter === 'all' ? true : filter === 'included' ? a.include : errorsByKey.has(a.key) || a.warnings.length > 0,
  );

  const mergeWithPrevious = () => {
    if (index <= 0) return;
    const prev = draft.articles[index - 1];
    const cur = draft.articles[index];
    const merged: ArticleDraft = {
      ...prev,
      include: prev.include || cur.include,
      pages: [...new Set([...prev.pages, ...cur.pages])].sort((a, b) => a - b),
      body: [
        ...prev.body,
        ...(cur.headline && cur.headline !== prev.headline ? [{ type: 'hl2' as const, text: cur.headline, blockIds: [] }] : []),
        ...cur.body,
      ],
      authors: [...new Set([...prev.authors, ...cur.authors])],
      credits: [prev.credits, cur.credits].filter(Boolean).join(' '),
      warnings: prev.warnings.filter((w) => !w.startsWith('Not included')),
    };
    const articles = draft.articles.filter((_, i) => i !== index).map((a, i) => (i === index - 1 ? merged : a));
    assignDocIds(articles);
    setArticles(articles);
    setSelected(merged.key);
  };

  const splitAt = (nodeIndex: number) => {
    if (!article) return;
    const head = article.body.slice(0, nodeIndex);
    const tail = article.body.slice(nodeIndex);
    const first = tail[0];
    const startsWithHeading = first && first.type === 'hl2';
    const newArticle: ArticleDraft = {
      ...article,
      key: `a${Date.now().toString(36)}`,
      headline: startsWithHeading ? first.text : '',
      subtitle: '',
      lead: '',
      authors: [],
      credits: '',
      body: startsWithHeading ? tail.slice(1) : tail,
      warnings: startsWithHeading ? [] : ['No headline found: please type one.'],
    };
    // Pages of the new article: those its blocks come from, else the same.
    const pageOfId = new Map<string, number>();
    for (const p of draft.pages) {
      for (const b of p.blocks) pageOfId.set(b.id, p.page);
      for (const i of p.images) pageOfId.set(i.id, p.page);
    }
    const pagesOf = (nodes: typeof article.body) => {
      const s = new Set<number>();
      for (const n of nodes) for (const id of n.type === 'media' ? [n.imageId] : n.blockIds) if (pageOfId.has(id)) s.add(pageOfId.get(id)!);
      return [...s].sort((a, b) => a - b);
    };
    const headPages = pagesOf(head);
    const tailPages = pagesOf(newArticle.body);
    const articles = draft.articles.slice();
    articles.splice(index, 1, { ...article, body: head, pages: headPages.length ? headPages : article.pages }, {
      ...newArticle,
      pages: tailPages.length ? tailPages : article.pages,
    });
    assignDocIds(articles);
    setArticles(articles);
    setSelected(newArticle.key);
  };

  const rebuild = (labels: Record<number, PageLabels>) => {
    const articles = buildArticles(draft.pages, labels);
    onChange({ ...draft, labels, articles });
    setSelected(articles[0]?.key ?? null);
  };

  const tabs: [Tab, string][] = [
    ['articles', `Articles (${draft.articles.filter((a) => a.include).length})`],
    ['pages', 'Pages'],
    ['export', 'Download for Adaptive Channel'],
    ['website', 'Website reader'],
  ];
  const errorCount = problems.filter((p) => p.level === 'error').length;

  return (
    <div>
      <div className='flex flex-wrap items-center justify-between gap-3 mb-4'>
        <div>
          <h2 className='text-xl font-semibold text-gray-900'>{draft.meta.issueName || draft.fileName}</h2>
          <p className='text-sm text-gray-500'>
            {draft.fileName} · {draft.pageCount} pages
            {draft.aiCost > 0 ? ` · AI cost about $${draft.aiCost.toFixed(2)}` : ''}
            {errorCount ? ` · ${errorCount} thing(s) to fix before download` : ' · ready to download'}
          </p>
        </div>
        <button onClick={onClose} className='text-sm text-gray-600 hover:text-gray-900'>
          ← All issues
        </button>
      </div>
      {draft.notes.length > 0 && (
        <ul className='mb-4 rounded border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900 list-disc list-inside'>
          {draft.notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      )}
      <div className='flex flex-wrap gap-2 mb-6'>
        {tabs.map(([t, name]) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-t-lg ${tab === t ? 'bg-white text-gray-800 font-semibold' : 'bg-gray-200 text-gray-600 hover:bg-gray-300'}`}>
            {name}
          </button>
        ))}
      </div>

      {tab === 'articles' && (
        <div className='grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]'>
          <aside className='bg-white shadow rounded-lg p-3 self-start lg:sticky lg:top-4 max-h-[85vh] overflow-auto'>
            <select
              className='mb-2 w-full text-sm border border-gray-300 rounded px-2 py-1 text-gray-800'
              value={filter}
              onChange={(e) => setFilter(e.target.value as typeof filter)}>
              <option value='all'>All articles</option>
              <option value='included'>Included only</option>
              <option value='problems'>With notes or problems</option>
            </select>
            <ul className='space-y-1'>
              {visible.map((a) => (
                <li key={a.key}>
                  <button
                    onClick={() => setSelected(a.key)}
                    className={`w-full text-left rounded px-2 py-1.5 text-sm ${a.key === selected ? 'bg-indigo-50 ring-1 ring-indigo-300' : 'hover:bg-gray-50'} ${a.include ? 'text-gray-900' : 'text-gray-400'}`}>
                    <span className='flex items-center gap-2'>
                      <input
                        type='checkbox'
                        checked={a.include}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setArticles(draft.articles.map((x) => (x.key === a.key ? { ...x, include: e.target.checked } : x)))}
                      />
                      <span className='truncate flex-1'>{a.headline || <i>No headline</i>}</span>
                      {a.include && errorsByKey.has(a.key) && <span className='text-red-600' title='Must be fixed'>●</span>}
                      {a.include && !errorsByKey.has(a.key) && a.warnings.length > 0 && (
                        <span className='text-amber-500' title='Notes'>●</span>
                      )}
                    </span>
                    <span className='block pl-6 text-xs text-gray-500'>
                      p. {a.pages.join(', ')} {a.section ? `· ${a.section}` : ''}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </aside>
          <section className='bg-white shadow rounded-lg p-4'>
            {article ? (
              <ArticleEditor
                key={article.key}
                article={article}
                doc={doc}
                pages={draft.pages}
                canMerge={index > 0}
                onChange={(a) => setArticles(draft.articles.map((x) => (x.key === a.key ? a : x)))}
                onMergeWithPrevious={mergeWithPrevious}
                onSplitAt={splitAt}
              />
            ) : (
              <p className='text-gray-500'>Choose an article on the left.</p>
            )}
          </section>
        </div>
      )}
      {tab === 'pages' && <PagesPanel draft={draft} doc={doc} onRebuild={rebuild} onRelabel={onRelabel} />}
      {tab === 'export' && (
        <ExportPanel
          draft={draft}
          doc={doc}
          problems={problems}
          onMetaChange={(meta) => onChange({ ...draft, meta })}
          onShowArticle={(key) => {
            setSelected(key);
            setFilter('all');
            setTab('articles');
          }}
        />
      )}
      {tab === 'website' && <WebsitePanel draft={draft} doc={doc} problems={problems} onChange={onChange} />}
    </div>
  );
}
