function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&' + 'amp;')
    .replace(/</g, '&' + 'lt;')
    .replace(/>/g, '&' + 'gt;')
    .replace(/"/g, '&' + 'quot;')
    .replace(/'/g, '&#39;');
}

function cleanTitle(rawTitle) {
  let t = String(rawTitle || '').trim();
  t = t.replace(/^<+\s*/, '');
  t = t.replace(/\s*\|\s*Hank Robotics\s*\|\s*Hank Robotics$/i, ' | Hank Robotics');
  return t.trim();
}

function cleanCategory(rawCat) {
  const c = String(rawCat || 'News').trim();
  if (/^wnidow cleaning$/i.test(c)) return 'Window Cleaning';
  return c || 'News';
}

function resolveImageUrl(post) {
  const img = String(post.image_url || '').trim();
  if (!img) return 'https://www.hankrobotics.com/images/miami_arial_view_2000x1125.jpg';
  if (img.startsWith('data:')) {
    if (post.url_slug) return '/api/blogs/image?slug=' + encodeURIComponent(post.url_slug);
    if (post.id) return '/api/blogs/image?id=' + encodeURIComponent(String(post.id));
  }
  return img;
}

// Links stored in blog posts that point to addresses which were never built or were
// named differently. Unknown non-blog addresses fall through to the homepage with
// status 200, and these blog addresses return 404. Until the stored posts are edited,
// drop the link when the post is rendered and keep the visible words.
// /40-year-recertification is listed because the page is not published yet; remove it
// from this list once that page exists.
const MISSING_LINK_PATHS = new Set([
  '/40-year-recertification',
  '/customers/jw-marriott',
  '/services/facade-cleaning',
  '/services/building-washing',
  '/services/roof-moss-removal',
  '/roof-cleaning-cost-calculator',
  '/industries/mixed-use-developments',
  '/personas/renewable-energy-operator',
  '/blog/solar-panel-cleaning-cost-what-florida-property-owners-actually-pay',
  '/blog/storefront-window-cleaning-why-retail-glass-needs-its-own-approach',
  '/blog/beyond-the-boom-lift-miami-drone-cleaning',
  '/blog/does-roof-cleaning-lower-cooling-costs-florida',
]);

function isMissingLinkHref(href) {
  let h = String(href || '').trim().replace(new RegExp('&' + 'amp;', 'gi'), '&');
  if (!h || h.startsWith('#') || /^(?:mailto|tel|javascript):/i.test(h)) return false;
  let path;
  if (h.startsWith('//')) h = 'https:' + h;
  if (/^[a-z][a-z0-9+.-]*:/i.test(h)) {
    let u;
    try { u = new URL(h); } catch (_) { return false; }
    const host = u.hostname.toLowerCase();
    if (host !== 'hankrobotics.com' && host !== 'www.hankrobotics.com') return false;
    path = u.pathname;
  } else {
    // Relative hrefs resolve against /blog/<slug>, same as the browser.
    try { path = new URL(h, 'https://www.hankrobotics.com/blog/post').pathname; } catch (_) { return false; }
  }
  try { path = decodeURIComponent(path); } catch (_) { /* keep encoded path */ }
  path = path.replace(/\/{2,}/g, '/').replace(/\/+$/, '') || '/';
  return MISSING_LINK_PATHS.has(path.toLowerCase());
}

function unwrapMissingLinks(html) {
  return html.replace(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi, (full, attrs, inner) => {
    const m = attrs.match(/(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i);
    if (!m) return full;
    const href = m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : m[3];
    if (!isMissingLinkHref(href)) return full;
    // Keep the anchor text. If the link had no visible words, drop it entirely.
    return inner.replace(/<[^>]+>/g, '').trim() ? inner : '';
  });
}


// Exact sentences left behind after missing links are unwrapped.
// Each replacement keeps the meaning and does not add a link or a price.
const UNLINKED_SENTENCE_REWRITES = [
  [
    'For the cost side of this decision, Solar Panel Cleaning Cost: what Florida property owners actually pay breaks down real 2026 pricing to compare against any quote you receive.',
    'For the cost side of this decision, compare real 2026 pricing against any quote you receive.',
  ],
  [
    'Read our guide on whether roof cleaning lowers cooling costs in Florida to understand the potential benefits and limitations.',
    'It is worth understanding the potential benefits and limitations of roof cleaning for cooling costs in Florida.',
  ],
  [
    '<strong>Get an Instant Roof Cleaning Estimate</strong>',
    'You can also ask Hank Robotics for a roof cleaning estimate.',
  ],
  [
    'See 40-year recertification cleaning in Miami.',
    'Cleaning can be part of preparing a building for 40-year recertification in Miami.',
  ],
  [
    ' You can read more about how this works on our building facade cleaning page.',
    '',
  ],
  [
    'You can also explore our building facade cleaning services to understand what is included in a typical program.',
    'It helps to know what is included in a typical building facade cleaning program.',
  ],
  [
    'We go into the difference between moss, lichen and algae on our roof moss removal page.',
    'Moss, lichen and algae are different kinds of growth, and that difference affects how a roof is treated.',
  ],
  [
    'How retail glass differs is covered separately, and the contrast is instructive.',
    'Retail glass differs from office glass, and the contrast is instructive.',
  ],
  [
    ' You can learn more about combining services on our facade cleaning services page.',
    '',
  ],
];

function rewordSentencesAroundRemovedLinks(html) {
  let out = html;
  for (const [from, to] of UNLINKED_SENTENCE_REWRITES) {
    if (out.includes(from)) out = out.split(from).join(to);
  }
  return out;
}

function sanitizeArticleHtml(rawHtml) {
  let html = String(rawHtml || '');
  if (!html) return '';

  // Remove stray markdown code fences
  html = html.replace(/^\s*```(?:html)?\s*/gi, '').replace(/\s*```\s*$/gi, '');
  html = html.replace(/```html/gi, '').replace(/```/g, '');

  // Remove upload note
  html = html.replace(/<p[^>]*>\s*This HTML version was created from the content you uploaded\.?\s*<\/p>/gi, '');
  html = html.replace(/This HTML version was created from the content you uploaded\.?/gi, '');

  // Strip full HTML document wrapper so <head>/<title> never leak as visible text
  if (/<body[^>]*>/i.test(html)) {
    const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    if (bodyMatch) {
      html = bodyMatch[1];
    } else {
      html = html.replace(/^[\s\S]*?<body[^>]*>/i, '').replace(/<\/body>[\s\S]*$/i, '');
    }
  } else {
    html = html
      .replace(/<!DOCTYPE[^>]*>/gi, '')
      .replace(/<head[^>]*>[\s\S]*?<\/head>/gi, '')
      .replace(/<\/?html[^>]*>/gi, '')
      .replace(/<title[^>]*>[\s\S]*?<\/title>/gi, '')
      .replace(/<meta[^>]*>/gi, '');
  }

  // Remove embedded <style> blocks that override global page styling
  html = html.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');

  // Demote inner <h1> tags to <h2> so the post has exactly one H1
  html = html.replace(/<h1(\b[^>]*)>/gi, '<h2$1>').replace(/<\/h1>/gi, '</h2>');

  // Remove [IMAGE PLACEHOLDER] and stray "Image" caption lines
  html = html.replace(/<p[^>]*>\s*\[IMAGE PLACEHOLDER\]\s*<\/p>/gi, '');
  html = html.replace(/\[IMAGE PLACEHOLDER\]/gi, '');
  html = html.replace(/<p[^>]*>\s*Image\s*<\/p>/gi, '');

  // Fix broken internal links
  const linkFixes = [
    [/href=(["'])(?:https?:\/\/(?:www\.)?hankrobotics\.com)?\/services\/window-cleaning\/?\1/gi, 'href="/services/commercial-window-cleaning"'],
    [/href=(["'])(?:https?:\/\/(?:www\.)?hankrobotics\.com)?\/services\/high-rise-cleaning\/?\1/gi, 'href="/services/high-rise-window-cleaning-near-me"'],
    [/href=(["'])(?:https?:\/\/(?:www\.)?hankrobotics\.com)?\/personas\/property-manager\/?\1/gi, 'href="/industries/commercial-real-estate"'],
    [/href=(["'])(?:https?:\/\/(?:www\.)?hankrobotics\.com)?\/personas\/facilities-director\/?\1/gi, 'href="/industries/commercial-real-estate"'],
    [/href=(["'])(?:https?:\/\/(?:www\.)?hankrobotics\.com)?\/industIndustries\/hospitality-hotels\/?\1/gi, 'href="/industries/hospitality-hotels"'],
    [/https?:\/\/(?:www\.)?linkedin\.com\/company\/hank-robotics(?=["'\/]|$)(?!-llc)/gi, 'https://www.linkedin.com/company/hank-robotics-llc/'],
  ];
  for (const [pattern, replacement] of linkFixes) {
    html = html.replace(pattern, replacement);
  }

  // Remove links to pages that do not exist, keeping their anchor text
  html = unwrapMissingLinks(html);

  // Some unwrapped sentences still tell the reader to open a page or click a
  // button that is no longer linked. Reword only those sentences so they read
  // as plain text. Sentences that already read normally are left alone.
  html = rewordSentencesAroundRemovedLinks(html);

  return html.trim();
}

// Replace the inner HTML of the first element with id="<id>", matching the element's
// real closing tag (a non-greedy regex would stop at the first nested </div>).
function replaceInnerById(html, id, inner, attrsPatch) {
  const open = new RegExp('<([a-z0-9]+)([^>]*\\sid="' + id + '"[^>]*)>', 'i');
  const m = open.exec(html);
  if (!m) return html;
  const tag = m[1];
  const start = m.index;
  const contentStart = start + m[0].length;
  const tagRe = new RegExp('<(/?)' + tag + '\\b[^>]*>', 'gi');
  tagRe.lastIndex = contentStart;
  let depth = 1, t;
  while ((t = tagRe.exec(html))) {
    if (t[1] === '/') depth -= 1; else if (!/\/>$/.test(t[0])) depth += 1;
    if (depth === 0) {
      const attrs = attrsPatch ? attrsPatch(m[2]) : m[2];
      return html.slice(0, start) + '<' + tag + attrs + '>' + inner + html.slice(t.index);
    }
  }
  return html;
}

function getServiceHubForPost(post) {
  const haystack = ((post.title || '') + ' ' + (post.category || '') + ' ' + (post.url_slug || '')).toLowerCase();
  if (/roof|shingle|soft[- ]wash/.test(haystack)) {
    return { url: '/roof-cleaning/florida', label: 'Explore South Florida Roof Cleaning Services' };
  }
  if (/facade|stucco|exterior building|cladding/.test(haystack)) {
    return { url: '/building-facade-cleaning/florida', label: 'Explore Building Facade Cleaning in South Florida' };
  }
  if (/solar/.test(haystack)) {
    return { url: '/solar-panel-cleaning', label: 'Explore Drone Solar Panel Cleaning Services' };
  }
  if (/water[- ]tower/.test(haystack)) {
    return { url: '/services/water-towers', label: 'Explore Drone Water Tower Cleaning Services' };
  }
  if (/thermal|inspection/.test(haystack)) {
    return { url: '/thermal-imaging-scan-home-inspection/florida', label: 'Explore Drone Thermal Inspection Services' };
  }
  if (/paver|patio|driveway|pressure/.test(haystack)) {
    return { url: '/driveway-sidewalk-pressure-cleaning/florida', label: 'Explore Pressure & Exterior Surface Cleaning' };
  }
  if (/infrastructure|bridge/.test(haystack)) {
    return { url: '/infrastructure-cleaning/florida', label: 'Explore Infrastructure Drone Cleaning Services' };
  }
  return { url: '/services/commercial-window-cleaning', label: 'Explore Commercial Drone Window Cleaning in South Florida' };
}

function buildDescription(post, cleanBodyHtml) {
  const rawDesc = String(post.description || '').replace(/\s+/g, ' ').trim();
  if (rawDesc.length >= 40) {
    return rawDesc.length > 158 ? rawDesc.slice(0, 155).trimEnd() + '...' : rawDesc;
  }
  const plain = String(cleanBodyHtml || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!plain) return 'Insights on drone-assisted exterior cleaning for South Florida buildings from Hank Robotics.';
  return plain.length > 158 ? plain.slice(0, 155).trimEnd() + '...' : plain;
}

module.exports = {
  escapeHtml,
  replaceInnerById,
  cleanTitle,
  cleanCategory,
  resolveImageUrl,
  sanitizeArticleHtml,
  getServiceHubForPost,
  buildDescription,
};
