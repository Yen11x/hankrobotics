# Site Editor (admin chat agent)

Lets an admin change website pages by chatting: "swap the hero photo on the
Pinecrest page for the attached picture", "change the roof cleaning price on
the home page to $0.25". A Claude agent edits the page in a git branch, the
GitHub Action deploys a preview, and an admin approves to publish.

Flow: request -> agent edits on branch `edit/<thread>` (based on `main`) ->
preview deploy -> **Approve & publish** merges into `main` (production) and
`staging` -> or **Discard** deletes the branch. Publishing only happens on the
approve button, never from the model.

## Environment variables (Vercel project settings)

| Name | Purpose |
|---|---|
| `ANTHROPIC_API_KEY` | Claude API key (platform.claude.com). |
| `GITHUB_TOKEN` | GitHub fine-grained personal access token for the site repo with **Contents: read and write**. |
| `GITHUB_REPO` | Optional, default `Yen11x/hankrobotics`. |
| `VERCEL_TOKEN` | Used only to look up preview/production deployment URLs. Same token as the GitHub Actions secret. |
| `SITE_AGENT_MODEL` | Optional, default `claude-opus-5-5`. |
| `SITE_AGENT_EFFORT` | Optional, default `high`. |
| `SITE_AGENT_FALLBACKS` | Optional, set to `off` to disable server-side refusal fallbacks. |

Database tables are created automatically on first use (`site_editor_threads`,
`site_editor_messages`); DDL is also in `db/schema.sql`.

## API (all require the admin UUID: `Authorization: Bearer <uuid>`)

All responses are JSON. Errors: `{ "error": "message" }` with 4xx/5xx.

### `GET /api/site-editor/threads`
`{ threads: [ { id, title, branch, status, head_sha, approved_sha, created_at, updated_at, last_message_at } ] }`
`status` is `open` | `approved` | `discarded`. Newest first.

### `POST /api/site-editor/threads`
Body `{ title?: string }` -> `{ thread }`.

### `GET /api/site-editor/messages?thread_id=123`
`{ thread, messages: [ { id, role: "user"|"assistant", content, meta, created_at } ] }`
`meta` for user messages: `{ attachments: [ { name, type, size } ] }`.
`meta` for assistant messages: `{ changes: [ { path, action: "modified"|"added" } ], commit_sha, branch, usage, error? }`.

### `POST /api/site-editor/message`  (long request, up to ~4 minutes)
Body:
```json
{
  "thread_id": 123,
  "text": "Replace the hero photo on the Pinecrest page with this one",
  "attachments": [
    { "name": "pool.jpg", "type": "image/jpeg", "data": "<base64, no prefix>" }
  ]
}
```
Limits: total request under 4 MB. The UI downsizes images client-side to max
1920px, JPEG quality 0.85 before sending. Accepted types: image/jpeg, image/png,
image/webp, image/gif, application/pdf, text/plain, text/markdown.

Response:
```json
{
  "message": { "id": 457, "role": "assistant", "content": "I changed ...", "meta": { ... } },
  "thread": { ...updated thread... },
  "changes": [ { "path": "locations/pinecrest.html", "action": "modified" } ],
  "commit_sha": "abc123" | null,
  "branch": "edit/123"
}
```
`changes` is empty and `commit_sha` null when the agent only answered a
question or needed clarification.

### `GET /api/site-editor/status?thread_id=123`
```json
{
  "thread": { ... },
  "preview": { "state": "none"|"building"|"ready"|"error", "url": "https://trinity-xxxx.vercel.app" | null },
  "production": { "state": "none"|"building"|"ready"|"error", "url": "https://www.hankrobotics.com" }
}
```
`preview` tracks the latest deployment of the thread's branch. `production` is
only meaningful after approval (deployment of the merge commit).

### `POST /api/site-editor/approve`
Body `{ thread_id }` -> `{ thread, merged_sha, staging_merged: true|false, staging_error?: string }`.
Merges the branch into `main`, then into `staging` (a conflict there is
reported, not fatal), marks the thread `approved`, deletes the branch.
Rejects (409) if the thread has no commits or is not `open`.

### `POST /api/site-editor/discard`
Body `{ thread_id }` -> `{ thread }`. Deletes the branch, marks `discarded`.

## Guardrails (server-side)
- Editable paths: `*.html` outside `admin*.html`, `css/*.css`, `js/*.js` except `js/admin*.js`, new images under `images/uploads/`. Everything else (api/, server.js, vercel.json, .github/, package.json, ...) is refused.
- Text edits must match exactly once in the file.
- Before committing, every changed HTML file must still have exactly one `<h1>`, one `<title>`, balanced `<main>`, and no empty `href=""`/`src=""`.
- One branch per thread; approval is an explicit admin action.
