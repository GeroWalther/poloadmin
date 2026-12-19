// Builds the delivery zip: pdf/content.pdf, articles/*.xml, images/*.

import { strToU8, zipSync, type Zippable } from 'fflate';
import { articleFileName, buildNitf, type ImageFile } from './nitf';
import type { ArticleDraft, IssueMeta } from './types';

export interface EncodedImage {
  bytes: Uint8Array;
  mime: 'image/jpeg' | 'image/png';
}

export interface PackResult {
  zip: Uint8Array;
  articleCount: number;
  imageCount: number;
  failedImages: string[];
}

export async function packIssue(opts: {
  articles: ArticleDraft[];
  meta: IssueMeta;
  pdf: Uint8Array;
  encodeImage: (imageId: string) => Promise<EncodedImage>;
  onProgress?: (done: number, total: number) => void;
}): Promise<PackResult> {
  const { meta, pdf, encodeImage, onProgress } = opts;
  const articles = opts.articles.filter((a) => a.include);
  const files: Zippable = {
    // Already compressed: store without deflating.
    'pdf/content.pdf': [pdf, { level: 0 }],
  };
  const failedImages: string[] = [];
  const media = articles.flatMap((a) => a.body.filter((n) => n.type === 'media').map(() => a));
  let done = 0;
  let imageCount = 0;

  for (const a of articles) {
    const names = new Map<string, ImageFile>();
    let n = 0;
    for (const node of a.body) {
      if (node.type !== 'media' || names.has(node.imageId)) continue;
      try {
        const img = await encodeImage(node.imageId);
        n += 1;
        const fileName = `${a.docId}-${String(n).padStart(2, '0')}.${img.mime === 'image/png' ? 'png' : 'jpg'}`;
        names.set(node.imageId, { fileName, mime: img.mime });
        files[`images/${fileName}`] = [img.bytes, { level: 0 }];
        imageCount += 1;
      } catch (e) {
        console.warn(`Photo ${node.imageId} skipped:`, e);
        failedImages.push(node.imageId);
      }
      onProgress?.(++done, media.length);
    }
    files[`articles/${articleFileName(a.docId)}`] = strToU8(buildNitf(a, meta, names));
  }
  return { zip: zipSync(files), articleCount: articles.length, imageCount, failedImages };
}

/** A file-name friendly version of the issue name. */
export function zipName(meta: IssueMeta): string {
  const base = `${meta.publicationName} ${meta.issueName}`.trim() || 'issue';
  return (
    base
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Za-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase() + '.zip'
  );
}
