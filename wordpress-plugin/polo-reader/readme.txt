=== Polo & Lifestyle Magazine Reader ===
Requires at least: 6.0
Requires PHP: 7.4
Stable tag: 1.0.0
License: GPL-2.0-or-later

Page-turning magazine reader and article pages for the Polo & Lifestyle website. Replaces Issuu.

== What it does ==

* /magazine/ shows every published issue (covers).
* /magazine/<issue>/ is the page-turning reader: two pages side by side on computers, one page on phones,
  arrow keys, swipe, zoom, full screen, "All pages" overview, and links to read each article as text.
* /magazine/<issue>/<article>/ is the article as a normal web page: readable on phones, larger text button,
  and found by Google (title, description, social card, structured data, sitemap).
* Shortcodes: [polo_magazines] (all issues) and [polo_latest_issue] (cover of the newest issue).

Issues are uploaded from the admin dashboard (Kiosk export & website reader > Website reader).

== Installation ==

1. Plugins > Add New > Upload Plugin > choose polo-reader.zip > Install > Activate.
2. Settings > Magazine Reader: enter the Supabase URL and the public (anon) key, Save.
3. Open yoursite.com/magazine/ to check.
4. Optional: add a "Magazine" link to the site menu, or put [polo_latest_issue] on the home page.
