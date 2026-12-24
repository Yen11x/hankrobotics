// Figma -> website sync.
//
//   scan()       compare the Figma file with figma_pages; queue new/changed frames
//   buildNext()  claim one queued frame and have the site agent build its page on
//                a site-editor thread (branch edit/<thread>, preview deploy, the
//                admin approves in /admin-site-editor.html)
//   buildAll()   drain the queue (run from GitHub Actions or the CLI, not from a
//                serverless function: one page takes several minutes)
//
// First scan of a file only records the frames that already exist ("skipped")
// so connecting a mature design file does not rebuild the whole website. From
// then on every new frame, and every frame whose design changes, is built.

const figma = require('./figma');
const fdb = require('./figmaDb');
const sdb = require('./siteEditorDb');
const gh = require('./github');
const { postToThread } = require('./siteEditorPost');

const BUILD_MAX_TOKENS = Number(process.env.FIGMA_BUILD_MAX_TOKENS) || 64000;
const MAX_IMAGES = Number(process.env.FIGMA_MAX_IMAGES) || 8;
const MAX_IMAGE_BYTES = 4.5 * 1024 * 1024;
const DISPATCH_EVENT = 'figma-sync';

function figmaLink(fileKey, nodeId) {
  return `https://www.figma.com/design/${fileKey}?node-id=${encodeURIComponent(String(nodeId).replace(':', '-'))}`;
}

// --- scan -------------------------------------------------------------------

async function scan({ fileKey, canvas } = {}) {
  fileKey = fileKey || figma.fileKey();
  await fdb.ensureSchema();
  const file = await figma.getFileOutline(fileKey);
  const frames = figma.listPageFrames(file, canvas);
  const baseline = (await fdb.countByFile(fileKey)) === 0;
  const nodes = frames.length ? await figma.getNodes(fileKey, frames.map((f) => f.id)) : {};

  const summary = { file: file.name, version: file.version, last_modified: file.lastModified, baseline, frames: frames.length, new: 0, changed: 0, skipped: 0, ignored: [] };
  for (const frame of frames) {
    const node = nodes[frame.id];
    if (!node) continue;
    const hash = figma.hashNode(node);
    const existing = await fdb.getByNode(fileKey, frame.id);
    if (!existing) {
      const status = !frame.path ? 'ignored' : baseline ? 'skipped' : 'pending';
      await fdb.insertFrame(fileKey, frame, hash, status);
      if (status === 'pending') summary.new++;
      else if (status === 'skipped') summary.skipped++;
      else summary.ignored.push(frame.name);
      continue;
    }
    const contentChanged = existing.content_hash !== hash;
    const becameBuildable = !!frame.path && !existing.path;
    if (contentChanged || becameBuildable || existing.name !== frame.name || existing.path !== frame.path) {
      await fdb.markChanged(existing.id, frame, hash, contentChanged || becameBuildable);
      if ((contentChanged || becameBuildable) && frame.path) summary.changed++;
    }
  }
  summary.pending = await fdb.countPending(fileKey);
  return summary;
}

// --- build ------------------------------------------------------------------

function attachment(name, type, buffer) {
  return { name, type, data: buffer.toString('base64'), size: buffer.length };
}

function instruction(row, { outline, width, height, imageCount, previouslyBuilt }) {
  const url = figma.urlForPath(row.path);
  const head = previouslyBuilt
    ? `The Figma design for the page ${url} changed. Update the page file ${row.path} so it matches the new design (attached). Keep the <head>, navigation bar and footer; change the content sections, text and images to match. If the file does not exist any more, build it as a new page as described below.`
    : `Build a new website page from the attached Figma design. Create it at ${row.path} (URL ${url}). If that file already exists, update it in place to match the design instead of creating a new file.`;
  const lines = [
    head,
    '',
    `Design: Figma frame "${row.name}" on page "${row.canvas || ''}" (${width}x${height}px) — ${figmaLink(row.file_key, row.node_id)}`,
    `Attachments: upload_1 is a full render of the design.${imageCount ? ` upload_2 to upload_${imageCount + 1} are the images used in the design, largest first; stage the ones you place with add_uploaded_file.` : ' No separate images were exported; reuse fitting images already on the site.'}`,
    '',
    'How to build it:',
    '1. list_pages and pick the closest existing page as the template (a service page under services/ for a service, a city page for a location, about.html otherwise). clone_file it to the target path.',
    '2. read_file the clone to find where the navigation bar ends and the footer begins, then replace_lines that whole range with sections that implement the design, top to bottom. Keep <head>, nav and footer; update <title>, meta description, og:/twitter: tags and the canonical link for the new URL.',
    '3. Use the exact text from the design outline below (headings, paragraphs, buttons, labels). Do not add prices, statistics or claims that are not in the design.',
    '4. Match the layout, colours, spacing and type scale with existing site classes where they fit and a <style> block in the page for the rest; make it responsive.',
    '5. Exactly one <h1>. Links in the design should point at existing site pages where the target is obvious (home, contact, services), otherwise at /contact.',
    '',
    'Design outline (structure, text, sizes, colours; indentation = nesting):',
    outline || '(empty frame)',
  ];
  return lines.join('\n');
}

async function buildPage(row) {
  const nodes = await figma.getNodes(row.file_key, [row.node_id]);
  const node = nodes[row.node_id];
  if (!node) {
    const err = new Error('The frame no longer exists in Figma');
    err.permanent = true;
    throw err;
  }
  const hash = figma.hashNode(node);
  const { outline, images } = figma.summarizeFrame(node);
  const box = node.absoluteBoundingBox || {};
  const width = Math.round(box.width || 0);
  const height = Math.round(box.height || 0);

  const attachments = [];
  const scale = Math.max(0.1, Math.min(1, 7800 / Math.max(width, height, 1)));
  const render = await figma.renderNodes(row.file_key, [row.node_id], { format: 'jpg', scale: Number(scale.toFixed(2)) });
  if (render[row.node_id]) {
    const { buffer } = await figma.download(render[row.node_id]);
    attachments.push(attachment(`${figma.slugify(row.name) || 'page'}-design.jpg`, 'image/jpeg', buffer));
  }

  const picks = images.slice(0, MAX_IMAGES);
  const large = picks.filter((i) => Math.max(i.width, i.height) > 600);
  const small = picks.filter((i) => Math.max(i.width, i.height) <= 600);
  const urls = {};
  if (large.length) Object.assign(urls, await figma.renderNodes(row.file_key, large.map((i) => i.id), { format: 'jpg', scale: Math.min(1, 2000 / Math.max(...large.map((i) => Math.max(i.width, i.height)))) }));
  if (small.length) Object.assign(urls, await figma.renderNodes(row.file_key, small.map((i) => i.id), { format: 'png', scale: 2 }));
  let imageCount = 0;
  for (const img of picks) {
    if (!urls[img.id]) continue;
    try {
      const { buffer, type } = await figma.download(urls[img.id]);
      if (buffer.length > MAX_IMAGE_BYTES) continue;
      const isPng = /png/.test(type);
      attachments.push(attachment(`${figma.slugify(img.name) || 'image'}-${++imageCount}.${isPng ? 'png' : 'jpg'}`, isPng ? 'image/png' : 'image/jpeg', buffer));
    } catch (err) {
      console.warn(`figma image ${img.id} skipped: ${err.message}`);
    }
  }

  await sdb.ensureSchema();
  const thread = await sdb.createThread(`Figma: ${row.name}`.slice(0, 120));
  const text = instruction(row, { outline, width, height, imageCount, previouslyBuilt: !!row.built_hash });
  const result = await postToThread({ thread, text, attachments, agent: { maxTokens: BUILD_MAX_TOKENS }, source: 'figma' });

  let status;
  if (result.error) status = row.attempts >= 3 ? 'failed' : 'pending';
  else if (result.commit_sha) status = 'built';
  else status = 'attention';
  const page = await fdb.finish(row.id, {
    status,
    threadId: thread.id,
    builtHash: hash,
    error: result.error || (status === 'attention' ? String(result.text || '').slice(0, 1000) : null),
  });
  return { page, thread_id: thread.id, branch: result.branch, commit_sha: result.commit_sha || null, reply: result.text || null, error: result.error || null };
}

async function buildNext({ fileKey } = {}) {
  fileKey = fileKey || figma.fileKey();
  await fdb.ensureSchema();
  await fdb.resetStale();
  const row = await fdb.claimNext(fileKey);
  if (!row) return null;
  try {
    return await buildPage(row);
  } catch (err) {
    console.error(`figma build of "${row.name}" failed:`, err);
    const page = await fdb.finish(row.id, { status: err.permanent || row.attempts >= 3 ? 'failed' : 'pending', error: err.message });
    return { page, error: err.message };
  }
}

async function buildAll({ fileKey, max = 50, onResult } = {}) {
  const results = [];
  for (let i = 0; i < max; i++) {
    const r = await buildNext({ fileKey });
    if (!r) break;
    results.push(r);
    if (onResult) onResult(r);
  }
  return results;
}

// Queue a specific frame by node id or (case-insensitive) frame name.
async function queueFrame({ fileKey, ref } = {}) {
  fileKey = fileKey || figma.fileKey();
  await fdb.ensureSchema();
  let rows = await fdb.listPages(fileKey);
  let row = rows.find((r) => r.node_id === ref) || rows.find((r) => r.name.toLowerCase() === String(ref).toLowerCase());
  if (!row) {
    await scan({ fileKey });
    rows = await fdb.listPages(fileKey);
    row = rows.find((r) => r.node_id === ref) || rows.find((r) => r.name.toLowerCase() === String(ref).toLowerCase());
  }
  if (!row) throw new Error(`No Figma frame named or with id "${ref}" in file ${fileKey}`);
  if (!row.path) throw new Error(`Frame "${row.name}" is not buildable (names starting with _ or . or tagged [draft]/[wip] are ignored)`);
  const updated = await fdb.requeue(row.id);
  if (!updated) throw new Error(`Frame "${row.name}" is being built right now`);
  return updated;
}

// Ask GitHub Actions to run the builder (.github/workflows/figma-sync.yml).
async function dispatchBuilds(fileKey) {
  if (!process.env.GITHUB_TOKEN) return false;
  try {
    await gh.dispatchEvent(DISPATCH_EVENT, { file_key: fileKey });
    return true;
  } catch (err) {
    console.error('figma: GitHub dispatch failed:', err.message);
    return false;
  }
}

// Webhook / cron entry: scan, then hand pending builds to GitHub Actions.
async function syncAndDispatch({ fileKey, canvas } = {}) {
  const summary = await scan({ fileKey, canvas });
  summary.dispatched = summary.pending > 0 ? await dispatchBuilds(fileKey || figma.fileKey()) : false;
  return summary;
}

module.exports = { scan, buildPage, buildNext, buildAll, queueFrame, dispatchBuilds, syncAndDispatch, instruction, figmaLink };
