# Kiosk export and website reader

Two features in the admin dashboard, under **Kiosk export & website reader** (button at the top of the dashboard):

1. **Phase 1: Adaptive Channel zip.** Upload the issue PDF, check the articles, download the zip in Adaptive Channel's article-mode format (NITF 3.6, spec version 1.2).
2. **Phase 2: website reader.** Publish the same issue to the WordPress site: a page-turning reader plus each article as its own web page. This replaces Issuu.

The mobile app is not affected. Its `magazines` and `articles` tables are never read or written by these features. The website reader uses its own tables (`reader_issues`, `reader_articles`) and its own storage bucket (`reader`).

## How it works

- Everything happens in the browser, so the 400 MB Keynote file is never needed. She exports the PDF from Keynote as usual and uploads it.
- The browser reads every page: text with fonts, sizes and positions, and the photos at full resolution.
- An AI (Claude Opus 5.5) labels each page: what kind of page it is (article, ad, cover, contents), and the role of each text block (headline, lead, body, subheading, interview question, caption...). The AI returns labels only, never text, so the exported wording always matches the PDF exactly.
  - Cost: about **$1.65 per 110-page issue**, measured on the Autumn 2026 issue.
  - Sonnet 5.5 and Haiku 5.5 were also tested on 33 pages. Both were less reliable: Haiku dropped shop pages as ads, and Sonnet got 5 of 33 continuations wrong. To try another model anyway, set `KIOSK_MODEL`.
- Without AI (the checkbox is off, or the AI fails), simple built-in rules are used instead. They need more checking.
- The review screen shows every article next to its page, with coloured boxes for the text and photos used. She can edit any field, merge or split articles, reorder paragraphs, untick articles, and change what a page is.
- Drafts are saved in the browser (IndexedDB), so work survives a reload. Nothing goes to the database until "Publish on website".

Rules from the publisher: only ads are not articles. The cover and contents pages are also left out, per the Adaptive Channel spec. Section opener pages ("TRAVEL", "BUSINESS"...) are left out automatically and their title becomes the section of the articles that follow.

## One-time setup

### 1. Environment variables

Set these where the dashboard is hosted (Vercel: Project > Settings > Environment Variables). Locally they go in `.env.local`.

| Name | Value |
|---|---|
| `ANTHROPIC_API_KEY` | Anthropic API key (console.anthropic.com > API Keys) |
| `KIOSK_MODEL` | Optional. Default `claude-opus-5-5` |
| `KIOSK_EFFORT` | Optional. Default `low` |

The AI route (`/api/kiosk/label`) refuses anyone who is not signed in to the dashboard, because every call is billed.

### 2. Website reader database (Phase 2 only)

1. Open Supabase > SQL Editor.
2. Paste `supabase/migrations/20261218_reader.sql` and run it. It creates new tables, policies and the public `reader` bucket. It does not touch existing tables.

Storage: each issue uses about 40–60 MB (page pictures and article photos). The free Supabase plan includes 1 GB of storage and 5 GB of downloads per month. If the reader gets a lot of visitors, the paid plan ($25/month) includes 250 GB of downloads.

### 3. WordPress plugin

1. Zip the folder `wordpress-plugin/polo-reader`:
   ```sh
   cd wordpress-plugin && zip -r polo-reader.zip polo-reader
   ```
2. In WordPress: Plugins > Add New > Upload Plugin > choose the zip > Install > Activate.
3. Settings > Magazine Reader: enter the Supabase URL and the **public anon key** (the same values as `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`). Never enter the service-role key.
4. Visit `yoursite.com/magazine/`. Add it to the menu, or put `[polo_latest_issue]` on the home page.

Keep Issuu until the new reader is live and checked.

## Each issue

1. Keynote: export the PDF. Under Image Quality choose **Best**, because Adaptive Channel asks for photos of 1000px or more where possible.
2. Dashboard > Kiosk export & website reader > New issue: choose the PDF, fill in the issue name and date, then Read the PDF. This takes about 2–3 minutes.
3. Articles tab: go through the list. Red dots must be fixed; amber dots are recommended fields only.
4. "Download for Adaptive Channel": download the zip and send it. Before the first regular delivery, send one issue to support@adaptivechannel.com for their check.
5. "Website reader": Publish on website. The site shows it within the cache time (10 minutes by default), or at once after Settings > Magazine Reader > Clear cache.

## Developer tools

Run from the project folder:

```sh
# What the extractor sees on some pages
npx tsx scripts/kiosk-dump.mts issue.pdf 16,84
# AI labels from Node, with cost per page (uses .env.local)
node --env-file=.env.local --import tsx scripts/kiosk-ai-labels.mts issue.pdf out/ 13-18
# Whole export in Node (rules, or labels.json from the step above)
npx tsx scripts/kiosk-build.mts issue.pdf out/ [out/labels.json]
```

Code: `src/lib/kiosk/` (extract, rules, ai, assemble, nitf, validate, pack, publish), `src/app/dashboard/kiosk/` (screens), `src/app/api/kiosk/label/route.ts` (AI route).
