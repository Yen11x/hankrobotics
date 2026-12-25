#!/usr/bin/env node
/*
 * IndexNow ping: tells Bing (and other IndexNow engines) which pages changed
 * in the latest production deploy, so they recrawl within hours.
 *
 * Usage: node scripts/indexnow.js <base-commit> <head-commit>
 * Runs in .github/workflows/deploy.yml after a successful production deploy.
 * The key is public by design; it lives in /<key>.txt at the site root.
 */
const { execSync } = require('child_process');

const HOST = 'www.hankrobotics.com';
const KEY = 'c15e538f51c2df694529f8b1960e8990';
const SKIP = /^(admin|api|components|docs|scripts|node_modules|unused|whatsapp-bridge)\/|(^|\/)(404|401|blog-detail|news-detail|template)[^/]*\.html$|backup/i;

function changedPages(base, head) {
  let out = '';
  try {
    out = execSync(`git diff --name-only --diff-filter=AMR ${base} ${head}`, { encoding: 'utf8' });
  } catch (e) {
    console.log('IndexNow: could not diff commits, nothing sent.');
    return [];
  }
  return out.split('\n')
    .map((f) => f.trim())
    .filter((f) => f.endsWith('.html') && !SKIP.test(f))
    .map((f) => {
      let path = '/' + f.replace(/\.html$/, '');
      path = path.replace(/\/index$/, '') || '/';
      return `https://${HOST}${path}`;
    });
}

async function main() {
  const [base, head] = process.argv.slice(2);
  if (!base || !head || /^0+$/.test(base)) {
    console.log('IndexNow: no previous commit to compare, nothing sent.');
    return;
  }
  const urls = [...new Set(changedPages(base, head))].slice(0, 10000);
  if (!urls.length) {
    console.log('IndexNow: no public pages changed.');
    return;
  }
  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList: urls }),
  });
  console.log(`IndexNow: sent ${urls.length} URL(s), response ${res.status}`);
  if (res.status >= 400) console.log(await res.text().catch(() => ''));
}

main().catch((e) => { console.log('IndexNow error (deploy not affected):', e.message); });
