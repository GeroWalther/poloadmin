// POST /api/kiosk/label: labels one magazine page with Claude.
// Only the signed-in dashboard user may call it, since every call is billed
// to the Anthropic account.

import Anthropic from '@anthropic-ai/sdk';
import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { labelPageWithClaude } from '@/lib/kiosk/ai';
import type { ExtractedPage, PageLabels } from '@/lib/kiosk/types';

export const runtime = 'nodejs';
export const maxDuration = 60; // Vercel Hobby plan limit

const MAX_BODY = 4_000_000; // Vercel rejects bodies over 4.5 MB

async function checkAdmin(req: Request): Promise<string | null> {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return 'Not signed in.';
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return 'Supabase is not configured.';
  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user?.email) return 'Your session has expired. Please sign in again.';
  return null;
}

export async function POST(req: Request) {
  const denied = await checkAdmin(req);
  if (denied) return NextResponse.json({ error: denied }, { status: 401 });
  if (!process.env.ANTHROPIC_API_KEY)
    return NextResponse.json({ error: 'ANTHROPIC_API_KEY is not set on the server.' }, { status: 503 });

  const length = Number(req.headers.get('content-length') || 0);
  if (length > MAX_BODY) return NextResponse.json({ error: 'Page data too large.' }, { status: 413 });

  let body: { page: ExtractedPage; image: string; prevTail: string; nextHead: string; fallback: PageLabels };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }
  if (!body?.page?.blocks || typeof body.image !== 'string' || !body.fallback)
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });

  try {
    const result = await labelPageWithClaude({
      page: body.page,
      imageJpegBase64: body.image,
      prevTail: String(body.prevTail || '').slice(0, 600),
      nextHead: String(body.nextHead || '').slice(0, 600),
      fallback: body.fallback,
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError)
      return NextResponse.json({ error: 'The AI is busy (rate limit). Try again in a minute.' }, { status: 429 });
    if (error instanceof Anthropic.AuthenticationError)
      return NextResponse.json({ error: 'The Anthropic API key is not valid.' }, { status: 503 });
    if (error instanceof Anthropic.PermissionDeniedError || (error instanceof Anthropic.BadRequestError && /credit/i.test(error.message)))
      return NextResponse.json({ error: `The Anthropic account cannot be used: ${error.message}` }, { status: 503 });
    if (error instanceof Anthropic.APIError)
      return NextResponse.json({ error: `AI error ${error.status}: ${error.message}` }, { status: 502 });
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unknown error' }, { status: 500 });
  }
}
