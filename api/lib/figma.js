// Minimal Figma REST client plus helpers that turn a Figma frame into
// something the site agent can build a page from (Node 22 global fetch).
//
// Env:
//   FIGMA_TOKEN     personal access token (scopes: file_content:read,
//                   webhooks:read + webhooks:write for scripts/figma-webhook.js)
//   FIGMA_FILE_KEY  the design file to watch (the part of the URL after /design/)
//   FIGMA_CANVAS    optional: only frames on the Figma page (canvas) with this
//                   name become website pages. Unset = every canvas.

const crypto = require('crypto');
const { isEditablePath } = require('./siteAgent');

const API = 'https://api.figma.com';

function token() {
  const t = process.env.FIGMA_TOKEN;
  if (!t) throw new Error('FIGMA_TOKEN is not set');
  return t;
}

function fileKey() {
  const k = process.env.FIGMA_FILE_KEY;
  if (!k) throw new Error('FIGMA_FILE_KEY is not set');
  return k;
}

async function figma(path, { method = 'GET', body, retries = 2 } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: {
      'X-Figma-Token': token(),
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 429 && retries > 0) {
    const wait = Math.min(60, Number(res.headers.get('retry-after')) || 10);
    await new Promise((r) => setTimeout(r, wait * 1000));
    return figma(path, { method, body, retries: retries - 1 });
  }
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
  if (!res.ok) {
    const msg = (data && (data.err || data.message)) || text || res.statusText;
    const err = new Error(`Figma ${method} ${path} -> ${res.status}: ${msg}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

// File metadata plus pages and their top-level frames (no deeper content).
function getFileOutline(key) {
  return figma(`/v1/files/${encodeURIComponent(key)}?depth=2`);
}

// Full subtrees of specific nodes: { nodes: { [id]: { document } } }
async function getNodes(key, ids) {
  const out = {};
  for (let i = 0; i < ids.length; i += 10) {
    const batch = ids.slice(i, i + 10);
    const data = await figma(`/v1/files/${encodeURIComponent(key)}/nodes?ids=${encodeURIComponent(batch.join(','))}`);
    for (const [id, entry] of Object.entries(data.nodes || {})) if (entry && entry.document) out[id] = entry.document;
  }
  return out;
}

// Render nodes to images. Returns { [id]: url|null }. URLs expire after 30 days.
async function renderNodes(key, ids, { format = 'png', scale = 1 } = {}) {
  const out = {};
  for (let i = 0; i < ids.length; i += 20) {
    const batch = ids.slice(i, i + 20);
    const data = await figma(`/v1/images/${encodeURIComponent(key)}?ids=${encodeURIComponent(batch.join(','))}&format=${format}&scale=${scale}`);
    Object.assign(out, data.images || {});
  }
  return out;
}

async function download(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed (${res.status}) for ${url}`);
  const type = (res.headers.get('content-type') || '').split(';')[0] || 'application/octet-stream';
  return { buffer: Buffer.from(await res.arrayBuffer()), type };
}

// ---------------------------------------------------------------------------
// Frames -> website pages
// ---------------------------------------------------------------------------

function slugify(s) {
  return String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

// "Roof Cleaning Miami" -> roof-cleaning-miami.html
// "services/drone-roof-cleaning" -> services/drone-roof-cleaning.html
// Names starting with "_" or "." or tagged [wip]/[draft]/[ignore] are skipped.
function frameToPath(name) {
  let s = String(name || '').trim();
  if (!s || /^[_.]/.test(s) || /^\[(wip|draft|ignore|skip)\]/i.test(s)) return null;
  s = s.replace(/\.html?$/i, '').replace(/^\/+|\/+$/g, '');
  const segs = s.split('/').map(slugify).filter(Boolean);
  if (!segs.length) return null;
  const p = `${segs.join('/')}.html`;
  return isEditablePath(p) ? p : null;
}

function urlForPath(p) {
  return '/' + p.replace(/\.html$/, '').replace(/(^|\/)index$/, '');
}

// Top-level frames of the file's canvases: [{ id, name, canvas, width, height, path }]
function listPageFrames(file, canvasFilter) {
  const frames = [];
  const want = (canvasFilter || process.env.FIGMA_CANVAS || '').trim().toLowerCase();
  for (const canvas of (file.document && file.document.children) || []) {
    if (canvas.type !== 'CANVAS') continue;
    if (/^[_.]/.test(canvas.name || '')) continue;
    if (want && String(canvas.name || '').trim().toLowerCase() !== want) continue;
    for (const node of canvas.children || []) {
      if (!['FRAME', 'COMPONENT', 'SECTION'].includes(node.type)) continue;
      if (node.visible === false) continue;
      const box = node.absoluteBoundingBox || {};
      frames.push({
        id: node.id,
        name: node.name,
        canvas: canvas.name,
        width: Math.round(box.width || 0),
        height: Math.round(box.height || 0),
        path: frameToPath(node.name),
      });
    }
  }
  return frames;
}

function hashNode(node) {
  return crypto.createHash('sha1').update(JSON.stringify(node)).digest('hex');
}

function solidHex(fills) {
  const f = (fills || []).find((x) => x.type === 'SOLID' && x.visible !== false && x.color);
  if (!f) return null;
  const { r, g, b } = f.color;
  const hex = '#' + [r, g, b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
  const a = f.opacity === undefined ? 1 : f.opacity;
  return a < 0.99 ? `${hex}@${Math.round(a * 100)}%` : hex;
}

function hasImageFill(node) {
  return (node.fills || []).some((f) => f.type === 'IMAGE' && f.visible !== false);
}

const CONTAINERS = new Set(['FRAME', 'GROUP', 'COMPONENT', 'COMPONENT_SET', 'INSTANCE', 'SECTION']);
const SHAPES = new Set(['RECTANGLE', 'ELLIPSE', 'VECTOR', 'LINE', 'BOOLEAN_OPERATION', 'STAR', 'REGULAR_POLYGON']);

// A compact, indented outline of a frame: structure, text, colours, image
// placeholders. Also returns the image nodes worth exporting.
function summarizeFrame(root, { maxChars = 40000 } = {}) {
  const lines = [];
  const images = [];
  let chars = 0;

  function push(line) {
    if (chars > maxChars) return false;
    lines.push(line);
    chars += line.length + 1;
    return true;
  }

  function dims(node) {
    const b = node.absoluteBoundingBox;
    return b ? `${Math.round(b.width)}x${Math.round(b.height)}` : '';
  }

  function walk(node, depth) {
    if (!node || node.visible === false) return;
    const ind = '  '.repeat(depth);
    const d = dims(node);
    if (node.type === 'TEXT') {
      const text = String(node.characters || '').replace(/\s+/g, ' ').trim().slice(0, 600);
      if (!text) return;
      const st = node.style || {};
      const bits = [st.fontSize ? `${Math.round(st.fontSize)}px` : null, st.fontWeight ? `w${st.fontWeight}` : null, st.fontFamily || null, solidHex(node.fills), st.textAlignHorizontal && st.textAlignHorizontal !== 'LEFT' ? st.textAlignHorizontal.toLowerCase() : null].filter(Boolean);
      push(`${ind}TEXT "${text}" (${bits.join(', ')})`);
      return;
    }
    if (hasImageFill(node)) {
      const b = node.absoluteBoundingBox || {};
      images.push({ id: node.id, name: node.name, width: Math.round(b.width || 0), height: Math.round(b.height || 0) });
      push(`${ind}IMAGE "${node.name}" ${d} [figma:${node.id}]`);
      return;
    }
    if (CONTAINERS.has(node.type)) {
      const bits = [d];
      if (node.layoutMode && node.layoutMode !== 'NONE') {
        bits.push(`${node.layoutMode === 'HORIZONTAL' ? 'row' : 'column'}${node.layoutWrap === 'WRAP' ? ' wrap' : ''}`);
        if (node.itemSpacing) bits.push(`gap=${Math.round(node.itemSpacing)}`);
        const pad = [node.paddingTop, node.paddingRight, node.paddingBottom, node.paddingLeft].map((v) => Math.round(v || 0));
        if (pad.some(Boolean)) bits.push(`padding=${pad.join('/')}`);
        if (node.primaryAxisAlignItems && node.primaryAxisAlignItems !== 'MIN') bits.push(`justify=${node.primaryAxisAlignItems.toLowerCase()}`);
        if (node.counterAxisAlignItems && node.counterAxisAlignItems !== 'MIN') bits.push(`align=${node.counterAxisAlignItems.toLowerCase()}`);
      }
      const bg = solidHex(node.fills);
      if (bg) bits.push(`bg=${bg}`);
      if (node.cornerRadius) bits.push(`radius=${Math.round(node.cornerRadius)}`);
      if (!push(`${ind}${node.type === 'INSTANCE' ? 'COMPONENT' : node.type} "${node.name}" (${bits.filter(Boolean).join(', ')})`)) return;
      for (const child of node.children || []) walk(child, depth + 1);
      return;
    }
    if (SHAPES.has(node.type)) {
      const b = node.absoluteBoundingBox || {};
      const w = b.width || 0; const h = b.height || 0;
      if (w < 24 && h < 24) return; // tiny decorations
      if (node.type === 'VECTOR' || node.type === 'BOOLEAN_OPERATION') {
        if (w <= 64 && h <= 64) { push(`${ind}ICON "${node.name}" ${d}`); return; }
      }
      const bits = [d, solidHex(node.fills) ? `fill=${solidHex(node.fills)}` : null, node.cornerRadius ? `radius=${Math.round(node.cornerRadius)}` : null, (node.strokes || []).length ? `stroke=${solidHex(node.strokes)}` : null].filter(Boolean);
      push(`${ind}SHAPE ${node.type} "${node.name}" (${bits.join(', ')})`);
    }
  }

  walk(root, 0);
  if (chars > maxChars) lines.push('…(design outline truncated)');
  // Largest images first; drop thumbnails.
  images.sort((a, b) => b.width * b.height - a.width * a.height);
  return { outline: lines.join('\n'), images: images.filter((i) => i.width >= 64 && i.height >= 64) };
}

module.exports = { figma, fileKey, getFileOutline, getNodes, renderNodes, download, listPageFrames, frameToPath, urlForPath, hashNode, summarizeFrame, slugify };
