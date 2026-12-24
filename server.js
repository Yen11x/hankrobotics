require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(bodyParser.json({ limit: '6mb' }));
// Retired page: send old links home (mirrors the redirect in vercel.json)
app.get(['/hank-ai', '/hank-ai.html'], (req, res) => res.redirect(301, '/'));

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

// Blog pages are server-rendered by the same functions Vercel runs
// (see the /blog rewrites in vercel.json), so local dev matches production.
app.get('/sitemap.xml', (req, res) => require('./api/dynamic-sitemap')(req, res));
app.get('/reviews', (req, res) => require('./api/reviews-render')(req, res));
app.get('/blog', (req, res) => require('./api/blog-index')(req, res));
app.get('/blog/:slug', (req, res) => {
    req.query = { ...req.query, slug: req.params.slug };
    return require('./api/blog-render')(req, res);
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
