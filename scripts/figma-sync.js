#!/usr/bin/env node
// Figma -> website sync, command line (also what GitHub Actions runs).
//
//   node scripts/figma-sync.js             scan the Figma file, then build every queued page
//   node scripts/figma-sync.js scan        scan only (report new / changed frames)
//   node scripts/figma-sync.js build [N]   build up to N queued pages (default: all)
//   node scripts/figma-sync.js queue <frame name or node id>   queue one frame and build it
//   node scripts/figma-sync.js list        show every frame the sync knows about
//
// Env: FIGMA_TOKEN, FIGMA_FILE_KEY, [FIGMA_CANVAS], DATABASE_URL, ANTHROPIC_API_KEY,
//      GITHUB_TOKEN (Contents: write), [GITHUB_REPO]. The FRAME env var is an
//      alternative to the `queue` argument (used by workflow_dispatch).
require('dotenv').config();
const sync = require('../api/lib/figmaSync');
const fdb = require('../api/lib/figmaDb');

function report(r) {
  if (!r) return;
  const p = r.page || {};
  if (r.error) console.log(`  x ${p.name}: ${r.error} (status ${p.status})`);
  else console.log(`  ✓ ${p.name} -> ${p.path} [${p.status}] thread #${r.thread_id} branch ${r.branch}${r.commit_sha ? ' commit ' + r.commit_sha.slice(0, 7) : ''}\n    ${String(r.reply || '').split('\n')[0]}`);
}

async function main() {
  const [cmd = 'all', arg] = process.argv.slice(2);
  const frame = cmd === 'queue' ? arg : process.env.FRAME;
  const fileKey = process.env.FIGMA_FILE_KEY;

  if (frame) {
    const row = await sync.queueFrame({ ref: frame });
    console.log(`Queued "${row.name}" -> ${row.path}`);
  }
  if (cmd === 'list') {
    await fdb.ensureSchema();
    const rows = await fdb.listPages(fileKey || null);
    for (const r of rows) console.log(`${r.status.padEnd(9)} ${String(r.path || '(ignored)').padEnd(48)} ${r.name}${r.thread_id ? `  thread #${r.thread_id}` : ''}${r.last_error ? `  ! ${r.last_error.slice(0, 80)}` : ''}`);
    console.log(`${rows.length} frames`);
    return;
  }
  if (cmd === 'all' || cmd === 'scan' || cmd === 'queue') {
    const s = await sync.scan();
    console.log(`Scanned "${s.file}" (version ${s.version}): ${s.frames} frames, ${s.new} new, ${s.changed} changed, ${s.pending} queued${s.baseline ? ` — first scan: ${s.skipped} existing frames recorded without building` : ''}${s.ignored.length ? `; ignored: ${s.ignored.join(', ')}` : ''}`);
    if (cmd === 'scan') return;
  }
  const max = cmd === 'build' && arg ? Number(arg) : 50;
  console.log('Building queued pages…');
  const results = await sync.buildAll({ max, onResult: report });
  if (!results.length) console.log('  nothing queued');
}

main().then(() => process.exit(0)).catch((err) => { console.error(err.message || err); process.exit(1); });
