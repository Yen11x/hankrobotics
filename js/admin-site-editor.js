/* Site Editor admin page: chat with the site agent, preview, approve.
   API contract: docs/site-editor.md */
(function () {
  'use strict';

  var API = '/api/site-editor';
  var MAX_PAYLOAD_BYTES = 3.5 * 1024 * 1024;
  var MAX_IMAGE_EDGE = 1920;
  var JPEG_QUALITY = 0.85;
  var POLL_MS = 8000;
  var ACCEPTED_TYPES = {
    'image/jpeg': true, 'image/png': true, 'image/webp': true, 'image/gif': true,
    'application/pdf': true, 'text/plain': true, 'text/markdown': true
  };

  var state = {
    uuid: null,
    threads: [],
    currentThread: null,
    messages: [],
    pendingFiles: [],   // [{ name, type, data(base64), size }]
    sending: false,
    status: null,       // last /status payload for current thread
    pollTimer: null,
    pollMode: null      // 'preview' | 'production'
  };

  // ---------- helpers ----------
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }
  function fmtBytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB';
    return (n / (1024 * 1024)).toFixed(2) + ' MB';
  }
  function fmtDate(s) {
    if (!s) return '';
    var d = new Date(s);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }
  function base64Bytes(b64) { return Math.floor((b64.length * 3) / 4); }

  function authHeaders(extra) {
    var uuid = state.uuid || localStorage.getItem('admin_uuid') || '';
    return Object.assign(
      { 'Content-Type': 'application/json' },
      uuid ? { 'Authorization': 'Bearer ' + uuid } : {},
      extra || {}
    );
  }

  function showMessage(text, type) {
    var box = $('message');
    if (!box) return;
    box.textContent = text;
    box.className = 'message ' + (type || 'loading');
    box.style.display = 'block';
    if (type === 'success') setTimeout(function () { box.style.display = 'none'; }, 3000);
  }
  function showNotice(id, text) {
    var box = $(id);
    if (!box) return;
    if (!text) { box.style.display = 'none'; box.textContent = ''; return; }
    box.textContent = text;
    box.style.display = 'block';
  }

  // Fetch wrapper: parses JSON, surfaces {error}, logs out on 401.
  async function api(path, options) {
    var res;
    try {
      res = await fetch(API + path, Object.assign({ headers: authHeaders() }, options || {}));
    } catch (e) {
      throw new Error('Network error. Check your connection and try again.');
    }
    var text = await res.text();
    var data = null;
    try { data = text ? JSON.parse(text) : {}; } catch (e) { data = null; }
    if (res.status === 401) {
      handleUnauthorized();
      throw new Error('Your session is no longer valid. Please log in again.');
    }
    if (!res.ok) {
      throw new Error((data && data.error) || ('Request failed (' + res.status + ')'));
    }
    if (!data) throw new Error('Server returned invalid data.');
    return data;
  }

  // ---------- auth ----------
  async function validateUUID(uuid) {
    try {
      var response = await fetch('/api/auth/validate-uuid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uuid: uuid.trim().toLowerCase() })
      });
      var text = await response.text();
      var result;
      try { result = JSON.parse(text); } catch (e) {
        showMessage('❌ Server returned invalid data.', 'error');
        return false;
      }
      if (result.error) { showMessage('❌ Server error: ' + result.error, 'error'); return false; }
      return result.valid === true;
    } catch (e) {
      showMessage('❌ Network error. Check your connection.', 'error');
      return false;
    }
  }

  window.handleUUIDLogin = async function () {
    var input = $('admin-uuid');
    var uuid = (input && input.value || '').trim().toLowerCase();
    if (!uuid || uuid.length < 3) { showMessage('Please enter a valid UUID', 'error'); return; }
    showMessage('Validating UUID...', 'loading');
    if (await validateUUID(uuid)) {
      state.uuid = uuid;
      localStorage.setItem('admin_uuid', uuid);
      showMessage('Access granted!', 'success');
      if (input) input.value = '';
      showAdminPanel();
    } else {
      showMessage('❌ Invalid UUID. Access denied.', 'error');
      if (input) input.value = '';
    }
  };

  window.handleLogout = function () {
    state.uuid = null;
    localStorage.removeItem('admin_uuid');
    stopPolling();
    showAuthSection();
    showMessage('Logged out successfully', 'success');
  };

  function handleUnauthorized() {
    state.uuid = null;
    localStorage.removeItem('admin_uuid');
    stopPolling();
    showAuthSection();
    showMessage('❌ Session expired or UUID no longer valid. Please log in again.', 'error');
  }

  function showAuthSection() {
    $('admin-panel').style.display = 'none';
    $('auth-section').style.display = 'block';
    $('logout-btn').style.display = 'none';
    $('user-status').textContent = '';
  }

  function showAdminPanel() {
    $('admin-panel').style.display = 'block';
    $('auth-section').style.display = 'none';
    $('logout-btn').style.display = 'block';
    $('user-status').textContent = 'Human alive as: ' + state.uuid;
    loadThreads();
  }

  // ---------- threads ----------
  async function loadThreads(selectId) {
    showNotice('global-notice', '');
    try {
      var data = await api('/threads');
      state.threads = data.threads || [];
    } catch (e) {
      showNotice('global-notice', e.message);
      state.threads = [];
    }
    renderThreadList();
    var target = null;
    if (selectId != null) target = findThread(selectId);
    else if (state.currentThread) target = findThread(state.currentThread.id);
    if (target) selectThread(target.id);
  }

  function findThread(id) {
    for (var i = 0; i < state.threads.length; i++) if (String(state.threads[i].id) === String(id)) return state.threads[i];
    return null;
  }

  function renderThreadList() {
    var list = $('thread-list');
    list.innerHTML = '';
    if (!state.threads.length) {
      list.appendChild(el('li', 'thread-empty', 'No requests yet. Click "New request" to start.'));
      return;
    }
    state.threads.forEach(function (t) {
      var li = el('li', 'thread-item' + (state.currentThread && String(state.currentThread.id) === String(t.id) ? ' active' : ''));
      li.setAttribute('data-thread-id', t.id);
      li.appendChild(el('div', 'thread-item-title', t.title || ('Request #' + t.id)));
      var meta = el('div', 'thread-item-meta');
      meta.appendChild(el('span', null, fmtDate(t.last_message_at || t.updated_at || t.created_at)));
      meta.appendChild(badge(t.status));
      li.appendChild(meta);
      li.addEventListener('click', function () { selectThread(t.id); });
      list.appendChild(li);
    });
  }

  function badge(status) {
    var s = status || 'open';
    return el('span', 'badge badge-' + s, s);
  }

  window.createThread = async function () {
    var btn = $('new-thread-btn');
    btn.disabled = true;
    showNotice('global-notice', '');
    try {
      var data = await api('/threads', { method: 'POST', body: JSON.stringify({}) });
      var t = data.thread;
      state.threads.unshift(t);
      renderThreadList();
      selectThread(t.id);
      setTimeout(function () { var ta = $('composer-text'); if (ta) ta.focus(); }, 0);
    } catch (e) {
      showNotice('global-notice', e.message);
    } finally {
      btn.disabled = false;
    }
  };

  async function selectThread(id) {
    var t = findThread(id);
    if (!t) return;
    stopPolling();
    state.currentThread = t;
    state.messages = [];
    state.status = null;
    state.pendingFiles = [];
    renderThreadList();
    renderChips();
    showNotice('chat-notice', '');
    renderHeader();
    renderMessages(true);
    try {
      var data = await api('/messages?thread_id=' + encodeURIComponent(t.id));
      if (!state.currentThread || String(state.currentThread.id) !== String(t.id)) return;
      if (data.thread) { state.currentThread = mergeThread(data.thread); }
      state.messages = data.messages || [];
      renderHeader();
      renderMessages();
      maybeStartPolling();
    } catch (e) {
      showNotice('chat-notice', e.message);
      renderMessages();
    }
  }

  function mergeThread(t) {
    var idx = -1;
    for (var i = 0; i < state.threads.length; i++) if (String(state.threads[i].id) === String(t.id)) idx = i;
    if (idx >= 0) state.threads[idx] = Object.assign({}, state.threads[idx], t); else state.threads.unshift(t);
    renderThreadList();
    return idx >= 0 ? state.threads[idx] : t;
  }

  function threadHasCommits(t) { return !!(t && t.head_sha); }

  // ---------- rendering ----------
  function renderHeader() {
    var t = state.currentThread;
    var head = $('chat-head');
    if (!t) { head.style.display = 'none'; return; }
    head.style.display = 'flex';
    $('chat-title').textContent = t.title || ('Request #' + t.id);
    var sub = [];
    if (t.branch) sub.push('Branch ' + t.branch);
    sub.push('Created ' + fmtDate(t.created_at));
    $('chat-sub').textContent = sub.join(' · ');

    var actions = $('chat-actions');
    actions.innerHTML = '';
    actions.appendChild(badge(t.status));
    if (t.status === 'open' && threadHasCommits(t)) {
      var approve = el('button', 'btn btn-primary btn-small', 'Approve & publish');
      approve.id = 'approve-btn';
      approve.disabled = state.sending;
      approve.addEventListener('click', approveThread);
      var discard = el('button', 'btn btn-danger btn-small', 'Discard');
      discard.id = 'discard-btn';
      discard.disabled = state.sending;
      discard.addEventListener('click', discardThread);
      actions.appendChild(approve);
      actions.appendChild(discard);
    } else if (t.status === 'open') {
      var discard2 = el('button', 'btn btn-secondary btn-small', 'Discard');
      discard2.id = 'discard-btn';
      discard2.disabled = state.sending;
      discard2.addEventListener('click', discardThread);
      actions.appendChild(discard2);
    }

    var composer = $('composer');
    var note = $('composer-note');
    if (t.status === 'open') {
      composer.style.display = 'block';
      note.style.display = 'none';
    } else {
      composer.style.display = 'none';
      note.style.display = 'block';
      note.textContent = t.status === 'approved'
        ? 'This request was approved and published. Start a new request for further changes.'
        : 'This request was discarded. Its changes were never published. Start a new request to try again.';
    }
  }

  function renderMessages(loading) {
    var box = $('chat-messages');
    box.innerHTML = '';
    if (!state.currentThread) {
      box.appendChild(el('div', 'chat-placeholder', 'Pick a request on the left or start a new one.'));
      return;
    }
    if (loading) { box.appendChild(el('div', 'chat-placeholder', 'Loading…')); return; }
    if (!state.messages.length) {
      box.appendChild(el('div', 'chat-placeholder', 'Tell the editor what to change. Mention the page and the section, and attach any picture or file it needs.'));
    }
    var lastChangeIdx = -1;
    state.messages.forEach(function (m, i) {
      if (m.role === 'assistant' && m.meta && Array.isArray(m.meta.changes) && m.meta.changes.length) lastChangeIdx = i;
    });
    state.messages.forEach(function (m, i) {
      box.appendChild(renderMessage(m, i === lastChangeIdx));
    });
    // the card must be in the document before its status text is filled in
    updateStatusUI();
    box.scrollTop = box.scrollHeight;
  }

  function renderMessage(m, withChangeCard) {
    var wrap = el('div', 'msg msg-' + (m.role === 'user' ? 'user' : 'assistant'));
    var bubble = el('div', 'msg-bubble' + (m.meta && m.meta.error ? ' msg-error' : ''));
    bubble.textContent = m.content || (m.meta && m.meta.error ? String(m.meta.error) : '');
    wrap.appendChild(bubble);
    if (m.role === 'user' && m.meta && Array.isArray(m.meta.attachments) && m.meta.attachments.length) {
      var atts = el('div', 'msg-attachments');
      m.meta.attachments.forEach(function (a) {
        var chip = el('span', 'chip');
        chip.appendChild(el('span', 'chip-name', a.name || 'file'));
        if (a.size) chip.appendChild(el('span', 'chip-size', fmtBytes(a.size)));
        atts.appendChild(chip);
      });
      wrap.appendChild(atts);
    }
    if (withChangeCard) wrap.appendChild(renderChangeCard(m.meta));
    wrap.appendChild(el('div', 'msg-meta', fmtDate(m.created_at)));
    return wrap;
  }

  function renderChangeCard(meta) {
    var card = el('div', 'change-card');
    card.id = 'change-card';
    card.appendChild(el('div', 'change-card-title', 'Changes ready for review'));
    var ul = el('ul');
    (meta.changes || []).forEach(function (c) {
      ul.appendChild(el('li', null, c.path + (c.action ? ' (' + c.action + ')' : '')));
    });
    card.appendChild(ul);
    var branch = meta.branch || (state.currentThread && state.currentThread.branch);
    if (branch) card.appendChild(el('div', 'change-branch', 'Branch ' + branch + (meta.commit_sha ? ' · commit ' + String(meta.commit_sha).slice(0, 7) : '')));
    var line = el('div', 'preview-line');
    var status = el('span', 'preview-status');
    status.id = 'preview-status';
    line.appendChild(status);
    card.appendChild(line);
    var prod = el('div', 'preview-line');
    prod.id = 'production-line';
    prod.style.marginTop = '6px';
    card.appendChild(prod);
    return card;
  }

  function updateStatusUI() {
    var t = state.currentThread;
    var s = state.status;
    var pv = $('preview-status');
    if (pv) {
      pv.innerHTML = '';
      pv.className = 'preview-status';
      var p = s && s.preview ? s.preview : { state: 'none', url: null };
      if (t && t.status === 'open' || (p.state === 'ready' && p.url)) {
        if (p.state === 'ready' && p.url) {
          pv.classList.add('ready');
          var a = el('a', null, 'Open preview');
          a.href = p.url; a.target = '_blank'; a.rel = 'noopener';
          pv.appendChild(a);
        } else if (p.state === 'error') {
          pv.classList.add('error');
          pv.textContent = 'Preview failed to build. You can still approve, discard, or ask for another change.';
        } else {
          var sp = el('span', 'spinner');
          pv.appendChild(sp);
          pv.appendChild(document.createTextNode(' Preview building…'));
        }
      } else {
        pv.textContent = t && t.status === 'approved' ? 'Preview closed after publishing.' : 'No preview (request discarded).';
      }
    }
    var pl = $('production-line');
    if (pl) {
      pl.innerHTML = '';
      if (t && t.status === 'approved') {
        var prod = s && s.production ? s.production : { state: 'none' };
        var st = el('span', 'preview-status');
        if (prod.state === 'ready') {
          st.classList.add('ready');
          var link = el('a', null, 'Live on www.hankrobotics.com');
          link.href = prod.url || 'https://www.hankrobotics.com'; link.target = '_blank'; link.rel = 'noopener';
          st.appendChild(link);
        } else if (prod.state === 'error') {
          st.classList.add('error');
          st.textContent = 'Production deploy failed. Check the GitHub Actions run.';
        } else {
          st.appendChild(el('span', 'spinner'));
          st.appendChild(document.createTextNode(' Published, deploying…'));
        }
        pl.appendChild(st);
      }
    }
  }

  // ---------- status polling ----------
  function stopPolling() {
    if (state.pollTimer) { clearTimeout(state.pollTimer); state.pollTimer = null; }
    state.pollMode = null;
  }

  function maybeStartPolling() {
    stopPolling();
    var t = state.currentThread;
    if (!t) return;
    if (t.status === 'open' && threadHasCommits(t)) { state.pollMode = 'preview'; pollStatus(); }
    else if (t.status === 'approved') { state.pollMode = 'production'; pollStatus(); }
  }

  async function pollStatus() {
    var t = state.currentThread;
    if (!t || !state.pollMode) return;
    var threadId = t.id;
    var mode = state.pollMode;
    try {
      var data = await api('/status?thread_id=' + encodeURIComponent(threadId));
      if (!state.currentThread || String(state.currentThread.id) !== String(threadId) || state.pollMode !== mode) return;
      state.status = data;
      if (data.thread) state.currentThread = mergeThread(data.thread);
      updateStatusUI();
      var relevant = mode === 'preview' ? data.preview : data.production;
      var st = relevant ? relevant.state : 'none';
      var keepGoing = (st === 'none' || st === 'building');
      if (mode === 'preview' && state.currentThread.status !== 'open') keepGoing = false;
      if (keepGoing) state.pollTimer = setTimeout(pollStatus, POLL_MS);
      else state.pollMode = null;
    } catch (e) {
      if (!state.currentThread || String(state.currentThread.id) !== String(threadId)) return;
      // transient failure: try again later rather than giving up
      state.pollTimer = setTimeout(pollStatus, POLL_MS * 2);
    }
  }

  // ---------- attachments ----------
  function readFileAsDataURL(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = function () { reject(new Error('Could not read ' + file.name)); };
      r.readAsDataURL(file);
    });
  }
  function loadImage(dataUrl) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('Could not decode image')); };
      img.src = dataUrl;
    });
  }

  // Raster images (except GIF) are downscaled to MAX_IMAGE_EDGE and re-encoded as JPEG.
  async function prepareFile(file) {
    var type = file.type || '';
    var lower = (file.name || '').toLowerCase();
    if (!type) {
      if (/\.md$/.test(lower)) type = 'text/markdown';
      else if (/\.txt$/.test(lower)) type = 'text/plain';
    }
    if (!ACCEPTED_TYPES[type]) throw new Error(file.name + ': unsupported file type. Use an image, PDF or text file.');

    if (type === 'image/jpeg' || type === 'image/png' || type === 'image/webp') {
      var dataUrl = await readFileAsDataURL(file);
      var img = await loadImage(dataUrl);
      var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
      var scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(w, h));
      var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
      var canvas = document.createElement('canvas');
      canvas.width = cw; canvas.height = ch;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, cw, ch);
      ctx.drawImage(img, 0, 0, cw, ch);
      var out = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
      var b64 = out.split(',')[1];
      var name = file.name.replace(/\.(png|webp|jpeg|jpg)$/i, '') + '.jpg';
      return { name: name, type: 'image/jpeg', data: b64, size: base64Bytes(b64), width: cw, height: ch };
    }
    var raw = await readFileAsDataURL(file);
    var b64raw = raw.split(',')[1] || '';
    return { name: file.name, type: type, data: b64raw, size: base64Bytes(b64raw) };
  }

  function totalPendingBytes() {
    return state.pendingFiles.reduce(function (n, f) { return n + f.size; }, 0);
  }

  async function onFilesChosen(ev) {
    var files = Array.prototype.slice.call(ev.target.files || []);
    ev.target.value = '';
    if (!files.length) return;
    showNotice('chat-notice', '');
    for (var i = 0; i < files.length; i++) {
      try {
        var prepared = await prepareFile(files[i]);
        if (totalPendingBytes() + prepared.size > MAX_PAYLOAD_BYTES) {
          showNotice('chat-notice', 'That would push this message over the 3.5 MB limit. Send the files in separate messages or use a smaller file.');
          break;
        }
        state.pendingFiles.push(prepared);
      } catch (e) {
        showNotice('chat-notice', e.message);
      }
    }
    renderChips();
  }

  function renderChips() {
    var box = $('composer-chips');
    if (!box) return;
    box.innerHTML = '';
    state.pendingFiles.forEach(function (f, idx) {
      var chip = el('span', 'chip');
      chip.setAttribute('data-attachment', f.name);
      chip.appendChild(el('span', 'chip-name', f.name));
      chip.appendChild(el('span', 'chip-size', fmtBytes(f.size)));
      var rm = el('button', 'chip-remove', '×');
      rm.type = 'button';
      rm.title = 'Remove';
      rm.addEventListener('click', function () { state.pendingFiles.splice(idx, 1); renderChips(); });
      chip.appendChild(rm);
      box.appendChild(chip);
    });
  }

  // ---------- sending ----------
  function setSending(on) {
    state.sending = on;
    $('composer-text').disabled = on;
    $('send-btn').disabled = on;
    $('attach-btn').disabled = on;
    $('working').style.display = on ? 'flex' : 'none';
    var a = $('approve-btn'); if (a) a.disabled = on;
    var d = $('discard-btn'); if (d) d.disabled = on;
    var n = $('new-thread-btn'); if (n) n.disabled = on;
  }

  window.sendMessage = async function () {
    var t = state.currentThread;
    if (!t || state.sending) return;
    var text = ($('composer-text').value || '').trim();
    if (!text && !state.pendingFiles.length) { showNotice('chat-notice', 'Describe the change you want first.'); return; }
    if (!text) { showNotice('chat-notice', 'Add a short note saying where the attached file should go.'); return; }
    showNotice('chat-notice', '');
    stopPolling();

    var attachments = state.pendingFiles.map(function (f) { return { name: f.name, type: f.type, data: f.data }; });
    var pendingMeta = state.pendingFiles.map(function (f) { return { name: f.name, type: f.type, size: f.size }; });

    // optimistic render of the user message
    var optimistic = { id: 'pending', role: 'user', content: text, meta: { attachments: pendingMeta }, created_at: new Date().toISOString() };
    state.messages.push(optimistic);
    renderMessages();
    setSending(true);

    try {
      var data = await api('/message', {
        method: 'POST',
        body: JSON.stringify({ thread_id: t.id, text: text, attachments: attachments })
      });
      if (!state.currentThread || String(state.currentThread.id) !== String(t.id)) return;
      $('composer-text').value = '';
      state.pendingFiles = [];
      renderChips();
      if (data.thread) state.currentThread = mergeThread(data.thread);
      if (!state.currentThread.title && data.thread && data.thread.title) state.currentThread.title = data.thread.title;
      if (data.message) state.messages.push(data.message);
      renderHeader();
      renderMessages();
      if (data.changes && data.changes.length) {
        state.status = null;
        maybeStartPolling();
      }
    } catch (e) {
      // keep the typed text so it can be retried
      state.messages = state.messages.filter(function (m) { return m.id !== 'pending'; });
      renderMessages();
      showNotice('chat-notice', e.message);
    } finally {
      if (state.currentThread && String(state.currentThread.id) === String(t.id)) setSending(false);
      else state.sending = false;
    }
  };

  // ---------- approve / discard ----------
  async function approveThread() {
    var t = state.currentThread;
    if (!t || state.sending) return;
    if (!window.confirm('Publish these changes to www.hankrobotics.com?')) return;
    showNotice('chat-notice', '');
    stopPolling();
    setSending(true);
    try {
      var data = await api('/approve', { method: 'POST', body: JSON.stringify({ thread_id: t.id }) });
      if (data.thread) state.currentThread = mergeThread(data.thread);
      state.status = null;
      renderHeader();
      renderMessages();
      if (data.staging_merged === false) {
        showNotice('chat-notice', 'Published to production. The staging branch could not be updated automatically' + (data.staging_error ? ': ' + data.staging_error : '.'));
      }
      maybeStartPolling();
    } catch (e) {
      showNotice('chat-notice', e.message);
    } finally {
      setSending(false);
    }
  }

  async function discardThread() {
    var t = state.currentThread;
    if (!t || state.sending) return;
    if (!window.confirm('Discard this request? Its changes will be deleted and nothing will be published.')) return;
    showNotice('chat-notice', '');
    stopPolling();
    setSending(true);
    try {
      var data = await api('/discard', { method: 'POST', body: JSON.stringify({ thread_id: t.id }) });
      if (data.thread) state.currentThread = mergeThread(data.thread);
      state.status = null;
      renderHeader();
      renderMessages();
    } catch (e) {
      showNotice('chat-notice', e.message);
    } finally {
      setSending(false);
    }
  }

  // ---------- init ----------
  document.addEventListener('DOMContentLoaded', async function () {
    $('composer-files').addEventListener('change', onFilesChosen);
    $('composer-text').addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); window.sendMessage(); }
    });
    var saved = localStorage.getItem('admin_uuid');
    if (saved && await validateUUID(saved)) {
      state.uuid = saved;
      showAdminPanel();
    } else {
      localStorage.removeItem('admin_uuid');
      showAuthSection();
    }
  });
})();
