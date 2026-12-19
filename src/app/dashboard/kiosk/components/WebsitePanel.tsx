'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { checkReaderSetup, publishIssue, setIssueStatus, type ReaderStatus } from '@/lib/kiosk/publish';
import { saveDraft, type IssueDraft } from '@/lib/kiosk/store';
import type { Problem } from '@/lib/kiosk/validate';

/* eslint-disable @typescript-eslint/no-explicit-any */

export default function WebsitePanel({
  draft,
  doc,
  problems,
  onChange,
}: {
  draft: IssueDraft;
  doc: any;
  problems: Problem[];
  onChange: (d: IssueDraft) => void;
}) {
  const [setup, setSetup] = useState<ReaderStatus | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (supabase) checkReaderSetup(supabase).then(setSetup);
  }, []);

  const noHeadline = draft.articles.filter((a) => a.include && !a.headline.trim()).length;

  const run = async (publish: boolean) => {
    if (!supabase) return;
    setBusy(true);
    try {
      const issueId = await publishIssue({ supabase, draft, doc, publish, onProgress: setStatus });
      const next = { ...draft, publishedIssueId: issueId, publishedAt: publish ? Date.now() : draft.publishedAt };
      onChange(next);
      await saveDraft(next);
    } catch (e) {
      setStatus(`Error: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className='bg-white shadow rounded-lg p-6 max-w-3xl space-y-4'>
      <h3 className='font-semibold text-gray-900'>Website reader (replaces Issuu)</h3>
      <p className='text-sm text-gray-600'>
        Puts this issue on the website: every page as a picture for the page-turning reader, plus the articles as
        text that readers (and Google) can read. The mobile app is not affected.
      </p>
      {!setup && <p className='text-sm text-gray-500'>Checking the website set-up…</p>}
      {setup && !setup.ready && (
        <div className='rounded border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900'>
          <p className='font-medium'>Not ready yet</p>
          <p>{setup.message}</p>
          <p className='mt-1'>
            The one-time set-up is in <code>supabase/migrations/20261218_reader.sql</code> (see <code>SETUP-KIOSK.md</code>).
          </p>
        </div>
      )}
      {setup?.ready && (
        <>
          {noHeadline > 0 && (
            <p className='text-sm text-amber-800'>
              {noHeadline} included article(s) have no headline and will be left out on the website.
            </p>
          )}
          {problems.some((p) => p.level === 'error') && (
            <p className='text-sm text-gray-600'>
              Note: some things still need fixing for the Adaptive Channel download; the website works anyway.
            </p>
          )}
          <div className='flex flex-wrap gap-3'>
            <button
              disabled={busy}
              onClick={() => run(true)}
              className='py-2 px-4 rounded-md text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300'>
              {draft.publishedIssueId ? 'Update on website' : 'Publish on website'}
            </button>
            <button
              disabled={busy}
              onClick={() => run(false)}
              className='py-2 px-4 rounded-md text-sm font-medium border border-indigo-600 text-indigo-700 hover:bg-indigo-50 disabled:opacity-40'>
              Upload but keep hidden
            </button>
            {draft.publishedIssueId && (
              <button
                disabled={busy}
                onClick={async () => {
                  if (!supabase || !draft.publishedIssueId) return;
                  if (!confirm('Hide this issue from the website? It stays uploaded and can be published again.')) return;
                  setBusy(true);
                  try {
                    await setIssueStatus(supabase, draft.publishedIssueId, 'draft');
                    setStatus('Hidden from the website.');
                  } catch (e) {
                    setStatus(`Error: ${e instanceof Error ? e.message : String(e)}`);
                  } finally {
                    setBusy(false);
                  }
                }}
                className='py-2 px-4 rounded-md text-sm font-medium border border-red-600 text-red-700 hover:bg-red-50 disabled:opacity-40'>
                Hide from website
              </button>
            )}
          </div>
          {status && <p className='text-sm text-gray-700'>{status}</p>}
          <p className='text-xs text-gray-500'>
            Uploading takes a few minutes (about 110 pages and the article photos). Keep this tab open.
          </p>
        </>
      )}
    </div>
  );
}
