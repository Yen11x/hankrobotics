// Minimal GitHub REST client for the site editor (Node 22 global fetch).
//
// Env:
//   GITHUB_TOKEN  fine-grained PAT with Contents: read & write on the site repo
//   GITHUB_REPO   "owner/name" (default Yen11x/hankrobotics)

const API = 'https://api.github.com';

function repo() {
  return process.env.GITHUB_REPO || 'Yen11x/hankrobotics';
}

async function gh(method, path, body, opts = {}) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error('GITHUB_TOKEN is not set');
  const res = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'hank-site-editor',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (opts.allow404 && res.status === 404) return null;
  if (res.status === 204) return null;
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
  if (!res.ok) {
    const msg = (data && data.message) || text || res.statusText;
    const err = new Error(`GitHub ${method} ${path} -> ${res.status}: ${msg}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

// Returns the commit SHA a branch points at, or null if the branch does not exist.
async function getBranchSha(branch) {
  const ref = await gh('GET', `/repos/${repo()}/git/ref/heads/${encodeURIComponent(branch)}`, null, { allow404: true });
  return ref ? ref.object.sha : null;
}

async function createBranch(branch, sha) {
  await gh('POST', `/repos/${repo()}/git/refs`, { ref: `refs/heads/${branch}`, sha });
  return sha;
}

async function deleteBranch(branch) {
  try {
    await gh('DELETE', `/repos/${repo()}/git/refs/heads/${encodeURIComponent(branch)}`);
    return true;
  } catch (err) {
    if (err.status === 404 || err.status === 422) return false;
    throw err;
  }
}

async function getCommit(sha) {
  return gh('GET', `/repos/${repo()}/git/commits/${sha}`);
}

// Recursive tree of a commit: [{ path, type: 'blob'|'tree', sha, size }]
async function getTree(commitSha) {
  const commit = await getCommit(commitSha);
  const tree = await gh('GET', `/repos/${repo()}/git/trees/${commit.tree.sha}?recursive=1`);
  return { treeSha: commit.tree.sha, entries: tree.tree, truncated: !!tree.truncated };
}

// Blob content as a Buffer.
async function getBlob(sha) {
  const blob = await gh('GET', `/repos/${repo()}/git/blobs/${sha}`);
  if (blob.encoding === 'base64') return Buffer.from(blob.content, 'base64');
  return Buffer.from(blob.content, 'utf8');
}

// Commit a set of files on top of `baseSha` and move `branch` to the new commit.
// files: [{ path, content: Buffer|string, mode? }]
async function commitFiles({ branch, baseSha, message, files }) {
  const base = await getCommit(baseSha);
  const treeItems = [];
  for (const f of files) {
    const isBuffer = Buffer.isBuffer(f.content);
    const blob = await gh('POST', `/repos/${repo()}/git/blobs`, {
      content: isBuffer ? f.content.toString('base64') : f.content,
      encoding: isBuffer ? 'base64' : 'utf-8',
    });
    treeItems.push({ path: f.path, mode: f.mode || '100644', type: 'blob', sha: blob.sha });
  }
  const tree = await gh('POST', `/repos/${repo()}/git/trees`, { base_tree: base.tree.sha, tree: treeItems });
  const commit = await gh('POST', `/repos/${repo()}/git/commits`, {
    message,
    tree: tree.sha,
    parents: [baseSha],
  });
  await gh('PATCH', `/repos/${repo()}/git/refs/heads/${encodeURIComponent(branch)}`, { sha: commit.sha, force: false });
  return commit.sha;
}

// Fire a repository_dispatch event (starts GitHub Actions workflows listening
// for it). The token needs Contents: write.
async function dispatchEvent(eventType, payload) {
  await gh('POST', `/repos/${repo()}/dispatches`, { event_type: eventType, client_payload: payload || {} });
}

// Merge `head` into `base`. Returns the merge commit SHA, or null when there was
// nothing to merge. Throws with status 409 on a conflict.
async function mergeBranches(base, head, message) {
  const result = await gh('POST', `/repos/${repo()}/merges`, { base, head, commit_message: message });
  return result ? result.sha : null;
}

module.exports = {
  repo,
  dispatchEvent,
  getBranchSha,
  createBranch,
  deleteBranch,
  getCommit,
  getTree,
  getBlob,
  commitFiles,
  mergeBranches,
};
