const fs = require('fs');
const path = require('path');
const { query } = require('./lib/db');
const { escapeHtml, cleanTitle, cleanCategory, resolveImageUrl, replaceInnerById } = require('./lib/blogSanitize');

let cachedBlogHtml = null;
function getBlogTemplate() {
  if (!cachedBlogHtml) {
    cachedBlogHtml = fs.readFileSync(path.join(__dirname, '_templates', 'blog.html'), 'utf8');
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
      // Same look as the cards js/blog.js builds: white card, black title, grey excerpt.
      return '<a href="/blog/' + encodeURIComponent(post.url_slug) + '" class="ssr-blog-card" style="background:#fff;border-radius:12px;overflow:hidden;text-decoration:none;box-shadow:0 2px 8px rgba(0,0,0,0.1);display:flex;flex-direction:column;color:inherit;">' +
        '<div style="width:100%;aspect-ratio:4 / 5;overflow:hidden;background:#f0f0f0;">' +
          '<img src="' + escapeHtml(img) + '" alt="' + escapeHtml(title) + '" loading="lazy" width="480" height="600" style="width:100%;height:100%;object-fit:cover;display:block;">' +
        '</div>' +
        '<div style="padding:16px;display:flex;flex-direction:column;text-align:left;flex:1;">' +
          '<div style="font-size:12px;color:#666;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:8px;">' + escapeHtml(cat) + (dateStr ? ' &middot; ' + escapeHtml(dateStr) : '') + '</div>' +
          '<h3 style="margin:0 0 8px 0;font-size:16px;font-weight:700;line-height:1.3;color:#000;">' + escapeHtml(title) + '</h3>' +
          (shortDesc ? '<p style="margin:0 0 12px 0;font-size:13px;line-height:1.4;color:#666;flex-grow:1;">' + escapeHtml(shortDesc) + '</p>' : '') +
          '<div style="font-size:13px;font-weight:700;color:#000;">Read more &rarr;</div>' +
        '</div>' +
      '</a>';
    }).join('');

    let html = getBlogTemplate();
    html = html.replace(/<h1([^>]*id="featured-title"[^>]*)>[\s\S]*?<\/h1>/i, '<h1$1>Drone &amp; Exterior Cleaning Blog</h1>');
    html = replaceInnerById(html, 'news-container', cardsHtml);

    // Featured hero: point the image and CTA at the newest post (the client does the same).
    const featured = posts[0];
    if (featured) {
      // css/blog.css hides the hero until JS fills it; we fill it here instead.
      html = html.replace(/(<section[^>]*id="featured-section"[^>]*style=")/i, '$1display: block; ');
      const fUrl = '/blog/' + encodeURIComponent(featured.url_slug);
      html = html.replace(/<a([^>]*id="featured-link"[^>]*)href="#"/i, '<a$1href="' + fUrl + '"');
      html = html.replace(/<a([^>]*)href="#"([^>]*id="featured-link"[^>]*)/i, '<a$1href="' + fUrl + '"$2');
      html = html.replace(/<img([^>]*id="featured-image"[^>]*)src=""([^>]*)alt="[^"]*"/i,
        '<img$1src="' + escapeHtml(resolveImageUrl(featured)) + '"$2alt="' + escapeHtml(cleanTitle(featured.title)) + '"');
    }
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
