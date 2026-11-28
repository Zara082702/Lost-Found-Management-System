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
    if (!r.ok) throw new Error(d.error || 'Request failed');
    return d;
  } catch (e) { throw new Error(e.message || 'Cannot reach the server.'); }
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
      <label>Grade / section</label><input name="grade" required maxlength="30">` : ''}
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
      if (reg) { await api('register', b); note('Account created. You can log in now.', 'good'); setTimeout(() => authView('login'), 900); return; }
      const d = await api('login', { ...b, role: ROLE }); user = d.user; csrf = d.csrf; home();
    } catch (er) { note(er.message); }
  });
}
async function logout() { await api('logout', {}); user = null; csrf = null; authView(); }

/* ---------- Shell ---------- */
function home() {
  const tabs = ROLE === 'admin'
    ? [['dash', 'Dashboard'], ['items', 'All items'], ['students', 'Students'], ['add', 'Add found item'], ['addlost', 'Add lost item'], ['claims', 'Claims']]
    : [['dash', 'Home'], ['report', 'Report item'], ['mine', 'My reports'], ['catalog', 'Found items'], ['lostcat', 'Lost items'], ['claims', 'My claims']];
  $('#app').innerHTML = `<div class="wrap">
    <div class="card top"><div class="brand" style="margin:0"><img class="logo" src="assets/logo.png" alt="HCDC logo"><div><h2 style="margin:0">${esc(user.full_name)}</h2>
    <p class="sub" style="margin:0">${ROLE === 'admin' ? 'Administrator' : esc(user.grade) + ' · ' + esc(user.student_id)}</p></div></div>
    <button class="ghost sm" id="lo">Log out</button></div>
    <div class="tabs">${tabs.map(([k, l]) => `<button data-t="${k}">${l}</button>`).join('')}</div>
    <div id="msg"></div><div id="view"></div></div>`;
  $('#lo').onclick = logout;
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => show(b.dataset.t));
  show('dash');
}
async function show(t) {
  tab = t; editing = ['add', 'addlost', 'report'].includes(t) ? editing : null; note('');
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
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
async function dash() {
  const items = await api('items_list'), claims = await api('claims_list');
  const n = f => items.filter(f).length;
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
  $('#view').innerHTML = `<div class="card"><h2>Registered students (${st.length})</h2>${table(['Name', 'Student ID', 'Grade', 'Registered', 'Last login', 'Reports'],
    st.map(s => [esc(s.full_name), esc(s.student_id), esc(s.grade), esc(s.created_at), s.last_login ? esc(s.last_login) : 'Never', s.reports]))}</div>`;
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
  $('#view').innerHTML = items.length ? `<div class="grid">${items.map(i => `<div class="item found">${pic(i)}<b>${esc(i.name)}</b>
    <p>${esc(i.category)} · found at ${esc(i.location)} · ${esc(i.date_event)}</p><p>${esc(i.description)}</p>
    <div class="row"><button class="sm" data-c="${i.id}">This is mine</button></div></div>`).join('')}</div>` : empty('No found items are being held right now.');
  document.querySelectorAll('[data-c]').forEach(b => b.onclick = () => claimForm(+b.dataset.c, items.find(i => i.id == b.dataset.c)));
}
async function lostView() {
  const items = await api('lost_catalog');
  $('#view').innerHTML = items.length ? `<div class="grid">${items.map(i => `<div class="item lost">${pic(i)}<b>${esc(i.name)}</b>
    <p>${esc(i.category)} · lost near ${esc(i.location)} · ${esc(i.date_event)}</p><p>${esc(i.description)}</p>
    <p>Found this? Please bring it to the admin office.</p></div>`).join('')}</div>` : empty('No lost items have been reported right now.');
}
function claimForm(id, it) {
  $('#view').innerHTML = `<div class="card"><h2>Claim: ${esc(it.name)}</h2><p class="sub">The admin will check your ID and proof before returning the item.</p>
  <form id="f"><label>Your Student ID</label><input name="proof_student_id" required maxlength="30">
  <label>Proof of ownership</label><textarea name="proof_text" rows="4" required minlength="10" maxlength="1000" placeholder="Describe marks, contents, serial number, or other details only the owner would know."></textarea>
  <button class="full">Send claim</button></form></div>`;
  $('#f').addEventListener('submit', async ev => {
    ev.preventDefault();
    try { await api('claim_create', { ...form(ev.target), item_id: id }); show('claims'); note('Claim sent. The admin will review it.', 'good'); } catch (er) { note(er.message); }
  });
}
async function claimsView() {
  const cl = await api('claims_list'), admin = ROLE === 'admin';
  $('#view').innerHTML = cl.length ? `<div class="grid">${cl.map(c => `<div class="item"><b>${esc(c.item_name)}</b> <span class="tag ${c.status}">${c.status}</span>
    ${admin ? `<p>Claimant: ${esc(c.claimant)} (account ${esc(c.claimant_sid)})</p><p>ID given: ${esc(c.proof_student_id)} ${c.proof_student_id === c.claimant_sid ? '✓ matches' : '✗ does not match'}</p>` : ''}
    <p>Proof: ${esc(c.proof_text)}</p>
    ${admin && c.status === 'pending' ? `<div class="row"><button class="sm ok" data-a="${c.id}">Approve</button><button class="sm bad" data-r="${c.id}">Reject</button></div>` : ''}</div>`).join('')}</div>` : empty('No claims yet.');
  const decide = (id, d) => async () => { try { await api('claim_decide', { id, decision: d }); claimsView(); } catch (er) { note(er.message); } };
  document.querySelectorAll('[data-a]').forEach(b => b.onclick = decide(+b.dataset.a, 'approved'));
  document.querySelectorAll('[data-r]').forEach(b => b.onclick = decide(+b.dataset.r, 'rejected'));
}
boot();