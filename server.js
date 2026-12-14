require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const path = require('path');
const fs = require('fs');
const { query } = require('./api/lib/db');

const app = express();
const PORT = process.env.PORT || 3000;

// Simple markdown to HTML parser for SSR
function parseMarkdown(content) {
    if (!content) return '';
    
    let lines = content.split('\n');
    let html = '';
    let inList = false;
    let listType = '';

    for (let line of lines) {
        line = line.trim();
        if (!line) {
            if (inList) {
                html += `</${listType}>\n`;
                inList = false;
            }
            continue;
        }

        // Headings
        if (line.startsWith('### ')) {
            if (inList) { html += `</${listType}>\n`; inList = false; }
            html += `<h3>${line.substring(4)}</h3>\n`;
        } else if (line.startsWith('## ')) {
            if (inList) { html += `</${listType}>\n`; inList = false; }
            html += `<h2>${line.substring(3)}</h2>\n`;
        } else if (line.startsWith('# ')) {
            if (inList) { html += `</${listType}>\n`; inList = false; }
            html += `<h1>${line.substring(2)}</h1>\n`;
        } 
        // Lists
        else if (line.startsWith('- ') || line.startsWith('* ')) {
            if (!inList || listType !== 'ul') {
                if (inList) html += `</${listType}>\n`;
                html += '<ul>\n';
                inList = true;
                listType = 'ul';
            }
            html += `<li>${line.substring(2)}</li>\n`;
        } else if (/^\d+\.\s/.test(line)) {
            if (!inList || listType !== 'ol') {
                if (inList) html += `</${listType}>\n`;
                html += '<ol>\n';
                inList = true;
                listType = 'ol';
            }
            html += `<li>${line.replace(/^\d+\.\s/, '')}</li>\n`;
        }
        // Blockquotes
        else if (line.startsWith('> ')) {
            if (inList) { html += `</${listType}>\n`; inList = false; }
            html += `<blockquote>${line.substring(2)}</blockquote>\n`;
        }
        // Paragraphs
        else {
            if (inList) { html += `</${listType}>\n`; inList = false; }
            // Bold & Italic
            let formatted = line
                .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
                .replace(/\*(.*?)\*/g, '<em>$1</em>');
            html += `<p>${formatted}</p>\n`;
        }
    }

    if (inList) {
        html += `</${listType}>\n`;
    }

    return html;
}

// Middleware
app.use(bodyParser.json({ limit: '6mb' }));
// Retired page: send old links home (mirrors the redirect in vercel.json)
app.get(['/hank-ai', '/hank-ai.html'], (req, res) => res.redirect(301, '/'));
// Doc URL for the commercial roof page: alias to the existing page (mirrors vercel.json)
app.get(['/services/commercial-roof-cleaning', '/services/commercial-roof-cleaning.html'], (req, res) => res.redirect(301, '/services/commercial-roof-cleaning-near-me'));

app.use(express.static(path.join(__dirname, '/')));

// API Route dynamic loader
app.use('/api', async (req, res) => {
    // req.path is relative to the mount point (/api)
    const apiPath = req.path.replace(/^\/+/g, ''); // Remove leading slash if any
    const fullPath = path.join(__dirname, 'api', apiPath + '.js');
    
    if (fs.existsSync(fullPath) && fs.lstatSync(fullPath).isFile()) {
        try {
            // Delete from cache to support live reload
            delete require.cache[require.resolve(fullPath)];
            const handler = require(fullPath);
            if (typeof handler === 'function') {
                return await handler(req, res);
            }
        } catch (err) {
            console.error(`Error in API route /api/${apiPath}:`, err);
            return res.status(500).json({ error: 'Internal server error', details: err.message });
        }
    }
    
    res.status(404).json({ error: 'API endpoint not found' });
});

// Handle blog detail routes with SSR for SEO
app.get('/blog/:slug', async (req, res) => {
    try {
        const slug = req.params.slug.toLowerCase();
        const filePath = path.join(__dirname, 'blog-detail.html');
        
        if (!fs.existsSync(filePath)) {
            return res.status(404).sendFile(path.join(__dirname, '404.html'));
        }

        let html = fs.readFileSync(filePath, 'utf8');

        // Fetch data from Postgres
        const { rows } = await query('SELECT * FROM news WHERE lower(url_slug) = lower($1) LIMIT 1', [slug]);
        const post = rows[0];

        if (!post) {
            console.error('SSR: Post not found for slug:', slug);
            // Still send the template, client-side JS will handle 404
            return res.sendFile(filePath);
        }

        // Inject data into HTML for Search Engines & AI
        const title = `${post.title} | Hank Robotics`;
        const description = post.description || 'Read the latest news from Hank Robotics';
        const content = parseMarkdown(post.content || post.description || '');
        const canonical = `https://www.hankrobotics.com/blog/${post.url_slug}`;

        html = html.replace(/<title id="page-title">.*?<\/title>/, `<title id="page-title">${title}</title>`);
        html = html.replace(/<meta id="page-description" name="description" content=".*?">/, `<meta id="page-description" name="description" content="${description}">`);
        html = html.replace(/<link id="canonical-link" rel="canonical" href=".*?">/, `<link id="canonical-link" rel="canonical" href="${canonical}">`);
        
        // Inject content into the placeholders
        html = html.replace(/<h1 class="article-title" id="article-title"><\/h1>/, `<h1 class="article-title" id="article-title">${post.title}</h1>`);
        html = html.replace(/<p class="article-subtitle" id="article-excerpt"><\/p>/, `<p class="article-subtitle" id="article-excerpt">${post.description || ''}</p>`);
        html = html.replace(/<div class="article-content" id="article-description"><\/div>/, `<div class="article-content" id="article-description">${content}</div>`);
        
        // Also update initial display states to prevent flash of empty content
        html = html.replace('id="loading-state" class="loading-state" style="text-align: left; padding: 60px 0;"', 'id="loading-state" class="loading-state" style="display: none;"');
        html = html.replace('id="article-content" style="display: none;"', 'id="article-content" style="display: block;"');

        res.send(html);
    } catch (err) {
        console.error('SSR Critical Error:', err);
        res.sendFile(path.join(__dirname, 'blog-detail.html'));
    }
});

// Handle extensionless HTML routes
app.get('/:page', (req, res, next) => {
    const page = req.params.page;
    if (page && !page.includes('.')) {
        const filePath = path.join(__dirname, `${page}.html`);
        if (fs.existsSync(filePath)) {
            return res.sendFile(filePath);
        }
    }
    next();
});

// Serve nested static pages at their clean URLs (for example,
// /drone-window-cleaning/florida/coral-gables).
app.get('/*', (req, res, next) => {
    if (path.extname(req.path)) return next();

    const cleanPath = req.path.replace(/\/+$/, '') || '/';
    const filePath = path.resolve(__dirname, `.${cleanPath}.html`);
    if (!filePath.startsWith(__dirname + path.sep)) return next();
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        return res.sendFile(filePath);
    }
    next();
});

// Start server
app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
