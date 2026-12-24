const fs = require('fs');
const path = require('path');
const { query } = require('./lib/db');
const { escapeHtml, cleanTitle, cleanCategory, resolveImageUrl } = require('./lib/blogSanitize');

let cachedBlogHtml = null;
function getBlogTemplate() {
  if (!cachedBlogHtml) {
    cachedBlogHtml = fs.readFileSync(path.join(process.cwd(), 'blog.html'), 'utf8');
  }
  return cachedBlogHtml;
}

module.exports = async (req, res) => {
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

    const posts = rows.filter(p => {
      const t = (p.title || '').toLowerCase();
      return !t.includes('sample blog') && !t.includes('test post');
    });

    const cardsHtml = posts.map(post => {
      const title = cleanTitle(post.title);
      const cat = cleanCategory(post.category);
      const desc = String(post.description || '').replace(/\s+/g, ' ').trim();
      const shortDesc = desc.length > 150 ? desc.slice(0, 147) + '...' : desc;
      const img = resolveImageUrl(post);
      const dateStr = post.created_at ? new Date(post.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : '';
      return '<a href="/blog/' + encodeURIComponent(post.url_slug) + '" class="ssr-blog-card" style="display:flex;flex-direction:column;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.1);border-radius:12px;overflow:hidden;text-decoration:none;color:#fff;">' +
        '<img src="' + escapeHtml(img) + '" alt="' + escapeHtml(title) + '" loading="lazy" width="600" height="338" style="width:100%;height:200px;object-fit:cover;display:block;">' +
        '<div style="padding:18px;display:flex;flex-direction:column;gap:8px;flex:1;">' +
          '<div style="font-size:12px;color:#E5F937;text-transform:uppercase;letter-spacing:0.04em;">' + escapeHtml(cat) + (dateStr ? ' &middot; ' + escapeHtml(dateStr) : '') + '</div>' +
          '<h3 style="margin:0;font-size:18px;line-height:1.35;color:#fff;">' + escapeHtml(title) + '</h3>' +
          (shortDesc ? '<p style="margin:0;font-size:14px;line-height:1.5;color:#bbb;">' + escapeHtml(shortDesc) + '</p>' : '') +
        '</div>' +
      '</a>';
    }).join('');

    let html = getBlogTemplate();
    html = html.replace(/<h1([^>]*id="featured-title"[^>]*)>[\s\S]*?<\/h1>/i, '<h1$1>Drone &amp; Exterior Cleaning Blog</h1>');
    html = html.replace(/<div([^>]*id="news-container"[^>]*)>[\s\S]*?<\/div>/i, '<div$1>' + cardsHtml + '</div>');
    html = html.replace(/<\/head>/i, '  <script>window.__SSR_BLOG_INDEX__ = true;</script>\n</head>');

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    return res.status(200).send(html);
  } catch (error) {
    console.error('SSR blog index error:', error);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(200).send(getBlogTemplate());
  }
};
