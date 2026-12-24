const fs = require('fs');
const path = require('path');
const { query } = require('./lib/db');
const { escapeHtml } = require('./lib/blogSanitize');

let cachedReviewsHtml = null;
function getReviewsTemplate() {
  if (!cachedReviewsHtml) {
    cachedReviewsHtml = fs.readFileSync(path.join(__dirname, '_templates', 'reviews.html'), 'utf8');
  }
  return cachedReviewsHtml;
}

module.exports = async (req, res) => {
  try {
    const { rows: reviews } = await query('SELECT name AS author_name, role, rating, text AS comment, created_at FROM reviews ORDER BY created_at DESC');

    let html = getReviewsTemplate();
    if (reviews.length > 0) {
      const sum = reviews.reduce((acc, r) => acc + (Number(r.rating) || 0), 0);
      const avg = (sum / reviews.length).toFixed(1);
      html = html.replace(/(<span[^>]*id="avg-rating"[^>]*>)[^<]*(<\/span>)/i, '$1' + escapeHtml(avg) + '$2');
      html = html.replace(/(<[^>]*id="total-reviews"[^>]*>)[^<]*(<\/[^>]+>)/i, '$1' + reviews.length + ' verified reviews$2');

      const cardsHtml = reviews.map(r => {
        const rating = Math.max(1, Math.min(5, Math.round(Number(r.rating) || 5)));
        const stars = '\u2605'.repeat(rating) + '\u2606'.repeat(5 - rating);
        return '<div class="review-card">' +
          '<div class="review-header">' +
            '<div class="reviewer-info">' +
              '<div class="reviewer-name">' + escapeHtml(r.author_name || 'Verified Client') + '</div>' +
              (r.role ? '<div class="reviewer-role">' + escapeHtml(r.role) + '</div>' : '') +
            '</div>' +
            '<div class="stars-row">' + stars + '</div>' +
          '</div>' +
          '<p class="review-comment">"' + escapeHtml(r.comment || '') + '"</p>' +
        '</div>';
      }).join('');

      html = html.replace(/<div([^>]*id="reviews-container"[^>]*)>[\s\S]*?<\/div>/i, '<div$1>' + cardsHtml + '</div>');
    } else {
      html = html.replace(/(<span[^>]*id="avg-rating"[^>]*>)[^<]*(<\/span>)/i, '$1--$2');
    }
    html = html.replace(/<\/head>/i, '  <script>window.__SSR_REVIEWS__ = true;</script>\n</head>');

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    return res.status(200).send(html);
  } catch (error) {
    console.error('SSR reviews render error:', error);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(200).send(getReviewsTemplate());
  }
};
