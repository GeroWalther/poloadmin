'use client';

import { useEffect, useState } from 'react';
import { deleteDraft, listDrafts, loadLastMeta, type DraftSummary } from '@/lib/kiosk/store';
import type { IssueMeta } from '@/lib/kiosk/types';

const DEFAULT_META: IssueMeta = {
  publicationName: 'Polo & Lifestyle – The London Magazine',
  issueName: '',
  datePublication: '',
  language: 'en',
  copyrightHolder: '',
  copyrightYear: '',
};

const input = 'mt-1 block w-full rounded border border-gray-300 px-3 py-2 text-gray-900';
const label = 'block text-sm font-medium text-gray-700';

export default function KioskHome({
  onStart,
  onOpen,
}: {
  onStart: (file: File, meta: IssueMeta, useAi: boolean) => void;
  onOpen: (id: string) => void;
}) {
  const [drafts, setDrafts] = useState<DraftSummary[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [meta, setMeta] = useState<IssueMeta>(DEFAULT_META);
  const [useAi, setUseAi] = useState(true);

  useEffect(() => {
    listDrafts().then(setDrafts);
    loadLastMeta().then((m) => m && setMeta({ ...m, issueName: '', datePublication: '' }));
  }, []);

  const set = (k: keyof IssueMeta) => (e: React.ChangeEvent<HTMLInputElement>) => setMeta({ ...meta, [k]: e.target.value });
  const dateOk = /^\d{8}$/.test(meta.datePublication);

  return (
    <div className='grid gap-8 lg:grid-cols-2'>
      <form
        className='bg-white shadow rounded-lg p-6 space-y-4'
        onSubmit={(e) => {
          e.preventDefault();
          if (file) onStart(file, meta, useAi);
        }}>
        <h2 className='text-xl font-semibold text-gray-900'>New issue</h2>
        <p className='text-sm text-gray-600'>
          Upload the PDF exported from Keynote (the same file as for the app). Tip: in Keynote&apos;s PDF export, set
          Image Quality to <b>Best</b>, so photos are sharp enough for the newsstand (1000px or more).
        </p>
        <div>
          <label htmlFor='kiosk-pdf' className={label}>
            PDF file
          </label>
          <input
            id='kiosk-pdf'
            type='file'
            accept='.pdf,application/pdf'
            required
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className='mt-1 block w-full text-gray-700'
          />
        </div>
        <div className='grid gap-4 sm:grid-cols-2'>
          <div className='sm:col-span-2'>
            <label className={label}>Publication name</label>
            <input className={input} value={meta.publicationName} onChange={set('publicationName')} />
          </div>
          <div>
            <label className={label}>Issue, as printed</label>
            <input className={input} required placeholder='Autumn 2026' value={meta.issueName} onChange={set('issueName')} />
          </div>
          <div>
            <label className={label}>Issue date (YYYYMMDD)</label>
            <input
              className={input}
              required
              placeholder='20260901'
              pattern='\d{8}'
              value={meta.datePublication}
              onChange={set('datePublication')}
            />
            <p className='mt-1 text-xs text-gray-500'>First day of the month on the cover, e.g. September 2026 = 20260901.</p>
          </div>
          <div>
            <label className={label}>Language code</label>
            <input className={input} value={meta.language} onChange={set('language')} />
          </div>
          <div>
            <label className={label}>Copyright holder (optional)</label>
            <input className={input} value={meta.copyrightHolder} onChange={set('copyrightHolder')} />
          </div>
        </div>
        <label className='flex items-start gap-2 text-sm text-gray-700'>
          <input type='checkbox' className='mt-1' checked={useAi} onChange={(e) => setUseAi(e.target.checked)} />
          <span>
            Use AI to find the articles (recommended, about $2 per issue). Without it, simple rules are used and you will
            need to check more.
          </span>
        </label>
        <button
          type='submit'
          disabled={!file || !dateOk || !meta.issueName.trim()}
          className='w-full py-2 px-4 rounded-md text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300'>
          Read the PDF
        </button>
      </form>

      <div className='bg-white shadow rounded-lg p-6'>
        <h2 className='text-xl font-semibold text-gray-900 mb-1'>Saved issues</h2>
        <p className='text-sm text-gray-500 mb-4'>Kept in this browser, so you can continue later.</p>
        {drafts.length === 0 && <p className='text-sm text-gray-500'>None yet.</p>}
        <ul className='divide-y divide-gray-200'>
          {drafts.map((d) => (
            <li key={d.id} className='py-3 flex items-center justify-between gap-4'>
              <div>
                <p className='font-medium text-gray-900'>{d.issueName || d.fileName}</p>
                <p className='text-xs text-gray-500'>
                  {d.fileName} · {d.articleCount} articles · edited {new Date(d.updatedAt).toLocaleString()}
                  {d.publishedAt ? ` · on website since ${new Date(d.publishedAt).toLocaleDateString()}` : ''}
                </p>
              </div>
              <div className='flex gap-2 shrink-0'>
                <button
                  onClick={() => onOpen(d.id)}
                  className='px-3 py-1 rounded-md text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700'>
                  Open
                </button>
                <button
                  onClick={async () => {
                    if (!confirm(`Delete the draft "${d.issueName || d.fileName}" from this browser?`)) return;
                    await deleteDraft(d.id);
                    setDrafts(await listDrafts());
                  }}
                  className='px-3 py-1 rounded-md text-sm font-medium text-white bg-red-600 hover:bg-red-700'>
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
