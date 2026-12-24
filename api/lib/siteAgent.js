// The site-editing agent: a Claude tool loop that reads pages from the git
// repository, applies exact text edits and image uploads in memory, validates
// the result and commits it to the thread's branch. Publishing to production
// is NOT done here; see api/site-editor/approve.js.

const Anthropic = require('@anthropic-ai/sdk');
const path = require('path');
const gh = require('./github');

const PROD_BRANCH = process.env.SITE_PROD_BRANCH || 'main';
const MODEL = process.env.SITE_AGENT_MODEL || 'claude-opus-5-5';
const EFFORT = process.env.SITE_AGENT_EFFORT || 'high';
const MAX_ITERATIONS = 30;
const DEFAULT_MAX_TOKENS = Number(process.env.SITE_AGENT_MAX_TOKENS) || 16000;
const MAX_FILES_PER_COMMIT = 40;
const READ_MAX_LINES = 400;
const SEARCH_MAX_FILES = 40;

// ---------------------------------------------------------------------------
// Path policy
// ---------------------------------------------------------------------------

function normalizePath(p) {
  if (typeof p !== 'string') return null;
  let s = p.trim().replace(/\\/g, '/').replace(/^\.?\//, '');
  if (!s || s.includes('\0')) return null;
  const parts = s.split('/');
  if (parts.some((seg) => seg === '' || seg === '.' || seg === '..')) return null;
  return s;
}

const DENIED_PREFIXES = ['api/', '.github/', '.vercel/', 'node_modules/', 'db/', 'whatsapp-bridge/', 'docs/'];
const DENIED_FILES = new Set(['server.js', 'vercel.json', 'package.json', 'package-lock.json', '.vercelignore', '.gitignore', '.env.example']);

function isEditablePath(p) {
  const s = normalizePath(p);
  if (!s) return false;
  if (DENIED_FILES.has(s)) return false;
  if (DENIED_PREFIXES.some((pre) => s.startsWith(pre))) return false;
  const base = path.posix.basename(s);
  if (/\.html$/i.test(s)) return !/^admin/i.test(base);
  if (/^css\/[^/]+\.css$/i.test(s)) return true;
  if (/^js\/[^/]+\.js$/i.test(s)) return !/^admin/i.test(base);
  return false;
}

function isUploadPath(p) {
  const s = normalizePath(p);
  return !!s && /^images\/uploads\/\d{4}-\d{2}\/[A-Za-z0-9][A-Za-z0-9._-]*\.(jpe?g|png|webp|gif|pdf)$/i.test(s);
}

function isReadablePath(p) {
  const s = normalizePath(p);
  if (!s) return false;
  if (DENIED_PREFIXES.some((pre) => s.startsWith(pre))) return false;
  if (/(^|\/)admin[^/]*\.(html|js)$/i.test(s)) return false; // admin pages and scripts are never shown to the agent
  return /\.(html|css|js|txt|xml|json|md)$/i.test(s) && !DENIED_FILES.has(s);
}

// ---------------------------------------------------------------------------
// HTML sanity checks (run before committing)
// ---------------------------------------------------------------------------

function count(re, s) { return (s.match(re) || []).length; }

function checkHtml(filePath, before, after) {
  const problems = [];
  if (!after || !after.trim()) problems.push('file would be empty');
  const h1b = before ? count(/<h1[\s>]/gi, before) : 1;
  const h1a = count(/<h1[\s>]/gi, after);
  if (h1b === 1 && h1a !== 1) problems.push(`expected exactly one <h1>, found ${h1a}`);
  const tb = before ? count(/<title>/gi, before) : 1;
  const ta = count(/<title>/gi, after);
  if (tb >= 1 && ta !== tb) problems.push(`expected ${tb} <title> element(s), found ${ta}`);
  const mo = count(/<main[\s>]/gi, after);
  const mc = count(/<\/main>/gi, after);
  if (mo !== mc) problems.push(`unbalanced <main>: ${mo} opening vs ${mc} closing`);
  const emptyB = before ? count(/\b(href|src)=""/gi, before) : 0;
  const emptyA = count(/\b(href|src)=""/gi, after);
  if (emptyA > emptyB) problems.push('introduced an empty href="" or src=""');
  if (before && /<\/html>/i.test(before) && !/<\/html>/i.test(after)) problems.push('missing </html>');
  if (before && /<\/body>/i.test(before) && !/<\/body>/i.test(after)) problems.push('missing </body>');
  if (before && after.length < before.length * 0.5) problems.push('file shrank by more than half; refusing a destructive rewrite');
  return problems;
}

// ---------------------------------------------------------------------------
// Tools
// ---------------------------------------------------------------------------

const TOOLS = [
  {
    name: 'list_pages',
    description: 'List the editable files of the website (HTML pages, css/, js/). Returns one path per line. Use path_filter to narrow (substring match, case-insensitive).',
    input_schema: { type: 'object', properties: { path_filter: { type: 'string', description: 'Optional substring to filter paths, e.g. "locations/" or "pinecrest"' } }, required: [], additionalProperties: false },
  },
  {
    name: 'read_file',
    description: `Read a file from the site with line numbers. Returns at most ${READ_MAX_LINES} lines per call; use start_line to page through long files.`,
    input_schema: { type: 'object', properties: { path: { type: 'string' }, start_line: { type: 'integer', minimum: 1 }, end_line: { type: 'integer', minimum: 1 } }, required: ['path'], additionalProperties: false },
  },
  {
    name: 'search_files',
    description: 'Search the site files for a text snippet (case-insensitive, literal). Returns matching lines as path:line: text. Use path_filter to limit which files are searched; searches at most 40 files per call, so narrow it when you can.',
    input_schema: { type: 'object', properties: { query: { type: 'string', minLength: 2 }, path_filter: { type: 'string' } }, required: ['query'], additionalProperties: false },
  },
  {
    name: 'replace_in_file',
    description: 'Replace text in a file. old_text must appear EXACTLY once in the current file content (include enough surrounding text to make it unique). Changes are staged in memory until the end of the turn, then committed together.',
    input_schema: { type: 'object', properties: { path: { type: 'string' }, old_text: { type: 'string', minLength: 1 }, new_text: { type: 'string' } }, required: ['path', 'old_text', 'new_text'], additionalProperties: false },
  },
  {
    name: 'create_file',
    description: 'Create a NEW file (for example a new page). Fails if the file already exists. Only HTML/CSS/JS paths allowed by the editing policy.',
    input_schema: { type: 'object', properties: { path: { type: 'string' }, content: { type: 'string', minLength: 1 } }, required: ['path', 'content'], additionalProperties: false },
  },
  {
    name: 'clone_file',
    description: 'Copy an existing page to a NEW path (staged). Use this to start a new page from the closest existing page so the <head>, navigation bar and footer stay identical, then rewrite the content between them with replace_lines. Fails if the target exists.',
    input_schema: { type: 'object', properties: { source_path: { type: 'string' }, path: { type: 'string', description: 'New file path, e.g. services/drone-roof-cleaning.html' } }, required: ['source_path', 'path'], additionalProperties: false },
  },
  {
    name: 'replace_lines',
    description: 'Replace an inclusive range of lines (1-based, as shown by read_file) with new_text. Use it for large replacements such as swapping the whole content between the navigation and the footer of a page. Read the file first in this turn; line numbers change after each edit, so read again before another replace_lines on the same file.',
    input_schema: { type: 'object', properties: { path: { type: 'string' }, start_line: { type: 'integer', minimum: 1 }, end_line: { type: 'integer', minimum: 1 }, new_text: { type: 'string' } }, required: ['path', 'start_line', 'end_line', 'new_text'], additionalProperties: false },
  },
  {
    name: 'add_uploaded_file',
    description: 'Stage a file the admin attached to this message so it can be referenced from a page. Returns the URL path to use (for example /images/uploads/2026-12/pool-deck.jpg). Call this before pointing an <img src> or link at the upload.',
    input_schema: { type: 'object', properties: { upload_id: { type: 'string', description: 'The id listed in the attachments note, e.g. upload_1' }, filename: { type: 'string', description: 'Desired file name without folder, e.g. pinecrest-pool-deck.jpg' } }, required: ['upload_id', 'filename'], additionalProperties: false },
  },
  {
    name: 'discard_changes',
    description: 'Drop all staged changes of this turn (use if you realise the request cannot be completed safely).',
    input_schema: { type: 'object', properties: {}, required: [], additionalProperties: false },
  },
];

const SYSTEM_PROMPT = `You are the website editor for Hank Robotics (hankrobotics.com), a Miami drone cleaning company. You make changes to the site's files on behalf of an admin who is not a developer.

About the site
- A static site exported from Webflow: ~200 standalone HTML pages (home = index.html, services under services/, cities under locations/ and under folders like roof-cleaning/florida/<city>.html), shared CSS in css/, scripts in js/, images in images/. Clean URLs: /services/roof-cleaning is services/roof-cleaning.html.
- The navigation bar and footer are copied into every page, so a nav/footer change means editing every page. Do that only when the admin explicitly asks for a site-wide change, and keep it to at most 40 files per request.
- Pages use inline styles and Webflow classes. Brand colours: black backgrounds, neon yellow #E2F830 accents, white text. Body font Libre Franklin for the newer sections.

How to work
1. Find the right page and the exact section first: use list_pages, search_files and read_file. Never edit text you have not read in this turn.
2. Make the smallest change that fulfils the request with replace_in_file. Keep the surrounding HTML structure, classes and attributes intact. Do not rewrite whole pages or sections unless asked.
3. Swapping a picture: stage the attachment with add_uploaded_file, then change the <img src> (and update alt text to describe the new image). Keep existing width/height/loading attributes.
4. Changing text: match the existing tone and capitalisation; if the same text appears on several pages, ask whether to change all of them unless the admin already said so.
5. Prices and facts: change exactly what was asked; do not invent new figures.
6. If the request is ambiguous, could affect many pages, or you cannot find the section, ask a short clarifying question instead of guessing. Make no changes in that turn.
7. Never touch admin pages, API code, configuration or scripts under js/admin*. The system refuses those paths anyway.
8. Work in the admin's language (English unless they write otherwise).

Building a new page from a design (for example a Figma frame sent by the Figma sync)
- Start from the closest existing page: clone_file it to the new path (services/ for a service, locations/ or <service>/florida/<city>.html for a city page, about.html for anything else). Then read the clone and use replace_lines to swap everything between the end of the navigation bar and the start of the footer for sections that implement the design. Keep <head>, nav and footer; update <title>, meta description, og/twitter tags and the canonical link for the new URL.
- Use the exact headings, copy, buttons and image placement from the design; do not invent prices, statistics or claims that are not in it. Reproduce the layout, colours and spacing with existing site classes where they fit and a <style> block in the page for the rest. Mobile must work (max-width media queries, flexible grids).
- Images attached with the design must be staged with add_uploaded_file and referenced with descriptive alt text; where the design has an image you were not given, use an existing site image that fits or a neutral dark block.
- Exactly one <h1>. Phone number, address and legal names must match the rest of the site.
- Reply with 1 to 4 sentences describing the page you built; the Figma sync forwards your reply to the admin.

Reply format
- When you made changes: 1 to 4 short sentences in plain language saying what changed and where (page names, not file paths or tool names). The interface shows the admin a preview link and a publish button, so do not mention branches, commits, previews or publishing.
- When you did not change anything: say why, or ask your question.
- No markdown headings, no code blocks, no bullet lists longer than four items.`;

// ---------------------------------------------------------------------------
// Attachment helpers
// ---------------------------------------------------------------------------

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const DOC_TYPES = new Set(['application/pdf']);
const TEXT_TYPES = new Set(['text/plain', 'text/markdown']);
const EXT_BY_TYPE = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'application/pdf': 'pdf' };

function slugifyFilename(name, fallbackExt) {
  const base = String(name || '').trim().replace(/^.*[\\/]/, '');
  let ext = (base.match(/\.([A-Za-z0-9]+)$/) || [])[1];
  let stem = ext ? base.slice(0, -(ext.length + 1)) : base;
  ext = (ext || fallbackExt || 'bin').toLowerCase().replace('jpeg', 'jpg');
  stem = stem.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'upload';
  return `${stem}.${ext}`;
}

function attachmentBlocks(attachments) {
  const blocks = [];
  attachments.forEach((a, i) => {
    if (IMAGE_TYPES.has(a.type) && a.type !== 'image/gif') {
      blocks.push({ type: 'image', source: { type: 'base64', media_type: a.type, data: a.data } });
    } else if (DOC_TYPES.has(a.type)) {
      blocks.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: a.data }, title: a.name });
    } else if (TEXT_TYPES.has(a.type)) {
      const text = Buffer.from(a.data, 'base64').toString('utf8').slice(0, 60000);
      blocks.push({ type: 'text', text: `Attached text file ${a.name} (upload_${i + 1}):\n\n${text}` });
    }
  });
  return blocks;
}

function attachmentsNote(attachments) {
  if (!attachments.length) return '';
  const lines = attachments.map((a, i) => `- upload_${i + 1}: ${a.name} (${a.type}, ${Math.round(a.size / 1024)} KB)`);
  return `\n\nAttachments available to add_uploaded_file:\n${lines.join('\n')}`;
}

// ---------------------------------------------------------------------------
// Agent run
// ---------------------------------------------------------------------------

/**
 * @param {object} opts
 * @param {object} opts.thread   { id, branch, head_sha }
 * @param {Array}  opts.history  prior messages [{ role: 'user'|'assistant', content: string }]
 * @param {string} opts.text     the new admin message
 * @param {Array}  opts.attachments [{ name, type, data (base64), size }]
 * @param {object} [opts.deps]   injectable { client, gh } for tests
 */
async function runSiteAgent({ thread, history, text, attachments = [], deps = {}, maxTokens }) {
  const client = deps.client || new Anthropic();
  const maxOutputTokens = Math.max(4000, Math.min(Number(maxTokens) || DEFAULT_MAX_TOKENS, 128000));
  const git = deps.gh || gh;

  // --- repository snapshot for this run -----------------------------------
  const branchSha = await git.getBranchSha(thread.branch);
  const baseSha = branchSha || (await git.getBranchSha(PROD_BRANCH));
  if (!baseSha) throw new Error(`Branch ${PROD_BRANCH} not found in the repository`);
  const { entries } = await git.getTree(baseSha);
  const tree = new Map();
  for (const e of entries) if (e.type === 'blob') tree.set(e.path, e);

  const blobCache = new Map(); // path -> string (text files)
  const staged = new Map();    // path -> { content: string|Buffer, before: string|null, action }

  async function readText(p) {
    if (staged.has(p) && typeof staged.get(p).content === 'string') return staged.get(p).content;
    if (blobCache.has(p)) return blobCache.get(p);
    const entry = tree.get(p);
    if (!entry) return null;
    const buf = await git.getBlob(entry.sha);
    const s = buf.toString('utf8');
    blobCache.set(p, s);
    return s;
  }

  function editablePaths(filter) {
    const f = (filter || '').toLowerCase();
    const out = [];
    for (const p of tree.keys()) {
      if (!isEditablePath(p)) continue;
      if (f && !p.toLowerCase().includes(f)) continue;
      out.push(p);
    }
    for (const [p, s] of staged) if (s.action === 'added' && (!f || p.toLowerCase().includes(f))) out.push(p);
    return out.sort();
  }

  async function mapLimit(items, limit, fn) {
    const results = new Array(items.length);
    let next = 0;
    async function worker() {
      while (next < items.length) { const i = next++; results[i] = await fn(items[i], i); }
    }
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
    return results;
  }

  // --- tool implementations -------------------------------------------------
  const tools = {
    async list_pages({ path_filter }) {
      const paths = editablePaths(path_filter);
      if (!paths.length) return 'No files match.';
      return `${paths.length} files:\n${paths.slice(0, 400).join('\n')}${paths.length > 400 ? '\n…(truncated, use path_filter)' : ''}`;
    },

    async read_file({ path: p, start_line, end_line }) {
      const np = normalizePath(p);
      if (!np || !isReadablePath(np)) throw new Error(`Cannot read ${p}: not a readable site file`);
      const content = await readText(np);
      if (content === null) throw new Error(`File not found: ${np}`);
      const lines = content.split('\n');
      const start = Math.max(1, start_line || 1);
      let end = end_line ? Math.min(end_line, lines.length) : Math.min(lines.length, start + READ_MAX_LINES - 1);
      if (end - start + 1 > READ_MAX_LINES) end = start + READ_MAX_LINES - 1;
      const slice = lines.slice(start - 1, end).map((l, i) => `${start + i}: ${l}`);
      const more = end < lines.length ? `\n…(${lines.length - end} more lines; call again with start_line=${end + 1})` : '';
      return `${np} (${lines.length} lines)\n${slice.join('\n')}${more}`;
    },

    async search_files({ query, path_filter }) {
      const q = String(query).toLowerCase();
      let paths = editablePaths(path_filter).filter((p) => /\.(html|css|js)$/i.test(p));
      const truncated = paths.length > SEARCH_MAX_FILES;
      paths = paths.slice(0, SEARCH_MAX_FILES);
      const hits = [];
      await mapLimit(paths, 8, async (p) => {
        const content = await readText(p);
        if (!content) return;
        const lines = content.split('\n');
        for (let i = 0; i < lines.length && hits.length < 80; i++) {
          if (lines[i].toLowerCase().includes(q)) hits.push(`${p}:${i + 1}: ${lines[i].trim().slice(0, 240)}`);
        }
      });
      const head = truncated ? `Searched the first ${SEARCH_MAX_FILES} matching files only; narrow with path_filter.\n` : '';
      return head + (hits.length ? hits.sort().join('\n') : 'No matches.');
    },

    async replace_in_file({ path: p, old_text, new_text }) {
      const np = normalizePath(p);
      if (!np || !isEditablePath(np)) throw new Error(`Editing ${p} is not allowed`);
      const content = await readText(np);
      if (content === null) throw new Error(`File not found: ${np}`);
      const occurrences = content.split(old_text).length - 1;
      if (occurrences !== 1) throw new Error(`old_text occurs ${occurrences} times in ${np}; it must occur exactly once. Include more surrounding text.`);
      const updated = content.replace(old_text, () => new_text);
      const prev = staged.get(np);
      staged.set(np, { content: updated, before: prev ? prev.before : content, action: prev ? prev.action : 'modified' });
      return `Replaced in ${np}.`;
    },

    async create_file({ path: p, content }) {
      const np = normalizePath(p);
      if (!np || !isEditablePath(np)) throw new Error(`Creating ${p} is not allowed`);
      if (tree.has(np) || staged.has(np)) throw new Error(`${np} already exists`);
      staged.set(np, { content, before: null, action: 'added' });
      return `Created ${np} (staged).`;
    },

    async clone_file({ source_path, path: p }) {
      const src = normalizePath(source_path);
      const np = normalizePath(p);
      if (!src || !isReadablePath(src) || !/\.html$/i.test(src)) throw new Error(`Cannot clone ${source_path}: not a readable page`);
      if (!np || !isEditablePath(np)) throw new Error(`Creating ${p} is not allowed`);
      if (tree.has(np) || staged.has(np)) throw new Error(`${np} already exists`);
      const content = await readText(src);
      if (content === null) throw new Error(`File not found: ${src}`);
      staged.set(np, { content, before: null, action: 'added' });
      return `Created ${np} as a copy of ${src} (${content.split('\n').length} lines, staged). Read it, then replace_lines the content between the navigation and the footer.`;
    },

    async replace_lines({ path: p, start_line, end_line, new_text }) {
      const np = normalizePath(p);
      if (!np || !isEditablePath(np)) throw new Error(`Editing ${p} is not allowed`);
      const content = await readText(np);
      if (content === null) throw new Error(`File not found: ${np}`);
      const lines = content.split('\n');
      const start = Number(start_line); const end = Number(end_line);
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start || end > lines.length) {
        throw new Error(`Invalid line range ${start_line}-${end_line}; the file has ${lines.length} lines`);
      }
      const updated = [...lines.slice(0, start - 1), ...String(new_text || '').split('\n'), ...lines.slice(end)].join('\n');
      const prev = staged.get(np);
      staged.set(np, { content: updated, before: prev ? prev.before : content, action: prev ? prev.action : 'modified' });
      return `Replaced lines ${start}-${end} of ${np}; the file now has ${updated.split('\n').length} lines.`;
    },

    async add_uploaded_file({ upload_id, filename }) {
      const idx = Number(String(upload_id).replace(/^upload_/, '')) - 1;
      const a = attachments[idx];
      if (!a) throw new Error(`Unknown upload_id ${upload_id}`);
      const ext = EXT_BY_TYPE[a.type];
      if (!ext) throw new Error(`Attachment type ${a.type} cannot be added to the site`);
      const now = new Date();
      const folder = `images/uploads/${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
      let name = slugifyFilename(filename || a.name, ext);
      if (!name.toLowerCase().endsWith(`.${ext}`) && !(ext === 'jpg' && name.toLowerCase().endsWith('.jpeg'))) name = name.replace(/\.[^.]+$/, '') + `.${ext}`;
      let target = `${folder}/${name}`;
      let n = 2;
      while (tree.has(target) || staged.has(target)) { target = `${folder}/${name.replace(/(\.[^.]+)$/, `-${n}$1`)}`; n++; }
      if (!isUploadPath(target)) throw new Error(`Invalid upload path ${target}`);
      staged.set(target, { content: Buffer.from(a.data, 'base64'), before: null, action: 'added' });
      return `Staged ${target}. Reference it as /${target}`;
    },

    async discard_changes() {
      staged.clear();
      return 'All staged changes dropped.';
    },
  };

  // --- conversation ----------------------------------------------------------
  const messages = [];
  for (const m of history) {
    if ((m.role === 'user' || m.role === 'assistant') && m.content && m.content.trim()) {
      messages.push({ role: m.role, content: m.content });
    }
  }
  const userContent = [...attachmentBlocks(attachments), { type: 'text', text: (text || '(no text)') + attachmentsNote(attachments) }];
  messages.push({ role: 'user', content: userContent });

  const usage = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, iterations: 0 };
  const useFallbacks = process.env.SITE_AGENT_FALLBACKS !== 'off';
  let finalText = '';
  let validationRetries = 0;

  for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
    usage.iterations++;
    const params = {
      model: MODEL,
      max_tokens: maxOutputTokens,
      system: [{ type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
      tools: TOOLS,
      messages,
      output_config: { effort: EFFORT },
    };
    // Streaming lets a single response carry a whole page (tens of thousands of
    // tokens) without tripping the SDK's non-streaming timeout guard.
    let response;
    if (useFallbacks) {
      response = await client.beta.messages.stream({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }).finalMessage();
    } else {
      response = await client.messages.stream(params).finalMessage();
    }
    if (response.usage) {
      usage.input_tokens += response.usage.input_tokens || 0;
      usage.output_tokens += response.usage.output_tokens || 0;
      usage.cache_read_input_tokens += response.usage.cache_read_input_tokens || 0;
    }

    const textBlocks = response.content.filter((b) => b.type === 'text').map((b) => b.text);
    if (textBlocks.length) finalText = textBlocks.join('\n').trim();

    if (response.stop_reason === 'pause_turn') {
      messages.push({ role: 'assistant', content: response.content });
      continue;
    }
    if (response.stop_reason === 'refusal') {
      staged.clear();
      finalText = finalText || 'I cannot help with that request.';
      break;
    }
    if (response.stop_reason === 'max_tokens') {
      staged.clear();
      throw new Error('The model response was cut off (max_tokens); no changes were made. Try a smaller request.');
    }

    const toolUses = response.content.filter((b) => b.type === 'tool_use');
    if (response.stop_reason !== 'tool_use' || toolUses.length === 0) {
      // end_turn: validate staged changes; give the model a chance to fix problems.
      const problems = [];
      for (const [p, s] of staged) {
        if (/\.html$/i.test(p) && typeof s.content === 'string') {
          for (const prob of checkHtml(p, s.before, s.content)) problems.push(`${p}: ${prob}`);
        }
      }
      if (problems.length && validationRetries < 2) {
        validationRetries++;
        messages.push({ role: 'assistant', content: response.content });
        messages.push({ role: 'user', content: `Validation failed for your staged changes:\n${problems.join('\n')}\nFix these with replace_in_file, or call discard_changes and explain.` });
        continue;
      }
      if (problems.length) {
        staged.clear();
        finalText = `I could not complete this safely (${problems.join('; ')}). No changes were made.`;
      }
      break;
    }

    messages.push({ role: 'assistant', content: response.content });
    const results = [];
    for (const tu of toolUses) {
      const impl = tools[tu.name];
      let content;
      let isError = false;
      try {
        if (!impl) throw new Error(`Unknown tool ${tu.name}`);
        const input = tu.input && typeof tu.input === 'object' ? tu.input : {};
        content = await impl(input);
      } catch (err) {
        isError = true;
        content = `Error: ${err.message}`;
      }
      results.push({ type: 'tool_result', tool_use_id: tu.id, content: String(content), is_error: isError || undefined });
    }
    messages.push({ role: 'user', content: results });
  }

  // --- commit ---------------------------------------------------------------
  const changes = [...staged.entries()].map(([p, s]) => ({ path: p, action: s.action }));
  let commitSha = null;
  if (staged.size) {
    if (staged.size > MAX_FILES_PER_COMMIT) {
      throw new Error(`Too many files changed in one request (${staged.size}); limit is ${MAX_FILES_PER_COMMIT}. Nothing was committed.`);
    }
    if (!branchSha) await git.createBranch(thread.branch, baseSha);
    const firstLine = (thread.title && thread.title !== 'New request' ? thread.title : (text || 'Site edit')).split('\n')[0].trim().slice(0, 72);
    const message = `Site editor: ${firstLine}\n\nThread #${thread.id} via the admin site editor.`;
    commitSha = await git.commitFiles({
      branch: thread.branch,
      baseSha,
      message,
      files: [...staged.entries()].map(([p, s]) => ({ path: p, content: s.content })),
    });
  }

  return { text: finalText || (changes.length ? 'Done.' : 'No changes were made.'), changes, commitSha, baseSha, usage };
}

module.exports = { runSiteAgent, isEditablePath, isUploadPath, isReadablePath, checkHtml, normalizePath, slugifyFilename, TOOLS, SYSTEM_PROMPT };
