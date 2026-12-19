'use client';

import { useEffect, useRef, useState } from 'react';
import { pageImageUrl } from '@/lib/kiosk/browser';
import type { BBox } from '@/lib/kiosk/types';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Loads a page picture only once the element is on screen. */
export function usePageImage(doc: any, pageNo: number, maxSide: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          obs.disconnect();
          pageImageUrl(doc, pageNo, maxSide).then((u) => !cancelled && setUrl(u));
        }
      },
      { rootMargin: '400px' },
    );
    obs.observe(el);
    return () => {
      cancelled = true;
      obs.disconnect();
    };
  }, [doc, pageNo, maxSide]);
  return { ref, url };
}

export interface Highlight {
  bbox: BBox;
  kind: 'text' | 'image' | 'focus';
}

/** A page with coloured boxes over the parts used by an article. */
export function PageWithBoxes({
  doc,
  pageNo,
  pageW,
  pageH,
  width,
  highlights,
}: {
  doc: any;
  pageNo: number;
  pageW: number;
  pageH: number;
  width: number;
  highlights: Highlight[];
}) {
  const { ref, url } = usePageImage(doc, pageNo, 1400);
  const scale = width / pageW;
  return (
    <div ref={ref} className='relative bg-gray-200 shadow' style={{ width, height: pageH * scale }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- local blob URL, not optimisable */}
      {url && <img src={url} alt={`Page ${pageNo}`} className='absolute inset-0 w-full h-full' />}
      {highlights.map((h, i) => (
        <div
          key={i}
          className={`absolute border-2 ${
            h.kind === 'focus'
              ? 'border-orange-500 bg-orange-400/20'
              : h.kind === 'image'
                ? 'border-emerald-500 bg-emerald-400/10'
                : 'border-indigo-500 bg-indigo-400/10'
          }`}
          style={{
            left: h.bbox.x * scale,
            top: h.bbox.y * scale,
            width: h.bbox.w * scale,
            height: h.bbox.h * scale,
          }}
        />
      ))}
    </div>
  );
}

/** A crop of a page (used as the thumbnail of a photo). */
export function PageCrop({
  doc,
  pageNo,
  pageW,
  bbox,
  width,
}: {
  doc: any;
  pageNo: number;
  pageW: number;
  bbox: BBox;
  width: number;
}) {
  const { ref, url } = usePageImage(doc, pageNo, 1400);
  const scale = width / Math.max(bbox.w, 1);
  return (
    <div
      ref={ref}
      className='bg-gray-200 rounded shrink-0'
      style={{
        width,
        height: Math.min(bbox.h * scale, width * 1.5),
        backgroundImage: url ? `url(${url})` : undefined,
        backgroundSize: `${pageW * scale}px auto`,
        backgroundPosition: `-${bbox.x * scale}px -${bbox.y * scale}px`,
        backgroundRepeat: 'no-repeat',
      }}
    />
  );
}
