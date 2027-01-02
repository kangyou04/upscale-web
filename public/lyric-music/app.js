import { I18N, detectLang } from './i18n.js';

const THEMES = [
  { id: 'midnight', name: '미드나이트 LP', bg1: '#120e1c', bg2: '#090710', glow1: '#3a2648', glow2: '#1f2347', ink: '#fbf9ff', muted: '#b7adc6', accent: '#f5b5d8', artwork: 'vinyl' },
  { id: 'cream', name: '크림 페이퍼', bg1: '#f5efe2', bg2: '#e6dcc9', glow1: '#fcf9f2', glow2: '#e9decb', ink: '#1e1b16', muted: '#766d60', accent: '#b85735', artwork: 'paper' },
  { id: 'aurora', name: '오로라 글라스', bg1: '#081928', bg2: '#040c14', glow1: '#0f5c6e', glow2: '#33246b', ink: '#f3fdff', muted: '#9cbcc8', accent: '#7ef2e8', artwork: 'glass' },
  { id: 'forest', name: '포레스트 룸', bg1: '#0e221b', bg2: '#081410', glow1: '#2b4d3c', glow2: '#1b3328', ink: '#f4f3e6', muted: '#a5b5a1', accent: '#cfe3a1', artwork: 'round' },
  { id: 'mono', name: '모노 스튜디오', bg1: '#14161a', bg2: '#090a0c', glow1: '#262930', glow2: '#121418', ink: '#fafafa', muted: '#9ca1aa', accent: '#ffffff', artwork: 'mono' }
];

const $ = id => document.getElementById(id);

function trackEvent(eventName, props = {}) {
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'zws-track', event: eventName, props }, window.location.origin);
    } else if (typeof window.umami?.track === 'function') {
      window.umami.track(eventName, props);
    }
  } catch {
    // Never let analytics break rendering flows.
  }
}
const canvas = $('stage-canvas');
const ctx = canvas.getContext('2d');
const audio = $('audio');
const titleInput = $('title-input');

const state = {
  lang: detectLang(),
  theme: THEMES[0],
  aspect: 'portrait',
  quality: 720,
  audioFile: null,
  audioUrl: null,
  coverImg: null,
  bgImg: null,
  cues: [],
  title: '',
  recording: false,
  recorder: null,
  downloadUrl: null,
  resultBlob: null,
  resultName: '',
  cancelRequested: false
};
const t = () => I18N[state.lang] || I18N.ko;

// In-app browser warning (KakaoTalk, Instagram, Naver App)
if (/KAKAOTALK|Instagram|NAVER|FBAN|FBAV|Line\//i.test(navigator.userAgent)) {
  $('inapp-notice').hidden = false;
}

// Color mode toggle (synced with AI Photo Upscale theme)
const colorBtn = $('color-mode');
function applyColorMode(mode, persist = false) {
  const dark = mode === 'dark';
  const val = dark ? 'dark' : 'light';
  document.documentElement.dataset.colorMode = val;
  colorBtn.setAttribute('aria-pressed', String(dark));
  colorBtn.textContent = dark ? t().modeLight : t().modeDark;
  if (persist) {
    try {
      localStorage.setItem('lyric-music-web-mode', val);
      localStorage.setItem('ai-photo-upscale.theme', val);
    } catch {}
  }
}
{
  let saved = null;
  try { saved = localStorage.getItem('ai-photo-upscale.theme') || localStorage.getItem('lyric-music-web-mode'); } catch {}
  applyColorMode(saved === 'light' ? 'light' : 'dark');
  colorBtn.addEventListener('click', () => applyColorMode(document.documentElement.dataset.colorMode === 'dark' ? 'light' : 'dark', true));
}

// Language selector (KO / EN / JA / ZH)
const langSelect = $('lang-select');
function applyLang(lang, persist = false) {
  state.lang = I18N[lang] ? lang : 'ko';
  const dict = t();
  document.documentElement.lang = dict.htmlLang;
  document.title = dict.pageTitle;
  if (langSelect) langSelect.value = state.lang;
  const backHub = document.querySelector('.back-hub');
  if (backHub) backHub.href = state.lang === 'ko' ? '/' : `/${state.lang}`;
  const footerNav = $('lyric-footer-nav');
  if (footerNav) {
    const LYRIC_FOOTER = {
      ko: ['AI 사진 업스케일 · 누끼', 'AI 성우 · 자막', '3D 입체 사진', 'GIF · 동영상 변환', '3D 카메라 프롬프트', '3D 텍스트 · 로고', '개인정보처리방침'],
      en: ['AI Photo Upscale & Cutout', 'AI Voice & SRT', '3D Depth Photo', 'GIF & Video Studio', '3D Camera Prompt', '3D Text & Logo', 'Privacy Policy'],
      ja: ['AI写真高画質化・背景透過', 'AI音声・字幕', '3D立体写真', 'GIF・動画変換', '3Dカメラプロンプト', '3Dテキスト・ロゴ', 'プライバシーポリシー'],
      zh: ['AI 图片放大与抠图', 'AI 配音与字幕', '3D 景深照片', 'GIF 与视频转换', '3D 运镜提示词', '3D 文字与标志', '隐私政策'],
    };
    const labels = LYRIC_FOOTER[state.lang] || LYRIC_FOOTER.ko;
    const q = state.lang === 'ko' ? '' : `?lang=${state.lang}`;
    footerNav.querySelectorAll('a').forEach((a, idx) => {
      if (labels[idx]) a.textContent = labels[idx];
      const rawHref = (a.getAttribute('href') || '').split('?')[0];
      if (rawHref === '/' || /^\/(en|ja|zh)$/.test(rawHref)) a.setAttribute('href', state.lang === 'ko' ? '/' : `/${state.lang}`);
      else if (rawHref.endsWith('/')) a.setAttribute('href', `${rawHref}${q}`);
    });
  }
  if (persist) { try { localStorage.setItem('lyric-music-lang', state.lang); } catch {} }
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.dataset.i18n;
    if (key === 'audioTitle' && state.audioFile) return;
    if (key === 'coverSub' && state.coverImg) return;
    if (key === 'srtSub' && state.cues.length) return;
    if (typeof dict[key] === 'string') el.textContent = dict[key];
  });
  document.querySelectorAll('[data-i18n-html]').forEach(el => {
    const key = el.dataset.i18nHtml;
    if (typeof dict[key] === 'string') el.innerHTML = dict[key];
  });
  titleInput.placeholder = dict.titlePlaceholder;
  if (!state.bgImg) $('background-label').textContent = dict.bgDefault;
  const dark = document.documentElement.dataset.colorMode === 'dark';
  colorBtn.textContent = dark ? dict.modeLight : dict.modeDark;
  document.querySelectorAll('.theme-card').forEach(card => {
    const nameEl = card.querySelector('.theme-name');
    if (nameEl && dict.themes[card.dataset.theme]) nameEl.textContent = dict.themes[card.dataset.theme];
  });
  if (!state.recording && $('result-actions').hidden) {
    if (state.audioFile && state.cues.length) setStatus(dict.statusReady);
    else if (state.audioFile) setStatus(dict.statusNeedSrt);
    else if (state.cues.length) setStatus(dict.statusNeedAudio);
    else setStatus(dict.statusIdle);
  }
  updateDimensions();
}
if (langSelect) {
  langSelect.addEventListener('change', () => applyLang(langSelect.value, true));
}

// Seamless embed bridge (theme sync + auto-height for parent unified header)
if (document.documentElement.dataset.embed === '1' && window.parent !== window) {
  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin) return;
    if (event.data?.type === 'set-theme' && (event.data.theme === 'dark' || event.data.theme === 'light')) {
      applyColorMode(event.data.theme, false);
    }
    if (event.data?.type === 'set-lang' && event.data.lang) {
      applyLang(event.data.lang, false);
    }
    if (event.data?.type === 'load-from-voice' && event.data.audioBlob) {
      const audioFile = new File([event.data.audioBlob], event.data.audioName || 'ai-voice.wav', { type: event.data.audioBlob.type || 'audio/wav' });
      handleAudio(audioFile);
      if (event.data.srtText) {
        const srtFile = new File([event.data.srtText], 'ai-subtitles.srt', { type: 'text/plain;charset=utf-8' });
        handleSrt(srtFile);
      }
    }
  });
  const postHeight = () => {
    const h = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
    window.parent.postMessage({ type: 'lyric-height', height: h }, window.location.origin);
  };
  const ro = new ResizeObserver(postHeight);
  ro.observe(document.body);
  window.addEventListener('load', postHeight);
  setTimeout(postHeight, 120);
}

$('open-voice-sync')?.addEventListener('click', () => {
  if (document.documentElement.dataset.embed === '1' && window.parent !== window) {
    window.parent.postMessage(
      {
        type: 'open-voice-sync',
        audioBlob: state.audioFile || null,
        audioName: state.audioFile?.name || '',
      },
      window.location.origin,
    );
  } else {
    window.location.href = `/srt-studio/?lang=${encodeURIComponent(state.lang)}`;
  }
});

function setStatus(text, isError = false) {
  $('status').textContent = text;
  $('status-box').classList.toggle('error', isError);
}

function clock(sec) {
  const s = Math.max(0, Number.isFinite(sec) ? sec : 0);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

function parseSrt(source) {
  const normalized = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!normalized) throw new Error('SRT에 가사가 없습니다.');
  const toSec = (h, m, s, ms) => Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms) / 1000;
  const cues = [];
  for (const [index, block] of normalized.split(/\n\s*\n/).entries()) {
    const lines = block.split('\n');
    if (/^\s*\d+\s*$/.test(lines[0])) lines.shift();
    const match = lines.shift()?.trim().match(/^(\d{1,}):([0-5]\d):([0-5]\d)[,.](\d{3})\s*-->\s*(\d{1,}):([0-5]\d):([0-5]\d)[,.](\d{3})$/);
    if (!match) throw new Error(`SRT ${index + 1}번 구간의 시간을 확인해주세요.`);
    let start = toSec(...match.slice(1, 5));
    const end = toSec(...match.slice(5, 9));
    if (end <= start) throw new Error(`SRT ${index + 1}번 종료 시간은 시작보다 늦어야 합니다.`);
    const text = lines.map(l => l.trim()).filter(Boolean).join('\n');
    if (!text) continue;
    if (cues.length && start < cues.at(-1).end) {
      const prevEnd = cues.at(-1).end;
      if (prevEnd - start <= 0.05 && end > prevEnd) start = prevEnd;
      else throw new Error(`SRT ${index + 1}번의 순서 또는 겹치는 시간을 확인해주세요.`);
    }
    cues.push({ start, end, text });
  }
  if (!cues.length) throw new Error('SRT에 표시할 가사가 없습니다.');
  return cues;
}

function updateDimensions() {
  const isPortrait = state.aspect === 'portrait';
  const w = isPortrait ? (state.quality === 1080 ? 1080 : 720) : (state.quality === 1080 ? 1920 : 1280);
  const h = isPortrait ? (state.quality === 1080 ? 1920 : 1280) : (state.quality === 1080 ? 1080 : 720);
  canvas.width = w;
  canvas.height = h;
  $('canvas-stage').dataset.aspect = state.aspect;
  $('preview-badge').textContent = isPortrait ? t().badgePortrait(state.quality) : t().badgeLandscape(state.quality);
  $('output-spec').textContent = isPortrait ? t().specPortrait(w, h) : t().specLandscape(w, h);
  drawFrame();
}

function updateReady() {
  const lock = state.recording;
  $('render').disabled = lock || !state.audioFile || !state.cues.length;
  $('cancel').hidden = !lock;
  for (const id of ['audio-file', 'cover-file', 'srt-file', 'background-file', 'background-change', 'background-clear', 'title-input']) {
    $(id).disabled = lock;
  }
  document.querySelectorAll('.theme-card,.chip-btn').forEach(b => { b.disabled = lock; });
}

// Theme buttons
for (const theme of THEMES) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'theme-card';
  btn.dataset.theme = theme.id;
  btn.setAttribute('aria-pressed', String(theme.id === state.theme.id));
  btn.innerHTML = `<span class="theme-swatch" style="background:radial-gradient(circle at 25% 25%,${theme.glow1},transparent 65%),linear-gradient(145deg,${theme.bg1},${theme.bg2})"></span><span class="theme-name">${theme.name}</span>`;
  btn.addEventListener('click', () => {
    state.theme = theme;
    document.querySelectorAll('.theme-card').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.theme === theme.id)));
    drawFrame();
  });
  $('theme-list').append(btn);
}

// Aspect & Quality toggles
$('aspect-toggle').addEventListener('click', e => {
  const btn = e.target.closest('button[data-aspect]');
  if (!btn || state.recording) return;
  state.aspect = btn.dataset.aspect;
  $('aspect-toggle').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
  updateDimensions();
});

$('quality-toggle').addEventListener('click', e => {
  const btn = e.target.closest('button[data-quality]');
  if (!btn || state.recording) return;
  state.quality = Number(btn.dataset.quality);
  $('quality-toggle').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
  updateDimensions();
});

// Audio WebAudio analyser for live spectrum + recording mix
let audioCtx = null, analyser = null, freqData = null, mediaDest = null;
async function ensureAudioGraph() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    audioCtx = new Ctx();
    const source = audioCtx.createMediaElementSource(audio);
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.56;
    freqData = new Uint8Array(analyser.frequencyBinCount);
    mediaDest = audioCtx.createMediaStreamDestination();
    source.connect(analyser);
    analyser.connect(audioCtx.destination);
    analyser.connect(mediaDest);
  }
  if (audioCtx.state === 'suspended') await audioCtx.resume();
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('이미지를 읽을 수 없습니다.')); };
    img.src = url;
  });
}

// File inputs + multi-file drag-and-drop onto preview & drop-zone
async function handleSrt(file) {
  if (!file || state.recording) return;
  try {
    const buf = new Uint8Array(await file.arrayBuffer());
    const enc = buf[0] === 0xff && buf[1] === 0xfe ? 'utf-16le' : buf[0] === 0xfe && buf[1] === 0xff ? 'utf-16be' : 'utf-8';
    state.cues = parseSrt(new TextDecoder(enc, { fatal: true }).decode(buf));
    $('srt-label').textContent = t().cuesLoaded(file.name, state.cues.length);
    $('result-actions').hidden = true;
    $('result-video').hidden = true;
    updateReady();
    setStatus(state.audioFile ? t().statusReady : t().statusNeedAudio);
    drawFrame();
  } catch (err) {
    state.cues = [];
    $('srt-label').textContent = t().srtSub;
    $('srt-file').value = '';
    $('result-actions').hidden = true;
    $('result-video').pause();
    $('result-video').hidden = true;
    updateReady();
    setStatus(err.message, true);
    drawFrame();
  }
}

async function handleCover(file) {
  if (!file || state.recording) return;
  try {
    state.coverImg = await loadImage(file);
    $('cover-label').textContent = file.name;
    drawFrame();
  } catch (err) { setStatus(err.message, true); }
}

async function handleDroppedFiles(fileList) {
  if (!fileList || !fileList.length || state.recording) return;
  for (const file of [...fileList]) {
    const lower = (file.name || '').toLowerCase();
    if (lower.endsWith('.srt')) {
      await handleSrt(file);
    } else if (file.type.startsWith('audio/') || /\.(mp3|wav|m4a|ogg|flac|aac)$/i.test(lower)) {
      handleAudio(file);
    } else if (file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(lower)) {
      await handleCover(file);
    }
  }
}

$('audio-file').addEventListener('change', e => handleAudio(e.target.files[0]));
$('drop-zone').addEventListener('dragover', e => { e.preventDefault(); $('drop-zone').classList.add('dragover'); });
$('drop-zone').addEventListener('dragleave', () => $('drop-zone').classList.remove('dragover'));
$('drop-zone').addEventListener('drop', e => { e.preventDefault(); $('drop-zone').classList.remove('dragover'); handleDroppedFiles(e.dataTransfer.files); });

const previewDrop = document.querySelector('.preview-wrap');
if (previewDrop) {
  previewDrop.addEventListener('dragover', e => { e.preventDefault(); previewDrop.classList.add('dragover'); });
  previewDrop.addEventListener('dragleave', e => {
    if (!previewDrop.contains(e.relatedTarget)) previewDrop.classList.remove('dragover');
  });
  previewDrop.addEventListener('drop', e => {
    e.preventDefault();
    previewDrop.classList.remove('dragover');
    handleDroppedFiles(e.dataTransfer.files);
  });
}

function handleAudio(file) {
  if (!file || state.recording) return;
  audio.pause();
  if (state.audioUrl) URL.revokeObjectURL(state.audioUrl);
  state.audioFile = file;
  state.audioUrl = URL.createObjectURL(file);
  audio.src = state.audioUrl;
  const cleanTitle = file.name.replace(/\.[^.]+$/, '');
  state.title = cleanTitle;
  titleInput.value = cleanTitle;
  $('audio-label').textContent = file.name;
  $('play').disabled = false;
  $('result-actions').hidden = true;
  $('result-video').hidden = true;
  updateReady();
  setStatus(state.cues.length ? t().statusReady : t().statusNeedSrt);
  drawFrame();
}

$('cover-file').addEventListener('change', e => handleCover(e.target.files[0]));

$('background-change').addEventListener('click', () => $('background-file').click());
$('background-file').addEventListener('change', async e => {
  const file = e.target.files[0];
  if (!file || state.recording) return;
  try {
    state.bgImg = await loadImage(file);
    $('background-label').textContent = file.name;
    $('background-clear').hidden = false;
    drawFrame();
  } catch (err) { setStatus(err.message, true); }
});

$('background-clear').addEventListener('click', () => {
  state.bgImg = null;
  $('background-file').value = '';
  $('background-label').textContent = 'JPG · PNG · WebP';
  $('background-clear').hidden = true;
  drawFrame();
});

$('srt-file').addEventListener('change', e => handleSrt(e.target.files[0]));

titleInput.addEventListener('input', () => {
  state.title = titleInput.value.trim() || (state.audioFile ? state.audioFile.name.replace(/\.[^.]+$/, '') : '');
  drawFrame();
});

// Playback controls
audio.addEventListener('loadedmetadata', () => {
  $('duration').textContent = clock(audio.duration);
  $('seek').max = String(audio.duration || 0);
  $('seek').disabled = false;
  $('back5').disabled = false;
  $('forward5').disabled = false;
  drawFrame();
});
audio.addEventListener('timeupdate', () => {
  $('elapsed').textContent = clock(audio.currentTime);
  $('seek').value = String(audio.currentTime || 0);
  if (state.recording && audio.duration) {
    const pct = Math.min(99, Math.round((audio.currentTime / audio.duration) * 100));
    $('progress').value = pct;
    setStatus(t().statusRecording(pct));
  }
});
$('seek').addEventListener('input', e => {
  if (!Number.isFinite(audio.duration) || state.recording) return;
  audio.currentTime = Number(e.target.value);
  drawFrame();
});
$('back5').addEventListener('click', () => { if (!state.recording) { audio.currentTime = Math.max(0, audio.currentTime - 5); drawFrame(); } });
$('forward5').addEventListener('click', () => { if (!state.recording && Number.isFinite(audio.duration)) { audio.currentTime = Math.min(audio.duration, audio.currentTime + 5); drawFrame(); } });

let rafId = null;
function loop() {
  drawFrame();
  if (!audio.paused || state.recording) rafId = requestAnimationFrame(loop);
}
audio.addEventListener('play', () => { $('play').textContent = 'Ⅱ'; cancelAnimationFrame(rafId); loop(); });
audio.addEventListener('pause', () => { $('play').textContent = '▶'; cancelAnimationFrame(rafId); drawFrame(); });
$('play').addEventListener('click', async () => {
  if (state.recording) return;
  if (!audio.paused) { audio.pause(); return; }
  try { await ensureAudioGraph(); await audio.play(); } catch (err) { setStatus(err.message, true); }
});

// Canvas drawing helpers (with Safari/iOS fallback for roundRect)
function drawRoundedRect(x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, rad);
  } else {
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
}

function drawCoverImage(img, x, y, w, h, r) {
  ctx.save();
  drawRoundedRect(x, y, w, h, r);
  ctx.clip();
  const scale = Math.max(w / img.width, h / img.height);
  const dw = img.width * scale, dh = img.height * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

function wrapLines(text, maxWidth) {
  const flat = text.replace(/\r\n?|\n/g, ' ').trim();
  if (ctx.measureText(flat).width <= maxWidth) return [flat];
  const words = flat.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) { line = test; }
    else {
      if (line) lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

function drawFrame() {
  const W = canvas.width, H = canvas.height;
  const isPortrait = state.aspect === 'portrait';
  const th = state.theme;
  const ink = state.bgImg ? '#ffffff' : th.ink;
  const muted = state.bgImg ? '#dddddd' : th.muted;
  const now = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
  const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 1;
  const progress = Math.min(1, Math.max(0, now / dur));

  // Background
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, th.bg1);
  grad.addColorStop(1, th.bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  if (state.bgImg) {
    drawCoverImage(state.bgImg, 0, 0, W, H, 0);
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.fillRect(0, 0, W, H);
  } else {
    const g1 = ctx.createRadialGradient(W * 0.22, H * 0.2, 0, W * 0.22, H * 0.2, Math.max(W, H) * 0.6);
    g1.addColorStop(0, th.glow1 + 'aa');
    g1.addColorStop(1, 'transparent');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);

    const g2 = ctx.createRadialGradient(W * 0.82, H * 0.84, 0, W * 0.82, H * 0.84, Math.max(W, H) * 0.55);
    g2.addColorStop(0, th.glow2 + '99');
    g2.addColorStop(1, 'transparent');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);
  }

  // Cover & Vinyl
  const artSize = isPortrait ? W * 0.42 : H * 0.46;
  const artX = isPortrait ? (th.artwork === 'vinyl' ? W * 0.2 : (W - artSize) / 2) : W * 0.07;
  const artY = isPortrait ? H * 0.08 : H * 0.09;

  if (th.artwork === 'vinyl') {
    const discR = artSize * 0.48;
    const discCx = artX + artSize * 0.92;
    const discCy = artY + artSize * 0.5;
    ctx.save();
    ctx.translate(discCx, discCy);
    ctx.rotate((now * 24 * Math.PI) / 180);
    ctx.beginPath();
    ctx.arc(0, 0, discR, 0, Math.PI * 2);
    ctx.fillStyle = '#131216';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, discR * 0.36, 0, Math.PI * 2);
    ctx.fillStyle = th.accent;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, discR * 0.08, 0, Math.PI * 2);
    ctx.fillStyle = '#131216';
    ctx.fill();
    ctx.restore();
  }

  const radius = th.artwork === 'round' ? artSize / 2 : th.artwork === 'paper' ? 4 : artSize * 0.06;
  if (state.coverImg) {
    drawCoverImage(state.coverImg, artX, artY, artSize, artSize, radius);
  } else {
    ctx.save();
    drawRoundedRect(artX, artY, artSize, artSize, radius);
    const cg = ctx.createLinearGradient(artX, artY, artX + artSize, artY + artSize);
    cg.addColorStop(0, th.accent + 'cc');
    cg.addColorStop(1, th.glow1);
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.font = `700 ${Math.round(artSize * 0.32)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('♫', artX + artSize / 2, artY + artSize / 2);
    ctx.restore();
  }

  // Title
  ctx.save();
  ctx.fillStyle = ink;
  const titleSize = Math.round((isPortrait ? W : H) * 0.044);
  ctx.font = `700 ${titleSize}px -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", sans-serif`;
  ctx.textAlign = isPortrait ? 'center' : 'left';
  ctx.textBaseline = 'top';
  const titleX = isPortrait ? W / 2 : artX;
  const titleY = isPortrait ? artY + artSize + H * 0.035 : artY + artSize + H * 0.045;
  const displayTitle = state.title || t().defaultTitle;
  ctx.fillText(displayTitle.slice(0, 32), titleX, titleY, isPortrait ? W * 0.84 : W * 0.34);
  ctx.restore();

  // Lyrics
  const demo = t().demoLyrics;
  const cues = state.cues.length ? state.cues : [
    { start: 0, end: 1, text: demo[0] },
    { start: 1, end: 2, text: demo[1] },
    { start: 2, end: 3, text: demo[2] }
  ];
  const activeIdx = state.cues.length ? cues.findIndex(c => now >= c.start && now <= c.end) : 1;
  const current = activeIdx !== -1 ? activeIdx : Math.max(0, cues.findLastIndex(c => c.start <= now));
  const isBreak = state.cues.length > 0 && activeIdx === -1;

  const lyricBoxX = isPortrait ? W / 2 : W * 0.56;
  const lyricBoxW = isPortrait ? W * 0.82 : W * 0.38;
  const lyricCenterY = isPortrait ? H * 0.57 : H * 0.5;
  const gapY = isPortrait ? H * 0.095 : H * 0.14;

  ctx.save();
  ctx.textAlign = isPortrait ? 'center' : 'left';
  ctx.textBaseline = 'middle';
  for (const offset of [-1, 0, 1]) {
    const cue = cues[current + offset];
    if (!cue) continue;
    const isActive = offset === 0 && !isBreak;
    const fontSize = Math.round((isPortrait ? W : H) * (isActive ? 0.046 : 0.032));
    ctx.font = `${isActive ? 700 : 400} ${fontSize}px -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", sans-serif`;
    ctx.fillStyle = isActive ? ink : muted;
    ctx.globalAlpha = isActive ? 1 : 0.5;
    if (isActive && th.artwork !== 'paper') {
      ctx.shadowColor = th.accent + '66';
      ctx.shadowBlur = 18;
    } else {
      ctx.shadowBlur = 0;
    }
    const lines = wrapLines(cue.text, lyricBoxW);
    const lineH = fontSize * 1.38;
    const baseY = lyricCenterY + offset * gapY - ((lines.length - 1) * lineH) / 2;
    lines.forEach((ln, i) => ctx.fillText(ln, lyricBoxX, baseY + i * lineH, lyricBoxW));
  }
  ctx.restore();

  // Refined Mirrored Waveform Equalizer (Apple Music / Studio-grade pill wave)
  const barCount = isPortrait ? 25 : 29;
  if (!state.vizLevels || state.vizLevels.length !== barCount) {
    state.vizLevels = new Float32Array(barCount);
  }
  const vizX = isPortrait ? W * 0.14 : artX;
  const vizW = isPortrait ? W * 0.72 : W * 0.34;
  const vizH = isPortrait ? H * 0.068 : H * 0.092;
  const vizY = isPortrait ? H * 0.758 : H * 0.692;
  const midY = vizY + vizH / 2;
  const isPlaying = Boolean(analyser && freqData && !audio.paused);
  if (isPlaying) analyser.getByteFrequencyData(freqData);
  const slotW = vizW / barCount;
  const barW = Math.max(3, Math.min(7, slotW * 0.42));
  const half = (barCount - 1) / 2;

  ctx.save();
  // Subtle horizontal center baseline
  ctx.fillStyle = ink + '1c';
  drawRoundedRect(vizX, midY - 0.75, vizW, 1.5, 99);
  ctx.fill();

  for (let i = 0; i < barCount; i++) {
    const distNorm = Math.abs(i - half) / half; // 0 center -> 1 edge
    const envelope = Math.cos(distNorm * Math.PI * 0.46); // graceful taper at edges
    let target;
    if (isPlaying) {
      const freqPos = Math.pow(distNorm, 1.25) * 0.48;
      const idx = Math.min(freqData.length - 1, Math.floor(freqPos * freqData.length));
      const raw = freqData[idx] / 255;
      target = Math.min(1, Math.max(0.08, Math.pow(raw, 0.85) * (0.45 + 0.72 * envelope)));
    } else {
      const wave = 0.5 + 0.5 * Math.cos(distNorm * Math.PI * 2.2);
      target = Math.max(0.09, (0.14 + 0.32 * envelope) * (0.62 + 0.38 * wave));
    }

    // Smooth fluid glide
    const prev = state.vizLevels[i] || target;
    const level = isPlaying ? prev + (target - prev) * 0.36 : target;
    state.vizLevels[i] = level;

    const bh = Math.max(barW, vizH * level);
    const bx = vizX + i * slotW + (slotW - barW) / 2;
    const by = midY - bh / 2;

    // Soft ambient halo on strong beats
    if (isPlaying && level > 0.48 && th.artwork !== 'paper') {
      ctx.fillStyle = th.accent;
      ctx.globalAlpha = 0.22;
      drawRoundedRect(bx - 1.5, by - 2, barW + 3, bh + 4, 99);
      ctx.fill();
    }

    // Crisp mirrored pill bar
    const grad = ctx.createLinearGradient(bx, by, bx, by + bh);
    grad.addColorStop(0, th.accent);
    grad.addColorStop(0.5, ink);
    grad.addColorStop(1, th.accent);
    ctx.globalAlpha = 0.55 + 0.45 * envelope;
    ctx.fillStyle = grad;
    drawRoundedRect(bx, by, barW, bh, 99);
    ctx.fill();
  }
  ctx.restore();

  // Timeline bar + clock
  const barY = vizY + vizH + H * 0.025;
  ctx.fillStyle = ink + '38';
  drawRoundedRect(vizX, barY, vizW, 5, 99);
  ctx.fill();
  ctx.fillStyle = th.accent;
  drawRoundedRect(vizX, barY, vizW * progress, 5, 99);
  ctx.fill();

  ctx.fillStyle = muted;
  const timeSize = Math.round((isPortrait ? W : H) * 0.024);
  ctx.font = `500 ${timeSize}px -apple-system, sans-serif`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText(clock(now), vizX, barY + 14);
  ctx.textAlign = 'right';
  ctx.fillText(clock(audio.duration || 0), vizX + vizW, barY + 14);
}

// Video Recording (Canvas + Audio -> MP4/WebM with multi-codec fallback for mobile)
function candidateMimeTypes() {
  const list = [
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    ''
  ];
  return list.filter(t => !t || window.MediaRecorder?.isTypeSupported?.(t));
}

function createBestRecorder(stream, videoBitsPerSecond) {
  let lastError = null;
  for (const mimeType of candidateMimeTypes()) {
    try {
      const options = { videoBitsPerSecond, ...(mimeType ? { mimeType } : {}) };
      const rec = new MediaRecorder(stream, options);
      return { recorder: rec, mimeType: rec.mimeType || mimeType };
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('이 브라우저에서 지원하는 영상 녹화 코덱을 찾지 못했습니다.');
}

$('render').addEventListener('click', async () => {
  if (!state.audioFile || !state.cues.length || state.recording) return;
  if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
    setStatus(t().statusUnsupported, true);
    return;
  }
  state.recording = true;
  state.cancelRequested = false;
  trackEvent('lyric_render_start', { aspect: state.aspect, quality: state.quality, cuesCount: state.cues.length });
  $('result-actions').hidden = true;
  $('result-video').hidden = true;
  $('progress').hidden = false;
  $('progress').value = 0;
  $('render-text').textContent = t().renderingBtn;
  updateReady();

  let videoStream = null;
  let drawTimer = null;
  let cancelTimer = null;
  try {
    await ensureAudioGraph();
    audio.pause();
    if (audio.readyState < 2) {
      await new Promise((resolve, reject) => {
        const ok = () => { audio.removeEventListener('canplay', ok); audio.removeEventListener('error', fail); resolve(); };
        const fail = () => { audio.removeEventListener('canplay', ok); audio.removeEventListener('error', fail); reject(new Error('음원을 불러오지 못했습니다.')); };
        audio.addEventListener('canplay', ok);
        audio.addEventListener('error', fail);
        audio.load();
      });
    }
    audio.currentTime = 0;
    drawFrame();

    videoStream = canvas.captureStream(30);
    const tracks = [...videoStream.getVideoTracks()];
    if (mediaDest && mediaDest.stream.getAudioTracks().length) {
      tracks.push(...mediaDest.stream.getAudioTracks());
    }
    const combined = new MediaStream(tracks);
    const bitrate = state.quality === 1080 ? 4_500_000 : 2_600_000;
    const { recorder, mimeType } = createBestRecorder(combined, bitrate);
    state.recorder = recorder;

    const chunks = [];
    recorder.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
    const stopped = new Promise((resolve, reject) => {
      recorder.onstop = resolve;
      recorder.onerror = e => reject(e.error || new Error('녹화 중 오류가 발생했습니다.'));
    });

    // Keep drawing frames steadily even if rAF slows on mobile
    drawTimer = setInterval(drawFrame, 33);
    recorder.start();
    setStatus(t().statusRecording(0));

    await audio.play();
    loop();

    await new Promise(resolve => {
      const onEnd = () => { audio.removeEventListener('ended', onEnd); resolve(); };
      audio.addEventListener('ended', onEnd);
      cancelTimer = setInterval(() => {
        if (state.cancelRequested || recorder.state === 'inactive') {
          audio.removeEventListener('ended', onEnd);
          resolve();
        }
      }, 150);
    });

    clearInterval(cancelTimer);
    clearInterval(drawTimer);
    audio.pause();
    if (recorder.state !== 'inactive') recorder.stop();
    await stopped;

    if (state.cancelRequested) {
      setStatus(t().statusCancelled);
      return;
    }

    const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'video/webm' });
    if (!blob.size) {
      throw new Error(t().statusEmptyBlob);
    }
    const ext = (blob.type || '').includes('mp4') ? 'mp4' : 'webm';
    const baseName = (state.title || 'lyric_music').replace(/[\\/:*?"<>|]/g, '_');
    const fileName = `${baseName}_${state.aspect}.${ext}`;
    if (state.downloadUrl) URL.revokeObjectURL(state.downloadUrl);
    state.downloadUrl = URL.createObjectURL(blob);
    state.resultBlob = blob;
    state.resultName = fileName;

    const vid = $('result-video');
    vid.src = state.downloadUrl;
    vid.hidden = false;

    const dl = $('download');
    dl.href = state.downloadUrl;
    dl.download = fileName;
    dl.textContent = t().downloadBtn(ext.toUpperCase());

    const shareVideoBtn = $('share-video');
    try {
      const testFile = new File([blob], fileName, { type: blob.type || `video/${ext}` });
      shareVideoBtn.hidden = !(navigator.canShare && navigator.canShare({ files: [testFile] }));
    } catch {
      shareVideoBtn.hidden = true;
    }

    $('result-actions').hidden = false;
    $('progress').value = 100;
    setStatus(t().statusDone((blob.size / 1024 / 1024).toFixed(1), ext.toUpperCase()));
    trackEvent('lyric_render_complete', { aspect: state.aspect, quality: state.quality, ext });
  } catch (err) {
    setStatus(t().statusFail(err?.message || 'Error'), true);
  } finally {
    if (cancelTimer) clearInterval(cancelTimer);
    if (drawTimer) clearInterval(drawTimer);
    if (videoStream) videoStream.getTracks().forEach(tr => tr.stop());
    state.recording = false;
    state.recorder = null;
    $('render-text').textContent = t().renderBtn;
    $('progress').hidden = true;
    updateReady();
  }
});

$('download')?.addEventListener('click', () => {
  trackEvent('lyric_download', { aspect: state.aspect, ext: (state.resultName || '').split('.').pop() || 'webm' });
});

$('share-video').addEventListener('click', async () => {
  if (!state.resultBlob || !navigator.share) return;
  try {
    const file = new File([state.resultBlob], state.resultName, { type: state.resultBlob.type || 'video/mp4' });
    await navigator.share({ files: [file], title: state.title });
  } catch {}
});

$('cancel').addEventListener('click', () => {
  if (!state.recording) return;
  state.cancelRequested = true;
  audio.pause();
  if (state.recorder && state.recorder.state !== 'inactive') state.recorder.stop();
});

// Share bar
const SHARE_URL = `${window.location.origin}${window.location.pathname}`;
let shareTimer;
function showShareFeedback(text) {
  $('share-feedback').textContent = text;
  clearTimeout(shareTimer);
  shareTimer = setTimeout(() => { $('share-feedback').textContent = ''; }, 2800);
}
async function copyLink() {
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(SHARE_URL);
    else { const a = document.createElement('textarea'); a.value = SHARE_URL; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); }
    showShareFeedback(t().shareCopied);
  } catch { showShareFeedback(t().shareCopyFail); }
}
$('share-actions').addEventListener('click', async e => {
  const btn = e.target.closest('button[data-share]');
  if (!btn) return;
  const kind = btn.dataset.share;
  const shareTitle = t().shareMessage;
  const u = encodeURIComponent(SHARE_URL), titleEnc = encodeURIComponent(shareTitle);
  if (kind === 'copy') return copyLink();
  if (kind === 'native') {
    if (navigator.share) { try { await navigator.share({ title: shareTitle, text: shareTitle, url: SHARE_URL }); return; } catch { return; } }
    return copyLink();
  }
  const map = {
    x: `https://twitter.com/intent/tweet?text=${titleEnc}&url=${u}`,
    threads: `https://www.threads.net/intent/post?text=${encodeURIComponent(shareTitle + ' ' + SHARE_URL)}`,
    line: `https://social-plugins.line.me/lineit/share?url=${u}`,
    naver: `https://share.naver.com/web/shareView?url=${u}&title=${titleEnc}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${u}`
  };
  if (map[kind]) { window.open(map[kind], '_blank', 'noopener,noreferrer'); showShareFeedback(t().shareOpened(btn.textContent)); }
});

applyLang(state.lang);
updateReady();
