const ROLE = document.body.dataset.role; // "student" or "admin"
let csrf = null, user = null, tab = null, editing = null;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CATS = ['Bag','Phone / Gadget','Wallet / ID','Clothing','Books / Supplies','Water bottle','Keys','Other'];

async function api(action, body) {
  try {
    const r = await fetch('api.php?action=' + action, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf || '' },
      body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin'
    });
    const d = await r.json();
    if (!r.ok) { const er = new Error(d.error || 'Request failed'); er.data = d; throw er; }
    return d;
  } catch (e) { if (e.data) throw e; throw new Error(e.message || 'Cannot reach the server.'); }
}
const note = (t, kind = 'err') => { const m = $('#msg'); if (m) m.innerHTML = t ? `<div class="msg ${kind}">${esc(t)}</div>` : ''; };
async function upload(id, file) {
  const fd = new FormData(); fd.append('id', id); fd.append('photo', file);
  const r = await fetch('api.php?action=item_photo', { method: 'POST', headers: { 'X-CSRF-Token': csrf || '' }, body: fd, credentials: 'same-origin' });
  const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Upload failed');
}
const pic = i => i.photo ? `<img class="thumb" src="uploads/${esc(i.photo)}" alt="Photo of ${esc(i.name)}" loading="lazy">` : '';
const form = f => Object.fromEntries(new FormData(f));

async function boot() {
  try { const d = await api('me'); user = d.user; csrf = d.csrf; } catch {}
  if (user && user.role === ROLE) home(); else authView();
}

/* ---------- Auth ---------- */
function authView(mode = 'login') {
  const reg = mode === 'register' && ROLE === 'student';
  $('#app').innerHTML = `<div class="auth"><div class="card">
    <div class="brand"><img class="logo" src="assets/logo.png" alt="HCDC logo"><div><h1>${ROLE === 'admin' ? 'Admin Portal' : 'Lost & Found'}</h1>
    <p class="sub" style="margin:0">Holy Cross of Davao College</p></div></div>
    <p class="sub">${ROLE === 'admin' ? 'Authorized staff only.' : (reg ? 'Create your student account.' : 'Log in to report or claim an item.')}</p>
    <form id="f">
      ${reg ? `<label>Full name</label><input name="full_name" required maxlength="100">
      <label>Grade / section</label><input name="grade" required maxlength="30">
      <label>School email</label><input name="email" type="email" required maxlength="120" autocomplete="email" placeholder="yourname@hcdc.edu.ph">` : ''}
      <label>${ROLE === 'admin' ? 'Admin username' : 'Student ID'}</label><input name="student_id" required maxlength="30" autocomplete="username">
      <label>Password</label><input name="password" type="password" required minlength="${reg ? 8 : 1}" autocomplete="${reg ? 'new-password' : 'current-password'}">
      <div id="msg"></div>
      <button class="full">${reg ? 'Create account' : 'Log in'}</button>
    </form>
    ${ROLE === 'student' ? `<p class="sub" style="text-align:center;margin-top:12px">${reg ? 'Already registered?' : 'No account?'} <button class="link" id="sw">${reg ? 'Log in' : 'Sign up'}</button></p>
    <p class="admin-link"><a href="admin.html">🔒 Admin portal</a></p>` : `<p class="admin-link"><a href="index.html">← Student portal</a></p>`}
  </div></div>`;
  $('#sw')?.addEventListener('click', () => authView(reg ? 'login' : 'register'));
  $('#f').addEventListener('submit', async e => {
    e.preventDefault(); const b = form(e.target);
    try {
      if (reg) { await api('register', b); authView('login'); return note('Account created. You can log in now.', 'good'); }
      const d = await api('login', { ...b, role: ROLE }); user = d.user; csrf = d.csrf; home();
    } catch (er) { note(er.message); }
  });
}
function verifyView(sid, intro) {
  $('#app').innerHTML = `<div class="auth"><div class="card">
    <div class="brand"><img class="logo" src="assets/logo.png" alt="HCDC logo"><div><h1>Verify email</h1><p class="sub" style="margin:0">Holy Cross of Davao College</p></div></div>
    <p class="sub">${esc(intro)}</p>
    <form id="f"><label>6-digit code</label><input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="one-time-code">
    <div id="msg"></div><button class="full">Verify</button></form>
    <p class="sub" style="text-align:center;margin-top:12px"><button class="link" id="rs">Send a new code</button> · <button class="link" id="bk">Back to log in</button></p></div></div>`;
  $('#bk').onclick = () => authView('login');
  $('#rs').onclick = async () => { try { await api('resend_code', { student_id: sid }); note('A new code was sent.', 'good'); } catch (er) { note(er.message); } };
  $('#f').addEventListener('submit', async e => {
    e.preventDefault();
    try { await api('verify', { student_id: sid, code: form(e.target).code }); authView('login'); note('Email verified. You can log in now.', 'good'); } catch (er) { note(er.message); }
  });
}
async function logout() { await api('logout', {}); user = null; csrf = null; authView(); }

/* ---------- Shell ---------- */
const ICON = {
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>', box: '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4"/>', shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.5 3-6 6-6s6 2.5 6 6"/><path d="M16 4.5a3.5 3.5 0 010 7M18 14c2 .8 3.5 3 3.5 6"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>', out: '<path d="M9 21H5V3h4M16 17l5-5-5-5M21 12H9"/>'
};
const ico = n => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;
let TABS = [];
const seg = on => `<div class="seg"><button data-seg="catalog" class="${on === 'catalog' ? 'on' : ''}">Found items</button><button data-seg="lostcat" class="${on === 'lostcat' ? 'on' : ''}">Lost items</button></div>`;
function home() {
  TABS = ROLE === 'admin'
    ? [['dash', 'Dashboard', 'grid'], ['items', 'All items', 'box'], ['students', 'Students', 'users'], ['add', 'Add found item', 'plus'], ['addlost', 'Add lost item', 'flag'], ['claims', 'Claims', 'shield']]
    : [['dash', 'Home', 'home'], ['report', 'Report item', 'plus'], ['mine', 'My reports', 'list'], ['catalog', 'Found items', 'box'], ['lostcat', 'Lost items', 'search'], ['claims', 'My claims', 'shield']];
  const btns = TABS.map(([k, l, i]) => `<button data-t="${k}" aria-label="${l}">${ico(i)}<span>${l}</span></button>`).join('');
  $('#app').innerHTML = ROLE === 'admin' ? `<div class="admin-app">
    <aside class="side"><div class="brand side-brand"><img class="logo" src="assets/logo.png" alt="HCDC logo"><b>Lost &amp; Found</b></div>
      <nav class="nav">${btns}</nav>
      <div class="promo"><b>Verify before returning</b><p>Check the Student ID and proof of ownership on every claim.</p><button id="pr">Open claims ↗</button></div></aside>
    <section class="main"><div class="bar"><div><small>Admin portal · Holy Cross of Davao College</small><h2 id="title">Dashboard</h2></div>
      <div class="me"><span>${esc(user.full_name)}</span><button class="ghost sm" id="lo">Log out</button></div></div>
      <div id="msg"></div><div id="view"></div></section></div>`
  : `<div class="app">
    <header class="hero"><div class="hero-top"><img class="logo" src="assets/logo.png" alt="HCDC logo">
      <div class="who"><small>Welcome back</small><b>${esc(user.full_name)}</b><small>${esc(user.grade)} · ${esc(user.student_id)}</small></div>
      <button class="iconbtn" id="lo" aria-label="Log out">${ico('out')}</button></div>
      <p class="eyebrow">Holy Cross of Davao College</p><h1>Lost something?<br>Let’s find it.</h1>
      <button class="chip">${ico('plus')} Report an item</button></header>
    <main class="sheet"><div id="msg"></div><div id="view"></div></main>
    <nav class="dock nav">${btns}</nav><button class="fab" id="fab" aria-label="Report an item">${ico('plus')}</button></div>`;
  $('#lo').onclick = logout;
  document.querySelectorAll('.nav button').forEach(b => b.onclick = () => show(b.dataset.t));
  $('#view').addEventListener('click', e => { const s = e.target.closest('[data-seg]'); if (s) show(s.dataset.seg); });
  $('#pr')?.addEventListener('click', () => show('claims'));
  $('.chip')?.addEventListener('click', () => show('report'));
  $('#fab')?.addEventListener('click', () => show('report'));
  show('dash');
}
async function show(t) {
  tab = t; editing = ['add', 'addlost', 'report'].includes(t) ? editing : null; note('');
  document.querySelectorAll('.nav button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  const T = $('#title'); if (T) T.textContent = (TABS.find(x => x[0] === t) || [0, T.textContent])[1];
  try {
    if (t === 'dash') return await dash();
    if (['report', 'add', 'addlost'].includes(t)) return formView();
    if (t === 'mine' || t === 'items') return await itemsView();
    if (t === 'catalog') return await catalogView();
    if (t === 'lostcat') return await lostView();
    if (t === 'students') return await studentsView();
    if (t === 'claims') return await claimsView();
  } catch (e) { if (/log in/i.test(e.message)) { user = null; authView(); } else note(e.message); }
}
const empty = t => `<div class="card empty">${t}</div>`;

/* ---------- Views ---------- */
function adminDash(items, claims, n) {
  const pend = n(i => i.status === 'pending'), done = n(i => i.status === 'returned'), openC = claims.filter(c => c.status === 'pending');
  const pct = items.length ? Math.round(done / items.length * 100) : 0;
  const tiles = [['01', 'Waiting for review', pend, 't1'], ['02', 'Stored safely', n(i => i.status === 'stored'), 't2'], ['03', 'Returned', done, 't3']];
  const mini = (t, s) => `<div class="mini"><b>${esc(t)}</b><small>${esc(s)}</small></div>`;
  $('#view').innerHTML = `<div class="banner"><div><p class="eyebrow">Hello, ${esc(user.full_name)}!</p><h1>${pend} report${pend === 1 ? '' : 's'} waiting<br>for your review</h1><button class="dark" id="go">Review reports ↗</button></div>
    <div class="tiles">${tiles.map(([k, l, v, c]) => `<div class="tile ${c}"><small>${k}</small><div><b>${v}</b><p>${l}</p></div></div>`).join('')}</div></div>
    <div class="cols"><div class="card"><h2>Recent reports</h2>${table(['Item', 'Type', 'Category', 'Reported by', 'Date reported', 'Status'],
      items.slice(0, 8).map(i => [esc(i.name), `<span class="tag">${i.type}</span>`, esc(i.category), `${esc(i.reporter)} (${esc(i.reporter_sid)})`, esc(i.created_at), `<span class="tag ${i.status}">${i.status}</span>`]))}</div>
    <aside class="card rail"><div class="rail-head"><h2>Needs attention</h2><button class="link" id="sa">See all</button></div>
      <p class="lbl">Return rate</p><div class="prog"><i style="width:${pct}%"></i></div><small>${pct}% of reports returned</small>
      <p class="lbl">Open claims (${openC.length})</p>${openC.slice(0, 3).map(c => mini(c.item_name, c.claimant)).join('') || '<small>No open claims.</small>'}
      <p class="lbl">New reports</p>${items.filter(i => i.status === 'pending').slice(0, 3).map(i => mini(i.name, i.reporter + ' · ' + i.type)).join('') || '<small>Nothing new.</small>'}</aside></div>`;
  $('#go').onclick = () => show('items'); $('#sa').onclick = () => show('claims');
}
async function dash() {
  const items = await api('items_list'), claims = await api('claims_list');
  const n = f => items.filter(f).length;
  if (ROLE === 'admin') return adminDash(items, claims, n);
  const stats = ROLE === 'admin'
    ? [['Waiting for review', n(i => i.status === 'pending')], ['Stored safely', n(i => i.status === 'stored')], ['Returned', n(i => i.status === 'returned')], ['Open claims', claims.filter(c => c.status === 'pending').length]]
    : [['My reports', items.length], ['Waiting for admin', n(i => i.status === 'pending')], ['Returned to me', n(i => i.status === 'returned')], ['My claims', claims.length]];
  $('#view').innerHTML = `<div class="grid">${stats.map(([l, v]) => `<div class="card stat"><b>${v}</b>${l}</div>`).join('')}</div>
  <div class="card"><h2>How it works</h2><p class="sub">${ROLE === 'admin'
    ? 'Review new reports, keep found items safe, then verify each claim using the student ID and proof of ownership before approving.'
    : 'Lost or found something? Report it here and hand found items to the admin office. The admin keeps everything safe. If an item is yours, send a claim with your Student ID and proof.'}</p></div>`
  + (ROLE === 'admin' ? `<div class="card"><h2>Recent reports</h2>${table(['Item', 'Type', 'Category', 'Reported by', 'Date reported', 'Status'],
      items.slice(0, 8).map(i => [esc(i.name), `<span class="tag">${i.type}</span>`, esc(i.category), `${esc(i.reporter)} (${esc(i.reporter_sid)})`, esc(i.created_at), `<span class="tag ${i.status}">${i.status}</span>`]))}</div>` : '');
}
const table = (heads, rows) => rows.length
  ? `<div style="overflow-x:auto"><table class="tbl"><thead><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
  : '<p class="empty">Nothing here yet.</p>';
async function studentsView() {
  const st = await api('students_list');
  $('#view').innerHTML = `<div class="card"><h2>Registered students (${st.length})</h2>${table(['Name', 'Student ID', 'Grade', 'School email', 'Registered', 'Last login', 'Reports'],
    st.map(s => [esc(s.full_name), esc(s.student_id), esc(s.grade), s.email ? esc(s.email) + (+s.email_verified ? ' ✓' : ' (unverified)') : '—', esc(s.created_at), s.last_login ? esc(s.last_login) : 'Never', s.reports]))}</div>`;
}
function formView() {
  const e = editing || {}, isAdmin = ROLE === 'admin';
  const fixed = !e.id ? (tab === 'add' ? 'found' : tab === 'addlost' ? 'lost' : null) : null;
  $('#view').innerHTML = `<div class="card"><h2>${e.id ? 'Edit item' : (fixed === 'lost' ? 'Add lost item' : fixed === 'found' ? 'Add found item' : 'Report an item')}</h2>
  <form id="f"><div class="two"><div><label>Type</label><select name="type" ${fixed ? 'disabled' : ''}>
    <option value="lost" ${e.type === 'lost' || fixed === 'lost' ? 'selected' : ''}>I lost something</option>
    <option value="found" ${e.type === 'found' || fixed === 'found' ? 'selected' : ''}>I found something</option></select></div>
    <div><label>Category</label><select name="category">${CATS.map(c => `<option ${e.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div></div>
    <label>Item name</label><input name="name" required maxlength="100" value="${esc(e.name)}" placeholder="e.g. Blue Nike backpack">
    <label>Photo</label>
    <label class="upbtn" for="photo">📷 Upload a Photo</label>
    <input type="file" id="photo" name="photo" accept="image/jpeg,image/png,image/webp" hidden>
    <span id="fname" class="sub"> JPG, PNG or WebP, max 3 MB</span>
    <label>Description</label><textarea name="description" rows="3" maxlength="1000" placeholder="Color, brand, marks…">${esc(e.description)}</textarea>
    <div class="two"><div><label>Where</label><input name="location" required maxlength="120" value="${esc(e.location)}"></div>
    <div><label>Date</label><input type="date" name="date_event" required max="${new Date().toISOString().slice(0, 10)}" value="${esc(e.date_event)}"></div></div>
    ${isAdmin && e.id ? `<label>Status</label><select name="status">${['pending', 'stored', 'returned', 'closed'].map(s => `<option ${e.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select>` : ''}
    ${!isAdmin && !e.id ? '<p class="sub" style="margin-top:12px">Found something? Please bring it to the admin office after reporting.</p>' : ''}
    <button class="full">${e.id ? 'Save changes' : 'Submit'}</button></form></div>`;
  $('#photo').onchange = ev => { $('#fname').textContent = ev.target.files[0] ? ' ' + ev.target.files[0].name : ' JPG, PNG or WebP, max 3 MB'; };
  $('#f').addEventListener('submit', async ev => {
    ev.preventDefault(); const b = form(ev.target); if (fixed) b.type = fixed; if (e.id) b.id = e.id;
    const file = b.photo; delete b.photo; let msg = 'Saved.', kind = 'good';
    try {
      const r = await api('item_save', b);
      if (file && file.size) { try { await upload(e.id || r.id, file); } catch (er) { msg = 'Saved, but the photo failed: ' + er.message; kind = 'err'; } }
      editing = null; show(isAdmin ? 'items' : 'mine'); note(msg, kind);
    } catch (er) { note(er.message); }
  });
}
async function itemsView() {
  const items = await api('items_list'), admin = ROLE === 'admin';
  $('#view').innerHTML = items.length ? `<div class="grid">${items.map(i => `<div class="item ${i.type}">${pic(i)}
    <b>${esc(i.name)}</b> <span class="tag ${i.status}">${i.status}</span> <span class="tag">${i.type}</span>
    <p>${esc(i.category)} · ${esc(i.location)} · ${esc(i.date_event)}</p><p>${esc(i.description)}</p>
    ${admin ? `<p>Reported by ${esc(i.reporter)} (${esc(i.reporter_sid)})</p>` : ''}
    <div class="row">${admin || i.status === 'pending' ? `<button class="sm" data-e="${i.id}">Edit</button><button class="sm bad" data-d="${i.id}">Delete</button>` : ''}</div></div>`).join('')}</div>`
    : empty(admin ? 'No items yet.' : 'You have no reports yet. Use “Report item” to start.');
  document.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { editing = items.find(i => i.id == b.dataset.e); tab = admin ? 'items' : 'report'; formView(); });
  document.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => {
    if (!confirm('Delete this item?')) return;
    try { await api('item_delete', { id: +b.dataset.d }); itemsView(); } catch (er) { note(er.message); }
  });
}
async function catalogView() {
  const items = await api('catalog');
  $('#view').innerHTML = seg('catalog') + (items.length ? `<div class="grid">${items.map(i => `<div class="item found pick">${pic(i)}<b>${esc(i.name)}</b>
    <p>${esc(i.category)} · found at ${esc(i.location)} · ${esc(i.date_event)}</p><p>${esc(i.description)}</p>
    <div class="row"><button class="sm" data-c="${i.id}">This is mine</button></div></div>`).join('')}</div>` : empty('No found items are being held right now.'));
  document.querySelectorAll('[data-c]').forEach(b => b.onclick = () => claimForm(+b.dataset.c, items.find(i => i.id == b.dataset.c)));
}
async function lostView() {
  const items = await api('lost_catalog');
  $('#view').innerHTML = seg('lostcat') + (items.length ? `<div class="grid">${items.map(i => `<div class="item lost pick">${pic(i)}<b>${esc(i.name)}</b>
    <p>${esc(i.category)} · lost near ${esc(i.location)} · ${esc(i.date_event)}</p><p>${esc(i.description)}</p>
    <p>Found this? Please bring it to the admin office.</p>
    <div class="row"><button class="sm" data-f="${i.id}">I found this</button></div></div>`).join('')}</div>` : empty('No lost items have been reported right now.'));
  document.querySelectorAll('[data-f]').forEach(b => b.onclick = () => claimForm(+b.dataset.f, items.find(i => i.id == b.dataset.f), 'found_report'));
}
function claimForm(id, it, mode = 'claim') {
  const isFinder = mode === 'found_report';
  $('#view').innerHTML = `<div class="card">
    <h2>${isFinder ? 'Report found match:' : 'Claim:'} ${esc(it.name)}</h2>
    <p class="sub">${isFinder
      ? 'Let the owner and admin know where you found it and attach a photo.'
      : 'The admin will verify your Student ID, details, and proof photo before returning the item.'}</p>
    <form id="f">
      <label>Your Student ID</label>
      <input name="proof_student_id" required maxlength="30" value="${esc(user.student_id)}">

      <label>School email</label>
      <input name="school_email" type="email" required maxlength="120" autocomplete="email" placeholder="yourname@hcdc.edu.ph" value="${esc(user.email || '')}" ${user.email ? 'readonly' : ''}>

      <label>${isFinder ? 'Where and when did you find it?' : 'Where and when did you last see this item?'}</label>
      <input name="last_seen_location" required maxlength="150" placeholder="${isFinder ? 'e.g. MH123, under the back row desk, Nov 27 around 3 PM' : 'e.g. Room MH123 after our 2:30 PM class'}">

      <label>${isFinder ? 'Details / current status (e.g. turned over to admin)' : 'Proof of ownership'}</label>
      <textarea name="proof_text" rows="4" required minlength="10" maxlength="1000" placeholder="${isFinder
        ? 'Describe where you left it or any identifying details you noticed.'
        : 'Describe unique marks, stickers, contents, serial number, or receipts only the owner would know.'}"></textarea>

      <label>${isFinder ? 'Photo of the item you found' : 'Proof photo (receipt, old photo with the item, etc.)'}</label>
      <label class="upbtn" for="cphoto">📷 Upload Proof Photo</label>
      <input type="file" id="cphoto" name="proof_photo" accept="image/jpeg,image/png,image/webp" hidden>
      <span id="cfname" class="sub"> JPG, PNG or WebP, max 3 MB</span>

      <div class="row" style="margin-top:14px">
        <button type="button" class="ghost" id="cancelClaim">Cancel</button>
        <button style="flex:1">${isFinder ? 'Submit found report' : 'Send claim'}</button>
      </div>
    </form>
  </div>`;

  $('#cancelClaim').onclick = () => show(isFinder ? 'lostcat' : 'catalog');
  $('#cphoto').onchange = ev => {
    $('#cfname').textContent = ev.target.files[0] ? ' ' + ev.target.files[0].name : ' JPG, PNG or WebP, max 3 MB';
  };

  $('#f').addEventListener('submit', async ev => {
    ev.preventDefault();
    const b = form(ev.target);
    const file = b.proof_photo;
    delete b.proof_photo;
    try {
      const r = await api('claim_create', { ...b, item_id: id });
      if (file && file.size) {
        const fd = new FormData();
        fd.append('id', r.id);
        fd.append('photo', file);
        const up = await fetch('api.php?action=claim_photo', {
          method: 'POST',
          headers: { 'X-CSRF-Token': csrf || '' },
          body: fd,
          credentials: 'same-origin'
        });
        const ud = await up.json();
        if (!up.ok) throw new Error(ud.error || 'Photo upload failed');
      }
      return claimVerifyView(r.id, b.school_email);
    } catch (er) {
      note(er.message);
    }
  });
}
function claimVerifyView(cid, email) {
  $('#view').innerHTML = `<div class="card">
    <h2>Verify your school email</h2>
    <p class="sub">We sent a 6-digit code to ${esc(email)}. Enter it to finish sending your claim. The code expires in 15 minutes.</p>
    <form id="f"><label>6-digit code</label>
      <input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="one-time-code">
      <div id="msg"></div>
      <div class="row" style="margin-top:14px"><button type="button" class="ghost" id="rs">Send a new code</button><button style="flex:1">Verify &amp; send claim</button></div>
    </form></div>`;
  $('#rs').onclick = async () => { try { await api('claim_resend', { id: cid }); note('A new code was sent.', 'good'); } catch (er) { note(er.message); } };
  $('#f').addEventListener('submit', async e => {
    e.preventDefault();
    try { await api('claim_verify', { id: cid, code: form(e.target).code }); show('claims'); note('Claim sent! The admin will review it.', 'good'); } catch (er) { note(er.message); }
  });
}
async function claimsView() {
  const cl = await api('claims_list'), admin = ROLE === 'admin';
  $('#view').innerHTML = cl.length ? `<div class="grid">${cl.map(c => `<div class="item">
    ${c.proof_photo ? `<img class="thumb" src="uploads/${esc(c.proof_photo)}" alt="Proof photo" loading="lazy">` : ''}
    <b>${esc(c.item_name)}</b> <span class="tag ${c.status}">${c.status}</span>
    ${admin ? `<p>Claimant: ${esc(c.claimant)} (account ${esc(c.claimant_sid)})</p><p>ID given: ${esc(c.proof_student_id)} ${c.proof_student_id === c.claimant_sid ? '✓ matches' : '✗ does not match'}</p><p>School email: ${esc(c.school_email || '—')}</p>` : ''}
    ${c.last_seen_location ? `<p><b>Last seen / found at:</b> ${esc(c.last_seen_location)}</p>` : ''}
    <p><b>Proof:</b> ${esc(c.proof_text)}</p>
    ${admin && c.status === 'pending' ? `<div class="row"><button class="sm ok" data-a="${c.id}">Approve</button><button class="sm bad" data-r="${c.id}">Reject</button></div>` : ''}</div>`).join('')}</div>` : empty('No claims yet.');
  const decide = (id, d) => async () => { try { await api('claim_decide', { id, decision: d }); claimsView(); } catch (er) { note(er.message); } };
  document.querySelectorAll('[data-a]').forEach(b => b.onclick = decide(+b.dataset.a, 'approved'));
  document.querySelectorAll('[data-r]').forEach(b => b.onclick = decide(+b.dataset.r, 'rejected'));
}
boot();