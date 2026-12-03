'use strict';
const $ = id => document.getElementById(id);
const h = (tag, txt, cls) => { const e = document.createElement(tag); if (txt != null) e.textContent = txt; if (cls) e.className = cls; return e; };
const fresh = () => ({ step: 'idle', cat: null, title: '', desc: '', area: '', lm: '', photo: null, loc: '', note: '', draftId: null });

let lang = 'en', db = [], notes = [], speak = true, rec = null, listening = false, silenceT = null, autoT = null;
let lastQ = '', pendingRes = null, st = fresh(), noVoiceShown = false, view = 'home', backTo = 'home';
let aiMic = false, whisperPipe = null, whisperBusy = false, mediaRec = null, recStream = null, recTimer = null;

const T = k => S[lang][k];
const fmt = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);
const catName = c => S[lang].cats[c];

// ---------- storage ----------
function load() {
  try { db = JSON.parse(localStorage.getItem('cv_demo') || '[]'); } catch (e) { db = []; }
  try { notes = JSON.parse(localStorage.getItem('cv_notes') || '[]'); } catch (e) { notes = []; }
  try { lang = localStorage.getItem('cv_lang') || 'en'; } catch (e) { /* storage blocked */ }
  try { aiMic = localStorage.getItem('jm_ai_mic') === '1'; } catch (e) { /* storage blocked */ }
}
function persist() {
  try { localStorage.setItem('cv_demo', JSON.stringify(db)); localStorage.setItem('cv_notes', JSON.stringify(notes)); } catch (e) { /* too large or blocked */ }
}
function newId() {
  let id;
  do { id = String(1000 + Math.floor(Math.random() * 9000)); } while (db.some(r => r.demo_id.endsWith(id)));
  return 'CV-DEMO-' + id;
}

// ---------- views ----------
function showView(v) {
  view = v;
  ['home', 'saved', 'notes', 'detail'].forEach(x => { $(x).hidden = x !== v; });
  $('composer').hidden = v !== 'home';
  $('tabH').classList.toggle('on', v === 'home'); $('tabS').classList.toggle('on', v === 'saved');
  if ($('deskTabH')) $('deskTabH').classList.toggle('on', v === 'home');
  if ($('deskTabS')) $('deskTabS').classList.toggle('on', v === 'saved');
  if (v === 'saved') drawSaved();
  if (v === 'notes') drawNotes();
  $('stage').scrollTop = v === 'home' ? $('stage').scrollHeight : 0;
}

// ---------- conversation and voice output ----------
function add(msg, cls) {
  const d = h('div', msg, 'msg ' + cls);
  $('log').append(d);
  $('stage').scrollTop = $('stage').scrollHeight;
  return d;
}
function voiceFor() {
  const vs = (window.speechSynthesis && speechSynthesis.getVoices()) || [];
  const code = LANGS[lang].code;
  const m = vs.filter(v => v.lang && v.lang.toLowerCase().startsWith(code.slice(0, 2)));
  const score = v => (/google|natural|neural|online/i.test(v.name) ? 3 : 0) + (v.lang.toLowerCase().replace('_', '-') === code.toLowerCase() ? 2 : 0) + (v.localService ? 0 : 1);
  return m.sort((a, b) => score(b) - score(a))[0] || null;
}
function talk(msg) {
  if (!speak) return;
  try {
    const v = voiceFor();
    if (!v) { if (!noVoiceShown) { noVoiceShown = true; setHint(T('novoice')); } return; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(msg);
    u.voice = v; u.lang = v.lang; u.rate = 0.9;
    speechSynthesis.speak(u);
  } catch (e) { /* speech not available */ }
}
function say(msg) { lastQ = msg; add(msg, 'bot'); talk(msg); }
function clearPanel() { $('panel').innerHTML = ''; }
function chips(items, onPick) {
  const w = h('div', null, 'chips');
  items.forEach(([label, val]) => { const b = h('button', label); b.onclick = () => onPick(val); w.append(b); });
  return w;
}
function setHint(t) { $('hint').textContent = t; }

// ---------- Upgrade 2: In-browser Whisper (Transformers.js) ----------
function setAiStatus(txt) {
  const el = $('aiStat');
  if (el) el.textContent = txt;
}
function drawAiToggle() {
  const b = $('bAiMic'), lbl = $('aiLabel');
  if (!b || !lbl) return;
  b.setAttribute('aria-pressed', String(aiMic));
  lbl.textContent = aiMic ? T('aiOn') : T('aiOff');
  if (!aiMic) setAiStatus(T('aiHint'));
  else if (whisperPipe) setAiStatus(T('aiReady'));
  else setAiStatus(T('aiHint'));
}
async function loadWhisperModel(mod, modelId) {
  // Use WASM for q8 quantized models; WebGPU in ONNX Runtime Web rejects q8 integer ops
  return await mod.pipeline('automatic-speech-recognition', modelId, {
    device: 'wasm',
    dtype: 'q8',
    progress_callback: info => {
      if (info && typeof info.progress === 'number') {
        setAiStatus(fmt(T('aiLoading'), { p: Math.max(5, Math.min(99, Math.round(info.progress))) }));
      }
    }
  });
}
async function ensureWhisper() {
  if (whisperPipe) return whisperPipe;
  if (whisperBusy) return null;
  whisperBusy = true;
  try {
    setAiStatus(fmt(T('aiLoading'), { p: 5 }));
    const mod = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.4.1');
    if (mod.env) {
      mod.env.allowLocalModels = false;
      mod.env.useBrowserCache = true;
    }
    try {
      whisperPipe = await loadWhisperModel(mod, 'Xenova/whisper-small');
    } catch (primaryErr) {
      console.warn('whisper-small load failed, falling back to whisper-base:', primaryErr);
      whisperPipe = await loadWhisperModel(mod, 'Xenova/whisper-base');
    }
    setAiStatus(T('aiReady'));
    return whisperPipe;
  } catch (err) {
    console.error('Offline AI Mic load failed:', err);
    aiMic = false;
    try { localStorage.setItem('jm_ai_mic', '0'); } catch (e) { /* ignore */ }
    drawAiToggle();
    add(navigator.onLine ? T('aiFail') : T('aiNeedNet'), 'bot');
    return null;
  } finally {
    whisperBusy = false;
  }
}
function devanagariToKannada(str) {
  // Whisper occasionally transliterates spoken Kannada into Devanagari (U+0900..U+097F).
  // Shift Brahmic phonetic code points (+0x0380) into the Kannada Unicode block (U+0C80..U+0CFF).
  let out = '';
  for (let i = 0; i < str.length; i++) {
    const cp = str.charCodeAt(i);
    if (cp >= 0x0901 && cp <= 0x0963) {
      const mapped = cp + 0x0380;
      if (
        mapped === 0x0C84 || mapped === 0x0C8D || mapped === 0x0C91 || mapped === 0x0CA9 ||
        mapped === 0x0CB1 || mapped === 0x0CB4 || (mapped >= 0x0CBA && mapped <= 0x0CBD) ||
        mapped === 0x0CC5 || mapped === 0x0CC9 || (mapped >= 0x0CCE && mapped <= 0x0CDF)
      ) continue;
      out += String.fromCharCode(mapped);
    } else if (cp === 0x0964 || cp === 0x0965) {
      out += '.';
    } else if (cp >= 0x0966 && cp <= 0x096F) {
      out += String.fromCharCode(cp + 0x0380);
    } else {
      out += str[i];
    }
  }
  return out;
}
function cleanTranscript(raw, activeLang) {
  let t = (raw || '').trim();
  if (!t) return '';
  if (activeLang === 'kn' && /[\u0900-\u097F]/.test(t)) {
    t = devanagariToKannada(t);
  }
  if (activeLang === 'hi' || activeLang === 'mr') {
    t = t
      .replace(/(^|\s)गर(?=\s|$)/g, '$1घर')
      .replace(/पाटोल|पोटहोल/g, 'पॉटहोल');
  }
  return t;
}
async function blobTo16kMono(blob) {
  const arr = await blob.arrayBuffer();
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  let decoded;
  try {
    decoded = await ctx.decodeAudioData(arr);
  } finally {
    try { await ctx.close(); } catch (e) { /* ignore */ }
  }
  const targetRate = 16000;
  const length = Math.max(1, Math.ceil(decoded.duration * targetRate));
  const offline = new OfflineAudioContext(1, length, targetRate);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start(0);
  const rendered = await offline.startRendering();
  const pcm = rendered.getChannelData(0);
  // Peak-normalize quiet microphone audio so Whisper decodes Indic consonants cleanly
  let peak = 0;
  for (let i = 0; i < pcm.length; i++) {
    const a = Math.abs(pcm[i]);
    if (a > peak) peak = a;
  }
  if (peak > 0.005 && peak < 0.85) {
    const gain = 0.9 / peak;
    for (let i = 0; i < pcm.length; i++) pcm[i] = Math.max(-1, Math.min(1, pcm[i] * gain));
  }
  return pcm;
}
async function listenWhisper(onFinal) {
  if (listening && mediaRec) {
    try { mediaRec.stop(); } catch (e) { /* ignore */ }
    return;
  }
  const pipe = await ensureWhisper();
  if (!pipe) {
    if (navigator.onLine) listenNative(onFinal);
    return;
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    add(T('aiFail'), 'bot');
    return;
  }
  try { speechSynthesis.cancel(); } catch (e) { /* ignore */ }
  clearTimeout(autoT);
  try {
    recStream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    });
  } catch (e) {
    console.warn('Microphone access error:', e);
    add(T('silence'), 'bot');
    return;
  }
  const chunks = [];
  const rec = new MediaRecorder(recStream);
  mediaRec = rec;
  rec.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
  rec.onstart = () => {
    listening = true;
    $('mic').classList.add('on');
    $('micl').textContent = T('aiRec');
    recTimer = setTimeout(() => { if (listening && mediaRec === rec) rec.stop(); }, 30000);
  };
  rec.onstop = async () => {
    listening = false;
    mediaRec = null;
    clearTimeout(recTimer);
    $('mic').classList.remove('on');
    $('micl').textContent = T('tap');
    if (recStream) { recStream.getTracks().forEach(tr => tr.stop()); recStream = null; }
    if (!chunks.length) { say(T('silence')); return; }
    setAiStatus(T('aiTrans'));
    try {
      const mime = rec.mimeType || (chunks[0] && chunks[0].type) || 'audio/webm';
      const pcm = await blobTo16kMono(new Blob(chunks, { type: mime }));
      const genOpts = {
        language: WHISPER_LANG[lang] || 'english',
        task: 'transcribe',
        chunk_length_s: 30,
        stride_length_s: 5
      };
      if (pipe.tokenizer && typeof pipe.tokenizer.get_prompt_ids === 'function' && WHISPER_PROMPT[lang]) {
        try {
          genOpts.prompt_ids = pipe.tokenizer.get_prompt_ids(WHISPER_PROMPT[lang]);
        } catch (promptErr) { /* ignore if tokenizer version does not support prompt_ids */ }
      }
      const out = await pipe(pcm, genOpts);
      const rawText = (out && out.text ? out.text : '').trim();
      const text = cleanTranscript(rawText, lang);
      setAiStatus(T('aiReady'));
      if (!text) { say(T('silence')); return; }
      $('box').value = text;
      onFinal(text, 1.0);
    } catch (e) {
      console.error('Whisper transcription error:', e);
      setAiStatus(T('aiReady'));
      add(T('aiFail'), 'bot');
    }
  };
  rec.start();
}

// ---------- voice input ----------
function listen(onFinal) {
  if (aiMic) { listenWhisper(onFinal); return; }
  listenNative(onFinal);
}
function listenNative(onFinal) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (listening) { rec.stop(); return; }
  if (!SR) { add('Voice input needs Chrome or Edge (or enable Offline AI Mic). Please type below.', 'bot'); return; }
  if (!navigator.onLine) { add(T('off'), 'bot'); return; }
  try { speechSynthesis.cancel(); } catch (e) { /* ignore */ }
  clearTimeout(autoT);
  rec = new SR();
  rec.lang = LANGS[lang].code;
  rec.interimResults = true;
  let heard = false;
  rec.onstart = () => {
    listening = true; $('mic').classList.add('on'); $('micl').textContent = T('stop');
    silenceT = setTimeout(() => { if (!heard) { rec.stop(); say(T('silence')); } }, 5000);
  };
  rec.onspeechstart = () => { heard = true; clearTimeout(silenceT); };
  rec.onresult = e => {
    heard = true; clearTimeout(silenceT);
    const last = e.results[e.results.length - 1];
    $('box').value = [...e.results].map(x => x[0].transcript).join(' ');
    if (last.isFinal) onFinal($('box').value, last[0].confidence);
  };
  rec.onerror = () => { if (!heard) say(T('silence')); };
  rec.onend = () => { listening = false; clearTimeout(silenceT); $('mic').classList.remove('on'); $('micl').textContent = T('tap'); };
  rec.start();
}
// The transcript goes into the box so it can be edited; it sends itself after 3 seconds unless touched.
function heardMain(text, conf) {
  if (conf && conf < 0.55) { add(text, 'me low'); $('box').value = ''; say(T('noise')); $('box').focus(); return; }
  setHint(T('autosend'));
  clearTimeout(autoT);
  autoT = setTimeout(send, 3000);
}
function send() {
  clearTimeout(autoT); setHint(T('tip'));
  const t = $('box').value.trim();
  if (t) { $('box').value = ''; add(t, 'me'); handle(t); }
}

// ---------- Lightweight On-Device ML Classifier & Area NER ----------
let ML_MODEL = null;
function extractFeatures(text) {
  const clean = (text || '').toLowerCase().replace(/[.,!?;:"'()\[\]{}]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const words = clean.split(' ').filter(w => w.length >= 2);
  const feats = [...words];
  for (let i = 0; i < words.length - 1; i++) {
    feats.push(words[i] + '_' + words[i + 1]);
  }
  for (const w of words) {
    if (w.length >= 4) {
      for (let i = 0; i <= w.length - 4; i++) {
        feats.push('#' + w.slice(i, i + 4));
      }
    }
  }
  return feats;
}
function trainCivicModel() {
  const vocab = new Set();
  const classCounts = {};
  const totalFeats = {};
  for (const c of CATS) {
    classCounts[c] = {};
    totalFeats[c] = 0;
    for (const phrase of (ML_CORPUS[c] || [])) {
      const feats = extractFeatures(phrase);
      for (const f of feats) {
        vocab.add(f);
        classCounts[c][f] = (classCounts[c][f] || 0) + 1;
        totalFeats[c] += 1;
      }
    }
  }
  ML_MODEL = { vocabSize: vocab.size || 1, classCounts, totalFeats };
}
function classifyCivicIssue(text) {
  if (!ML_MODEL) trainCivicModel();
  const kwHits = CATS.filter(c => KW[c].test(text));
  const feats = extractFeatures(text);
  const V = ML_MODEL.vocabSize;
  const scores = CATS.map(c => {
    let logProb = 0;
    const denom = ML_MODEL.totalFeats[c] + V;
    const counts = ML_MODEL.classCounts[c];
    for (const f of feats) {
      logProb += Math.log(((counts[f] || 0) + 1) / denom);
    }
    // Prior boost from direct/phonetic keyword detectors
    const kwBoost = kwHits.includes(c) ? 4.5 : 0;
    return { cat: c, score: logProb + kwBoost, kwMatch: kwHits.includes(c) };
  }).sort((a, b) => b.score - a.score);

  const best = scores[0];
  const second = scores[1];
  const margin = best.score - second.score;

  // If neither keyword detector matched nor ML classifier found a clear civic signal -> invalid / unrecognized input
  if (!kwHits.length && margin < 1.35) {
    return { valid: false, cat: null, candidates: [] };
  }
  if (kwHits.length === 1) {
    return { valid: true, cat: kwHits[0], candidates: [kwHits[0]] };
  }
  if (kwHits.length > 1) {
    return { valid: true, cat: margin >= 1.8 ? best.cat : null, candidates: kwHits };
  }
  return { valid: true, cat: best.cat, candidates: [best.cat] };
}
function cleanAreaName(raw) {
  if (!raw) return '';
  let a = raw
    .replace(/[\u200c\u200d]/g, '')
    .replace(/^(mere|meri|mera|hamare|hamari|is|us|my|our|the|mere|माझ्या|आमच्या|या|त्या|मेरे|मेरा|मेरी|हमारे|इस|उस)\s+/i, '')
    .replace(/\s+(area|locality|side|part|mein|me|madhe|madhye|में|मैं|मध्ये|येथे|ಪ್ರದೇಶದಲ್ಲಿ|ಬಡಾವಣೆಯಲ್ಲಿ)$/i, '')
    .replace(/^[,.:;\-\s]+|[,.:;\-\s]+$/g, '')
    .trim();
  if (!a || a.length < 2 || a.length > 45 || AREA_STOP.test(a)) return '';
  // Title-case plain lowercase Latin area names like "kharghar" -> "Kharghar"
  if (/^[a-z0-9\s-]+$/.test(a)) {
    a = a.replace(/\b[a-z]/g, ch => ch.toUpperCase());
  }
  return a;
}
function extractArea(t) {
  const text = (t || '').trim();
  if (!text) return '';

  // 1. Check known Indian localities / suburbs / sectors first (handles "Kharghar pothole" even without prepositions)
  const sectorMatch = text.match(/\b(sector\s*[-#]?\s*\d+[a-z]?(?:\s+[a-zA-Z\u0900-\u097F\u0C80-\u0CFF]{3,25})?)/i);
  if (sectorMatch) {
    const cleaned = cleanAreaName(sectorMatch[1]);
    if (cleaned) return cleaned;
  }
  const lower = text.toLowerCase().replace(/[\u200c\u200d]/g, '');
  for (const place of KNOWN_AREAS) {
    const escaped = place.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = /^[a-z0-9\s]+$/.test(place)
      ? new RegExp('\\b' + escaped + '\\b', 'i')
      : new RegExp(escaped);
    const m = lower.match(rx);
    if (m) {
      const origSlice = text.replace(/[\u200c\u200d]/g, '').slice(m.index, m.index + m[0].length);
      const cleaned = cleanAreaName(origSlice);
      if (cleaned) return cleaned;
    }
  }

  // 2. Kannada locative suffixes: "<Area>ನಲ್ಲಿ" / "<Area>ದಲ್ಲಿ" / "<Area>ಅಲ್ಲಿ"
  const knLoc = text.replace(/[\u200c\u200d]/g, '').match(/([\u0C80-\u0CFF]{3,25}?)(?:ನಲ್ಲಿ|ದಲ್ಲಿ|ಅಲ್ಲಿ|ಲ್ಲಿ)(?:\s|$|[,.!?])/);
  if (knLoc) {
    const cleaned = cleanAreaName(knLoc[1]);
    if (cleaned) return cleaned;
  }

  // 3. Hindi & Marathi postpositions: "<Area> में / मैं / mein / me / मध्ये / madhe / येथे"
  const hiMrLoc = text.match(/([A-Za-z\u0900-\u097F0-9]+(?:\s+[A-Za-z\u0900-\u097F0-9]+){0,2})\s+(?:में|मैं|मे|mein|me|मध्ये|madhe|madhye|येथे)(?:\s|$|[,.!?])/i);
  if (hiMrLoc) {
    const cleaned = cleanAreaName(hiMrLoc[1]);
    if (cleaned) return cleaned;
  }

  // 4. English prepositions: "in/at/around/inside/across <Area>" (stopping before landmarks or clauses)
  const enLoc = text.match(/\b(?:in|at|around|inside|across)\s+([A-Za-z0-9][A-Za-z0-9\s-]{1,34}?)(?=\s+(?:near|opposite|outside|behind|next to|beside|in front of|where|which|that|and|but|has|have|is|are|was|were|on|for|with)\b|[,.!?]|$)/i);
  if (enLoc) {
    const cleaned = cleanAreaName(enLoc[1]);
    if (cleaned) return cleaned;
  }

  return '';
}
// ---------- routing ----------
function handle(raw) {
  const t = raw.trim();
  if (!t) return;
  const id = (t.match(/\b(\d{4})\b/) || [])[1];
  const asks = /status|check|स्थिति|स्थिती|ಸ್ಥಿತಿ|kya hua|क्या हुआ|ಏನಾಯಿತು/i.test(t);
  if (st.step === 'idle' && (asks || (id && /complaint|शिकायत|तक्रार|ದೂರು/i.test(t)))) {
    if (id) statusFlow(id);
    else if (db.length === 1) statusFlow(db[0].demo_id.slice(-4));
    else if (!db.length) say(T('empty'));
    else { say(T('askId')); recentChips(); }
    return;
  }
  if (pendingRes) { answerResolution(t); return; }
  if (st.step === 'idle' || st.step === 'cat') startReport(t);
  else if (st.step === 'desc') {
    st.desc = t;
    if (!st.area) st.area = extractArea(t);
    grabLandmark(t);
    afterCat();
  }
  else if (st.step === 'area') {
    st.area = extractArea(t) || cleanAreaName(t) || t;
    grabLandmark(t);
    afterArea();
  }
  else if (st.step === 'lm') { st.lm = UNSURE.test(t) ? '' : t; toEvidence(); }
}
function grabLandmark(t) {
  const m = t.match(LM);
  if (m) st.lm = (m[1] || m[2] || '').replace(/^(mere|meri|mera|my|the)\s+/i, '').trim();
}
function recentChips() {
  clearPanel();
  $('panel').append(chips(db.slice(0, 5).map(x => [(x.title || x.demo_id) + ' · ' + x.demo_id.slice(-4), x.demo_id.slice(-4)]), statusFlow));
}

// ---------- filing a complaint ----------
function startReport(t) {
  const cls = classifyCivicIssue(t);
  if (!cls.valid) {
    clearPanel();
    const keepPhoto = st.photo;
    st = fresh();
    st.photo = keepPhoto;
    say(T('repeatAlert'));
    return;
  }
  const keepPhoto = st.photo;
  st = fresh();
  st.photo = keepPhoto;
  st.desc = t;
  st.area = extractArea(t);
  grabLandmark(t);
  if (cls.cat) {
    st.cat = cls.cat;
    afterCat();
    return;
  }
  st.step = 'cat';
  say(T('which'));
  clearPanel();
  const choices = chips(cls.candidates.map(c => [catName(c), c]), c => { st.cat = c; add(catName(c), 'me'); clearPanel(); afterCat(); });
  choices.classList.add('category-panel');
  $('panel').append(choices);
}
function afterCat() {
  if (st.area) {
    say(fmt(T('notedWithArea'), { c: catName(st.cat), a: st.area }));
    afterArea();
    return;
  }
  say(fmt(T('noted'), { c: catName(st.cat) }));
  st.step = 'area';
  say(T('askArea'));
}
function afterArea() {
  if (st.lm) { toEvidence(); return; }
  st.step = 'lm';
  say(T('askLm'));
  clearPanel();
  $('panel').append(chips([[T('unsure'), '']], () => { add(T('unsure'), 'me'); st.lm = ''; clearPanel(); toEvidence(); }));
}
// photo attached before any description: the user picks the category, then describes it
function readPhoto(f, cb) {
  const r = new FileReader();
  r.onload = () => {
    const im = new Image();
    im.onload = () => {
      const k = Math.min(1, 480 / im.width), c = document.createElement('canvas');
      c.width = im.width * k; c.height = im.height * k;
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      cb(c.toDataURL('image/jpeg', 0.6));
    };
    im.src = r.result;
  };
  r.readAsDataURL(f);
}
function onPhoto(url) {
  if (st.step === 'ev') { st.photo = url; drawEvidence(); return; }
  if (st.step === 'review') { st.photo = url; toReview(); return; }
  st = fresh(); st.photo = url; st.step = 'cat';
  const m = add('', 'me'); const i = h('img'); i.src = url; i.alt = 'Attached photo'; m.append(i);
  say(T('photoQ')); clearPanel();
  const choices = chips(CATS.map(c => [catName(c), c]), c => { st.cat = c; add(catName(c), 'me'); clearPanel(); st.step = 'desc'; say(T('askDesc2')); });
  choices.classList.add('category-panel');
  $('panel').append(choices);
}
function toEvidence() { clearPanel(); st.step = 'ev'; say(T('evQ')); drawEvidence(); }
function rm(fn) { const b = h('button', T('remove'), 'btn alt'); b.onclick = fn; return b; }
function drawEvidence() {
  const p = $('panel'); p.innerHTML = '';
  const card = h('div', null, 'card'), row = h('div', null, 'chips');
  const bp = h('button', T('photo')); bp.onclick = () => $('pic').click();
  const bl = h('button', T('loc'));
  bl.onclick = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      pos => { st.loc = pos.coords.latitude.toFixed(4) + ', ' + pos.coords.longitude.toFixed(4); drawEvidence(); },
      () => add('Location permission was not given. You can type the landmark instead.', 'bot'));
  };
  const bn = h('button', T('note')); bn.onclick = () => listen(text => { st.note = text; $('box').value = ''; drawEvidence(); });
  row.append(bp, bl, bn); card.append(row);
  if (st.photo) { const i = h('img'); i.src = st.photo; i.className = 'thumb'; i.alt = 'Attached photo'; card.append(i, rm(() => { st.photo = null; drawEvidence(); })); }
  if (st.loc) card.append(h('p', T('loc') + ': ' + st.loc), rm(() => { st.loc = ''; drawEvidence(); }));
  if (st.note) card.append(h('p', T('note') + ': ' + st.note), rm(() => { st.note = ''; drawEvidence(); }));
  const go = h('button', T('rev'), 'btn'); go.onclick = toReview;
  card.append(go); p.append(card);
  $('stage').scrollTop = $('stage').scrollHeight;
}
const evList = () => [st.photo && 'photo', st.loc && 'location: ' + st.loc, st.note && 'voice note: ' + st.note].filter(Boolean);
function makeTitle(r) {
  const base = /pothole|गड्ढा|खड्डा|ಗುಂಡಿ/i.test(r.desc) ? 'Pothole' : CAT_TITLE[r.cat];
  return base + ' near ' + (r.lm || r.area || 'my home');
}
function toReview() {
  st.step = 'review'; say(T('review'));
  if (!st.title) st.title = makeTitle(st);
  const p = $('panel'); p.innerHTML = '';
  const c = h('div', null, 'card');
  const field = (label, key, tag) => { const l = h('label', label), i = h(tag || 'input'); i.value = st[key] || ''; i.oninput = () => { st[key] = i.value; }; l.append(i); return l; };
  const sel = h('select'); CATS.forEach(k => { const o = h('option', catName(k)); o.value = k; if (k === st.cat) o.selected = true; sel.append(o); });
  sel.onchange = () => { st.cat = sel.value; };
  const lc = h('label', T('cat')); lc.append(sel);
  c.append(field(T('title'), 'title'), lc, field(T('desc'), 'desc', 'textarea'), field(T('area'), 'area'), field(T('lm'), 'lm'));
  if (st.photo) { const i = h('img'); i.src = st.photo; i.className = 'thumb'; i.alt = 'Attached photo'; c.append(i); }
  c.append(h('p', T('lang') + ': ' + LANGS[lang].label, 'mut'), h('p', T('ev') + ': ' + (evList().join(', ') || T('none')), 'mut'), h('div', T('demo'), 'demo'));
  const ok = h('button', navigator.onLine ? T('confirm') : T('draft'), 'btn ok'); ok.onclick = confirmSave;
  c.append(ok); p.append(c);
  $('stage').scrollTop = $('stage').scrollHeight;
}
function confirmSave() {
  const offline = !navigator.onLine;
  const r = {
    demo_id: st.draftId || newId(), title: st.title || makeTitle(st), category: st.cat, description: st.desc, area: st.area, landmark: st.lm,
    language: lang, evidence_attached: evList(), photo: st.photo || '', timestamp: new Date().toISOString(),
    status: offline ? 'Draft' : 'Registered', resolution_feedback: ''
  };
  const i = db.findIndex(x => x.demo_id === r.demo_id);
  if (i >= 0) db[i] = r; else db.unshift(r);
  clearPanel(); st = fresh();
  if (offline) { persist(); say(T('offb')); drawSaved(); return; }
  notify(r, r.title + ' · ' + r.demo_id);
  say(fmt(T('done'), { id: r.demo_id.slice(-4) }));
  const c = h('div', null, 'card');
  c.append(h('b', r.title), h('div', r.demo_id, 'idline'), stepper(r.status), h('div', T('demo'), 'demo'));
  const o = h('button', T('open'), 'btn'); o.onclick = () => openDetail(r.demo_id, 'home');
  c.append(o); $('panel').append(c);
  $('stage').scrollTop = $('stage').scrollHeight;
}

// ---------- notifications ----------
function notify(r, text) {
  notes.unshift({ id: r.demo_id, text, ts: new Date().toISOString(), read: false });
  persist(); drawBanner();
  try { if (window.Notification && Notification.permission === 'granted') new Notification('Janamitra', { body: text }); } catch (e) { /* not supported */ }
}
function drawBanner() {
  const b = $('banner'); b.innerHTML = '';
  const n = notes.find(x => !x.read);
  if (!n) return;
  const c = h('button', '🔔 ' + n.text, 'card'); c.style.width = '100%'; c.style.textAlign = 'left';
  c.onclick = () => { n.read = true; persist(); drawBanner(); openDetail(n.id, 'home'); };
  b.append(c);
}
function drawNotes() {
  const l = $('nlist'); l.innerHTML = '';
  if (!notes.length) l.append(h('p', T('empty'), 'mut'));
  notes.forEach(n => {
    const c = h('button', n.text + '\n' + new Date(n.ts).toLocaleString(), 'card');
    c.style.width = '100%'; c.style.textAlign = 'left'; c.style.whiteSpace = 'pre-line';
    c.onclick = () => { n.read = true; persist(); openDetail(n.id, 'notes'); };
    l.append(c);
  });
}

// ---------- status lookup and resolution proof ----------
function statusText(r) {
  if (r.status === 'Registered' || r.status === 'Under Review') return T('rvw');
  if (r.status === 'Draft') return T('offb');
  return fmt(T('st'), { id: r.demo_id.slice(-4), s: r.status });
}
function statusFlow(id) {
  pendingRes = null; clearPanel();
  const r = db.find(x => x.demo_id.endsWith(id));
  if (!r) { say(fmt(T('nf'), { id })); recentChips(); return; }
  say(statusText(r));
  const c = h('div', null, 'card'); c.append(h('b', r.title || r.demo_id), h('div', r.demo_id, 'idline'), stepper(r.status));
  $('panel').append(c);
  if (r.status === 'Resolved') {
    pendingRes = r; say(fmt(T('rq'), { c: catName(r.category) }));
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
  else { r.status = 'Reopened'; r.resolution_feedback = 'Citizen says still an issue' + (text ? ': ' + text : ''); say(T('reo')); notify(r, r.title + ' · Reopened'); }
  persist(); drawSaved();
}

// ---------- status stepper, formal text, detail ----------
function stepper(status) {
  const w = h('div', null, 'stepper'), idx = status === 'Reopened' ? 1 : STEPS.indexOf(status);
  STEPS.forEach((s, i) => { const d = h('div', null, 'step' + (i < idx ? ' done' : i === idx ? ' now' : '')); d.append(h('i'), h('span', s)); w.append(d); });
  if (status === 'Reopened') w.append(h('span', 'Reopened', 'badge warn'));
  return w;
}
function formalText(r) {
  const where = r.landmark || r.area || 'the reported location';
  return ['Subject: Complaint regarding ' + CAT_EN[r.category] + ' near ' + where, '', 'To the Concerned Officer,', '',
    'I would like to report the following civic issue and request that it be inspected and resolved at the earliest.', '',
    'Category: ' + CAT_EN[r.category], 'Description: ' + r.description, 'Area: ' + (r.area || 'Not stated'), 'Landmark: ' + (r.landmark || 'Not stated'),
    'Evidence: ' + (r.evidence_attached.join(', ') || 'None'), 'Date: ' + new Date(r.timestamp).toLocaleDateString(), 'Reference ID: ' + r.demo_id, '',
    'Note: Generated by the Janamitra demo. This has not been submitted to any authority.'].join('\n');
}
function openDetail(id, from) {
  const r = db.find(x => x.demo_id === id); if (!r) return;
  backTo = from || 'saved';
  const d = $('detail'); d.innerHTML = '';
  const back = h('button', T('back'), 'btn alt'); back.onclick = () => showView(backTo);
  d.append(back, h('h2', r.title || r.demo_id), h('div', T('cid') + ': ' + r.demo_id, 'idline'), stepper(r.status));
  const c = h('div', null, 'card');
  c.append(h('p', catName(r.category) + ' · ' + (r.area || '-') + (r.landmark ? ' (' + r.landmark + ')' : '')), h('p', r.description, 'mut'));
  if (r.photo) { const i = h('img'); i.src = r.photo; i.className = 'thumb'; i.alt = 'Attached photo'; c.append(i); }
  if (r.evidence_attached.length) c.append(h('p', T('ev') + ': ' + r.evidence_attached.join(', '), 'mut'));
  if (r.resolution_feedback) c.append(h('p', r.resolution_feedback, 'mut'));
  d.append(c, h('b', T('formal')));
  const pre = h('pre', formalText(r), 'formal'); d.append(pre);
  const cp = h('button', T('copy'), 'btn'); cp.onclick = () => { try { navigator.clipboard.writeText(pre.textContent); } catch (e) { /* ignore */ } };
  d.append(cp, h('div', 'Demo only', 'demo'));
  showView('detail');
}

// ---------- saved complaints ----------
function drawSaved(filter) {
  const sum = $('sum'); sum.innerHTML = '';
  [['Total', db.length], ['Reopened', db.filter(r => r.status === 'Reopened').length], ['Resolved', db.filter(r => r.status === 'Resolved').length]]
    .forEach(([a, b]) => { const d = h('div', null, 'stat'); d.append(h('b', b), h('span', a, 'mut')); sum.append(d); });
  const list = $('list'); list.innerHTML = '';
  const rc = $('recordCount'); if (rc) rc.textContent = db.length + ' saved demo ' + (db.length === 1 ? 'ticket' : 'tickets');
  const vc = $('verifyCount'); if (vc) vc.textContent = db.filter(r => r.status === 'Resolved').length + ' awaiting your reply';
  if (!db.length) { list.append(h('p', T('empty'), 'mut')); return; }
  db.filter(r => !filter || r.status === filter).forEach(r => {
    const c = h('div', null, 'card');
    const top = h('div', null, 'hd');
    top.append(h('b', r.title || r.demo_id), h('span', r.status === 'Draft' ? T('offb') : r.status, 'badge ' + (r.status === 'Resolved' ? 'ok' : r.status === 'Draft' || r.status === 'Reopened' ? 'warn' : '')));
    c.append(top, h('div', r.demo_id, 'idline'), h('p', catName(r.category) + ' · ' + (r.area || '-'), 'mut'), h('div', 'Demo only', 'demo'));
    const row = h('div', null, 'chips');
    const o = h('button', T('open')); o.onclick = () => openDetail(r.demo_id, 'saved'); row.append(o);
    if (r.status === 'Draft') {
      const b = h('button', T('rev'));
      b.onclick = () => { st = { ...fresh(), step: 'review', cat: r.category, title: r.title, desc: r.description, area: r.area, lm: r.landmark, photo: r.photo || null, draftId: r.demo_id }; showView('home'); toReview(); };
      row.append(b); c.append(row);
    } else {
      c.append(row);
      const l = h('label', 'Demo controls', 'mut'), s = h('select');
      STATUSES.forEach(x => { const op = h('option', x); op.value = x; if (x === r.status) op.selected = true; s.append(op); });
      s.onchange = () => { r.status = s.value; notify(r, r.title + ' · ' + r.status); drawSaved(); };
      l.append(s); c.append(l);
    }
    list.append(c);
  });
}

// ---------- shell ----------
const VOL_ON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/></svg>';
const VOL_OFF_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 9a5 5 0 0 1 .95 2.293"/><path d="M19.364 5.636a9 9 0 0 1 1.889 9.96"/><path d="m2 2 20 20"/><path d="m7 7-.587.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298V11"/><path d="M9.828 4.172A.686.686 0 0 1 11 4.657v.686"/></svg>';
function drawToggles() {
  $('bRead').innerHTML = speak ? VOL_ON_SVG : VOL_OFF_SVG; $('bRead').setAttribute('aria-pressed', String(speak));
  $('bElder').setAttribute('aria-pressed', String(document.body.classList.contains('elder')));
}
function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-k]').forEach(e => { e.textContent = T(e.dataset.k); });
  document.querySelectorAll('[data-p]').forEach(e => { e.placeholder = T(e.dataset.p); });
  setHint(T('tip'));
  $('send').setAttribute('aria-label', T('send'));
  drawAiToggle();
  const pills = $('pills'); pills.innerHTML = '';
  Object.keys(LANGS).forEach(k => {
    const b = h('button', LANGS[k].label); b.setAttribute('aria-pressed', String(k === lang));
    b.onclick = () => {
      if (lang === k) return;
      lang = k;
      try { localStorage.setItem('cv_lang', k); } catch (e) { /* ignore */ }
      try { speechSynthesis.cancel(); } catch (e) { /* ignore */ }
      if (listening) {
        try { if (rec) rec.stop(); } catch (e) { /* ignore */ }
        try { if (mediaRec) mediaRec.stop(); } catch (e) { /* ignore */ }
      }
      clearTimeout(autoT);
      clearTimeout(silenceT);
      clearTimeout(recTimer);
      st = fresh();
      pendingRes = null;
      clearPanel();
      $('log').innerHTML = '';
      $('box').value = '';
      applyLang();
      drawSaved();
      if (view === 'notes') drawNotes();
      say(T('askDesc'));
    };
    pills.append(b);
  });
}
function updateNet() {
  const n = $('net'); n.hidden = navigator.onLine; n.textContent = T('off');
  if (navigator.onLine && db.some(r => r.status === 'Draft')) say(T('rev'));
}
function init() {
  trainCivicModel(); load(); applyLang();
  $('mic').onclick = () => listen(heardMain);
  if ($('bAiMic')) $('bAiMic').onclick = async () => { aiMic = !aiMic; try { localStorage.setItem('jm_ai_mic', aiMic ? '1' : '0'); } catch (e) { /* ignore */ } drawAiToggle(); if (aiMic) await ensureWhisper(); };
  $('cam').onclick = () => $('pic').click();
  $('locQuick').onclick = () => { if (!navigator.geolocation) { add('Location is not available in this browser.', 'bot'); return; } navigator.geolocation.getCurrentPosition(pos => { st.loc = pos.coords.latitude.toFixed(4) + ', ' + pos.coords.longitude.toFixed(4); add('Location attached to this report.', 'bot'); }, () => add('Location permission was not given. You can type the nearest landmark.', 'bot')); };
  $('pic').onchange = e => { const f = e.target.files[0]; if (f) readPhoto(f, onPhoto); e.target.value = ''; };
  $('bRead').onclick = () => { speak = !speak; if (!speak) { try { speechSynthesis.cancel(); } catch (e) { /* ignore */ } } drawToggles(); };
  $('bElder').onclick = () => { document.body.classList.toggle('elder'); if (document.body.classList.contains('elder')) speak = true; drawToggles(); };
  $('bFolder').onclick = () => showView('saved');
  $('allow').onclick = () => { try { Notification.requestPermission(); } catch (e) { /* not supported */ } };
  $('box').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); send(); } };
  $('send').onclick = send;
  $('box').oninput = () => { clearTimeout(autoT); setHint(T('tip')); };
  $('tabH').onclick = () => showView('home'); $('tabS').onclick = () => showView('saved');
  if ($('deskTabH')) $('deskTabH').onclick = () => showView('home');
  if ($('deskTabS')) $('deskTabS').onclick = () => showView('saved');
  $('toolStatus').onclick = () => { showView('home'); say(T('askId')); recentChips(); $('box').focus(); };
  $('toolVerify').onclick = () => { const resolved = db.filter(r => r.status === 'Resolved'); if (!resolved.length) { say('There are no resolved demo reports to verify yet.'); return; } say('Choose a resolved report to confirm whether the issue is fixed.'); clearPanel(); $('panel').append(chips(resolved.slice(0, 5).map(r => [(r.title || r.demo_id) + ' · ' + r.demo_id.slice(-4), r.demo_id.slice(-4)]), id => statusFlow(id))); };
  $('toolDrafts').onclick = () => { showView('saved'); drawSaved('Draft'); };
  $('toolRecords').onclick = () => { showView('saved'); drawSaved(); };
  window.addEventListener('online', updateNet); window.addEventListener('offline', updateNet);
  try { speechSynthesis.onvoiceschanged = () => {}; } catch (e) { /* ignore */ }
  drawToggles(); drawBanner(); updateNet(); drawSaved(); say(T('askDesc'));
}
init();
