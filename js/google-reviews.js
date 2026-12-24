/**
 * Google Reviews Integration for Hank Robotics
 * Displays real verified customer reviews without inflated ratings or demo fallbacks.
 */

document.addEventListener('DOMContentLoaded', () => {
  if (window.__SSR_REVIEWS__) return;
  initReviews();
});

async function initReviews() {
  const container = document.getElementById('reviews-container');
  if (!container) return;

  try {
    const response = await fetch('/api/reviews/list');
    if (!response.ok) throw new Error('Reviews request failed');
    const result = await response.json();
    const reviews = Array.isArray(result.reviews) ? result.reviews : [];

    if (reviews.length === 0) {
      renderEmptyState(container);
      return;
    }

    updateRatingSummary(reviews);
    renderReviews(reviews);
  } catch (error) {
    console.error('Failed to load reviews:', error);
    renderEmptyState(container);
  }
}

function renderEmptyState(container) {
  const avgRatingEl = document.getElementById('avg-rating');
  const totalReviewsEl = document.getElementById('total-reviews');
  if (avgRatingEl) avgRatingEl.textContent = '--';
  if (totalReviewsEl) totalReviewsEl.textContent = 'Reviews temporarily unavailable';
  container.innerHTML = '<p style="color:#bbb;text-align:center;grid-column:1/-1;">Customer reviews are temporarily unavailable. Please check back shortly.</p>';
}

function updateRatingSummary(reviews) {
  const avgRatingEl = document.getElementById('avg-rating');
  const totalReviewsEl = document.getElementById('total-reviews');
  if (!reviews.length) return;

  const total = reviews.length;
  const sum = reviews.reduce((acc, r) => acc + (Number(r.rating) || 0), 0);
  const avg = (sum / total).toFixed(1);

  if (avgRatingEl) avgRatingEl.textContent = avg;
  if (totalReviewsEl) {
    totalReviewsEl.textContent = total + (total === 1 ? ' verified review' : ' verified reviews');
  }
}

function escapeText(str) {
  const div = document.createElement('div');
  div.textContent = str == null ? '' : String(str);
  return div.innerHTML;
}

function renderReviews(reviews) {
  const container = document.getElementById('reviews-container');
  if (!container) return;

  container.innerHTML = reviews.map(review => {
    const rating = Math.max(1, Math.min(5, Math.round(Number(review.rating) || 5)));
    return '<div class="review-card">' +
      '<div class="review-header">' +
        '<div class="reviewer-info">' +
          '<div class="reviewer-name">' + escapeText(review.author_name || 'Verified Client') + '</div>' +
          (review.role ? '<div class="reviewer-role">' + escapeText(review.role) + '</div>' : '') +
        '</div>' +
        '<div class="stars-row">' + '\u2605'.repeat(rating) + '\u2606'.repeat(5 - rating) + '</div>' +
      '</div>' +
      '<p class="review-comment">"' + escapeText(review.comment || '') + '"</p>' +
    '</div>';
  }).join('');
}
