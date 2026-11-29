'use strict';
const $ = id => document.getElementById(id);
const h = (tag, txt, cls) => { const e = document.createElement(tag); if (txt != null) e.textContent = txt; if (cls) e.className = cls; return e; };
const fresh = () => ({ step: 'idle', cats: [], cat: null, desc: '', area: '', lm: '', photo: null, loc: '', note: '', draftId: null });

let lang = 'en', db = [], speak = false, rate = 0.9, rec = null, listening = false, silenceT = null;
let lastQ = '', pendingRes = null, st = fresh();

const T = k => S[lang][k];
const fmt = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);
const catName = c => S[lang].cats[c];

// ---------- storage ----------
function load() {
  try { db = JSON.parse(localStorage.getItem('cv_demo') || '[]'); } catch (e) { db = []; }
  try { lang = localStorage.getItem('cv_lang') || 'en'; } catch (e) { /* storage blocked */ }
}
function persist() { try { localStorage.setItem('cv_demo', JSON.stringify(db)); } catch (e) { /* ignore */ } }
function newId() {
  let id;
  do { id = String(1000 + Math.floor(Math.random() * 9000)); } while (db.some(r => r.demo_id.endsWith(id)));
  return 'CV-DEMO-' + id;
}

// ---------- conversation ----------
function add(msg, cls) {
  const d = h('div', msg, 'msg ' + cls);
  $('log').append(d);
  d.scrollIntoView({ block: 'nearest' });
  return d;
}
function say(msg) {
  lastQ = msg;
  add(msg, 'bot');
  if (!speak) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(msg);
    u.lang = LANGS[lang].code; u.rate = rate;
    speechSynthesis.speak(u);
  } catch (e) { /* no speech voice available */ }
}
function showType() { $('typebox').hidden = false; }
function clearPanel() { $('panel').innerHTML = ''; }
function chips(items, onPick) {
  const w = h('div', null, 'chips');
  items.forEach(([label, val]) => { const b = h('button', label); b.onclick = () => onPick(val); w.append(b); });
  return w;
}

// ---------- voice input ----------
function listen(onFinal) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (listening) { rec.stop(); return; }
  if (!SR) { showType(); add('Voice input needs Chrome or Edge. Please type below.', 'bot'); return; }
  if (!navigator.onLine) { showType(); add(T('off'), 'bot'); return; }
  try { speechSynthesis.cancel(); } catch (e) { /* ignore */ }
  rec = new SR();
  rec.lang = LANGS[lang].code;
  rec.interimResults = true;
  let heard = false;
  rec.onstart = () => {
    listening = true;
    $('mic').classList.add('on');
    $('micl').textContent = T('stop');
    silenceT = setTimeout(() => { if (!heard) { rec.stop(); say(T('silence')); showType(); } }, 5000);
  };
  rec.onspeechstart = () => { heard = true; clearTimeout(silenceT); };
  rec.onresult = e => {
    heard = true; clearTimeout(silenceT);
    const last = e.results[e.results.length - 1];
    const text = [...e.results].map(x => x[0].transcript).join(' ');
    showType(); $('box').value = text;
    if (last.isFinal) { $('box').value = ''; onFinal(text, last[0].confidence); }
  };
  rec.onerror = () => { if (!heard) say(T('silence')); showType(); };
  rec.onend = () => {
    listening = false; clearTimeout(silenceT);
    $('mic').classList.remove('on'); $('micl').textContent = T('tap');
  };
  rec.start();
}
function heardMain(text, conf) {
  if (conf && conf < 0.55) { add(text, 'me low'); say(T('noise')); showType(); return; }
  add(text, 'me'); handle(text);
}

// ---------- routing ----------
function handle(raw) {
  const t = raw.trim();
  if (!t) return;
  const id = (t.match(/\b(\d{4})\b/) || [])[1];
  if (id && /status|complaint|check|स्थिति|स्थिती|शिकायत|तक्रार|ಸ್ಥಿತಿ|ದೂರು/i.test(t)) { statusFlow(id); return; }
  if (pendingRes) { answerResolution(t); return; }
  if (st.step === 'idle') startReport(t);
  else if (st.step === 'area') { st.area = t; afterArea(); }
  else if (st.step === 'lm') { st.lm = UNSURE.test(t) ? '' : t; toEvidence(); }
  else if (st.step === 'cat') startReport(t);
}

// ---------- filing a complaint ----------
function startReport(t) {
  const found = CATS.filter(c => KW[c].test(t));
  st = fresh(); st.desc = t;
  const m = t.match(LM);
  if (m) st.lm = (m[1] || m[2] || '').replace(/^(mere|meri|mera|my|the)\s+/i, '').trim();
  if (found.length === 1) { st.cat = found[0]; afterCat(); return; }
  st.step = 'cat';
  say(found.length ? T('which') : T('pick'));
  clearPanel();
  $('panel').append(chips((found.length ? found : CATS).map(c => [catName(c), c]), c => { st.cat = c; add(catName(c), 'me'); clearPanel(); afterCat(); }));
}
function afterCat() {
  say(fmt(T('noted'), { c: catName(st.cat) }));
  st.step = 'area'; say(T('askArea'));
}
function afterArea() {
  if (st.lm) { toEvidence(); return; }
  st.step = 'lm'; say(T('askLm'));
  clearPanel();
  $('panel').append(chips([[T('unsure'), '']], () => { add(T('unsure'), 'me'); st.lm = ''; clearPanel(); toEvidence(); }));
}
function toEvidence() {
  clearPanel(); st.step = 'ev'; say(T('evQ')); drawEvidence();
}
function drawEvidence() {
  const p = $('panel'); p.innerHTML = '';
  const card = h('div', null, 'card');
  const row = h('div', null, 'chips');
  const file = h('input'); file.type = 'file'; file.accept = 'image/*'; file.hidden = true;
  file.onchange = () => { if (file.files[0]) { st.photo = URL.createObjectURL(file.files[0]); drawEvidence(); } };
  const bp = h('button', T('photo')); bp.onclick = () => file.click();
  const bl = h('button', T('loc'));
  bl.onclick = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      pos => { st.loc = pos.coords.latitude.toFixed(4) + ', ' + pos.coords.longitude.toFixed(4); drawEvidence(); },
      () => add('Location permission was not given. You can type the landmark instead.', 'bot'));
  };
  const bn = h('button', T('note'));
  bn.onclick = () => listen(text => { st.note = text; drawEvidence(); });
  row.append(bp, bl, bn, file);
  card.append(row);
  if (st.photo) { const i = h('img'); i.src = st.photo; i.className = 'thumb'; i.alt = 'Attached photo'; card.append(i, rm(() => { st.photo = null; drawEvidence(); })); }
  if (st.loc) { card.append(h('p', T('loc') + ': ' + st.loc), rm(() => { st.loc = ''; drawEvidence(); })); }
  if (st.note) { card.append(h('p', T('note') + ': ' + st.note), rm(() => { st.note = ''; drawEvidence(); })); }
  const go = h('button', T('rev'), 'btn'); go.onclick = toReview;
  card.append(go); p.append(card);
}
function rm(fn) { const b = h('button', T('remove'), 'btn alt'); b.onclick = fn; return b; }
const evList = () => [st.photo && 'photo', st.loc && 'location: ' + st.loc, st.note && 'voice note'].filter(Boolean);

function toReview() {
  st.step = 'review'; say(T('review'));
  const p = $('panel'); p.innerHTML = '';
  const c = h('div', null, 'card');
  const sel = h('select'); CATS.forEach(k => { const o = h('option', catName(k)); o.value = k; if (k === st.cat) o.selected = true; sel.append(o); });
  sel.onchange = () => { st.cat = sel.value; };
  const field = (label, key, tag) => {
    const l = h('label', label), i = h(tag || 'input'); i.value = st[key] || '';
    i.oninput = () => { st[key] = i.value; }; l.append(i); return l;
  };
  const lc = h('label', T('cat')); lc.append(sel);
  c.append(lc, field(T('desc'), 'desc', 'textarea'), field(T('area'), 'area'), field(T('lm'), 'lm'));
  c.append(h('p', T('lang') + ': ' + LANGS[lang].label, 'mut'), h('p', T('ev') + ': ' + (evList().join(', ') || T('none')), 'mut'));
  c.append(h('div', T('demo'), 'demo'));
  const ok = h('button', navigator.onLine ? T('confirm') : T('draft'), 'btn ok'); ok.onclick = confirmSave;
  c.append(ok); p.append(c);
}
function confirmSave() {
  const offline = !navigator.onLine;
  const rec_ = {
    demo_id: st.draftId || newId(), category: st.cat, description: st.desc, area: st.area, landmark: st.lm,
    language: lang, evidence_attached: evList(), timestamp: new Date().toISOString(),
    status: offline ? 'Draft' : 'Registered', resolution_feedback: ''
  };
  const i = db.findIndex(r => r.demo_id === rec_.demo_id);
  if (i >= 0) db[i] = rec_; else db.unshift(rec_);
  persist();
  clearPanel(); st = fresh();
  const shortId = rec_.demo_id.slice(-4);
  if (offline) { say(T('offb')); }
  else {
    say(fmt(T('done'), { id: shortId }));
    const c = h('div', null, 'card');
    c.append(h('b', rec_.demo_id), h('p', 'Recorded in CivicVoice demo', 'mut'), h('div', T('demo'), 'demo'));
    $('panel').append(c);
  }
  drawSaved();
}

// ---------- status lookup and resolution proof ----------
function statusFlow(id) {
  pendingRes = null; clearPanel();
  const r = db.find(x => x.demo_id.endsWith(id));
  if (!r) {
    say(fmt(T('nf'), { id }));
    $('panel').append(chips(db.slice(0, 5).map(x => [x.demo_id + ' · ' + catName(x.category), x.demo_id.slice(-4)]), statusFlow));
    return;
  }
  say(fmt(T('st'), { id, s: r.status === 'Draft' ? T('offb') : r.status }));
  if (r.status === 'Resolved') {
    pendingRes = r;
    say(fmt(T('rq'), { c: catName(r.category) }));
    $('panel').append(chips([[T('fixed'), 'y'], [T('still'), 'n']], v => { add(v === 'y' ? T('fixed') : T('still'), 'me'); finishResolution(v === 'y', ''); }));
  }
}
function answerResolution(t) {
  if (NO.test(t)) finishResolution(false, t);
  else if (YES.test(t)) finishResolution(true, t);
  else say(fmt(T('rq'), { c: catName(pendingRes.category) }));
}
function finishResolution(fixed, text) {
  const r = pendingRes; pendingRes = null; clearPanel();
  if (!r) return;
  if (fixed) { r.resolution_feedback = 'Citizen confirmed fixed'; say(T('thx')); }
  else { r.status = 'Reopened'; r.resolution_feedback = 'Citizen says still an issue' + (text ? ': ' + text : ''); say(T('reo')); }
  persist(); drawSaved();
}

// ---------- saved complaints ----------
function drawSaved() {
  const sum = $('sum'); sum.innerHTML = '';
  [['Total', db.length], ['Reopened', db.filter(r => r.status === 'Reopened').length], ['Resolved', db.filter(r => r.status === 'Resolved').length]]
    .forEach(([a, b]) => { const d = h('div', null, 'stat'); d.append(h('b', b), h('span', a)); sum.append(d); });
  const list = $('list'); list.innerHTML = '';
  if (!db.length) { list.append(h('p', T('empty'), 'mut')); return; }
  db.forEach(r => {
    const c = h('div', null, 'card');
    const top = h('div', null, 'hd');
    top.append(h('b', r.demo_id), h('span', r.status === 'Draft' ? T('offb') : r.status, 'badge ' + (r.status === 'Resolved' ? 'ok' : r.status === 'Draft' || r.status === 'Reopened' ? 'warn' : '')));
    c.append(top, h('p', catName(r.category) + ' · ' + (r.area || '-') + (r.landmark ? ' (' + r.landmark + ')' : '')), h('p', r.description, 'mut'));
    if (r.evidence_attached.length) c.append(h('p', T('ev') + ': ' + r.evidence_attached.join(', '), 'mut'));
    if (r.resolution_feedback) c.append(h('p', r.resolution_feedback, 'mut'));
    c.append(h('div', 'Demo only', 'demo'));
    if (r.status === 'Draft') {
      const b = h('button', T('rev'), 'btn');
      b.onclick = () => { st = { ...fresh(), step: 'review', cat: r.category, desc: r.description, area: r.area, lm: r.landmark, draftId: r.demo_id }; showTab('home'); toReview(); };
      c.append(b);
    } else {
      const l = h('label', 'Demo controls', 'mut'), s = h('select');
      STATUSES.forEach(x => { const o = h('option', x); o.value = x; if (x === r.status) o.selected = true; s.append(o); });
      s.onchange = () => { r.status = s.value; persist(); drawSaved(); };
      l.append(s); c.append(l);
    }
    list.append(c);
  });
}

// ---------- shell ----------
function showTab(t) {
  $('home').hidden = t !== 'home'; $('saved').hidden = t !== 'saved';
  $('tabH').classList.toggle('on', t === 'home'); $('tabS').classList.toggle('on', t === 'saved');
  if (t === 'saved') drawSaved();
}
function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-k]').forEach(e => { e.textContent = T(e.dataset.k); });
  document.querySelectorAll('[data-p]').forEach(e => { e.placeholder = T(e.dataset.p); });
  const pills = $('pills'); pills.innerHTML = '';
  Object.keys(LANGS).forEach(k => {
    const b = h('button', LANGS[k].label); b.setAttribute('aria-pressed', String(k === lang));
    b.onclick = () => { lang = k; try { localStorage.setItem('cv_lang', k); } catch (e) { /* ignore */ } applyLang(); drawSaved(); say(T('askDesc')); };
    pills.append(b);
  });
}
function updateNet() {
  const n = $('net');
  n.hidden = navigator.onLine;
  n.textContent = T('off');
  if (navigator.onLine && db.some(r => r.status === 'Draft')) { say(T('rev')); }
}
function send() {
  const t = $('box').value.trim();
  if (t) { $('box').value = ''; add(t, 'me'); handle(t); }
}
function init() {
  load(); applyLang();
  $('mic').onclick = () => listen(heardMain);
  $('typebtn').onclick = () => { showType(); $('box').focus(); };
  $('rep').onclick = () => { if (lastQ) { const v = speak; speak = true; say(lastQ); speak = v; } };
  $('send').onclick = send;
  $('box').onkeydown = e => { if (e.key === 'Enter') send(); };
  $('el').onchange = e => { document.body.classList.toggle('elder', e.target.checked); if (e.target.checked) { $('rd').checked = true; speak = true; } };
  $('rd').onchange = e => { speak = e.target.checked; };
  $('sp').onchange = e => { rate = parseFloat(e.target.value); };
  $('tabH').onclick = () => showTab('home');
  $('tabS').onclick = () => showTab('saved');
  window.addEventListener('online', updateNet);
  window.addEventListener('offline', updateNet);
  updateNet(); drawSaved(); say(T('askDesc'));
}
init();
