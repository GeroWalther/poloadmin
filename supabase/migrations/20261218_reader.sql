-- Website reader (WordPress plugin) data.
-- New tables and a new storage bucket only: the app's "magazines" and
-- "articles" tables are not touched.
-- Run once in Supabase: Dashboard > SQL Editor > paste > Run.

-- Who may publish: the signed-in dashboard user.
create or replace function public.is_reader_admin()
returns boolean
language sql
stable
as $$
  select auth.uid() is not null;
$$;

create table if not exists public.reader_issues (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,                 -- as printed, e.g. "Autumn 2026"
  publication_name text,
  date_publication date,
  language text default 'en',
  page_count integer not null,
  page_width real,
  page_height real,
  pages jsonb not null default '[]',   -- [{ "n": 1, "src": "...", "w": 1244, "h": 1600 }]
  thumbs jsonb not null default '[]',  -- [{ "n": 1, "src": "..." }]
  cover_url text,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.reader_articles (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.reader_issues (id) on delete cascade,
  doc_id text not null,
  slug text not null,
  sort integer not null,
  pages integer[] not null,
  section text,
  headline text not null,
  subtitle text,
  authors text[] not null default '{}',
  lead text,
  body jsonb not null,                 -- see src/lib/kiosk/publish.ts (WebNode)
  credits text,
  image_url text,                      -- first photo, for previews and social cards
  unique (issue_id, slug)
);
create index if not exists reader_articles_issue_idx on public.reader_articles (issue_id, sort);

alter table public.reader_issues enable row level security;
alter table public.reader_articles enable row level security;

-- Everyone (the website) can read published issues and their articles.
drop policy if exists "reader issues: public read published" on public.reader_issues;
create policy "reader issues: public read published" on public.reader_issues
  for select using (status = 'published' or public.is_reader_admin());

drop policy if exists "reader articles: public read published" on public.reader_articles;
create policy "reader articles: public read published" on public.reader_articles
  for select using (
    exists (select 1 from public.reader_issues i where i.id = issue_id and (i.status = 'published' or public.is_reader_admin()))
  );

-- Only reader admins can write.
drop policy if exists "reader issues: admin write" on public.reader_issues;
create policy "reader issues: admin write" on public.reader_issues
  for all to authenticated using (public.is_reader_admin()) with check (public.is_reader_admin());

drop policy if exists "reader articles: admin write" on public.reader_articles;
create policy "reader articles: admin write" on public.reader_articles
  for all to authenticated using (public.is_reader_admin()) with check (public.is_reader_admin());

-- Public bucket for page pictures and article photos.
insert into storage.buckets (id, name, public)
values ('reader', 'reader', true)
on conflict (id) do update set public = true;

drop policy if exists "reader bucket: admin insert" on storage.objects;
create policy "reader bucket: admin insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'reader' and public.is_reader_admin());

drop policy if exists "reader bucket: admin update" on storage.objects;
create policy "reader bucket: admin update" on storage.objects
  for update to authenticated using (bucket_id = 'reader' and public.is_reader_admin());

drop policy if exists "reader bucket: admin delete" on storage.objects;
create policy "reader bucket: admin delete" on storage.objects
  for delete to authenticated using (bucket_id = 'reader' and public.is_reader_admin());

drop policy if exists "reader bucket: admin select" on storage.objects;
create policy "reader bucket: admin select" on storage.objects
  for select to authenticated using (bucket_id = 'reader' and public.is_reader_admin());
