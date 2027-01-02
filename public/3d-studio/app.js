import * as THREE from "three";
import { check, download, bindProjects, encodeAsset, decodeAsset } from "../js/studio-project.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { SVGLoader } from "three/addons/loaders/SVGLoader.js";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { Reflector } from "three/addons/objects/Reflector.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import opentype from "https://cdn.jsdelivr.net/npm/opentype.js@1.3.4/dist/opentype.module.js";

const $ = (id) => document.getElementById(id);

function trackEvent(eventName, props = {}) {
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: "zws-track", event: eventName, props }, window.location.origin);
    } else if (typeof window.umami?.track === "function") {
      window.umami.track(eventName, props);
    }
  } catch {
    // Never let analytics break export flows.
  }
}

const FONT_URLS = {
  blackhan: "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/blackhansans/BlackHanSans-Regular.ttf",
  jua: "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/jua/Jua-Regular.ttf",
  dohyeon: "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/dohyeon/DoHyeon-Regular.ttf",
};

const ICON_SVGS = {
  sparkle: `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><path d="M60 4 C64 40 80 56 116 60 C80 64 64 80 60 116 C56 80 40 64 4 60 C40 56 56 40 60 4 Z"/></svg>`,
  question: `<svg viewBox="0 0 120 144" xmlns="http://www.w3.org/2000/svg"><path d="M22 46 C22 20 40 6 64 6 C90 6 106 20 106 42 C106 58 96 68 81 76 C73 80 70 84 70 90 C70 95 66 98 60 98 C54 98 50 95 50 90 L50 84 C50 72 56 64 69 58 C79 53 84 48 84 41 C84 31 76 24 63 24 C50 24 44 32 44 46 C44 52 40 56 33 56 C26 56 22 52 22 46 Z"/><path d="M60 112 A13 13 0 1 1 59.9 112 Z"/></svg>`,
  exclamation: `<svg viewBox="0 0 100 144" xmlns="http://www.w3.org/2000/svg"><path d="M34 10 C34 6 40 4 50 4 C60 4 66 6 66 10 L61 86 C60.5 92 56 96 50 96 C44 96 39.5 92 39 86 Z"/><path d="M50 110 A14 14 0 1 1 49.9 110 Z"/></svg>`,
  swoosh: `<svg viewBox="0 0 140 90" xmlns="http://www.w3.org/2000/svg"><path d="M32 22 C16 38 10 56 18 68 C25 79 44 79 70 67 L132 34 L54 54 C39 58 29 54 28 45 C27 38 30 30 36 22 Z"/></svg>`,
  diamond: `<svg viewBox="0 0 120 110" xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" d="M28 10 H92 L114 40 L60 102 L6 40 Z M34 22 L20 38 H44 Z M50 22 L42 38 H78 L70 22 Z M86 22 L76 38 H100 Z M22 46 L52 84 L42 46 Z M50 46 L60 88 L70 46 Z M78 46 L68 84 L98 46 Z"/></svg>`,
  play: `<svg viewBox="0 0 128 96" xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" d="M26 4 H102 C116 4 124 12 124 26 V70 C124 84 116 92 102 92 H26 C12 92 4 84 4 70 V26 C4 12 12 4 26 4 Z M48 26 V70 L88 48 Z"/></svg>`,
};

const MATERIALS = {
  gold: { front: "#ffd447", side: "#c87d00", metalness: 0.94, roughness: 0.16, clearcoat: 0.4, transmission: 0, emissive: "#000000", emissiveIntensity: 0, iridescence: 0, dispersion: 0, envMapIntensity: 1.25 },
  chrome: { front: "#f4f7fb", side: "#9aa5b5", metalness: 1.0, roughness: 0.08, clearcoat: 0.6, transmission: 0, emissive: "#000000", emissiveIntensity: 0, iridescence: 0, dispersion: 0, envMapIntensity: 1.4 },
  liquid: { front: "#ffffff", side: "#c6d4e8", metalness: 1.0, roughness: 0.025, clearcoat: 1.0, transmission: 0, emissive: "#000000", emissiveIntensity: 0, iridescence: 0.42, iridescenceIOR: 1.8, iridescenceRange: [120, 420], dispersion: 0, envMapIntensity: 2.2 },
  holo: { front: "#eef6ff", side: "#b8c7ff", metalness: 0.92, roughness: 0.06, clearcoat: 1.0, transmission: 0, emissive: "#1b1440", emissiveIntensity: 0.14, iridescence: 1.0, iridescenceIOR: 1.65, iridescenceRange: [180, 680], dispersion: 0, envMapIntensity: 1.95 },
  prism: { front: "#e6faff", side: "#74d8ff", metalness: 0.02, roughness: 0.02, clearcoat: 1.0, transmission: 0.94, ior: 1.72, thickness: 2.2, dispersion: 2.8, attenuationColor: "#7de6ff", attenuationDistance: 1.8, iridescence: 0.55, iridescenceIOR: 1.5, iridescenceRange: [160, 520], emissive: "#000000", emissiveIntensity: 0, envMapIntensity: 1.85 },
  neontube: { front: "#ff2e93", side: "#00d8ff", metalness: 0.22, roughness: 0.12, clearcoat: 1.0, transmission: 0, emissive: "#ff2478", emissiveIntensity: 0.58, followColorEmissive: true, iridescence: 0.22, iridescenceIOR: 1.5, iridescenceRange: [180, 520], dispersion: 0, envMapIntensity: 1.15 },
  lime: { front: "#e2f855", side: "#6d8c00", metalness: 0.18, roughness: 0.18, clearcoat: 1.0, transmission: 0, emissive: "#b8e600", emissiveIntensity: 0.22, iridescence: 0, dispersion: 0, envMapIntensity: 1.2 },
  clay: { front: "#ff5c8a", side: "#c9184a", metalness: 0.04, roughness: 0.28, clearcoat: 0.9, transmission: 0, emissive: "#000000", emissiveIntensity: 0, iridescence: 0, dispersion: 0, envMapIntensity: 1.0 },
  glass: { front: "#bdf0ff", side: "#5ec8f2", metalness: 0.04, roughness: 0.04, clearcoat: 1.0, transmission: 0.88, ior: 1.54, thickness: 1.5, dispersion: 1.4, attenuationColor: "#8be4ff", attenuationDistance: 2.4, iridescence: 0.2, iridescenceIOR: 1.4, iridescenceRange: [140, 420], emissive: "#000000", emissiveIntensity: 0, envMapIntensity: 1.6 },
  neon: { front: "#c77dff", side: "#5a189a", metalness: 0.82, roughness: 0.16, clearcoat: 0.8, transmission: 0, emissive: "#7b2cbf", emissiveIntensity: 0.25, iridescence: 0.35, iridescenceIOR: 1.5, iridescenceRange: [200, 560], dispersion: 0, envMapIntensity: 1.45 },
};

const STUDIO_I18N = {
  ko: {
    pageTitle: "무료 3D 텍스트 · 로고 PNG 메이커 | Zero Work Studio",
    brandTitle: "3D 텍스트 · 로고",
    statusLocal: "기기 내 100% 로컬 WebGL 처리",
    size2k: "2K 정사각 (2048)", sizeFhd: "FHD 가로 (1920×1080)", size4k: "4K 초고화질 (3840×2160)",
    fontLoading: "한글 3D 폰트 불러오는 중...",
    textPlaceholder: "여기에 문구를 입력하세요",
    fontBlackhan: "검은고딕 (썸네일 임팩트)", fontJua: "주아체 (둥근 3D · 젤리)", fontDohyeon: "도현체 (깔끔 타이틀)",
    matGold: "골드", matChrome: "크롬", matLiquid: "액체 크롬", matHolo: "홀로그램", matPrism: "크리스탈 굴절",
    matNeontube: "네온 튜브", matLime: "네온 라임", matClay: "젤리/클레이", matGlass: "유리 글래스", matNeon: "퍼플 메탈",
    renderErr: (e) => `렌더링 오류: ${e}`,
    customFontOpt: (n) => `내 폰트 (${n})`,
    fontErr: (e) => `폰트 오류: ${e}`,
    imgTracing: "이미지 윤곽을 3D로 변환 중...",
    imgTraceDone: "3D 입체 변환 완료 · 미리보기에서 바로 돌려보세요",
    imgTraceErr: (e) => `변환 실패: ${e}`,
    noVideoRec: "이 브라우저는 영상 녹화를 지원하지 않습니다 (최신 Chrome/Edge 권장)",
    videoRendering: (p) => `회전 영상 렌더링 중... ${p}%`,
    videoEncoding: (p) => `회전 영상 초고속 인코딩 중... ${p}%`,
    savingPct: (p) => `저장 중 ${p}%`,
    videoErr: (e) => `영상 저장 오류: ${e}`,
    footerLinks: ["AI 사진 업스케일 · 누끼", "3D 입체 사진", "GIF · 동영상 변환", "3D 카메라 프롬프트", "AI 성우 · 자막", "리릭 뮤직", "개인정보처리방침"],
  },
  en: {
    pageTitle: "Free 3D Text & Logo Transparent PNG Maker | Zero Work Studio",
    brandTitle: "3D Text & Logo",
    statusLocal: "100% Local In-Browser WebGL",
    size2k: "2K Square (2048)", sizeFhd: "FHD 16:9 (1920×1080)", size4k: "4K Ultra HD (3840×2160)",
    fontLoading: "Loading 3D display font...",
    textPlaceholder: "Type your 3D text here",
    fontBlackhan: "Black Han Sans (Bold Impact)", fontJua: "Jua Rounded (3D / Jelly)", fontDohyeon: "Do Hyeon (Clean Title)",
    matGold: "Gold", matChrome: "Chrome", matLiquid: "Liquid Chrome", matHolo: "Hologram", matPrism: "Crystal Prism",
    matNeontube: "Neon Tube", matLime: "Neon Lime", matClay: "Jelly / Clay", matGlass: "Clear Glass", matNeon: "Purple Metal",
    renderErr: (e) => `Render error: ${e}`,
    customFontOpt: (n) => `Custom (${n})`,
    fontErr: (e) => `Font error: ${e}`,
    imgTracing: "Tracing logo contour into 3D...",
    imgTraceDone: "3D conversion complete · Drag to rotate",
    imgTraceErr: (e) => `Conversion failed: ${e}`,
    noVideoRec: "Video recording is not supported in this browser (use Chrome/Edge)",
    videoRendering: (p) => `Rendering 3D video... ${p}%`,
    videoEncoding: (p) => `Fast-encoding 3D video... ${p}%`,
    savingPct: (p) => `Saving ${p}%`,
    videoErr: (e) => `Video export error: ${e}`,
    footerLinks: ["AI Photo Upscale & Cutout", "3D Depth Photo", "GIF & Video Studio", "3D Camera Prompt", "AI Voice & SRT", "Lyric Music", "Privacy Policy"],
    heroTitle: "3D Text & Logo Transparent PNG Right in Your Browser",
    heroDesc: "Turn text or SVG logos into 3D gold, chrome, glass, or clay objects and export crisp transparent PNGs up to 4K locally",
    bgChecker: "Transparent", bgDark: "Dark", bgLight: "Light", dlPng: "Save PNG ↓",
    videoLabel: "Video Export", dlVideo: "Save Video ↓",
    motStatic: "Static (Current)", motSpin360: "360° Turntable", motSwing: "Swing (±25°)", motFloat: "Float",
    dur3: "3s", dur4: "4s", dur6: "6s",
    vbgTransparent: "Transparent (WebM)", vbgDark: "Dark (MP4/WebM)", vbgGreen: "Green Screen", vbgLight: "Light", seamlessLoop: "Seamless Loop",
    icSparkle: "✦ Sparkle", icQuestion: "❓ Question", icExclamation: "❗ Exclaim", icSwoosh: "✔ Swoosh", icDiamond: "◆ Diamond", icPlay: "▶ Creator",
    dragHint: "Left-drag: Rotate · Right-drag: Pan · Scroll: Zoom",
    dragHintTouch: "1 finger: Rotate · 2 fingers: Zoom/Pan",
    camFront: "Front", camHero: "Hero Angle", camLeft: "Left 30°", camRight: "Right 30°", camTop: "Top", camPan: "✋ Pan Mode", camSpin: "Auto Spin", camSweep: "✨ Light Sweep", camBloom: "✦ Neon Bloom", camWetStage: "🌊 Wet Floor",
    modeText: "3D Text", modeSvg: "Logo · Image", textLabel: "3D Text (multi-line supported)",
    fontLabel: "Font", customFont: "+ Custom Font", iconLabel: "Built-in Icons",
    svgUploadTitle: "Upload Logo Image (PNG · JPG · SVG)", svgUploadSub: "Click or drop to auto-extrude in 3D",
    matLabel: "3D Material Presets", frontColor: "Front Color", sideColor: "Side Color", randomColor: "🎲 Random",
    depthLabel: "Depth", bevelLabel: "Bevel", lightLabel: "Light Angle", roughLabel: "Roughness",
    sweepWidthLabel: "Sweep Width", sweepSpeedLabel: "Sweep Speed", sweepAngleLabel: "Sweep Angle",
    archLabel: "Arch Curve", waveLabel: "Wave Curve",
    aboutHeading: "What is 3D Text & Logo Studio?",
    aboutLead: "Create 3D typography and transparent 4K logo PNGs for YouTube thumbnails and blogs right in your browser with zero install",
    card1Title: "3D Typography + Custom Fonts", card1Badge: "4K Transparent",
    card1Desc: "Includes bold thumbnail fonts and supports uploading your own TTF/OTF fonts with gold, chrome, glass, and clay materials",
    card1K1: "Engine", card1V1: "Real-time browser WebGL", card1K2: "Export", card1V2: "Transparent PNG (up to 4K)",
    card2Title: "PNG · JPG · SVG Logo 3D & Video Export", card2Badge: "Free unlimited",
    card2Desc: "Use built-in 3D icons (sparkle, question, exclaim, swoosh, diamond, creator) or drop your own PNG/JPG/SVG logo to export 3D badges, light sweep, and spin videos",
    card2K1: "Privacy", card2V1: "Rendered locally (no upload)", card2K2: "Commercial use", card2V2: "Free to use outputs",
    specHeading: "System Requirements (Minimum · Recommended)", specBadge: "No dedicated GPU required · WebGL 2.0",
    specMinTitle: "Minimum (FHD / 2K Export)", specRecTitle: "Recommended (4K · Glass · 60fps)",
    specOs: "OS", specGpu: "Graphics", specRam: "Memory", specBrowser: "Browser",
    specMinOs: "Windows 10 / macOS 12 / iOS 15 / Android 10+", specMinCpu: "Intel Core i3 (6th gen+) / AMD Ryzen 3+",
    specMinGpu: "Integrated GPU (Intel UHD 620 / Radeon Vega 3+)", specMinRam: "4 GB RAM",
    specMinBrowser: "Chrome / Edge / Safari / Firefox (WebGL 2.0)",
    specRecOs: "Windows 11 / macOS 14 / iOS 17 / Android 13+", specRecCpu: "Intel Core i5 (10th gen+) / AMD Ryzen 5 / Apple M1+",
    specRecGpu: "Intel Iris Xe / NVIDIA GTX 1050 / RTX 2060 / Apple M1 GPU+", specRecRam: "8 GB RAM (16 GB for 4K multitasking)",
    specRecBrowser: "Latest Chrome / Edge / Safari (hardware acceleration on)",
  },
  ja: {
    pageTitle: "無料 3Dテキスト・ロゴ透過PNGメーカー | Zero Work Studio",
    brandTitle: "3Dテキスト・ロゴ",
    statusLocal: "端末内100%ローカルWebGL処理",
    size2k: "2K 正方形 (2048)", sizeFhd: "FHD 横長 (1920×1080)", size4k: "4K 超高画質 (3840×2160)",
    fontLoading: "3Dフォントを読み込み中...",
    textPlaceholder: "ここに文字を入力してください",
    fontBlackhan: "Black Han（極太インパクト）", fontJua: "Jua（丸ゴシック・ジェリー）", fontDohyeon: "Do Hyeon（クリーン見出し）",
    matGold: "ゴールド", matChrome: "クローム", matLiquid: "液体クローム", matHolo: "ホログラム", matPrism: "クリスタル屈折",
    matNeontube: "ネオンチューブ", matLime: "ネオンライム", matClay: "ジェリー/クレイ", matGlass: "クリアガラス", matNeon: "パープルメタル",
    renderErr: (e) => `レンダリングエラー: ${e}`,
    customFontOpt: (n) => `自分のフォント (${n})`,
    fontErr: (e) => `フォントエラー: ${e}`,
    imgTracing: "画像の輪郭を3Dに変換中...",
    imgTraceDone: "3D立体変換が完了しました · ドラッグで回転できます",
    imgTraceErr: (e) => `変換エラー: ${e}`,
    noVideoRec: "このブラウザは動画保存に対応していません（Chrome/Edge推奨）",
    videoRendering: (p) => `回転動画をレンダリング中... ${p}%`,
    videoEncoding: (p) => `回転動画を高速エンコード中... ${p}%`,
    savingPct: (p) => `保存中 ${p}%`,
    videoErr: (e) => `動画保存エラー: ${e}`,
    footerLinks: ["AI写真高画質化・背景透過", "3D立体写真", "GIF・動画変換", "3Dカメラプロンプト", "AI音声・字幕", "リリック動画", "プライバシーポリシー"],
    heroTitle: "3Dテキスト・ロゴをブラウザで手軽に",
    heroDesc: "文字やSVGロゴをゴールド・クローム・ガラス・クレイ質感の3D立体に変換し、透過高画質PNGで即保存できます",
    bgChecker: "透過背景", bgDark: "ダーク", bgLight: "ライト", dlPng: "透過PNG保存 ↓",
    videoLabel: "動画保存", dlVideo: "動画を保存 ↓",
    motStatic: "静止（現在の画面）", motSpin360: "360° ターンテーブル", motSwing: "左右スイング (±25°)", motFloat: "浮遊",
    dur3: "3秒", dur4: "4秒", dur6: "6秒",
    vbgTransparent: "透過背景 (WebM)", vbgDark: "ダーク背景 (MP4/WebM)", vbgGreen: "グリーンバック", vbgLight: "ライト背景", seamlessLoop: "シームレスループ",
    icSparkle: "✦ スパークル", icQuestion: "❓ はてな", icExclamation: "❗ びっくり", icSwoosh: "✔ チェック", icDiamond: "◆ ダイヤ", icPlay: "▶ 再生",
    dragHint: "左ドラッグ：回転 · 右ドラッグ：移動 · ホイール：拡大縮小",
    dragHintTouch: "1本指：回転 · 2本指：拡大/移動",
    camFront: "正面", camHero: "サムネ角度", camLeft: "左30°", camRight: "右30°", camTop: "上から", camPan: "✋ 移動モード", camSpin: "自動回転", camSweep: "✨ 光スウィープ", camBloom: "✦ ネオングロー", camWetStage: "🌊 濡れた床反射",
    modeText: "3Dテキスト", modeSvg: "ロゴ・画像", textLabel: "3Dテキスト（改行対応）",
    fontLabel: "フォント", customFont: "+ 自分のフォント", iconLabel: "プリセットアイコン",
    svgUploadTitle: "ロゴ画像をアップロード (PNG · JPG · SVG)", svgUploadSub: "クリックまたはドロップで自動3D立体化",
    matLabel: "3D質感プリセット", frontColor: "前面カラー", sideColor: "側面カラー", randomColor: "🎲 ランダム",
    depthLabel: "厚み", bevelLabel: "角の丸み", lightLabel: "ライト角度", roughLabel: "光沢・粗さ",
    sweepWidthLabel: "スウィープ幅", sweepSpeedLabel: "スウィープ速度", sweepAngleLabel: "スウィープ角度",
    archLabel: "アーチ曲げ", waveLabel: "ウェーブ",
    aboutHeading: "3Dテキスト・ロゴスタジオとは？",
    aboutLead: "Blender不要でブラウザだけでYouTubeサムネイルやブログ用の3D透過PNGを作成できる無料ツールです",
    card1Title: "3D文字＋カスタムフォント対応", card1Badge: "4K透過PNG",
    card1Desc: "サムネイル向けの太字フォントを内蔵し、手持ちのTTF・OTFフォントもそのまま3D化できます",
    card1K1: "処理方式", card1V1: "ブラウザリアルタイムWebGL", card1K2: "保存形式", card1V2: "透過PNG（最大4K）",
    card2Title: "PNG・JPG・SVGロゴ3D変換＆動画保存", card2Badge: "無料・無制限",
    card2Desc: "内蔵アイコンや自作のPNG・JPG・SVGロゴを3D立体バッジや光スウィープ・回転動画に変換してすぐ活用できます",
    card2K1: "プライバシー", card2V1: "端末内レンダリング（送信なし）", card2K2: "商用利用", card2V2: "出力画像は自由に利用可",
    specHeading: "システム要件（最小・推奨スペック）", specBadge: "外付けGPU不要 · WebGL 2.0",
    specMinTitle: "最小スペック（FHD・2K保存）", specRecTitle: "推奨スペック（4K・ガラス質感・60fps）",
    specOs: "OS", specGpu: "グラフィック", specRam: "メモリ", specBrowser: "ブラウザ",
    specMinOs: "Windows 10 / macOS 12 / iOS 15 / Android 10以上", specMinCpu: "Intel Core i3 (第6世代+) / AMD Ryzen 3以上",
    specMinGpu: "内蔵GPU (Intel UHD 620 / Radeon Vega 3以上)", specMinRam: "4 GB RAM以上",
    specMinBrowser: "Chrome / Edge / Safari / Firefox (WebGL 2.0)",
    specRecOs: "Windows 11 / macOS 14 / iOS 17 / Android 13以上", specRecCpu: "Intel Core i5 (第10世代+) / AMD Ryzen 5 / Apple M1以上",
    specRecGpu: "Intel Iris Xe / NVIDIA GTX 1050 / RTX 2060 / Apple M1 GPU以上", specRecRam: "8 GB RAM以上（4K作業時は16 GB推奨）",
    specRecBrowser: "最新Chrome / Edge / Safari（ハードウェアアクセラレーション有効）",
  },
  zh: {
    pageTitle: "免费 3D 立体文字与透明 PNG 标志生成器 | Zero Work Studio",
    brandTitle: "3D 文字 · 标志",
    statusLocal: "设备端 100% 本地 WebGL 渲染",
    size2k: "2K 正方形 (2048)", sizeFhd: "FHD 横屏 (1920×1080)", size4k: "4K 超清 (3840×2160)",
    fontLoading: "正在加载 3D 字体...",
    textPlaceholder: "在此输入 3D 文字",
    fontBlackhan: "Black Han（封面粗黑）", fontJua: "Jua（圆润立体·果冻）", fontDohyeon: "Do Hyeon（利落标题）",
    matGold: "黄金", matChrome: "镀铬", matLiquid: "液态铬", matHolo: "全息镭射", matPrism: "水晶折射",
    matNeontube: "霓虹灯管", matLime: "荧光青柠", matClay: "果冻/黏土", matGlass: "通透玻璃", matNeon: "暗紫金属",
    renderErr: (e) => `渲染错误: ${e}`,
    customFontOpt: (n) => `本地字体 (${n})`,
    fontErr: (e) => `字体错误: ${e}`,
    imgTracing: "正在将图片轮廓转换为 3D...",
    imgTraceDone: "3D 立体转换完成 · 可直接在画面中拖拽旋转",
    imgTraceErr: (e) => `转换失败: ${e}`,
    noVideoRec: "当前浏览器不支持视频导出（推荐使用最新版 Chrome/Edge）",
    videoRendering: (p) => `正在渲染旋转视频... ${p}%`,
    videoEncoding: (p) => `正在高速编码旋转视频... ${p}%`,
    savingPct: (p) => `保存中 ${p}%`,
    videoErr: (e) => `视频导出错误: ${e}`,
    footerLinks: ["AI 图片放大与抠图", "3D 景深照片", "GIF 与视频转换", "3D 运镜提示词", "AI 配音与字幕", "歌词视频", "隐私政策"],
    heroTitle: "在浏览器中直接生成 3D 立体文字与透明 PNG 标志",
    heroDesc: "将文字或 SVG 标志转换为金属、镀铬、玻璃或软糖 3D 质感，一键导出高达 4K 的透明背景 PNG",
    bgChecker: "透明网格", bgDark: "深色背景", bgLight: "浅色背景", dlPng: "保存透明 PNG ↓",
    videoLabel: "视频导出", dlVideo: "保存视频 ↓",
    motStatic: "静止（当前画面）", motSpin360: "360° 旋转台", motSwing: "左右摇摆 (±25°)", motFloat: "悬浮",
    dur3: "3秒", dur4: "4秒", dur6: "6秒",
    vbgTransparent: "透明背景 (WebM)", vbgDark: "深色背景 (MP4/WebM)", vbgGreen: "绿幕抠像", vbgLight: "浅色背景", seamlessLoop: "无缝循环",
    icSparkle: "✦ 星芒", icQuestion: "❓ 问号", icExclamation: "❗ 感叹号", icSwoosh: "✔ 勾形", icDiamond: "◆ 钻石", icPlay: "▶ 播放",
    dragHint: "左键拖拽：旋转 · 右键拖拽：平移 · 滚轮：缩放",
    dragHintTouch: "单指：旋转 · 双指：缩放/平移",
    camFront: "正面", camHero: "封面角度", camLeft: "左 30°", camRight: "右 30°", camTop: "俯视", camPan: "✋ 平移模式", camSpin: "自动旋转", camSweep: "✨ 扫光特效", camBloom: "✦ 霓虹辉光", camWetStage: "🌊 湿地面反射",
    modeText: "3D 文字", modeSvg: "标志 · 图片", textLabel: "输入 3D 文字（支持换行）",
    fontLabel: "字体", customFont: "+ 本地字体", iconLabel: "内置封面图标",
    svgUploadTitle: "上传标志图片 (PNG · JPG · SVG)", svgUploadSub: "点击或拖入即可自动生成 3D 立体模型",
    matLabel: "3D 材质预设", frontColor: "正面颜色", sideColor: "侧面颜色", randomColor: "🎲 随机",
    depthLabel: "立体厚度", bevelLabel: "倒角圆润", lightLabel: "灯光角度", roughLabel: "光泽粗糙度",
    sweepWidthLabel: "扫光宽度", sweepSpeedLabel: "扫光速度", sweepAngleLabel: "扫光角度",
    archLabel: "拱形弯曲", waveLabel: "波浪弯曲",
    aboutHeading: "什么是 3D 文字·标志工作室？",
    aboutLead: "无需安装建模软件，在浏览器中免费制作视频封面与博客用的 3D 立体透明 PNG 素材",
    card1Title: "3D 立体字 + 支持本地字体", card1Badge: "4K 透明 PNG",
    card1Desc: "内置多款粗体封面字体，支持上传本地 TTF/OTF 字体并自由切换金属、玻璃与软糖材质",
    card1K1: "渲染方式", card1V1: "浏览器实时 WebGL 渲染", card1K2: "导出格式", card1V2: "透明 PNG（最高 4K）",
    card2Title: "PNG · JPG · SVG 标志 3D 转换与视频导出", card2Badge: "免费无限",
    card2Desc: "使用内置 3D 图标或拖入 PNG/JPG/SVG 标志，一键生成 3D 立体徽章、扫光特效与旋转视频",
    card2K1: "隐私保护", card2V1: "纯本地渲染（不上传）", card2K2: "商业用途", card2V2: "生成图片可自由商用",
    specHeading: "系统配置要求（最低 · 推荐）", specBadge: "无需独立显卡 · WebGL 2.0",
    specMinTitle: "最低配置（FHD / 2K 导出）", specRecTitle: "推荐配置（4K · 玻璃质感 · 60fps）",
    specOs: "操作系统", specGpu: "显卡", specRam: "内存", specBrowser: "浏览器",
    specMinOs: "Windows 10 / macOS 12 / iOS 15 / Android 10 及以上", specMinCpu: "Intel Core i3 (6代+) / AMD Ryzen 3 及以上",
    specMinGpu: "核显 (Intel UHD 620 / Radeon Vega 3 及以上)", specMinRam: "4 GB RAM 及以上",
    specMinBrowser: "Chrome / Edge / Safari / Firefox (WebGL 2.0)",
    specRecOs: "Windows 11 / macOS 14 / iOS 17 / Android 13 及以上", specRecCpu: "Intel Core i5 (10代+) / AMD Ryzen 5 / Apple M1 及以上",
    specRecGpu: "Intel Iris Xe / NVIDIA GTX 1050 / RTX 2060 / Apple M1 GPU 及以上", specRecRam: "8 GB RAM 及以上（4K 导出建议 16 GB）",
    specRecBrowser: "最新版 Chrome / Edge / Safari（开启硬件加速）",
  },
};

const rawStudioLang = new URLSearchParams(window.location.search).get("lang") || "ko";
const pageLang = STUDIO_I18N[rawStudioLang] ? rawStudioLang : "ko";
const sDict = STUDIO_I18N[pageLang] || STUDIO_I18N.ko;
const backStudioLink = $("back-studio-link");
if (backStudioLink) {
  backStudioLink.href = pageLang === "ko" ? "/" : `/${pageLang}`;
  if (pageLang === "en") backStudioLink.textContent = "← Studio";
  else if (pageLang === "ja") backStudioLink.textContent = "← スタジオ";
  else if (pageLang === "zh") backStudioLink.textContent = "← 返回工作室";
}
function syncStudio3dThemeBtn() {
  const btn = $("theme-toggle-btn");
  if (!btn) return;
  const isLight = document.documentElement.dataset.theme === "light";
  btn.textContent = pageLang === "en" ? (isLight ? "🌙 Dark" : "☀ Light")
    : pageLang === "ja" ? (isLight ? "🌙 ダーク" : "☀ ライト")
    : pageLang === "zh" ? (isLight ? "🌙 深色" : "☀ 浅色")
    : (isLight ? "🌙 다크" : "☀ 라이트");
}
syncStudio3dThemeBtn();
$("theme-toggle-btn")?.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem("ai-photo-upscale.theme", next); } catch {}
  syncStudio3dThemeBtn();
});
window.addEventListener("storage", (e) => {
  if (e.key === "ai-photo-upscale.theme" && (e.newValue === "light" || e.newValue === "dark")) {
    document.documentElement.dataset.theme = e.newValue;
    syncStudio3dThemeBtn();
  }
});
if (pageLang !== "ko" && STUDIO_I18N[pageLang]) {
  document.documentElement.lang = pageLang === "zh" ? "zh-CN" : pageLang;
  const dict = STUDIO_I18N[pageLang];
  if (dict.pageTitle) document.title = dict.pageTitle;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const k = el.dataset.i18n;
    if (dict[k]) el.textContent = dict[k];
  });
  if (dict.textPlaceholder && $("text-input")) $("text-input").placeholder = dict.textPlaceholder;
  if (pageLang === "en" || pageLang === "ja" || pageLang === "zh") {
    $("text-input").value = "Zero Work\nStudio";
  }
}
{
  const footerNav = $("footer-nav");
  if (footerNav && Array.isArray(sDict.footerLinks)) {
    const q = pageLang === "ko" ? "" : `?lang=${pageLang}`;
    footerNav.querySelectorAll("a").forEach((a, idx) => {
      if (sDict.footerLinks[idx]) a.textContent = sDict.footerLinks[idx];
      const href = a.getAttribute("href") || "";
      if (href === "/") a.setAttribute("href", pageLang === "ko" ? "/" : `/${pageLang}`);
      else if (href.endsWith("/") && q) a.setAttribute("href", `${href}${q}`);
    });
  }
}

const isTouchLayout = window.matchMedia?.("(pointer: coarse)")?.matches || window.innerWidth <= 768;
if (isTouchLayout) {
  const hintEl = document.querySelector(".drag-hint");
  if (hintEl) {
    const touchText = STUDIO_I18N[pageLang]?.dragHintTouch || "한 손가락: 360° 회전 · 두 손가락: 확대/이동";
    hintEl.textContent = touchText;
  }
}

const isEmbedded = document.documentElement.dataset.embed === "1" && window.parent !== window;
if (isEmbedded) {
  window.addEventListener("message", (event) => {
    if (event.origin !== window.location.origin) return;
    if (event.data?.type === "set-theme" && (event.data.theme === "dark" || event.data.theme === "light")) {
      document.documentElement.dataset.theme = event.data.theme;
    }
    if (event.data?.type === "zws-visibility") {
      embedHidden = event.data.active === false;
    }
  });
  const postHeight = () => {
    const h = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
    window.parent.postMessage({ type: "studio3d-height", height: h }, window.location.origin);
  };
  new ResizeObserver(postHeight).observe(document.body);
  window.addEventListener("load", postHeight);
  setTimeout(postHeight, 120);
}

// Three.js Scene Setup
const canvas = $("gl-canvas");
const well = $("canvas-well");
const loaderEl = $("stage-loader");

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
const logoCamera = camera.clone();
camera.position.set(1.6, 0.9, 6.2);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.enablePan = true;
controls.screenSpacePanning = true;
controls.panSpeed = 1.0;
controls.minDistance = 1.4;
controls.maxDistance = 18;
controls.mouseButtons = {
  LEFT: THREE.MOUSE.ROTATE,
  MIDDLE: THREE.MOUSE.DOLLY,
  RIGHT: THREE.MOUSE.PAN,
};
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

// Studio 3-point lighting
const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
keyLight.position.set(4, 5, 6);
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0xd8f3ff, 1.3);
rimLight.position.set(-5, 3, -4);
scene.add(rimLight);

const fillLight = new THREE.AmbientLight(0xffffff, 0.55);
scene.add(fillLight);

const sweepLight = new THREE.PointLight(0xfffaf0, 0, 12, 1.4);
sweepLight.position.set(-4, 0.6, 2.8);
scene.add(sweepLight);

const sweepUniforms = {
  uSweepPos: { value: -10.0 },
  uSweepStrength: { value: 0.0 },
  uSweepWidth: { value: 0.65 },
  uSweepPower: { value: 0.85 },
  uSweepCos: { value: Math.cos((25 * Math.PI) / 180) },
  uSweepSin: { value: Math.sin((25 * Math.PI) / 180) },
};

function attachLightSweepShader(material) {
  material.customProgramCacheKey = () => "light-sweep-v3";
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSweepPos = sweepUniforms.uSweepPos;
    shader.uniforms.uSweepStrength = sweepUniforms.uSweepStrength;
    shader.uniforms.uSweepWidth = sweepUniforms.uSweepWidth;
    shader.uniforms.uSweepPower = sweepUniforms.uSweepPower;
    shader.uniforms.uSweepCos = sweepUniforms.uSweepCos;
    shader.uniforms.uSweepSin = sweepUniforms.uSweepSin;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vSweepWorldPos;"
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvSweepWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;"
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform float uSweepPos;\nuniform float uSweepStrength;\nuniform float uSweepWidth;\nuniform float uSweepPower;\nuniform float uSweepCos;\nuniform float uSweepSin;\nvarying vec3 vSweepWorldPos;"
      )
      .replace(
        "#include <dithering_fragment>",
        `if (uSweepStrength > 0.001) {
          float sweepDiag = vSweepWorldPos.x * uSweepCos - vSweepWorldPos.y * uSweepSin;
          float sweepD = sweepDiag - uSweepPos;
          float sweepW = max(0.15, uSweepWidth);
          float sweepCore = exp(-(sweepD * sweepD) / (0.14 * sweepW * sweepW));
          float sweepHalo = exp(-(sweepD * sweepD) / (0.72 * sweepW * sweepW)) * 0.32;
          float sweepAmt = (sweepCore + sweepHalo) * uSweepStrength * uSweepPower;
          gl_FragColor.rgb += vec3(1.0, 0.98, 0.92) * sweepAmt;
        }
        #include <dithering_fragment>`
      );
  };
}

const rootGroup = new THREE.Group();
scene.add(rootGroup);

// ==================== NEON BLOOM & WET FLOOR REFLECTION STAGE ====================
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
const bloomPass = new UnrealBloomPass(new THREE.Vector2(640, 460), 0.32, 0.35, 0.78);
const outputPass = new OutputPass();
composer.addPass(renderPass);
composer.addPass(bloomPass);
composer.addPass(outputPass);

const wetStageGroup = new THREE.Group();
wetStageGroup.visible = false;
scene.add(wetStageGroup);

let wetReflector = null;
let wetGlazeMesh = null;
let wetLightL = null;
let wetLightR = null;

function buildWetFloorStage() {
  if (wetReflector) return;
  const floorGeo = new THREE.PlaneGeometry(26, 26);
  wetReflector = new Reflector(floorGeo, {
    clipBias: 0.003,
    textureWidth: 1024,
    textureHeight: 1024,
    color: 0x454e66,
  });
  wetReflector.rotation.x = -Math.PI / 2;
  wetStageGroup.add(wetReflector);

  // Procedural wet puddle & dark tile glaze mask over the mirror reflector
  const c = document.createElement("canvas");
  c.width = 512; c.height = 512;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "rgba(5, 7, 14, 0.78)";
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = "rgba(18, 24, 38, 0.55)";
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
  }
  ctx.globalCompositeOperation = "destination-out";
  const puddles = [
    [256, 256, 175, 0.86],
    [160, 290, 95, 0.72],
    [360, 235, 105, 0.74],
    [220, 175, 80, 0.62],
    [310, 330, 88, 0.65],
  ];
  for (const [px, py, pr, alpha] of puddles) {
    const grad = ctx.createRadialGradient(px, py, pr * 0.12, px, py, pr);
    grad.addColorStop(0, `rgba(0,0,0,${alpha})`);
    grad.addColorStop(0.65, `rgba(0,0,0,${alpha * 0.45})`);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = "source-over";
  const edgeGrad = ctx.createRadialGradient(256, 256, 120, 256, 256, 256);
  edgeGrad.addColorStop(0, "rgba(5,7,14,0)");
  edgeGrad.addColorStop(0.72, "rgba(5,7,14,0.45)");
  edgeGrad.addColorStop(1, "rgba(5,7,14,0.98)");
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, 512, 512);

  const glazeTex = new THREE.CanvasTexture(c);
  glazeTex.colorSpace = THREE.SRGBColorSpace;
  wetGlazeMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 26),
    new THREE.MeshBasicMaterial({ map: glazeTex, transparent: true, depthWrite: false })
  );
  wetGlazeMesh.rotation.x = -Math.PI / 2;
  wetGlazeMesh.position.y = 0.006;
  wetStageGroup.add(wetGlazeMesh);

  wetLightL = new THREE.PointLight(0xff2e93, 2.4, 12, 1.8);
  wetLightL.position.set(-2.4, 1.1, 2.2);
  wetStageGroup.add(wetLightL);

  wetLightR = new THREE.PointLight(0x00d8ff, 2.4, 12, 1.8);
  wetLightR.position.set(2.4, 1.1, 1.8);
  wetStageGroup.add(wetLightR);
}

function syncWetStagePositionAndLights() {
  if (!state.wetStage) {
    wetStageGroup.visible = false;
    scene.background = null;
    scene.fog = null;
    return;
  }
  buildWetFloorStage();
  wetStageGroup.visible = true;
  scene.background = new THREE.Color(0x05070e);
  scene.fog = new THREE.FogExp2(0x05070e, 0.075);

  const box = new THREE.Box3().setFromObject(rootGroup);
  const floorY = box.isEmpty() ? -1.15 : Math.min(-0.4, box.min.y - 0.14);
  wetStageGroup.position.y = floorY;
  if (wetLightL) wetLightL.color.set(state.frontColor || "#ff2e93");
  if (wetLightR) wetLightR.color.set(state.sideColor || "#00d8ff");
}

function renderSceneFrame(forTransparentExport = false) {
  // In the front preset, parallel rays keep side walls from covering small cutouts.
  // Match the orbit camera's framing at its target for preview, PNG and video.
  let view = camera;
  if (state.frontProjection && state.mode === "svg" && state.customRasterShapes?.length) {
    const halfH = camera.position.distanceTo(controls.target) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const halfW = halfH * camera.aspect;
    logoCamera.position.copy(camera.position);
    logoCamera.quaternion.copy(camera.quaternion);
    // Change only projection. The physical materials still need a finite eye
    // position for the reflections on flat metal faces.
    logoCamera.projectionMatrix.makeOrthographic(-halfW, halfW, halfH, -halfH, camera.near, camera.far);
    logoCamera.projectionMatrixInverse.copy(logoCamera.projectionMatrix).invert();
    view = logoCamera;
  }
  const useComposer = !forTransparentExport && (state.neonBloom || state.wetStage);
  if (useComposer) {
    renderPass.camera = view;
    const prevBg = scene.background;
    if (!state.wetStage) {
      scene.background = new THREE.Color(0x080a11);
    }
    bloomPass.strength = state.neonBloom ? (state.matKey === "neontube" ? 0.34 : 0.24) : 0.0;
    bloomPass.radius = 0.35;
    bloomPass.threshold = state.matKey === "neontube" ? 0.78 : 0.85;
    composer.render();
    if (!state.wetStage) scene.background = prevBg;
  } else {
    renderer.render(scene, view);
  }
}

const state = {
  mode: "text",
  frontProjection: false,
  fontKey: "blackhan",
  customFont: null,
  iconKey: "sparkle",
  customSvgText: null,
  customRasterShapes: null,
  matKey: "gold",
  frontColor: "#ffd447",
  sideColor: "#c87d00",
  depth: 0.42,
  bevel: 0.06,
  roughness: 0.16,
  lightAngle: 35,
  archDeg: 0,
  waveAmp: 0,
  autoSpin: false,
  lightSweep: false,
  neonBloom: false,
  wetStage: false,
  sweepSpeed: 1.0,
  sweepStartTime: 0,
  videoMotion: "static",
  isRecordingVideo: false,
  spinStartTime: 0,
  spinBaseRotY: 0,
  spinBasePosY: 0,
};

const fontCache = new Map();

async function getActiveFont(key = state.fontKey) {
  if (key === "__custom__" && state.customFont) return state.customFont;
  if (fontCache.has(key)) return fontCache.get(key);
  loaderEl.hidden = false;
  loaderEl.textContent = sDict.fontLoading;
  const res = await fetch(FONT_URLS[key]);
  if (!res.ok) throw new Error(`Font fetch failed (${res.status})`);
  const buf = await res.arrayBuffer();
  const parsed = opentype.parse(buf);
  fontCache.set(key, parsed);
  return parsed;
}

function makeMaterials() {
  const preset = MATERIALS[state.matKey] || MATERIALS.gold;
  const isGlass = preset.transmission > 0;
  const physBase = {
    metalness: preset.metalness,
    clearcoat: preset.clearcoat,
    clearcoatRoughness: preset.roughness <= 0.05 ? 0.03 : 0.1,
    transmission: preset.transmission,
    ior: preset.ior || (isGlass ? 1.52 : 1.45),
    thickness: preset.thickness || (isGlass ? 1.2 : 0),
    iridescence: preset.iridescence || 0,
    iridescenceIOR: preset.iridescenceIOR || 1.45,
    iridescenceThicknessRange: preset.iridescenceRange || [100, 400],
    envMapIntensity: preset.envMapIntensity || 1.2,
    emissive: new THREE.Color(preset.emissive),
  };
  if (preset.dispersion) physBase.dispersion = preset.dispersion;
  if (preset.attenuationColor) {
    physBase.attenuationColor = new THREE.Color(preset.attenuationColor);
    physBase.attenuationDistance = preset.attenuationDistance || 2.0;
  }

  const frontMat = new THREE.MeshPhysicalMaterial({
    ...physBase,
    color: new THREE.Color(state.frontColor),
    emissive: new THREE.Color(preset.followColorEmissive ? state.frontColor : preset.emissive),
    roughness: state.roughness,
    emissiveIntensity: preset.emissiveIntensity,
  });
  const sideMat = new THREE.MeshPhysicalMaterial({
    ...physBase,
    color: new THREE.Color(state.sideColor),
    emissive: new THREE.Color(preset.followColorEmissive ? state.sideColor : preset.emissive),
    roughness: Math.min(0.95, state.roughness + 0.05),
    clearcoat: preset.clearcoat * 0.75,
    transmission: preset.transmission * 0.92,
    emissiveIntensity: preset.followColorEmissive ? preset.emissiveIntensity * 0.85 : preset.emissiveIntensity * 0.7,
  });
  attachLightSweepShader(frontMat);
  attachLightSweepShader(sideMat);
  return [frontMat, sideMat];
}

function pointInPoly(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y;
    const xj = poly[j].x, yj = poly[j].y;
    const intersect = ((yi > pt.y) !== (yj > pt.y)) &&
      (pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

// Convert a single opentype.Path -> THREE.Shape[] using even-odd containment
// (100% immune to mixed CW/CCW contour windings in Korean display fonts!)
function opentypePathToShapes(otPath) {
  const shapePath = new THREE.ShapePath();
  for (const cmd of otPath.commands) {
    if (cmd.type === "M") shapePath.moveTo(cmd.x, -cmd.y);
    else if (cmd.type === "L") shapePath.lineTo(cmd.x, -cmd.y);
    else if (cmd.type === "Q") shapePath.quadraticCurveTo(cmd.x1, -cmd.y1, cmd.x, -cmd.y);
    else if (cmd.type === "C") shapePath.bezierCurveTo(cmd.x1, -cmd.y1, cmd.x2, -cmd.y2, cmd.x, -cmd.y);
    else if (cmd.type === "Z") shapePath.currentPath?.closePath();
  }
  const subPaths = shapePath.subPaths;
  if (!subPaths.length) return [];

  const items = subPaths.map((sp) => {
    const pts = sp.getPoints(12);
    const area = Math.abs(THREE.ShapeUtils.area(pts));
    return { sp, pts, area, depth: 0, parentIdx: -1 };
  }).filter((it) => it.pts.length >= 3 && it.area > 1e-6);

  for (let i = 0; i < items.length; i += 1) {
    const sample = items[i].pts[0];
    let bestParent = -1;
    let bestArea = Infinity;
    for (let j = 0; j < items.length; j += 1) {
      if (i === j || items[j].area <= items[i].area) continue;
      if (pointInPoly(sample, items[j].pts)) {
        items[i].depth += 1;
        if (items[j].area < bestArea) {
          bestArea = items[j].area;
          bestParent = j;
        }
      }
    }
    items[i].parentIdx = bestParent;
  }

  const shapeByIdx = new Map();
  const shapes = [];
  for (let i = 0; i < items.length; i += 1) {
    if (items[i].depth % 2 === 0) {
      const shape = new THREE.Shape();
      shape.curves = items[i].sp.curves.slice();
      shapeByIdx.set(i, shape);
      shapes.push(shape);
    }
  }
  for (let i = 0; i < items.length; i += 1) {
    if (items[i].depth % 2 === 1) {
      const parentShape = shapeByIdx.get(items[i].parentIdx);
      if (parentShape) {
        const hole = new THREE.Path();
        hole.curves = items[i].sp.curves.slice();
        parentShape.holes.push(hole);
      }
    }
  }
  return shapes;
}

function clearRootGroup() {
  while (rootGroup.children.length) {
    const child = rootGroup.children[0];
    rootGroup.remove(child);
    child.traverse?.((node) => {
      if (node.geometry) node.geometry.dispose();
      if (Array.isArray(node.material)) node.material.forEach((m) => m.dispose());
      else if (node.material) node.material.dispose();
    });
  }
}

function normalizeAndCenter(group) {
  const box = new THREE.Box3().setFromObject(group);
  if (box.isEmpty()) return;
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const maxDim = Math.max(size.x, size.y, 0.001);
  const scale = 3.8 / maxDim;
  group.scale.setScalar(scale);
  group.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
}

function simplifyRDP(pts, eps) {
  if (pts.length <= 2) return pts;
  let maxDist = 0;
  let idx = 0;
  const a = pts[0];
  const b = pts[pts.length - 1];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const denom = dx * dx + dy * dy;
  for (let i = 1; i < pts.length - 1; i += 1) {
    const p = pts[i];
    const t = denom > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / denom)) : 0;
    const dist = Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
    if (dist > maxDist) {
      maxDist = dist;
      idx = i;
    }
  }
  if (maxDist > eps) {
    const left = simplifyRDP(pts.slice(0, idx + 1), eps);
    const right = simplifyRDP(pts.slice(idx), eps);
    return left.slice(0, -1).concat(right);
  }
  return [a, b];
}

function chaikinSmooth(pts, iterations = 2) {
  let cur = pts;
  for (let it = 0; it < iterations; it += 1) {
    const n = cur.length;
    if (n < 3) break;
    const next = [];
    for (let i = 0; i < n; i += 1) {
      const p0 = cur[(i - 1 + n) % n];
      const p1 = cur[i];
      const p2 = cur[(i + 1) % n];
      const v1x = p1.x - p0.x, v1y = p1.y - p0.y;
      const v2x = p2.x - p1.x, v2y = p2.y - p1.y;
      const l1 = Math.hypot(v1x, v1y) || 1;
      const l2 = Math.hypot(v2x, v2y) || 1;
      const dot = (v1x * v2x + v1y * v2y) / (l1 * l2);
      // Keep corners. Limit each cut to a fraction of a tracing pixel even on long edges.
      if (dot < 0.55) {
        next.push(p1);
      } else {
        const left = Math.min(0.25, 0.7 / l1);
        const right = Math.min(0.25, 0.7 / l2);
        next.push({ x: p1.x - v1x * left, y: p1.y - v1y * left });
        next.push({ x: p1.x + v2x * right, y: p1.y + v2y * right });
      }
    }
    cur = next;
  }
  return cur;
}

function buildSmoothPathFromLoop(target, pts) {
  const n = pts.length;
  if (n < 3) return;
  target.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < n; i += 1) {
    target.lineTo(pts[i].x, pts[i].y);
  }
  target.closePath();
}

// Trace binary alpha/background mask into smooth closed 2D contours for 3D extrusion
function traceBinaryMaskToShapes(mask, W, H) {
  const segs = new Map();
  const key = (x, y) => `${x},${y}`;
  const addEdge = (x1, y1, x2, y2) => {
    const k = key(x1, y1);
    if (!segs.has(k)) segs.set(k, []);
    segs.get(k).push([x2, y2]);
  };
  const at = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? mask[y * W + x] : 0);

  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      if (!at(x, y)) continue;
      if (!at(x, y - 1)) addEdge(x, y, x + 1, y);
      if (!at(x + 1, y)) addEdge(x + 1, y, x + 1, y + 1);
      if (!at(x, y + 1)) addEdge(x + 1, y + 1, x, y + 1);
      if (!at(x - 1, y)) addEdge(x, y + 1, x, y);
    }
  }

  const loops = [];
  while (segs.size > 0) {
    const startKey = segs.keys().next().value;
    const [sx, sy] = startKey.split(",").map(Number);
    const loop = [{ x: sx, y: H - sy }];
    let cx = sx;
    let cy = sy;
    for (let guard = 0; guard < W * H * 4; guard += 1) {
      const k = key(cx, cy);
      const nexts = segs.get(k);
      if (!nexts || !nexts.length) break;
      const [nx, ny] = nexts.pop();
      if (!nexts.length) segs.delete(k);
      cx = nx;
      cy = ny;
      if (cx === sx && cy === sy) break;
      loop.push({ x: cx, y: H - cy });
    }
    if (loop.length >= 4) {
      const rawArea = Math.abs(THREE.ShapeUtils.area(loop));
      if (rawArea <= 4) continue;
      // Simplify a closed ring so the scan's starting point has no open seam.
      loop.push(loop[0]);
      const coarse = simplifyRDP(loop, rawArea < 500 ? 0.65 : 0.95).slice(0, -1);
      const curved = chaikinSmooth(coarse);
      if (curved.length >= 3) loops.push(curved);
    }
  }

  // Classify solid vs hole via even-odd nesting
  const items = loops.map((pts) => {
    const area = Math.abs(THREE.ShapeUtils.area(pts));
    return { pts, area, depth: 0, parentIdx: -1 };
  }).filter((it) => it.area > 4);

  for (let i = 0; i < items.length; i += 1) {
    const sample = items[i].pts[0];
    let bestParent = -1;
    let bestArea = Infinity;
    for (let j = 0; j < items.length; j += 1) {
      if (i === j || items[j].area <= items[i].area) continue;
      if (pointInPoly(sample, items[j].pts)) {
        items[i].depth += 1;
        if (items[j].area < bestArea) {
          bestArea = items[j].area;
          bestParent = j;
        }
      }
    }
    items[i].parentIdx = bestParent;
  }

  const shapeByIdx = new Map();
  const shapes = [];
  for (let i = 0; i < items.length; i += 1) {
    if (items[i].depth % 2 === 0) {
      const s = new THREE.Shape();
      buildSmoothPathFromLoop(s, items[i].pts);
      shapeByIdx.set(i, s);
      shapes.push(s);
    }
  }
  for (let i = 0; i < items.length; i += 1) {
    if (items[i].depth % 2 === 1) {
      const p = shapeByIdx.get(items[i].parentIdx);
      if (p) {
        const h = new THREE.Path();
        buildSmoothPathFromLoop(h, items[i].pts);
        p.holes.push(h);
      }
    }
  }
  return shapes;
}

async function extractShapesFromRasterImage(file, traceSize = 800) {
  const bmp = await createImageBitmap(file);
  try {
    const pad = 10;
    const scale = Math.min(traceSize / Math.max(bmp.width, bmp.height), 1);
    const dw = Math.max(1, Math.round(bmp.width * scale));
    const dh = Math.max(1, Math.round(bmp.height * scale));
    const frame = { x: pad, y: pad, w: dw, h: dh };
    const W = dw + pad * 2;
    const H = dh + pad * 2;
    const off = document.createElement("canvas");
    off.width = W;
    off.height = H;
    const ctx = off.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(bmp, pad, pad, dw, dh);
    const { data } = ctx.getImageData(0, 0, W, H);

    let transparentCount = 0;
    for (let y = pad; y < pad + dh; y += 1) {
      for (let x = pad; x < pad + dw; x += 1) {
        if (data[(y * W + x) * 4 + 3] < 80) transparentCount += 1;
      }
    }
    const mask = new Uint8Array(W * H);
    const hasAlpha = transparentCount > dw * dh * 0.03;
    if (hasAlpha) {
      for (let i = 0; i < W * H; i += 1) {
        mask[i] = data[i * 4 + 3] >= 80 ? 1 : 0;
      }
    } else {
      // Sample 4 corners of the image to detect uniform solid background (e.g. white-bg JPG logo)
      const corners = [
        [pad, pad],
        [pad + dw - 1, pad],
        [pad, pad + dh - 1],
        [pad + dw - 1, pad + dh - 1],
      ].map(([cx, cy]) => {
        const o = (cy * W + cx) * 4;
        return [data[o], data[o + 1], data[o + 2]];
      });
      const bg = [0, 1, 2].map((c) => corners.reduce((s, p) => s + p[c], 0) / 4);
      const uniformBg = corners.every((p) => Math.hypot(p[0] - bg[0], p[1] - bg[1], p[2] - bg[2]) < 45);
      if (uniformBg) {
        for (let y = pad; y < pad + dh; y += 1) {
          for (let x = pad; x < pad + dw; x += 1) {
            const o = (y * W + x) * 4;
            const dist = Math.hypot(data[o] - bg[0], data[o + 1] - bg[1], data[o + 2] - bg[2]);
            mask[y * W + x] = dist > 38 ? 1 : 0;
          }
        }
      } else {
        // Full opaque photo without uniform background -> sleek 3D rounded badge silhouette
        const r = Math.min(dw, dh) * 0.14;
        const s = new THREE.Shape();
        const x0 = pad, y0 = pad, x1 = pad + dw, y1 = pad + dh;
        s.moveTo(x0 + r, y0);
        s.lineTo(x1 - r, y0); s.quadraticCurveTo(x1, y0, x1, y0 + r);
        s.lineTo(x1, y1 - r); s.quadraticCurveTo(x1, y1, x1 - r, y1);
        s.lineTo(x0 + r, y1); s.quadraticCurveTo(x0, y1, x0, y1 - r);
        s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0);
        return { frame, shapes: [s] };
      }
    }

    // Avoid building a high-resolution edge graph for noisy photos.
    if (Math.max(dw, dh) > 400) {
      let edges = 0;
      for (let i = W; i < mask.length; i += 1) {
        edges += (mask[i] ^ mask[i - 1]) + (mask[i] ^ mask[i - W]);
        if (edges > 32000) return extractShapesFromRasterImage(file, 400);
      }
    }
    const shapes = traceBinaryMaskToShapes(mask, W, H);
    if (shapes.length) return { frame, shapes };

    // Fallback rounded rectangle if silhouette was empty
    const s = new THREE.Shape();
    s.moveTo(pad, pad); s.lineTo(pad + dw, pad); s.lineTo(pad + dw, pad + dh); s.lineTo(pad, pad + dh); s.closePath();
    return { frame, shapes: [s] };
  } finally {
    bmp.close?.();
  }
}

// Smooth curved side walls & bevels (Blender Auto-Smooth) while keeping front/back faces 100% razor-flat
// (prevents diagonal "pillowing" creases across flat letter faces)
function smoothSidesKeepFlatCaps(rawGeom, creaseAngle = Math.PI / 5) {
  rawGeom.computeVertexNormals();
  const flatNormals = rawGeom.attributes.normal.array.slice();
  const groups = rawGeom.groups.slice();
  const smoothed = toCreasedNormals(rawGeom, creaseAngle);
  if (smoothed.attributes.normal.count === rawGeom.attributes.normal.count) {
    const dst = smoothed.attributes.normal.array;
    for (const g of groups) {
      if (g.materialIndex !== 0) continue;
      const start = g.start * 3;
      const end = (g.start + g.count) * 3;
      for (let i = start; i < end; i += 1) {
        dst[i] = flatNormals[i];
      }
    }
    smoothed.attributes.normal.needsUpdate = true;
  }
  rawGeom.dispose();
  return smoothed;
}

function applyTextCurveDeform(group, archDeg, waveAmp) {
  if (Math.abs(archDeg) < 0.5 && Math.abs(waveAmp) < 0.5) return;
  const box = new THREE.Box3().setFromObject(group);
  if (box.isEmpty()) return;
  const width = Math.max(0.5, box.max.x - box.min.x);
  const centerX = (box.min.x + box.max.x) * 0.5;
  const archRad = (archDeg * Math.PI) / 180;
  const radius = Math.abs(archRad) > 0.01 ? width / archRad : 0;
  const waveScale = (waveAmp / 100) * 0.32;

  group.traverse((node) => {
    if (!node.isMesh || !node.geometry) return;
    node.updateMatrixWorld(true);
    const pos = node.geometry.attributes.position;
    const ox = node.parent?.position?.x || 0;
    const oy = node.parent?.position?.y || 0;
    for (let i = 0; i < pos.count; i += 1) {
      let wx = pos.getX(i) + ox - centerX;
      let wy = pos.getY(i) + oy;
      const wz = pos.getZ(i);

      if (Math.abs(waveScale) > 0.001) {
        wy += Math.sin((wx / width) * Math.PI * 2.2) * waveScale;
      }
      if (Math.abs(archRad) > 0.01) {
        const theta = wx / radius;
        const rLocal = radius + wy;
        wx = Math.sin(theta) * rLocal;
        wy = Math.cos(theta) * rLocal - radius;
      }
      pos.setXYZ(i, wx - ox + centerX, wy - oy, wz);
    }
    pos.needsUpdate = true;
    node.geometry.computeVertexNormals();
    const smooth = smoothSidesKeepFlatCaps(node.geometry, Math.PI / 5);
    node.geometry = smooth;
  });
}

let logoAsset = null;
let fontFile = null;

async function prepareLogo(file) {
  const svg = file.type === "image/svg+xml" || /\.svg$/i.test(file.name);
  const image = new Image();
  const url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode();
    let frame, text, shapes;
    if (svg) {
      text = await file.text();
      const parsed = new SVGLoader().parse(text);
      check(parsed.paths.length);
      const [x, y, width, height] = (parsed.xml.getAttribute("viewBox") || "").trim().split(/[ ,\s]+/).map(Number);
      const w = width || image.naturalWidth, h = height || image.naturalHeight;
      frame = { x: x || 0, y: -(y || 0) - h, w, h };
    } else {
      ({ frame, shapes } = await extractShapesFromRasterImage(file));
    }
    const canvas = document.createElement("canvas");
    const scale = Math.min(svg ? Infinity : 1, 2048 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return { file, frame, text, shapes, texture };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function setLogo(asset) {
  logoAsset?.texture.dispose();
  logoAsset = asset;
  state.customSvgText = asset?.text || null;
  state.customRasterShapes = asset?.shapes || null;
  $("original-color").parentElement.hidden = !asset;
  $("svg-name").textContent = asset?.file.name || uploadTitle;
  $("svg-sub").textContent = asset ? sDict.imgTraceDone : uploadHint;
  document.querySelectorAll(".icon-chip").forEach((b) => b.classList.toggle("is-active", !asset && b.dataset.icon === state.iconKey));
}

// Fit all islands to one image frame. Remap only the cap UVs, not the bevel.
function mapLogo(container) {
  const { x, y, w, h } = logoAsset.frame;
  const front = new THREE.MeshBasicMaterial({ map: logoAsset.texture, toneMapped: false, alphaTest: 0.35 });
  for (const mesh of container.children) {
    const { position, uv } = mesh.geometry.attributes;
    for (const group of mesh.geometry.groups) {
      if (group.materialIndex !== 0) continue;
      for (let i = group.start; i < group.start + group.count; i++) {
        uv.setXY(i, (position.getX(i) - x) / w, (position.getY(i) - y) / h);
      }
    }
    mesh.material = [front, mesh.material[1]];
  }
}

const uploadTitle = $("svg-name").textContent;
const uploadHint = $("svg-sub").textContent;
$("original-color").addEventListener("change", () => rebuildMesh());
let revision = 0;
async function rebuildMesh() {
  const id = ++revision;
  try {
    const font = state.mode === "text" ? await getActiveFont() : null;
    if (id !== revision) return false;
    const mats = makeMaterials();
    const container = new THREE.Group();

    if (state.mode === "text") {
      const rawText = $("text-input").value || "3D";
      const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const fontSize = 1.0;
      const lineHeight = 1.24;

      const extrudeOpts = {
        depth: state.depth,
        bevelEnabled: state.bevel > 0.001,
        bevelThickness: state.bevel,
        bevelSize: state.bevel * 0.45,
        bevelSegments: 4,
        curveSegments: 12,
      };

      lines.forEach((line, idx) => {
        const lineGroup = new THREE.Group();
        const glyphs = font.stringToGlyphs(line);
        const scale = fontSize / (font.unitsPerEm || 1000);
        let cursorX = 0;
        for (let gIdx = 0; gIdx < glyphs.length; gIdx += 1) {
          const glyph = glyphs[gIdx];
          const gPath = glyph.getPath(cursorX, 0, fontSize);
          const shapes = opentypePathToShapes(gPath);
          if (shapes.length) {
            const rawGeom = new THREE.ExtrudeGeometry(shapes, extrudeOpts);
            const geom = smoothSidesKeepFlatCaps(rawGeom, Math.PI / 5);
            const mesh = new THREE.Mesh(geom, mats);
            lineGroup.add(mesh);
          }
          cursorX += (glyph.advanceWidth || 0) * scale;
          if (gIdx < glyphs.length - 1) {
            cursorX += font.getKerningValue(glyph, glyphs[gIdx + 1]) * scale;
          }
        }
        const lb = new THREE.Box3().setFromObject(lineGroup);
        if (!lb.isEmpty()) {
          const lw = lb.max.x - lb.min.x;
          lineGroup.position.set(-lb.min.x - lw / 2, -idx * lineHeight, 0);
          container.add(lineGroup);
        }
      });
      applyTextCurveDeform(container, state.archDeg, state.waveAmp);
    } else if (state.customRasterShapes?.length) {
      // Keep thickness proportional to the traced silhouette, independent of sampling size.
      const bounds = new THREE.Box2();
      for (const shape of state.customRasterShapes) {
        for (const point of shape.getPoints()) bounds.expandByPoint(point);
      }
      const size = bounds.getSize(new THREE.Vector2());
      const unit = Math.max(size.x, size.y) / 400;
      const bevelSize = state.bevel * 7 * unit;
      const extrudeOpts = {
        depth: state.depth * 54 * unit,
        bevelEnabled: state.bevel > 0.001,
        bevelThickness: state.bevel * 54 * unit,
        bevelSize,
        // Keep most of the bevel inside the traced outline to protect narrow gaps.
        bevelOffset: -0.75 * bevelSize,
        bevelSegments: 8,
        curveSegments: 32,
      };
      for (const shape of state.customRasterShapes) {
        const rawGeom = new THREE.ExtrudeGeometry(shape, extrudeOpts);
        const geom = smoothSidesKeepFlatCaps(rawGeom, Math.PI / 4);
        const mesh = new THREE.Mesh(geom, mats);
        container.add(mesh);
      }
    } else {
      const svgText = state.customSvgText || ICON_SVGS[state.iconKey] || ICON_SVGS.play;
      const loader = new SVGLoader();
      const parsed = loader.parse(svgText);
      const extrudeOpts = {
        depth: state.depth * 24,
        bevelEnabled: state.bevel > 0.001,
        bevelThickness: state.bevel * 24,
        bevelSize: state.bevel * 16,
        bevelSegments: 8,
        curveSegments: 24,
      };
      for (const path of parsed.paths) {
        const shapes = SVGLoader.createShapes(path);
        for (const shape of shapes) {
          const rawGeom = new THREE.ExtrudeGeometry(shape, extrudeOpts);
          rawGeom.scale(1, -1, 1);
          const geom = smoothSidesKeepFlatCaps(rawGeom, Math.PI / 5);
          const mesh = new THREE.Mesh(geom, mats);
          container.add(mesh);
        }
      }
    }

    if (state.mode === "svg" && logoAsset && $("original-color").checked) {
      mapLogo(container);
      mats[0].dispose();
    }
    clearRootGroup();
    normalizeAndCenter(container);
    rootGroup.add(container);
    syncWetStagePositionAndLights();
    loaderEl.hidden = true;
    return true;
  } catch (err) {
    if (id !== revision) return false;
    loaderEl.hidden = false;
    loaderEl.textContent = sDict.renderErr(err?.message || err);
  }
}

function updateLightAngle() {
  const rad = (state.lightAngle * Math.PI) / 180;
  keyLight.position.set(Math.sin(rad) * 7, 4.8, Math.cos(rad) * 7);
  rimLight.position.set(-Math.sin(rad) * 6, 3.2, -Math.cos(rad) * 5);
}

function resizeCanvas() {
  const w = well.clientWidth || 640;
  const h = well.clientHeight || 460;
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  bloomPass.setSize(w, h);
  camera.aspect = w / h;
  camera.fov = camera.aspect < 1 ? Math.min(54, Math.round(36 / Math.max(0.68, camera.aspect))) : 36;
  camera.updateProjectionMatrix();
}

new ResizeObserver(resizeCanvas).observe(well);
resizeCanvas();

function applySweepPhase(active, t) {
  if (!active) {
    sweepUniforms.uSweepStrength.value = 0.0;
    sweepLight.intensity = 0;
    return;
  }
  // Sweep across -3.4 -> +3.4 during t in [0.06, 0.76], then brief calm pause for clean loop
  const span = 0.70;
  const start = 0.06;
  if (t < start || t > start + span) {
    sweepUniforms.uSweepStrength.value = 0.0;
    sweepLight.intensity = 0;
    return;
  }
  const u = (t - start) / span;
  const eased = u * u * (3 - 2 * u);
  const pos = -3.4 + eased * 6.8;
  const envelope = Math.sin(u * Math.PI);
  sweepUniforms.uSweepPos.value = pos;
  sweepUniforms.uSweepStrength.value = Math.min(1.0, envelope * 1.35);
  sweepLight.position.set(pos * sweepUniforms.uSweepCos.value, -pos * sweepUniforms.uSweepSin.value + 0.6, 2.8);
  sweepLight.intensity = 4.8 * envelope * sweepUniforms.uSweepPower.value;
}

function applyMotionPose(motion, t, baseRotY, basePosY) {
  if (motion === "static") {
    rootGroup.rotation.y = baseRotY;
    rootGroup.position.y = basePosY;
    return;
  }
  const phase = t * Math.PI * 2;
  if (motion === "swing") {
    rootGroup.rotation.y = baseRotY + Math.sin(phase) * ((25 * Math.PI) / 180);
    rootGroup.position.y = basePosY;
  } else if (motion === "float") {
    rootGroup.rotation.y = baseRotY + Math.sin(phase) * ((16 * Math.PI) / 180);
    rootGroup.position.y = basePosY + Math.sin(phase) * 0.16;
  } else {
    rootGroup.rotation.y = baseRotY + phase;
    rootGroup.position.y = basePosY;
  }
}

let embedHidden = false;
function animate(now = performance.now()) {
  requestAnimationFrame(animate);
  if (state.isRecordingVideo || document.hidden || embedHidden) return;
  const durMs = Math.max(1, Number($("video-duration")?.value || 4)) * 1000;
  if (state.autoSpin) {
    const previewMotion = state.videoMotion === "static" ? "spin360" : state.videoMotion;
    const t = ((now - state.spinStartTime) % durMs) / durMs;
    applyMotionPose(previewMotion, t, state.spinBaseRotY, state.spinBasePosY);
  }
  if (state.lightSweep) {
    const sweepDurMs = Math.max(600, Math.round(2800 / Math.max(0.25, state.sweepSpeed)));
    const st = ((now - state.sweepStartTime) % sweepDurMs) / sweepDurMs;
    applySweepPhase(true, st);
  } else {
    applySweepPhase(false, 0);
  }
  controls.update();
  renderSceneFrame(false);
}
animate();

// UI Wiring
let rebuildTimer = null;
const scheduleRebuild = () => {
  clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(rebuildMesh, 60);
};

$("text-input").addEventListener("input", scheduleRebuild);
$("font-select").addEventListener("change", (e) => {
  state.fontKey = e.target.value;
  rebuildMesh();
});

function installFont(file, font) {
  state.customFont = font;
  fontFile = file;
  state.fontKey = "__custom__";
  let opt = $("font-select").querySelector('option[value="__custom__"]');
  if (!opt) {
    opt = document.createElement("option");
    opt.value = "__custom__";
    $("font-select").appendChild(opt);
  }
  opt.textContent = sDict.customFontOpt(file.name.replace(/\.[^.]+$/, ""));
  $("font-select").value = "__custom__";
}

$("custom-font-file").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    installFont(file, opentype.parse(await file.arrayBuffer()));
    rebuildMesh();
  } catch (err) {
    loaderEl.hidden = false;
    loaderEl.textContent = sDict.fontErr(err?.message || err);
  }
});

function selectMode(mode) {
  state.mode = mode;
  document.querySelectorAll(".mode-tab").forEach((b) => {
    const sel = b.dataset.mode === mode;
    b.classList.toggle("is-active", sel);
    b.setAttribute("aria-selected", String(sel));
  });
  $("pane-text").hidden = mode !== "text";
  $("pane-svg").hidden = mode !== "svg";
}

document.querySelectorAll(".mode-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    selectMode(tab.dataset.mode);
    rebuildMesh();
  });
});

document.querySelectorAll(".icon-chip").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.iconKey = btn.dataset.icon;
    setLogo(null);
    $("svg-file").value = "";
    rebuildMesh();
  });
});

async function handleSvgFile(file) {
  if (!file) return;
  const subEl = $("svg-sub");

  try {
    loaderEl.hidden = false;
    loaderEl.textContent = sDict.imgTracing;
    setLogo(await prepareLogo(file));
    await rebuildMesh();
    if (subEl) subEl.textContent = sDict.imgTraceDone;
  } catch (err) {
    loaderEl.hidden = true;
    if (subEl) subEl.textContent = sDict.imgTraceErr(err?.message || err);
  }
}
$("svg-file").addEventListener("change", (e) => handleSvgFile(e.target.files?.[0]));
$("svg-drop").addEventListener("dragover", (e) => { e.preventDefault(); });
$("svg-drop").addEventListener("drop", (e) => { e.preventDefault(); handleSvgFile(e.dataTransfer?.files?.[0]); });

document.querySelectorAll(".mat-chip").forEach((btn) => {
  btn.addEventListener("click", () => {
    const key = btn.dataset.mat;
    const preset = MATERIALS[key];
    if (!preset) return;
    state.matKey = key;
    state.frontColor = preset.front;
    state.sideColor = preset.side;
    state.roughness = preset.roughness;
    $("front-color").value = preset.front;
    $("side-color").value = preset.side;
    $("rough-range").value = String(preset.roughness);
    $("rough-val").textContent = preset.roughness.toFixed(2);
    document.querySelectorAll(".mat-chip").forEach((b) => b.classList.toggle("is-active", b === btn));
    if (key === "neontube") {
      state.neonBloom = true;
      state.wetStage = true;
      $("bloom-toggle")?.classList.add("is-active");
      $("wet-stage-toggle")?.classList.add("is-active");
      document.querySelectorAll(".bg-pill").forEach((b) => b.classList.toggle("is-active", b.dataset.bg === "dark"));
      well.classList.remove("bg-checker", "bg-light");
      well.classList.add("bg-dark");
    }
    rebuildMesh();
  });
});

function hslToHex(h, s, l) {
  const hh = ((h % 360) + 360) % 360;
  const ss = Math.max(0, Math.min(100, s)) / 100;
  const ll = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * ll - 1)) * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = ll - c / 2;
  let r = 0, g = 0, b = 0;
  if (hh < 60) [r, g, b] = [c, x, 0];
  else if (hh < 120) [r, g, b] = [x, c, 0];
  else if (hh < 180) [r, g, b] = [0, c, x];
  else if (hh < 240) [r, g, b] = [0, x, c];
  else if (hh < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toHex = (v) => Math.round((v + m) * 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

$("random-color-btn")?.addEventListener("click", () => {
  const baseHue = Math.random() * 360;
  const sat = 70 + Math.random() * 26;
  const light = 54 + Math.random() * 14;
  const isTwoTone = Math.random() < 0.35;
  const sideHue = isTwoTone ? baseHue + (Math.random() < 0.5 ? 45 : -45) + (Math.random() * 24 - 12) : baseHue + (Math.random() * 26 - 13);
  const sideLight = Math.max(18, light - (22 + Math.random() * 10));
  const frontHex = hslToHex(baseHue, sat, light);
  const sideHex = hslToHex(sideHue, Math.min(98, sat + 5), sideLight);
  state.frontColor = frontHex;
  state.sideColor = sideHex;
  $("front-color").value = frontHex;
  $("side-color").value = sideHex;
  rebuildMesh();
});

$("front-color").addEventListener("input", (e) => { state.frontColor = e.target.value; scheduleRebuild(); });
$("side-color").addEventListener("input", (e) => { state.sideColor = e.target.value; scheduleRebuild(); });
$("depth-range").addEventListener("input", (e) => {
  state.depth = Number(e.target.value);
  $("depth-val").textContent = state.depth.toFixed(2);
  scheduleRebuild();
});
$("bevel-range").addEventListener("input", (e) => {
  state.bevel = Number(e.target.value);
  $("bevel-val").textContent = state.bevel.toFixed(2);
  scheduleRebuild();
});
$("light-range").addEventListener("input", (e) => {
  state.lightAngle = Number(e.target.value);
  $("light-val").textContent = `${state.lightAngle}°`;
  updateLightAngle();
});
$("rough-range").addEventListener("input", (e) => {
  state.roughness = Number(e.target.value);
  $("rough-val").textContent = state.roughness.toFixed(2);
  scheduleRebuild();
});
$("sweep-width-range")?.addEventListener("input", (e) => {
  const v = Number(e.target.value);
  sweepUniforms.uSweepWidth.value = v;
  $("sweep-width-val").textContent = v.toFixed(2);
  if (!state.lightSweep) {
    state.lightSweep = true;
    state.sweepStartTime = performance.now();
    $("sweep-toggle")?.classList.add("is-active");
  }
});
$("sweep-speed-range")?.addEventListener("input", (e) => {
  const v = Number(e.target.value);
  state.sweepSpeed = v;
  $("sweep-speed-val").textContent = `${v.toFixed(1)}x`;
  if (!state.lightSweep) {
    state.lightSweep = true;
    state.sweepStartTime = performance.now();
    $("sweep-toggle")?.classList.add("is-active");
  }
});
$("sweep-angle-range")?.addEventListener("input", (e) => {
  const deg = Number(e.target.value);
  const rad = (deg * Math.PI) / 180;
  sweepUniforms.uSweepCos.value = Math.cos(rad);
  sweepUniforms.uSweepSin.value = Math.sin(rad);
  $("sweep-angle-val").textContent = `${deg}°`;
  if (!state.lightSweep) {
    state.lightSweep = true;
    state.sweepStartTime = performance.now();
    $("sweep-toggle")?.classList.add("is-active");
  }
});
$("arch-range").addEventListener("input", (e) => {
  state.archDeg = Number(e.target.value);
  $("arch-val").textContent = `${state.archDeg}°`;
  scheduleRebuild();
});
$("wave-range").addEventListener("input", (e) => {
  state.waveAmp = Number(e.target.value);
  $("wave-val").textContent = `${state.waveAmp}`;
  scheduleRebuild();
});

// Background preview pills
document.querySelectorAll(".bg-pill").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".bg-pill").forEach((b) => b.classList.toggle("is-active", b === btn));
    well.classList.remove("bg-checker", "bg-dark", "bg-light");
    well.classList.add(`bg-${btn.dataset.bg}`);
  });
});

// Camera presets
const CAM_PRESETS = {
  front: [0, 0, 6.4],
  hero: [1.6, 0.9, 6.2],
  left: [-2.6, 0.4, 5.8],
  right: [2.6, 0.4, 5.8],
  top: [0, 3.8, 5.2],
};
document.querySelectorAll(".cam-btn[data-cam]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const pos = CAM_PRESETS[btn.dataset.cam];
    if (!pos) return;
    state.frontProjection = btn.dataset.cam === "front";
    // Flush pending drag inertia before snapping to the preset.
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = true;
    rootGroup.rotation.set(0, 0, 0);
    camera.position.set(pos[0], pos[1], pos[2]);
    controls.target.set(0, 0, 0);
    controls.update();
    document.querySelectorAll(".cam-btn[data-cam]").forEach((b) => b.classList.toggle("is-active", b === btn));
  });
});

$("spin-toggle").addEventListener("click", () => {
  state.autoSpin = !state.autoSpin;
  if (state.autoSpin) {
    state.spinStartTime = performance.now();
    state.spinBaseRotY = rootGroup.rotation.y;
    state.spinBasePosY = rootGroup.position.y;
  } else {
    rootGroup.position.y = 0;
  }
  $("spin-toggle").classList.toggle("is-active", state.autoSpin);
});

$("sweep-toggle")?.addEventListener("click", () => {
  state.lightSweep = !state.lightSweep;
  if (state.lightSweep) state.sweepStartTime = performance.now();
  else applySweepPhase(false, 0);
  $("sweep-toggle").classList.toggle("is-active", state.lightSweep);
});

$("bloom-toggle")?.addEventListener("click", () => {
  state.neonBloom = !state.neonBloom;
  $("bloom-toggle").classList.toggle("is-active", state.neonBloom);
  if (state.neonBloom && !state.wetStage) {
    document.querySelectorAll(".bg-pill").forEach((b) => b.classList.toggle("is-active", b.dataset.bg === "dark"));
    well.classList.remove("bg-checker", "bg-light");
    well.classList.add("bg-dark");
  }
});

$("wet-stage-toggle")?.addEventListener("click", () => {
  state.wetStage = !state.wetStage;
  $("wet-stage-toggle").classList.toggle("is-active", state.wetStage);
  if (state.wetStage) {
    document.querySelectorAll(".bg-pill").forEach((b) => b.classList.toggle("is-active", b.dataset.bg === "dark"));
    well.classList.remove("bg-checker", "bg-light");
    well.classList.add("bg-dark");
  }
  syncWetStagePositionAndLights();
});

$("video-motion")?.addEventListener("change", (e) => {
  state.videoMotion = e.target.value || "static";
  if (state.autoSpin) {
    state.spinStartTime = performance.now();
    state.spinBaseRotY = rootGroup.rotation.y;
    state.spinBasePosY = 0;
  }
});

function pickSupportedVideoMime(bgMode) {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return null;
  }
  const candidates = bgMode === "transparent"
    ? ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"]
    : [
        "video/mp4;codecs=avc1.42E01E",
        "video/mp4;codecs=avc1",
        "video/mp4",
        "video/webm;codecs=vp9",
        "video/webm;codecs=vp8",
        "video/webm",
      ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {}
  }
  return null;
}

const VIDEO_BG_COLORS = {
  dark: "#111215",
  green: "#00ff00",
  light: "#f3f2ec",
};

$("download-video-btn")?.addEventListener("click", async () => {
  if (state.isRecordingVideo) return;
  const btn = $("download-video-btn");
  const motion = $("video-motion")?.value || "static";
  const durationSec = Math.max(2, Math.min(10, Number($("video-duration")?.value || 4)));
  const bgMode = $("video-bg")?.value || "transparent";
  const canFastMp4 = bgMode !== "transparent" && typeof VideoEncoder !== "undefined" && typeof VideoFrame !== "undefined";
  const mimeType = pickSupportedVideoMime(bgMode);

  if (!canFastMp4 && (!mimeType || typeof HTMLCanvasElement.prototype.captureStream !== "function")) {
    loaderEl.hidden = false;
    loaderEl.textContent = sDict.noVideoRec;
    setTimeout(() => { loaderEl.hidden = true; }, 3200);
    return;
  }

  const sizeVal = $("export-size")?.value || "2048x2048";
  const isSquare = sizeVal === "2048x2048";
  const outW = isSquare ? 1080 : 1920;
  const outH = 1080;
  const fps = 30;
  const totalFrames = durationSec * fps;
  const frameIntervalMs = 1000 / fps;

  const prevW = well.clientWidth || 640;
  const prevH = well.clientHeight || 460;
  const prevPixelRatio = renderer.getPixelRatio();
  const prevFov = camera.fov;
  const prevAutoSpin = state.autoSpin;
  const startRotY = rootGroup.rotation.y;
  const startPosY = rootGroup.position.y;
  const prevBtnText = btn.textContent;

  state.isRecordingVideo = true;
  state.autoSpin = false;
  btn.disabled = true;
  loaderEl.hidden = false;
  loaderEl.textContent = sDict.videoRendering(0);

  const exportCanvas = document.createElement("canvas");
  exportCanvas.width = outW;
  exportCanvas.height = outH;
  const ctx2d = exportCanvas.getContext("2d", { alpha: true });

  try {
    renderer.setPixelRatio(1);
    renderer.setSize(outW, outH, false);
    composer.setSize(outW, outH);
    bloomPass.setSize(outW, outH);
    camera.aspect = outW / outH;
    camera.fov = 36;
    camera.updateProjectionMatrix();
    renderer.setClearColor(0x000000, 0);

    const bgFill = VIDEO_BG_COLORS[bgMode] || null;
    const recordSweep = state.lightSweep;
    const isSeamless = $("video-seamless")?.checked !== false;
    // Snap sweep cycles to an integer when Seamless Loop is enabled so frame N wraps cleanly to frame 0
    const sweepCycles = isSeamless ? Math.max(1, Math.round(state.sweepSpeed)) : Math.max(0.4, state.sweepSpeed);

    const renderSpinFrame = (i) => {
      const tNorm = i / totalFrames;
      applyMotionPose(motion, tNorm, startRotY, startPosY);
      const tSweep = (tNorm * sweepCycles) % 1;
      applySweepPhase(recordSweep, tSweep);
      const isTransparentVideo = bgMode === "transparent" && !state.wetStage;
      renderSceneFrame(isTransparentVideo);

      ctx2d.clearRect(0, 0, outW, outH);
      if (bgFill) {
        ctx2d.fillStyle = bgFill;
        ctx2d.fillRect(0, 0, outW, outH);
      }
      ctx2d.drawImage(canvas, 0, 0, outW, outH);
      return exportCanvas;
    };

    let blob = null;
    let ext = "mp4";

    if (canFastMp4) {
      try {
        const { encodeCanvasFramesToMp4 } = await import("/js/fast-mp4.js");
        const fast = await encodeCanvasFramesToMp4({
          width: outW,
          height: outH,
          fps,
          bitrate: 10_000_000,
          bgColor: bgFill || "#111215",
          totalFrames,
          renderFrame: (i) => renderSpinFrame(i),
          onProgress: (pct) => {
            loaderEl.textContent = sDict.videoEncoding(pct);
            btn.textContent = sDict.savingPct(pct);
          },
        });
        if (fast?.blob) {
          blob = fast.blob;
          ext = "mp4";
        }
      } catch {}
    }

    if (!blob) {
      if (!mimeType || typeof exportCanvas.captureStream !== "function") {
        throw new Error(sDict.noVideoRec);
      }
      const stream = exportCanvas.captureStream(fps);
      const chunks = [];
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 8_000_000,
      });
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      const stopped = new Promise((resolve, reject) => {
        recorder.onstop = resolve;
        recorder.onerror = (ev) => reject(ev.error || new Error("MediaRecorder error"));
      });

      recorder.start();
      const t0 = performance.now();

      // i = 0 .. totalFrames - 1 uses wrapping phase (i / totalFrames) and skips the duplicate endpoint frame
      for (let i = 0; i < totalFrames; i += 1) {
        renderSpinFrame(i);

        if (i % 5 === 0 || i === totalFrames - 1) {
          const pct = Math.min(100, Math.round(((i + 1) / totalFrames) * 100));
          loaderEl.textContent = sDict.videoRendering(pct);
          btn.textContent = sDict.savingPct(pct);
        }

        const targetTime = t0 + (i + 1) * frameIntervalMs;
        const waitMs = Math.max(0, targetTime - performance.now());
        await new Promise((r) => setTimeout(r, waitMs));
      }

      recorder.stop();
      await stopped;
      stream.getTracks().forEach((tr) => tr.stop());

      blob = new Blob(chunks, { type: mimeType.split(";")[0] });
      ext = mimeType.includes("mp4") ? "mp4" : "webm";
    }
    const filename = `3d-studio-${state.mode}-${motion}-${outW}x${outH}.${ext}`;
    const sizeKb = Math.max(1, Math.round(blob.size / 1024));
    window.__lastVideoExport = { size: blob.size, type: blob.type, filename, frames: totalFrames };
    btn.dataset.lastExport = `${ext.toUpperCase()} ${sizeKb}KB ${totalFrames}f`;

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
    trackEvent("studio3d_export_video", { mode: state.mode, motion, durationSec, bgMode, ext });
  } catch (err) {
    loaderEl.hidden = false;
    loaderEl.textContent = sDict.videoErr(err?.message || err);
    await new Promise((r) => setTimeout(r, 2500));
  } finally {
    rootGroup.rotation.y = startRotY;
    rootGroup.position.y = startPosY;
    applySweepPhase(false, 0);
    renderer.setPixelRatio(prevPixelRatio);
    renderer.setSize(prevW, prevH, false);
    composer.setSize(prevW, prevH);
    bloomPass.setSize(prevW, prevH);
    camera.aspect = prevW / prevH;
    camera.fov = prevFov;
    camera.updateProjectionMatrix();
    renderSceneFrame(false);
    state.autoSpin = prevAutoSpin;
    state.isRecordingVideo = false;
    btn.disabled = false;
    btn.textContent = prevBtnText;
    loaderEl.hidden = true;
  }
});

// High-Res Transparent PNG Export
$("download-png-btn").addEventListener("click", () => {
  const [wStr, hStr] = ($("export-size").value || "2048x2048").split("x");
  const outW = Number(wStr) || 2048;
  const outH = Number(hStr) || 2048;

  const prevW = well.clientWidth || 640;
  const prevH = well.clientHeight || 460;
  const prevPixelRatio = renderer.getPixelRatio();
  const prevFov = camera.fov;

  renderer.setPixelRatio(1);
  renderer.setSize(outW, outH, false);
  composer.setSize(outW, outH);
  bloomPass.setSize(outW, outH);
  camera.aspect = outW / outH;
  camera.fov = 36;
  camera.updateProjectionMatrix();
  renderer.setClearColor(0x000000, 0);
  renderSceneFrame(!state.wetStage && !state.neonBloom);

  canvas.toBlob((blob) => {
    renderer.setPixelRatio(prevPixelRatio);
    renderer.setSize(prevW, prevH, false);
    composer.setSize(prevW, prevH);
    bloomPass.setSize(prevW, prevH);
    camera.aspect = prevW / prevH;
    camera.fov = prevFov;
    camera.updateProjectionMatrix();
    renderSceneFrame(false);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `3d-studio-${state.mode}-${outW}x${outH}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    trackEvent("studio3d_export_png", { mode: state.mode, size: `${outW}x${outH}` });
  }, "image/png");
});

const labels = {
  ko: ["앞면 원본 색상 유지", "프로젝트 저장", "불러오기", "프로젝트 파일을 저장했습니다.", "프로젝트를 열었습니다.", "파일 형식과 크기(최대 64MB)를 확인해 주세요.", "모델을 저장하지 못했습니다. 로고나 텍스트를 확인해 주세요.", "색상 없이 형상만 저장 · 긴 변 100mm 기준", "작업에 사용한 이미지 또는 사용자 글꼴이 파일에 포함됩니다."],
  en: ["Keep original face colors", "Save project", "Open project", "Project saved.", "Project opened.", "Check the file format and size (64 MB max).", "Model export failed. Check your artwork.", "Geometry only · 100 mm longest side", "Includes the image or custom font used in the project."],
  ja: ["表面の元の色を保持", "プロジェクト保存", "読み込む", "保存しました。", "読み込みました。", "形式とサイズ（最大64MB）を確認してください。", "モデルを書き出せません。入力を確認してください。", "形状のみ・長辺100mm", "使用した画像またはカスタムフォントが含まれます。"],
  zh: ["保留正面原色", "保存项目", "打开项目", "项目已保存。", "已打开项目。", "请检查文件格式和大小（最大64MB）。", "无法导出模型，请检查内容。", "仅几何形状 · 长边100毫米", "文件包含使用的图片或自定义字体。"],
}[pageLang];
$("original-label").textContent = labels[0];
$("project-save").textContent = labels[1];
$("project-save").title = labels[8];
$("project-open").textContent = labels[2];
$("export-stl").title = labels[7];
const feedback = (msg) => { $("studio-feedback").textContent = msg; };

for (const format of ["glb", "stl"]) {
  const btn = $("export-" + format);
  btn.onclick = async () => {
    btn.disabled = true;
    feedback(format.toUpperCase() + " …");
    try {
      clearTimeout(rebuildTimer);
      check(!state.isRecordingVideo && await rebuildMesh());
      // Export only the centered object, excluding the stage, camera and animation.
      const object = rootGroup.children[0].clone();
      const size = new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());
      const extent = Math.max(size.x, size.y, size.z);
      check(extent > 0 && Number.isFinite(extent));
      let data;
      if (format === "glb") {
        const { GLTFExporter } = await import("three/addons/exporters/GLTFExporter.js");
        data = await new GLTFExporter().parseAsync(object, { binary: true, maxTextureSize: 2048 });
      } else {
        const { STLExporter } = await import("three/addons/exporters/STLExporter.js");
        object.scale.multiplyScalar(100 / extent);
        object.position.multiplyScalar(100 / extent);
        object.updateMatrixWorld(true);
        data = new STLExporter().parse(object, { binary: true });
      }
      check(data.byteLength > 84);
      download(new Blob([data], { type: format === "glb" ? "model/gltf-binary" : "model/stl" }), "zero-logo." + format);
      feedback(format === "stl" ? labels[7] : "GLB · " + (data.byteLength / 1048576).toFixed(2) + " MB");
    } catch { feedback(labels[6]); }
    finally { btn.disabled = false; }
  };
}

const ranges = ["depth", "bevel", "light", "rough", "arch", "wave", "sweep-width", "sweep-speed", "sweep-angle"];
const selects = ["video-motion", "video-duration", "video-bg", "export-size"];
const effects = { "spin-toggle": "autoSpin", "sweep-toggle": "lightSweep", "bloom-toggle": "neonBloom", "wet-stage-toggle": "wetStage" };
async function captureLogo() {
  const isText = state.mode === "text";
  check(!isText || $("text-input").value.length <= 4096);
  const font = isText && state.fontKey === "__custom__" ? fontFile : null;
  const logo = !isText && logoAsset ? logoAsset.file : null;
  return {
    mode: state.mode, text: isText ? $("text-input").value : "",
    fontKey: isText ? state.fontKey : "blackhan", icon: state.iconKey, material: state.matKey,
    front: state.frontColor, side: state.sideColor, roughness: state.roughness, original: $("original-color").checked,
    background: document.querySelector(".bg-pill.is-active")?.dataset.bg || "checker",
    view: document.querySelector(".cam-btn.is-active[data-cam]")?.dataset.cam || "hero",
    camera: camera.position.toArray(), target: controls.target.toArray(), rotation: rootGroup.rotation.y,
    ranges: ranges.map((name) => Number($(name + "-range").value)),
    selects: selects.map((name) => $(name).value), seamless: $("video-seamless").checked,
    effects: Object.values(effects).map((key) => state[key]),
    logo: await encodeAsset(logo), font: await encodeAsset(font),
  };
}

async function restoreLogo(p) {
  check(["svg", "text"].includes(p.mode) && typeof p.text === "string" && p.text.length <= 4096);
  check((p.mode === "text" && !p.logo) || (p.mode === "svg" && !p.font));
  check(Object.hasOwn(MATERIALS, p.material) && Object.hasOwn(ICON_SVGS, p.icon));
  check(Object.hasOwn(CAM_PRESETS, p.view) && ["checker", "light", "dark"].includes(p.background));
  check(Number.isFinite(p.roughness) && p.roughness >= 0 && p.roughness <= 1);
  check([p.front, p.side].every((hex) => /^#[a-f0-9]{6}$/i.test(hex)));
  check([p.camera, p.target].every((v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite)));
  check(Number.isFinite(p.rotation) && Array.isArray(p.effects) && p.effects.length === 4);
  ranges.forEach((name, i) => {
    const input = $(name + "-range"), value = p.ranges[i];
    check(Number.isFinite(value) && value >= Number(input.min) && value <= Number(input.max));
  });
  selects.forEach((name, i) => check([...$(name).options].some((o) => o.value === p.selects[i])));
  const custom = decodeAsset(p.font, true);
  check(custom ? p.fontKey === "__custom__" : Object.hasOwn(FONT_URLS, p.fontKey));
  const font = custom && opentype.parse(await custom.arrayBuffer());
  if (p.mode === "text" && !custom) await getActiveFont(p.fontKey);
  const asset = p.logo && await prepareLogo(decodeAsset(p.logo));
  clearTimeout(rebuildTimer);
  if (custom) installFont(custom, font);
  state.fontKey = $("font-select").value = p.fontKey;
  state.iconKey = p.icon;
  setLogo(asset);
  $("original-color").checked = Boolean(p.original);
  $("text-input").value = p.text;
  state.matKey = p.material;
  document.querySelectorAll(".mat-chip").forEach((b) => b.classList.toggle("is-active", b.dataset.mat === p.material));
  state.frontColor = $("front-color").value = p.front;
  state.sideColor = $("side-color").value = p.side;
  ranges.forEach((name, i) => {
    const input = $(name + "-range");
    input.value = p.ranges[i];
    input.dispatchEvent(new Event("input"));
  });
  clearTimeout(rebuildTimer);
  // Glass and liquid presets allow values below the manual slider minimum.
  state.roughness = p.roughness;
  $("rough-val").textContent = p.roughness.toFixed(2);
  selects.forEach((name, i) => { $(name).value = p.selects[i]; });
  state.videoMotion = $("video-motion").value;
  $("video-seamless").checked = Boolean(p.seamless);
  document.querySelectorAll(".bg-pill").forEach((b) => { if (b.dataset.bg === p.background) b.click(); });
  document.querySelectorAll("[data-cam]").forEach((b) => { if (b.dataset.cam === p.view) b.click(); });
  camera.position.fromArray(p.camera);
  controls.target.fromArray(p.target);
  controls.update();
  state.spinBaseRotY = rootGroup.rotation.y = p.rotation;
  state.spinBasePosY = rootGroup.position.y = 0;
  state.spinStartTime = state.sweepStartTime = performance.now();
  Object.entries(effects).forEach(([id, key], i) => {
    state[key] = Boolean(p.effects[i]);
    $(id).classList.toggle("is-active", state[key]);
  });
  selectMode(p.mode);
  check(await rebuildMesh());
}
bindProjects("logo", captureLogo, restoreLogo, (key) => labels[{ saved: 3, loaded: 4, error: 5 }[key]], feedback);

updateLightAngle();
rebuildMesh();
