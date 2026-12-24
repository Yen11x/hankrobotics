#!/usr/bin/env node
// Manage the Figma webhook that calls /api/figma/webhook.
//
//   node scripts/figma-webhook.js create [FILE_UPDATE|FILE_VERSION_UPDATE] [endpoint]
//   node scripts/figma-webhook.js list
//   node scripts/figma-webhook.js delete <webhook id>
//   node scripts/figma-webhook.js requests <webhook id>     deliveries of the last 7 days
//
// Env: FIGMA_TOKEN (scopes webhooks:read, webhooks:write), FIGMA_FILE_KEY,
//      FIGMA_WEBHOOK_PASSCODE, [SITE_URL=https://www.hankrobotics.com]
//
// FILE_UPDATE fires about 30 minutes after editing stops in the file (fully
// automatic). FILE_VERSION_UPDATE fires when someone saves a named version in
// Figma's version history (an explicit "publish" step). Webhooks need a paid
// Figma plan and "can edit" access to the file.
require('dotenv').config();
const { figma, fileKey } = require('../api/lib/figma');

async function main() {
  const [cmd, a, b] = process.argv.slice(2);
  if (cmd === 'create') {
    const passcode = process.env.FIGMA_WEBHOOK_PASSCODE;
    if (!passcode) throw new Error('FIGMA_WEBHOOK_PASSCODE is not set (any random string up to 100 chars; set the same value in Vercel)');
    const event = (a || 'FILE_UPDATE').toUpperCase();
    const endpoint = b || `${(process.env.SITE_URL || 'https://www.hankrobotics.com').replace(/\/$/, '')}/api/figma/webhook`;
    const hook = await figma('/v2/webhooks', { method: 'POST', body: { event_type: event, context: 'file', context_id: fileKey(), endpoint, passcode, description: 'hankrobotics.com page sync' } });
    console.log(`Created webhook ${hook.id}: ${event} -> ${endpoint} (status ${hook.status})`);
  } else if (cmd === 'list') {
    const data = await figma(`/v2/webhooks?context=file&context_id=${encodeURIComponent(fileKey())}`);
    for (const h of data.webhooks || []) console.log(`${h.id}  ${h.event_type.padEnd(20)} ${h.status.padEnd(7)} ${h.endpoint}  ${h.description || ''}`);
    if (!(data.webhooks || []).length) console.log('No webhooks on this file.');
  } else if (cmd === 'delete' && a) {
    await figma(`/v2/webhooks/${encodeURIComponent(a)}`, { method: 'DELETE' });
    console.log(`Deleted webhook ${a}`);
  } else if (cmd === 'requests' && a) {
    const data = await figma(`/v2/webhooks/${encodeURIComponent(a)}/requests`);
    for (const r of data.requests || []) console.log(`${r.request_info?.sent_at || ''}  ${r.request_info?.endpoint || ''}  -> ${r.response_info?.status || 'no response'}  ${r.error_msg || ''}`);
  } else {
    console.log('usage: figma-webhook.js create [FILE_UPDATE|FILE_VERSION_UPDATE] [endpoint] | list | delete <id> | requests <id>');
    process.exit(2);
  }
}

main().catch((err) => { console.error(err.message || err); process.exit(1); });
