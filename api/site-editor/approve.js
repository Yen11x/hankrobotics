// POST /api/site-editor/approve — publish a thread's branch: merge into main
// (production) and staging, then close the thread. This is the only place a
// site-editor change reaches production.
const { wrap, httpError, threadIdFrom } = require('../lib/siteEditorHttp');
const db = require('../lib/siteEditorDb');
const gh = require('../lib/github');

const PROD_BRANCH = process.env.SITE_PROD_BRANCH || 'main';
const STAGING_BRANCH = process.env.SITE_STAGING_BRANCH || 'staging';

module.exports = wrap(['POST'], async (req, res) => {
  const id = threadIdFrom(req);
  const thread = await db.getThread(id);
  if (!thread) throw httpError(404, 'Thread not found');
  if (thread.status !== 'open') throw httpError(409, `This request is already ${thread.status}`);
  if (!thread.head_sha) throw httpError(409, 'There are no changes to publish yet');

  const branchSha = await gh.getBranchSha(thread.branch);
  if (!branchSha) throw httpError(409, 'The change branch no longer exists');

  let mergedSha;
  try {
    mergedSha = await gh.mergeBranches(PROD_BRANCH, thread.branch, `Publish site edit #${id}: ${thread.title}`);
  } catch (err) {
    if (err.status === 409) throw httpError(409, 'These changes conflict with the live site (it changed since the edit was made). Start a new request.');
    throw err;
  }
  if (!mergedSha) throw httpError(409, 'Nothing to publish: the live site already contains these changes');

  let stagingMerged = false;
  let stagingError = null;
  try {
    await gh.mergeBranches(STAGING_BRANCH, thread.branch, `Merge site edit #${id} into staging`);
    stagingMerged = true; // null result means staging already contained the change
  } catch (err) {
    stagingError = err.status === 409 ? 'conflict with staging; merge it by hand' : err.message;
  }

  const updated = await db.updateThread(id, { status: 'approved', approved_sha: mergedSha, approved_at: new Date().toISOString() });
  try { await gh.deleteBranch(thread.branch); } catch (err) { console.warn('branch cleanup failed:', err.message); }

  return res.status(200).json({ thread: updated, merged_sha: mergedSha, staging_merged: stagingMerged, staging_error: stagingError });
});
