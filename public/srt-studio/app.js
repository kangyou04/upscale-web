const $ = (id) => document.getElementById(id);

function trackEvent(eventName, props = {}) {
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: "zws-track", event: eventName, props }, window.location.origin);
    } else if (typeof window.umami?.track === "function") {
      window.umami.track(eventName, props);
    }
  } catch {
    // Never let analytics break voice/SRT flows.
  }
}

const TRANSFORMERS_CDN = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2";
const WHISPER_MODEL = "onnx-community/whisper-large-v3-turbo";
const SUPERTONIC_MODEL = "open-world-group/Supertonic-3-ONNX";
const EXPR_TAG_RE = /<(?:laugh|breath|sigh)>/gi;

// Known Korean & English Whisper silence/interlude hallucinations to strip automatically
const KO_HALLUCINATION_RE =
  /^(한글\s*자막\s*by.*|자막\s*(제공|제작).*|시청해\s*주셔서\s*감사합니다\.?|구독과\s*좋아요.*|MBC\s*뉴스.*|KBS\s*뉴스.*|SBS\s*뉴스.*|감사합니다\.?|고맙습니다\.?|thanks?\s+for\s+watching\.?!*|please\s+subscribe\.?!*|subtitles?\s+by.*)$/i;

const sourceTabs = [...document.querySelectorAll("[data-source]")];
const paneTts = $("pane-tts");
const paneUpload = $("pane-upload");

// TTS controls
const ttsText = $("tts-text");
const ttsLang = $("tts-lang");
const ttsVoice = $("tts-voice");
const previewVoiceBtn = $("preview-voice-btn");
const ttsSteps = $("tts-steps");
const ttsSpeed = $("tts-speed");
const ttsSpeedVal = $("tts-speed-val");
const runTtsBtn = $("run-tts-btn");
const ttsProgressWrap = $("tts-progress-wrap");
const ttsStatusText = $("tts-status-text");
const ttsProgressPct = $("tts-progress-pct");
const ttsProgressFill = $("tts-progress-fill");

// Upload / Whisper controls
const dropZone = $("drop-zone");
const mediaInput = $("media-file");
const fileNameEl = $("file-name");
const aiLang = $("ai-lang");
const aiLyrics = $("ai-lyrics");
const runAiBtn = $("run-ai-btn");
const alignLyricsBtn = $("align-lyrics-btn");
const aiProgressWrap = $("ai-progress-wrap");
const aiStatusText = $("ai-status-text");
const aiProgressPct = $("ai-progress-pct");
const aiProgressFill = $("ai-progress-fill");

// Shared output panel
const playerCard = $("player-card");
const mainAudio = $("main-audio");
const audioMeta = $("audio-meta");
const retranscribeBtn = $("retranscribe-btn");
const cueListEl = $("cue-list");
const sendLyricBtn = $("send-lyric-btn");
const downloadWavBtn = $("download-wav-btn");
const copySrtBtn = $("copy-srt-btn");
const downloadSrtBtn = $("download-srt-btn");

const isEmbedded = document.documentElement.dataset.embed === "1" && window.parent !== window;
if (isEmbedded && sendLyricBtn) sendLyricBtn.hidden = false;

// Lightweight 4-language UI sync from ?lang=
const VOICE_I18N = {
  en: {
    heroTitle: "AI Voice & SRT Subtitles in One Step",
    heroDesc: "Generate natural voiceovers with perfectly timed SRT subtitles in one click, or extract subtitles from any audio or video locally",
    tabTts: "AI Voice + SRT One-Step",
    tabUpload: "Extract SRT from Audio/Video",
    previewBtn: "Preview",
    ttsHint: "The AI engine downloads once to your browser cache on first run (~10–30s); every run after that starts instantly with no download",
    uploadHint: "The AI engine downloads once on first run and starts instantly afterward\nRecommended: up to 30 min · 100MB max",
    uploadCaveat: "Note: Songs with loud instrumentals or unclear vocals may have typos or missing lines — review and edit the text or timestamps on the right",
    lyricsPasteLabel: "Paste official lyrics (optional · 0%-typo auto-sync)",
    alignLyricsBtn: "Re-sync instantly with pasted lyrics",
    outHeading: "Preview · Edit Subtitles",
    sendLyricBtn: "Send to Lyric Music →",
    dlWav: "Save .wav ↓",
    copySrt: "Copy SRT",
    dlSrt: "Save .srt ↓",
    emptyState: "Generate voice + SRT on the left, or upload an audio/video file to extract subtitles",
    aboutHeading: "What is AI Voice & SRT Studio?",
    aboutLead: "Create free unlimited browser voiceovers and SRT subtitle files with zero install and zero server upload",
    card1Title: "AI Voice + Exact SRT",
    card1Badge: "0% typos",
    card1Desc: "Type one line per subtitle to synthesize 10 studio voices into a seamless WAV file with mathematically exact SRT timestamps",
    card1K1: "Runs on", card1V1: "Your device (no upload)",
    card1K2: "Outputs", card1V2: "High-quality WAV + exact SRT",
    card2Title: "Audio/Video Subtitle Extractor",
    card2Badge: "Free unlimited",
    card2Desc: "Drop MP3, WAV, M4A, or MP4 files to extract multilingual subtitles locally, edit inline, and send directly to Lyric Music",
    card2K1: "Recommended", card2V1: "Up to 30 min · 100MB max",
    card2K2: "Direct handoff", card2V2: "1-click to Lyric Music",
    faqHeading: "Frequently asked questions",
    faqLead: "How local privacy and browser execution work",
    faqQ1: "Are my scripts or audio files uploaded to a server?",
    faqA1: "No. All voice synthesis and subtitle extraction run 100% locally inside your browser",
    faqQ2: "Why does the first run take a few seconds?",
    faqA2: "To run free and unlimited locally, the AI engine is cached in your browser once on first use and starts instantly afterward",
    faqQ3: "Can I use the output directly in Lyric Music?",
    faqA3: "Yes. Click 'Send to Lyric Music' to transfer both the generated audio and SRT subtitles in one click",
  },
  ja: {
    heroTitle: "AI音声とSRT字幕をワンステップで作成",
    heroDesc: "台本からAI音声(WAV)と同期済みSRT字幕を同時に生成でき、手持ちの音源・動画からも字幕を自動抽出できます",
    tabTts: "AI音声 + 字幕ワンステップ",
    tabUpload: "音源・動画から字幕抽出",
    previewBtn: "試聴",
    ttsHint: "初回のみAIエンジンがブラウザに1回ダウンロードされます（約10〜30秒）。次回からはダウンロード不要ですぐ実行できます",
    uploadHint: "初回のみ1回ダウンロードされ次回からは即実行できます\n推奨：最大30分・100MB以下",
    uploadCaveat: "ご注意：伴奏が大きい楽曲や聞き取りにくい箇所は誤認識・抜けが生じる場合があります。抽出後に右側の編集画面で直接修正してください",
    lyricsPasteLabel: "元の歌詞を貼り付け（任意・誤字0%自動同期）",
    alignLyricsBtn: "貼り付けた歌詞で即座に再同期",
    outHeading: "プレビュー・字幕編集",
    sendLyricBtn: "リリック動画へ送る →",
    dlWav: ".wav保存 ↓",
    copySrt: "SRTコピー",
    dlSrt: ".srt保存 ↓",
    emptyState: "左側からAI音声＋字幕を作成するか、音源・動画をアップロードしてください",
    aboutHeading: "AI音声・字幕スタジオとは？",
    aboutLead: "インストール不要・無料で端末内完結のAIナレーション音声とSRT字幕を作成できるツールです",
    card1Title: "AI音声 + 正確なSRT字幕",
    card1Badge: "誤字0%",
    card1Desc: "改行ごとに10種類の声で音声を合成し、発話時間に合わせた正確なSRT字幕を同時に生成します",
    card1K1: "実行場所", card1V1: "お使いの端末内（送信なし）",
    card1K2: "出力形式", card1V2: "高音質WAV + 正確なSRT",
    card2Title: "音源・動画からの字幕抽出",
    card2Badge: "無料・無制限",
    card2Desc: "MP3・WAV・M4A・MP4から多言語字幕をローカル抽出し、その場で修正してリリック動画へワンクリック転送できます",
    card2K1: "推奨サイズ", card2V1: "最大30分・100MB以下",
    card2K2: "連携機能", card2V2: "リリック動画へ1クリック送信",
    faqHeading: "よくある質問",
    faqLead: "プライバシー保護とローカル実行についてご案内します",
    faqQ1: "台本や音源はサーバーに送信されますか？",
    faqA1: "いいえ。すべての音声合成と字幕抽出はお使いのブラウザ内のみで処理されます",
    faqQ2: "初回実行時に少し時間がかかる理由は？",
    faqA2: "無料で無制限に動かすため初回のみAIエンジンをブラウザにキャッシュし、2回目以降はすぐ動作します",
    faqQ3: "作った音声と字幕をそのままリリック動画で使えますか？",
    faqA3: "はい。「リリック動画へ送る」ボタンを押すと再アップロード不要でそのまま読み込まれます",
  },
  zh: {
    heroTitle: "AI 配音与 SRT 字幕一站式生成",
    heroDesc: "输入文案即可一键同时生成自然配音(WAV)与精准同步字幕(SRT)，也支持从本地音视频直接提取字幕",
    tabTts: "AI 配音 + 字幕一键生成",
    tabUpload: "从音视频提取字幕",
    previewBtn: "试听",
    ttsHint: "仅首次使用时会在浏览器缓存一次 AI 引擎（约 10~30 秒），之后无需再次下载即可直接运行",
    uploadHint: "仅首次缓存一次，之后免下载直接运行\n建议：30 分钟以内 · 100MB 以下",
    uploadCaveat: "提示：伴奏较强或发音模糊的段落可能出现误识别或遗漏，提取后可在右侧编辑区直接修改文字与时间轴",
    lyricsPasteLabel: "粘贴原版歌词（可选 · 零错字自动对齐时间轴）",
    alignLyricsBtn: "用粘贴的歌词立即重新对齐",
    outHeading: "试听预览 · 字幕编辑",
    sendLyricBtn: "发送到歌词视频 →",
    dlWav: "保存 .wav ↓",
    copySrt: "复制 SRT",
    dlSrt: "保存 .srt ↓",
    emptyState: "请在左侧输入文案一键生成配音与字幕，或上传音视频提取字幕",
    aboutHeading: "什么是 AI 配音·字幕工作室？",
    aboutLead: "免安装、免费无限次的浏览器本地 AI 配音与 SRT 字幕制作工具",
    card1Title: "AI 配音 + 精准 SRT 字幕",
    card1Badge: "零错字",
    card1Desc: "按行输入文案，提供 10 种音色逐句合成高质量 WAV，同时自动生成时间轴完全精准的 SRT 字幕",
    card1K1: "运行位置", card1V1: "本地设备（不上传）",
    card1K2: "输出文件", card1V2: "高清 WAV + 精准 SRT",
    card2Title: "音视频自动提取字幕",
    card2Badge: "免费无限",
    card2Desc: "拖入 MP3、WAV、M4A 或 MP4 即可本地提取多语种字幕，支持在线修改并一键发送到歌词视频",
    card2K1: "建议规格", card2V1: "30 分钟以内 · 100MB 以下",
    card2K2: "快捷联动", card2V2: "一键发送至歌词视频",
    faqHeading: "常见问题",
    faqLead: "了解本地隐私保护与浏览器运行说明",
    faqQ1: "文案或音视频会上传到服务器吗？",
    faqA1: "不会。所有配音合成与字幕提取均 100% 在本地浏览器内完成",
    faqQ2: "为什么首次运行需要等待几秒？",
    faqA2: "为了免费无限次本地运行，首次使用会将 AI 引擎缓存到浏览器，之后即可秒开",
    faqQ3: "生成的音频和字幕可以直接用于歌词视频吗？",
    faqA3: "可以。点击“发送到歌词视频”即可免重新上传直接导入",
  },
};

const pageLang = new URLSearchParams(window.location.search).get("lang") || "ko";
const backStudioLink = $("back-studio-link");
if (backStudioLink) {
  backStudioLink.href = pageLang === "ko" ? "/" : `/${pageLang}`;
  if (pageLang === "en") backStudioLink.textContent = "← Studio";
  else if (pageLang === "ja") backStudioLink.textContent = "← スタジオ";
  else if (pageLang === "zh") backStudioLink.textContent = "← 返回工作室";
}
function syncVoiceThemeBtn() {
  const btn = $("theme-toggle-btn");
  if (!btn) return;
  const isLight = document.documentElement.dataset.theme === "light";
  btn.textContent = pageLang === "en" ? (isLight ? "🌙 Dark" : "☀ Light")
    : pageLang === "ja" ? (isLight ? "🌙 ダーク" : "☀ ライト")
    : pageLang === "zh" ? (isLight ? "🌙 深色" : "☀ 浅色")
    : (isLight ? "🌙 다크" : "☀ 라이트");
}
syncVoiceThemeBtn();
$("theme-toggle-btn")?.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem("ai-photo-upscale.theme", next); } catch {}
  syncVoiceThemeBtn();
});
window.addEventListener("storage", (e) => {
  if (e.key === "ai-photo-upscale.theme" && (e.newValue === "light" || e.newValue === "dark")) {
    document.documentElement.dataset.theme = e.newValue;
    syncVoiceThemeBtn();
  }
});
if (VOICE_I18N[pageLang]) {
  document.documentElement.lang = pageLang === "zh" ? "zh-CN" : pageLang;
  const dict = VOICE_I18N[pageLang];
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.dataset.i18n;
    if (dict[key]) el.textContent = dict[key];
  });
  if (pageLang === "en" && $("tts-lang")) $("tts-lang").value = "en";
  if (pageLang === "ja" && $("tts-lang")) $("tts-lang").value = "ja";
}

document.querySelectorAll(".expr-chip[data-tag]").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!ttsText) return;
    const tag = btn.dataset.tag;
    const start = ttsText.selectionStart ?? ttsText.value.length;
    const end = ttsText.selectionEnd ?? start;
    const before = ttsText.value.slice(0, start);
    const after = ttsText.value.slice(end);
    const padL = before && !/\s$/.test(before) ? " " : "";
    const padR = after && !/^\s/.test(after) ? " " : "";
    const insert = `${padL}${tag}${padR}`;
    ttsText.value = `${before}${insert}${after}`;
    const pos = start + insert.length;
    ttsText.focus();
    ttsText.setSelectionRange(pos, pos);
  });
});

if (isEmbedded) {
  window.addEventListener("message", (event) => {
    if (event.origin !== window.location.origin) return;
    if (event.data?.type === "set-theme" && (event.data.theme === "dark" || event.data.theme === "light")) {
      document.documentElement.dataset.theme = event.data.theme;
    }
    if (event.data?.type === "load-from-lyric") {
      const uploadTab = sourceTabs.find((b) => b.dataset.source === "upload");
      uploadTab?.click();
      if (event.data.audioBlob) {
        const audioFile = new File(
          [event.data.audioBlob],
          event.data.audioName || "lyric-audio.mp3",
          { type: event.data.audioBlob.type || "audio/mpeg" },
        );
        handleUploadFile(audioFile);
      }
      setTimeout(() => aiLyrics?.focus(), 80);
    }
  });
  const postHeight = () => {
    const h = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
    window.parent.postMessage({ type: "voice-height", height: h }, window.location.origin);
  };
  new ResizeObserver(postHeight).observe(document.body);
  window.addEventListener("load", postHeight);
  setTimeout(postHeight, 120);
}

let transformersMod = null;
let ttsPipeline = null;
let asrPipeline = null;

let activeAudioBlob = null;
let activeAudioUrl = null;
let activeBaseName = "voice";
let cues = [];
let lastRawWhisperCues = [];

async function loadTransformers() {
  if (!transformersMod) {
    transformersMod = await import(TRANSFORMERS_CDN);
    transformersMod.env.allowLocalModels = false;
  }
  return transformersMod;
}

sourceTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    const mode = tab.dataset.source;
    sourceTabs.forEach((b) => {
      const sel = b === tab;
      b.classList.toggle("is-active", sel);
      b.setAttribute("aria-selected", String(sel));
    });
    paneTts.hidden = mode !== "tts";
    paneUpload.hidden = mode !== "upload";
  });
});

ttsSpeed.addEventListener("input", () => {
  ttsSpeedVal.textContent = `${Number(ttsSpeed.value).toFixed(2)}x`;
});

function setProgress(wrap, textEl, pctEl, fillEl, text, pct) {
  wrap.hidden = false;
  textEl.textContent = text;
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  pctEl.textContent = `${clamped}%`;
  fillEl.style.width = `${clamped}%`;
}

function setActiveAudio(blob, baseName, metaText, canDownloadWav) {
  activeAudioBlob = blob;
  activeBaseName = baseName;
  if (activeAudioUrl) URL.revokeObjectURL(activeAudioUrl);
  activeAudioUrl = URL.createObjectURL(blob);
  mainAudio.src = activeAudioUrl;
  playerCard.hidden = false;
  audioMeta.textContent = metaText;
  downloadWavBtn.disabled = !canDownloadWav;
  retranscribeBtn.hidden = !canDownloadWav;
  if (sendLyricBtn) sendLyricBtn.disabled = !(cues.length > 0 && activeAudioBlob);
}

function formatSrtTime(sec) {
  const s = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = Math.floor(s % 60);
  const ms = Math.round((s - Math.floor(s)) * 1000);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

function parseTimeInput(str, fallback) {
  const m = String(str || "").trim().match(/^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})$/);
  if (!m) return fallback;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4].padEnd(3, "0")) / 1000;
}

function buildSrtText() {
  return cues
    .filter((c) => c.text.trim())
    .map((c, idx) => `${idx + 1}\n${formatSrtTime(c.start)} --> ${formatSrtTime(Math.max(c.start + 0.25, c.end))}\n${c.text.trim()}`)
    .join("\n\n") + "\n";
}

function renderCues() {
  const has = cues.length > 0;
  copySrtBtn.disabled = !has;
  downloadSrtBtn.disabled = !has;
  if (sendLyricBtn) sendLyricBtn.disabled = !(has && activeAudioBlob);
  if (!has) {
    cueListEl.innerHTML = `<div class="empty-state">대본으로 <strong>음성 + SRT를 한 번에 생성</strong>하거나, 음원·영상을 올려 자막을 추출해 보세요</div>`;
    return;
  }
  cueListEl.innerHTML = "";
  cues.forEach((cue, idx) => {
    const row = document.createElement("div");
    row.className = "cue-row";

    const times = document.createElement("div");
    times.className = "cue-times";
    const jumpBtn = document.createElement("button");
    jumpBtn.type = "button";
    jumpBtn.className = "cue-jump";
    jumpBtn.title = "이 구간 재생";
    jumpBtn.textContent = "▶";
    jumpBtn.addEventListener("click", () => {
      if (!activeAudioUrl) return;
      mainAudio.currentTime = cue.start;
      mainAudio.play().catch(() => {});
    });

    const startIn = document.createElement("input");
    startIn.value = formatSrtTime(cue.start);
    startIn.addEventListener("change", () => {
      cue.start = parseTimeInput(startIn.value, cue.start);
      startIn.value = formatSrtTime(cue.start);
    });
    const endIn = document.createElement("input");
    endIn.value = formatSrtTime(cue.end);
    endIn.addEventListener("change", () => {
      cue.end = parseTimeInput(endIn.value, cue.end);
      endIn.value = formatSrtTime(cue.end);
    });
    times.append(jumpBtn, startIn, document.createTextNode("→"), endIn);

    const textIn = document.createElement("input");
    textIn.className = "cue-text";
    textIn.value = cue.text;
    textIn.addEventListener("input", () => { cue.text = textIn.value; });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "cue-del";
    delBtn.textContent = "×";
    delBtn.addEventListener("click", () => { cues.splice(idx, 1); renderCues(); });

    row.append(times, textIn, delBtn);
    cueListEl.append(row);
  });
}

function encodeWav(samples, sampleRate) {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buf);
  const writeStr = (off, s) => { for (let i = 0; i < s.length; i += 1) view.setUint8(off + i, s.charCodeAt(i)); };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buf], { type: "audio/wav" });
}

const previewCache = new Map();
const previewAudio = new Audio();

function getPreviewLabels() {
  if (pageLang === "en") return { play: "Preview", stop: "Stop", loading: "Loading..." };
  if (pageLang === "ja") return { play: "試聴", stop: "停止", loading: "準備中..." };
  if (pageLang === "zh") return { play: "试听", stop: "停止", loading: "准备中..." };
  return { play: "미리듣기", stop: "정지", loading: "준비 중..." };
}

function setPreviewBtnState(state) {
  if (!previewVoiceBtn) return;
  const labels = getPreviewLabels();
  previewVoiceBtn.classList.toggle("is-playing", state === "playing");
  if (state === "playing") {
    previewVoiceBtn.textContent = `■ ${labels.stop}`;
  } else if (state === "loading") {
    previewVoiceBtn.textContent = `… ${labels.loading}`;
  } else {
    previewVoiceBtn.textContent = `▶ ${labels.play}`;
  }
}

function stopVoicePreview() {
  if (!previewAudio.paused) {
    previewAudio.pause();
    previewAudio.currentTime = 0;
  }
  setPreviewBtnState("idle");
}

previewAudio.addEventListener("ended", () => setPreviewBtnState("idle"));
previewAudio.addEventListener("error", () => setPreviewBtnState("idle"));
ttsVoice.addEventListener("change", stopVoicePreview);
ttsLang.addEventListener("change", stopVoicePreview);

async function ensureTtsPipeline() {
  if (ttsPipeline) return ttsPipeline;
  setProgress(ttsProgressWrap, ttsStatusText, ttsProgressPct, ttsProgressFill, "브라우저 AI 엔진 준비 중...", 4);
  const { pipeline } = await loadTransformers();
  const hasWebGpu = typeof navigator !== "undefined" && "gpu" in navigator;
  const device = hasWebGpu ? "webgpu" : "wasm";
  setProgress(ttsProgressWrap, ttsStatusText, ttsProgressPct, ttsProgressFill, `AI 성우 엔진 불러오는 중 (${device.toUpperCase()})...`, 10);
  ttsPipeline = await pipeline("text-to-speech", SUPERTONIC_MODEL, {
    device,
    dtype: device === "webgpu" ? "fp16" : "fp32",
    progress_callback: (p) => {
      if (p?.status === "progress" && typeof p.progress === "number") {
        setProgress(ttsProgressWrap, ttsStatusText, ttsProgressPct, ttsProgressFill, "AI 성우 엔진 불러오는 중...", 10 + p.progress * 0.55);
      }
    },
  });
  return ttsPipeline;
}

function splitKoEnSegments(line) {
  const hasKo = /[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(line);
  const hasEn = /[A-Za-z]/.test(line);
  if (!hasKo && hasEn) return [{ lang: "en", text: line.trim() }];
  if (!hasEn) return [{ lang: "ko", text: line.trim() }];
  const parts = line.split(/([A-Za-z][A-Za-z0-9'&.,!?\- ]*[A-Za-z0-9]|[A-Za-z]{2,})/g);
  const segs = [];
  for (const raw of parts) {
    const text = raw.trim();
    if (!text) continue;
    const isEn = /[A-Za-z]/.test(text) && !/[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(text);
    const lang = isEn ? "en" : "ko";
    if (segs.length && segs[segs.length - 1].lang === lang) {
      segs[segs.length - 1].text += ` ${text}`;
    } else {
      segs.push({ lang, text });
    }
  }
  return segs.length ? segs : [{ lang: "ko", text: line.trim() }];
}

function trimSilence(samples, threshold = 0.008, padSamples = 882) {
  let start = 0;
  let end = samples.length;
  while (start < end && Math.abs(samples[start]) < threshold) start += 1;
  while (end > start && Math.abs(samples[end - 1]) < threshold) end -= 1;
  if (start >= end) return samples;
  return samples.subarray(Math.max(0, start - padSamples), Math.min(samples.length, end + padSamples));
}

async function synthesizeLineAudio(pipe, line, langMode, voiceUrl, steps, speed) {
  const segs = langMode === "ko-en" ? splitKoEnSegments(line) : [{ lang: langMode, text: line }];
  let sampleRate = 44100;
  if (segs.length === 1) {
    const out = await pipe(`<${segs[0].lang}>${segs[0].text}</${segs[0].lang}>`, {
      speaker_embeddings: voiceUrl,
      num_inference_steps: steps,
      speed,
    });
    sampleRate = out.sampling_rate || 44100;
    const arr = out.audio instanceof Float32Array ? out.audio : Float32Array.from(out.audio);
    return { audio: arr, sampleRate };
  }
  const pieces = [];
  for (let i = 0; i < segs.length; i += 1) {
    const s = segs[i];
    const out = await pipe(`<${s.lang}>${s.text}</${s.lang}>`, {
      speaker_embeddings: voiceUrl,
      num_inference_steps: steps,
      speed,
    });
    sampleRate = out.sampling_rate || 44100;
    const raw = out.audio instanceof Float32Array ? out.audio : Float32Array.from(out.audio);
    pieces.push(trimSilence(raw));
    if (i < segs.length - 1) {
      pieces.push(new Float32Array(Math.round(0.035 * sampleRate)));
    }
  }
  const total = pieces.reduce((acc, p) => acc + p.length, 0);
  const merged = new Float32Array(total);
  let off = 0;
  for (const p of pieces) {
    merged.set(p, off);
    off += p.length;
  }
  return { audio: merged, sampleRate };
}

previewVoiceBtn?.addEventListener("click", async () => {
  if (!previewAudio.paused) {
    stopVoicePreview();
    return;
  }
  const lang = ttsLang.value;
  const voice = ttsVoice.value;
  const speed = Number(ttsSpeed.value) || 1.05;
  const cacheKey = `${lang}:${voice}:${speed.toFixed(2)}`;

  if (!mainAudio.paused) mainAudio.pause();

  if (previewCache.has(cacheKey)) {
    previewAudio.src = previewCache.get(cacheKey);
    setPreviewBtnState("playing");
    previewAudio.play().catch(() => setPreviewBtnState("idle"));
    return;
  }

  previewVoiceBtn.disabled = true;
  runTtsBtn.disabled = true;
  setPreviewBtnState("loading");
  try {
    const pipe = await ensureTtsPipeline();
    const sampleMap = {
      ko: "안녕하세요, 이 목소리로 자연스럽게 읽어드립니다.",
      "ko-en": "안녕하세요, Zero Work Studio입니다.",
      en: "Hello, this is a quick preview of my voice.",
      ja: "こんにちは、この声で自然に読み上げます。",
      es: "Hola, esta es una vista previa rápida de mi voz.",
      fr: "Bonjour, voici un aperçu rapide de ma voix.",
      de: "Hallo, dies ist eine kurze Vorschau meiner Stimme.",
    };
    const sampleText = sampleMap[lang] || sampleMap.ko;
    const voiceUrl = `https://huggingface.co/${SUPERTONIC_MODEL}/resolve/main/voices/${voice}.bin`;
    setProgress(ttsProgressWrap, ttsStatusText, ttsProgressPct, ttsProgressFill, `성우(${voice}) 미리듣기 생성 중...`, 78);
    const { audio: arr, sampleRate } = await synthesizeLineAudio(pipe, sampleText, lang, voiceUrl, 5, speed);
    const url = URL.createObjectURL(encodeWav(arr, sampleRate));
    previewCache.set(cacheKey, url);
    previewAudio.src = url;
    setProgress(ttsProgressWrap, ttsStatusText, ttsProgressPct, ttsProgressFill, `성우(${voice}) 미리듣기 재생 중`, 100);
    setPreviewBtnState("playing");
    await previewAudio.play();
  } catch (err) {
    setPreviewBtnState("idle");
    setProgress(ttsProgressWrap, ttsStatusText, ttsProgressPct, ttsProgressFill, `미리듣기 오류: ${err?.message || err}`, 0);
  } finally {
    previewVoiceBtn.disabled = false;
    runTtsBtn.disabled = false;
  }
});

// 1-STEP: Synthesize each script line with Supertonic 2 -> Stitch WAV + Exact 0%-typo SRT
runTtsBtn.addEventListener("click", async () => {
  stopVoicePreview();
  const lines = ttsText.value
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) {
    setProgress(ttsProgressWrap, ttsStatusText, ttsProgressPct, ttsProgressFill, "먼저 대본을 입력해 주세요", 0);
    return;
  }

  runTtsBtn.disabled = true;
  if (previewVoiceBtn) previewVoiceBtn.disabled = true;
  const t0 = performance.now();
  try {
    await ensureTtsPipeline();

    const lang = ttsLang.value;
    const voice = ttsVoice.value;
    const steps = Number(ttsSteps.value) || 10;
    const speed = Number(ttsSpeed.value) || 1.05;
    const voiceUrl = `https://huggingface.co/${SUPERTONIC_MODEL}/resolve/main/voices/${voice}.bin`;

    let sampleRate = 44100;
    const gapSec = 0.22;
    const chunks = [];
    const generatedCues = [];
    let cursorSec = 0;

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      setProgress(
        ttsProgressWrap,
        ttsStatusText,
        ttsProgressPct,
        ttsProgressFill,
        `성우(${voice}) 합성 중 (${i + 1}/${lines.length}줄)...`,
        68 + (i / lines.length) * 30,
      );
      const { audio: arr, sampleRate: sr } = await synthesizeLineAudio(ttsPipeline, line, lang, voiceUrl, steps, speed);
      sampleRate = sr;
      const dur = arr.length / sampleRate;
      chunks.push(arr);
      const cleanSubText = line.replace(EXPR_TAG_RE, "").replace(/\s{2,}/g, " ").trim() || line;
      generatedCues.push({ start: cursorSec, end: cursorSec + dur, text: cleanSubText });
      cursorSec += dur;
      if (i < lines.length - 1) {
        chunks.push(new Float32Array(Math.round(gapSec * sampleRate)));
        cursorSec += gapSec;
      }
    }

    const totalSamples = chunks.reduce((sum, c) => sum + c.length, 0);
    const merged = new Float32Array(totalSamples);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.length;
    }

    const wavBlob = encodeWav(merged, sampleRate);
    const elapsed = ((performance.now() - t0) / 1000).toFixed(1);
    const kb = Math.round(wavBlob.size / 1024);

    cues = generatedCues;
    renderCues();
    setActiveAudio(
      wavBlob,
      `ai-voice-${voice}`,
      `성우 ${voice} · ${lines.length}줄 · ${cursorSec.toFixed(1)}초 · ${kb} KB WAV (${elapsed}초 생성)`,
      true,
    );
    setProgress(ttsProgressWrap, ttsStatusText, ttsProgressPct, ttsProgressFill, "음성 + SRT 자막 원스텝 생성 완료!", 100);
    trackEvent("voice_tts_complete", { voice, lang, lines: lines.length });
    mainAudio.play().catch(() => {});
  } catch (err) {
    setProgress(ttsProgressWrap, ttsStatusText, ttsProgressPct, ttsProgressFill, `오류: ${err?.message || err}`, 0);
  } finally {
    runTtsBtn.disabled = false;
    if (previewVoiceBtn) previewVoiceBtn.disabled = false;
  }
});

// External Audio Upload + Whisper Large-v3-Turbo (with Korean Hallucination & Loop Filter)
async function handleUploadFile(file) {
  if (!file) return;
  fileNameEl.textContent = file.name;
  runAiBtn.disabled = false;
  let safeBlob = file;
  try {
    const buf = await file.arrayBuffer();
    safeBlob = new Blob([buf], { type: file.type || "audio/mpeg" });
  } catch {
    safeBlob = file;
  }
  setActiveAudio(safeBlob, file.name.replace(/\.[^.]+$/, ""), `${file.name} · ${(file.size / 1024 / 1024).toFixed(2)} MB`, false);
  lastRawWhisperCues = [];
  if (alignLyricsBtn) alignLyricsBtn.hidden = true;
}

mediaInput.addEventListener("change", () => handleUploadFile(mediaInput.files?.[0]));
dropZone.addEventListener("dragover", (e) => { e.preventDefault(); dropZone.classList.add("dragover"); });
dropZone.addEventListener("dragleave", () => dropZone.classList.remove("dragover"));
dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropZone.classList.remove("dragover");
  handleUploadFile(e.dataTransfer?.files?.[0]);
});

async function decodeTo16kMono(blob) {
  const buf = await blob.arrayBuffer();
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const ctx = new AudioCtx({ sampleRate: 16000 });
  try {
    const decoded = await ctx.decodeAudioData(buf.slice(0));
    if (decoded.numberOfChannels === 1) return decoded.getChannelData(0);
    const left = decoded.getChannelData(0);
    const right = decoded.getChannelData(1);
    const mono = new Float32Array(left.length);
    for (let i = 0; i < left.length; i += 1) mono[i] = (left[i] + right[i]) * 0.5;
    return mono;
  } finally {
    await ctx.close();
  }
}

function collapseRepetition(text) {
  // Collapse Whisper decoder repetition loops (e.g. "I can't do this" repeated 4+ times)
  return text
    .replace(/\b([\p{L}\p{N}'’]+(?:\s+[\p{L}\p{N}'’]+){0,5})(?:\s+\1){2,}/giu, "$1")
    .trim();
}

function normalizeForAlign(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]/g, "");
}

function charAlignScore(a, b) {
  if (a === b) return 3;
  const ca = a.charCodeAt(0);
  const cb = b.charCodeAt(0);
  if (ca >= 0xac00 && ca <= 0xd7a3 && cb >= 0xac00 && cb <= 0xd7a3) {
    const ia = ca - 0xac00;
    const ib = cb - 0xac00;
    const choSame = Math.floor(ia / 588) === Math.floor(ib / 588);
    const jungSame = Math.floor((ia % 588) / 28) === Math.floor((ib % 588) / 28);
    if (choSame && jungSame) return 2.2;
    if (choSame || jungSame) return 1.1;
  }
  return -1;
}

// Monotonic Needleman-Wunsch character-timeline aligner:
// Snaps user-pasted official lyrics onto Whisper's real vocal timestamps (0% typos, handles splits/merges & repeated choruses)
function alignLyricsToWhisperCues(lyricsText, whisperCues, totalDurationSec) {
  const lines = String(lyricsText || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length || !whisperCues.length) return whisperCues;

  const wChars = [];
  for (const c of whisperCues) {
    const norm = normalizeForAlign(c.text);
    if (!norm) continue;
    const dur = Math.max(0.25, c.end - c.start);
    for (let k = 0; k < norm.length; k += 1) {
      wChars.push({
        ch: norm[k],
        t: c.start + ((k + 0.5) / norm.length) * dur,
      });
    }
  }
  if (!wChars.length) return whisperCues;

  const lChars = [];
  const lineRanges = [];
  for (const line of lines) {
    const norm = normalizeForAlign(line);
    const startIdx = lChars.length;
    for (let k = 0; k < norm.length; k += 1) lChars.push(norm[k]);
    lineRanges.push({ line, startIdx, endIdx: lChars.length, normLen: Math.max(1, norm.length) });
  }

  const A = lChars.length;
  const B = wChars.length;
  const W = B + 1;
  const gapL = -1.2;
  const gapW = -1.1;

  // 2-row score + Uint8Array traceback (0=diag, 1=up/skip L, 2=left/skip W)
  const trace = new Uint8Array((A + 1) * W);
  let prev = new Float32Array(W);
  let curr = new Float32Array(W);
  for (let j = 1; j <= B; j += 1) {
    prev[j] = j * gapW;
    trace[j] = 2;
  }

  for (let i = 1; i <= A; i += 1) {
    curr[0] = i * gapL;
    const rowOff = i * W;
    trace[rowOff] = 1;
    const ca = lChars[i - 1];
    for (let j = 1; j <= B; j += 1) {
      const diag = prev[j - 1] + charAlignScore(ca, wChars[j - 1].ch);
      const up = prev[j] + gapL;
      const left = curr[j - 1] + gapW;
      if (diag >= up && diag >= left) {
        curr[j] = diag;
        trace[rowOff + j] = 0;
      } else if (up >= left) {
        curr[j] = up;
        trace[rowOff + j] = 1;
      } else {
        curr[j] = left;
        trace[rowOff + j] = 2;
      }
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  // Traceback: map each L char index -> matched W char timestamp (or NaN)
  const matchedTime = new Float64Array(A).fill(NaN);
  let i = A;
  let j = B;
  while (i > 0 || j > 0) {
    const dir = trace[i * W + j];
    if (i > 0 && j > 0 && dir === 0) {
      if (charAlignScore(lChars[i - 1], wChars[j - 1].ch) > 0) {
        matchedTime[i - 1] = wChars[j - 1].t;
      }
      i -= 1;
      j -= 1;
    } else if (i > 0 && (j === 0 || dir === 1)) {
      i -= 1;
    } else {
      j -= 1;
    }
  }

  const firstVocal = whisperCues[0].start;
  const lastVocal = whisperCues[whisperCues.length - 1].end;
  const songEnd = Number.isFinite(totalDurationSec) && totalDurationSec > lastVocal ? totalDurationSec : lastVocal;

  // Derive per-line raw [start, end] from matched char timestamps
  const rawLines = lineRanges.map((r) => {
    let firstIdx = -1;
    let lastIdx = -1;
    let firstT = NaN;
    let lastT = NaN;
    let hits = 0;
    for (let k = r.startIdx; k < r.endIdx; k += 1) {
      if (!Number.isNaN(matchedTime[k])) {
        if (firstIdx === -1) {
          firstIdx = k - r.startIdx;
          firstT = matchedTime[k];
        }
        lastIdx = k - r.startIdx;
        lastT = matchedTime[k];
        hits += 1;
      }
    }
    if (hits >= 2 || (hits === 1 && r.normLen <= 4)) {
      const spanChars = Math.max(1, lastIdx - firstIdx);
      const secPerChar = hits >= 2 ? Math.min(0.45, Math.max(0.06, (lastT - firstT) / spanChars)) : 0.14;
      const start = Math.max(0, firstT - firstIdx * secPerChar);
      const end = Math.min(songEnd, lastT + (r.normLen - 1 - lastIdx) * secPerChar + 0.15);
      return { text: r.line, start, end: Math.max(start + 0.4, end), matched: true, normLen: r.normLen };
    }
    return { text: r.line, start: NaN, end: NaN, matched: false, normLen: r.normLen };
  });

  // Interpolate any unmatched lines cleanly between nearest matched anchors
  let idx = 0;
  while (idx < rawLines.length) {
    if (rawLines[idx].matched) {
      idx += 1;
      continue;
    }
    let endRun = idx;
    while (endRun < rawLines.length && !rawLines[endRun].matched) endRun += 1;
    const prevAnchor = idx > 0 ? rawLines[idx - 1].end : Math.max(0, firstVocal - (endRun - idx) * 2.2);
    const nextAnchor = endRun < rawLines.length ? rawLines[endRun].start : Math.min(songEnd, lastVocal + (endRun - idx) * 2.2);
    const totalChars = rawLines.slice(idx, endRun).reduce((s, r) => s + r.normLen, 0);
    const avail = Math.max((endRun - idx) * 0.5, nextAnchor - prevAnchor);
    let cursor = prevAnchor;
    for (let k = idx; k < endRun; k += 1) {
      const share = (rawLines[k].normLen / totalChars) * avail;
      rawLines[k].start = cursor;
      rawLines[k].end = cursor + share;
      cursor += share;
    }
    idx = endRun;
  }

  // Enforce clean monotonic non-overlapping cue times
  const aligned = [];
  for (let k = 0; k < rawLines.length; k += 1) {
    const cur = rawLines[k];
    const prevEnd = k > 0 ? aligned[k - 1].end : 0;
    const start = Math.max(prevEnd, cur.start);
    const nextStart = k < rawLines.length - 1 ? rawLines[k + 1].start : songEnd;
    let end = Math.max(start + 0.35, cur.end);
    if (nextStart > start + 0.35 && end > nextStart) end = nextStart;
    aligned.push({ start, end, text: cur.text });
  }
  return aligned;
}

async function runWhisperOnBlob(blob, langCode, progressTarget) {
  const { wrap, textEl, pctEl, fillEl } = progressTarget;
  setProgress(wrap, textEl, pctEl, fillEl, "브라우저 AI 엔진 준비 중...", 5);
  const { pipeline } = await loadTransformers();

  if (!asrPipeline) {
    const hasWebGpu = typeof navigator !== "undefined" && "gpu" in navigator;
    const device = hasWebGpu ? "webgpu" : "wasm";
    setProgress(wrap, textEl, pctEl, fillEl, `AI 자막 엔진 불러오는 중 (${device.toUpperCase()})...`, 10);
    asrPipeline = await pipeline("automatic-speech-recognition", WHISPER_MODEL, {
      device,
      dtype: device === "webgpu"
        ? { encoder_model: "q4f16", decoder_model_merged: "q4f16" }
        : { encoder_model: "q4", decoder_model_merged: "q4" },
      progress_callback: (p) => {
        if (p?.status === "progress" && typeof p.progress === "number") {
          setProgress(wrap, textEl, pctEl, fillEl, "AI 자막 엔진 불러오는 중...", 10 + p.progress * 0.6);
        }
      },
    });
  }

  setProgress(wrap, textEl, pctEl, fillEl, "오디오 변환 중...", 74);
  const audioData = await decodeTo16kMono(blob);

  setProgress(wrap, textEl, pctEl, fillEl, "AI가 자막을 추출하고 있습니다...", 82);
  const asrOpts = {
    task: "transcribe",
    return_timestamps: true,
    chunk_length_s: 30,
    stride_length_s: 5,
    condition_on_previous_text: false,
    repetition_penalty: 1.1,
    no_repeat_ngram_size: 4,
  };
  if (langCode && langCode !== "auto") {
    asrOpts.language = langCode;
  }
  const result = await asrPipeline(audioData, asrOpts);

  const rawChunks = Array.isArray(result?.chunks) ? result.chunks : [];
  let filteredCount = 0;
  const extracted = rawChunks
    .map((c, i) => {
      const text = collapseRepetition((c?.text || "").trim());
      const start = Number(c?.timestamp?.[0]) || 0;
      const nextStart = Number(rawChunks[i + 1]?.timestamp?.[0]);
      const end = Number(c?.timestamp?.[1]) || (Number.isFinite(nextStart) ? nextStart : start + 3);
      return { start, end: Math.max(start + 0.35, end), text };
    })
    .filter((c) => {
      if (!c.text) return false;
      if (KO_HALLUCINATION_RE.test(c.text)) {
        filteredCount += 1;
        return false;
      }
      return true;
    });

  lastRawWhisperCues = extracted;
  const pastedLyrics = (aiLyrics?.value || "").trim();
  const audioDur = audioData.length / 16000;
  if (pastedLyrics && extracted.length) {
    cues = alignLyricsToWhisperCues(pastedLyrics, extracted, audioDur);
    if (alignLyricsBtn) alignLyricsBtn.hidden = false;
    renderCues();
    setProgress(wrap, textEl, pctEl, fillEl, `완료! 붙여넣은 가사 ${cues.length}줄 자동 싱크 완료 (오타 0%)`, 100);
  } else {
    cues = extracted;
    if (alignLyricsBtn) alignLyricsBtn.hidden = !extracted.length;
    renderCues();
    const extra = filteredCount > 0 ? ` (환각 문구 ${filteredCount}건 자동 제거)` : "";
    setProgress(wrap, textEl, pctEl, fillEl, `완료! 총 ${cues.length}개 자막 추출${extra}`, 100);
  }
  trackEvent("voice_whisper_complete", { lang: langCode || "auto", cuesCount: cues.length });
}

alignLyricsBtn?.addEventListener("click", () => {
  const pasted = (aiLyrics?.value || "").trim();
  if (!lastRawWhisperCues.length) return;
  if (!pasted) {
    cues = lastRawWhisperCues.map((c) => ({ ...c }));
    renderCues();
    setProgress(aiProgressWrap, aiStatusText, aiProgressPct, aiProgressFill, `원본 AI 추출 자막 ${cues.length}개로 복원됨`, 100);
    return;
  }
  const dur = Number.isFinite(mainAudio.duration) ? mainAudio.duration : undefined;
  cues = alignLyricsToWhisperCues(pasted, lastRawWhisperCues, dur);
  renderCues();
  setProgress(aiProgressWrap, aiStatusText, aiProgressPct, aiProgressFill, `붙여넣은 가사 ${cues.length}줄 즉시 싱크 완료! (오타 0%)`, 100);
});

runAiBtn.addEventListener("click", async () => {
  if (!activeAudioBlob) return;
  runAiBtn.disabled = true;
  try {
    await runWhisperOnBlob(activeAudioBlob, aiLang.value, {
      wrap: aiProgressWrap,
      textEl: aiStatusText,
      pctEl: aiProgressPct,
      fillEl: aiProgressFill,
    });
  } catch (err) {
    setProgress(aiProgressWrap, aiStatusText, aiProgressPct, aiProgressFill, `오류: ${err?.message || err}`, 0);
  } finally {
    runAiBtn.disabled = false;
  }
});

retranscribeBtn.addEventListener("click", async () => {
  if (!activeAudioBlob) return;
  retranscribeBtn.disabled = true;
  try {
    const langMap = { ko: "korean", en: "english", ja: "japanese", "ko-en": "auto", es: "auto", fr: "auto", de: "auto" };
    await runWhisperOnBlob(activeAudioBlob, langMap[ttsLang.value] || "korean", {
      wrap: ttsProgressWrap,
      textEl: ttsStatusText,
      pctEl: ttsProgressPct,
      fillEl: ttsProgressFill,
    });
  } catch (err) {
    setProgress(ttsProgressWrap, ttsStatusText, ttsProgressPct, ttsProgressFill, `오류: ${err?.message || err}`, 0);
  } finally {
    retranscribeBtn.disabled = false;
  }
});

downloadWavBtn.addEventListener("click", () => {
  if (!activeAudioUrl) return;
  const a = document.createElement("a");
  a.href = activeAudioUrl;
  a.download = `${activeBaseName}.wav`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  trackEvent("voice_download_wav", {});
});

sendLyricBtn?.addEventListener("click", () => {
  if (!isEmbedded || !activeAudioBlob || !cues.length) return;
  trackEvent("voice_send_to_lyric", { cuesCount: cues.length });
  window.parent.postMessage(
    {
      type: "send-to-lyric",
      audioBlob: activeAudioBlob,
      audioName: `${activeBaseName}.wav`,
      srtText: buildSrtText(),
    },
    window.location.origin,
  );
});

copySrtBtn.addEventListener("click", async () => {
  if (!cues.length) return;
  await navigator.clipboard.writeText(buildSrtText());
  trackEvent("voice_copy_srt", { cuesCount: cues.length });
  const prev = copySrtBtn.textContent;
  copySrtBtn.textContent = "복사됨 ✓";
  setTimeout(() => { copySrtBtn.textContent = prev; }, 1600);
});

downloadSrtBtn.addEventListener("click", () => {
  if (!cues.length) return;
  const blob = new Blob([buildSrtText()], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${activeBaseName}.srt`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  trackEvent("voice_download_srt", { cuesCount: cues.length });
});
