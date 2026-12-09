// MailRoom: reads Gmail directly with Google sign-in (read-only scope).
{
// Put your Google OAuth Client ID here so every device has it, or paste it in the app (saved per device).
const CLIENT_ID = '826625370392-nr3jmjdi6jflkag8qgrbe37q1algkvqd.apps.googleusercontent.com';
const SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
const API = 'https://gmail.googleapis.com/gmail/v1/users/me/';
const PM = 'hello@plannermayhem.eu';
const TABS = {
  gassim: { q: 'from:me subject:(GasSim bug)', keep: t => /^GasSim\s+\S+\s+bug/i.test(t.subject) },
  planner: { q: '{to:' + PM + ' from:' + PM + ' deliveredto:' + PM + '}', keep: () => true }
};

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k) { try { return localStorage.getItem(k) } catch (e) { return null } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch (e) {} }
};

const st = {};
for (const k in TABS) st[k] = { ids: [], next: null, err: null, loaded: false, at: null };
const sums = new Map();
let tab = 'gassim', sel = null, token = null, tokenExp = 0, tokenClient = null;

/* ---------- sign-in ---------- */
function clientId() { return store.get('mailroom-cid') || CLIENT_ID }
function loadToken() {
  try {
    const t = JSON.parse(store.get('mailroom-token') || 'null');
    if (t && t.exp > Date.now() + 60000) { token = t.v; tokenExp = t.exp }
  } catch (e) {}
}
function saveToken(v, secs) {
  token = v; tokenExp = Date.now() + (secs || 3600) * 1000;
  store.set('mailroom-token', JSON.stringify({ v: token, exp: tokenExp }));
}
function dropToken() { token = null; tokenExp = 0; store.set('mailroom-token', null) }

function whenGis() {
  return new Promise((res, rej) => {
    let n = 0;
    (function wait() {
      if (window.google && google.accounts && google.accounts.oauth2) return res();
      if (++n > 100) return rej(new Error('Google sign-in did not load. Check your connection.'));
      setTimeout(wait, 100);
    })();
  });
}
let pendingSignIn = null;
async function initClient() {
  await whenGis();
  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: clientId(),
    scope: SCOPE,
    callback: r => {
      const p = pendingSignIn; pendingSignIn = null;
      if (r && r.access_token) { saveToken(r.access_token, Number(r.expires_in)); p && p.res() }
      else p && p.rej(new Error((r && (r.error_description || r.error)) || 'Sign-in failed'));
    },
    error_callback: e => {
      const p = pendingSignIn; pendingSignIn = null;
      p && p.rej(new Error(e && e.type === 'popup_closed' ? 'The Google window was closed.' : (e && e.message) || 'Sign-in failed'));
    }
  });
}
function signIn(prompt) {
  return new Promise((res, rej) => {
    pendingSignIn = { res, rej };
    tokenClient.requestAccessToken({ prompt: prompt ?? '', login_hint: store.get('mailroom-hint') || undefined });
  });
}

/* ---------- Gmail API ---------- */
async function api(path) {
  if (!token || Date.now() > tokenExp - 30000) { dropToken(); throw { code: 'auth' } }
  let r;
  try { r = await fetch(API + path, { headers: { Authorization: 'Bearer ' + token } }) }
  catch (e) { throw { code: 'offline', message: 'No connection to Gmail.' } }
  if (r.status === 401) { dropToken(); throw { code: 'auth' } }
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    throw { code: 'http', status: r.status, message: (j.error && j.error.message) || ('Gmail answered ' + r.status) };
  }
  return r.json();
}
let running = 0; const queue = [];
function pool(fn) { return new Promise((res, rej) => { queue.push({ fn, res, rej }); pump() }) }
function pump() { while (running < 5 && queue.length) { const j = queue.shift(); running++; j.fn().then(j.res, j.rej).finally(() => { running--; pump() }) } }

const HDRS = ['From', 'To', 'Subject', 'Date'].map(h => 'metadataHeaders=' + h).join('&');
const meta = id => pool(() => api('threads/' + id + '?format=metadata&' + HDRS));
const full = id => pool(() => api('threads/' + id + '?format=full'));

function hdr(m, name) {
  const h = ((m.payload && m.payload.headers) || []).find(x => x.name.toLowerCase() === name.toLowerCase());
  return h ? h.value : '';
}
function addr(v) {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(v || '');
  return m ? { name: m[1] || m[2], email: m[2].toLowerCase() } : { name: (v || '').trim(), email: (v || '').trim().toLowerCase() };
}
function summarize(t) {
  const ms = t.messages || [];
  const f = ms[0] || {}, l = ms[ms.length - 1] || {};
  const from = addr(hdr(l, 'From')), out = from.email === PM;
  return {
    id: t.id, subject: hdr(f, 'Subject') || '(no subject)', date: new Date(Number(l.internalDate) || hdr(l, 'Date')),
    snippet: decodeEntities(l.snippet || ''), unread: ms.some(m => (m.labelIds || []).includes('UNREAD')),
    who: out ? 'To: ' + addr(hdr(l, 'To').split(',')[0]).name : from.name, out, count: ms.length
  };
}
function decodeEntities(s) { const d = new DOMParser().parseFromString('<p>' + s.replace(/</g, '&lt;') + '</p>', 'text/html'); return d.body.textContent || '' }
function b64(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}
function htmlToText(h) {
  h = h.replace(/<(style|script)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|tr|li|h\d|table)>/gi, '\n');
  const t = new DOMParser().parseFromString(h, 'text/html').body.textContent || '';
  return t.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
function walk(p, out) {
  if (!p) return;
  const b = p.body || {};
  if (p.filename && b.attachmentId) out.att.push({ name: p.filename, type: p.mimeType, id: b.attachmentId, size: b.size });
  else if (p.mimeType === 'text/plain' && b.data && out.text == null) out.text = new TextDecoder().decode(b64(b.data));
  else if (p.mimeType === 'text/html' && b.data && out.html == null) out.html = new TextDecoder().decode(b64(b.data));
  (p.parts || []).forEach(c => walk(c, out));
}

/* ---------- loading ---------- */
async function loadTab(k, append) {
  const s = st[k];
  try {
    const p = await api('threads?maxResults=25&q=' + encodeURIComponent(TABS[k].q) + (append && s.next ? '&pageToken=' + encodeURIComponent(s.next) : ''));
    const ids = (p.threads || []).map(t => t.id);
    s.err = null; s.loaded = true; s.at = Date.now(); s.next = p.nextPageToken || null;
    if (append) { for (const id of ids) if (!s.ids.includes(id)) s.ids.push(id) } else s.ids = ids;
    render();
    await Promise.all(ids.map(async id => {
      try { const t = await meta(id); sums.set(id, summarize(t)) } catch (e) { if (e.code === 'auth') throw e }
    }));
    s.ids = s.ids.filter(id => !sums.has(id) || TABS[k].keep(sums.get(id)));
    render();
  } catch (e) {
    if (e.code === 'auth') return needSignIn();
    s.err = e; s.loaded = true; render();
  }
}
let busy = false;
async function refresh() {
  if (busy || !token) return;
  busy = true; const b = $('#refresh'); b.disabled = true; b.textContent = 'Refreshing…';
  try { await Promise.all(Object.keys(TABS).map(k => loadTab(k, false))) }
  finally { busy = false; b.disabled = false; b.textContent = 'Refresh' }
}

/* ---------- views ---------- */
function show(view) {
  $('#gate').hidden = view === 'app';
  $('#app').hidden = $('#tabs').hidden = view !== 'app';
  $('#gate-setup').hidden = view !== 'setup';
  $('#gate-signin').hidden = view !== 'signin';
}
function needSignIn(msg) {
  dropToken(); show('signin');
  const e = $('#gate-err'); e.hidden = !msg; e.textContent = msg || '';
}
function fmtDate(d) {
  if (!d || isNaN(d)) return '';
  const n = new Date();
  if (d.toDateString() === n.toDateString()) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (d.getFullYear() === n.getFullYear()) return d.toLocaleDateString([], { day: 'numeric', month: 'short' });
  return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
}
function gs(subject) {
  const m = /^GasSim\s+(\S+)\s+bug:?\s*(.*)$/i.exec(subject || '');
  return m ? { ver: m[1], title: m[2].trim() } : null;
}
function visible(k) {
  const q = $('#q').value.trim().toLowerCase(), v = $('#ver').value;
  return st[k].ids.map(id => sums.get(id)).filter(Boolean).filter(t => {
    if (k === 'gassim' && v && (gs(t.subject) || {}).ver !== v) return false;
    return !q || (t.subject + ' ' + t.who + ' ' + t.snippet).toLowerCase().includes(q);
  }).sort((a, b) => b.date - a.date);
}
function render() {
  for (const k in TABS) {
    const n = st[k].ids.filter(id => sums.has(id)).length;
    $('#n-' + k).textContent = st[k].loaded ? n + (st[k].next ? '+' : '') : '–';
    $('#t-' + k).setAttribute('aria-selected', k === tab);
  }
  const vs = [...new Set(st.gassim.ids.map(id => sums.get(id)).filter(Boolean).map(t => (gs(t.subject) || {}).ver).filter(Boolean))]
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  const ver = $('#ver'), cur = ver.value;
  ver.innerHTML = '<option value="">All versions</option>' + vs.map(v => '<option' + (v === cur ? ' selected' : '') + '>' + esc(v) + '</option>').join('');
  ver.hidden = tab !== 'gassim';
  const s = st[tab];
  $('#upd').textContent = s.at ? 'Updated ' + fmtDate(new Date(s.at)) : '';
  const rows = visible(tab), filtered = $('#q').value || $('#ver').value;
  let h = '';
  if (s.err) h += '<div class="note err"><p>' + esc(s.err.message || 'Could not load mail.') + '</p><button class="btn pri" data-act="retry">Try again</button></div>';
  if (!s.loaded) h += '<p class="note">Loading your mail…</p>';
  else if (!rows.length && !s.err) h += '<p class="note">' + (s.ids.length && !filtered ? 'Loading messages…' : 'Nothing here' + (filtered ? ' for this filter.' : ' yet.')) + '</p>';
  h += '<ul class="list">' + rows.map(t => {
    const g = tab === 'gassim' ? gs(t.subject) : null;
    const subj = g ? '<span class="chip">' + esc(g.ver) + '</span>' + esc(g.title || '(no description)') : (t.out ? '<span class="chip">Sent</span>' : '') + esc(t.subject);
    return '<li class="row' + (t.unread ? ' unread' : '') + '" tabindex="0" data-id="' + esc(t.id) + '"' + (t.id === sel ? ' aria-current="true"' : '') + '>'
      + '<span class="who">' + esc(t.who) + (t.count > 1 ? ' (' + t.count + ')' : '') + '</span><span class="when">' + esc(fmtDate(t.date)) + '</span>'
      + '<span class="subj">' + subj + '</span><span class="snip">' + esc(t.snippet) + '</span></li>';
  }).join('') + '</ul>';
  if (s.next) h += '<button class="btn more" data-act="more">Load older</button>';
  $('#list').innerHTML = h;
}
function parseBug(body) {
  const i = body.lastIndexOf('\n---\n');
  if (i < 0) return { text: body, meta: [] };
  const text = body.slice(0, i).trim(), lines = body.slice(i + 5).split('\n');
  const meta = []; let last = null;
  for (const raw of lines) {
    const l = raw.trim(); if (!l) continue;
    const m = /^(GasSim|Project|Window|Browser|Picture:?)\s+(.*)$/.exec(l);
    if (m) { last = [m[1] === 'GasSim' ? 'Version' : m[1].replace(':', ''), m[2]]; meta.push(last) }
    else if (last) last[1] += ' ' + l;
    else meta.push(['', l]);
  }
  return { text, meta };
}
const blobs = [];
async function openThread(id) {
  sel = id; render(); document.body.classList.add('reading');
  blobs.splice(0).forEach(u => URL.revokeObjectURL(u));
  const t = sums.get(id), r = $('#reader');
  const back = '<button class="btn back" data-act="back">← Back</button>';
  r.innerHTML = back + '<h2>' + esc(t ? t.subject : '') + '</h2><p class="note">Opening…</p>';
  if (innerWidth < 900) scrollTo(0, 0);
  let th;
  try { th = await full(id) }
  catch (e) { if (e.code === 'auth') return needSignIn(); if (sel === id) r.innerHTML = back + '<div class="note err"><p>' + esc(e.message || 'Could not open this email.') + '</p></div>'; return }
  if (sel !== id) return;
  const ms = th.messages || [];
  let h = back + '<h2>' + esc(hdr(ms[0] || {}, 'Subject') || '(no subject)') + '</h2>';
  const pics = [];
  ms.forEach((m, mi) => {
    const out = { text: null, html: null, att: [] }; walk(m.payload, out);
    const body = out.text != null ? out.text : out.html != null ? htmlToText(out.html) : decodeEntities(m.snippet || '');
    const subj = hdr(m, 'Subject'), bug = gs(subj) ? parseBug(body) : { text: body, meta: [] };
    const from = addr(hdr(m, 'From'));
    h += '<article class="msg"><div class="mh"><b>' + esc(from.name) + ' <span>' + esc(from.email) + '</span></b><span>'
      + esc(new Date(Number(m.internalDate)).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })) + '</span></div>'
      + '<div class="mh"><span>To: ' + esc(hdr(m, 'To')) + '</span></div>';
    if (bug.meta.length) h += '<table class="meta">' + bug.meta.map(([k, v]) => '<tr><td>' + esc(k) + '</td><td>' + esc(v) + '</td></tr>').join('') + '</table>';
    h += '<div class="body">' + esc(bug.text) + '</div>';
    if (out.att.length) h += '<div class="att">Attached: ' + out.att.map(a => esc(a.name)).join(', ') + '</div>';
    out.att.filter(a => /^image\/(png|jpe?g|gif|webp)$/i.test(a.type) && a.size < 8e6).forEach((a, ai) => {
      const slot = 'pic-' + mi + '-' + ai; pics.push({ slot, msg: m.id, a });
      h += '<div id="' + slot + '"></div>';
    });
    h += '</article>';
  });
  h += '<a class="open" href="https://mail.google.com/mail/u/0/#all/' + encodeURIComponent(id) + '" target="_blank" rel="noopener">Open in Gmail ↗</a>';
  r.innerHTML = h;
  const s = sums.get(id); if (s && s.unread) { s.unread = false; render() }
  for (const p of pics) {
    pool(() => api('messages/' + p.msg + '/attachments/' + p.a.id)).then(d => {
      if (sel !== id || !d.data) return;
      const url = URL.createObjectURL(new Blob([b64(d.data)], { type: p.a.type })); blobs.push(url);
      const img = document.createElement('img'); img.className = 'pic'; img.alt = p.a.name; img.src = url;
      const slot = document.getElementById(p.slot); if (slot) slot.append(img);
    }).catch(() => {});
  }
}
function closeReader() { document.body.classList.remove('reading') }
function setTab(k) {
  if (!TABS[k]) k = 'gassim';
  tab = k; sel = null; store.set('mailroom-tab', k);
  if (location.hash !== '#' + k) history.replaceState(null, '', '#' + k);
  $('#reader').innerHTML = '<div class="empty">Pick a message to read it here.</div>';
  closeReader(); render();
}

/* ---------- events ---------- */
document.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));
$('#q').addEventListener('input', render);
$('#ver').addEventListener('change', render);
$('#refresh').addEventListener('click', refresh);
$('#list').addEventListener('click', e => {
  const a = e.target.dataset.act;
  if (a === 'retry') return refresh();
  if (a === 'more') { e.target.disabled = true; e.target.textContent = 'Loading…'; return loadTab(tab, true) }
  const r = e.target.closest('.row'); if (r) openThread(r.dataset.id);
});
$('#list').addEventListener('keydown', e => { const r = e.target.closest('.row'); if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openThread(r.dataset.id) } });
$('#reader').addEventListener('click', e => { if (e.target.dataset.act === 'back') closeReader() });
addEventListener('hashchange', () => setTab(location.hash.slice(1)));
$('#save-cid').addEventListener('click', async () => {
  const v = $('#cid').value.trim();
  if (!/\.apps\.googleusercontent\.com$/.test(v)) { $('#cid').focus(); $('#cid').setCustomValidity('That does not look like a Client ID'); $('#cid').reportValidity(); return }
  store.set('mailroom-cid', v); await start();
});
$('#cid').addEventListener('input', e => e.target.setCustomValidity(''));
$('#reset-cid').addEventListener('click', () => { store.set('mailroom-cid', null); dropToken(); $('#cid').value = clientId(); show('setup') });
$('#signin').addEventListener('click', async () => {
  const b = $('#signin'); b.disabled = true; $('#gate-err').hidden = true;
  try { await signIn(); enterApp() }
  catch (e) { needSignIn(e.message) }
  finally { b.disabled = false }
});
$('#signout').addEventListener('click', () => {
  if (token && window.google) google.accounts.oauth2.revoke(token, () => {});
  dropToken(); sums.clear(); for (const k in TABS) Object.assign(st[k], { ids: [], next: null, err: null, loaded: false, at: null });
  needSignIn();
});
// keep it fresh while open
setInterval(() => { if (token && document.visibilityState === 'visible' && !$('#app').hidden) refresh() }, 300000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || $('#app').hidden) return;
  if (!token || Date.now() > tokenExp - 30000) needSignIn('Your Gmail session ended. Sign in again to continue.');
  else if (Date.now() - (st[tab].at || 0) > 120000) refresh();
});

function enterApp() {
  show('app');
  setTab((location.hash.slice(1) in TABS) ? location.hash.slice(1) : (store.get('mailroom-tab') || 'gassim'));
  refresh();
}
async function start() {
  if (!clientId()) return show('setup');
  loadToken();
  // a still-valid session opens straight away; Google's sign-in script keeps loading in the background
  if (token) enterApp(); else needSignIn();
  const b = $('#signin'); b.disabled = true; b.textContent = 'Loading Google sign-in…';
  try { await initClient(); b.disabled = false; b.textContent = 'Sign in with Google' }
  catch (e) { b.textContent = 'Sign in with Google'; if (!token) needSignIn(e.message) }
}
start();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
