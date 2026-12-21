=== Polo & Lifestyle Magazine Reader ===
Requires at least: 6.0
Requires PHP: 7.4
Stable tag: 1.1.1
License: GPL-2.0-or-later

Page-turning magazine reader and article pages for the Polo & Lifestyle website. Replaces Issuu.

== What it does ==

* /magazine/ opens the newest issue in the reader, with the other issues below. Clicking another issue
  opens it in the same reader without leaving the page.
* /magazine/<issue>/ is the reader for one issue. Pages turn like paper (drag a corner, click, swipe or
  use the arrows), two pages side by side on computers, one page on phones, zoom, full screen,
  "All pages" overview, and links to read each article as text.
* /magazine/<issue>/<article>/ is the article as a normal web page: readable on phones, larger text button,
  and found by Google (title, description, social card, structured data, sitemap).
* Shortcodes:
  [polo_magazine]               the newest issue open in the reader, the other issues below (as on /magazine/).
  [polo_magazine width="full"]  the same, stretched to the full width of the window.
  [polo_magazines]              all issues as covers.
  [polo_latest_issue]           the cover of the newest issue.

Issues are uploaded from the admin dashboard (Kiosk export & website reader > Website reader).

== Installation ==

1. Plugins > Add New > Upload Plugin > choose polo-reader.zip > Install > Activate.
2. Settings > Magazine Reader: enter the Supabase URL and the public (anon) key, Save.
3. Open yoursite.com/magazine/ to check.
4. Optional: add a "Magazine" link to the site menu, or put [polo_magazine] on the home page
   (in Elementor: a Shortcode widget) where the Issuu embed was.

== Credits ==

Page turning: StPageFlip 2.0.7 by Nodlik, MIT License (assets/vendor/page-flip-LICENSE.txt).

== Changelog ==

= 1.1.1 =
* Article pages: all text 20% bigger.

= 1.1.0 =
* Pages turn like paper, with big arrows on both sides and a short hint.
* /magazine/ and the new [polo_magazine] shortcode open the newest issue, with the other issues below.

= 1.0.0 =
* First version.
