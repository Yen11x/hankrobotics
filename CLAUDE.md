# Hank Robotics website: rules for every change

hankrobotics.com is a static HTML site for Hank Robotics, a Miami drone exterior cleaning company (roof soft washing, window, facade, awning, house and pressure cleaning). The automatic PR reviewer and every agent editing this repo must follow these rules. Flag any change that breaks one.

## Shipping
- Work on a branch and open a pull request into `main`. Never push to `main` directly; `main` deploys straight to production.
- Hanu (founder) approves; Yen11x merges. Related PRs ship together.

## Facts that must stay exact
- NAP footer on every public page: **Hank Robotics, 78 SW 7th St #500, Miami, FL 33130, (786) 849-6871**.
- Insurance: **$6M in insurance coverage** ($2M general liability, $3M excess liability, $1M commercial auto, plus workers' compensation).
- Pilots: FAA Part 107 certified. Guarantee: spotless within 7 days or we come back free.
- Prices, shown with "free quote" as the call to action:
  - Windows: $5–$15 per window
  - Roof and house washing: from $0.21/sq ft
  - Facade: $0.30–$0.65/sq ft
  - Awnings: $1–$2/sq ft
  - Pressure washing: from $0.10/sq ft
- Currency is US dollars and dates are US format (Dec 25, 2026). No GBP, EUR or en-GB formats.

## Never allowed
- Any OSHA claim, EPA or other compliance claim, or certification Hank can't prove.
- Review counts, made-up stats or percentages, fake testimonials or personas.
- Thermal imaging on cleaning pages (thermal has its own pages under `/services/thermal-scan` and `/thermal-imaging-scan-home-inspection/`).
- The $197 window offer (ads only, never on the site).
- Superlatives like "Miami's best" or "#1" without proof.
- Black-hat SEO: hidden text, cloaking, keyword-stuffed paragraphs.

## SEO protections
- Never change or remove a URL that exists on `main` without a 301 in `vercel.json`, and don't add redirects for pages that rank.
- Keep each page's ranking phrases (its protect list) in the title, H1 or body.
- One target keyword per page: in the `<title>`, URL, H1, first sentence and meta description. Titles about 60 characters or less, descriptions about 155 or less.
- Headings are short section titles (H2 about 3–9 words; FAQ questions may be longer). Paragraph-length text never goes in an `<h1>`–`<h3>`.
- Competing pages keep their own focus: `/services/roof-cleaning` owns "drone roof cleaning", `/services/drone-window-cleaning` owns "drone window cleaning", `/services/building-facade-cleaning` owns "building facade cleaning services". The homepage stays broad ("drone cleaning Miami").
- JSON-LD must stay valid JSON. Canonical tags are absolute URLs.
- New pages go in `api/dynamic-sitemap.js` and get their own design.

## Tracking that must stay on every public page
- `<script src="/js/hank-tracking.js" defer></script>` in the `<head>`.
- Google Tag Manager `GTM-KQK26PKG` and `GTM-N87R7CBJ`, and the Meta pixel.
- No direct `gtag.js` loader or `gtag('config')` call (GTM sends page views; a second loader double-counts).
- `gpt.html` (the chat iframe) must not load GTM or the Meta pixel when framed.

## Speed
- No new autoplaying videos or images over ~400 KB without a reason. Below-the-fold video uses `data-src` + `js/hank-perf.js`.
- Heavy scripts (Google Maps, jsPDF, html2canvas, `js/quote-template.js`) load on demand only.

## Content
- Plain, specific language; no AI tells (buzzwords, em-dash chains).

## Real photos only
- Every image and video on the site must come from a real Hank Robotics job, crew or piece of equipment. Source: Hanu's media library ("Hank Website Media").
- Never allowed: AI-generated images (ChatGPT, Midjourney, Higgsfield, etc.), stock photos, other companies' drone photos or videos, watermarked images, or AI spokespeople.
- No exceptions for card backgrounds, icons-as-photos, hero images, OG images or video posters.
- Flag any new or changed image whose file name suggests AI or stock (for example `ChatGPT Image`, `framer-img`, `landscape-`, `shutterstock`, `istock`, `unsplash`, a UUID name, or a competitor or other country in the name). Ask where it came from before merging.
- If no real photo exists for a section, use a plain design (color, icon or text) and tell Hanu; do not fill the gap with stock or AI.
- Name new photos after what they show (e.g. `real-jw-marriott-drone-glass.webp`), WebP, under ~400 KB, with alt text that describes the real job.
- Phone number visible near the top of key pages; one main call to action per section.
