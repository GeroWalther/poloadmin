'use client';

import { useState } from 'react';
import { bodySizeOf, rulesForPage } from '@/lib/kiosk/rules';
import type { IssueDraft } from '@/lib/kiosk/store';
import { PAGE_KINDS, type PageKind, type PageLabels } from '@/lib/kiosk/types';
import { usePageImage } from './PageImage';

/* eslint-disable @typescript-eslint/no-explicit-any */

const KIND_NAMES: Record<PageKind, string> = {
  article: 'Article',
  advertisement: 'Advertisement',
  cover: 'Cover',
  contents: 'Contents',
  no_text: 'No text',
};

const KIND_COLOURS: Record<PageKind, string> = {
  article: 'bg-indigo-100 text-indigo-800',
  advertisement: 'bg-gray-200 text-gray-700',
  cover: 'bg-gray-200 text-gray-700',
  contents: 'bg-gray-200 text-gray-700',
  no_text: 'bg-gray-100 text-gray-600',
};

function Thumb({ doc, page }: { doc: any; page: number }) {
  const { ref, url } = usePageImage(doc, page, 360);
  return (
    <div ref={ref} className='aspect-[595/765] bg-gray-200 rounded overflow-hidden'>
      {/* eslint-disable-next-line @next/next/no-img-element -- local blob URL, not optimisable */}
      {url && <img src={url} alt={`Page ${page}`} className='w-full h-full object-cover' />}
    </div>
  );
}

export default function PagesPanel({
  draft,
  doc,
  onRebuild,
  onRelabel,
}: {
  draft: IssueDraft;
  doc: any;
  onRebuild: (labels: Record<number, PageLabels>) => void;
  onRelabel: (pages: number[]) => Promise<Record<number, PageLabels> | undefined>;
}) {
  const [labels, setLabels] = useState<Record<number, PageLabels>>(draft.labels);
  const [changed, setChanged] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);

  const setKind = (page: number, kind: PageKind) => {
    const current = labels[page];
    let next: PageLabels = { ...current, page_kind: kind };
    // An ad turned into an article needs stories: start from the rules.
    if (kind === 'article' && !current.stories.length) {
      const body = bodySizeOf(draft.pages);
      next = { ...rulesForPage(draft.pages[page - 1], body), page_kind: 'article' };
    }
    setLabels({ ...labels, [page]: next });
    setChanged(new Set(changed).add(page));
  };

  return (
    <div className='bg-white shadow rounded-lg p-4'>
      <div className='flex flex-wrap items-center gap-3 mb-4'>
        <p className='text-sm text-gray-600 flex-1'>
          What each page is. Only article pages become article files. If a page is wrong, change it, then rebuild the
          articles.
        </p>
        <button
          disabled={!changed.size || !!busy}
          onClick={async () => {
            setBusy('Asking the AI again…');
            const relabelled = await onRelabel([...changed]);
            if (relabelled) {
              // Keep the kind she chose, take the AI's details for the rest.
              const merged = { ...relabelled };
              for (const p of changed) merged[p] = { ...relabelled[p], page_kind: labels[p].page_kind };
              setLabels(merged);
            }
            setBusy(null);
          }}
          className='px-3 py-1.5 rounded-md text-sm font-medium border border-indigo-600 text-indigo-700 hover:bg-indigo-50 disabled:opacity-40'>
          Ask AI again for changed pages
        </button>
        <button
          disabled={!changed.size || !!busy}
          onClick={() => {
            if (!confirm('Rebuild all articles from the pages? Changes you made to articles will be lost.')) return;
            onRebuild(labels);
            setChanged(new Set());
          }}
          className='px-3 py-1.5 rounded-md text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40'>
          Rebuild articles
        </button>
      </div>
      {busy && <p className='mb-3 text-sm text-indigo-700'>{busy}</p>}
      <div className='grid gap-4 grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8'>
        {draft.pages.map((p) => {
          const kind = labels[p.page]?.page_kind ?? 'article';
          return (
            <div key={p.page} className={`rounded p-1 ${changed.has(p.page) ? 'ring-2 ring-orange-400' : ''}`}>
              <Thumb doc={doc} page={p.page} />
              <div className='mt-1 flex items-center justify-between gap-1'>
                <span className='text-xs text-gray-500'>{p.page}</span>
                <select
                  value={kind}
                  onChange={(e) => setKind(p.page, e.target.value as PageKind)}
                  className={`text-xs rounded px-1 py-0.5 border-0 ${KIND_COLOURS[kind]}`}>
                  {PAGE_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {KIND_NAMES[k]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
