// Looks up deployments created by the GitHub Action, by git branch or commit.
//
// Env: VERCEL_TOKEN (read access is enough), optional VERCEL_PROJECT_ID / VERCEL_ORG_ID.

const PROJECT_ID = process.env.VERCEL_PROJECT_ID || 'prj_39gg0QVdCTQwUTSAP9b9YzbhLaV4';
const TEAM_ID = process.env.VERCEL_ORG_ID || 'team_oSWyOyp66blhBWFRQHEzt12s';

function mapState(state) {
  switch (state) {
    case 'READY': return 'ready';
    case 'ERROR':
    case 'CANCELED': return 'error';
    default: return 'building'; // QUEUED, BUILDING, INITIALIZING
  }
}

async function listRecentDeployments(limit = 40) {
  const token = process.env.VERCEL_TOKEN;
  if (!token) throw new Error('VERCEL_TOKEN is not set');
  const url = `https://api.vercel.com/v6/deployments?projectId=${PROJECT_ID}&teamId=${TEAM_ID}&limit=${limit}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`Vercel API ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return data.deployments || [];
}

function summarize(d) {
  return {
    state: mapState(d.state || d.readyState),
    url: d.url ? `https://${d.url}` : null,
    sha: (d.meta && d.meta.githubCommitSha) || null,
    ref: (d.meta && d.meta.githubCommitRef) || null,
    target: d.target || null,
    created: d.created || d.createdAt || null,
  };
}

// Latest deployment whose git ref is `ref` (e.g. "edit/12"); optionally only for `sha`.
async function latestForRef(ref, sha) {
  const all = await listRecentDeployments();
  const match = all
    .filter((d) => d.meta && d.meta.githubCommitRef === ref && (!sha || d.meta.githubCommitSha === sha))
    .sort((a, b) => (b.created || 0) - (a.created || 0))[0];
  return match ? summarize(match) : null;
}

// Latest production deployment of a commit sha (after approval).
async function productionForSha(sha) {
  const all = await listRecentDeployments();
  const match = all
    .filter((d) => d.target === 'production' && d.meta && d.meta.githubCommitSha === sha)
    .sort((a, b) => (b.created || 0) - (a.created || 0))[0];
  return match ? summarize(match) : null;
}

module.exports = { latestForRef, productionForSha };
