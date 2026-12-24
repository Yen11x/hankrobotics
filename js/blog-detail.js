// =============================================================================
// BLOG DETAIL PAGE - Load Article by Slug from URL or ID from Query Param
// VERSION: 1.3
// =============================================================================
console.log('--- blog-detail.js loaded (v1.3) ---');



// Initialize Webflow on page load
if (window.Webflow) {
  window.Webflow.ready();
}

// Initialize on page load
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeDetailPage);
} else {
  initializeDetailPage();
}

// Listen for hash changes (when clicking read next articles)
window.addEventListener('hashchange', initializeDetailPage);

async function initializeDetailPage() {
  if (window.__SSR_BLOG_POST__ && !window.location.hash) {
    // Server already rendered the article (see api/blog-render.js); only wire up share links.
    if (typeof window.__SSR_BLOG_POST__ === 'object') setupShareButtons(window.__SSR_BLOG_POST__);
    return;
  }
  try {
    let articleIdentifier = null;
    let searchType = 'id';

    // PRIORITY 1: Check URL pathname for /blog/:slug format (clean URLs)
    const pathname = window.location.pathname;
    if (pathname.startsWith('/blog/')) {
      const slugFromPath = pathname.substring(6); // Remove '/blog/' prefix
      if (slugFromPath && slugFromPath !== 'blog') {
        articleIdentifier = decodeURIComponent(slugFromPath);
        searchType = 'slug';
      }
    }

    // PRIORITY 2: Check URL query parameters for slug or id
    if (!articleIdentifier) {
      const urlParams = new URLSearchParams(window.location.search);
      articleIdentifier = urlParams.get('slug') || urlParams.get('id');
      searchType = urlParams.get('slug') ? 'slug' : 'id';
    }

    // PRIORITY 3: Check URL hash (#123 or #uuid or #slug)
    if (!articleIdentifier) {
      const hash = window.location.hash.substring(1);
      if (hash) {
        articleIdentifier = decodeURIComponent(hash);
        // Detect if it's numeric ID, UUID, or slug
        if (/^\d+$/.test(hash)) {
          searchType = 'id';
        } else if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(hash)) {
          searchType = 'id';
        } else {
          searchType = 'slug';
        }
      }
    }

    console.log('Article Identifier:', articleIdentifier, 'Search Type:', searchType);
    console.log('Current URL:', window.location.href);
    console.log('Current pathname:', window.location.pathname);

    if (!articleIdentifier) {
      console.log('No article identifier found');
      showErrorState();
      return;
    }

    // Load article from Supabase
    const article = await loadArticle(articleIdentifier, searchType);

    console.log('Article loaded:', article);

    if (!article) {
      console.log('Article not found');
      showErrorState();
      return;
    }

    // Display the article
    displayArticle(article);
  } catch (error) {
    console.error('Error loading article:', error);
    console.error('Error stack:', error.stack);
    showErrorState();
  }
}

async function loadArticle(articleIdentifier, searchType = 'slug') {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20000); // 20 seconds
    
    const queryParam = searchType === 'slug' ? 'slug' : 'id';
    const url = `/api/blogs/get?${queryParam}=${encodeURIComponent(articleIdentifier)}&t=${new Date().getTime()}`;
    
    console.log('Fetching from API:', url);
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-cache'
      },
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    console.log('API response status:', response.status);

    if (response.ok) {
      const data = await response.json();
      console.log('API response data:', data);
      
      if (data && data.post) {
        console.log('Article found');
        return data.post;
      }
    } else {
      const errorData = await response.json();
      console.log('API error:', response.status, errorData);
    }
  } catch (error) {
    console.log('Error loading article:', error.message);
  }

  return null;
}

// Get sample blog data (deprecated)
function getSampleBlog() {
  return [];
}
// Display article on the page
function displayArticle(article) {
  try {
    console.log('displayArticle called with:', article);
    
    // Hide loading, show content
    const loadingState = document.getElementById('loading-state');
    const articleContent = document.getElementById('article-content');
    
    if (!loadingState) {
      console.warn('loading-state element not found');
    }
    if (!articleContent) {
      console.warn('article-content element not found');
    }
    
    if (loadingState) loadingState.style.display = 'none';
    if (articleContent) articleContent.style.display = 'block';

    // Allow indexing and ensure canonical is correct now that we have data
    const robotsEl = document.getElementById('page-robots');
    if (robotsEl) robotsEl.setAttribute('content', 'index, follow');
    
    const canonicalEl = document.getElementById('canonical-link');
    if (canonicalEl && article.url_slug) {
      canonicalEl.setAttribute('href', `https://www.hankrobotics.com/blog/${article.url_slug}`);
    }

    // Update page title and meta
    const title = article.title || 'Blog Post';
    const excerpt = article.description || 'Latest from Hank Robotics';
    
    const pageTitle = document.getElementById('page-title');
    const pageDesc = document.getElementById('page-description');
    if (pageTitle) pageTitle.textContent = `${title} | Hank Robotics`;
    if (pageDesc) pageDesc.setAttribute('content', excerpt.substring(0, 160));

    // Populate article header
    const categoryEl = document.getElementById('article-category');
    const dateEl = document.getElementById('article-date');
    const titleEl = document.getElementById('article-title');
    const excerptEl = document.getElementById('article-excerpt');
    
    if (categoryEl) categoryEl.textContent = article.category || 'Blog';
    if (dateEl) dateEl.textContent = formatDate(article.created_at);
    if (titleEl) titleEl.textContent = title;
    if (excerptEl) excerptEl.textContent = excerpt;
    
    // Populate author (from database or use default)
    const authorElement = document.getElementById('article-author');
    if (authorElement) {
      authorElement.textContent = article.author || 'Hank Robotics';
    }

    // Populate image
    const imageElement = document.getElementById('article-image');
    if (imageElement) {
      imageElement.src = article.image_url || 'images/Noise.png';
      imageElement.alt = title;
      imageElement.onerror = function() { 
        this.src = 'images/Noise.png'; 
      };
    }

    // Populate article body - use content field if available, fallback to description
    const descriptionElement = document.getElementById('article-description');
    if (descriptionElement) {
      let formattedContent = article.content || article.description || '';
      
      console.log('Raw content length:', formattedContent.length);
      
      // Check if content contains HTML tags - if so, use it as-is; otherwise parse markdown
      const isHtmlContent = /<[a-z][\s\S]*>/i.test(formattedContent);
      
      if (!isHtmlContent) {
        // Parse markdown-like content only if not already HTML
        formattedContent = parseMarkdownContent(formattedContent);
      }
      
      console.log('Formatted content length:', formattedContent.length);
      console.log('First 200 chars:', formattedContent.substring(0, 200));
      
      descriptionElement.innerHTML = formattedContent;
    }
    
    // Calculate and display read time based on content field if available, otherwise description
    const contentForReadTime = article.content || article.description || '';
    const wordCount = contentForReadTime.split(/\s+/).length;
    const readTime = Math.ceil(wordCount / 200);
    
    const readTimeEl = document.getElementById('article-read-time');
    if (readTimeEl) readTimeEl.textContent = `${Math.max(1, readTime)} min read`;

    // Setup share buttons
    setupShareButtons(article);

    // Load and display related posts
    displayRelatedPosts(article);
    
    // Reinitialize Webflow components (for navbar and other interactive elements)
    if (window.Webflow) {
      window.Webflow.destroy();
      window.Webflow.ready();
    }
    
    console.log('Article display completed successfully');
  } catch (error) {
    console.error('Error in displayArticle:', error);
    showErrorState();
  }
}

// Parse markdown-like content to HTML
function parseMarkdownContent(content) {
  if (!content) return '';
  
  let lines = content.split('\n');
  let html = '';
  let listType = null;
  let listItems = [];
  
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    let nextLine = i + 1 < lines.length ? lines[i + 1] : '';
    
    // Skip empty lines unless between content
    if (!line.trim()) {
      if (listType) {
        html += closeList(listType, listItems);
        listType = null;
        listItems = [];
      }
      continue;
    }
    
    // Horizontal dividers
    if (line.trim().match(/^-{4,}$/)) {
      if (listType) {
        html += closeList(listType, listItems);
        listType = null;
        listItems = [];
      }
      html += '<hr class="article-divider-line">';
      i++; // Skip next line if it's part of the divider pattern
      continue;
    }
    
    // Headings (## or ### or text followed by ---)
    if (line.trim().startsWith('## ')) {
      if (listType) {
        html += closeList(listType, listItems);
        listType = null;
        listItems = [];
      }
      const heading = line.trim().substring(3);
      html += `<h2>${escapeHtml(heading)}</h2>`;
      continue;
    }
    
    if (line.trim().startsWith('### ')) {
      if (listType) {
        html += closeList(listType, listItems);
        listType = null;
        listItems = [];
      }
      const heading = line.trim().substring(4);
      html += `<h3>${escapeHtml(heading)}</h3>`;
      continue;
    }
    
    // Check if next line is a markdown-style heading underline
    if (nextLine.trim().match(/^-{4,}$/)) {
      if (listType) {
        html += closeList(listType, listItems);
        listType = null;
        listItems = [];
      }
      html += `<h2>${escapeHtml(line.trim())}</h2>`;
      i++; // Skip the divider line
      continue;
    }
    
    // Blockquotes
    if (line.trim().startsWith('> ')) {
      if (listType) {
        html += closeList(listType, listItems);
        listType = null;
        listItems = [];
      }
      const quote = line.trim().substring(2);
      html += `<blockquote>${escapeHtml(quote)}</blockquote>`;
      continue;
    }
    
    // Bullet lists
    if (line.trim().match(/^[\*\-]\s+/)) {
      const itemText = line.trim().replace(/^[\*\-]\s+/, '').trim();
      
      if (listType !== 'ul') {
        if (listType) {
          html += closeList(listType, listItems);
          listItems = [];
        }
        listType = 'ul';
      }
      
      listItems.push(formatInlineContent(itemText));
      continue;
    }
    
    // Numbered lists
    if (line.trim().match(/^\d+\.\s+/)) {
      const itemText = line.trim().replace(/^\d+\.\s+/, '').trim();
      
      if (listType !== 'ol') {
        if (listType) {
          html += closeList(listType, listItems);
          listItems = [];
        }
        listType = 'ol';
      }
      
      listItems.push(formatInlineContent(itemText));
      continue;
    }
    
    // Regular paragraphs
    if (listType) {
      html += closeList(listType, listItems);
      listType = null;
      listItems = [];
    }
    
    html += `<p>${formatInlineContent(line.trim())}</p>`;
  }
  
  // Close any open list
  if (listType) {
    html += closeList(listType, listItems);
  }
  
  return html;
}

// Close a list (ul or ol)
function closeList(listType, items) {
  if (!items.length) return '';
  
  const tag = listType === 'ul' ? 'ul' : 'ol';
  const itemsHtml = items.map(item => `<li>${item}</li>`).join('');
  return `<${tag}>${itemsHtml}</${tag}>`;
}

// Format inline content (bold, italic, links)
function formatInlineContent(text) {
  // Handle markdown patterns BEFORE escaping HTML
  
  // Bold with ** (must be before italic)
  text = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/__(.*?)__/g, '<strong>$1</strong>');
  
  // Italic with * or _ (single wrapping)
  text = text.replace(/([^*])\*([^*]+?)\*([^*])/g, '$1<em>$2</em>$3');
  text = text.replace(/([^_])_([^_]+?)_([^_])/g, '$1<em>$2</em>$3');
  
  // Links [text](url) - handle before escaping
  const linkRegex = /\[(.*?)\]\((.*?)\)/g;
  const links = [];
  text = text.replace(linkRegex, (match, linkText, url) => {
    const placeholder = `__LINK_PLACEHOLDER_${links.length}__`;
    links.push(`<a href="${escapeHtmlAttr(url)}" target="_blank">${escapeHtml(linkText)}</a>`);
    return placeholder;
  });
  
  // Now escape HTML for remaining text
  text = escapeHtml(text);
  
  // Restore strong tags (they were added before escaping)
  text = text.replace(/&lt;strong&gt;/g, '<strong>');
  text = text.replace(/&lt;\/strong&gt;/g, '</strong>');
  
  // Restore em tags
  text = text.replace(/&lt;em&gt;/g, '<em>');
  text = text.replace(/&lt;\/em&gt;/g, '</em>');
  
  // Restore links
  links.forEach((link, index) => {
    text = text.replace(`__LINK_PLACEHOLDER_${index}__`, link);
  });
  
  return text;
}

// Setup share buttons with article URL
function setupShareButtons(article) {
  const currentUrl = window.location.href;
  const title = article.title;
  
  // Twitter
  const twitterUrl = `https://twitter.com/intent/tweet?url=${encodeURIComponent(currentUrl)}&text=${encodeURIComponent(title)}`;
  document.getElementById('share-twitter').href = twitterUrl;

  // LinkedIn
  const linkedinUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(currentUrl)}`;
  document.getElementById('share-linkedin').href = linkedinUrl;

  // Email
  const emailUrl = `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`Check out this article: ${currentUrl}`)}`;
  document.getElementById('share-email').href = emailUrl;
}

// Display related posts in "Read Next" section
async function displayRelatedPosts(currentArticle) {
  try {
    // Fetch published blogs from Supabase
    const relatedPosts = await fetchPublishedBlogs(currentArticle.id);

    if (relatedPosts.length === 0) {
      return;
    }

    // Populate the read next grid
    const readNextGrid = document.getElementById('read-next-grid');
    readNextGrid.innerHTML = '';

    relatedPosts.forEach(post => {
      const postUrl = `/blog/${post.url_slug}`;
      const cardHtml = `
        <a href="${postUrl}" class="read-next-card">
          <img src="${post.image_url || 'images/Noise.png'}" alt="${escapeHtml(post.title)}" class="read-next-card-image" onerror="this.src='images/Noise.png'">
          <div class="read-next-card-content">
            <div class="read-next-card-title">${escapeHtml(post.title)}</div>
            <div class="read-next-card-date">${formatDate(post.created_at)}</div>
          </div>
        </a>
      `;
      readNextGrid.innerHTML += cardHtml;
    });

    // Show the read next section
    document.getElementById('read-next-container').style.display = 'block';
  } catch (error) {
    console.error('Error displaying related posts:', error);
  }
}

// Fetch published blogs from Supabase
async function fetchPublishedBlogs(currentArticleId, limit = 3) {
  try {
    const url = `/api/blogs/list?t=${new Date().getTime()}`;
    
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json'
      },
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (response.ok) {
      const data = await response.json();
      const posts = data.posts || [];
      
      // Filter out current article and return only the limit
      const relatedPosts = posts
        .filter(post => post.id !== currentArticleId)
        .slice(0, limit);
      
      return relatedPosts;
    }
  } catch (error) {
    console.log('Error fetching published blogs:', error.message);
  }
  
  return [];
}

// Show error state
function showErrorState() {
  document.getElementById('loading-state').style.display = 'none';
  document.getElementById('error-state').style.display = 'block';
}

// Format date helper
function formatDate(dateString) {
  if (!dateString) return 'Today';
  
  try {
    const date = new Date(dateString);
    const options = { year: 'numeric', month: 'long', day: 'numeric' };
    return date.toLocaleDateString('en-US', options);
  } catch (e) {
    return dateString;
  }
}

// Escape HTML for security
function escapeHtml(text) {
  const map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  };
  return text.replace(/[&<>"']/g, m => map[m]);
}

// Escape HTML attributes (for URLs in href, etc.)
function escapeHtmlAttr(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}