const fs = require('fs');
const path = require('path');
const { query } = require('./lib/db');
const {
  escapeHtml,
  cleanTitle,
  cleanCategory,
  resolveImageUrl,
  sanitizeArticleHtml,
  getServiceHubForPost,
  buildDescription,
  replaceInnerById,
} = require('./lib/blogSanitize');

let cachedTemplate = null;
let cached404 = null;

function getTemplate() {
  if (!cachedTemplate) {
    cachedTemplate = fs.readFileSync(path.join(__dirname, '_templates', 'blog-detail.html'), 'utf8');
  }
  return cachedTemplate;
}

function get404Html() {
  if (!cached404) {
    try {
      cached404 = fs.readFileSync(path.join(__dirname, '..', '404.html'), 'utf8');
      // 404.html links its assets relatively; under /blog/<slug> they need a base URL.
      if (!/<base\s/i.test(cached404)) cached404 = cached404.replace(/<head([^>]*)>/i, '<head$1><base href="/">');
    } catch {
      cached404 = '<!DOCTYPE html><html><head><title>404 Not Found | Hank Robotics</title><meta name="robots" content="noindex"></head><body><h1>404 - Page Not Found</h1><p><a href="/blog">Back to Blog</a></p></body></html>';
    }
  }
  return cached404;
}

function formatDate(d) {
  if (!d) return '';
  try {
    return new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  } catch {
    return '';
  }
}

module.exports = async (req, res) => {
  try {
    const slug = String((req.query && req.query.slug) || '').trim();
    if (!slug) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(404).send(get404Html());
    }

    const { rows } = await query(
      'SELECT id, title, category, description, author, image_url, content, url_slug, created_at, updated_at FROM news WHERE lower(url_slug) = lower($1) LIMIT 1',
      [slug]
    );

    if (!rows.length) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'public, s-maxage=60');
      return res.status(404).send(get404Html());
    }

    const post = rows[0];
    const title = cleanTitle(post.title);
    const category = cleanCategory(post.category);
    const cleanBody = sanitizeArticleHtml(post.content || '');
    const description = buildDescription(post, cleanBody);
    const canonicalUrl = 'https://www.hankrobotics.com/blog/' + encodeURIComponent(post.url_slug || slug);
    const imgUrl = resolveImageUrl(post);
    const ogImageUrl = imgUrl.startsWith('http')
      ? imgUrl
      : 'https://www.hankrobotics.com' + (imgUrl.startsWith('/') ? imgUrl : '/' + imgUrl);
    const authorName = (post.author && post.author.trim()) ? post.author.trim() : 'Hank Robotics';
    const publishedIso = post.created_at ? new Date(post.created_at).toISOString() : undefined;
    const modifiedIso = (post.updated_at || post.created_at) ? new Date(post.updated_at || post.created_at).toISOString() : undefined;
    const wordCount = cleanBody.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length;
    const readMinutes = Math.max(1, Math.ceil(wordCount / 220));

    const { rows: relatedRows } = await query(`
      SELECT id, title, category, description, url_slug, created_at, image_url
      FROM news
      WHERE url_slug IS NOT NULL AND lower(url_slug) <> lower($1)
      ORDER BY
        CASE WHEN lower(COALESCE(category, '')) = lower($2) THEN 0 ELSE 1 END,
        created_at DESC
      LIMIT 4
    `, [post.url_slug || slug, category]);

    const serviceHub = getServiceHubForPost(post);
    const pageTitle = title.length > 52 ? title : title + ' | Hank Robotics';
    const ldJson = {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: title,
      description,
      image: ogImageUrl,
      url: canonicalUrl,
      mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
      author: { '@type': 'Person', name: authorName },
      publisher: {
        '@type': 'Organization',
        name: 'Hank Robotics',
        url: 'https://www.hankrobotics.com/',
        logo: {
          '@type': 'ImageObject',
          url: 'https://www.hankrobotics.com/images/Hank-Robotics-Logo-PNG.png',
        },
      },
      ...(publishedIso ? { datePublished: publishedIso } : {}),
      ...(modifiedIso ? { dateModified: modifiedIso } : {}),
    };

    const headExtras = [
      '<meta property="og:type" content="article">',
      '<meta property="og:site_name" content="Hank Robotics">',
      '<meta property="og:title" content="' + escapeHtml(title) + '">',
      '<meta property="og:description" content="' + escapeHtml(description) + '">',
      '<meta property="og:url" content="' + escapeHtml(canonicalUrl) + '">',
      '<meta property="og:image" content="' + escapeHtml(ogImageUrl) + '">',
      '<meta name="twitter:card" content="summary_large_image">',
      '<meta name="twitter:title" content="' + escapeHtml(title) + '">',
      '<meta name="twitter:description" content="' + escapeHtml(description) + '">',
      '<meta name="twitter:image" content="' + escapeHtml(ogImageUrl) + '">',
      '<script type="application/ld+json">' + JSON.stringify(ldJson) + '</script>',
      '<script>window.__SSR_BLOG_POST__ = ' + JSON.stringify({ id: post.id, title, url_slug: post.url_slug || slug }).replace(/</g, '\\u003c') + ';</script>',
    ].join('\n  ');

    let html = getTemplate();
    html = html.replace(/<title[^>]*>[\s\S]*?<\/title>/i, '<title id="page-title">' + escapeHtml(pageTitle) + '</title>');
    html = html.replace(/<meta[^>]+id="page-description"[^>]*>/i, '<meta id="page-description" name="description" content="' + escapeHtml(description) + '">');
    html = html.replace(/<link[^>]+id="canonical-link"[^>]*>/i, '<link id="canonical-link" rel="canonical" href="' + escapeHtml(canonicalUrl) + '">\n  ' + headExtras);

    html = html.replace(/<div id="loading-state"([^>]*)>/i, '<div id="loading-state" class="loading-state" style="display: none;">');
    html = html.replace(/<div id="article-content"[^>]*>/i, '<div id="article-content" style="display: block;">');

    html = html.replace(/<span([^>]*id="article-category"[^>]*)><\/span>/i, '<span$1>' + escapeHtml(category) + '</span>');
    html = html.replace(/<h1([^>]*id="article-title"[^>]*)><\/h1>/i, '<h1$1>' + escapeHtml(title) + '</h1>');
    html = html.replace(/<p([^>]*id="article-excerpt"[^>]*)><\/p>/i, '<p$1>' + escapeHtml(description) + '</p>');
    html = html.replace(/<(div|span)([^>]*id="article-author"[^>]*)>[^<]*<\/\1>/i, '<$1$2>' + escapeHtml(authorName) + '</$1>');
    html = html.replace(/<span([^>]*id="article-date"[^>]*)>[^<]*<\/span>/i, '<span$1>' + escapeHtml(formatDate(post.created_at)) + '</span>');
    html = html.replace(/<span([^>]*id="article-read-time"[^>]*)>[^<]*<\/span>/i, '<span$1>' + readMinutes + ' min read</span>');
    html = html.replace(/<img([^>]*id="article-image"[^>]*)>/i, '<img id="article-image" class="article-featured-image" src="' + escapeHtml(imgUrl) + '" alt="' + escapeHtml(title) + '" loading="eager">');

    const serviceCtaHtml =
      '<div class="ssr-service-hub-cta" style="margin:36px 0;padding:20px 24px;border:2px solid #000;border-radius:10px;background:#f9f9f9;">' +
      '<p style="margin:0 0 10px 0;font-weight:700;color:#000;">Need exterior cleaning in Miami-Dade, Broward, or Palm Beach County?</p>' +
      '<p style="margin:0;color:#333;"><a href="' + escapeHtml(serviceHub.url) + '" style="color:#000;text-decoration:underline;font-weight:600;">' + escapeHtml(serviceHub.label) + ' &rarr;</a> &nbsp;|&nbsp; <a href="/contact" style="color:#000;text-decoration:underline;">Request a Free Quote</a></p>' +
      '</div>';

    html = replaceInnerById(html, 'article-description', cleanBody + serviceCtaHtml);

    if (relatedRows.length > 0) {
      // Same markup js/blog-detail.js builds, so the template's .read-next-card styles apply.
      const cardsHtml = relatedRows.map(r => {
        const rt = cleanTitle(r.title);
        return '<a href="/blog/' + encodeURIComponent(r.url_slug) + '" class="read-next-card">' +
          '<img src="' + escapeHtml(resolveImageUrl(r)) + '" alt="' + escapeHtml(rt) + '" class="read-next-card-image" loading="lazy">' +
          '<div class="read-next-card-content">' +
            '<div class="read-next-card-title">' + escapeHtml(rt) + '</div>' +
            '<div class="read-next-card-date">' + escapeHtml(formatDate(r.created_at)) + '</div>' +
          '</div>' +
        '</a>';
      }).join('');
      html = html.replace(/<(div|section)([^>]*id="read-next-container"[^>]*)style="display:\s*none;?"/i, '<$1$2style="display: block;"');
      html = replaceInnerById(html, 'read-next-grid', cardsHtml);
    }

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    return res.status(200).send(html);
  } catch (error) {
    console.error('SSR blog render error:', error);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(200).send(getTemplate());
  }
};
