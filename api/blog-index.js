const fs = require('fs');
const path = require('path');
const { query } = require('./lib/db');
const { escapeHtml, cleanTitle } = require('./lib/blogSanitize');

// blog.html is served by Vercel as a static file at /blog (cleanUrls), and the
// filesystem takes precedence over the /blog -> /api/blog-index rewrite. The
// template therefore lives in blog-template.html, which has no /blog route.
let cachedBlogHtml = null;
function getBlogTemplate() {
  if (!cachedBlogHtml) {
    cachedBlogHtml = fs.readFileSync(path.join(process.cwd(), 'blog-template.html'), 'utf8');
  }
  return cachedBlogHtml;
}

// Return the inner HTML of <div id="news-container">...</div>, matching nested divs.
function getContainerContents(html) {
  const open = /<div([^>]*id="news-container"[^>]*)>/i.exec(html);
  if (!open) return null;
  const start = open.index + open[0].length;
  const tag = /<div\b[^>]*>|<\/div\s*>/gi;
  tag.lastIndex = start;
  let depth = 1;
  let m;
  while ((m = tag.exec(html))) {
    if (m[0][1] === '/') {
      depth--;
      if (depth === 0) return { open, start, end: m.index, closeEnd: m.index + m[0].length };
    } else if (!/\/>$/.test(m[0])) {
      depth++;
    }
  }
  return null;
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  try {
    const { rows } = await query(`
      SELECT id, title, url_slug
      FROM news
      WHERE url_slug IS NOT NULL AND url_slug <> ''
      ORDER BY created_at DESC
    `);

    // Same placeholder filter as js/blog.js.
    const posts = rows.filter(p => {
      const t = (p.title || '').toLowerCase();
      const s = (p.url_slug || '').toLowerCase();
      return !t.includes('sample blog') && !t.includes('test post') &&
        !s.includes('sample-blog') && !s.includes('test-post');
    });

    const linksHtml = posts.map(post =>
      '<li><a href="/blog/' + encodeURIComponent(post.url_slug) + '">' + escapeHtml(cleanTitle(post.title)) + '</a></li>'
    ).join('');

    // The links sit in <noscript>, which browsers that run JavaScript never
    // display. The template's loading skeletons stay in place, and js/blog.js
    // loads the posts exactly as before, so visitors see no change.
    const listHtml = '<noscript><nav class="ssr-blog-links" aria-label="All blog posts"><ul>' + linksHtml + '</ul></nav></noscript>';

    let html = getBlogTemplate();
    const c = getContainerContents(html);
    if (c) {
      html = html.slice(0, c.start) + listHtml + html.slice(c.start);
    }

    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    return res.status(200).send(html);
  } catch (error) {
    console.error('SSR blog index error:', error);
    return res.status(200).send(getBlogTemplate());
  }
};
