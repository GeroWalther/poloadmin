'use client';

import type { Progress } from '@/lib/kiosk/process';

const STAGES: Record<Progress['stage'], string> = {
  reading: 'Reading the pages',
  labelling: 'Finding the articles',
  assembling: 'Putting the articles together',
};

export default function ProcessingView({ fileName, progress }: { fileName: string; progress: Progress | null }) {
  const pct = progress && progress.total ? Math.round((100 * progress.done) / progress.total) : 0;
  return (
    <div className='bg-white shadow rounded-lg p-8 max-w-xl mx-auto text-center'>
      <h2 className='text-xl font-semibold text-gray-900'>{fileName}</h2>
      <p className='mt-4 text-gray-700'>
        {progress ? `${STAGES[progress.stage]}… ${progress.done} / ${progress.total}` : 'Opening the PDF…'}
      </p>
      <div className='mt-4 h-3 w-full rounded-full bg-gray-200 overflow-hidden'>
        <div className='h-full bg-indigo-600 transition-all' style={{ width: `${pct}%` }} />
      </div>
      <p className='mt-4 text-sm text-gray-500'>
        This takes a few minutes for a full issue. Keep this tab open.
      </p>
    </div>
  );
}
