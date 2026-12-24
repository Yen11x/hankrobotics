# Figma → website page sync

Pages designed in Figma become pages on hankrobotics.com without hand-coding.
A designer adds a frame to the Figma file; the sync notices it, the site-editor
agent builds the HTML page on its own branch, Vercel deploys a preview, and an
admin approves it in `/admin-site-editor.html` exactly like a chat edit.
Nothing reaches production without that approval.

```
Figma file ──webhook──▶ /api/figma/webhook (Vercel)
                           │  scan: which frames are new or changed?  → figma_pages table
                           │  repository_dispatch "figma-sync"
                           ▼
                 GitHub Actions: figma-sync.yml  (scripts/figma-sync.js)
                           │  for each queued frame: render design + export images,
                           │  extract text/layout outline, open a site-editor thread,
                           │  the agent clones the closest page and rewrites its content
                           ▼
                 branch edit/<thread> ──deploy.yml──▶ preview URL
                           ▼
                 admin: Approve & publish  →  main (+ staging)
```

## How the mapping works

- Every **top-level frame** on the Figma file's pages (canvases) is a website
  page. Set `FIGMA_CANVAS` to the name of one Figma page (for example
  `Website Pages`) to restrict it to that canvas. Canvases whose name starts
  with `_` are never scanned.
- The **frame name is the URL**: `Solar Panel Cleaning` → `/solar-panel-cleaning`,
  `services/Drone Roof Cleaning` → `/services/drone-roof-cleaning`,
  `roof-cleaning/florida/Boca Raton` → `/roof-cleaning/florida/boca-raton`.
- Frames whose name starts with `_` or `.`, or with `[draft]`, `[wip]`,
  `[ignore]`, `[skip]`, are ignored until renamed.
- **First scan** of a file only records the frames that already exist
  (`skipped`): connecting a design file does not rebuild the current site.
  After that, every new frame and every frame whose design changes is built
  (a change to an already built page opens a new "update this page" thread).
  To build an existing frame anyway: `npm run figma:sync -- queue "Frame name"`,
  or run the GitHub Action by hand with the frame name, or
  `POST /api/figma/sync {"name": "Frame name"}` with the admin UUID.
- Threads created by the sync are titled `Figma: <frame name>` and show up in
  the admin site editor like any other request. If the agent needs a decision
  it asks there (status `attention`); answer in the thread and it continues.

Design tips for clean results: name frames and sections meaningfully, keep
real copy in text layers (not flattened into images), use auto layout, and
keep the frame at 1440px wide like the rest of the site's designs.

## Setup

### 1. Figma token and file key

Figma → Settings → Security → Personal access tokens. Scopes: **File content:
read**, and **Webhooks: read + write** if you let the script register the
webhook. The file key is the part of the file URL after `/design/`.

### 2. Environment variables

Vercel project (Production and Preview):

| Name | Value |
|---|---|
| `FIGMA_TOKEN` | the token above |
| `FIGMA_FILE_KEY` | the file key |
| `FIGMA_CANVAS` | optional, one Figma page name |
| `FIGMA_WEBHOOK_PASSCODE` | any random string (≤100 chars); the webhook rejects calls without it |
| `GITHUB_TOKEN`, `GITHUB_REPO` | already set for the site editor; the webhook uses them to start the builder |

GitHub repository → Settings → Secrets and variables → Actions:

| Kind | Name | Value |
|---|---|---|
| secret | `DATABASE_URL` | same as Vercel (the PgBouncer pool URI) |
| secret | `ANTHROPIC_API_KEY` | same as Vercel |
| secret | `FIGMA_TOKEN` | same as Vercel |
| secret | `SITE_EDITOR_GITHUB_TOKEN` | the fine-grained PAT the site editor uses (Contents: read & write). A PAT, not the built-in token, so pushes to `edit/*` trigger the preview deploy |
| variable | `FIGMA_FILE_KEY` | the file key |
| variable | `FIGMA_CANVAS` | optional |

Locally, put the same names in `.env` (see `.env.example`).

### 3. Register the Figma webhook

Deploy first (the endpoint must exist), then from your machine:

```bash
npm run figma:webhook -- create                      # FILE_UPDATE: ~30 min after editing stops
npm run figma:webhook -- create FILE_VERSION_UPDATE  # only when a named version is saved
npm run figma:webhook -- list
```

Figma webhooks need a paid Figma plan and "can edit" access to the file.
Without a webhook the GitHub Action still scans the file hourly, so pages
arrive within the hour; `npm run figma:sync -- scan` or the admin endpoint
scan on demand.

### 4. First run

```bash
npm run figma:sync -- scan     # records the existing frames, builds nothing
npm run figma:sync -- list
```

From now on, add a frame in Figma and either wait for the webhook/hourly run
or run `npm run figma:sync` yourself to build it immediately (a page takes
several minutes; the CLI prints the thread id and branch).

## Operations

| Task | How |
|---|---|
| See frame ↔ page status | `npm run figma:sync -- list` or `GET /api/figma/pages` (admin UUID) |
| Rebuild one page from its design | `npm run figma:sync -- queue "Frame name"` or the Action's **Run workflow** with the frame name |
| Force a scan now | `GET /api/figma/sync` with `Authorization: Bearer <admin uuid>`, or `npm run figma:sync -- scan` |
| Webhook deliveries (7 days) | `npm run figma:webhook -- requests <id>` |
| Stop syncing | `npm run figma:webhook -- delete <id>` and disable the workflow in GitHub |

Statuses in `figma_pages`: `pending` (queued), `building`, `built` (thread has
a commit; awaiting approval or approved), `attention` (agent replied without a
change; read the thread), `failed` (after 3 attempts; `last_error` says why),
`skipped` (recorded at first scan), `ignored` (name not buildable).

## Cost and limits

- One page build is one site-editor run with a large output budget
  (`FIGMA_BUILD_MAX_TOKENS`, default 64000 tokens) and a few hundred thousand
  input tokens (the agent reads a template page). Expect a few dollars per page
  at `claude-opus-5-5` prices; tune `SITE_AGENT_MODEL`/`SITE_AGENT_EFFORT` if needed.
- Up to `FIGMA_MAX_IMAGES` (8) images per design are exported and committed under
  `images/uploads/<yyyy-mm>/`. Figma image URLs are fetched at build time only.
- Figma REST limits: the scan makes 1 + ceil(frames/10) calls; a build makes 3
  to 4. Rate-limit responses are retried after the `Retry-After` delay.

## Files

- `api/lib/figma.js` – Figma REST client, frame → path mapping, design outline extraction
- `api/lib/figmaDb.js` – `figma_pages` table
- `api/lib/figmaSync.js` – scan, build, queue, dispatch
- `api/lib/siteEditorPost.js` – shared "post a request to a thread" flow (used by the admin chat too)
- `api/lib/siteAgent.js` – gained `clone_file` and `replace_lines` tools, streaming, configurable output budget, and page-building instructions
- `api/figma/webhook.js`, `api/figma/sync.js`, `api/figma/pages.js` – endpoints
- `scripts/figma-sync.js`, `scripts/figma-webhook.js` – CLI
- `.github/workflows/figma-sync.yml` – the builder
- `.mcp.json` – Figma's remote MCP server for Claude Code, so an interactive
  session can read frames directly (`/mcp` to sign in)
