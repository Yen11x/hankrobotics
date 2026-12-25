function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cleanTitle(rawTitle) {
  let t = String(rawTitle || '').trim();
  t = t.replace(/^<+\s*/, '');
  t = t.replace(/\s*\|\s*Hank Robotics\s*\|\s*Hank Robotics$/i, ' | Hank Robotics');
  return t.trim();
}

// Title tag for search results: keeps the full post title as the H1, but trims
// the <title> to about 60 characters so Google does not cut it mid-word.
function seoTitle(rawTitle) {
  const title = cleanTitle(rawTitle).replace(/\s*\|\s*Hank Robotics$/i, '').trim();
  const brand = ' | Hank Robotics';
  if ((title + brand).length <= 60) return title + brand;
  if (title.length <= 60) return title;
  const parts = title.split(/\s*(?::|\s[\u2013\u2014-]\s|\|)\s*/);
  const head = (parts[0] || '').trim();
  if (head.length >= 20 && head.length <= 60) {
    const tail = title.slice(title.indexOf(head) + head.length).replace(/^\s*(?::|[\u2013\u2014-]|\|)\s*/, '');
    let withTail = '';
    for (const chunk of tail.split(/,\s*/)) {
      const next = (withTail || head + ': ') + (withTail ? ', ' : '') + chunk.trim();
      if (next.length > 60) break;
      withTail = next;
    }
    if (withTail && /,/.test(tail)) return withTail.replace(/\s+(and|or)$/i, '');
    return (head + brand).length <= 60 ? head + brand : head;
  }
  let cut = title.slice(0, 58);
  cut = cut.slice(0, cut.lastIndexOf(' ') > 30 ? cut.lastIndexOf(' ') : cut.length);
  cut = cut.replace(/[\s,;:\-\u2013\u2014&]+$/, '');
  cut = cut.replace(/\s+(and|or|the|for|of|to|in|a|an|with|on|vs\.?)$/i, '');
  return cut;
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
  // Old or wrong internal paths in post content -> the live page (avoids 404s and redirect hops)
  const pathFixes = {
    '/blog/solar-panel-cleaning-cost-what-florida-property-owners-actually-pay': '/blog/what-you-need-to-know-solar-panel-cleaning-in-miami',
    '/blog/storefront-window-cleaning-why-retail-glass-needs-its-own-approach': '/services/commercial-window-cleaning',
    '/blog/beyond-the-boom-lift-miami-drone-cleaning': '/blog/drone-cleaning-vs-boom-lift-cost-time-and-damage-risk-hank-robotics',
    '/blog/does-roof-cleaning-lower-cooling-costs-florida': '/blog/does-roof-cleaning-lower-cooling-costs-in-florida',
    '/building-facade-washing': '/building-facade-cleaning/florida',
    '/services/facade-cleaning-near-me': '/building-facade-cleaning/florida',
    '/services/exterior-building-cleaning-near-me': '/building-facade-cleaning/florida',
    '/services/soft-wash-boca-raton': '/roof-cleaning/florida/boca-raton',
    '/services/window-cleaning-miami-beach': '/drone-window-cleaning/florida/miami-beach',
    '/services/roof-cleaning-coral-gables': '/roof-cleaning/florida/coral-gables',
  };
  for (const [from, to] of Object.entries(pathFixes)) {
    const escaped = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    linkFixes.push([
      new RegExp('href=(["\'])(?:https?:\\/\\/(?:www\\.)?hankrobotics\\.com)?' + escaped + '\\/?\\1', 'gi'),
      'href="' + to + '"',
    ]);
  }
  // Insurance wording: total coverage is $6M ($2M GL + $3M excess + $1M auto, plus workers' comp)
  linkFixes.push(
    [/\$5M in liability coverage \(\$2M general plus \$3M excess\)/g, "$$6M in insurance coverage ($$2M general liability, $$3M excess liability and $$1M commercial auto, plus workers' compensation)"],
    [/\$5M in liability coverage/g, '$$6M in insurance coverage'],
  );
  for (const [pattern, replacement] of linkFixes) {
    html = html.replace(pattern, replacement);
  }

  html = fixBrokenInternalLinks(html);
  html = useWwwInternalLinks(html);

  return html.trim();
}

// Broken internal links in post bodies -> closest existing page.
// Applied when a post is rendered, so the stored blog content is not changed.
// Links to URLs that currently redirect (including the redirected competing and
// Palm Beach pages) are deliberately left alone until that decision is made.
const BROKEN_LINK_TARGETS = {
  // Links to blog posts that no longer exist
  '/blog/solar-panel-cleaning-cost-what-florida-property-owners-actually-pay': '/blog/what-you-need-to-know-solar-panel-cleaning-in-miami',
  '/blog/storefront-window-cleaning-why-retail-glass-needs-its-own-approach': '/services/commercial-window-cleaning',
  '/blog/beyond-the-boom-lift-miami-drone-cleaning': '/blog/drone-cleaning-vs-boom-lift-cost-time-and-damage-risk-hank-robotics',
  '/blog/does-roof-cleaning-lower-cooling-costs-florida': '/blog/does-roof-cleaning-lower-cooling-costs-in-florida',
  // Links to pages that do not exist
  '/services/facade-cleaning': '/building-facade-cleaning/florida',
  '/services/building-washing': '/building-facade-cleaning/florida',
  '/customers/jw-marriott': '/blog/how-hank-robotics-helped-jw-marriott-cut-faade-cleaning-costs-by-45',
  '/services/roof-moss-removal': '/blog/moss-mold-and-roof-condition-how-they-affect-your-quote',
  '/roof-cleaning-cost-calculator': '/property-cleaning-tools',
  '/industries/mixed-use-developments': '/industries/commercial-real-estate',
  '/personas/renewable-energy-operator': '/industries/solar-farms',
};

function fixBrokenInternalLinks(html) {
  return html.replace(
    /href=(["'])(?:https?:\/\/(?:www\.)?hankrobotics\.com)?(\/[^"'#?]*)\/?\1/gi,
    (match, quote, pathname) => {
      const target = BROKEN_LINK_TARGETS[pathname.toLowerCase()];
      return target ? 'href=' + quote + target + quote : match;
    }
  );
}

// Non-www internal links (https://hankrobotics.com/...) -> https://www.hankrobotics.com/...
function useWwwInternalLinks(html) {
  return html.replace(/(href=(["']))http:\/\/(?:www\.)?hankrobotics\.com/gi, '$1https://www.hankrobotics.com')
    .replace(/(href=(["']))https:\/\/hankrobotics\.com(?=[\/"'#?]|$)/gi, '$1https://www.hankrobotics.com');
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
  if (/drone/.test(haystack) && /roof/.test(haystack)) {
    return { url: '/services/roof-cleaning', label: 'See Our Drone Roof Cleaning Service' };
  }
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
  seoTitle,
  cleanCategory,
  resolveImageUrl,
  sanitizeArticleHtml,
  getServiceHubForPost,
  buildDescription,
};
