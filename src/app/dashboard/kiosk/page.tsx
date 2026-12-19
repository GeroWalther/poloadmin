'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { openPdf } from '@/lib/kiosk/browser';
import { buildArticles, labelPages, readAllPages, type Progress } from '@/lib/kiosk/process';
import { loadDraft, loadPdf, saveDraft, savePdf, saveLastMeta, type IssueDraft } from '@/lib/kiosk/store';
import type { IssueMeta } from '@/lib/kiosk/types';
import KioskHome from './components/KioskHome';
import ProcessingView from './components/ProcessingView';
import ReviewView from './components/ReviewView';

/* eslint-disable @typescript-eslint/no-explicit-any */

type View = { name: 'home' } | { name: 'processing'; progress: Progress | null; fileName: string } | { name: 'review' };

async function getToken(): Promise<string | null> {
  const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } };
  return data.session?.access_token ?? null;
}

export default function KioskPage() {
  const router = useRouter();
  const [view, setView] = useState<View>({ name: 'home' });
  const [draft, setDraft] = useState<IssueDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const docRef = useRef<any>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    getToken().then((t) => {
      if (!t) router.replace('/login');
    });
  }, [router]);

  // Autosave edits to the browser a moment after they happen.
  const updateDraft = useCallback((next: IssueDraft) => {
    setDraft(next);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => saveDraft(next).catch(() => undefined), 600);
  }, []);

  const startNew = async (file: File, meta: IssueMeta, useAi: boolean) => {
    setError(null);
    setView({ name: 'processing', progress: null, fileName: file.name });
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const { doc, ops } = await openPdf(bytes);
      docRef.current = doc;
      const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      await savePdf(id, bytes);
      await saveLastMeta(meta);
      const onProgress = (progress: Progress) => setView({ name: 'processing', progress, fileName: file.name });
      const pages = await readAllPages(doc, ops, onProgress);
      const { labels, notes, cost } = await labelPages({ doc, pages, useAi, getToken, onProgress });
      onProgress({ stage: 'assembling', done: 0, total: 1 });
      const d: IssueDraft = {
        id,
        fileName: file.name,
        pageCount: doc.numPages,
        meta,
        pages,
        labels,
        articles: buildArticles(pages, labels),
        notes: useAi ? notes : ['Labelled with the built-in rules only (AI switched off).'],
        aiCost: cost,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      await saveDraft(d);
      setDraft(d);
      setView({ name: 'review' });
    } catch (e) {
      console.error(e);
      setError(e instanceof Error ? e.message : String(e));
      setView({ name: 'home' });
    }
  };

  const openExisting = async (id: string) => {
    setError(null);
    try {
      const d = await loadDraft(id);
      const bytes = await loadPdf(id);
      if (!d || !bytes) throw new Error('This draft could not be found in this browser.');
      const { doc } = await openPdf(bytes);
      docRef.current = doc;
      setDraft(d);
      setView({ name: 'review' });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const relabel = async (pagesToRelabel: number[]) => {
    if (!draft || !docRef.current) return;
    const { labels, notes, cost } = await labelPages({
      doc: docRef.current,
      pages: draft.pages,
      useAi: true,
      getToken,
      onProgress: () => undefined,
      only: pagesToRelabel,
    });
    const merged = { ...draft.labels, ...labels };
    updateDraft({ ...draft, labels: merged, notes: [...draft.notes, ...notes], aiCost: draft.aiCost + cost });
    return merged;
  };

  return (
    <div className='min-h-screen bg-gray-100'>
      <nav className='bg-white shadow-sm'>
        <div className='max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex justify-between h-16 items-center'>
          <h1 className='text-2xl font-bold text-gray-900'>Kiosk export &amp; website reader</h1>
          <Link href='/dashboard' className='text-sm font-medium text-indigo-600 hover:text-indigo-800'>
            ← Back to dashboard
          </Link>
        </div>
      </nav>
      <main className='max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8'>
        {error && (
          <div className='mb-4 bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded'>{error}</div>
        )}
        {view.name === 'home' && <KioskHome onStart={startNew} onOpen={openExisting} />}
        {view.name === 'processing' && <ProcessingView fileName={view.fileName} progress={view.progress} />}
        {view.name === 'review' && draft && docRef.current && (
          <ReviewView
            draft={draft}
            doc={docRef.current}
            onChange={updateDraft}
            onRelabel={relabel}
            onClose={() => {
              setDraft(null);
              setView({ name: 'home' });
            }}
          />
        )}
      </main>
    </div>
  );
}
