const { query } = require('./lib/db');
const { escapeHtml, cleanTitle, resolveImageUrl } = require('./lib/blogSanitize');
// The template is a module under api/, bundled with this function by require(),
// so it is not served as a public static page.
const blogTemplate = require('./lib/blog-template.js');

function getBlogTemplate() {
  return blogTemplate.html;
}

// Locate the inner range of <div id="news-container">...</div>, matching nested divs.
function getContainerRange(html) {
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
      if (depth === 0) return { start, end: m.index };
    } else if (!/\/>$/.test(m[0])) {
      depth++;
    }
  }
  return null;
}

// Same markup and inline styles as createBlogCard() in js/blog.js, so the
// server-rendered cards look like the ones visitors see today.
function formatDate(dateString) {
  if (!dateString) return 'Today';
  try {
    return new Date(dateString).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  } catch (e) {
    return String(dateString);
  }
}

function truncateText(text, maxLength) {
  if (!text) return '';
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength).trim() + '...';
}

function renderCard(article) {
  const title = cleanTitle(article.title);
  const img = resolveImageUrl(article);
  return '<a href="/blog/' + encodeURIComponent(article.url_slug) + '" class="ssr-blog-card" style="background:white;border-radius:12px;overflow:hidden;transition:all 0.3s ease;text-decoration:none;box-shadow:0 2px 8px rgba(0,0,0,0.1);display:flex;flex-direction:column;color:inherit;">' +
    '<div style="width:100%;aspect-ratio:4 / 5;overflow:hidden;background-color:#f0f0f0;">' +
      '<img src="' + escapeHtml(img) + '" alt="' + escapeHtml(title) + '" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block;">' +
    '</div>' +
    '<div style="padding:16px;display:flex;flex-direction:column;text-align:left;">' +
      '<div style="display:inline-flex;background-color:#ffff00;color:#000;padding:4px 12px;border-radius:4px;font-size:11px;font-weight:600;margin-bottom:8px;width:fit-content;">' + escapeHtml(formatDate(article.created_at)) + '</div>' +
      '<h3 style="font-size:16px;font-weight:700;color:#000;margin:0 0 8px 0;line-height:1.3;text-align:left;">' + escapeHtml(title) + '</h3>' +
      '<p style="font-size:13px;color:#666;margin:0 0 12px 0;line-height:1.4;text-align:left;flex-grow:1;">' + escapeHtml(truncateText(article.description, 150)) + '</p>' +
      (article.author ? '<div style="font-size:12px;color:#999;margin:0 0 8px 0;text-align:left;font-weight:500;">By ' + escapeHtml(article.author) + '</div>' : '') +
      '<div style="display:flex;align-items:center;justify-content:flex-start;gap:8px;color:#000;font-weight:600;font-size:13px;text-decoration:none;">Read more <span style="font-size:14px;">&rarr;</span></div>' +
    '</div>' +
  '</a>';
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  try {
    const { rows } = await query(`
      SELECT id, title, category, description, author, url_slug, created_at,
        CASE
          WHEN image_url LIKE 'data:%' AND url_slug IS NOT NULL AND url_slug <> ''
            THEN '/api/blogs/image?slug=' || url_slug
          ELSE image_url
        END AS image_url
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

    // Visible, crawlable cards linking to every published post, in place of the
    // loading skeletons. js/blog.js clears #news-container (innerHTML = '')
    // before it renders, so these cards are replaced, not duplicated.
    const cardsHtml = posts.map(renderCard).join('');

    let html = getBlogTemplate();
    const range = getContainerRange(html);
    if (range && cardsHtml) {
      html = html.slice(0, range.start) + cardsHtml + html.slice(range.end);
    }

    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    return res.status(200).send(html);
  } catch (error) {
    console.error('SSR blog index error:', error);
    return res.status(200).send(getBlogTemplate());
  }
};
