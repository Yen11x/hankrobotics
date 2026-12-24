// =============================================================================
// HANK ROBOTICS NEWS PAGE - DATA & FUNCTIONALITY
// VERSION: 1.5 (with Cache-Busting & Improved Debugging)
// =============================================================================
console.log('--- blog.js loaded (v1.5) ---');
// This file handles loading and displaying news articles.
// It works with sample data by default and can connect to Supabase.
// =============================================================================

// Initialize the blog page
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeBlogPage);
} else {
  initializeBlogPage();
}

async function initializeBlogPage() {
  if (window.__SSR_BLOG_INDEX__) return;
  try {
    // Initialize Webflow for navbar interaction
    if (window.Webflow) {
      window.Webflow.ready();
    }
    
    // Show skeleton loading state immediately
    showSkeletons();
    
    // Load blog posts from Supabase
    const supabaseData = await loadBlog();
    
    console.log('loadBlog result:', supabaseData);
    
    if (supabaseData && supabaseData.length > 0) {
      console.log('Displaying blog with Supabase data');
      displayBlog(supabaseData);
    } else {
      console.log('No blog posts found in Supabase or API failed');
      const container = document.getElementById('news-container');
      const featuredSection = document.getElementById('featured-section');
      
      if (container) {
        let errorMessage = 'No blog posts available yet. Check back soon!';
        if (supabaseData === null) {
          errorMessage = 'The blog service is currently warming up or unavailable. Please try refreshing in a few seconds.';
        }
        
        container.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; padding: 60px 20px; font-size: 18px; color: #666;">
          ${errorMessage}
        </div>`;
      }
      
      if (featuredSection) {
        featuredSection.style.display = 'none';
      }
    }
  } catch (error) {
    console.error('Error loading blog posts:', error);
  }
}

async function loadBlog() {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 45000); // 45 seconds to handle cold starts
    
    const response = await fetch('/api/blogs/list', {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json'
      },
      signal: controller.signal
    });
    
    clearTimeout(timeoutId);
    
    if (response.ok) {
      const data = await response.json();
      console.log('--- BLOG DEBUG ---');
      console.log('Raw API data:', data);
      if (data.posts) {
        console.log('Total blogs from API:', data.posts.length);
        data.posts.forEach(p => console.log(`- Post: "${p.title}" | Slug: "${p.url_slug}"`));
      } else {
        console.warn('API returned success but data.posts is missing!');
      }
      
      // Filter out only clearly marked test/sample posts
      const filteredPosts = data.posts.filter(item => {
        const title = (item.title || '').toLowerCase();
        const slug = (item.url_slug || '').toLowerCase();
        
        // Only filter if it's clearly a placeholder
        if (title.includes('sample blog') || title.includes('test post')) return false;
        if (slug.includes('sample-blog') || slug.includes('test-post')) return false;
        
        return true;
      });
      
      console.log('Filtered blogs to show:', filteredPosts.length);
      console.log('--- END DEBUG ---');
      
      return filteredPosts.map(item => ({
        ...item,
        featured: false
      }));
    } else {
      const errorText = await response.text();
      console.log('API error:', response.status, errorText);
    }
  } catch (error) {
    console.log('Error loading blog posts:', error.message);
  }
  
  return null;
}

// Display blog posts
function displayBlog(blogArray) {
  const container = document.getElementById('news-container');
  
  if (!container) {
    console.error('Blog container not found');
    return;
  }
  
  if (!blogArray || blogArray.length === 0) {
    container.innerHTML = '<div style="grid-column: 1 / -1; text-align: center; padding: 60px 20px; font-size: 18px; color: #666;">No blog posts available yet. Check back soon!</div>';
    return;
  }
  
  // Clear container
  container.innerHTML = '';
  
  // The first post is used for the featured section
  const featuredPost = blogArray[0];
  updateFeaturedSection(featuredPost);
  
  // Display the rest of the blog cards (skipping the first one)
  const remainingPosts = blogArray.slice(1);
  console.log(`Displaying ${remainingPosts.length} posts in grid`);
  
  if (remainingPosts.length > 0) {
    remainingPosts.forEach((article, index) => {
      console.log(`Creating card ${index + 1}: "${article.title}"`);
      const card = createBlogCard(article);
      container.appendChild(card);
    });
  } else {
    // If only one post exists, we might want to show a message or just leave the grid empty
    console.log('Only one post exists (featured), grid will be empty');
  }
  
  // Handle responsive grid
  updateGridLayout();
  window.addEventListener('resize', updateGridLayout);
}

// Create a blog card element
function createBlogCard(article) {
  const card = document.createElement('a');
  const postUrl = `/blog/${article.url_slug}`;
  card.href = postUrl;
  card.style.cssText = `
    background: white;
    border-radius: 12px;
    overflow: hidden;
    transition: all 0.3s ease;
    text-decoration: none;
    box-shadow: 0 2px 8px rgba(0,0,0,0.1);
    display: flex;
    flex-direction: column;
    color: inherit;
  `;
  
  // Image container with 4:5 aspect ratio (shorter than 9:16)
  const imageContainer = document.createElement('div');
  imageContainer.style.cssText = `
    width: 100%;
    aspect-ratio: 4 / 5;
    overflow: hidden;
    background-color: #f0f0f0;
  `;
  
  // Image
  const image = document.createElement('img');
  // Use thumbnail_url if available, otherwise fallback to image_url
  image.src = article.thumbnail_url || article.image_url || article.image || 'images/Noise.png';
  image.alt = article.title;
  image.style.cssText = 'width: 100%; height: 100%; object-fit: cover; display: block;';
  image.onerror = function() { this.src = 'images/Noise.png'; };
  
  imageContainer.appendChild(image);
  
  // Content wrapper
  const content = document.createElement('div');
  content.style.cssText = `
    padding: 16px;
    display: flex;
    flex-direction: column;
    text-align: left;
  `;
  
  // Date badge
  const dateBadge = document.createElement('div');
  dateBadge.style.cssText = `
    display: inline-flex;
    background-color: #ffff00;
    color: #000;
    padding: 4px 12px;
    border-radius: 4px;
    font-size: 11px;
    font-weight: 600;
    margin-bottom: 8px;
    width: fit-content;
  `;
  dateBadge.textContent = formatDate(article.created_at || article.date);
  
  // Title
  const title = document.createElement('h3');
  title.style.cssText = `
    font-size: 16px;
    font-weight: 700;
    color: #000;
    margin: 0 0 8px 0;
    line-height: 1.3;
    text-align: left;
  `;
  title.textContent = article.title;
  
  // Description (truncated to 150 characters)
  const description = document.createElement('p');
  description.style.cssText = `
    font-size: 13px;
    color: #666;
    margin: 0 0 12px 0;
    line-height: 1.4;
    text-align: left;
    flex-grow: 1;
  `;
  const truncatedDesc = truncateText(article.description, 150);
  description.textContent = truncatedDesc;
  
  // Author (if available)
  let authorElement = null;
  if (article.author) {
    authorElement = document.createElement('div');
    authorElement.style.cssText = `
      font-size: 12px;
      color: #999;
      margin: 0 0 8px 0;
      text-align: left;
      font-weight: 500;
    `;
    authorElement.textContent = `By ${article.author}`;
  }
  
  // Read more link
  const readMore = document.createElement('div');
  readMore.style.cssText = `
    display: flex;
    align-items: center;
    justify-content: flex-start;
    gap: 8px;
    color: #000;
    font-weight: 600;
    font-size: 13px;
    text-decoration: none;
  `;
  readMore.innerHTML = 'Read more <span style="font-size: 14px;">→</span>';
  
  // Assemble card
  content.appendChild(dateBadge);
  content.appendChild(title);
  content.appendChild(description);
  if (authorElement) {
    content.appendChild(authorElement);
  }
  content.appendChild(readMore);
  
  card.appendChild(imageContainer);
  card.appendChild(content);
  
  // Hover effect
  card.addEventListener('mouseenter', function() {
    this.style.transform = 'translateY(-8px)';
    this.style.boxShadow = '0 12px 24px rgba(0,0,0,0.15)';
  });
  card.addEventListener('mouseleave', function() {
    this.style.transform = 'translateY(0)';
    this.style.boxShadow = '0 2px 8px rgba(0,0,0,0.1)';
  });

  return card;
}

// Update featured section with the first blog post
function updateFeaturedSection(article) {
  const titleElement = document.getElementById('featured-title');
  const imageElement = document.getElementById('featured-image');
  const ctaButton = document.querySelector('.section-featured-hero .cta-button');
  const featuredSection = document.getElementById('featured-section');
  const postUrl = `/blog/${article.url_slug}`;
  
  if (titleElement) {
    titleElement.textContent = article.title;
    titleElement.style.textAlign = 'left';
    // Wrap title in a link for SEO
    titleElement.style.cursor = 'pointer';
    titleElement.onclick = () => window.location.href = postUrl;
    
    // Better for SEO: check if parent is already a link, if not, we can't easily wrap without breaking layouts
    // but we can at least make sure it's accessible.
  }
  if (imageElement) {
    imageElement.src = article.image_url || 'images/Noise.png';
    imageElement.onerror = function() { this.src = 'images/Noise.png'; };
    imageElement.style.cursor = 'pointer';
    imageElement.onclick = () => window.location.href = postUrl;
  }

  // Update CTA button to link to blog post detail page
  if (ctaButton) {
    ctaButton.href = postUrl;
    ctaButton.style.cursor = 'pointer';
  }

  // Show featured section once data is loaded
  if (featuredSection) {
    featuredSection.style.display = 'block';
    // Force grid layout again in case of overrides
    const grid = featuredSection.querySelector('.featured-grid');
    if (grid) {
      grid.style.display = 'grid';
      grid.style.gridTemplateColumns = '1.3fr 0.7fr';
    }
  }
}

// Format date
function formatDate(dateString) {
  if (!dateString) return 'Today';
  
  try {
    const date = new Date(dateString);
    const options = { year: 'numeric', month: 'short', day: 'numeric' };
    return date.toLocaleDateString('en-US', options);
  } catch (e) {
    return dateString;
  }
}

// Show skeleton loading state
function showSkeletons() {
  const container = document.getElementById('news-container');
  if (!container) return;
  
  // Clear container
  container.innerHTML = '';
  
  // Create 6 skeleton cards
  for (let i = 0; i < 6; i++) {
    const skeleton = document.createElement('div');
    skeleton.className = 'blog-skeleton';
    skeleton.style.cssText = `
      background: #f6f7f8;
      background: linear-gradient(to right, #f6f7f8 0%, #edeef1 20%, #f6f7f8 40%, #f6f7f8 100%);
      background-size: 800px 104px;
      height: 380px;
      border-radius: 12px;
      animation: skeleton-shimmer 1.5s infinite linear;
      box-shadow: 0 2px 8px rgba(0,0,0,0.1);
    `;
    container.appendChild(skeleton);
  }
  
  // Add shimmer animation if not already present
  if (!document.getElementById('skeleton-styles')) {
    const style = document.createElement('style');
    style.id = 'skeleton-styles';
    style.textContent = `
      @keyframes skeleton-shimmer {
        0% { background-position: -468px 0; }
        100% { background-position: 468px 0; }
      }
    `;
    document.head.appendChild(style);
  }
}

// Update grid layout for responsive design
function updateGridLayout() {
  const container = document.getElementById('news-container');
  if (!container) return;
  
  const width = window.innerWidth;
  
  if (width < 768) {
    // Mobile: 1 column
    container.style.gridTemplateColumns = '1fr';
  } else if (width < 1024) {
    // Tablet: 2 columns
    container.style.gridTemplateColumns = 'repeat(2, 1fr)';
  } else {
    // Desktop: 3 columns
    container.style.gridTemplateColumns = 'repeat(3, 1fr)';
  }
}

// Truncate text to specified length
function truncateText(text, maxLength) {
  if (!text) return '';
  if (text.length <= maxLength) return text;
  
  // Truncate and add ellipsis
  return text.substring(0, maxLength).trim() + '...';
}

// Navigate to blog post detail page
function navigateToBlogPost(article) {
  const postUrl = `/blog/${article.url_slug}`;
  window.location.href = postUrl;
}