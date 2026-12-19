'use client';

import { useState } from 'react';
import { downloadBytes, encodeImage } from '@/lib/kiosk/browser';
import { loadPdf, type IssueDraft } from '@/lib/kiosk/store';
import { packIssue, zipName } from '@/lib/kiosk/pack';
import type { IssueMeta } from '@/lib/kiosk/types';
import type { Problem } from '@/lib/kiosk/validate';

/* eslint-disable @typescript-eslint/no-explicit-any */

const input = 'mt-1 block w-full rounded border border-gray-300 px-2 py-1.5 text-sm text-gray-900';
const label = 'block text-xs font-medium text-gray-600 uppercase tracking-wide';

export default function ExportPanel({
  draft,
  doc,
  problems,
  onMetaChange,
  onShowArticle,
}: {
  draft: IssueDraft;
  doc: any;
  problems: Problem[];
  onMetaChange: (m: IssueMeta) => void;
  onShowArticle: (key: string) => void;
}) {
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const errors = problems.filter((p) => p.level === 'error');
  const warnings = problems.filter((p) => p.level === 'warning');
  const meta = draft.meta;
  const set = (k: keyof IssueMeta) => (e: React.ChangeEvent<HTMLInputElement>) => onMetaChange({ ...meta, [k]: e.target.value });

  const download = async () => {
    setBusy(true);
    setStatus('Preparing…');
    try {
      const pdf = await loadPdf(draft.id);
      if (!pdf) throw new Error('The PDF of this issue is no longer in this browser. Start the issue again.');
      const imageById = new Map(draft.pages.flatMap((p) => p.images).map((i) => [i.id, i]));
      const res = await packIssue({
        articles: draft.articles,
        meta,
        pdf,
        encodeImage: async (id) => {
          const ref = imageById.get(id);
          if (!ref) throw new Error(`Unknown image ${id}`);
          const { bytes, mime } = await encodeImage(doc, ref);
          return { bytes, mime };
        },
        onProgress: (done, total) => setStatus(`Preparing photos ${done} / ${total}…`),
      });
      downloadBytes(res.zip, zipName(meta));
      setStatus(
        `Downloaded: ${res.articleCount} articles, ${res.imageCount} photos.` +
          (res.failedImages.length ? ` ${res.failedImages.length} photo(s) could not be read and were left out.` : ''),
      );
    } catch (e) {
      setStatus(`Error: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className='grid gap-6 lg:grid-cols-2'>
      <div className='bg-white shadow rounded-lg p-4 space-y-3'>
        <h3 className='font-semibold text-gray-900'>Issue details (in every article file)</h3>
        <div>
          <label className={label}>Publication name</label>
          <input className={input} value={meta.publicationName} onChange={set('publicationName')} />
        </div>
        <div className='grid gap-3 sm:grid-cols-2'>
          <div>
            <label className={label}>Issue, as printed</label>
            <input className={input} value={meta.issueName} onChange={set('issueName')} />
          </div>
          <div>
            <label className={label}>Issue date (YYYYMMDD)</label>
            <input className={input} value={meta.datePublication} onChange={set('datePublication')} />
          </div>
          <div>
            <label className={label}>Language code</label>
            <input className={input} value={meta.language} onChange={set('language')} />
          </div>
          <div>
            <label className={label}>Copyright holder</label>
            <input className={input} value={meta.copyrightHolder} onChange={set('copyrightHolder')} />
          </div>
          {meta.copyrightHolder && (
            <div>
              <label className={label}>Copyright year</label>
              <input className={input} value={meta.copyrightYear} onChange={set('copyrightYear')} />
            </div>
          )}
        </div>
        <button
          disabled={busy || errors.length > 0}
          onClick={download}
          className='w-full mt-2 py-2 px-4 rounded-md text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300'>
          Download zip for Adaptive Channel
        </button>
        {status && <p className='text-sm text-gray-700'>{status}</p>}
        <p className='text-xs text-gray-500'>
          The zip holds pdf/content.pdf, one NITF 3.6 file per article in articles/ and the photos in images/, as in
          Adaptive Channel&apos;s spec (version 1.2). Before the first regular delivery, send one issue to
          support@adaptivechannel.com for their check.
        </p>
      </div>
      <div className='bg-white shadow rounded-lg p-4'>
        <h3 className='font-semibold text-gray-900 mb-2'>
          {errors.length ? `${errors.length} thing(s) to fix` : 'Nothing to fix'}
        </h3>
        <ul className='space-y-1 text-sm'>
          {errors.map((p, i) => (
            <li key={`e${i}`} className='text-red-700'>
              {p.articleKey ? (
                <button className='underline text-left' onClick={() => onShowArticle(p.articleKey!)}>
                  {p.message}
                </button>
              ) : (
                p.message
              )}
            </li>
          ))}
        </ul>
        {warnings.length > 0 && (
          <details className='mt-4'>
            <summary className='cursor-pointer text-sm text-amber-800'>
              {warnings.length} note(s): recommended fields that are empty. They do not block the download.
            </summary>
            <ul className='mt-2 space-y-1 text-sm text-amber-900'>
              {warnings.map((p, i) => (
                <li key={`w${i}`}>
                  {p.articleKey ? (
                    <button className='underline text-left' onClick={() => onShowArticle(p.articleKey!)}>
                      {p.message}
                    </button>
                  ) : (
                    p.message
                  )}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </div>
  );
}
