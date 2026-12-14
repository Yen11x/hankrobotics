let currentUUID = null;

// Builds request headers including the admin bearer token for protected endpoints.
function authHeaders(extra) {
  const uuid = currentUUID || localStorage.getItem('admin_uuid') || '';
  return Object.assign(
    { 'Content-Type': 'application/json' },
    uuid ? { 'Authorization': 'Bearer ' + uuid } : {},
    extra || {}
  );
}

function generateSlug(title) {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

document.addEventListener('DOMContentLoaded', async () => {
  console.log('Admin JS Initializing...');
  try {
    const dateInput = document.getElementById('blog-date');
    if (dateInput) {
      dateInput.valueAsDate = new Date();
    }
    
    const imageFileInput = document.getElementById('blog-image-file');
    if (imageFileInput) {
      imageFileInput.addEventListener('change', handleImagePreview);
    }
    
    const imageSourceRadios = document.querySelectorAll('input[name="image-source"]');
    imageSourceRadios.forEach(radio => {
      radio.addEventListener('change', handleImageSourceChange);
    });

    // Review Image Preview and Source Toggle
    const reviewImageFileInput = document.getElementById('review-avatar-file');
    if (reviewImageFileInput) {
      reviewImageFileInput.addEventListener('change', handleReviewImagePreview);
    }
    
    const reviewImageSourceRadios = document.querySelectorAll('input[name="review-image-source"]');
    reviewImageSourceRadios.forEach(radio => {
      radio.addEventListener('change', handleReviewImageSourceChange);
    });

    // Initialize navigation switching (once)
    const navBlogs = document.getElementById('nav-blogs');
    const navReviews = document.getElementById('nav-reviews');
    const blogSection = document.getElementById('blog-management-section');
    const reviewSection = document.getElementById('review-management-section');

    if (navBlogs && navReviews) {
      navBlogs.addEventListener('click', (e) => {
        e.preventDefault();
        navBlogs.classList.add('active');
        navReviews.classList.remove('active');
        if (blogSection) blogSection.style.display = 'block';
        if (reviewSection) reviewSection.style.display = 'none';
        loadBlogList();
      });

      navReviews.addEventListener('click', (e) => {
        e.preventDefault();
        navReviews.classList.add('active');
        navBlogs.classList.remove('active');
        if (blogSection) blogSection.style.display = 'none';
        if (reviewSection) reviewSection.style.display = 'block';
        loadReviewList();
      });

      // Check hash for initial section
      if (window.location.hash === '#reviews') {
        navReviews.click();
      }
    }

    const savedUUID = localStorage.getItem('admin_uuid');
    if (savedUUID && await validateUUID(savedUUID)) {
      currentUUID = savedUUID;
      showAdminPanel();
    } else {
      localStorage.removeItem('admin_uuid');
      showAuthSection();
    }
  } catch (error) {
    console.error('Error initializing:', error);
    showMessage('Failed to initialize admin panel.', 'error');
  }
});

async function handleUUIDLogin() {
  console.log('Login attempt started...');
  const uuid = document.getElementById('admin-uuid')?.value?.trim()?.toLowerCase() || '';
  
  if (!uuid || uuid.length < 3) {
    showMessage('Please enter a valid UUID', 'error');
    return;
  }
  
  try {
    showMessage('Validating UUID...', 'loading');
    
    const isValid = await validateUUID(uuid);
    
    if (isValid) {
      currentUUID = uuid;
      localStorage.setItem('admin_uuid', uuid);
      showMessage('Access granted!', 'success');
      
      const authSection = document.getElementById('auth-section');
      if (authSection) authSection.style.display = 'none';
      
      showAdminPanel();
      
      const uuidEl = document.getElementById('admin-uuid');
      if (uuidEl) uuidEl.value = '';
    } else {
      showMessage('❌ Invalid UUID. Access denied.', 'error');
      const uuidEl = document.getElementById('admin-uuid');
      if (uuidEl) uuidEl.value = '';
    }
  } catch (error) {
    console.error('UUID validation error:', error);
    showMessage('Error validating UUID', 'error');
  }
}

async function validateUUID(uuid) {
  try {
    const response = await fetch('/api/auth/validate-uuid', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uuid: uuid.trim().toLowerCase() })
    });

    const text = await response.text();
    console.log('UUID Validation Response:', text);
    
    if (!response.ok) {
      console.error('API Error Status:', response.status);
      
      if (text.includes('VITE_SUPABASE_URL') || text.includes('SUPABASE_SERVICE_ROLE_KEY') || text.includes('environment variable is not set')) {
        showMessage('❌ Backend not configured. Supabase credentials missing in Vercel.', 'error');
        return false;
      }
      
      if (response.status === 404) {
        showMessage('❌ API endpoint not found. Ensure backend is running.', 'error');
        return false;
      }
    }

    try {
      const result = JSON.parse(text);
      if (result.error) {
        showMessage('❌ Server Error: ' + result.error, 'error');
        return false;
      }
      return result.valid === true;
    } catch (jsonError) {
      console.error('Invalid JSON response:', text);
      showMessage('❌ Server returned invalid data. Check console.', 'error');
      return false;
    }
  } catch (error) {
    console.error('UUID validation error:', error);
    showMessage('❌ Network error. Check your connection.', 'error');
    return false;
  }
}

function handleLogout() {
  currentUUID = null;
  localStorage.removeItem('admin_uuid');
  
  const panel = document.getElementById('admin-panel');
  if (panel) panel.style.display = 'none';
  
  const auth = document.getElementById('auth-section');
  if (auth) auth.style.display = 'block';
  resetForm();
  showMessage('Logged out successfully', 'success');
}

function showAdminPanel() {
  const panel = document.getElementById('admin-panel');
  const auth = document.getElementById('auth-section');
  const logout = document.getElementById('logout-btn');
  const userStatus = document.getElementById('user-status');

  if (panel) panel.style.display = 'block';
  if (auth) auth.style.display = 'none';
  if (logout) logout.style.display = 'block';
  if (userStatus) userStatus.textContent = `Human alive as: ${currentUUID}`;
  
  // Load data based on current page
  const pathname = window.location.pathname;
  if (pathname.includes('admin-contact-submissions')) {
    loadContactSubmissions();
  } else if (pathname.includes('admin-property-cleaning-tool-submissions')) {
    loadToolSubmissions();
  } else if (pathname.includes('admin-chat-leads')) {
    loadChatLeads();
  } else {
    // Default logic for admin.html
    const navReviews = document.getElementById('nav-reviews');
    if (navReviews && navReviews.classList.contains('active')) {
      loadReviewList();
    } else {
      loadBlogList();
    }
  }
}

/** Review Management Functions **/
async function handleAddReview() {
  const name = document.getElementById('review-name')?.value?.trim();
  const role = document.getElementById('review-role')?.value?.trim();
  const text = document.getElementById('review-text')?.value?.trim();
  const rating = document.getElementById('review-rating')?.value;
  const googleUrl = document.getElementById('review-google-url')?.value?.trim();
  
  const imageSourceChecked = document.querySelector('input[name="review-image-source"]:checked');
  const imageSource = imageSourceChecked ? imageSourceChecked.value : 'file';
  let avatarUrl = null;

  if (!name || !text || !rating) {
    showReviewMessage('Please fill in required fields', 'error');
    return;
  }

  try {
    if (imageSource === 'file') {
      const imageFileInput = document.getElementById('review-avatar-file');
      const imageFile = imageFileInput ? imageFileInput.files[0] : null;
      
      if (imageFile) {
        showReviewMessage('Uploading photo...', 'loading');
        avatarUrl = await uploadImageToSupabase(imageFile);
      }
    } else {
      avatarUrl = document.getElementById('review-avatar-url')?.value?.trim();
    }

    showReviewMessage('Saving review...', 'loading');
    const response = await fetch('/api/reviews/create', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ name, role, text, rating, google_url: googleUrl, avatar_url: avatarUrl })
    });

    if (response.ok) {
      showReviewMessage('✅ Review saved successfully!', 'success');
      resetReviewForm();
      loadReviewList();
    } else {
      throw new Error('Failed to save review');
    }
  } catch (error) {
    showReviewMessage('Error: ' + error.message, 'error');
  }
}

async function loadReviewList() {
  const container = document.getElementById('review-list');
  if (!container) return;

  try {
    const response = await fetch('/api/reviews/list');
    const result = await response.json();
    const reviews = result.reviews || [];

    if (reviews.length === 0) {
      container.innerHTML = '<p style="color: #999; text-align: center; padding: 20px;">No reviews added yet.</p>';
      return;
    }

    let html = `
      <table class="news-table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Rating</th>
            <th>Snippet</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
    `;

    reviews.forEach(review => {
      html += `
        <tr>
          <td><strong>${escapeHtml(review.name)}</strong><br><small>${escapeHtml(review.role || '')}</small></td>
          <td>${'★'.repeat(review.rating)}</td>
          <td><small>${escapeHtml(review.text.substring(0, 60))}...</small></td>
          <td>
            <button class="btn btn-small btn-small-danger" onclick="deleteReview('${review.id}')">Delete</button>
          </td>
        </tr>
      `;
    });

    html += '</tbody></table>';
    container.innerHTML = html;
  } catch (error) {
    container.innerHTML = '<p style="color: #ff4444;">Error loading reviews</p>';
  }
}

async function deleteReview(id) {
  if (!confirm('Are you sure you want to delete this review?')) return;

  try {
    const response = await fetch(`/api/reviews/delete?id=${id}`, { method: 'DELETE', headers: authHeaders() });
    if (response.ok) {
      loadReviewList();
    }
  } catch (error) {
    console.error('Delete failed:', error);
  }
}

function showReviewMessage(msg, type) {
  const el = document.getElementById('review-message');
  if (el) {
    el.textContent = msg;
    el.className = `message ${type}`;
    el.style.display = 'block';
  }
}

function resetReviewForm() {
  document.getElementById('review-name').value = '';
  document.getElementById('review-role').value = '';
  document.getElementById('review-text').value = '';
  document.getElementById('review-google-url').value = '';
  const avatarUrl = document.getElementById('review-avatar-url');
  if (avatarUrl) avatarUrl.value = '';
  const avatarFile = document.getElementById('review-avatar-file');
  if (avatarFile) avatarFile.value = '';
  const preview = document.getElementById('review-avatar-preview');
  if (preview) preview.innerHTML = '';
  
  const defaultRadio = document.querySelector('input[name="review-image-source"][value="file"]');
  if (defaultRadio) {
    defaultRadio.checked = true;
    handleReviewImageSourceChange({ target: defaultRadio });
  }
}

function handleReviewImagePreview(event) {
  const file = event.target.files[0];
  const previewDiv = document.getElementById('review-avatar-preview');
  
  if (file) {
    const reader = new FileReader();
    reader.onload = function(e) {
      previewDiv.innerHTML = `<img src="${e.target.result}" class="image-preview">`;
    };
    reader.readAsDataURL(file);
  } else {
    previewDiv.innerHTML = '';
  }
}

function handleReviewImageSourceChange(event) {
  const fileInputEl = document.getElementById('review-avatar-file');
  if (!fileInputEl) return;
  
  const fileInput = fileInputEl.parentElement;
  const urlInput = document.getElementById('review-avatar-url');
  
  if (event.target.value === 'file') {
    if (fileInput) fileInput.style.display = 'block';
    if (urlInput) urlInput.style.display = 'none';
  } else {
    if (fileInput) fileInput.style.display = 'none';
    if (urlInput) urlInput.style.display = 'block';
  }
}

function showAuthSection() {
  const panel = document.getElementById('admin-panel');
  const auth = document.getElementById('auth-section');
  const logout = document.getElementById('logout-btn');
  const userStatus = document.getElementById('user-status');

  if (auth) auth.style.display = 'block';
  if (panel) panel.style.display = 'none';
  if (logout) logout.style.display = 'none';
  if (userStatus) userStatus.textContent = '';
}

async function handleAddBlog() {
  if (!currentUUID) {
    showMessage('You are not authenticated', 'error');
    return;
  }

  const title = document.getElementById('blog-title')?.value?.trim() || '';
  const category = document.getElementById('blog-category')?.value?.trim() || '';
  const excerpt = document.getElementById('blog-excerpt')?.value?.trim() || '';
  const author = document.getElementById('blog-author')?.value?.trim() || '';
  const content = document.getElementById('blog-content')?.value?.trim() || '';
  const date = document.getElementById('blog-date')?.value || '';
  
  const imageSourceChecked = document.querySelector('input[name="image-source"]:checked');
  const imageSource = imageSourceChecked ? imageSourceChecked.value : 'file';
  let imageUrl = null;
  
  if (imageSource === 'file') {
    const imageFileInput = document.getElementById('blog-image-file');
    const imageFile = imageFileInput ? imageFileInput.files[0] : null;
    
    if (!imageFile) {
      showMessage('Please select an image file', 'error');
      return;
    }
    
    if (imageFile.size > 3 * 1024 * 1024) {
      showMessage('Image size must be less than 3MB to fit within server limits. For larger images, please use an image URL.', 'error');
      return;
    }
  } else {
    imageUrl = document.getElementById('blog-image-url').value.trim();
    
    if (!imageUrl) {
      showMessage('Please enter an image URL', 'error');
      return;
    }
    
    try {
      new URL(imageUrl);
    } catch {
      showMessage('Please enter a valid image URL', 'error');
      return;
    }
  }
  
  if (!title || !category || !excerpt || !author || !content) {
    showMessage('Please fill in all required fields (marked with *)', 'error');
    return;
  }
  
  try {
    if (imageSource === 'file') {
      showMessage('Uploading image...', 'loading');
      const imageFile = document.getElementById('blog-image-file')?.files?.[0];
      imageUrl = await uploadImageToSupabase(imageFile);
      
      if (!imageUrl) {
        throw new Error('Failed to upload image');
      }
    }
    
    showMessage('Creating blog post...', 'loading');

    const response = await fetch('/api/blogs/create', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        title,
        category,
        description: excerpt,
        author,
        image_url: imageUrl,
        content,
        created_at: date ? new Date(date).toISOString() : new Date().toISOString()
      })
    });

    const text = await response.text();
    let result;
    try {
      result = JSON.parse(text);
    } catch (jsonError) {
      console.error('Invalid JSON response:', text);
      throw new Error(`Server returned non-JSON response (${response.status}). See console for details.`);
    }
    
    if (!response.ok) {
      console.error('Server error response:', result);
      throw new Error(result.error || result.details || 'Failed to create blog post');
    }
    
    showMessage('✅ Blog post created successfully!', 'success');
    resetForm();
    await loadBlogList();
  } catch (error) {
    console.error('Error creating blog post:', error);
    showMessage('Error creating blog post: ' + error.message, 'error');
  }
}

async function loadBlogList() {
  const container = document.getElementById('blog-list');
  if (!container) return;
  
  try {
    const response = await fetch('/api/blogs/list');
    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || 'Failed to load blog posts');
    }

    const posts = result.posts || [];
    
    if (!posts || posts.length === 0) {
      container.innerHTML = '<p style="color: #999; text-align: center; padding: 20px;">No blog posts yet. Create your first post!</p>';
      return;
    }
    
    let html = `
      <table class="news-table">
        <thead>
          <tr>
            <th>Title</th>
            <th>Author</th>
            <th>Category</th>
            <th>Date</th>
            <th style="width: 150px;">Actions</th>
          </tr>
        </thead>
        <tbody>
    `;
    
    posts.forEach(item => {
      const dateObj = new Date(item.created_at);
      const formattedDate = dateObj.toLocaleDateString('en-US');
      const category = item.category || 'Uncategorized';
      const author = item.author || 'Unknown';
      
      html += `
        <tr>
          <td><strong>${escapeHtml(item.title)}</strong></td>
          <td>${escapeHtml(author)}</td>
          <td>${escapeHtml(category)}</td>
          <td>${formattedDate}</td>
          <td>
            <div class="table-actions">
              <button class="btn btn-small btn-small-primary" onclick="viewBlog('${item.id}')">View</button>
              <button class="btn btn-small btn-small-primary" onclick="editBlog('${item.id}')">Edit</button>
              <button class="btn btn-small btn-small-danger" onclick="deleteBlog('${item.id}', '${escapeHtml(item.title)}')">Delete</button>
            </div>
          </td>
        </tr>
      `;
    });
    
    html += `
        </tbody>
      </table>
    `;
    
    container.innerHTML = html;
  } catch (error) {
    console.error('Error loading blog posts:', error);
    if (container) container.innerHTML = '<p style="color: #ff4444;">Error loading blog posts</p>';
  }
}

async function viewBlog(id) {
  try {
    const response = await fetch(`/api/blogs/get?id=${id}`);
    const result = await response.json();

    if (!response.ok || !result.post) {
      window.open(`/blog/${id}`, '_blank');
      return;
    }
    
    window.open(`/blog/${result.post.url_slug}`, '_blank');
  } catch (error) {
    console.error('Error viewing blog:', error);
    window.open(`/blog/${id}`, '_blank');
  }
}

async function editBlog(id) {
  try {
    showMessage('Loading blog post...', 'loading');

    const response = await fetch(`/api/blogs/get?id=${id}`);
    const result = await response.json();

    if (!response.ok) {
      throw new Error('Failed to load blog post');
    }

    const post = result.post;
    
    const titleEl = document.getElementById('blog-title');
    if (titleEl) titleEl.value = post.title;
    
    const categoryEl = document.getElementById('blog-category');
    if (categoryEl) categoryEl.value = post.category || '';
    
    const excerptEl = document.getElementById('blog-excerpt');
    if (excerptEl) excerptEl.value = post.description || '';
    
    const authorEl = document.getElementById('blog-author');
    if (authorEl) authorEl.value = post.author || '';
    
    const contentEl = document.getElementById('blog-content');
    if (contentEl) contentEl.value = post.content || '';
    
    const previewDiv = document.getElementById('image-preview');
    if (post.image_url) {
      previewDiv.innerHTML = `
        <p style="font-size: 12px; color: #666; margin: 5px 0;">Current image:</p>
        <img src="${post.image_url}" style="max-width: 100%; max-height: 200px; border-radius: 8px; border: 1px solid #ddd;">
        <p style="font-size: 11px; color: #999; margin-top: 5px;">Select a new image below to replace it, or leave blank to keep current image</p>
      `;
    }
    
    const dateObj = new Date(post.created_at);
    const dateEl = document.getElementById('blog-date');
    if (dateEl) dateEl.valueAsDate = dateObj;
    
    const submitBtn = document.getElementById('blog-submit-btn');
    if (submitBtn) {
      submitBtn.textContent = 'Save Changes';
      submitBtn.onclick = async () => {
        await updateBlog(id);
      };
    }
    const resetBtn = document.getElementById('blog-reset-btn');
    if (resetBtn) resetBtn.textContent = 'Cancel Edit';
    
    const adminSection = document.querySelector('.admin-section');
    if (adminSection) adminSection.scrollIntoView({ behavior: 'smooth' });
    showMessage('Edit mode activated', 'success');
  } catch (error) {
    console.error('Error loading blog post for editing:', error);
    showMessage('Error loading blog post', 'error');
  }
}

async function updateBlog(id) {
  const title = document.getElementById('blog-title')?.value?.trim() || '';
  const category = document.getElementById('blog-category')?.value?.trim() || '';
  const excerpt = document.getElementById('blog-excerpt')?.value?.trim() || '';
  const author = document.getElementById('blog-author')?.value?.trim() || '';
  const content = document.getElementById('blog-content')?.value?.trim() || '';
  const date = document.getElementById('blog-date')?.value || '';
  
  if (!title || !category || !excerpt || !author || !content) {
    showMessage('Please fill in all required fields', 'error');
    return;
  }
  
  const imageSourceChecked = document.querySelector('input[name="image-source"]:checked');
  const imageSource = imageSourceChecked ? imageSourceChecked.value : 'file';
  const imageFileInput = document.getElementById('blog-image-file');
  const imageFile = imageFileInput ? imageFileInput.files[0] : null;
  let newImageUrl = null;
  
  if (imageFile && imageFile.size > 3 * 1024 * 1024) {
    showMessage('Image size must be less than 3MB. For larger images, please use an image URL.', 'error');
    return;
  }
  
  if (imageSource === 'url') {
    const urlInput = document.getElementById('blog-image-url')?.value?.trim() || '';
    if (urlInput) {
      try {
        new URL(urlInput);
        newImageUrl = urlInput;
      } catch {
        showMessage('Please enter a valid image URL', 'error');
        return;
      }
    }
  }
  
  try {
    let imageUrl = null;
    
    if (imageFile) {
      showMessage('Uploading new image...', 'loading');
      imageUrl = await uploadImageToSupabase(imageFile);
      
      if (!imageUrl) {
        throw new Error('Failed to upload image');
      }
    } else if (newImageUrl) {
      imageUrl = newImageUrl;
    } else {
      const previewDiv = document.getElementById('image-preview');
      const imgElement = previewDiv.querySelector('img');
      if (imgElement) {
        imageUrl = imgElement.src;
      }
    }
    
    if (!imageUrl) {
      showMessage('Please provide an image (upload a new one, enter a URL, or keep the current one)', 'error');
      return;
    }
    
    showMessage('Updating blog post...', 'loading');

    const response = await fetch('/api/blogs/update', {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({
        id,
        title,
        category,
        description: excerpt,
        author,
        image_url: imageUrl,
        content,
        created_at: date ? new Date(date).toISOString() : new Date().toISOString()
      })
    });

    const text = await response.text();
    let result;
    try {
      result = JSON.parse(text);
    } catch (jsonError) {
      console.error('Invalid JSON response:', text);
      throw new Error(`Server returned non-JSON response (${response.status}). See console for details.`);
    }
    
    if (!response.ok) {
      console.error('Server error response:', result);
      throw new Error(result.error || result.details || 'Failed to update blog post');
    }
    
    showMessage('✅ Blog post updated successfully!', 'success');
    resetForm();
    
    await loadBlogList();
  } catch (error) {
    console.error('Error updating blog post:', error);
    showMessage('Error updating blog post: ' + error.message, 'error');
  }
}

async function deleteBlog(id, title) {
  if (!confirm(`Are you sure you want to delete "${title}"? This action cannot be undone.`)) {
    return;
  }
  
  try {
    showMessage('Deleting blog post...', 'loading');

    const response = await fetch('/api/blogs/delete', {
      method: 'DELETE',
      headers: authHeaders(),
      body: JSON.stringify({ id })
    });

    const text = await response.text();
    let result;
    try {
      result = JSON.parse(text);
    } catch (jsonError) {
      console.error('Invalid JSON response:', text);
      throw new Error('Server returned non-JSON response. Check browser console.');
    }

    if (!response.ok) {
      throw new Error(result.error || 'Failed to delete blog post');
    }
    
    showMessage('✅ Blog post deleted successfully!', 'success');
    await loadBlogList();
  } catch (error) {
    console.error('Error deleting blog post:', error);
    showMessage('Error deleting blog post: ' + error.message, 'error');
  }
}

function resetForm() {
  const elements = [
    'blog-title', 'blog-category', 'blog-excerpt', 'blog-author', 
    'blog-image-file', 'blog-image-url', 'blog-content'
  ];
  
  elements.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });

  const previewDiv = document.getElementById('image-preview');
  if (previewDiv) previewDiv.innerHTML = '';
  
  const submitBtn = document.getElementById('blog-submit-btn');
  if (submitBtn) {
    submitBtn.textContent = 'Create Blog Post';
    submitBtn.onclick = handleAddBlog;
  }
  const resetBtn = document.getElementById('blog-reset-btn');
  if (resetBtn) resetBtn.textContent = 'Reset';
  
  // Also reset the image source to 'file' by default
  const defaultRadio = document.querySelector('input[name="image-source"][value="file"]');
  if (defaultRadio) {
    defaultRadio.checked = true;
    // Manually trigger the change handler to update UI visibility
    handleImageSourceChange({ target: defaultRadio });
  }
}

function showMessage(message, type) {
  const messageDiv = document.getElementById('message');
  if (!messageDiv) return;
  
  messageDiv.className = `message ${type}`;
  messageDiv.textContent = message;
  messageDiv.style.display = 'block';
  
  if (type === 'success') {
    setTimeout(() => {
      messageDiv.style.display = 'none';
    }, 3000);
  }
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function handleImagePreview(event) {
  const file = event.target.files[0];
  const previewDiv = document.getElementById('image-preview');
  
  if (file) {
    const reader = new FileReader();
    reader.onload = function(e) {
      previewDiv.innerHTML = `<img src="${e.target.result}" class="image-preview">`;
    };
    reader.readAsDataURL(file);
  } else {
    previewDiv.innerHTML = '';
  }
}

// Single price when low and high match (windows), otherwise a range
function formatEstimate(item) {
  const low = Number(item.low_estimate || 0);
  const high = Number(item.high_estimate || 0);
  const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
  return low === high ? fmt(low) : `${fmt(low)} - ${fmt(high)}`;
}


function handleImageSourceChange(event) {
  const fileInputEl = document.getElementById('blog-image-file');
  if (!fileInputEl) return;
  
  const fileInput = fileInputEl.parentElement;
  const urlInput = document.getElementById('blog-image-url');
  
  if (event.target.value === 'file') {
    if (fileInput) fileInput.style.display = 'block';
    if (urlInput) urlInput.style.display = 'none';
    if (urlInput) urlInput.value = '';
  } else {
    if (fileInput) fileInput.style.display = 'none';
    if (urlInput) urlInput.style.display = 'block';
    if (fileInputEl) fileInputEl.value = '';
  }
}

async function uploadImageToSupabase(file) {
  showMessage('Note: Implement image upload to your storage service', 'info');
  
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = function(e) {
      resolve(e.target.result);
    };
    reader.readAsDataURL(file);
  });
}

async function loadContactSubmissions() {
  const container = document.getElementById('contact-submissions-list');
  if (!container) return;
  
  try {
    const response = await fetch('/api/contact/list', { headers: authHeaders() });
    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || 'Failed to load submissions');
    }

    const submissions = result.submissions || [];
    
    if (!submissions || submissions.length === 0) {
      container.innerHTML = '<p style="color: #999; text-align: center; padding: 20px;">No contact submissions yet.</p>';
      return;
    }
    
    let html = `
      <table class="news-table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Email</th>
            <th>Phone</th>
            <th>Source</th>
            <th>Message</th>
            <th>Date</th>
          </tr>
        </thead>
        <tbody>
    `;
    
    submissions.forEach(item => {
      const dateObj = new Date(item.created_at);
      const formattedDate = dateObj.toLocaleDateString('en-US');
      const message = (item.message || '').substring(0, 50) + '...';
      
      html += `
        <tr>
          <td>${escapeHtml(item.name)}</td>
          <td>${escapeHtml(item.email)}</td>
          <td>${item.phone || '-'}</td>
          <td>${escapeHtml(item.source || '-')}</td>
          <td>${escapeHtml(message)}</td>
          <td>${formattedDate}</td>
        </tr>
      `;
    });
    
    html += `
        </tbody>
      </table>
    `;
    
    container.innerHTML = html;
  } catch (error) {
    console.error('Error loading contact submissions:', error);
    if (container) container.innerHTML = '<p style="color: #ff4444;">Error loading submissions</p>';
  }
}

async function exportContactSubmissions() {
  try {
    showMessage('Preparing export...', 'loading');
    const response = await fetch('/api/contact/list', { headers: authHeaders() });
    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || 'Failed to fetch submissions');
    }

    const submissions = result.submissions || [];
    if (submissions.length === 0) {
      showMessage('No submissions to export', 'info');
      return;
    }

    const headers = ['name', 'email', 'phone', 'source', 'message', 'created_at'];
    const columnNames = ['Name', 'Email', 'Phone', 'Source', 'Message', 'Date'];
    
    const csv = convertToCSV(submissions, headers, columnNames);
    downloadCSV(csv, `contact_submissions_${new Date().toISOString().split('T')[0]}.csv`);
    
    showMessage('Export successful!', 'success');
  } catch (error) {
    console.error('Export error:', error);
    showMessage('Export failed: ' + error.message, 'error');
  }
}

async function loadChatLeads() {
  const container = document.getElementById('chat-leads-list');
  if (!container) return;

  try {
    const response = await fetch('/api/chat/leads', { headers: authHeaders() });
    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || 'Failed to load chat leads');
    }

    const leads = result.leads || [];

    if (leads.length === 0) {
      container.innerHTML = '<p style="color: #999; text-align: center; padding: 20px;">No chat leads yet.</p>';
      return;
    }

    let html = `
      <table class="news-table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Email</th>
            <th>Page</th>
            <th>Date</th>
          </tr>
        </thead>
        <tbody>
    `;

    leads.forEach(item => {
      const dateObj = new Date(item.created_at);
      const formattedDate = dateObj.toLocaleDateString('en-US') + ' ' + dateObj.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
      let pageLabel = '-';
      if (item.page_url) {
        try { pageLabel = new URL(item.page_url).pathname || '/'; } catch (_) { pageLabel = item.page_url; }
      }
      const pageCell = item.page_url
        ? `<a href="${escapeHtml(item.page_url)}" target="_blank" rel="noopener">${escapeHtml(pageLabel)}</a>`
        : '-';

      html += `
        <tr>
          <td>${escapeHtml(item.name)}</td>
          <td><a href="mailto:${escapeHtml(item.email)}">${escapeHtml(item.email)}</a></td>
          <td>${pageCell}</td>
          <td>${formattedDate}</td>
        </tr>
      `;
    });

    html += `
        </tbody>
      </table>
    `;

    container.innerHTML = html;
  } catch (error) {
    console.error('Error loading chat leads:', error);
    container.innerHTML = '<p style="color: #ff4444;">Error loading chat leads</p>';
  }
}

async function exportChatLeads() {
  try {
    showMessage('Preparing export...', 'loading');
    const response = await fetch('/api/chat/leads', { headers: authHeaders() });
    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || 'Failed to fetch chat leads');
    }

    const leads = result.leads || [];
    if (leads.length === 0) {
      showMessage('No chat leads to export', 'info');
      return;
    }

    const headers = ['name', 'email', 'page_url', 'created_at'];
    const columnNames = ['Name', 'Email', 'Page', 'Date'];

    const csv = convertToCSV(leads, headers, columnNames);
    downloadCSV(csv, `chat_leads_${new Date().toISOString().split('T')[0]}.csv`);

    showMessage('Export successful!', 'success');
  } catch (error) {
    console.error('Export error:', error);
    showMessage('Export failed: ' + error.message, 'error');
  }
}

async function loadToolSubmissions() {
  const container = document.getElementById('tool-submissions-list');
  if (!container) return;
  
  try {
    const response = await fetch('/api/property-cleaning-tools/list', { headers: authHeaders() });
    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || 'Failed to load tool submissions');
    }

    const submissions = result.submissions || [];
    
    if (!submissions || submissions.length === 0) {
      container.innerHTML = '<p style="color: #999; text-align: center; padding: 20px;">No tool submissions yet.</p>';
      return;
    }
    
    let html = `
      <table class="news-table">
        <thead>
          <tr>
            <th>Type</th>
            <th>Name</th>
            <th>Email</th>
            <th>Address</th>
            <th>Estimate</th>
            <th>Details</th>
            <th>Date</th>
          </tr>
        </thead>
        <tbody>
    `;
    
    submissions.forEach(item => {
      const dateObj = new Date(item.created_at);
      const formattedDate = dateObj.toLocaleDateString('en-US');
      const name = `${item.first_name || ''} ${item.last_name || ''}`.trim() || '-';
      const estimate = formatEstimate(item);
      
      let details = `Floors: ${item.floors || '-'}<br>`;
      if (item.type === 'window') {
        details += `Method: ${item.estimate_method || '-'}`;
      } else {
        details += `Surface: ${item.surface_type || '-'}`;
      }

      html += `
        <tr>
          <td><span class="badge" style="background: ${item.type === 'window' ? '#e7f3ff' : '#fff3cd'}; padding: 4px 8px; border-radius: 4px; font-size: 11px; font-weight: 600;">${item.type.toUpperCase()}</span></td>
          <td>${escapeHtml(name)}</td>
          <td>${escapeHtml(item.email)}</td>
          <td>${escapeHtml(item.address || '-')}</td>
          <td><strong>${estimate}</strong></td>
          <td style="font-size: 12px;">${details}</td>
          <td>${formattedDate}</td>
        </tr>
      `;
    });
    
    html += `
        </tbody>
      </table>
    `;
    
    container.innerHTML = html;
  } catch (error) {
    console.error('Error loading tool submissions:', error);
    if (container) container.innerHTML = '<p style="color: #ff4444;">Error loading tool submissions</p>';
  }
}

async function exportToolSubmissions() {
  try {
    showMessage('Preparing export...', 'loading');
    const response = await fetch('/api/property-cleaning-tools/list', { headers: authHeaders() });
    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || 'Failed to fetch submissions');
    }

    const submissions = result.submissions || [];
    if (submissions.length === 0) {
      showMessage('No submissions to export', 'info');
      return;
    }

    // Pre-process submissions for CSV
    const processedSubmissions = submissions.map(item => ({
      ...item,
      full_name: `${item.first_name || ''} ${item.last_name || ''}`.trim(),
      estimate: formatEstimate(item),
      details: `Floors: ${item.floors || '-'}, ${item.type === 'window' ? 'Method: ' + (item.estimate_method || '-') : 'Surface: ' + (item.surface_type || '-')}`
    }));

    const headers = ['type', 'full_name', 'email', 'address', 'estimate', 'details', 'created_at'];
    const columnNames = ['Type', 'Name', 'Email', 'Address', 'Estimate', 'Details', 'Date'];
    
    const csv = convertToCSV(processedSubmissions, headers, columnNames);
    downloadCSV(csv, `tool_submissions_${new Date().toISOString().split('T')[0]}.csv`);
    
    showMessage('Export successful!', 'success');
  } catch (error) {
    console.error('Export error:', error);
    showMessage('Export failed: ' + error.message, 'error');
  }
}

/** CSV Export Utilities **/
function convertToCSV(objArray, headers, columnNames) {
  const array = typeof objArray !== 'object' ? JSON.parse(objArray) : objArray;
  let str = (columnNames || headers).join(',') + '\r\n';

  for (let i = 0; i < array.length; i++) {
    let line = '';
    for (let index in headers) {
      if (line !== '') line += ',';
      
      let val = array[i][headers[index]];
      if (val === undefined || val === null) {
        val = '';
      } else {
        // Escape quotes and wrap in quotes
        val = '"' + String(val).replace(/"/g, '""').replace(/\r?\n|\r/g, ' ') + '"';
      }
      line += val;
    }
    str += line + '\r\n';
  }
  return str;
}

function downloadCSV(csv, filename) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  if (link.download !== undefined) {
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}
