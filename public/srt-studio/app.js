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
  ko: {
    voiceAccept: "음성 이용 조건과 모든 사용 제한에 동의합니다.",
    voiceTerms: "약관 전문",
    voiceRules: "미리듣기와 합성에는 Supertonic 3 이용 조건(제5조 및 부록 A)이 적용됩니다. AI 생성 음성임을 명시하고, 동의 없는 사칭이나 유해한 용도로 사용하지 마세요.",
    voiceRequired: "음성을 사용하려면 먼저 이용 조건에 동의해 주세요.",
    pageTitle: "무료 AI 성우 · SRT 자막 추출 & 가사 자동 싱크 | Zero Work Studio",
    brandTitle: "성우 · 자막 원스텝",
    statusLocal: "기기 내 100% 로컬 WebGPU 처리",
    ttsScriptLabel: "대본 입력 (줄바꿈마다 자막 1줄로 자동 분리)",
    exprLaugh: "+ 웃음", exprBreath: "+ 숨소리", exprSigh: "+ 한숨",
    ttsPlaceholder: "한 줄씩 입력하면 음성과 정확한 SRT 자막이 동시에 생성됩니다",
    ttsDefaultText: "안녕하세요, 제로 워크 스튜디오입니다.\n설치 없이 브라우저에서 바로 자연스러운 한국어 AI 성우를 만들 수 있습니다.\n음성 파일과 싱크가 딱 맞는 SRT 자막까지 한 번에 완성해 보세요.",
    ttsLangLabel: "언어", optLangKo: "한국어 (ko)", optLangKoEn: "한국어 + 영어 (혼합)",
    ttsVoiceLabel: "성우 목소리 (10종)",
    vF1: "여성 1 (F1 · 차분/표준)", vF2: "여성 2 (F2 · 밝음)", vF3: "여성 3 (F3 · 부드러움)", vF4: "여성 4 (F4 · 또렷함)", vF5: "여성 5 (F5 · 내레이션)",
    vM1: "남성 1 (M1 · 표준)", vM2: "남성 2 (M2 · 중저음)", vM3: "남성 3 (M3 · 활기참)", vM4: "남성 4 (M4 · 다큐/안정)", vM5: "남성 5 (M5 · 내레이션)",
    ttsStepsLabel: "품질 단계", step5: "빠름 (5 steps)", step10: "표준 추천 (10 steps)", step15: "고품질 (15 steps)",
    ttsSpeedLabel: "속도", runTtsBtn: "음성 + SRT 자막 한 번에 생성", ttsPrepStatus: "AI 성우 엔진 준비 중...",
    uploadFileTitle: "음원 또는 영상 선택 (MP3 · WAV · M4A · MP4)",
    uploadFileSub: "여기에 끌어놓거나 클릭해서 선택 · 서버 전송 없음",
    extractLangLabel: "추출 언어",
    aiLangKo: "한국어 · 한영 혼합 (추천)", aiLangEn: "영어 (English)", aiLangJa: "일본어 (Japanese)", aiLangZh: "중국어 (Chinese)", aiLangAuto: "자동 감지 (다국어)",
    lyricsPlaceholder: "인터넷에서 복사한 가사를 붙여넣으면 AI가 보컬 시간에 맞춰 오타 0%로 싱크합니다 (비워두면 자동 받아쓰기)",
    runAiBtn: "AI 자막 자동 추출 시작", aiPrepStatus: "AI 자막 엔진 준비 중...",
    retranscribeBtn: "AI로 자막 재추출",
    emptyState: "대본으로 음성 + SRT를 한 번에 생성하거나, 음원·영상을 올려 자막을 추출해 보세요",
    playCueTitle: "이 구간 재생",
    enginePrep: "브라우저 AI 엔진 준비 중...",
    ttsLoading: (dev) => dev ? `AI 성우 엔진 불러오는 중 (${dev})...` : "AI 성우 엔진 불러오는 중...",
    asrLoading: (dev) => dev ? `AI 자막 엔진 불러오는 중 (${dev})...` : "AI 자막 엔진 불러오는 중...",
    previewGen: (v) => `성우(${v}) 미리듣기 생성 중...`,
    previewPlay: (v) => `성우(${v}) 미리듣기 재생 중`,
    previewErr: (e) => `미리듣기 오류: ${e}`,
    needScript: "먼저 대본을 입력해 주세요",
    synthLine: (v, i, n) => `성우(${v}) 합성 중 (${i}/${n}줄)...`,
    ttsMeta: (v, n, dur, kb, el) => `성우 ${v} · ${n}줄 · ${dur}초 · ${kb} KB WAV (${el}초 생성)`,
    ttsDone: "음성 + SRT 자막 원스텝 생성 완료!",
    audioDecode: "오디오 변환 중...",
    asrRunning: "AI가 자막을 추출하고 있습니다...",
    lyricsAligned: (n) => `완료! 붙여넣은 가사 ${n}줄 자동 싱크 완료 (오타 0%)`,
    cuesDone: (n, f) => `완료! 총 ${n}개 자막 추출${f > 0 ? ` (환각 문구 ${f}건 자동 제거)` : ""}`,
    restoredRaw: (n) => `원본 AI 추출 자막 ${n}개로 복원됨`,
    realignedDone: (n) => `붙여넣은 가사 ${n}줄 즉시 싱크 완료! (오타 0%)`,
    errPrefix: (e) => `오류: ${e}`,
    copiedSrt: "복사됨 ✓",
    footerLinks: ["AI 사진 업스케일 · 누끼", "리릭 뮤직", "3D 입체 사진", "GIF · 동영상 변환", "3D 카메라 프롬프트", "3D 텍스트 · 로고", "개인정보처리방침"],
  },
  en: {
    voiceAccept: "I agree to the voice terms and all use restrictions.",
    voiceTerms: "Full terms",
    voiceRules: "Supertonic 3 Section 5 and Attachment A apply to previews and synthesis. Clearly disclose AI-generated audio. No impersonation without consent or harmful use.",
    voiceRequired: "Agree to the terms before previewing or generating audio.",
    pageTitle: "Free AI Voiceover, SRT Subtitle Extractor & Lyrics Sync | Zero Work Studio",
    brandTitle: "AI Voice & SRT",
    statusLocal: "100% Local In-Browser WebGPU",
    heroTitle: "AI Voice & SRT Subtitles in One Step",
    heroDesc: "Generate natural voiceovers with perfectly timed SRT subtitles in one click, or extract subtitles from any audio or video locally",
    tabTts: "AI Voice + SRT One-Step",
    tabUpload: "Extract SRT from Audio/Video",
    ttsScriptLabel: "Script Input (each line becomes 1 SRT subtitle)",
    exprLaugh: "+ Laugh", exprBreath: "+ Breath", exprSigh: "+ Sigh",
    ttsPlaceholder: "Enter one sentence per line to generate voice audio and exact SRT timestamps together",
    ttsDefaultText: "Welcome to Zero Work Studio.\nGenerate natural AI voiceovers directly inside your browser with zero installation.\nExport studio WAV audio and perfectly synced SRT subtitles in a single click.",
    ttsLangLabel: "Language", optLangKo: "Korean (ko)", optLangKoEn: "Korean + English (Mixed)",
    ttsVoiceLabel: "Voice Actor (10 Voices)",
    vF1: "Female 1 (F1 · Calm/Standard)", vF2: "Female 2 (F2 · Bright)", vF3: "Female 3 (F3 · Soft)", vF4: "Female 4 (F4 · Crisp)", vF5: "Female 5 (F5 · Narration)",
    vM1: "Male 1 (M1 · Standard)", vM2: "Male 2 (M2 · Deep)", vM3: "Male 3 (M3 · Energetic)", vM4: "Male 4 (M4 · Documentary)", vM5: "Male 5 (M5 · Narration)",
    ttsStepsLabel: "Quality Steps", step5: "Fast (5 steps)", step10: "Recommended (10 steps)", step15: "High Quality (15 steps)",
    ttsSpeedLabel: "Speed", runTtsBtn: "Generate Voice + SRT in One Click", ttsPrepStatus: "Preparing AI voice engine...",
    uploadFileTitle: "Choose Audio or Video (MP3 · WAV · M4A · MP4)",
    uploadFileSub: "Drag & drop or click to choose · Zero server upload",
    extractLangLabel: "Audio Language",
    aiLangKo: "Korean / KO-EN Mixed", aiLangEn: "English (Recommended)", aiLangJa: "Japanese", aiLangZh: "Chinese", aiLangAuto: "Auto-detect (Multilingual)",
    lyricsPlaceholder: "Optional: paste official lyrics here to snap timestamps with 0% typos (leave blank for automatic transcription)",
    runAiBtn: "Start AI Subtitle Extraction", aiPrepStatus: "Preparing AI subtitle engine...",
    retranscribeBtn: "Re-extract with AI",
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
    playCueTitle: "Play this line",
    enginePrep: "Preparing browser AI engine...",
    ttsLoading: (dev) => dev ? `Loading AI voice engine (${dev})...` : "Loading AI voice engine...",
    asrLoading: (dev) => dev ? `Loading AI subtitle engine (${dev})...` : "Loading AI subtitle engine...",
    previewGen: (v) => `Generating preview for ${v}...`,
    previewPlay: (v) => `Playing preview (${v})`,
    previewErr: (e) => `Preview error: ${e}`,
    needScript: "Please enter your script first",
    synthLine: (v, i, n) => `Synthesizing ${v} (${i}/${n} lines)...`,
    ttsMeta: (v, n, dur, kb, el) => `Voice ${v} · ${n} lines · ${dur}s · ${kb} KB WAV (${el}s)`,
    ttsDone: "Voice + SRT subtitles generated!",
    audioDecode: "Decoding audio...",
    asrRunning: "Extracting subtitles locally...",
    lyricsAligned: (n) => `Done! Auto-synced ${n} lyric lines (0% typos)`,
    cuesDone: (n, f) => `Done! Extracted ${n} subtitles${f > 0 ? ` (${f} silence artifacts filtered)` : ""}`,
    restoredRaw: (n) => `Restored ${n} raw AI subtitles`,
    realignedDone: (n) => `Synced ${n} pasted lyric lines! (0% typos)`,
    errPrefix: (e) => `Error: ${e}`,
    copiedSrt: "Copied ✓",
    footerLinks: ["AI Photo Upscale & Cutout", "Lyric Music", "3D Depth Photo", "GIF & Video Studio", "3D Camera Prompt", "3D Text & Logo", "Privacy Policy"],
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
    voiceAccept: "音声の利用条件とすべての利用制限に同意します。",
    voiceTerms: "規約全文",
    voiceRules: "試聴と音声合成には Supertonic 3 の第5条と付録Aが適用されます。AI生成音声であることを明示してください。同意のないなりすましや有害な利用は禁止です。",
    voiceRequired: "音声を利用するには、先に利用条件に同意してください。",
    pageTitle: "無料 AI音声・SRT字幕抽出 & 歌詞自動同期 | Zero Work Studio",
    brandTitle: "AI音声・字幕",
    statusLocal: "端末内100%ローカルWebGPU処理",
    heroTitle: "AI音声とSRT字幕をワンステップで作成",
    heroDesc: "台本からAI音声(WAV)と同期済みSRT字幕を同時に生成でき、手持ちの音源・動画からも字幕を自動抽出できます",
    tabTts: "AI音声 + 字幕ワンステップ",
    tabUpload: "音源・動画から字幕抽出",
    ttsScriptLabel: "台本入力（改行ごとに字幕1行へ自動分割）",
    exprLaugh: "+ 笑い", exprBreath: "+ 息継ぎ", exprSigh: "+ ため息",
    ttsPlaceholder: "1行ずつ入力するとAI音声と正確なSRT字幕が同時に生成されます",
    ttsDefaultText: "こんにちは、Zero Work Studioです。\nインストール不要でブラウザから自然なAIナレーション音声を作成できます。\n音声とぴったり同期したSRT字幕までワンステップで完成させましょう。",
    ttsLangLabel: "言語", optLangKo: "韓国語 (ko)", optLangKoEn: "韓国語 + 英語（混合）",
    ttsVoiceLabel: "声優ボイス（10種）",
    vF1: "女性 1（F1 · 落ち着き/標準）", vF2: "女性 2（F2 · 明るい）", vF3: "女性 3（F3 · 柔らかい）", vF4: "女性 4（F4 · クリア）", vF5: "女性 5（F5 · ナレーション）",
    vM1: "男性 1（M1 · 標準）", vM2: "男性 2（M2 · 中低音）", vM3: "男性 3（M3 · 活発）", vM4: "男性 4（M4 · ドキュメンタリー）", vM5: "男性 5（M5 · ナレーション）",
    ttsStepsLabel: "品質ステップ", step5: "高速 (5 steps)", step10: "標準おすすめ (10 steps)", step15: "高品質 (15 steps)",
    ttsSpeedLabel: "話速", runTtsBtn: "音声 + SRT字幕をまとめて生成", ttsPrepStatus: "AI音声エンジンを準備中...",
    uploadFileTitle: "音源・動画を選択 (MP3 · WAV · M4A · MP4)",
    uploadFileSub: "ドラッグ＆ドロップまたはクリックで選択 · サーバー送信なし",
    extractLangLabel: "抽出言語",
    aiLangKo: "韓国語・韓英混合", aiLangEn: "英語 (English)", aiLangJa: "日本語（おすすめ）", aiLangZh: "中国語 (Chinese)", aiLangAuto: "自動検出（多言語）",
    lyricsPlaceholder: "元の歌詞を貼り付けるとボーカル時間に合わせて誤字0%で同期します（空欄なら自動文字起こし）",
    runAiBtn: "AI字幕の自動抽出を開始", aiPrepStatus: "AI字幕エンジンを準備中...",
    retranscribeBtn: "AIで字幕を再抽出",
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
    playCueTitle: "この区間を再生",
    enginePrep: "ブラウザAIエンジンを準備中...",
    ttsLoading: (dev) => dev ? `AI音声エンジンを読み込み中 (${dev})...` : "AI音声エンジンを読み込み中...",
    asrLoading: (dev) => dev ? `AI字幕エンジンを読み込み中 (${dev})...` : "AI字幕エンジンを読み込み中...",
    previewGen: (v) => `ボイス(${v})の試聴を生成中...`,
    previewPlay: (v) => `ボイス(${v})を試聴再生中`,
    previewErr: (e) => `試聴エラー: ${e}`,
    needScript: "先に台本を入力してください",
    synthLine: (v, i, n) => `ボイス(${v})合成中 (${i}/${n}行)...`,
    ttsMeta: (v, n, dur, kb, el) => `ボイス ${v} · ${n}行 · ${dur}秒 · ${kb} KB WAV (${el}秒)`,
    ttsDone: "音声 + SRT字幕の生成が完了しました！",
    audioDecode: "オーディオ変換中...",
    asrRunning: "AIが字幕を抽出しています...",
    lyricsAligned: (n) => `完了！貼り付けた歌詞 ${n}行を自動同期しました（誤字0%）`,
    cuesDone: (n, f) => `完了！計 ${n}件の字幕を抽出${f > 0 ? `（無音ノイズ ${f}件自動除去）` : ""}`,
    restoredRaw: (n) => `元のAI抽出字幕 ${n}件に復元しました`,
    realignedDone: (n) => `貼り付けた歌詞 ${n}行を即座に同期しました！（誤字0%）`,
    errPrefix: (e) => `エラー: ${e}`,
    copiedSrt: "コピー済 ✓",
    footerLinks: ["AI写真高画質化・背景透過", "リリック動画", "3D立体写真", "GIF・動画変換", "3Dカメラプロンプト", "3Dテキスト・ロゴ", "プライバシーポリシー"],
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
    voiceAccept: "我同意语音使用条款及全部使用限制。",
    voiceTerms: "完整条款",
    voiceRules: "试听和语音合成适用 Supertonic 3 第5条及附件A。请明确标注音频由 AI 生成。禁止未经同意冒充他人或用于有害目的。",
    voiceRequired: "请先同意使用条款，再试听或生成语音。",
    pageTitle: "免费 AI 配音 · SRT 字幕提取与歌词自动对齐 | Zero Work Studio",
    brandTitle: "AI 配音 · 字幕",
    statusLocal: "设备端 100% 本地 WebGPU 处理",
    heroTitle: "AI 配音与 SRT 字幕一站式生成",
    heroDesc: "输入文案即可一键同时生成自然配音(WAV)与精准同步字幕(SRT)，也支持从本地音视频直接提取字幕",
    tabTts: "AI 配音 + 字幕一键生成",
    tabUpload: "从音视频提取字幕",
    ttsScriptLabel: "输入文案（每换行自动拆分为 1 条字幕）",
    exprLaugh: "+ 笑声", exprBreath: "+ 呼吸声", exprSigh: "+ 叹气",
    ttsPlaceholder: "按行输入文案，将同时生成自然配音与时间轴精准的 SRT 字幕",
    ttsDefaultText: "你好，欢迎来到 Zero Work Studio。\n无需安装任何软件，即可在浏览器中直接生成自然的 AI 配音。\n一键同时导出高清 WAV 音频与时间轴精准同步的 SRT 字幕。",
    ttsLangLabel: "配音语种", optLangKo: "韩语 (ko)", optLangKoEn: "韩语 + 英语（混合）",
    ttsVoiceLabel: "配音音色（10 种）",
    vF1: "女声 1（F1 · 沉稳/标准）", vF2: "女声 2（F2 · 明亮）", vF3: "女声 3（F3 · 柔和）", vF4: "女声 4（F4 · 清晰）", vF5: "女声 5（F5 · 旁白）",
    vM1: "男声 1（M1 · 标准）", vM2: "男声 2（M2 · 浑厚）", vM3: "男声 3（M3 · 活力）", vM4: "男声 4（M4 · 纪录片）", vM5: "男声 5（M5 · 旁白）",
    ttsStepsLabel: "音质步数", step5: "快速 (5 steps)", step10: "标准推荐 (10 steps)", step15: "高品质 (15 steps)",
    ttsSpeedLabel: "语速", runTtsBtn: "一键生成配音 + SRT 字幕", ttsPrepStatus: "正在准备 AI 配音引擎...",
    uploadFileTitle: "选择音频或视频 (MP3 · WAV · M4A · MP4)",
    uploadFileSub: "拖入此处或点击选择 · 不上传服务器",
    extractLangLabel: "识别语言",
    aiLangKo: "韩语 / 韩英混合", aiLangEn: "英语 (English)", aiLangJa: "日语 (Japanese)", aiLangZh: "中文（推荐）", aiLangAuto: "自动检测（多语种）",
    lyricsPlaceholder: "可选：粘贴原版歌词，AI 将按人声时间轴零错字对齐（留空则自动听写转字幕）",
    runAiBtn: "开始 AI 自动提取字幕", aiPrepStatus: "正在准备 AI 字幕引擎...",
    retranscribeBtn: "用 AI 重新提取字幕",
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
    playCueTitle: "播放此段",
    enginePrep: "正在准备浏览器 AI 引擎...",
    ttsLoading: (dev) => dev ? `正在加载 AI 配音引擎 (${dev})...` : "正在加载 AI 配音引擎...",
    asrLoading: (dev) => dev ? `正在加载 AI 字幕引擎 (${dev})...` : "正在加载 AI 字幕引擎...",
    previewGen: (v) => `正在生成音色(${v})试听...`,
    previewPlay: (v) => `正在试听音色(${v})`,
    previewErr: (e) => `试听出错: ${e}`,
    needScript: "请先输入配音文案",
    synthLine: (v, i, n) => `正在合成音色(${v}) (${i}/${n}行)...`,
    ttsMeta: (v, n, dur, kb, el) => `音色 ${v} · ${n}行 · ${dur}秒 · ${kb} KB WAV (${el}秒)`,
    ttsDone: "配音 + SRT 字幕一键生成完成！",
    audioDecode: "正在解码音频...",
    asrRunning: "AI 正在本地提取字幕...",
    lyricsAligned: (n) => `完成！已自动对齐 ${n} 行粘贴歌词（零错字）`,
    cuesDone: (n, f) => `完成！共提取 ${n} 条字幕${f > 0 ? `（已自动过滤 ${f} 条静音幻觉）` : ""}`,
    restoredRaw: (n) => `已恢复为 ${n} 条原始 AI 提取字幕`,
    realignedDone: (n) => `已立即对齐 ${n} 行粘贴歌词！（零错字）`,
    errPrefix: (e) => `错误: ${e}`,
    copiedSrt: "已复制 ✓",
    footerLinks: ["AI 图片放大与抠图", "歌词视频", "3D 景深照片", "GIF 与视频转换", "3D 运镜提示词", "3D 文字与标志", "隐私政策"],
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

const rawPageLang = new URLSearchParams(window.location.search).get("lang") || "ko";
const pageLang = VOICE_I18N[rawPageLang] ? rawPageLang : "ko";
const vDict = VOICE_I18N[pageLang] || VOICE_I18N.ko;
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
if (pageLang !== "ko" && VOICE_I18N[pageLang]) {
  document.documentElement.lang = pageLang === "zh" ? "zh-CN" : pageLang;
  const dict = VOICE_I18N[pageLang];
  if (dict.pageTitle) document.title = dict.pageTitle;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.dataset.i18n;
    if (dict[key]) el.textContent = dict[key];
  });
  if (ttsText) {
    if (dict.ttsPlaceholder) ttsText.placeholder = dict.ttsPlaceholder;
    if (ttsText.value.trim() === VOICE_I18N.ko.ttsDefaultText.trim() && dict.ttsDefaultText) {
      ttsText.textContent = dict.ttsDefaultText;
      ttsText.value = dict.ttsDefaultText;
    }
  }
  const ariaMap = {
    en: ["Input mode", "Insert voice expression tags", "Guide"],
    ja: ["入力モード", "感情表現タグを挿入", "ご案内"],
    zh: ["输入方式", "插入情绪表现标签", "使用说明"],
  }[pageLang];
  if (ariaMap) {
    document.querySelector(".source-tabs")?.setAttribute("aria-label", ariaMap[0]);
    document.querySelector(".expr-tags")?.setAttribute("aria-label", ariaMap[1]);
    document.querySelector(".guide-section")?.setAttribute("aria-label", ariaMap[2]);
  }
  if (aiLyrics && dict.lyricsPlaceholder) aiLyrics.placeholder = dict.lyricsPlaceholder;
  if ((pageLang === "en" || pageLang === "zh") && $("tts-lang")) $("tts-lang").value = "en";
  if (pageLang === "ja" && $("tts-lang")) $("tts-lang").value = "ja";
  if (pageLang === "en" && aiLang) aiLang.value = "english";
  if (pageLang === "ja" && aiLang) aiLang.value = "japanese";
  if (pageLang === "zh" && aiLang) aiLang.value = "chinese";
}
{
  const footerNav = $("footer-nav");
  if (footerNav && Array.isArray(vDict.footerLinks)) {
    const q = pageLang === "ko" ? "" : `?lang=${pageLang}`;
    const links = footerNav.querySelectorAll("a");
    links.forEach((a, idx) => {
      if (vDict.footerLinks[idx]) a.textContent = vDict.footerLinks[idx];
      const href = a.getAttribute("href") || "";
      if (href === "/") a.setAttribute("href", pageLang === "ko" ? "/" : `/${pageLang}`);
      else if (href.endsWith("/") && q) a.setAttribute("href", `${href}${q}`);
    });
  }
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
  const totalMs = Math.max(0, Math.round((Number.isFinite(sec) ? sec : 0) * 1000));
  const ms = totalMs % 1000;
  const totalSec = Math.floor(totalMs / 1000);
  const rem = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const m = totalMin % 60;
  const h = Math.floor(totalMin / 60);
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
    cueListEl.innerHTML = `<div class="empty-state">${vDict.emptyState}</div>`;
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
    jumpBtn.title = vDict.playCueTitle;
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
const MAX_PREVIEW_CACHE = 10;
const previewAudio = new Audio();

function cachePreviewUrl(key, url) {
  if (previewCache.size >= MAX_PREVIEW_CACHE) {
    const oldestKey = previewCache.keys().next().value;
    const oldestUrl = previewCache.get(oldestKey);
    if (oldestUrl && previewAudio.src !== oldestUrl) URL.revokeObjectURL(oldestUrl);
    previewCache.delete(oldestKey);
  }
  previewCache.set(key, url);
}

window.addEventListener("pagehide", () => {
  if (activeAudioUrl) URL.revokeObjectURL(activeAudioUrl);
  for (const url of previewCache.values()) URL.revokeObjectURL(url);
  previewCache.clear();
});

async function hasWorkingWebGpu() {
  try {
    return typeof navigator !== "undefined" && Boolean(navigator.gpu && (await navigator.gpu.requestAdapter()));
  } catch {
    return false;
  }
}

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

async function ensureTtsPipeline(signal) {
  if (ttsPipeline) return ttsPipeline;
  setProgress(ttsProgressWrap, ttsStatusText, ttsProgressPct, ttsProgressFill, vDict.enginePrep, 4);
  const { pipeline } = await loadTransformers();
  signal.throwIfAborted();
  const canWebGpu = await hasWorkingWebGpu();
  const devices = canWebGpu ? ["webgpu", "wasm"] : ["wasm"];
  let lastErr = null;
  for (const device of devices) {
    signal.throwIfAborted();
    try {
      setProgress(ttsProgressWrap, ttsStatusText, ttsProgressPct, ttsProgressFill, vDict.ttsLoading(device.toUpperCase()), 10);
      ttsPipeline = await pipeline("text-to-speech", SUPERTONIC_MODEL, {
        device,
        dtype: device === "webgpu" ? "fp16" : "fp32",
        progress_callback: (p) => {
          if (!signal.aborted && p?.status === "progress" && typeof p.progress === "number") {
            setProgress(ttsProgressWrap, ttsStatusText, ttsProgressPct, ttsProgressFill, vDict.ttsLoading(""), 10 + p.progress * 0.55);
          }
        },
      });
      return ttsPipeline;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("Failed to initialize TTS pipeline");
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

async function synthesizeLineAudio(pipe, line, langMode, voiceUrl, steps, speed, signal) {
  signal.throwIfAborted();
  const segs = langMode === "ko-en" ? splitKoEnSegments(line) : [{ lang: langMode, text: line }];
  let sampleRate = 44100;
  if (segs.length === 1) {
    const out = await pipe(`<${segs[0].lang}>${segs[0].text}</${segs[0].lang}>`, {
      speaker_embeddings: voiceUrl,
      num_inference_steps: steps,
      speed,
    });
    signal.throwIfAborted();
    sampleRate = out.sampling_rate || 44100;
    const arr = out.audio instanceof Float32Array ? out.audio : Float32Array.from(out.audio);
    return { audio: arr, sampleRate };
  }
  const pieces = [];
  for (let i = 0; i < segs.length; i += 1) {
    signal.throwIfAborted();
    const s = segs[i];
    const out = await pipe(`<${s.lang}>${s.text}</${s.lang}>`, {
      speaker_embeddings: voiceUrl,
      num_inference_steps: steps,
      speed,
    });
    signal.throwIfAborted();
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

// Only voice previews and synthesis require acceptance. Transcription stays independent.
const voiceTermsKey = "zws.supertonic3.openrail-2022-08-18.v1";
const voiceAgreement = $("voice-agreement");
const voiceError = $("voice-consent-error");
try { voiceAgreement.checked = localStorage.getItem(voiceTermsKey) === "accepted"; } catch {}
let voiceAccess = new AbortController();
function syncVoiceAccess() {
  voiceError.hidden = true;
  voiceAgreement.removeAttribute("aria-invalid");
  if (!voiceAgreement.checked) {
    voiceAccess.abort();
    stopVoicePreview();
    ttsProgressWrap.hidden = true;
  } else if (voiceAccess.signal.aborted) {
    voiceAccess = new AbortController();
  }
}
voiceAgreement.addEventListener("change", () => {
  syncVoiceAccess();
  try {
    if (voiceAgreement.checked) localStorage.setItem(voiceTermsKey, "accepted");
    else localStorage.removeItem(voiceTermsKey);
  } catch {}
});
window.addEventListener("storage", (event) => {
  if (event.key !== voiceTermsKey && event.key !== null) return;
  voiceAgreement.checked = event.newValue === "accepted";
  syncVoiceAccess();
});
function canUseVoice() {
  if (voiceAgreement.checked) return true;
  voiceError.hidden = false;
  voiceAgreement.setAttribute("aria-invalid", "true");
  voiceAgreement.focus();
  return false;
}

previewVoiceBtn?.addEventListener("click", async () => {
  if (!previewAudio.paused) {
    stopVoicePreview();
    return;
  }
  if (!canUseVoice()) return;
  const { signal } = voiceAccess;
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
    const pipe = await ensureTtsPipeline(signal);
    signal.throwIfAborted();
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
    setProgress(ttsProgressWrap, ttsStatusText, ttsProgressPct, ttsProgressFill, vDict.previewGen(voice), 78);
    const { audio: arr, sampleRate } = await synthesizeLineAudio(pipe, sampleText, lang, voiceUrl, 5, speed, signal);
    signal.throwIfAborted();
    const url = URL.createObjectURL(encodeWav(arr, sampleRate));
    cachePreviewUrl(cacheKey, url);
    previewAudio.src = url;
    setProgress(ttsProgressWrap, ttsStatusText, ttsProgressPct, ttsProgressFill, vDict.previewPlay(voice), 100);
    setPreviewBtnState("playing");
    await previewAudio.play();
  } catch (err) {
    setPreviewBtnState("idle");
    if (signal.aborted) return;
    setProgress(ttsProgressWrap, ttsStatusText, ttsProgressPct, ttsProgressFill, vDict.previewErr(err?.message || err), 0);
  } finally {
    previewVoiceBtn.disabled = false;
    runTtsBtn.disabled = false;
  }
});

// 1-STEP: Synthesize each script line with Supertonic 3 -> Stitch WAV + Exact 0%-typo SRT
runTtsBtn.addEventListener("click", async () => {
  if (!canUseVoice()) return;
  const { signal } = voiceAccess;
  stopVoicePreview();
  const lines = ttsText.value
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) {
    setProgress(ttsProgressWrap, ttsStatusText, ttsProgressPct, ttsProgressFill, vDict.needScript, 0);
    return;
  }

  runTtsBtn.disabled = true;
  if (previewVoiceBtn) previewVoiceBtn.disabled = true;
  const t0 = performance.now();
  try {
    await ensureTtsPipeline(signal);
    signal.throwIfAborted();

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
        vDict.synthLine(voice, i + 1, lines.length),
        68 + (i / lines.length) * 30,
      );
      signal.throwIfAborted();
      const { audio: arr, sampleRate: sr } = await synthesizeLineAudio(ttsPipeline, line, lang, voiceUrl, steps, speed, signal);
      signal.throwIfAborted();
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
      vDict.ttsMeta(voice, lines.length, cursorSec.toFixed(1), kb, elapsed),
      true,
    );
    setProgress(ttsProgressWrap, ttsStatusText, ttsProgressPct, ttsProgressFill, vDict.ttsDone, 100);
    trackEvent("voice_tts_complete", { voice, lang, lines: lines.length });
    mainAudio.play().catch(() => {});
  } catch (err) {
    if (signal.aborted) return;
    setProgress(ttsProgressWrap, ttsStatusText, ttsProgressPct, ttsProgressFill, vDict.errPrefix(err?.message || err), 0);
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
    .replace(/[^\p{L}\p{N}]/gu, "");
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
  if (A === 0 || (A + 1) * (B + 1) > 4_000_000) {
    // Fallback for very long scripts to prevent DP array OOM
    const spanStart = whisperCues[0]?.start || 0;
    const spanEnd = Math.max(
      spanStart + 1,
      Number.isFinite(totalDurationSec) ? totalDurationSec : whisperCues[whisperCues.length - 1]?.end || spanStart + lines.length * 2,
    );
    const totalNorm = lineRanges.reduce((acc, r) => acc + r.normLen, 0) || lines.length;
    let cursor = spanStart;
    return lineRanges.map((r) => {
      const share = ((spanEnd - spanStart) * r.normLen) / totalNorm;
      const start = cursor;
      const end = Math.min(spanEnd, start + Math.max(0.35, share));
      cursor = end;
      return { start, end, text: r.line };
    });
  }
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
  setProgress(wrap, textEl, pctEl, fillEl, vDict.enginePrep, 5);
  const { pipeline } = await loadTransformers();

  if (!asrPipeline) {
    const canWebGpu = await hasWorkingWebGpu();
    const devices = canWebGpu ? ["webgpu", "wasm"] : ["wasm"];
    let lastErr = null;
    for (const device of devices) {
      try {
        setProgress(wrap, textEl, pctEl, fillEl, vDict.asrLoading(device.toUpperCase()), 10);
        asrPipeline = await pipeline("automatic-speech-recognition", WHISPER_MODEL, {
          device,
          dtype: device === "webgpu"
            ? { encoder_model: "q4f16", decoder_model_merged: "q4f16" }
            : { encoder_model: "q4", decoder_model_merged: "q4" },
          progress_callback: (p) => {
            if (p?.status === "progress" && typeof p.progress === "number") {
              setProgress(wrap, textEl, pctEl, fillEl, vDict.asrLoading(""), 10 + p.progress * 0.6);
            }
          },
        });
        break;
      } catch (err) {
        lastErr = err;
      }
    }
    if (!asrPipeline) throw lastErr || new Error("Failed to initialize Whisper pipeline");
  }

  setProgress(wrap, textEl, pctEl, fillEl, vDict.audioDecode, 74);
  const audioData = await decodeTo16kMono(blob);

  setProgress(wrap, textEl, pctEl, fillEl, vDict.asrRunning, 82);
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
    setProgress(wrap, textEl, pctEl, fillEl, vDict.lyricsAligned(cues.length), 100);
  } else {
    cues = extracted;
    if (alignLyricsBtn) alignLyricsBtn.hidden = !extracted.length;
    renderCues();
    setProgress(wrap, textEl, pctEl, fillEl, vDict.cuesDone(cues.length, filteredCount), 100);
  }
  trackEvent("voice_whisper_complete", { lang: langCode || "auto", cuesCount: cues.length });
}

alignLyricsBtn?.addEventListener("click", () => {
  const pasted = (aiLyrics?.value || "").trim();
  if (!lastRawWhisperCues.length) return;
  if (!pasted) {
    cues = lastRawWhisperCues.map((c) => ({ ...c }));
    renderCues();
    setProgress(aiProgressWrap, aiStatusText, aiProgressPct, aiProgressFill, vDict.restoredRaw(cues.length), 100);
    return;
  }
  const dur = Number.isFinite(mainAudio.duration) ? mainAudio.duration : undefined;
  cues = alignLyricsToWhisperCues(pasted, lastRawWhisperCues, dur);
  renderCues();
  setProgress(aiProgressWrap, aiStatusText, aiProgressPct, aiProgressFill, vDict.realignedDone(cues.length), 100);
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
    setProgress(aiProgressWrap, aiStatusText, aiProgressPct, aiProgressFill, vDict.errPrefix(err?.message || err), 0);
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
    setProgress(ttsProgressWrap, ttsStatusText, ttsProgressPct, ttsProgressFill, vDict.errPrefix(err?.message || err), 0);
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
  const srt = buildSrtText();
  let copied = false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(srt);
      copied = true;
    }
  } catch {
    // Fall through to legacy textarea copy.
  }
  if (!copied) {
    const ta = document.createElement("textarea");
    ta.value = srt;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;opacity:0;pointer-events:none;";
    document.body.appendChild(ta);
    ta.select();
    try { copied = document.execCommand("copy"); } catch {}
    ta.remove();
  }
  if (!copied) return;
  trackEvent("voice_copy_srt", { cuesCount: cues.length });
  const prev = copySrtBtn.textContent;
  copySrtBtn.textContent = vDict.copiedSrt;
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
