# Kiosk Export & Website Reader

**Polo & Lifestyle – The London Magazine**
A guide to the new tools in the admin dashboard · December 2026

---

## At a glance

The admin dashboard (poloadmin.vercel.app) has a new section, **"Kiosk export & website reader"**. It does two things with the PDF you already export from Keynote:

1. **Adaptive Channel export.** It turns the magazine into the article files the kiosk asked for (NITF format), packed in the zip they want.
2. **Website reader.** It puts the magazine on your own website as a page-turning reader, with every article also readable as text. This replaces Issuu.

**What stays the same:**

- You keep writing in Keynote and exporting a PDF. Nothing to retype, no new software, nothing to install on your Mac.
- The mobile app is not affected. It keeps using the magazines and articles you upload as before.

**For each issue:** about 2 minutes of automatic work, then 15–30 minutes of checking. The AI costs about **$1.70 per issue**.

---

## 1. Why this was needed

Adaptive Channel distributes the magazine to digital newsstands, including airlines. Their new **article mode** lets readers on a phone read each article as text they can resize, instead of zooming into a PDF page.

For this, they need every article as a separate file in **NITF 3.6**, an international standard for news articles, delivered in one zip together with the PDF. Writing these files by hand would mean copying every headline, paragraph, caption and photo out of Keynote for every issue. The dashboard now does this automatically from the PDF.

---

## 2. Your routine for each new issue

| Step | What you do | Time |
|---|---|---|
| 1 | Export the PDF from Keynote, with **Image Quality: Best** | as usual |
| 2 | Upload it in the dashboard | 1 minute |
| 3 | Wait while the articles are found | about 2 minutes |
| 4 | Check the articles and fix what is needed | 15–30 minutes |
| 5 | Download the zip and send it to Adaptive Channel | 1 minute |
| 6 | Publish the issue on the website | a few minutes |

### Step 1: Export from Keynote

In Keynote, choose **File → Export To → PDF** and set **Image Quality** to **Best**.

This matters for the kiosk. Adaptive Channel wants photos at least 1000 pixels wide. In the Autumn 2026 PDF, 240 of the 298 photos were smaller than 600 pixels, because the export setting compressed them. With "Best", the photos keep their full quality.

### Step 2: Upload

1. Log in to the dashboard and click **"Kiosk export & website reader"**.
2. Under **New issue**, fill in:
   - **PDF file**: the PDF from Keynote, the same file you use for the app.
   - **Publication name**: already filled in.
   - **Issue, as printed**: for example `Winter 2026`.
   - **Issue date (YYYYMMDD)**: the first day of the month on the cover. September 2026 is `20260901`.
   - **Language code**: `en`.
   - **Copyright holder**: optional.
3. Leave **"Use AI to find the articles"** ticked.
4. Click **Read the PDF**.

### Step 3: Wait

The screen shows the progress: "Reading the pages", then "Finding the articles… 12 / 110", then "Putting the articles together". A 110-page issue takes about 2 minutes.

**Keep the tab open until the review screen appears.**

### Steps 4 to 6

These are explained in the next sections.

---

## 3. How the articles are found

**The text always comes from your PDF.** The AI never writes or rewrites any wording. It only decides what each piece of text *is*: a headline, a paragraph, a photo caption, an advert. It also decides which pages belong to the same article. What ends up in the files is exactly what you printed.

**What counts as an article.** Everything except adverts. A few kinds of page are also left out automatically, because they are not articles:

- the cover
- the contents pages
- section openers such as "TRAVEL" or "BUSINESS"
- pages with pictures only

Left-out pages still stay in the PDF and in the website reader. They just don't get an article file.

**If the AI is not available**, for example because of an internet problem, the dashboard uses simple built-in rules instead and shows a note. The result then needs more checking.

**How accurate it is.** In the Autumn 2026 issue:

- The dashboard found 37 articles with 125 photos.
- Every article file passed the official NITF check.
- On every article page, all the printed text was in the article. The only words left out were "shop now" buttons.

---

## 4. The review screen

At the top you see:

- the issue name
- the number of pages
- the AI cost
- the status: either **"ready to download"** or **"N thing(s) to fix before download"**

Below that are four tabs.

### Articles tab

On the left is the list of articles. You can show **All articles**, **Included only**, or **With notes or problems**. Click an article to open it on the right.

**The page picture.** Next to the article you see the printed page. Coloured boxes show which text and photos were used. If the article covers several pages, the **Page** buttons switch between them.

**Include this article.** Untick this if a piece should not be an article (see section 5).

**Merge with previous article.** Use this when one article was cut into two.

**Fields.** You can edit all of these:

| Field | Notes |
|---|---|
| Headline * | required |
| Subtitle | |
| Section | for example "Polo" or "Beauty" |
| Author(s) | separated by commas |
| Lead paragraph | the standfirst |
| PDF pages * | required |
| Article ID * | required |
| Closing credits | |

Fields marked * are required.

**Text and photos, in reading order.** Each block of the article is listed in order.

- **Block types.** Each text block has a type you can change: Paragraph, Subheading, Pull quote, Bullet list or Numbered list.
- **Editing text.** You can edit the text directly, for example to fix a typo you only noticed now.
- **Buttons on each block:**
  - **Move up** and **Move down** change the order.
  - **Start a new article from here** splits the article at this point. Use it when two articles were joined together.
  - **Remove** deletes the block.
- **Photos** appear as small crops, with fields for a **caption** and a **photographer credit**.
- **+ Add paragraph** adds a new paragraph at the end.

**Notes.** A yellow box shows anything worth a look, for example *"headline was read from a picture: check it"*. This happens when a headline is part of an image rather than text.

### Pages tab

This tab lists every page and what it was taken to be: **Article**, **Advertisement**, **Cover**, **Contents** or **No text**.

If a page is wrong, for example an article page taken for an advert:

1. Change the page's type.
2. Click **"Ask AI again for changed pages"**.
3. Click **"Rebuild articles"**.

> Rebuilding starts the articles again from the pages, so any edits you made to articles are lost. **Fix pages first, then edit articles.**

### Download for Adaptive Channel tab

**Issue details (in every article file).** Check the publication name, issue, date, language and copyright here.

**Problems are shown in two colours:**

- **Red: must be fixed.** These block the download. Example: an article with no headline. Click the line to jump to the article, then type a headline or untick the article.
- **Brown: notes.** These don't block anything. Example: no section given.

**Download zip for Adaptive Channel** saves one zip, named for example `polo-lifestyle-the-london-magazine-autumn-2026.zip`:

```
pdf/content.pdf          your PDF, unchanged
articles/article-0016.xml one file per article (NITF 3.6); the number is the first page
articles/article-0018.xml
...
images/0016-01.jpg       the photos of each article
...
```

### Website reader tab

- **Publish on website.** Uploads the issue and shows it on the website. After the first time, the button says **Update on website**.
- **Upload but keep hidden.** Uploads everything without showing it yet. Hidden issues are not visible on the website at all, not even to you.
- **Hide from website.** Takes a published issue off the website. It stays uploaded and can be published again.

Uploading takes a few minutes, because it sends 110 page pictures plus the photos. Keep the tab open until it finishes.

---

## 5. Unticking an article

When you untick **Include this article**:

| Where | What happens |
|---|---|
| Adaptive Channel zip | No article file, so it does not appear in their article mode |
| Website "Read as text" pages | No text page, and Google doesn't list it |
| The PDF in the zip | The page is **still there**, unchanged |
| The website page-turning reader | The page is **still there**, like every page |
| Mobile app | Not affected |

Unticking only means "this page is not an article". Nothing disappears from the magazine, and you can tick it again at any time.

After changing anything, **download the zip again**, and click **Update on website** so the website matches.

---

## 6. Sending to Adaptive Channel

**First time only.** Before the first regular delivery, Adaptive Channel asks for one test issue. Send it to **support@adaptivechannel.com**. They check it and send back screenshots of how the articles look in their app.

**The zip is large**, around 80 MB, which is too big for most email attachments. Send a **WeTransfer** or **Google Drive** link instead.

**The articles must match the final PDF.** If you change the magazine after making the zip, run the new PDF through the dashboard again and send the new zip.

---

## 7. The website reader

### What visitors see

| Address | What it shows |
|---|---|
| `poloandlifestylemagazine.com/magazine/` | The newest issue, open in the reader, with the other issues below |
| `…/magazine/autumn-2026/` | The reader for one issue, with its list of articles |
| `…/magazine/autumn-2026/<article>/` | One article as a normal web page |

**The reader:**

- **Pages turn like paper.** Visitors can click the big round arrows on both sides, click a page, drag a page corner, use the keyboard arrow keys, or swipe on a phone.
- **A short hint** under the magazine explains how to turn pages. It disappears after the first page turn.
- **The cover is shown on its own, centred,** like a closed magazine. After that, pages are shown two side by side on a computer, and one page on a phone.
- **Tools:** zoom (twice the size, drag to move around), full screen, and a page overview with all the pages as small pictures.
- **"Read as text"** links appear under pages that have an article.
- **Pages load as the reader gets to them,** so even a 110-page issue opens quickly.
- **Links straight to a page** work, for example `…/magazine/autumn-2026/#page=84`.

**Switching issues.** Under the open magazine, the other issues are shown as covers. Clicking one opens it in the same reader, in place of the current one, without leaving the page. The browser's back button returns to the previous issue.

**Article pages** show the headline, photos and text. They have:

- a button for bigger text
- a link back to the page in the magazine
- links to the previous and next article

The issue page also lists all its articles.

Each article page also tells Google and social media what it is: its own title, description and preview picture, plus an entry in the website's sitemap. Articles can then be found in Google search, which Issuu never gave you on your own site.

### Showing it on your existing pages

The plugin adds shortcodes you can paste into any WordPress page. In Elementor, use a **Shortcode** widget, for example where the Issuu embed is now on the home page.

| Shortcode | What it shows |
|---|---|
| `[polo_magazine]` | The newest issue open in the reader, the other issues below (the same as `/magazine/`) |
| `[polo_magazine width="full"]` | The same, stretched to the full width of the window |
| `[polo_magazines]` | All issues as covers |
| `[polo_latest_issue]` | The cover of the newest issue |

### WordPress settings

In WordPress, go to **Settings → Magazine Reader**.

| Setting | What it is |
|---|---|
| Supabase URL / public key | The connection to the dashboard's database. Set once, never change |
| Address | The web address of the reader. Default: `magazine` |
| Title of the magazine page | Default: "The Magazine" |
| Cache (minutes) | A newly published issue appears within this time (default 10 minutes) |
| Clear cache | Makes changes appear at once |

The settings page also lists the published issues.

### Installing the plugin (one time)

1. Make a backup first: **UpdraftPlus → Backup Now**.
2. Go to **Plugins → Add New Plugin → Upload Plugin**, choose `polo-reader.zip`, then click **Install Now** and **Activate**.
3. Go to **Settings → Magazine Reader**:
   - **Supabase URL:** `https://jbbapowlexdnmmmnpzpy.supabase.co`
   - **Supabase public (anon) key:** from Supabase under **Project Settings → API**, the "anon" / public key. Never use the "service_role" key.
4. Click **Save Changes**, then open `poloandlifestylemagazine.com/magazine/`.

### Moving away from Issuu

1. Keep Issuu until the new reader is live and the Issuu embeds on your pages are replaced with the shortcodes.
2. Older issues can be added the same way: upload their PDFs in the dashboard and click **Publish on website**.
   - If an old issue is only for the website, you can untick "Use AI". The page-turning reader is the same either way. Only the "Read as text" articles are less exact without the AI.
3. When all issues you want are on your site, Issuu can be cancelled.

---

## 8. Costs

| Item | Cost |
|---|---|
| AI to find the articles | about $1.70 per issue, paid per use to Anthropic (Autumn 2026: $1.65) |
| "Ask AI again" for a few pages | a few cents |
| Storage of the website reader (Supabase) | about 40–60 MB per issue. Fits in your current Supabase plan |
| Dashboard hosting (Vercel) | unchanged |
| WordPress plugin | free, it's your own |
| Issuu | can be cancelled once the reader is live |

---

## 9. Good to know

- **Drafts are kept in your browser.** The review work is saved automatically in the browser you use, so you can close the tab and continue later under **Saved issues**. If you switch computers, or clear the browser's data, upload the PDF again. Anything already downloaded or published is not affected.
- **Changing something after publishing:** edit it in the review screen, then click **Update on website** and download the zip again.
- **Who can use it:** only the dashboard login. The AI and the website upload refuse anyone who is not logged in.
- **If something shows an error:** take a screenshot of the screen and send it to whoever looks after the dashboard.

---

## 10. Technical summary (for developers)

| Part | Where |
|---|---|
| Dashboard pages | `src/app/dashboard/kiosk/` (Next.js, in the browser) |
| PDF reading, article assembly, NITF, zip | `src/lib/kiosk/` (pdf.js, fflate) |
| AI page labelling | `src/app/api/kiosk/label/route.ts` + `src/lib/kiosk/ai.ts` (Claude Opus 5.5) |
| Website data | Supabase tables `reader_issues`, `reader_articles`, bucket `reader` (`supabase/migrations/20261218_reader.sql`) |
| WordPress plugin | `wordpress-plugin/polo-reader/` (page turning: StPageFlip, MIT, in `assets/vendor/`) |
| Setup steps | `SETUP-KIOSK.md` |

**How it works:**

- The PDF is read in the browser, so the 400 MB Keynote file is never uploaded.
- The server only sends one page at a time to the AI. It returns labels, never text.
- The mobile app's `magazines` and `articles` tables are not used or changed.

**Settings:**

- Environment variable on Vercel: `ANTHROPIC_API_KEY`.
- Optional: `KIOSK_MODEL` (default `claude-opus-5-5`) and `KIOSK_EFFORT` (default `low`).
- The AI route runs within Vercel Hobby's 60-second limit, one page per request.
