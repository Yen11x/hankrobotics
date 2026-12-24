const fs = require('fs');
const path = require('path');

// Serves the site's 404 page with a real 404 status for any URL that does not
// match a page, file, redirect or existing rewrite (see vercel.json).
let cached404 = null;

function get404Html() {
  if (!cached404) {
    try {
      cached404 = fs.readFileSync(path.join(process.cwd(), '404.html'), 'utf8');
    } catch {
      cached404 = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex, follow"><title>404 - Page Not Found | Hank Robotics</title></head><body><h1>404 - Page Not Found</h1><p><a href="/">Back to home</a></p></body></html>';
    }
  }
  return cached404;
}

module.exports = (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
  res.setHeader('X-Robots-Tag', 'noindex');
  return res.status(404).send(req.method === 'HEAD' ? '' : get404Html());
};
