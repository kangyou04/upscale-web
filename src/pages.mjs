import { COPY, HREFLANG, HTML_LANG, LANG_PATHS, SUPPORTED_LANGS } from "./i18n.mjs";
import { ORT_VERSION } from "./ort-version.mjs";
import { I18N as MOTION_GIF_I18N } from "../public/motion-gif/i18n.js";

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildHead({
  lang,
  origin,
  title,
  description,
  keywords,
  faqItems,
  canonicalPath,
  alternatePaths = LANG_PATHS,
  env,
  ogImagePath = "/assets/demo-hd.jpg",
  privatePage = false,
}) {
  const canonicalUrl = `${origin}${canonicalPath}`;
  const altLinks = alternatePaths
    ? [
        ...SUPPORTED_LANGS.map(
          (code) => `<link rel="alternate" hreflang="${HREFLANG[code]}" href="${escapeHtml(`${origin}${alternatePaths[code] || LANG_PATHS[code]}`)}">`,
        ),
        `<link rel="alternate" hreflang="x-default" href="${escapeHtml(`${origin}${alternatePaths.ko || "/"}`)}">`,
      ].join("\n  ")
    : "";

  const googleCode = (env?.GOOGLE_SITE_VERIFICATION || "OJrdWqHQaWa2qHXWT5R6n-8FOEnZn3HNh9u1pYyng5Y").trim();
  const naverCode = (env?.NAVER_SITE_VERIFICATION || "be29e182c1531bf83099b3cb178e2236083c2649").trim();
  const googleVerify = googleCode
    ? `<meta name="google-site-verification" content="${escapeHtml(googleCode)}">`
    : "";
  const naverVerify = naverCode
    ? `<meta name="naver-site-verification" content="${escapeHtml(naverCode)}">`
    : "";
  const keywordsMeta = keywords ? `<meta name="keywords" content="${escapeHtml(keywords)}">` : "";

  const structuredGraph = [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: COPY[lang].siteName,
      description,
      url: canonicalUrl,
      applicationCategory: "MultimediaApplication",
      operatingSystem: "Any",
      inLanguage: HTML_LANG[lang],
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
    },
  ];
  if (Array.isArray(faqItems) && faqItems.length > 0) {
    structuredGraph.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faqItems.map(([q, a]) => ({
        "@type": "Question",
        name: q,
        acceptedAnswer: {
          "@type": "Answer",
          text: a,
        },
      })),
    });
  }
  const jsonLd = JSON.stringify(structuredGraph.length === 1 ? structuredGraph[0] : structuredGraph).replace(/</g, "\\u003c");

  const cfBeaconToken = (env?.CF_WEB_ANALYTICS_TOKEN || "8acdb8e3ed534e3a96d5d813c29ad0c6").trim();
  const isLocalOrigin = origin.includes("127.0.0.1") || origin.includes("localhost");
  const cfBeaconTag =
    !privatePage && !isLocalOrigin && cfBeaconToken
      ? `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "${escapeHtml(cfBeaconToken)}"}'></script>`
      : "";
  const umamiWebsiteId = (env?.UMAMI_WEBSITE_ID || "0700b38c-729c-49a8-9ea6-ea8f18407206").trim();
  const umamiSrc = (env?.UMAMI_SRC || "https://cloud.umami.is/script.js").trim();
  const umamiTag =
    !privatePage && !isLocalOrigin && umamiWebsiteId
      ? `<script defer src="${escapeHtml(umamiSrc)}" data-website-id="${escapeHtml(umamiWebsiteId)}"></script>`
      : "";

  return `<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  ${keywordsMeta}
  <meta name="robots" content="${privatePage ? "noindex, nofollow" : "index, follow, max-image-preview:large"}">
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
  ${altLinks}
  ${googleVerify}
  ${naverVerify}
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${escapeHtml(COPY[lang].siteName)}">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}">
  <meta property="og:image" content="${escapeHtml(`${origin}${ogImagePath}`)}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:locale" content="${HTML_LANG[lang].replace("-", "_")}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <meta name="twitter:image" content="${escapeHtml(`${origin}${ogImagePath}`)}">
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="icon" type="image/png" sizes="192x192" href="/assets/icon-192.png">
  <link rel="apple-touch-icon" sizes="180x180" href="/assets/apple-touch-icon.png">
  <link rel="manifest" href="/manifest.webmanifest?lang=${escapeHtml(lang)}">
  <meta name="theme-color" content="#0b0c0f">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
  ${lang === "ko" ? `<link rel="stylesheet" crossorigin href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">` : ""}
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600${lang === "ja" ? "&family=Noto+Sans+JP:wght@400;500;700" : ""}${lang === "zh" ? "&family=Noto+Sans+SC:wght@400;500;700" : ""}&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/css/app.css">
  <script>(function(){try{var t=localStorage.getItem("ai-photo-upscale.theme");document.documentElement.dataset.theme=t==="light"?"light":"dark";${!privatePage ? 'if(location.pathname==="/"&&!/[?&]lang=/.test(location.search)){var l=localStorage.getItem("ai-photo-upscale.lang");if(l==="en"||l==="ja"||l==="zh"){location.replace("/"+l+location.search+location.hash);}}' : ""}}catch(e){document.documentElement.dataset.theme="dark";}})();</script>
  <script type="application/ld+json">${jsonLd}</script>
  ${cfBeaconTag}
  ${umamiTag}
</head>`;
}

const APP_OG_META = {
  lyric: {
    ko: { title: "무료 리릭 뮤직 비디오 메이커 | Zero Work Studio", desc: "브라우저에서 음원과 SRT 가사·커버 이미지로 쇼츠·유튜브 리릭비디오를 무료 제작하세요" },
    en: { title: "Free Browser Lyric Video Maker | Zero Work Studio", desc: "Create music lyric videos directly in your browser from audio, SRT lyrics, and cover art" },
    ja: { title: "無料リリック動画メーカー | Zero Work Studio", desc: "ブラウザだけで音源とSRT歌詞からショート・YouTube用リリック動画を無料作成" },
    zh: { title: "免费在线歌词视频制作 | Zero Work Studio", desc: "在浏览器中直接用音频、SRT 歌词与封面图片免费制作歌词视频" },
  },
  voice: {
    ko: { title: "무료 AI 성우 · 자막(SRT) 생성기 | Zero Work Studio", desc: "브라우저에서 한국어·다국어 AI 성우 음성과 오타 0% 싱크 자막(SRT)을 무료로 한 번에 완성하세요" },
    en: { title: "Free AI Voiceover & Exact SRT Generator | Zero Work Studio", desc: "Generate natural AI voiceovers and exact-sync SRT subtitles locally in your browser" },
    ja: { title: "無料AIナレーション・SRT字幕生成 | Zero Work Studio", desc: "ブラウザ内でAI音声ナレーションと高精度SRT字幕を無料・一括作成" },
    zh: { title: "免费 AI 配音与 SRT 字幕生成器 | Zero Work Studio", desc: "在浏览器中免费生成自然 AI 配音与精准同步 SRT 字幕" },
  },
  "3d": {
    ko: { title: "무료 3D 텍스트 · 로고 PNG · 회전 영상 메이커 | Zero Work Studio", desc: "한글·영어 3D 입체 글자와 로고를 골드·크롬·유리 재질과 빛 스윕으로 1초 만에 만들고 투명 PNG·영상으로 저장하세요" },
    en: { title: "Free 3D Text & Logo PNG / Video Maker | Zero Work Studio", desc: "Create 3D gold, chrome, and glass typography or logos with light sweep and export transparent PNGs or spin videos" },
    ja: { title: "無料3Dテキスト・ロゴPNG・回転動画メーカー | Zero Work Studio", desc: "ブラウザで立体3D文字やロゴを作成し、透過4K PNGや回転動画で即保存" },
    zh: { title: "免费 3D 立体文字与标志视频制作 | Zero Work Studio", desc: "在浏览器中制作 3D 金属/玻璃立体文字与标志，一键导出透明 PNG 或旋转视频" },
  },
  camera: {
    ko: { title: "무료 3D 카메라 프롬프트 스튜디오 (100종 무빙 · 16종 날씨) | Zero Work Studio", desc: "100종 3D 카메라 무빙과 360° 무한 각도·16종 실시간 날씨 FX를 시뮬레이션하고 AI 영상 영문 프롬프트를 1초 만에 복사하세요" },
    en: { title: "Free 3D Camera Prompt Studio (100 Moves · 16 Weather FX) | Zero Work Studio", desc: "Preview 100 3D camera moves, 360° angles, and 16 real-time weather FX to copy AI video prompts in 1 second" },
    ja: { title: "無料3Dカメラプロンプトスタジオ（100種ムーブ・16種天候FX）| Zero Work Studio", desc: "100種の3Dカメラワークと360°アングル・16種天候FXをプレビューし、AI動画用英語プロンプトを即コピー" },
    zh: { title: "免费 3D 相机运镜提示词工作室（100 种运镜 · 16 种天气）| Zero Work Studio", desc: "实时预览 100 种 3D 相机运镜、360° 视角与 16 种天气特效，一键复制 AI 视频英文提示词" },
  },
  ideogram: {
    ko: { title: "Ideogram 4.6 Local Studio (무료 로컬 GPU 4K 생성 · 정밀 편집) | Zero Work Studio", desc: "로컬 PC ComfyUI 위에서 복잡한 노드 연결 없이 Ideogram 4.6 Dev 4K 이미지 생성과 최대 3장 참조 정밀 편집을 무료 무제한으로 실행하세요" },
    en: { title: "Ideogram 4.6 Local Studio (Free Local GPU 4K Generation & Editing) | Zero Work Studio", desc: "Run Ideogram 4.6 Dev 4K text-to-image and 3-image multi-turn precision editing locally on ComfyUI with zero node wiring" },
    ja: { title: "Ideogram 4.6 Local Studio（無料ローカルGPU 4K生成・精密編集）| Zero Work Studio", desc: "ローカルPCのComfyUI上で複雑なノード接続なしにIdeogram 4.6 Dev 4K画像生成と最大3枚参照の精密編集を無料実行" },
    zh: { title: "Ideogram 4.6 Local Studio（免费本地 GPU 4K 生成与精细编辑）| Zero Work Studio", desc: "在本地 ComfyUI 上无需复杂节点连接，免费无限运行 Ideogram 4.6 Dev 4K 图像生成与最多 3 图参考精细编辑" },
  },
  "depth-3d": {
    ko: { title: "3D 입체 사진 · 패럴랙스 영상 메이커 | Zero Work Studio", desc: "사진 1장을 브라우저 로컬 AI 깊이맵으로 3D 입체 패럴랙스 영상과 인터랙티브 씬으로 즉시 변환하세요" },
    en: { title: "3D Depth Photo & Parallax Video Maker | Zero Work Studio", desc: "Turn a single photo into a 3D depth parallax video directly in your browser with local AI depth estimation" },
    ja: { title: "3D立体写真・パララックス動画メーカー | Zero Work Studio", desc: "1枚の写真をブラウザ内ローカルAI深度推定で3Dパララックス動画へ即変換" },
    zh: { title: "3D 立体照片与视差视频制作 | Zero Work Studio", desc: "在浏览器中使用本地 AI 深度估计，一键将单张照片转为 3D 视差视频" },
  },
  "motion-gif": {
    ko: { title: "무료 움직이는 GIF · 스티커 모션 메이커 | Zero Work Studio", desc: "사진 1장 스티커 모션(12종 루프·모양 크롭·테두리), 여러 장 사진 움짤, 동영상 GIF 변환까지 브라우저에서 무료 무제한 제작" },
    en: { title: "Free Motion GIF & Sticker Maker | Zero Work Studio", desc: "Create looping sticker animations (12 FX, shape crop, outlines), photo-to-GIF slideshows, and video-to-GIF clips locally in your browser" },
    ja: { title: "無料動くGIF・ステッカーモーションメーカー | Zero Work Studio", desc: "1枚画像の12種ループモーション・切り抜き枠・複数画像GIF・動画GIF変換をブラウザで無料無制限に作成" },
    zh: { title: "免费动态 GIF 与贴纸动效制作 | Zero Work Studio", desc: "在浏览器内免费无限制作单图 12 种循环贴纸动效、多图合成 GIF 与视频转 GIF" },
  },
};

const APP_OG_IMAGES = {
  lyric: "/assets/og-lyric.jpg",
  voice: "/assets/og-voice.jpg",
  "3d": "/assets/og-3d.jpg",
  camera: "/assets/og-camera.jpg",
  ideogram: "/assets/og-ideogram.jpg",
  "depth-3d": "/assets/og-depth3d.jpg",
  "motion-gif": "/assets/og-motion-gif.jpg",
};

const HOME_SEO_TOOLS = {
  "remove-bg": {
    mode: "remove-bg",
    ogImage: "/assets/demo-hd.jpg",
    copy: {
      ko: {
        title: "무료 배경 제거 AI · 투명 PNG 누끼 따기 | Zero Work Studio",
        desc: "설치·가입·워터마크 없이 브라우저에서 1초 만에 사진 배경 삭제와 머리카락 정밀 투명 PNG 누끼를 무료 무제한으로 처리하세요.",
        keywords: "무료 배경 제거, 배경 삭제 AI, 배경이미지 제거, 투명 PNG 누끼, 무료 누끼 사이트",
        h1: "무료 AI 배경 제거 · 1초 투명 PNG 누끼 따기",
        lead: "사진을 서버로 올리지 않고 내 기기에서 바로 배경을 지워 고해상도 투명 PNG로 저장합니다. 고화질 표준 모드와 머리카락·털 정밀 모드를 무료 무제한으로 선택할 수 있습니다.",
        navLabel: "무료 배경 제거",
        demoBanner: "배경 제거 모드 준비 완료 · 사진을 올리면 고화질 투명 PNG 누끼를 땁니다",
        demoSpecs: "무료 AI 배경 제거 · 고화질 표준 / 머리카락 정밀 · 투명 PNG 저장",
        shareTitle: "무료 AI 배경 제거 공유하기",
        shareDesc: "설치·가입 없이 브라우저에서 1초 만에 투명 PNG 누끼를 따는 무료 도구를 공유해 보세요",
        stepsHeading: "무료 AI 배경 제거 3단계 사용법",
        steps: [
          ["1. 사진 업로드", "인물·상품·반려동물 사진을 끌어다 놓거나 Ctrl+V로 붙여 넣습니다 (최대 20장 일괄 처리 지원)."],
          ["2. 누끼 모드 선택", "인물·상품 전반에 강한 고화질 표준 모드 또는 잔머리·털 경계에 특화된 정밀 모드를 고릅니다."],
          ["3. 투명 PNG 저장", "배경이 투명하게 분리된 고해상도 PNG를 저장하거나 바로 GIF 스티커로 이어서 제작합니다."],
        ],
        faq: [
          ["무료 배경 제거 AI는 회원가입이나 횟수 제한이 있나요?", "아니요. 회원가입·워터마크·일일 횟수 제한 없이 브라우저 안에서 무료 무제한으로 투명 PNG 배경 제거를 사용할 수 있습니다."],
          ["머리카락이나 반려동물 털처럼 복잡한 경계도 깔끔하게 따지나요?", "네. 고화질 배경 제거 엔진이 머리카락·반려동물 털·반투명 경계까지 정교하게 분리하며, 피사체 특성에 맞춰 두 가지 정밀 모드를 전환해 비교할 수 있습니다."],
        ],
      },
      en: {
        title: "Free AI Background Remover · Transparent PNG Cutout | Zero Work Studio",
        desc: "Remove image backgrounds in 1 second directly inside your browser with zero uploads, no watermarks, and free unlimited transparent PNG exports.",
        keywords: "free background remover, remove bg ai, transparent png cutout, local background removal",
        h1: "Free AI Background Remover · Instant Transparent PNG",
        lead: "Cut out people, products, and fine hair locally inside your browser with zero server uploads and full original resolution.",
        navLabel: "AI Background Remover",
        demoBanner: "Background Remover ready · Upload a photo to export a high-definition transparent PNG cutout",
        demoSpecs: "Free AI Background Remover · HD Standard / Hair & Edge · Transparent PNG",
        shareTitle: "Share Free AI Background Remover",
        shareDesc: "Share this free no-upload browser tool for instant transparent PNG cutouts",
        stepsHeading: "How to Remove Backgrounds in 3 Steps",
        steps: [
          ["1. Upload Photo", "Drop any portrait, product, or pet photo — or paste with Ctrl+V (supports up to 20-image batch)."],
          ["2. Choose Cutout Mode", "Use HD Standard for rich general cutouts or Hair & Edge mode for delicate strands and fur."],
          ["3. Save Transparent PNG", "Download a clean full-resolution transparent PNG or send it straight to our GIF Sticker maker."],
        ],
        faq: [
          ["Is the AI background remover free and unlimited?", "Yes. It runs locally in your browser with no signup, no watermarks, and no daily limit."],
          ["Does it preserve fine hair and fur edges?", "Yes. Both HD Standard and Hair & Edge modes preserve crisp hair, fur, and complex contours at full resolution."],
        ],
      },
      ja: {
        title: "無料AI背景透過・切り抜きツール（透明PNG）| Zero Work Studio",
        desc: "登録不要・透かしなしでブラウザ内で1秒で写真の背景を削除し、高画質な透過PNGを無料無制限で作成できます。",
        keywords: "無料 背景透過, AI 切り抜き, 背景削除 無料, 透明PNG",
        h1: "無料AI背景透過・1秒で透明PNG切り抜き",
        lead: "画像をサーバーへ送信せず端末内のブラウザだけで背景を自動削除。高画質標準と毛先精密モードを無料無制限で切り替えられます。",
        navLabel: "AI背景透過",
        demoBanner: "AI背景透過モード待機中 · 画像をアップロードすると高画質な透過PNGを作成します",
        demoSpecs: "無料AI背景透過 · 高画質標準 / 毛先精密 · 透過PNG保存",
        shareTitle: "無料AI背景透過を共有",
        shareDesc: "サーバー送信なしで1秒で透過PNGを切り抜ける無料ブラウザツールを共有できます",
        stepsHeading: "無料AI背景透過の3ステップ使い方",
        steps: [
          ["1. 画像を追加", "人物・商品・ペットの画像をドラッグ＆ドロップまたはCtrl+Vで貼り付けます（最大20枚一括対応）。"],
          ["2. モード選択", "高画質標準モードと髪の毛・毛先向けの精密モードから被写体に合わせて選べます。"],
          ["3. 透過PNGを保存", "背景が透明になった高画質PNGを保存し、そのままGIFステッカー作成へ送ることもできます。"],
        ],
        faq: [
          ["背景透過は回数制限や透かしがありますか？", "いいえ。登録不要・透かしなし・回数無制限でローカル処理できます。"],
          ["髪の毛やペットの毛もきれいに切り抜けますか？", "はい。高画質標準と毛先精密の2つのAIモードで細かい毛先まできれいに残せます。"],
        ],
      },
      zh: {
        title: "免费 AI 一键抠图去背景 · 透明 PNG | Zero Work Studio",
        desc: "免登录无水印，直接在浏览器本地 1 秒去除图片背景并导出高清透明 PNG，支持发丝级精细抠图。",
        keywords: "免费抠图, AI 去背景, 透明 PNG 抠图, 免费背景移除",
        h1: "免费 AI 一键抠图 · 1秒导出透明 PNG",
        lead: "图片无需上传服务器，在浏览器本地即可快速去除人物与商品背景，支持高清标准与发丝精细两种模式。",
        navLabel: "AI 一键抠图",
        demoBanner: "AI 抠图模式已就绪 · 上传图片即可在本地生成高清透明 PNG",
        demoSpecs: "免费 AI 抠图 · 高清标准 / 发丝精细 · 透明 PNG 导出",
        shareTitle: "分享免费 AI 一键抠图",
        shareDesc: "分享这款免上传、浏览器本地 1 秒导出透明 PNG 的免费抠图工具",
        stepsHeading: "免费 AI 抠图 3 步使用指南",
        steps: [
          ["1. 上传图片", "拖入人物、商品或宠物照片，或按 Ctrl+V 粘贴（支持最多 20 张批量抠图）。"],
          ["2. 选择抠图模式", "可根据主体细节自由切换高清标准模式与发丝精细模式。"],
          ["3. 保存透明 PNG", "下载无损透明背景 PNG，也可一键发送到动态 GIF 贴纸工具继续制作。"],
        ],
        faq: [
          ["AI 抠图是否免费且不限次数？", "是的。全部在浏览器本地运行，无需注册、无水印且不限次数。"],
          ["头发丝或复杂边缘能抠干净吗？", "可以。内置高清标准与发丝精细双模式，可清晰保留头发丝与复杂轮廓。"],
        ],
      },
    },
  },
  "ai-eraser": {
    mode: "erase",
    ogImage: "/assets/demo-hd.jpg",
    copy: {
      ko: {
        title: "무료 AI 이미지 지우개 · 사진 인물·영역·로고 제거 | Zero Work Studio",
        desc: "사진 속 원치 않는 사람·행인·로고·텍스트·잡티를 브러시로 문질러 개별 영역만 감쪽같이 지우고 나머지 원본 화질은 100% 유지하세요.",
        keywords: "AI 영역 지우기, 이미지 지우개, 이미지 인물제거 무료, 사진 사람 지우기, 로고 지우기 무료",
        h1: "무료 AI 이미지 지우개 · 사진 속 인물·영역·로고 제거",
        lead: "지울 부분만 브러시로 칠하면 각 영역을 512×512로 개별 정밀 복원하고 칠하지 않은 배경과 인물은 1픽셀도 건드리지 않습니다. 서버 미전송·무료 무제한입니다.",
        navLabel: "AI 이미지 지우개",
        demoBanner: "AI 지우개 준비 완료 · 사진을 올리고 지울 영역을 브러시로 칠하세요",
        demoSpecs: "무료 AI 이미지 지우개 · 개별 영역 512×512 정밀 복원 · 원본 화질 100% 유지",
        shareTitle: "무료 AI 이미지 지우개 공유하기",
        shareDesc: "사진 속 인물·행인·로고·영역만 브러시로 깔끔하게 지우는 무료 로컬 AI 지우개를 공유해 보세요",
        stepsHeading: "AI 이미지 지우개 3단계 사용법",
        steps: [
          ["1. 사진 불러오기", "인물·행인·로고·글자가 들어간 사진을 올리면 즉시 브러시 캔버스가 활성화됩니다."],
          ["2. 지울 영역 칠하기", "빨간 브러시로 지울 부분을 칠하거나 우하단 마크 자동 선택 버튼을 누릅니다 (우클릭으로 부분 해제)."],
          ["3. 개별 복원 및 저장", "칠한 영역만 주변 텍스처로 자연스럽게 채워지고 칠하지 않은 원본 픽셀은 100% 그대로 보존됩니다."],
        ],
        faq: [
          ["사진 속 여러 사람이나 로고를 동시에 지워도 원본 화질이 안 깨지나요?", "네. 연결된 각 브러시 영역을 따로 잘라 정밀 AI로 복원한 뒤 칠한 부분 안쪽만 합성하므로, 나머지 영역의 원본 화질은 100% 그대로 보존됩니다."],
          ["모서리 워터마크나 로고를 빠르게 지우는 기능이 있나요?", "네. 브러시로 직접 칠하거나 '코너 자동 선택' 버튼으로 네 모서리 영역을 한 번에 지정해 깔끔하게 지울 수 있습니다."],
        ],
      },
      en: {
        title: "Free AI Object & Person Eraser · Image Cleanup | Zero Work Studio",
        desc: "Brush over unwanted people, logos, text, or blemishes in any photo to erase them cleanly in your browser while preserving 100% of untouched pixels.",
        keywords: "free ai eraser, remove person from photo, object remover free, erase watermark local",
        h1: "Free AI Image Eraser · Remove People, Objects & Logos",
        lead: "Paint over any unwanted area and restore each marked region cleanly with local AI inpainting — zero uploads, zero quality loss on the rest of your photo.",
        navLabel: "AI Object Eraser",
        demoBanner: "AI Eraser ready · Upload a photo and brush over any object or person to remove",
        demoSpecs: "Free AI Image Eraser · Per-Region 512×512 Inpainting · 100% Lossless Untouched Pixels",
        shareTitle: "Share Free AI Image Eraser",
        shareDesc: "Share this free local AI tool to erase unwanted people, logos, and objects from photos",
        stepsHeading: "How to Erase Objects in 3 Steps",
        steps: [
          ["1. Load Photo", "Upload any photo with unwanted bystanders, logos, text, or blemishes to activate the mask brush."],
          ["2. Paint Mask", "Brush over one or multiple areas to remove — or click Auto Corner Mark (right-click drag to unmask)."],
          ["3. Restore & Save", "Each marked region is inpainted cleanly locally while all untouched areas remain 100% pixel-identical."],
        ],
        faq: [
          ["Does erasing an area blur the rest of my photo?", "No. Only the painted mask regions are inpainted and blended back; every untouched pixel remains 100% identical to your original image."],
          ["Can I remove multiple people or objects at once?", "Yes. Each painted region is cropped and restored independently for sharp results."],
        ],
      },
      ja: {
        title: "無料AI消しゴム・写真の人物・不要物・ロゴ除去 | Zero Work Studio",
        desc: "写真に写り込んだ人物・通行人・ロゴ・文字をブラシでなぞるだけで自然に消去。元の画質を保ったままブラウザ内で無料処理できます。",
        keywords: "AI 消しゴム 無料, 写真 人物 消す, 不要物 除去 無料, 画像 消しゴム",
        h1: "無料AI画像消しゴム・写真の人物・不要物を自然消去",
        lead: "消したい部分だけをブラシで塗るとローカルAIが自然に補完。塗っていない部分の画質は1ピクセルも劣化しません。",
        navLabel: "AI消しゴム",
        demoBanner: "AI消しゴム待機中 · 写真を読み込み、消したい部分をブラシで塗ってください",
        demoSpecs: "無料AI消しゴム · 領域別512×512精密補完 · 元画質100%保持",
        shareTitle: "無料AI画像消しゴムを共有",
        shareDesc: "写真の人物・不要物・ロゴをブラウザ内だけで自然に消去できる無料AIツールを共有できます",
        stepsHeading: "無料AI消しゴムの3ステップ使い方",
        steps: [
          ["1. 写真を読み込み", "通行人・ロゴ・文字などを消したい写真を選ぶとブラシマスクが有効になります。"],
          ["2. 消したい箇所を塗る", "赤いブラシでなぞるか、右下マーク自動選択ボタンを使います（右ドラッグで塗り消し可能）。"],
          ["3. ローカル補完して保存", "塗った箇所だけを個別に補完し、それ以外の背景や人物は元画質のまま保存されます。"],
        ],
        faq: [
          ["複数の不要物を同時に消しても画質は落ちませんか？", "はい。塗った領域ごとに個別補完して元画像へ合成するため、背景や人物の元の画質はそのまま保たれます。"],
          ["画像はサーバーにアップロードされますか？", "いいえ。すべてブラウザ内で完結します。"],
        ],
      },
      zh: {
        title: "免费 AI 图片橡皮擦 · 消除路人水印与物体 | Zero Work Studio",
        desc: "用画笔涂抹照片中多余的人物、路人、文字或杂物即可本地 AI 无痕消除，未涂抹区域 100% 保持原图画质。",
        keywords: "免费 AI 橡皮擦, 照片去路人, 图片消除笔免费, 局部消除工具",
        h1: "免费 AI 图片橡皮擦 · 一键消除人物、路人与杂物",
        lead: "涂抹想要移除的区域即可通过浏览器本地 AI 引擎精细修复，其余画面像素零损耗，免费不限次数。",
        navLabel: "AI 图片橡皮擦",
        demoBanner: "AI 橡皮擦已就绪 · 上传图片并用画笔涂抹需要消除的区域",
        demoSpecs: "免费 AI 图片橡皮擦 · 分区 512×512 精细修复 · 原图像素 100% 保留",
        shareTitle: "分享免费 AI 图片橡皮擦",
        shareDesc: "分享这款免上传、浏览器本地无痕消除路人与杂物的免费 AI 橡皮擦",
        stepsHeading: "AI 橡皮擦 3 步使用指南",
        steps: [
          ["1. 导入图片", "上传包含路人、标识、文字或瑕疵的照片即可开启红色涂抹画笔。"],
          ["2. 涂抹移除区域", "涂抹一个或多个区域，或点击右下角标识自动选区（右键拖动可擦除选区）。"],
          ["3. 分区修复保存", "每个涂抹区独立修复并精准融合回原图，未涂抹画面画质零损耗。"],
        ],
        faq: [
          ["同时擦除多个区域会让整张照片变模糊吗？", "不会。每个涂抹区域都会独立裁切修复并精准合成回原图，未涂抹部分画质 100% 保留。"],
          ["需要上传照片到服务器吗？", "不需要，完全在您的设备浏览器中本地运行。"],
        ],
      },
    },
  },
  "photo-metadata": {
    mode: "metadata",
    ogImage: "/assets/demo-hd.jpg",
    copy: {
      ko: {
        title: "사진 메타데이터 뷰어 · GPS 위치정보·EXIF·AI 프롬프트 삭제 | Zero Work Studio",
        desc: "사진에 숨겨진 GPS 위치좌표, 카메라 EXIF, Stable Diffusion·ComfyUI AI 프롬프트를 0.01초 만에 확인하고 개인정보를 완전 삭제하세요.",
        keywords: "사진 메타데이터 삭제, 사진 위치정보 제거, EXIF 삭제 무료, AI 프롬프트 확인",
        h1: "사진 메타데이터 뷰어 · GPS 위치정보·EXIF 완전 삭제",
        lead: "SNS·블로그·중고거래에 사진을 올리기 전 숨어 있는 촬영 위치(GPS), 기기 정보, AI 생성 프롬프트를 확인하고 버튼 한 번으로 0건까지 깨끗이 지웁니다.",
        navLabel: "메타데이터 삭제",
        demoBanner: "메타데이터 검사 준비 완료 · JPEG/PNG/WebP 사진을 올리면 EXIF·GPS·AI 프롬프트를 즉시 표시합니다",
        demoSpecs: "무료 메타데이터 뷰어 · GPS/EXIF/AI 프롬프트 0.01초 검사 · 0건 완전 삭제",
        shareTitle: "무료 사진 메타데이터 뷰어·삭제 공유하기",
        shareDesc: "사진 속 GPS 위치정보·EXIF·AI 프롬프트를 즉시 확인하고 0건까지 완전 삭제하는 무료 도구를 공유해 보세요",
        stepsHeading: "사진 메타데이터 확인·삭제 3단계",
        steps: [
          ["1. 사진 선택", "JPEG·PNG·WebP 사진을 올리면 서버 전송 없이 0.01초 만에 EXIF·GPS·AI 프롬프트 태그를 분석합니다."],
          ["2. 숨겨진 정보 확인", "촬영 기기·렌즈·GPS 위치 좌표와 Stable Diffusion/ComfyUI/NovelAI 프롬프트 원문을 확인·복사합니다."],
          ["3. 0건 완전 삭제", "메타데이터 완전 삭제 버튼 한 번으로 모든 개인정보 태그가 제거된 깨끗한 이미지를 내려받습니다."],
        ],
        faq: [
          ["사진 메타데이터를 삭제하면 화질이 떨어지나요?", "아니요. 메타데이터·EXIF·GPS·AI 텍스트 청크만 제거하고 깨끗한 이미지로 즉시 재생성하며, 모든 과정은 내 기기 안에서만 처리됩니다."],
          ["AI 이미지에 숨겨진 프롬프트도 확인할 수 있나요?", "네. Stable Diffusion(A1111), ComfyUI, NovelAI의 PNG 메타데이터 프롬프트를 바로 읽고 복사하거나 완전 삭제할 수 있습니다."],
        ],
      },
      en: {
        title: "Free Photo EXIF & GPS Metadata Viewer / Remover | Zero Work Studio",
        desc: "Inspect hidden GPS coordinates, camera EXIF, and Stable Diffusion / ComfyUI AI prompts in 0.01s and strip all metadata locally before sharing.",
        keywords: "remove exif metadata, strip gps from photo, photo metadata viewer, ai prompt viewer png",
        h1: "Free Photo Metadata Viewer · Strip GPS & EXIF Instantly",
        lead: "Check hidden GPS location, camera details, and embedded AI prompts inside JPEG/PNG/WebP images, then wipe all metadata to 0 tags in one click locally.",
        navLabel: "Metadata Remover",
        demoBanner: "Metadata Inspector ready · Upload a JPEG/PNG/WebP to inspect EXIF, GPS & AI prompts locally",
        demoSpecs: "Free EXIF & GPS Viewer · Instant 0.01s Local Scan · Strip All Metadata to 0 Tags",
        shareTitle: "Share Free Photo Metadata Viewer & Scrubber",
        shareDesc: "Inspect hidden GPS coordinates, EXIF data, and AI prompts, then wipe them to 0 tags locally",
        stepsHeading: "Inspect & Strip Metadata in 3 Steps",
        steps: [
          ["1. Drop Any Image", "Load JPEG, PNG, or WebP files locally to parse camera EXIF, GPS coordinates, and AI chunks in 0.01s."],
          ["2. Review Hidden Tags", "Check privacy-sensitive GPS locations or copy embedded Stable Diffusion, ComfyUI, and NovelAI prompts."],
          ["3. Scrub to 0 Tags", "Click Strip All Metadata to export a clean privacy-safe image without uploading anything to a server."],
        ],
        faq: [
          ["Does my photo leave my computer when inspecting or stripping metadata?", "Never. Parsing and stripping run 100% locally in your browser in milliseconds."],
          ["Can it read embedded AI generation prompts?", "Yes. It reads and strips Stable Diffusion (A1111), ComfyUI, and NovelAI PNG metadata chunks."],
        ],
      },
      ja: {
        title: "写真EXIF・GPS位置情報・AIプロンプト確認＆完全削除 | Zero Work Studio",
        desc: "写真に埋め込まれたGPS位置情報・カメラEXIF・Stable Diffusion/ComfyUIプロンプトを0.01秒で確認し、ボタン1つで完全削除できます。",
        keywords: "写真 EXIF 削除, GPS 位置情報 消す, メタデータ 削除 無料, AI プロンプト 確認",
        h1: "写真メタデータ確認・GPS/EXIF情報を0.01秒で完全削除",
        lead: "SNS投稿前に写真内の位置情報やカメラ情報、AI生成プロンプトをブラウザ内で即チェックし、ワンクリックで完全に消去します。",
        navLabel: "メタデータ削除",
        demoBanner: "メタデータ検査待機中 · 画像を選択するとEXIF・GPS・AIプロンプトを0.01秒で表示します",
        demoSpecs: "無料メタデータ確認 · GPS/EXIF/AIプロンプト即解析 · 0件へ完全削除",
        shareTitle: "無料写真メタデータ確認・削除を共有",
        shareDesc: "写真のGPS位置情報・EXIF・AIプロンプトをブラウザ内で確認し0件まで削除できる無料ツールを共有できます",
        stepsHeading: "メタデータ確認・削除の3ステップ",
        steps: [
          ["1. 写真を選択", "JPEG・PNG・WebP画像を読み込むとサーバー送信なしで0.01秒で内部タグを解析します。"],
          ["2. 位置情報・プロンプト確認", "撮影機種・GPS座標やStable Diffusion/ComfyUI/NovelAIの埋め込みプロンプトを確認・コピーできます。"],
          ["3. ワンクリック完全削除", "メタデータ完全削除を押すだけで個人情報タグ0件の安全な画像を保存できます。"],
        ],
        faq: [
          ["位置情報やEXIF削除は安全ですか？", "はい。画像は外部サーバーへ送信されず、ブラウザ内だけで0件になるまで削除します。"],
          ["AI画像のプロンプトも確認できますか？", "はい。Stable Diffusion・ComfyUI・NovelAIのPNGプロンプトをそのまま確認・削除できます。"],
        ],
      },
      zh: {
        title: "免费照片 EXIF / GPS 隐私元数据查看与一键清除 | Zero Work Studio",
        desc: "0.01秒查看照片隐藏的 GPS 定位、相机 EXIF 及 Stable Diffusion/ComfyUI AI 提示词，一键彻底清除隐私信息。",
        keywords: "清除照片 EXIF, 删除照片定位信息, 图片元数据查看器, PNG AI 提示词查看",
        h1: "免费照片元数据查看 · 0.01秒彻底清除 GPS 与 EXIF",
        lead: "分享图片前一键检测隐藏的拍摄位置、设备参数和 AI 生成提示词，全部在本地浏览器中清除为零。",
        navLabel: "元数据清除",
        demoBanner: "元数据检测已就绪 · 上传 JPEG/PNG/WebP 即可 0.01 秒查看 EXIF、GPS 与 AI 提示词",
        demoSpecs: "免费元数据查看器 · 0.01 秒本地扫描 · 一键彻底清除为零",
        shareTitle: "分享免费照片元数据查看与清除工具",
        shareDesc: "分享这款免上传、0.01 秒检测并彻底清除照片 GPS/EXIF 与 AI 提示词的免费工具",
        stepsHeading: "照片元数据查看与清除 3 步指南",
        steps: [
          ["1. 选择图片", "导入 JPEG、PNG 或 WebP 图片，无需上传即可在 0.01 秒内本地解析所有元数据。"],
          ["2. 查看隐藏信息", "检查拍摄设备、GPS 定位坐标以及 Stable Diffusion/ComfyUI/NovelAI 隐藏提示词并一键复制。"],
          ["3. 一键清零导出", "点击彻底清除元数据，立即下载不含任何隐私标签的干净图片。"],
        ],
        faq: [
          ["清除照片 EXIF 和 GPS 会上传图片吗？", "不会。检测和清除均在本地浏览器瞬间完成，保护您的隐私安全。"],
          ["支持查看 PNG 里的 AI 生成提示词吗？", "支持。可读取并一键清除 Stable Diffusion、ComfyUI 和 NovelAI 嵌入的提示词信息。"],
        ],
      },
    },
  },
  "image-compress": {
    mode: "compress",
    ogImage: "/assets/demo-hd.jpg",
    copy: {
      ko: {
        title: "무료 이미지 용량 줄이기 · 사진 압축 & WebP·JPG·PNG 변환 | Zero Work Studio",
        desc: "화질 저하·서버 업로드 없이 브라우저에서 사진 용량을 최대 90% 줄이고 WebP·JPG·PNG로 최대 20장 일괄 변환하세요. 200KB·500KB·1MB 목표 용량 맞춤을 지원합니다.",
        keywords: "이미지 용량 줄이기, 사진 용량 줄이기, 이미지 압축, png webp 변환, 사진 200kb 줄이기, 무료 이미지 변환",
        h1: "무료 이미지 용량 줄이기 · WebP·JPG·PNG 초고속 압축",
        lead: "사진을 외부 서버에 올리지 않고 내 브라우저 안에서 화질 손실 없이 용량만 최대 90% 이상 줄입니다. 이력서·원서접수용 200KB 맞춤부터 쇼핑몰·블로그용 WebP 일괄 변환(최대 20장 ZIP)까지 무료 무제한입니다.",
        navLabel: "이미지 용량 압축",
        demoBanner: "이미지 용량 압축 준비 완료 · 사진을 올리면 실시간 절감률과 1:1 화질을 바로 비교합니다",
        demoSpecs: "무료 로컬 이미지 압축 · WebP / JPG / PNG · 200KB~1MB 목표 용량 맞춤 · 최대 20장 ZIP",
        shareTitle: "무료 이미지 용량 줄이기 · WebP 변환 공유하기",
        shareDesc: "화질 저하·서버 전송 없이 사진 용량을 줄이고 WebP·JPG·PNG로 일괄 변환하는 무료 도구를 공유해 보세요",
        stepsHeading: "이미지 용량 줄이기 & 포맷 변환 3단계",
        steps: [
          ["1. 사진 업로드 (최대 20장)", "PNG·JPG·WebP 사진을 끌어다 놓거나 4배 업스케일·배경 제거 결과에서 '용량 압축' 버튼을 바로 누릅니다."],
          ["2. 포맷 · 목표 용량 선택", "고압축 투명 지원 WebP, 호환성 높은 JPG, 스마트 경량 PNG 중 고르고 필요 시 200KB·500KB·1MB 상한을 지정합니다."],
          ["3. 1:1 화질 비교 후 저장", "슬라이더와 1:1 픽셀 돋보기로 화질을 확인한 뒤 단건 파일 또는 일괄 ZIP으로 즉시 내려받습니다."],
        ],
        faq: [
          ["이력서나 자격증 원서접수용으로 사진 용량을 200KB 이하로 정확히 맞출 수 있나요?", "네. 목표 용량에서 '200KB 이하'를 선택하면 목표 용량 안에 들어오는 가장 높은 화질을 자동으로 찾아 저장해 주며, 모든 과정은 서버 전송 없이 브라우저 안에서 처리됩니다."],
          ["투명 배경(누끼) PNG도 투명도를 유지한 채 용량을 줄일 수 있나요?", "네. WebP 또는 경량 PNG 모드를 선택하면 투명 알파 채널을 100% 보존하면서 원본 PNG 대비 용량을 대폭 줄일 수 있습니다."],
        ],
      },
      en: {
        title: "Free Image Compressor · WebP, JPG & PNG Batch Converter | Zero Work Studio",
        desc: "Compress PNG, JPG, and WebP images by up to 90% locally in your browser with zero uploads, target KB caps (200KB / 500KB / 1MB), 1:1 pixel inspection, and 20-file ZIP export.",
        keywords: "free image compressor, reduce image size, convert png to webp, compress image to 200kb, batch webp converter",
        h1: "Free Local Image Compressor · WebP, JPG & PNG Converter",
        lead: "Shrink photo file sizes by up to 90% directly in your browser without uploading to any server. Supports transparent WebP, smart quantized PNG, exact 200KB/500KB/1MB size targets, and 20-image batch ZIP downloads.",
        navLabel: "Image Compressor",
        demoBanner: "Image Compressor ready · Drop up to 20 images to shrink file size and compare quality side by side",
        demoSpecs: "Free Local Image Compressor · WebP / JPG / PNG · 200KB–1MB Target Cap · 20-File Batch ZIP",
        shareTitle: "Share Free Local Image Compressor & WebP Converter",
        shareDesc: "Compress PNG, JPG, and WebP photos up to 90% right in your browser with zero uploads",
        stepsHeading: "How to Compress & Convert Images in 3 Steps",
        steps: [
          ["1. Drop Up to 20 Photos", "Load PNG, JPG, or WebP files — or send any 4× upscaled / cutout result directly in one click."],
          ["2. Pick Format & Size Cap", "Choose WebP (smallest + transparency), JPG, or smart-quantized PNG, with optional ≤200KB / ≤500KB / ≤1MB limits."],
          ["3. Inspect 1:1 & Download", "Verify sharpness with the split slider and 1:1 pixel loupe, then save individually or as one batch ZIP."],
        ],
        faq: [
          ["Can I force an image under 200 KB or 500 KB for web forms and portals?", "Yes. Selecting ≤200 KB, ≤500 KB, or ≤1 MB automatically binary-searches the highest visual quality that fits under your target byte limit."],
          ["Does compressing transparent PNGs preserve transparency?", "Yes. Both WebP and smart-quantized PNG preserve full alpha transparency while cutting file sizes dramatically."],
        ],
      },
      ja: {
        title: "無料画像圧縮・サイズ軽量化＆WebP/JPG/PNG一括変換 | Zero Work Studio",
        desc: "サーバー送信なしでブラウザ内で画像容量を最大90%軽量化し、WebP・JPG・PNGへ最大20枚一括変換。履歴書・Web提出向けの200KB/500KB/1MB上限指定にも対応。",
        keywords: "画像圧縮 無料, 写真 容量 小さくする, PNG WebP 変換, 画像 200KB以下, 画像軽量化",
        h1: "無料画像圧縮・WebP / JPG / PNG 高画質軽量化",
        lead: "画像を外部サーバーへ送信せず、ブラウザ内だけで画質を保ったままファイル容量を最大90%削減。200KB・500KB・1MBの目標サイズ指定と最大20枚の一括ZIP保存に対応しています。",
        navLabel: "画像圧縮・WebP変換",
        demoBanner: "画像圧縮モード待機中 · 画像を追加すると削減率と1:1画質をその場で比較できます",
        demoSpecs: "無料ローカル画像圧縮 · WebP / JPG / PNG · 200KB〜1MB上限指定 · 最大20枚一括ZIP",
        shareTitle: "無料画像圧縮・WebP変換ツールを共有",
        shareDesc: "サーバー送信なしで画像容量を大幅削減しWebP・JPG・PNGへ一括変換できる無料ツールを共有",
        stepsHeading: "画像圧縮・フォーマット変換の3ステップ",
        steps: [
          ["1. 画像を追加（最大20枚）", "PNG・JPG・WebPをドラッグ＆ドロップするか、高画質化・背景透過の結果から1クリックで送ります。"],
          ["2. 形式・目標容量を選択", "透過対応のWebP、汎用JPG、軽量PNGから選び、必要に応じて200KB・500KB・1MB上限を指定します。"],
          ["3. 画質を確認して保存", "分割スライダーと1:1ルーペで画質を確認し、単体保存または一括ZIPでダウンロードします。"],
        ],
        faq: [
          ["Web申請や履歴書用に200KB以下へぴったり圧縮できますか？", "はい。「200KB以下」を選ぶと上限内に収まる最高画質を自動探索してローカル保存します。"],
          ["透過PNGの透明背景を残したまま軽量化できますか？", "はい。WebPまたは軽量PNGを選べば透明背景を維持したまま大幅に容量を削減できます。"],
        ],
      },
      zh: {
        title: "免费图片压缩 · 照片体积缩小与 WebP/JPG/PNG 批量转换 | Zero Work Studio",
        desc: "无需上传服务器，在浏览器本地将图片体积压缩最高 90%，支持 WebP、JPG、PNG 批量转换（最多 20 张 ZIP）及 200KB/500KB/1MB 定量压缩。",
        keywords: "免费图片压缩, 照片缩小体积, PNG 转 WebP, 图片压缩到 200KB, 批量图片格式转换",
        h1: "免费本地图片压缩 · WebP / JPG / PNG 无损级瘦身",
        lead: "图片不上传服务器，在本地浏览器内保持清晰画质的同时最高缩减 90% 体积。支持报名证件照 200KB 定量压缩、透明 WebP 转换与最多 20 张批量打包 ZIP。",
        navLabel: "图片体积压缩",
        demoBanner: "图片压缩模式已就绪 · 导入图片即可实时查看节省比例并对比 1:1 细节画质",
        demoSpecs: "免费本地图片压缩 · WebP / JPG / PNG · 200KB–1MB 定量上限 · 最多 20 张批量 ZIP",
        shareTitle: "分享免费本地图片压缩与 WebP 转换工具",
        shareDesc: "分享这款免上传、支持 200KB 定量压缩与 WebP/JPG/PNG 批量转换的免费浏览器工具",
        stepsHeading: "图片压缩与格式转换 3 步指南",
        steps: [
          ["1. 导入图片（最多 20 张）", "拖入 PNG、JPG 或 WebP 图片，或从 4 倍放大、一键抠图结果一键转入压缩模式。"],
          ["2. 选择格式与目标体积", "支持透明高压缩 WebP、高兼容 JPG 与智能量化 PNG，可按需锁定 ≤200KB / ≤500KB / ≤1MB。"],
          ["3. 对比画质并下载", "通过分割滑块与 1:1 像素放大镜确认细节无损后，单张保存或一键打包下载 ZIP。"],
        ],
        faq: [
          ["能将报名证件照精准压缩到 200KB 以下吗？", "可以。选择“≤ 200KB”后会自动二分搜索满足体积上限的最高清晰度，全程在浏览器本地完成。"],
          ["透明抠图 PNG 压缩后还能保留透明背景吗？", "可以。选择 WebP 或智能轻量 PNG 均可完整保留透明通道并显著减小文件体积。"],
        ],
      },
    },
  },
};

const MOTION_GIF_SEO_TOOLS = {
  "gif-to-mp4": {
    mode: "gif2vid",
    ogImage: "/assets/og-motion-gif.jpg",
    copy: {
      ko: {
        title: "무료 GIF 동영상 변환 · 움직이는 GIF를 MP4로 | Zero Work Studio",
        desc: "움직이는 GIF 움짤을 설치·워터마크 없이 브라우저에서 바로 MP4·WebM 동영상으로 무료 변환하세요. 인스타 릴스·유튜브 쇼츠용 2~5회 반복과 배속 조절을 지원합니다.",
        keywords: "gif를 동영상으로 변환, gif mp4 변환 무료, 움짤 동영상 변환, gif 인스타 릴스 변환",
        badge: "무료 무제한 · 서버 미전송 · H.264 MP4 / WebM",
        h1Pre: "움직이는 GIF를 1초 만에 ",
        h1Accent: "MP4·WebM 동영상",
        h1Post: "으로 변환",
        lead: "움짤(.gif)의 프레임별 원래 속도를 그대로 살려 인스타그램 릴스·유튜브 쇼츠·캡컷용 MP4 동영상으로 무료 변환합니다. 반복 횟수(1~5회)와 재생 배속, 배경색까지 바로 설정하세요.",
        navLabel: "GIF → MP4 변환",
        faq: [
          ["GIF를 MP4 동영상으로 바꾸면 인스타그램·유튜브 쇼츠에 바로 올릴 수 있나요?", "네. H.264(avc1) · yuv420p · 짝수 해상도 MP4로 저장되며, 반복 횟수를 2~5회로 선택해 3초 이상으로 맞추면 인스타 릴스·쇼츠·편집기에서 바로 재생됩니다."],
          ["투명 배경 GIF도 깔끔하게 동영상으로 변환되나요?", "네. 다크·화이트·크로마그린·커스텀 배경색을 골라 투명 영역을 원하는 색으로 깔끔하게 채워 변환할 수 있습니다."],
        ],
      },
      en: {
        title: "Free GIF to MP4 Video Converter (Reels & Shorts) | Zero Work Studio",
        desc: "Convert animated GIFs to H.264 MP4 or WebM videos locally in your browser — free, no watermark, with 1–5× loop repeat and speed control for Reels & Shorts.",
        keywords: "gif to mp4 converter free, convert gif to video, animated gif to mp4 local, gif to reels",
        badge: "Free Unlimited · Local Browser · H.264 MP4 / WebM",
        h1Pre: "Convert Animated GIFs into ",
        h1Accent: "MP4 & WebM Videos",
        h1Post: " in 1s",
        lead: "Preserve every frame delay of your GIF and export a clean H.264 MP4 or WebM video with loop repeats (1–5×), playback speed control, and custom background fill.",
        navLabel: "GIF to MP4",
        faq: [
          ["Will the converted MP4 work on Instagram Reels, YouTube Shorts, and video editors?", "Yes. It exports even-dimension H.264 (yuv420p) MP4 video, and you can set 2–5× loop repeats to easily exceed the 3-second minimum length."],
          ["Are my GIF files uploaded to any server?", "No. Decoding and MP4/WebM encoding run 100% locally inside your browser."],
        ],
      },
      ja: {
        title: "無料GIFからMP4動画変換（ループ・速度調整）| Zero Work Studio",
        desc: "動くGIFを登録不要・透かしなしでブラウザ内でMP4・WebM動画に無料変換。Instagramリール・YouTubeショート用のループ回数(1〜5回)と再生速度調整に対応。",
        keywords: "GIF MP4 変換 無料, GIF 動画 変換, 動くGIF 動画化",
        badge: "無料無制限 · ブラウザ内ローカル · H.264 MP4 / WebM",
        h1Pre: "動くGIFを1秒で",
        h1Accent: "MP4・WebM動画",
        h1Post: "に変換",
        lead: "GIFの各フレーム速度をそのまま保ち、SNS投稿や動画編集向けのMP4/WebMへ無料変換。ループ回数(1〜5回)・倍速・背景色も設定できます。",
        navLabel: "GIF → MP4変換",
        faq: [
          ["変換したMP4はInstagramやYouTubeショートにそのまま投稿できますか？", "はい。偶数解像度のH.264 MP4で出力され、ループ回数を2〜5回にすれば3秒以上の動画も簡単に作れます。"],
          ["GIFファイルはサーバーに送信されますか？", "いいえ。すべてお使いのブラウザ内でローカル処理されます。"],
        ],
      },
      zh: {
        title: "免费 GIF 转 MP4 视频工具（循环与倍速）| Zero Work Studio",
        desc: "免安装无水印，直接在浏览器本地将动态 GIF 转为 H.264 MP4 或 WebM 视频，支持 1–5 次循环与播放倍速调节。",
        keywords: "GIF 转 MP4 免费, GIF 转视频, 动图转 MP4 工具",
        badge: "免费无限制 · 浏览器本地 · H.264 MP4 / WebM",
        h1Pre: "1秒将动态 GIF 转为 ",
        h1Accent: "MP4 · WebM 视频",
        h1Post: "",
        lead: "精准保留 GIF 每一帧原始速度，一键导出适配短视频与剪辑软件的 H.264 MP4/WebM，支持循环次数、倍速与透明背景填充。",
        navLabel: "GIF 转 MP4",
        faq: [
          ["转换后的 MP4 能直接发短视频或导入剪辑软件吗？", "可以。导出为标准偶数分辨率 H.264 (yuv420p) MP4，并支持 2–5 次循环凑足 3 秒以上时长。"],
          ["GIF 文件会上传到服务器吗？", "不会，解码与转码全部在浏览器本地完成。"],
        ],
      },
    },
  },
  "video-to-gif": {
    mode: "video",
    ogImage: "/assets/og-motion-gif.jpg",
    copy: {
      ko: {
        title: "무료 동영상 GIF 변환 · MP4·MOV를 고화질 움짤로 | Zero Work Studio",
        desc: "MP4·WebM·MOV 동영상을 길이 제한·서버 업로드 없이 브라우저에서 바로 열어 원하는 구간(최대 10초)을 원본 비율 고화질 GIF 움짤로 무료 변환하세요.",
        keywords: "동영상 GIF 변환 무료, MP4 GIF 변환, 영상 움짤 만들기, MOV GIF 변환",
        badge: "무료 무제한 · 원본 길이 제한 없음 · 서버 미전송",
        h1Pre: "MP4·WebM·MOV 동영상을 ",
        h1Accent: "고화질 GIF 움짤",
        h1Post: "로 변환",
        lead: "30분짜리 긴 영상도 대기 없이 브라우저에서 바로 열고, 원하는 시작 지점부터 최대 10초 구간을 원본 화면비 그대로 64·128·256색 경량 GIF로 저장하세요.",
        navLabel: "동영상 → GIF",
        faq: [
          ["동영상 파일 길이나 용량 제한이 있나요?", "원본 동영상 길이(분) 제한은 없습니다. 로컬 브라우저에서 바로 열리며, 잘라낼 GIF 구간을 최대 10초까지 지정해 변환할 수 있습니다."],
          ["블로그나 카톡에 올리기 좋게 용량을 줄일 수 있나요?", "네. 해상도(320/512/720px), FPS(15~24), 색상 수(64/128/256색)를 조절해 용량을 크게 줄일 수 있습니다."],
        ],
      },
      en: {
        title: "Free Video to GIF Converter (MP4 · WebM · MOV) | Zero Work Studio",
        desc: "Open any MP4, WebM, or MOV video locally with no length cap, trim up to 10 seconds, and export crisp original-aspect-ratio GIFs for free.",
        keywords: "video to gif converter free, mp4 to gif local, mov to gif no upload",
        badge: "Free Unlimited · No Source Length Cap · Local",
        h1Pre: "Convert MP4, WebM & MOV into ",
        h1Accent: "Crisp Animated GIFs",
        h1Post: "",
        lead: "Open any video locally with zero upload wait, choose any start timestamp, and export up to 10 seconds with original aspect ratio and 64/128/256-color compression.",
        navLabel: "Video to GIF",
        faq: [
          ["Is there a maximum source video length?", "No. Even 30+ minute MP4 files open instantly locally, and you can trim any segment up to 10 seconds into a GIF."],
          ["Does it keep my video's original aspect ratio?", "Yes. Landscape, vertical Shorts, and square videos keep their exact original aspect ratio."],
        ],
      },
      ja: {
        title: "無料動画からGIF変換（MP4・WebM・MOV対応）| Zero Work Studio",
        desc: "MP4・WebM・MOV動画を長さ制限やサーバー送信なしでブラウザ内で開き、好きな10秒区間を元の比率のまま高画質GIFに変換できます。",
        keywords: "動画 GIF 変換 無料, MP4 GIF 変換, MOV GIF 作成",
        badge: "無料無制限 · 元動画の長さ制限なし · ローカル処理",
        h1Pre: "MP4・WebM・MOV動画を",
        h1Accent: "高画質GIF",
        h1Post: "に無料変換",
        lead: "長時間の動画も待ち時間ゼロでブラウザ内で開き、好きな開始位置から最大10秒間を元の比率のまま軽量GIFで保存できます。",
        navLabel: "動画 → GIF",
        faq: [
          ["元の動画の長さに制限はありますか？", "ありません。30分以上のMP4でも即座に開け、好きな10秒区間をGIFに書き出せます。"],
          ["容量を軽くできますか？", "はい。横幅・FPS・色数(64/128/256色)で自在に調整できます。"],
        ],
      },
      zh: {
        title: "免费视频转 GIF 动图工具（支持 MP4 · WebM · MOV）| Zero Work Studio",
        desc: "不限原视频时长、无需上传服务器，在浏览器本地截取最长 10 秒 MP4/WebM/MOV 片段并按原比例导出高清轻量 GIF。",
        keywords: "视频转 GIF 免费, MP4 转 GIF, 电影片段做动图",
        badge: "免费无限制 · 不限原视频时长 · 本地处理",
        h1Pre: "免费将 MP4 · WebM · MOV 转为 ",
        h1Accent: "高清 GIF 动图",
        h1Post: "",
        lead: "无需漫长上传，直接打开任意时长视频并自由截取最长 10 秒，保持原始画面比例输出 64/128/256 色轻量 GIF。",
        navLabel: "视频转 GIF",
        faq: [
          ["原视频文件长度有限制吗？", "没有限制。30 分钟以上的 MP4 也能瞬间打开，可自由截取最多 10 秒转为 GIF。"],
          ["如何减小 GIF 体积？", "可在右下角调整宽度、帧率和 64/128/256 色压缩选项。"],
        ],
      },
    },
  },
  "photo-to-gif": {
    mode: "multi",
    ogImage: "/assets/og-motion-gif.jpg",
    copy: {
      ko: {
        title: "무료 여러 장 사진 GIF 만들기 · 사진별 속도 조절 움짤 | Zero Work Studio",
        desc: "사진 2~20장을 한 번에 올려 순서를 바꾸고 각 사진마다 노출 시간(0.05~3.00초)을 따로 조절해 무료 움직이는 GIF 움짤로 1초 만에 완성하세요.",
        keywords: "여러 장 사진 GIF 만들기, 사진 합쳐서 움짤, 사진 GIF 변환 무료, GIF 속도 조절",
        badge: "사진 2~20장 · 각 사진별 속도 조절(0.05~3.00s)",
        h1Pre: "여러 장의 사진을 ",
        h1Accent: "움직이는 GIF 움짤",
        h1Post: "로 합치기",
        lead: "최대 20장의 사진을 드래그해 순서대로 배치하고, 사진마다 개별 노출 시간(0.05~3.00초)과 자막을 넣어 원하는 리듬의 움짤 GIF·WebM으로 바로 저장하세요.",
        navLabel: "여러 장 사진 → GIF",
        faq: [
          ["사진마다 재생 속도를 다르게 설정할 수 있나요?", "네. 각 사진 카드 아래의 −/+ 버튼이나 숫자 입력으로 0.05초~3.00초까지 사진마다 다른 노출 시간을 지정할 수 있습니다. 앞은 천천히, 뒤로 갈수록 빠르게 만드는 연출도 가능합니다."],
          ["최대 몇 장까지 한 번에 합칠 수 있나요?", "한 번에 최대 20장까지 추가해 순서를 바꾸고 바로 GIF 또는 WebM 영상으로 저장할 수 있습니다."],
        ],
      },
      en: {
        title: "Free Multi-Photo to GIF Maker · Per-Frame Speed | Zero Work Studio",
        desc: "Combine 2–20 photos into a looping animated GIF with drag reordering and individual per-photo duration control (0.05–3.00s) directly in your browser.",
        keywords: "photos to gif maker free, combine images into gif, per frame gif speed control",
        badge: "2–20 Photos · Per-Photo Timing (0.05–3.00s)",
        h1Pre: "Combine Multiple Photos into ",
        h1Accent: "Animated GIF Slideshows",
        h1Post: "",
        lead: "Upload up to 20 photos, reorder frames, fine-tune each photo's exact display duration (0.05–3.00s), and export a crisp GIF or WebM locally for free.",
        navLabel: "Photos to GIF",
        faq: [
          ["Can I set a different speed for each individual photo?", "Yes. Every photo card includes −/+ and numeric duration controls from 0.05s to 3.00s so you can slow down highlights or speed up transitions."],
          ["How many photos can I merge into one GIF?", "You can combine between 2 and 20 photos at once with zero server uploads."],
        ],
      },
      ja: {
        title: "無料複数写真からGIF作成・1枚ごと速度調整 | Zero Work Studio",
        desc: "2〜20枚の写真をまとめて読み込み、順番変更や写真ごとの個別表示時間(0.05〜3.00秒)を設定してブラウザ内で無料GIF化できます。",
        keywords: "複数写真 GIF 作成 無料, 画像 結合 GIF, GIF 速度 調整",
        badge: "2〜20枚対応 · 1枚ごと個別速度調整(0.05〜3.00s)",
        h1Pre: "複数の写真をまとめて",
        h1Accent: "動くGIF",
        h1Post: "に作成",
        lead: "最大20枚の写真を並べ替え、各写真ごとに0.05〜3.00秒の表示時間を細かく設定して高画質GIF・WebMを無料で書き出せます。",
        navLabel: "複数写真 → GIF",
        faq: [
          ["写真ごとに表示時間を変えられますか？", "はい。各写真カードの−/＋ボタンや数値入力で0.05〜3.00秒を個別に調整できます。"],
          ["最大何枚まで結合できますか？", "2〜20枚の画像をまとめて1つのGIFに変換できます。"],
        ],
      },
      zh: {
        title: "免费多张图片合成 GIF · 支持单张速度调节 | Zero Work Studio",
        desc: "一次导入 2–20 张图片自由排序，支持为每张图片单独设置停留时间(0.05–3.00秒)，在浏览器本地免费生成动图。",
        keywords: "多图合成 GIF 免费, 照片制作 GIF, GIF 帧速度调节",
        badge: "支持 2–20 张 · 单张独立时长调节(0.05–3.00s)",
        h1Pre: "将多张照片合成为 ",
        h1Accent: "动态 GIF 动图",
        h1Post: "",
        lead: "一次拖入最多 20 张图片自由调整顺序，并为每张照片单独调节 0.05–3.00 秒停留时间，免费导出高清 GIF 与 WebM。",
        navLabel: "多图合成 GIF",
        faq: [
          ["每张图片可以设置不同的停留时间吗？", "可以。左侧每张图片卡片下方都支持 −/+ 与数字输入，范围 0.05–3.00 秒。"],
          ["最多支持多少张图片？", "单次支持 2–20 张图片在浏览器本地合成，无需上传服务器。"],
        ],
      },
    },
  },
  "video-frame-extractor": {
    mode: "frame",
    ogImage: "/assets/og-motion-gif.jpg",
    copy: {
      ko: {
        title: "무료 동영상 프레임 추출 · 동영상 캡처 & AI 영상 마지막 프레임 저장 | Zero Work Studio",
        desc: "MP4·WebM·MOV 동영상에서 화질 저하 없는 원본 해상도(1080p·4K) 무손실 PNG 프레임과 AI 영상 이어붙이기용 마지막 프레임을 서버 업로드 없이 즉시 추출하세요.",
        keywords: "동영상 프레임 추출, 동영상 마지막 프레임 추출, 동영상 고화질 캡처, AI 영상 이어붙이기, 영상 사진 추출 무료",
        badge: "무료 무제한 · 원본 해상도 100% 무손실 PNG · AI 영상 마지막 프레임",
        h1Pre: "동영상 원하는 순간 · ",
        h1Accent: "마지막 프레임을 무손실 PNG",
        h1Post: "로 추출",
        lead: "MP4·WebM·MOV 영상을 서버 전송 없이 브라우저에서 즉시 열어 1프레임(0.03초) 단위로 탐색하고, AI 영상(I2V) 이어붙이기용 마지막 프레임이나 명장면을 원본 화질 그대로 저장하거나 4배 업스케일로 바로 넘기세요.",
        navLabel: "동영상 프레임 추출",
        faq: [
          ["AI 영상(Kling·Hailuo·Runway·Veo) 이어붙이기용 마지막 프레임을 검은 화면 없이 정확히 뽑을 수 있나요?", "네. '⚡ 마지막 프레임 (I2V)' 버튼을 누르면 동영상 종료 직전의 실제 마지막 유효 프레임 위치로 자동 이동하며, ◀ -1프레임 버튼으로 0.03초 단위 미세 조정도 가능합니다."],
          ["프레임을 추출하면 화면 크기가 줄어들거나 화질이 깨지지 않나요?", "전혀 줄어들지 않습니다. 1080p·4K 등 원본 동영상의 가로·세로 픽셀 해상도 100% 그대로 무손실 24비트 PNG(또는 WebP/JPG)로 저장되며, 버튼 한 번으로 4배 AI 업스케일이나 배경 제거 스튜디오로 바로 보낼 수 있습니다."],
        ],
      },
      en: {
        title: "Free Video Frame Extractor · Lossless Last-Frame PNG for AI Video | Zero Work Studio",
        desc: "Extract full-resolution 1080p/4K lossless PNG frames or grab the exact last frame of any MP4, WebM, or MOV video for AI I2V chaining locally in your browser.",
        keywords: "video frame extractor, extract last frame of video, video to png lossless, ai video i2v last frame, grab frame from mp4",
        badge: "Free Unlimited · 100% Native Resolution PNG · 1-Click AI Last Frame",
        h1Pre: "Extract Any Video Moment or ",
        h1Accent: "Exact Last Frame as Lossless PNG",
        h1Post: "",
        lead: "Open any MP4, WebM, or MOV locally with zero upload wait, step frame-by-frame (0.03s), grab the exact final frame for AI Image-to-Video chaining, or send straight to 4× AI Upscale.",
        navLabel: "Video Frame Extractor",
        faq: [
          ["How does the 1-click Last Frame button avoid blank EOF frames for AI video chaining?", "Clicking '⚡ Last Frame (I2V)' seeks precisely to the final decoded video frame just before stream EOF, and you can fine-tune with ◀ -1 Frame / +1 Frame ▶ micro-steps."],
          ["Are extracted frames saved at full 1080p or 4K video resolution?", "Yes. Frames are captured directly from the native video decoder at 100% original pixel dimensions as lossless PNG (or WebP/JPG) with zero downscaling."],
        ],
      },
      ja: {
        title: "無料動画フレーム抽出・AI動画用最終フレーム無劣化PNG保存 | Zero Work Studio",
        desc: "MP4・WebM・MOV動画から元の解像度（1080p・4K）のまま無劣化PNG静止画やAI動画延長（I2V）用の最終フレームをサーバー送信なしで即抽出できます。",
        keywords: "動画 フレーム抽出 無料, 動画 最終フレーム 保存, 動画 静止画 切り出し 高画質, AI動画 延長 最終フレーム",
        badge: "無料無制限 · 元解像度100%無劣化PNG · AI動画用最終フレーム1クリック",
        h1Pre: "動画のベスト瞬間・",
        h1Accent: "最終フレームを無劣化PNG",
        h1Post: "で即抽出",
        lead: "MP4・WebM・MOVをサーバーへ送信せず即座に開き、1フレーム単位（0.03秒）のコマ送りでAI動画（I2V）延長用の最終フレームや静止画を元の解像度そのまま保存・4倍高画質化へ連携できます。",
        navLabel: "動画フレーム抽出",
        faq: [
          ["AI動画（Kling・Hailuo・Runway等）の延長用に最後のフレームを真っ黒にならず抽出できますか？", "はい。「⚡ 最終フレーム (I2V)」ボタンで終了直前の有効な最終フレームへ正確にジャンプし、◀ -1フレームで微調整もできます。"],
          ["4KやフルHD動画の解像度はそのまま保存されますか？", "はい。縮小なしで元動画のピクセル解像度100%のまま無劣化PNG（またはWebP/JPG）として保存され、そのまま4倍AIアップスケールや背景透過へ1クリック転送も可能です。"],
        ],
      },
      zh: {
        title: "免费视频提取帧工具 · AI 视频尾帧无损 PNG 截取 | Zero Work Studio",
        desc: "无需上传服务器，直接在浏览器本地从 MP4、WebM、MOV 视频中按 100% 原始分辨率（1080p/4K）无损提取任意画面或 AI 视频续接（图生视频）所需的最后一帧。",
        keywords: "视频提取帧, 提取视频最后一帧, 视频截图高清无损, AI视频尾帧提取, MP4转PNG序列帧",
        badge: "免费无限制 · 100% 原始分辨率无损 PNG · 一键提取 AI 视频尾帧",
        h1Pre: "按原始画质无损提取视频画面与 ",
        h1Accent: "AI 续接最后一帧 PNG",
        h1Post: "",
        lead: "免上传秒开 MP4·WebM·MOV 视频，支持逐帧（0.03秒）微调与一键定位最后一帧（适配 Kling/Hailuo/Runway/Wan 图生视频续接），支持无损保存或一键送入 4 倍超清放大。",
        navLabel: "视频提取高清帧",
        faq: [
          ["一键提取“最后一帧”会出现黑屏或空白帧吗？", "不会。“⚡ 最后一帧 (I2V)”会自动定位到视频结束前最后一个有效解码画面，并支持 ◀ -1帧 逐帧微调，非常适合 AI 图生视频无缝续接。"],
          ["导出的图片会保持 1080p 或 4K 原始分辨率吗？", "完全保持。直接按视频原始像素尺寸 1:1 导出无损 PNG（或 WebP/JPG），还可一键无损转入 4 倍超清放大或 AI 抠图。"],
        ],
      },
    },
  },
};

export function resolveSeoToolRoute(pathname) {
  const clean = (pathname || "/").replace(/\/+$/, "") || "/";
  const m = clean.match(/^(?:\/(en|ja|zh))?\/([a-z0-9-]+)$/);
  if (!m) return null;
  const lang = m[1] || "ko";
  const slug = m[2];
  if (HOME_SEO_TOOLS[slug]) return { kind: "home", slug, lang };
  if (MOTION_GIF_SEO_TOOLS[slug]) return { kind: "motion-gif", slug, lang };
  return null;
}

function buildToolAlternatePaths(slug) {
  return {
    ko: `/${slug}`,
    en: `/en/${slug}`,
    ja: `/ja/${slug}`,
    zh: `/zh/${slug}`,
  };
}

export function rewriteMotionGifSeoHtml({ html, slug, lang = "ko", origin }) {
  const tool = MOTION_GIF_SEO_TOOLS[slug];
  if (!tool) return html;
  const safeLang = SUPPORTED_LANGS.includes(lang) ? lang : "ko";
  const c = tool.copy[safeLang] || tool.copy.ko;
  const altPaths = buildToolAlternatePaths(slug);
  const canonicalPath = altPaths[safeLang];
  const canonicalUrl = `${origin}${canonicalPath}`;
  const ogImg = `${origin}${tool.ogImage}`;

  const alternatesHtml = SUPPORTED_LANGS.map(
    (code) => `  <link rel="alternate" hreflang="${HREFLANG[code]}" href="${escapeHtml(`${origin}${altPaths[code]}`)}" />`,
  ).join("\n") + `\n  <link rel="alternate" hreflang="x-default" href="${escapeHtml(`${origin}${altPaths.ko}`)}" />`;

  const jsonLd = JSON.stringify([
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: c.title,
      description: c.desc,
      url: canonicalUrl,
      applicationCategory: "MultimediaApplication",
      operatingSystem: "Any",
      inLanguage: HTML_LANG[safeLang],
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: c.faq.map(([q, a]) => ({
        "@type": "Question",
        name: q,
        acceptedAnswer: { "@type": "Answer", text: a },
      })),
    },
  ]).replace(/</g, "\\u003c");

  let out = html;
  const replaceSafe = (source, regex, replacement) => source.replace(regex, () => replacement);
  out = replaceSafe(
    out,
    /<html\s+lang="[^"]*"\s+data-theme="dark">/i,
    `<html lang="${HTML_LANG[safeLang]}" data-theme="dark" data-seo-slug="${slug}" data-initial-mode="${tool.mode}" data-ssr-lang="${safeLang}">`,
  );
  out = out.replace(
    /(<meta\s+name="viewport"[^>]*>)/i,
    (m) => `${m}\n  <base href="/motion-gif/" />`,
  );
  out = replaceSafe(out, /<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(c.title)}</title>`);
  out = replaceSafe(
    out,
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${escapeHtml(c.desc)}" />\n  <meta name="keywords" content="${escapeHtml(c.keywords)}" />`,
  );
  out = replaceSafe(
    out,
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />\n${alternatesHtml}`,
  );
  out = replaceSafe(out, /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`);
  out = replaceSafe(out, /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${escapeHtml(c.title)}" />`);
  out = replaceSafe(out, /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${escapeHtml(c.desc)}" />`);
  out = replaceSafe(out, /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image" content="${escapeHtml(ogImg)}" />\n  <meta property="og:locale" content="${HTML_LANG[safeLang].replace("-", "_")}" />`);
  out = replaceSafe(out, /<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image:alt" content="${escapeHtml(c.title)}" />`);
  out = replaceSafe(out, /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${escapeHtml(c.title)}" />`);
  out = replaceSafe(out, /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${escapeHtml(c.desc)}" />`);
  out = replaceSafe(out, /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:image" content="${escapeHtml(ogImg)}" />`);
  out = replaceSafe(out, /<meta\s+name="twitter:image:alt"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:image:alt" content="${escapeHtml(c.title)}" />`);
  if (/<script[^>]*id="motion-gif-jsonld"[\s\S]*?<\/script>/i.test(out)) {
    out = replaceSafe(
      out,
      /<script[^>]*id="motion-gif-jsonld"[\s\S]*?<\/script>/i,
      `<script type="application/ld+json">${jsonLd}</script>`,
    );
  } else {
    out = replaceSafe(
      out,
      /<\/head>/i,
      `  <script type="application/ld+json">${jsonLd}</script>\n</head>`,
    );
  }
  out = replaceSafe(
    out,
    /<div class="hero-badge" data-i18n="heroBadge">[\s\S]*?<\/div>/i,
    `<div class="hero-badge" data-i18n="heroBadge">${escapeHtml(c.badge)}</div>`,
  );
  out = replaceSafe(
    out,
    /<h1><span data-i18n="heroTitlePre">[\s\S]*?<\/h1>/i,
    `<h1><span data-i18n="heroTitlePre">${escapeHtml(c.h1Pre)}</span><span class="accent" data-i18n="heroTitleAccent">${escapeHtml(c.h1Accent)}</span><span data-i18n="heroTitlePost">${escapeHtml(c.h1Post)}</span></h1>`,
  );
  out = replaceSafe(
    out,
    /<p data-i18n="heroDesc">[\s\S]*?<\/p>/i,
    `<p data-i18n="heroDesc">${escapeHtml(c.lead)}</p>`,
  );
  const ssrFaqHtml = c.faq
    .map(([q, a], idx) => `<details class="faq-item" data-seo-faq="1" data-seo-faq-idx="${idx}"${idx === 0 ? " open" : ""}><summary>${escapeHtml(q)}</summary><p>${escapeHtml(a)}</p></details>`)
    .join("\n        ");
  out = replaceSafe(
    out,
    /<div class="faq-list">\s*<details class="faq-item" open>/i,
    `<div class="faq-list">\n        ${ssrFaqHtml}\n        <details class="faq-item">`,
  );
  // Pre-localize footer tool links in SSR HTML for crawlers
  const langPrefix = safeLang === "ko" ? "" : `/${safeLang}`;
  out = replaceSafe(
    out,
    /<a href="\/gif-to-mp4" data-seo-link="gif-to-mp4"[^>]*>[\s\S]*?<\/a>/i,
    `<a href="${langPrefix}/gif-to-mp4" data-seo-link="gif-to-mp4" data-i18n="linkGifToMp4">${escapeHtml(MOTION_GIF_SEO_TOOLS["gif-to-mp4"].copy[safeLang].navLabel)}</a>`,
  );
  out = replaceSafe(
    out,
    /<a href="\/video-to-gif" data-seo-link="video-to-gif"[^>]*>[\s\S]*?<\/a>/i,
    `<a href="${langPrefix}/video-to-gif" data-seo-link="video-to-gif" data-i18n="linkVideoToGif">${escapeHtml(MOTION_GIF_SEO_TOOLS["video-to-gif"].copy[safeLang].navLabel)}</a>`,
  );
  out = replaceSafe(
    out,
    /<a href="\/photo-to-gif" data-seo-link="photo-to-gif"[^>]*>[\s\S]*?<\/a>/i,
    `<a href="${langPrefix}/photo-to-gif" data-seo-link="photo-to-gif" data-i18n="linkPhotoToGif">${escapeHtml(MOTION_GIF_SEO_TOOLS["photo-to-gif"].copy[safeLang].navLabel)}</a>`,
  );
  out = replaceSafe(
    out,
    /<a href="\/remove-bg" data-seo-link="remove-bg"[^>]*>[\s\S]*?<\/a>/i,
    `<a href="${langPrefix}/remove-bg" data-seo-link="remove-bg" data-i18n="linkRemoveBg">${escapeHtml(HOME_SEO_TOOLS["remove-bg"].copy[safeLang].navLabel)}</a>`,
  );
  out = replaceSafe(
    out,
    /<a href="\/ai-eraser" data-seo-link="ai-eraser"[^>]*>[\s\S]*?<\/a>/i,
    `<a href="${langPrefix}/ai-eraser" data-seo-link="ai-eraser" data-i18n="linkAiEraser">${escapeHtml(HOME_SEO_TOOLS["ai-eraser"].copy[safeLang].navLabel)}</a>`,
  );
  out = replaceSafe(
    out,
    /<a href="\/photo-metadata" data-seo-link="photo-metadata"[^>]*>[\s\S]*?<\/a>/i,
    `<a href="${langPrefix}/photo-metadata" data-seo-link="photo-metadata" data-i18n="linkPhotoMeta">${escapeHtml(HOME_SEO_TOOLS["photo-metadata"].copy[safeLang].navLabel)}</a>`,
  );
  out = replaceSafe(
    out,
    /<a href="\/image-compress" data-seo-link="image-compress"[^>]*>[\s\S]*?<\/a>/i,
    `<a href="${langPrefix}/image-compress" data-seo-link="image-compress" data-i18n="linkImgCompress">${escapeHtml(HOME_SEO_TOOLS["image-compress"].copy[safeLang].navLabel)}</a>`,
  );
  out = replaceSafe(
    out,
    /<a href="\/video-frame-extractor" data-seo-link="video-frame-extractor"[^>]*>[\s\S]*?<\/a>/i,
    `<a href="${langPrefix}/video-frame-extractor" data-seo-link="video-frame-extractor" data-i18n="linkFrameExtract">${escapeHtml(MOTION_GIF_SEO_TOOLS["video-frame-extractor"].copy[safeLang].navLabel)}</a>`,
  );
  out = replaceSafe(
    out,
    /<a href="\/" data-i18n="footerHome">[\s\S]*?<\/a>/i,
    `<a href="${safeLang === "ko" ? "/" : `/${safeLang}`}" data-i18n="footerHome">${escapeHtml(safeLang === "ko" ? "AI 사진 업스케일 · 누끼" : safeLang === "ja" ? "AI画像高画質化・背景透過" : safeLang === "zh" ? "AI 图片放大与抠图" : "AI Photo Upscale & Cutout")}</a>`,
  );
  out = replaceSafe(
    out,
    /<link\s+rel="manifest"\s+href="\/manifest\.webmanifest"\s*\/?>/i,
    `<link rel="manifest" href="/manifest.webmanifest?lang=${safeLang}" />`,
  );
  out = out.replace(
    /<a\s+href="(\/[^"?]+)"\s+data-substudio-link="([^"]+)"/gi,
    (_, _oldHref, base) => `<a href="${base}?lang=${safeLang}" data-substudio-link="${base}"`,
  );
  const mgDict = MOTION_GIF_I18N[safeLang] || MOTION_GIF_I18N.ko;
  const heroOverrideKeys = new Set(["heroBadge", "heroTitlePre", "heroTitleAccent", "heroTitlePost", "heroDesc"]);
  out = out.replace(
    /<([a-z0-9]+)\b([^>]*?\sdata-i18n="([A-Za-z0-9_]+)"[^>]*)>([\s\S]*?)<\/\1>/gi,
    (full, tag, attrs, key) => {
      if (heroOverrideKeys.has(key)) return full;
      const translated = mgDict[key];
      if (typeof translated !== "string") return full;
      return `<${tag}${attrs}>${escapeHtml(translated)}</${tag}>`;
    },
  );
  if (typeof mgDict.backStudio === "string") {
    out = replaceSafe(
      out,
      /<a class="brand" href="\/" data-i18n="backStudio">[\s\S]*?<\/a>/i,
      `<a class="brand" href="${safeLang === "ko" ? "/" : `/${safeLang}`}" data-i18n="backStudio">${escapeHtml(mgDict.backStudio)}</a>`,
    );
  }
  if (typeof mgDict.capPlaceholder === "string") {
    out = replaceSafe(
      out,
      /id="inp-caption"([^>]*?)placeholder="[^"]*"/i,
      `id="inp-caption"$1placeholder="${escapeHtml(mgDict.capPlaceholder)}"`,
    );
  }
  const initialStageTitle =
    tool.mode === "frame"
      ? mgDict.frameTitle
      : tool.mode === "gif2vid"
        ? mgDict.gif2vidTitle
        : tool.mode === "video"
          ? mgDict.videoPresetTitle
          : (mgDict.presets?.bounce?.[0] || "Motion GIF");
  const initialStageMeta =
    tool.mode === "frame"
      ? mgDict.frameWaiting
      : tool.mode === "gif2vid"
        ? mgDict.gif2vidWaiting
        : tool.mode === "video"
          ? mgDict.videoWaiting
          : "512×512 · 20fps · 128c · GIF";
  out = replaceSafe(out, /<h2 id="active-preset-name">[\s\S]*?<\/h2>/i, `<h2 id="active-preset-name">${escapeHtml(initialStageTitle)}</h2>`);
  out = replaceSafe(out, /<span id="stage-meta" class="mono stage-meta">[\s\S]*?<\/span>/i, `<span id="stage-meta" class="mono stage-meta">${escapeHtml(initialStageMeta)}</span>`);
  if (typeof mgDict.multiCountTpl === "string") {
    const countTxt = mgDict.multiCountTpl.replace("{n}", "0").replace("{max}", "20");
    out = replaceSafe(out, /<strong id="filmstrip-count">[\s\S]*?<\/strong>/i, `<strong id="filmstrip-count">${escapeHtml(countTxt)}</strong>`);
  }
  if (typeof mgDict.multiSummaryUniform === "string") {
    const sumTxt = mgDict.multiSummaryUniform.replace("{n}", "3").replace("{total}", "1.20").replace("{each}", "0.40");
    out = replaceSafe(
      out,
      /<span id="multi-timing-summary" class="mono multi-summary-text">[\s\S]*?<\/span>/i,
      `<span id="multi-timing-summary" class="mono multi-summary-text">${escapeHtml(sumTxt)}</span>`,
    );
  }
  return out;
}

export function renderHomePage({ lang, origin, env, appParam = "", seoSlug = "", ai20DailyLimit = 0 }) {
  const kandinskyBackend =
    (env?.KANDINSKY_BACKEND || "cloudrun") === "cloudrun" &&
    (env?.KANDINSKY_CLOUDRUN_URL || "https://rkdxodks82--upscale-ai20-gpu-upscalerservice-web.us-east.modal.run") &&
    (env?.KANDINSKY_API_KEY || env?.CLOUDRUN_API_KEY)
      ? "cloudrun"
      : "hf";
  const maxKandinskyOutputSide = kandinskyBackend === "cloudrun" ? 4096 : 8192;
  const t = { ...(COPY[lang] || COPY.ko) };
  t.guideA2 = t.guideA2.replace("{maxOutput}", String(maxKandinskyOutputSide));
  const seoTool = HOME_SEO_TOOLS[seoSlug] || null;
  const seoCopy = seoTool ? (seoTool.copy[lang] || seoTool.copy.ko) : null;
  const alternatePaths = seoTool ? buildToolAlternatePaths(seoSlug) : LANG_PATHS;
  const canonicalPath = alternatePaths[lang] || LANG_PATHS[lang] || "/";
  const appMeta = !seoTool ? (APP_OG_META[appParam]?.[lang] || APP_OG_META[appParam]?.ko || null) : null;
  const ogImagePath = seoTool ? seoTool.ogImage : (APP_OG_IMAGES[appParam] || "/assets/demo-hd.jpg");
  const extraCopy = {
    ko: {
      heroModesPill: `${t.modeUpscale} · ${t.modeRemoveBg} · AI 지우개 · 용량 압축 · 메타데이터`,
      eraserTitle: "AI 이미지 지우개 (영역·인물 제거)",
      eraserBadge: "무료 무제한",
      eraserDesc: "사진 속 원치 않는 인물(행인)·물체·로고·텍스트·잡티를 브러시로 문질러 개별 영역만 깔끔하게 지웁니다. 여러 곳을 동시에 칠해도 각 영역을 512×512로 따로 정밀 복원하고 나머지 원본 화질은 100% 그대로 보존합니다.",
      eraserWhere: "방문자 기기 내부 (미전송)",
      eraserCost: "무료 무제한 (1회 캐시)",
      eraserMode: "자유 브러시 · ✦ 코너 자동 선택",
      eraserBest: "사진 속 인물·행인 제거, 영역 지우기, 로고·잡티 정리",
      metaTitle: "메타데이터 뷰어 · 삭제",
      metaBadge: "0.01초 즉시",
      metaDesc: "사진에 숨겨진 GPS 위치정보(위도·경도), 카메라·렌즈 EXIF, Stable Diffusion·ComfyUI·NovelAI AI 프롬프트를 즉시 확인하고 버튼 한 번으로 개인정보를 0건까지 완전 삭제합니다.",
      metaWhere: "방문자 기기 내부 (미전송)",
      metaCost: "무료 무제한",
      metaMode: "JPEG EXIF · PNG AI 청크 · WebP",
      metaBest: "SNS 업로드 전 GPS 삭제, AI 프롬프트 확인",
      q4: "AI 이미지 지우개로 사진 속 인물이나 특정 영역만 지우면 원본 화질이 뭉개지지 않나요?",
      a4: "아니요. 지울 인물·물체 주변만 개별 512×512 크롭으로 정밀 복원한 뒤 칠한 영역 안쪽만 원본 위에 합성합니다. 브러시로 칠하지 않은 나머지 배경과 인물은 1픽셀도 건드리지 않아 원본 화질이 그대로 유지됩니다.",
      q5: "메타데이터 뷰어에서 어떤 정보를 볼 수 있고, 삭제하면 안전해지나요?",
      a5: "촬영 기기·렌즈·노출값·GPS 위도/경도(지도 위치 포함)와 Stable Diffusion(A1111)·ComfyUI·NovelAI의 숨겨진 AI 프롬프트를 확인할 수 있습니다. '메타데이터 완전 삭제'를 누르면 모든 EXIF·GPS·XMP·AI 프롬프트 청크가 0건으로 제거된 깨끗한 파일이 생성되며, 모든 과정은 내 브라우저 안에서만 처리됩니다.",
      q6: "별도 프로그램 설치나 회원가입 없이 바로 쓸 수 있나요?",
      a6: "네. 프로그램(.exe)이나 확장프로그램 설치, 회원가입 없이 웹 브라우저에서 곧바로 실행됩니다. 처음 접속할 때는 불필요한 데이터를 미리 받지 않으며, 실행한 기능만 브라우저 내부에 자동 캐시되어 다음부터는 대기 없이 즉시 작동합니다.",
    },
    en: {
      heroModesPill: `${t.modeUpscale} · ${t.modeRemoveBg} · AI Eraser · Compress · Metadata`,
      eraserTitle: "AI Eraser",
      eraserBadge: "Free & Unlimited",
      eraserDesc: "Brush over unwanted logos, text, date stamps, or blemishes — or use one-click Auto Corner Mark. Only the masked area is inpainted with a 512×512 context crop while unmasked pixels stay 100% lossless.",
      eraserWhere: "On your device (no upload)",
      eraserCost: "Free unlimited (cached once)",
      eraserMode: "Brush · ✦ Auto Corner Mark",
      eraserBest: "Corner marks, date stamps, blemishes",
      metaTitle: "Metadata Viewer & Scrubber",
      metaBadge: "Instant Local",
      metaDesc: "Inspect hidden GPS coordinates, camera EXIF, and embedded Stable Diffusion, ComfyUI, or NovelAI prompts — then strip all privacy metadata to 0 tags with one click.",
      metaWhere: "On your device (no upload)",
      metaCost: "Free unlimited",
      metaMode: "JPEG EXIF · PNG AI chunks · WebP",
      metaBest: "Remove GPS before posting, inspect AI prompts",
      compressTitle: "Image Compressor & WebP Converter",
      compressBadge: "0.1s Local",
      compressDesc: "Shrink PNG, JPG, and WebP files by up to 90% locally with exact ≤200KB / ≤500KB / ≤1MB target caps, full alpha preservation, and 20-image batch ZIP export.",
      compressWhere: "On your device (no upload)",
      compressCost: "Free unlimited",
      compressMode: "WebP · JPG · Smart PNG · ≤200KB Cap",
      compressBest: "Blog/store speedups, 200KB portal uploads, 4K PNG slimming",
      q4: "Does AI Eraser degrade the rest of my original photo?",
      a4: "No. It restores only the region around your brush mask locally via WebGPU and blends only the masked pixels back onto your full-resolution original. Unmasked areas remain pixel-identical.",
      q5: "What metadata can I inspect and remove?",
      a5: "You can inspect camera make/model, lens, exposure settings, GPS coordinates (with map link), and embedded AI generation prompts from Stable Diffusion (A1111), ComfyUI, and NovelAI. Clicking 'Strip All Metadata' produces a clean file verified to have 0 metadata tags, entirely inside your browser.",
      q6: "Can I use everything right away without installing software or signing up?",
      a6: "Yes. No desktop installer, browser extension, or account is needed. Nothing is pre-downloaded when you open the page — only the tool you actually run is cached once in your browser so subsequent runs start instantly.",
      uiMaskTool: "Mask tool",
      uiPaint: "Paint",
      uiUnmask: "Unmask",
      uiSize: "Size",
      uiAutoCorner: "Auto Corner Mark",
      uiAutoCornerTitle: "Auto-select bottom-right corner mark",
      uiUndo: "Undo",
      uiClear: "Clear",
      uiEditResult: "Edit Result",
      uiEraserHint: "Paint areas to remove · Right-click drag to unmask · Multiple separate areas are cropped individually for crisp restoration.",
      uiMetaEmpty: "Upload an image to inspect EXIF, GPS, and AI prompts locally",
      uiMetaCamera: "📷 Camera & GPS",
      uiMetaPrompt: "🤖 Embedded AI Prompt",
      uiMetaCopyPrompt: "Copy Prompt",
      uiMetaRaw: "View all raw metadata tags",
      uiBatchTitle: "Batch Queue",
      uiBatchRun: "Run Batch",
      uiBatchZip: "Download ZIP",
      uiBatchClear: "Clear Queue",
      uiBatchHint: "Drop up to 20 images to batch-process with the selected mode (Upscale, Remove BG, Compress, Auto Corner Eraser, or Metadata Strip) and download as one ZIP.",
      uiSendCamera: "3D Camera",
      uiSendCameraTitle: "Send result to 3D Camera Studio",
      uiSaveCompare: "Save Before/After",
      uiSaveCompareTitle: "Export a high-resolution Before/After split comparison PNG card at the current divider position",
      uiSendCompress: "Compress",
      uiSendCompressTitle: "Compress result file size or convert to WebP/JPG in one click",
      uiRunBtnCompress: "Compress Image",
      uiRunCompress: "Compressing & optimizing image...",
      uiInstallApp: "Install App",
      uiInstallAppTitle: "Install Zero Work Studio to your home screen or desktop (0 MB extra download)",
      uiAdvertise: "Advertise · Sponsor",
      uiFooterToolsAria: "Direct tool links",
      uiErrNeedMask: "Paint over the area to remove or click Auto Corner Mark first.",
      uiRunStripMeta: "Stripping all metadata...",
      uiRunEraserPrep: "Preparing AI Eraser...",
      uiRunBtnMeta: "Strip All Metadata",
      uiRunBtnErase: "Erase Marked Area",
      uiAnimeInitLabel: "Preparing Anime & Illustration engine...",
    },
    ja: {
      heroModesPill: `${t.modeUpscale} · ${t.modeRemoveBg} · AI消しゴム · 容量圧縮 · メタデータ`,
      eraserTitle: "AI画像消しゴム（人物・不要物・ロゴ除去）",
      eraserBadge: "無料無制限",
      eraserDesc: "写真に写り込んだ不要な人物・通行人・ロゴ・文字・シミをブラシでなぞるだけで自然に消去します。複数箇所を塗っても各領域を512×512で個別補完し、それ以外の元画質を100%保持します。",
      eraserWhere: "端末ブラウザ内（送信なし）",
      eraserCost: "無料無制限（初回キャッシュ）",
      eraserMode: "自由ブラシ · ✦ 右下マーク自動選択",
      eraserBest: "人物・通行人除去、ロゴ・文字・不要物消去",
      metaTitle: "メタデータ確認・完全削除",
      metaBadge: "0.01秒ローカル",
      metaDesc: "写真に埋め込まれたGPS位置情報（緯度・経度）、カメラEXIF、Stable Diffusion・ComfyUI・NovelAIのAIプロンプトを即確認し、ワンクリックで0件まで完全削除します。",
      metaWhere: "端末ブラウザ内（送信なし）",
      metaCost: "無料無制限",
      metaMode: "JPEG EXIF · PNG AIチャンク · WebP",
      metaBest: "SNS投稿前のGPS削除、AIプロンプト確認",
      compressTitle: "画像容量圧縮・WebP/JPG/PNG変換",
      compressBadge: "0.1秒ローカル",
      compressDesc: "画質を保ったまま画像容量を最大90%軽量化。透過WebPや軽量PNG、200KB/500KB/1MB上限指定、最大20枚の一括ZIP保存に対応します。",
      compressWhere: "端末ブラウザ内（送信なし）",
      compressCost: "無料無制限",
      compressMode: "WebP · JPG · 軽量PNG · 200KB上限指定",
      compressBest: "ブログ・EC高速化、Web申請200KB制限、4K PNG軽量化",
      q4: "AI消しゴムで人物や不要物だけ消すと、写真全体の画質が落ちませんか？",
      a4: "いいえ。塗った箇所の周辺だけを512×512で個別補完し、マスク内部のみ元画像へ合成します。塗っていない背景や人物は1ピクセルも劣化しません。",
      q5: "メタデータビューアでどんな情報を確認・削除できますか？",
      a5: "カメラ機種・レンズ・露出設定・GPS座標や、Stable Diffusion(A1111)・ComfyUI・NovelAIの埋め込みプロンプトを確認できます。「メタデータ完全削除」を押すと全タグが0件になった安全な画像をローカル生成します。",
      q6: "ソフトのインストールや会員登録なしですぐ使えますか？",
      a6: "はい。専用アプリや拡張機能のインストール、会員登録は一切不要です。アクセス時に不要なデータを先読みせず、使用した機能だけがブラウザ内に初回自動キャッシュされ、2回目以降は待ち時間なく即動作します。",
      uiMaskTool: "マスクツール",
      uiPaint: "塗る",
      uiUnmask: "マスク消し",
      uiSize: "太さ",
      uiAutoCorner: "右下マーク自動選択",
      uiAutoCornerTitle: "右下のコーナーマーク領域を自動選択します",
      uiUndo: "元に戻す",
      uiClear: "リセット",
      uiEditResult: "結果を続けて編集",
      uiEraserHint: "消したい箇所を赤いブラシで塗ってください · 右ドラッグでマスク解除 · 複数箇所も個別に鮮明補完します",
      uiMetaEmpty: "画像を読み込むとEXIF・GPS・AIプロンプトを即解析します",
      uiMetaCamera: "📷 撮影・機種・GPS情報",
      uiMetaPrompt: "🤖 埋め込みAIプロンプト",
      uiMetaCopyPrompt: "プロンプトをコピー",
      uiMetaRaw: "全メタデータタグを表示",
      uiBatchTitle: "一括処理キュー",
      uiBatchRun: "一括実行",
      uiBatchZip: "ZIP保存",
      uiBatchClear: "キューを空にする",
      uiBatchHint: "最大20枚をまとめて読み込み、選択中のモード（高画質化・背景透過・容量圧縮・右下消しゴム・メタデータ削除）で一括処理してZIP保存できます。",
      uiSendCamera: "3Dカメラ",
      uiSendCameraTitle: "結果画像を3Dカメラスタジオへ送る",
      uiSaveCompare: "比較カード保存",
      uiSaveCompareTitle: "現在の分割位置のままSNS・ブログ共有用の前後比較カードPNGを保存",
      uiSendCompress: "容量圧縮",
      uiSendCompressTitle: "結果画像のファイルサイズを1クリックで圧縮・WebP変換",
      uiRunBtnCompress: "画像を圧縮・変換",
      uiRunCompress: "画像をローカル圧縮・最適化中...",
      uiInstallApp: "アプリ追加",
      uiInstallAppTitle: "ホーム画面やデスクトップにアプリとして追加（追加容量0MB）",
      uiAdvertise: "広告・スポンサー案内",
      uiFooterToolsAria: "機能別ショートカット",
      uiErrNeedMask: "消したい領域をブラシで塗るか、先に「✦ 右下マーク自動選択」を押してください。",
      uiRunStripMeta: "EXIF・GPS・AIメタデータを完全削除中...",
      uiRunEraserPrep: "AI消しゴムを準備中...",
      uiRunBtnMeta: "メタデータ完全削除",
      uiRunBtnErase: "AI消しゴムを実行",
      uiAnimeInitLabel: "アニメ・イラスト高画質エンジンを準備中...",
    },
    zh: {
      heroModesPill: `${t.modeUpscale} · ${t.modeRemoveBg} · AI 橡皮擦 · 图片压缩 · 元数据`,
      eraserTitle: "AI 图片橡皮擦（消除人物·物体·水印）",
      eraserBadge: "免费无限制",
      eraserDesc: "用画笔涂抹照片中多余的路人、物体、标志、文字或瑕疵即可无痕消除。同时涂抹多处时每块区域均按 512×512 独立修复，未涂抹部分原图画质 100% 保留。",
      eraserWhere: "本地浏览器（不上传）",
      eraserCost: "免费无限制（首次缓存）",
      eraserMode: "自由画笔 · ✦ 右下角自动选区",
      eraserBest: "消除路人、去除局部杂物与角标",
      metaTitle: "元数据查看与一键清除",
      metaBadge: "0.01秒本地",
      metaDesc: "立即查看图片隐藏的 GPS 经纬度坐标、相机 EXIF 及 Stable Diffusion·ComfyUI·NovelAI 生成提示词，一键彻底清除全部隐私标签至 0 条。",
      metaWhere: "本地浏览器（不上传）",
      metaCost: "免费无限制",
      metaMode: "JPEG EXIF · PNG AI 块 · WebP",
      metaBest: "发图前清除 GPS 隐私、查看 AI 提示词",
      compressTitle: "图片体积压缩与 WebP 批量转换",
      compressBadge: "0.1秒本地",
      compressDesc: "在浏览器本地保持清晰画质最高缩减 90% 文件体积，支持透明 WebP、智能轻量 PNG、200KB/500KB/1MB 定量压缩及 20 张批量 ZIP。",
      compressWhere: "本地浏览器（不上传）",
      compressCost: "免费无限制",
      compressMode: "WebP · JPG · 轻量 PNG · 200KB 定量",
      compressBest: "电商/博客加载提速、报名照 200KB 限制、4K 大图瘦身",
      q4: "使用 AI 橡皮擦消除人物或杂物会让整张原图变糊吗？",
      a4: "不会。工具仅对涂抹区域周边做 512×512 独立局部修复，并将修复内容精准回填到涂抹蒙版内，未涂抹的背景与人物 1 像素都不改动。",
      q5: "元数据工具可以查看和清除哪些信息？",
      a5: "可查看拍摄设备、镜头、曝光参数、GPS 定位以及 Stable Diffusion(A1111)、ComfyUI、NovelAI 嵌入的 AI 提示词。点击“彻底清除元数据”即可在本地生成 0 标签的干净图片。",
      q6: "无需安装软件或注册账号就能直接使用吗？",
      a6: "是的。无需安装客户端、浏览器插件或注册登录。打开网页时不会预先下载多余文件，仅在运行所选功能时自动在浏览器本地缓存一次，之后即可秒开即用。",
      uiMaskTool: "蒙版工具",
      uiPaint: "涂抹",
      uiUnmask: "擦除选区",
      uiSize: "大小",
      uiAutoCorner: "右下角自动选区",
      uiAutoCornerTitle: "自动选中右下角角标区域",
      uiUndo: "撤销",
      uiClear: "清空",
      uiEditResult: "继续编辑结果",
      uiEraserHint: "在图片上用红色画笔涂抹需要消除的区域 · 右键拖动可取消选区 · 多个区域将分别精细修复",
      uiMetaEmpty: "上传图片即可在本地 0.01 秒解析 EXIF、GPS 与 AI 提示词",
      uiMetaCamera: "📷 相机·设备·GPS 信息",
      uiMetaPrompt: "🤖 隐藏的 AI 提示词",
      uiMetaCopyPrompt: "复制提示词",
      uiMetaRaw: "查看全部原始元数据标签",
      uiBatchTitle: "批量处理队列",
      uiBatchRun: "开始批处理",
      uiBatchZip: "下载 ZIP",
      uiBatchClear: "清空队列",
      uiBatchHint: "一次拖入最多 20 张图片，按当前所选模式（超清放大·抠图·体积压缩·右下角自动消除·元数据清除）批量处理并打包下载 ZIP。",
      uiSendCamera: "3D 运镜",
      uiSendCameraTitle: "将结果发送到 3D 相机运镜工作室",
      uiSaveCompare: "保存对比图",
      uiSaveCompareTitle: "按当前分割线比例导出适合社交平台分享的前后对比 PNG 卡片",
      uiSendCompress: "压缩体积",
      uiSendCompressTitle: "将当前结果一键转入本地压缩与 WebP/JPG 转换",
      uiRunBtnCompress: "执行图片压缩",
      uiRunCompress: "正在本地压缩并优化图片体积...",
      uiInstallApp: "安装应用",
      uiInstallAppTitle: "添加到主屏幕或桌面独立窗口（0 MB 额外下载）",
      uiAdvertise: "广告合作 · 赞助说明",
      uiFooterToolsAria: "功能直达链接",
      uiErrNeedMask: "请先用画笔涂抹需要消除的区域，或点击“✦ 右下角自动选区”。",
      uiRunStripMeta: "正在彻底清除 EXIF · GPS · AI 元数据...",
      uiRunEraserPrep: "正在准备 AI 橡皮擦...",
      uiRunBtnMeta: "彻底清除元数据",
      uiRunBtnErase: "执行 AI 消除",
      uiAnimeInitLabel: "正在准备动漫插画超清引擎...",
    },
  };
  extraCopy.ko = {
    ...extraCopy.ko,
    uiMaskTool: "마스크 도구",
    uiPaint: "칠하기",
    uiUnmask: "마스크 지우기",
    uiSize: "크기",
    uiAutoCorner: "우하단 마크 자동 선택",
    uiAutoCornerTitle: "우하단 코너 마크(✦) 영역을 자동 선택합니다",
    uiUndo: "되돌리기",
    uiClear: "초기화",
    uiEditResult: "결과 이어서 편집",
    uiEraserHint: "사진 위에서 지울 영역을 빨간 브러시로 칠하세요 · 우클릭 드래그로 마스크 부분 지우기 · 여러 영역을 칠하면 각각 개별 크롭해 선명하게 복원합니다",
    uiMetaEmpty: "이미지를 올리면 EXIF·GPS·AI 프롬프트를 즉시 분석합니다",
    uiMetaCamera: "📷 촬영·기기·GPS 정보",
    uiMetaPrompt: "🤖 숨겨진 AI 프롬프트",
    uiMetaCopyPrompt: "프롬프트 복사",
    uiMetaRaw: "전체 메타데이터 태그 보기",
    uiBatchTitle: "일괄 처리 큐",
    uiBatchRun: "일괄 실행",
    uiBatchZip: "ZIP 다운로드",
    uiBatchClear: "큐 비우기",
    uiBatchHint: "최대 20장까지 한 번에 올려 선택한 모드(업스케일 · 배경 제거 · 용량 압축 · AI 지우개 우하단 자동 · 메타데이터 삭제)로 일괄 처리 후 ZIP으로 저장할 수 있습니다",
    uiSendCamera: "3D 카메라",
    uiSendCameraTitle: "결과 이미지를 3D 카메라 스튜디오 레퍼런스로 바로 적용",
    uiSaveCompare: "전후 비교 저장",
    uiSaveCompareTitle: "현재 분할선 비율로 SNS·블로그 공유용 원본/결과 반반 비교 카드 PNG 저장",
    uiSendCompress: "용량 압축",
    uiSendCompressTitle: "현재 결과 이미지를 원본 해상도 그대로 1초 만에 용량 압축·WebP 변환합니다",
    uiRunBtnCompress: "용량 압축 · 변환 실행",
    uiRunCompress: "이미지 용량 최적화 중...",
    compressTitle: "초고속 이미지 용량 압축 · WebP 변환",
    compressBadge: "0.1초 즉시",
    compressDesc: "화질 저하 없이 PNG·JPG·WebP 용량을 최대 90% 줄이고, 원서접수용 200KB 맞춤 및 최대 20장 일괄 ZIP 변환을 브라우저 안에서 즉시 처리합니다.",
    compressWhere: "방문자 기기 내부 (미전송)",
    compressCost: "무료 무제한",
    compressMode: "WebP · JPG · 경량 PNG · 200KB 맞춤",
    compressBest: "블로그·쇼핑몰 로딩 최적화, 증명사진 200KB 제한, 4K PNG 경량화",
    uiInstallApp: "앱 설치",
    uiInstallAppTitle: "홈화면에 Zero Work Studio 바로가기 앱으로 설치 (추가 용량 0MB)",
    uiAdvertise: "배너 광고 · 스폰서 안내",
    uiFooterToolsAria: "기능별 바로가기",
    uiErrNeedMask: "지울 영역을 사진 위에서 빨간 브러시로 칠하거나 '✦ 우하단 마크 자동 선택'을 먼저 눌러주세요.",
    uiRunStripMeta: "EXIF · GPS · AI 메타데이터 완전 삭제 중...",
    uiRunEraserPrep: "AI 지우개 준비 중...",
    uiRunBtnMeta: "메타데이터 완전 삭제",
    uiRunBtnErase: "AI 지우개 실행",
    uiAnimeInitLabel: "애니·일러스트 엔진 준비 중...",
  };
  const ex = extraCopy[lang] || extraCopy.en;

  const faqItems = [
    ...(seoCopy ? seoCopy.faq : []),
    [t.guideQ1, t.guideA1],
    [t.guideQ2, t.guideA2],
    [t.guideQ3, t.guideA3],
    [ex.q4, ex.a4],
    [ex.q5, ex.a5],
    [ex.q6, ex.a6],
  ];

  const head = buildHead({
    lang,
    origin,
    title: seoCopy ? seoCopy.title : (appMeta ? appMeta.title : t.pageTitle),
    description: seoCopy ? seoCopy.desc : (appMeta ? appMeta.desc : t.metaDescription),
    keywords: seoCopy ? seoCopy.keywords : t.metaKeywords,
    faqItems,
    canonicalPath,
    alternatePaths,
    env,
    ogImagePath,
  });

  const bootConfig = JSON.stringify({
    lang,
    initialMode: seoTool ? seoTool.mode : "upscale",
    seoSlug: seoSlug || "",
    seoMeta: seoCopy
      ? {
          title: seoCopy.title,
          desc: seoCopy.desc,
          demoBanner: seoCopy.demoBanner,
          demoSpecs: seoCopy.demoSpecs,
          shareTitle: seoCopy.shareTitle,
          shareDesc: seoCopy.shareDesc,
        }
      : null,
    uiExtra: {
      errNeedMask: ex.uiErrNeedMask,
      runStripMeta: ex.uiRunStripMeta,
      runEraserPrep: ex.uiRunEraserPrep,
      runBtnMeta: ex.uiRunBtnMeta,
      runBtnErase: ex.uiRunBtnErase,
      runBtnCompress: ex.uiRunBtnCompress,
      runCompress: ex.uiRunCompress,
      animeInitLabel: ex.uiAnimeInitLabel,
    },
    copy: t,
    paths: alternatePaths,
    demoImageUrl: "/assets/demo-hd.jpg?v=2",
    modelUrl: "/models/realesr-general-x4v3.onnx",
    animeModelUrl: "https://huggingface.co/deepghs/imgutils-models/resolve/main/real_esrgan/RealESRGAN_x4plus_anime_6B.onnx",
    bgModelUrl: "https://huggingface.co/onnx-community/BEN2-ONNX/resolve/main/onnx/model_fp16.onnx",
    bgPreciseModelUrl: "https://huggingface.co/onnx-community/ormbg-ONNX/resolve/main/onnx/model_fp16.onnx",
    ortWasmPath: `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`,
    kandinskyBackend,
    ai20DailyLimit,
    kandinskySpaceUrl: (env?.KANDINSKY_SPACE_URL || "https://kangyou04-ai-photo-upscale.hf.space").replace(/\/+$/, ""),
    maxFileBytes: 25 * 1024 * 1024,
    maxWebGpuInputSide: 1536,
    maxKandinskyOutputSide,
    analytics: {
      umamiWebsiteId: env?.UMAMI_WEBSITE_ID || "0700b38c-729c-49a8-9ea6-ea8f18407206",
      umamiSrc: env?.UMAMI_SRC || "https://cloud.umami.is/script.js",
      posthogKey: env?.POSTHOG_KEY || "",
      posthogHost: env?.POSTHOG_HOST || "https://us.i.posthog.com",
    },
  }).replace(/</g, "\\u003c");

  const langItems = [
    ["ko", "한국어", "KO"],
    ["en", "English", "EN"],
    ["ja", "日本語", "JA"],
    ["zh", "简体中文", "ZH"],
  ];
  const currentLangEntry = langItems.find(([code]) => code === lang) || langItems[0];
  const currentLangLabel = currentLangEntry[1];
  const currentLangShort = currentLangEntry[2];
  const langMenuHtml = langItems
    .map(([code, label]) => {
      const active = code === lang;
      const href = alternatePaths[code] || LANG_PATHS[code];
      return `<a class="lang-option${active ? " is-active" : ""}" href="${href}" data-lang="${code}" role="menuitemradio" aria-checked="${active}"><span>${label}</span>${active ? '<span class="lang-check" aria-hidden="true">✓</span>' : ""}</a>`;
    })
    .join("");

  const STUDIO_ICONS = {
    upscale: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"></rect><path d="M9 15 15 9"></path><path d="M11 9h4v4"></path></svg>`,
    lyric: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>`,
    voice: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="11" rx="3"></rect><path d="M5 10a7 7 0 0 0 14 0"></path><line x1="12" y1="17" x2="12" y2="22"></line><line x1="8" y1="22" x2="16" y2="22"></line></svg>`,
    "3d": `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2 3 7v10l9 5 9-5V7l-9-5Z"></path><path d="m3 7 9 5 9-5"></path><path d="M12 22V12"></path></svg>`,
    camera: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="14" height="12" rx="2"></rect><path d="m16 10 6-3v10l-6-3Z"></path></svg>`,
    ideogram: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 2.2 6.2L20.4 11l-6.2 2.2L12 19.4l-2.2-6.2L3.6 11l6.2-1.8L12 3Z"></path></svg>`,
    "motion-gif": `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"></rect><polygon points="10 8.5 16 12 10 15.5 10 8.5"></polygon></svg>`,
    "depth-3d": `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 12 12 17 22 12"></polyline><polyline points="2 17 12 22 22 17"></polyline></svg>`,
  };

  const STUDIO_SHEET_LIST = [
    {
      id: "upscale",
      href: LANG_PATHS[lang],
      name: t.siteName,
      desc: lang === "ko" ? "업스케일 · 배경제거 · AI지우개 · 압축 · EXIF" : lang === "ja" ? "高画質化・背景透過・消しゴム・圧縮・EXIF" : lang === "zh" ? "超清放大·抠图·橡皮擦·压缩·元数据" : "Upscale · Cutout · Eraser · Compress · EXIF",
    },
    {
      id: "lyric",
      href: `/lyric-music/?lang=${lang}`,
      name: lang === "ko" ? "리릭 뮤직" : lang === "ja" ? "リリック動画" : lang === "zh" ? "歌词视频" : "Lyric Music",
      desc: lang === "ko" ? "음원·SRT로 쇼츠·유튜브 리릭비디오 제작" : lang === "ja" ? "音源とSRT歌詞でリリック動画を無料制作" : lang === "zh" ? "音频与 SRT 歌词一键生成歌词视频" : "Turn audio & SRT into lyric videos",
    },
    {
      id: "voice",
      href: `/srt-studio/?lang=${lang}`,
      name: lang === "ko" ? "AI 성우·자막" : lang === "ja" ? "AI音声・字幕" : lang === "zh" ? "AI 配音·字幕" : "AI Voice · SRT",
      desc: lang === "ko" ? "로컬 AI 성우 나레이션과 정밀 SRT 자막" : lang === "ja" ? "ローカルAI音声ナレーション＆高精度SRT" : lang === "zh" ? "本地 AI 配音旁白与精准 SRT 字幕" : "Local AI voiceover & synced SRT captions",
    },
    {
      id: "3d",
      href: `/3d-studio/?lang=${lang}`,
      name: lang === "ko" ? "3D 텍스트" : lang === "ja" ? "3Dテキスト" : lang === "zh" ? "3D 文字" : "3D Text",
      desc: lang === "ko" ? "금속·유리 3D 입체 글자 PNG 및 회전 영상" : lang === "ja" ? "立体3D文字・ロゴ透過PNGと回転動画" : lang === "zh" ? "立体 3D 文字标志透明 PNG 与旋转视频" : "3D metallic typography PNG & spin video",
    },
    {
      id: "camera",
      href: `/camera-studio/?lang=${lang}`,
      name: lang === "ko" ? "3D 카메라" : lang === "ja" ? "3Dカメラ" : lang === "zh" ? "3D 运镜" : "3D Camera",
      desc: lang === "ko" ? "100종 3D 카메라 무빙·날씨 FX 프롬프트" : lang === "ja" ? "100種3Dカメラワーク＆天気FXプロンプト" : lang === "zh" ? "100 种 3D 运镜与天气 FX 提示词" : "100 3D camera moves & weather FX prompts",
    },
    {
      id: "ideogram",
      href: `/ideogram-studio/?lang=${lang}`,
      name: "Ideogram 4.6",
      desc: lang === "ko" ? "로컬 PC ComfyUI 4K 이미지 생성·정밀 편집" : lang === "ja" ? "ローカルComfyUI 4K画像生成・精密編集" : lang === "zh" ? "本地 ComfyUI 4K 生图与精细编辑" : "Local ComfyUI 4K generation & editing",
    },
    {
      id: "motion-gif",
      href: `/motion-gif/?lang=${lang}`,
      name: lang === "ko" ? "GIF 모션" : lang === "ja" ? "GIFモーション" : lang === "zh" ? "GIF 动图" : "GIF Motion",
      desc: lang === "ko" ? "사진·동영상 GIF 변환 및 프레임 무손실 추출" : lang === "ja" ? "写真・動画GIF変換＆フレーム無劣化抽出" : lang === "zh" ? "照片视频转 GIF 与无损抽帧" : "GIF sticker motion, MP4 & frame extractor",
    },
    {
      id: "depth-3d",
      href: `/depth-3d/?lang=${lang}`,
      name: lang === "ko" ? "3D 입체 사진" : lang === "ja" ? "3D立体写真" : lang === "zh" ? "3D 立体照" : "3D Photo",
      desc: lang === "ko" ? "사진 1장을 로컬 AI 깊이맵 3D 영상으로 변환" : lang === "ja" ? "1枚の写真からローカルAI深度3D動画を作成" : lang === "zh" ? "单张照片本地 AI 深度生成 3D 视差视频" : "Turn 1 photo into a 3D depth video",
    },
  ];

  const UI_NEW = {
    ko: {
      allToolsBtn: "전체 도구",
      allToolsTitle: "전체 스튜디오 (8)",
      allToolsSub: "즐겨찾기·최근 도구를 빠르게 전환하세요",
      favToggleAria: "즐겨찾기 전환",
      customKbLabel: "목표 용량 직접 입력 (50~5000KB)",
      customKbApply: "적용",
      retryBatch: "미완료 재시도",
      historyTitle: "최근 결과",
      historyClear: "전체 비우기",
      historyEmptyHint: "이 세션 결과는 기기 메모리에서만 보관됩니다",
    },
    en: {
      allToolsBtn: "All Tools",
      allToolsTitle: "All Studios (8)",
      allToolsSub: "Switch quickly with favorites & recent tools",
      favToggleAria: "Toggle favorite",
      customKbLabel: "Custom target size (50–5000 KB)",
      customKbApply: "Apply",
      retryBatch: "Retry Unfinished",
      historyTitle: "Session History",
      historyClear: "Clear All",
      historyEmptyHint: "Kept only in device memory during this session",
    },
    ja: {
      allToolsBtn: "全ツール",
      allToolsTitle: "全スタジオ (8)",
      allToolsSub: "お気に入り・最近使ったツールへすぐ切替",
      favToggleAria: "お気に入り切替",
      customKbLabel: "目標容量を直接入力 (50〜5000KB)",
      customKbApply: "適用",
      retryBatch: "未完了を再実行",
      historyTitle: "最近の出力",
      historyClear: "すべて削除",
      historyEmptyHint: "端末メモリ内でのみ一時保持されます",
    },
    zh: {
      allToolsBtn: "全部工具",
      allToolsTitle: "全部工作室 (8)",
      allToolsSub: "通过收藏与最近使用快速切换",
      favToggleAria: "切换收藏",
      customKbLabel: "自定义目标体积 (50–5000 KB)",
      customKbApply: "应用",
      retryBatch: "重试未完成",
      historyTitle: "本次历史",
      historyClear: "清空全部",
      historyEmptyHint: "仅保存在本地设备内存中，不上传服务器",
    },
  }[lang] || {
    allToolsBtn: "All Tools",
    allToolsTitle: "All Studios (8)",
    allToolsSub: "Switch quickly with favorites & recent tools",
    favToggleAria: "Toggle favorite",
    customKbLabel: "Custom target size (50–5000 KB)",
    customKbApply: "Apply",
    retryBatch: "Retry Unfinished",
    historyTitle: "Session History",
    historyClear: "Clear All",
    historyEmptyHint: "Kept only in device memory during this session",
  };

  const photoOptions = {
    ko: ["사진 표현", "자연스럽게", "선명하게", "고화질 자동 압축"],
    en: ["Photo finish", "Natural", "Sharp", "Auto high quality"],
    ja: ["写真の仕上がり", "ナチュラル", "くっきり", "高画質で自動圧縮"],
    zh: ["照片效果", "自然", "清晰", "自动高画质压缩"],
  }[lang];
  const initialMode = seoTool ? seoTool.mode : "upscale";
  const initialDemoBanner = seoCopy ? seoCopy.demoBanner : t.demoBanner;
  const initialDemoSpecs = seoCopy ? seoCopy.demoSpecs : t.demoSpecs;

  const engineCardsMap = {
    webgpu: `          <article class="engine-card${!seoSlug || seoSlug === "remove-bg" ? " engine-card--featured" : ""}">
            <div class="engine-card-top">
              <div class="engine-title-wrap">
                <span class="bento-icon bento-icon--sage" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="4" y="4" width="16" height="16" rx="3"></rect>
                    <rect x="9" y="9" width="6" height="6"></rect>
                  </svg>
                </span>
                <h3>${escapeHtml(t.rowWebGpuEngine)}</h3>
              </div>
              <span class="engine-tag engine-tag--lime">${escapeHtml(t.engineWebGpuBadge)}</span>
            </div>
            <p>${escapeHtml(t.rowWebGpuDesc)}</p>
            <dl class="engine-specs-list">
              <div><dt>${escapeHtml(t.colWhere)}</dt><dd>${escapeHtml(t.rowWebGpuWhere)}</dd></div>
              <div><dt>${escapeHtml(t.colCost)}</dt><dd class="num">${escapeHtml(t.rowWebGpuCost)}</dd></div>
              <div><dt>${escapeHtml(t.colScales)}</dt><dd class="num">${escapeHtml(t.rowWebGpuScales)}</dd></div>
              <div><dt>${escapeHtml(t.colBestFor)}</dt><dd>${escapeHtml(t.rowWebGpuBest)}</dd></div>
            </dl>
          </article>`,
    kandinsky: `          <article class="engine-card">
            <div class="engine-card-top">
              <div class="engine-title-wrap">
                <span class="bento-icon bento-icon--sand" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="m12 3 1.9 5.8L20 10.7l-5.2 2.4L12 19l-2.8-5.9L4 10.7l6.1-1.9L12 3Z"></path>
                  </svg>
                </span>
                <h3>${escapeHtml(t.rowKandinskyEngine)}</h3>
              </div>
              <span class="engine-tag">${escapeHtml(t.engineKandinskyBadge)}</span>
            </div>
            <p>${escapeHtml(t.rowKandinskyDesc)}</p>
            <dl class="engine-specs-list">
              <div><dt>${escapeHtml(t.colWhere)}</dt><dd>${escapeHtml(t.rowKandinskyWhere)}</dd></div>
              <div><dt>${escapeHtml(t.colCost)}</dt><dd class="num">${escapeHtml(t.rowKandinskyCost)}</dd></div>
              <div><dt>${escapeHtml(t.colScales)}</dt><dd class="num">${escapeHtml(t.rowKandinskyScales)}</dd></div>
              <div><dt>${escapeHtml(t.colBestFor)}</dt><dd>${escapeHtml(t.rowKandinskyBest)}</dd></div>
            </dl>
          </article>`,
    eraser: `          <article class="engine-card${seoSlug === "ai-eraser" ? " engine-card--featured" : ""}">
            <div class="engine-card-top">
              <div class="engine-title-wrap">
                <span class="bento-icon bento-icon--sage" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"></path>
                    <path d="M22 21H7"></path>
                    <path d="m5 11 9 9"></path>
                  </svg>
                </span>
                <h3>${escapeHtml(ex.eraserTitle)}</h3>
              </div>
              <span class="engine-tag engine-tag--lime">${escapeHtml(ex.eraserBadge)}</span>
            </div>
            <p>${escapeHtml(ex.eraserDesc)}</p>
            <dl class="engine-specs-list">
              <div><dt>${escapeHtml(t.colWhere)}</dt><dd>${escapeHtml(ex.eraserWhere)}</dd></div>
              <div><dt>${escapeHtml(t.colCost)}</dt><dd class="num">${escapeHtml(ex.eraserCost)}</dd></div>
              <div><dt>${escapeHtml(t.colScales)}</dt><dd class="num">${escapeHtml(ex.eraserMode)}</dd></div>
              <div><dt>${escapeHtml(t.colBestFor)}</dt><dd>${escapeHtml(ex.eraserBest)}</dd></div>
            </dl>
          </article>`,
    metadata: `          <article class="engine-card${seoSlug === "photo-metadata" ? " engine-card--featured" : ""}">
            <div class="engine-card-top">
              <div class="engine-title-wrap">
                <span class="bento-icon bento-icon--sand" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                    <path d="m9 12 2 2 4-4"></path>
                  </svg>
                </span>
                <h3>${escapeHtml(ex.metaTitle)}</h3>
              </div>
              <span class="engine-tag">${escapeHtml(ex.metaBadge)}</span>
            </div>
            <p>${escapeHtml(ex.metaDesc)}</p>
            <dl class="engine-specs-list">
              <div><dt>${escapeHtml(t.colWhere)}</dt><dd>${escapeHtml(ex.metaWhere)}</dd></div>
              <div><dt>${escapeHtml(t.colCost)}</dt><dd class="num">${escapeHtml(ex.metaCost)}</dd></div>
              <div><dt>${escapeHtml(t.colScales)}</dt><dd class="num">${escapeHtml(ex.metaMode)}</dd></div>
              <div><dt>${escapeHtml(t.colBestFor)}</dt><dd>${escapeHtml(ex.metaBest)}</dd></div>
            </dl>
          </article>`,
    compress: `          <article class="engine-card${seoSlug === "image-compress" ? " engine-card--featured" : ""}">
            <div class="engine-card-top">
              <div class="engine-title-wrap">
                <span class="bento-icon bento-icon--sage" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="4 14 10 14 10 20"></polyline>
                    <polyline points="20 10 14 10 14 4"></polyline>
                    <line x1="14" y1="10" x2="21" y2="3"></line>
                    <line x1="3" y1="21" x2="10" y2="14"></line>
                  </svg>
                </span>
                <h3>${escapeHtml(ex.compressTitle)}</h3>
              </div>
              <span class="engine-tag engine-tag--lime">${escapeHtml(ex.compressBadge)}</span>
            </div>
            <p>${escapeHtml(ex.compressDesc)}</p>
            <dl class="engine-specs-list">
              <div><dt>${escapeHtml(t.colWhere)}</dt><dd>${escapeHtml(ex.compressWhere)}</dd></div>
              <div><dt>${escapeHtml(t.colCost)}</dt><dd class="num">${escapeHtml(ex.compressCost)}</dd></div>
              <div><dt>${escapeHtml(t.colScales)}</dt><dd class="num">${escapeHtml(ex.compressMode)}</dd></div>
              <div><dt>${escapeHtml(t.colBestFor)}</dt><dd>${escapeHtml(ex.compressBest)}</dd></div>
            </dl>
          </article>`,
  };
  const cardOrder = seoSlug === "image-compress"
    ? ["compress", "webgpu", "eraser", "metadata"]
    : seoSlug === "ai-eraser"
      ? ["eraser", "webgpu", "metadata", "kandinsky"]
      : seoSlug === "photo-metadata"
        ? ["metadata", "eraser", "webgpu", "kandinsky"]
        : ["webgpu", "kandinsky", "eraser", "metadata"];
  const orderedEngineCardsHtml = cardOrder.map((k) => engineCardsMap[k]).join("\n\n");
  const seoStepsHtml = seoCopy?.steps?.length
    ? `    <section class="seo-steps-section" aria-label="${escapeHtml(seoCopy.stepsHeading)}">
      <div class="container">
        <div class="section-head">
          <h2>${escapeHtml(seoCopy.stepsHeading)}</h2>
          <p class="lead">${escapeHtml(seoCopy.desc)}</p>
        </div>
        <div class="seo-steps-grid">
          ${seoCopy.steps.map(([stTitle, stDesc]) => `<article class="seo-step-card"><h3>${escapeHtml(stTitle)}</h3><p>${escapeHtml(stDesc)}</p></article>`).join("\n          ")}
        </div>
      </div>
    </section>\n`
    : "";

  return `<!doctype html>
<html lang="${HTML_LANG[lang]}">
${head}
<body>
  <header class="topbar">
    <div class="container topbar-inner">
      <button type="button" class="mobile-studio-trigger" id="mobile-studio-trigger" aria-haspopup="dialog" aria-expanded="false" aria-controls="studio-sheet-modal" aria-label="${escapeHtml(UI_NEW.allToolsTitle)}">
        <span class="brand-icon mobile-studio-icon" id="mobile-studio-icon" aria-hidden="true">${STUDIO_ICONS.upscale}</span>
        <span class="mobile-studio-name" id="mobile-studio-name">${escapeHtml(t.siteName)}</span>
        <span class="mobile-studio-badge" aria-hidden="true">8</span>
        <svg class="mobile-studio-chevron" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>
      </button>
      <div class="brand-switcher" role="tablist" aria-label="Studio apps">
        ${STUDIO_SHEET_LIST.map((item, idx) => `<a class="brand brand-tab${idx === 0 ? " is-active" : ""}" href="${escapeHtml(item.href)}" data-app-tab="${item.id}" role="tab" aria-selected="${idx === 0 ? "true" : "false"}" title="${escapeHtml(item.desc)}">
          <span class="brand-icon" aria-hidden="true">${STUDIO_ICONS[item.id]}</span>
          <span>${escapeHtml(item.name)}</span>
        </a>`).join("\n        ")}
      </div>
      <nav class="topnav" id="upscale-topnav" aria-label="Primary">
        <a href="#engines">${escapeHtml(t.navEngines)}</a>
        <a href="#guide">${escapeHtml(t.navGuide)}</a>
      </nav>
      <div class="topbar-actions">
        <div class="runtime-pill" id="runtime-pill" aria-live="polite">
          <span class="runtime-dot" aria-hidden="true"></span>
          <span id="runtime-state">${escapeHtml(t.statusChecking)}</span>
        </div>
        <button type="button" class="icon-pill-btn studio-sheet-desktop-btn" id="studio-sheet-btn" title="${escapeHtml(UI_NEW.allToolsTitle)}" aria-label="${escapeHtml(UI_NEW.allToolsTitle)}" aria-haspopup="dialog" aria-controls="studio-sheet-modal">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="3" y="3" width="7" height="7" rx="1.5"></rect>
            <rect x="14" y="3" width="7" height="7" rx="1.5"></rect>
            <rect x="3" y="14" width="7" height="7" rx="1.5"></rect>
            <rect x="14" y="14" width="7" height="7" rx="1.5"></rect>
          </svg>
        </button>
        <button type="button" class="icon-pill-btn" id="theme-toggle-btn" title="${escapeHtml(t.themeToggleLabel)}" aria-label="${escapeHtml(t.themeToggleLabel)}">
          <svg class="icon-sun" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="4"></circle>
            <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path>
          </svg>
          <svg class="icon-moon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path>
          </svg>
        </button>
        <button type="button" class="share-pill-btn" id="share-btn" title="${escapeHtml(t.shareTitle)}" aria-label="${escapeHtml(t.shareTitle)}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="18" cy="5" r="3"></circle>
            <circle cx="6" cy="12" r="3"></circle>
            <circle cx="18" cy="19" r="3"></circle>
            <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line>
            <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line>
          </svg>
          <span>${escapeHtml(t.shareBtn)}</span>
        </button>
        <div class="lang-dropdown" id="lang-dropdown">
          <button type="button" class="lang-trigger" id="lang-trigger" aria-haspopup="menu" aria-expanded="false" aria-label="${escapeHtml(t.langLabel)}">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="2" y1="12" x2="22" y2="12"></line>
              <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
            </svg>
            <span class="lang-full">${escapeHtml(currentLangLabel)}</span>
            <span class="lang-short" aria-hidden="true">${escapeHtml(currentLangShort)}</span>
            <svg class="lang-chevron" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="6 9 12 15 18 9"></polyline>
            </svg>
          </button>
          <div class="lang-menu" id="lang-menu" role="menu" aria-label="${escapeHtml(t.langLabel)}" hidden>
            ${langMenuHtml}
          </div>
        </div>
        <button type="button" class="share-pill-btn" id="feedback-btn" title="${escapeHtml(t.feedbackTitle)}" aria-label="${escapeHtml(t.feedbackTitle)}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
          </svg>
          <span>${escapeHtml(t.feedbackBtn)}</span>
        </button>
        <button type="button" class="btn btn--topbar" id="nav-upload-btn" aria-label="${escapeHtml(t.navAction)}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
            <polyline points="17 8 12 3 7 8"></polyline>
            <line x1="12" y1="3" x2="12" y2="15"></line>
          </svg>
          <span class="nav-upload-label">${escapeHtml(t.navAction)}</span>
        </button>
      </div>
    </div>
  </header>

  <main id="upscale-view">
    <section id="studio" class="hero-studio">
      <div class="container">
        <div class="hero-top">
          <div class="hero-copy">
            <div class="hero-badges">
              <span class="lime-pill">${escapeHtml(t.engineWebGpuBadge)}</span>
              <span class="soft-pill">${escapeHtml(ex.heroModesPill)}</span>
              <button type="button" class="pwa-install-pill" id="pwa-install-btn" hidden title="${escapeHtml(ex.uiInstallAppTitle)}">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <rect x="5" y="2" width="14" height="20" rx="2" ry="2"></rect>
                  <line x1="12" y1="18" x2="12.01" y2="18"></line>
                </svg>
                <span>${escapeHtml(ex.uiInstallApp)}</span>
              </button>
            </div>
            <h1>${escapeHtml(seoCopy ? seoCopy.h1 : t.heroTitle)}</h1>
            <p class="lead">${escapeHtml(seoCopy ? seoCopy.lead : t.heroLead)}</p>
          </div>
        </div>

        <div class="workbench" id="workbench">
          <section class="stage-panel" id="stage-panel" aria-label="${escapeHtml(t.afterLabel)}">
            <div class="stage-frame" id="stage-frame">
              <div class="stage-single" id="stage-single" hidden>
                <img id="source-preview" alt="${escapeHtml(t.beforeLabel)}">
                <canvas id="eraser-canvas" class="eraser-canvas" hidden aria-label="${escapeHtml(lang === "ko" ? "AI 지우개 마스크 브러시" : lang === "ja" ? "AI消しゴムのマスクブラシ" : lang === "zh" ? "AI 橡皮擦涂抹画布" : "AI Eraser mask brush")}"></canvas>
                <div id="eraser-cursor" class="eraser-cursor" hidden aria-hidden="true"></div>
              </div>

              <div class="compare-stage" id="compare-stage">
                <img id="compare-after" class="compare-img compare-img--after" src="/assets/demo-hd.jpg?v=2" alt="${escapeHtml(t.demoAfterLabel)}" draggable="false">
                <div class="compare-before-wrap" id="compare-before-wrap">
                  <img id="compare-before" class="compare-img compare-img--before compare-img--demo-blur" src="/assets/demo-hd.jpg?v=2" alt="${escapeHtml(t.demoBeforeLabel)}" draggable="false">
                </div>
                <div class="compare-divider" id="compare-divider" aria-hidden="true">
                  <span class="compare-handle">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                      <polyline points="9 18 3 12 9 6"></polyline>
                      <polyline points="15 6 21 12 15 18"></polyline>
                    </svg>
                  </span>
                </div>
                <span class="compare-tag compare-tag--left" id="compare-tag-left">${escapeHtml(t.demoBeforeLabel)}</span>
                <span class="compare-tag compare-tag--right" id="compare-tag-right">${escapeHtml(t.demoAfterLabel)}</span>
                <div class="compare-demo-banner" id="compare-demo-banner">${escapeHtml(initialDemoBanner)}</div>
                <input
                  id="compare-slider"
                  class="compare-range"
                  type="range"
                  min="0"
                  max="100"
                  value="50"
                  aria-label="${escapeHtml(t.sliderAria)}"
                >
              </div>

              <div class="progress-overlay" id="progress-overlay" role="status" aria-live="polite" hidden>
                <div class="progress-plate">
                  <div class="progress-head">
                    <div class="progress-text" id="progress-text">${escapeHtml(t.runningInit)}</div>
                    <div class="progress-meta num" id="progress-meta">0%</div>
                  </div>
                  <div class="progress-track">
                    <div class="progress-fill" id="progress-fill"></div>
                  </div>
                </div>
              </div>
            </div>

            <div class="stage-toolbar" id="stage-toolbar">
              <div class="stage-toolbar-main">
                <div class="stage-meta">
                  <div class="stage-specs num" id="stage-specs">${escapeHtml(initialDemoSpecs)}</div>
                  <div class="stage-zoom-hint">${escapeHtml(t.zoomHint)}</div>
                </div>
                <div class="stage-buttons">
                  <div class="zoom-group" role="group" aria-label="${escapeHtml(t.zoomResetAria)}">
                    <button type="button" class="tool-btn tool-btn--icon" id="zoom-out-btn" aria-label="${escapeHtml(t.zoomOutAria)}" disabled>−</button>
                    <button type="button" class="tool-btn tool-btn--zoom num" id="zoom-reset-btn" aria-label="${escapeHtml(t.zoomResetAria)}">100%</button>
                    <button type="button" class="tool-btn tool-btn--icon" id="zoom-in-btn" aria-label="${escapeHtml(t.zoomInAria)}">+</button>
                  </div>
                  <button type="button" class="tool-btn" id="loupe-toggle-btn" disabled>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <circle cx="11" cy="11" r="7"></circle>
                      <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                    </svg>
                    <span>${escapeHtml(t.btnLoupe)}</span>
                  </button>
                  <button type="button" class="tool-btn" id="fullscreen-btn">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <polyline points="15 3 21 3 21 9"></polyline>
                      <polyline points="9 21 3 21 3 15"></polyline>
                      <line x1="21" y1="3" x2="14" y2="10"></line>
                      <line x1="3" y1="21" x2="10" y2="14"></line>
                    </svg>
                    <span id="fullscreen-label">${escapeHtml(t.btnFullscreen)}</span>
                  </button>
                  <button type="button" class="tool-btn" id="clear-btn" disabled>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M3 12a9 9 0 1 0 3-6.7L3 8"></path>
                      <polyline points="3 3 3 8 8 8"></polyline>
                    </svg>
                    <span>${escapeHtml(t.btnClear)}</span>
                  </button>
                  <div class="save-group" id="save-group">
                    <span class="save-format-wrap">
                      <select id="save-format-select" class="save-format-select" aria-label="Format">
                        <option value="png" selected>PNG</option>
                        <option value="jpg">JPG</option>
                        <option value="webp">WebP</option>
                      </select>
                    </span>
                    <button type="button" class="tool-btn tool-btn--save" id="download-btn" disabled>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                        <polyline points="7 10 12 15 17 10"></polyline>
                        <line x1="12" y1="15" x2="12" y2="3"></line>
                      </svg>
                      <span id="download-btn-label">${escapeHtml(t.btnDownload)}</span>
                    </button>
                  </div>
                  <button type="button" class="tool-btn tool-btn--compare" id="save-compare-btn" disabled title="${escapeHtml(ex.uiSaveCompareTitle)}">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <rect x="3" y="3" width="18" height="18" rx="2"></rect>
                      <line x1="12" y1="3" x2="12" y2="21"></line>
                      <polyline points="8 10 6 12 8 14"></polyline>
                      <polyline points="16 10 18 12 16 14"></polyline>
                    </svg>
                    <span>${escapeHtml(ex.uiSaveCompare)}</span>
                  </button>
                </div>
              </div>
              <div class="stage-handoff-row">
                <span class="stage-handoff-label">${lang === "ko" ? "이어서 편집" : lang === "ja" ? "続けて編集" : lang === "zh" ? "继续处理" : "Next Step"}</span>
                <div class="stage-handoff-pills">
                  <button type="button" class="tool-btn tool-btn--compact" id="send-to-compress-btn" disabled title="${escapeHtml(ex.uiSendCompressTitle)}">
                    <span>${escapeHtml(ex.uiSendCompress)}</span>
                  </button>
                  <a class="tool-btn tool-btn--compact" id="send-to-motion-gif-btn" href="/motion-gif/?lang=${lang}" title="${lang === "ko" ? "배경 제거·업스케일 결과를 움직이는 GIF 스티커로 바로 제작" : "Turn result into an animated GIF sticker"}">
                    <span>${lang === "ko" ? "GIF 스티커" : lang === "ja" ? "GIFステッカー" : lang === "zh" ? "GIF 贴纸" : "GIF Sticker"}</span>
                  </a>
                  <a class="tool-btn tool-btn--compact" id="send-to-depth3d-btn" href="/depth-3d/?lang=${lang}" title="${lang === "ko" ? "사진 1장을 Three.js 3D 입체 패럴랙스 영상으로 변환" : "Turn 1 photo into a 3D depth parallax video"}">
                    <span>${lang === "ko" ? "3D 입체 영상" : lang === "ja" ? "3D立体動画" : lang === "zh" ? "3D 立体视频" : "3D Depth Video"}</span>
                  </a>
                  <button type="button" class="tool-btn tool-btn--compact" id="send-to-camera-btn" disabled title="${escapeHtml(ex.uiSendCameraTitle)}">
                    <span>${escapeHtml(ex.uiSendCamera)}</span>
                  </button>
                </div>
              </div>
            </div>

            <div class="history-strip" id="history-strip" hidden>
              <div class="history-head">
                <div class="history-title-wrap">
                  <span class="history-title">${escapeHtml(UI_NEW.historyTitle)}</span>
                  <span class="history-count num" id="history-count">0 / 5</span>
                  <span class="history-mem num" id="history-mem"></span>
                </div>
                <button type="button" class="tool-btn tool-btn--compact" id="history-clear-btn">${escapeHtml(UI_NEW.historyClear)}</button>
              </div>
              <div class="history-list" id="history-list"></div>
            </div>
          </section>

          <aside class="control-board command-dock" aria-label="${escapeHtml(t.navStudio)}">
            <div class="dock-header-bar">
              <div class="mode-track" role="radiogroup" aria-label="${escapeHtml(t.modeSectionLabel)}">
                <button type="button" class="mode-pill${initialMode === "upscale" ? " is-selected" : ""}" data-mode="upscale" role="radio" aria-checked="${initialMode === "upscale"}">${escapeHtml(t.modeUpscale)}</button>
                <button type="button" class="mode-pill${initialMode === "remove-bg" ? " is-selected" : ""}" data-mode="remove-bg" role="radio" aria-checked="${initialMode === "remove-bg"}">${escapeHtml(t.modeRemoveBg)}</button>
                <button type="button" class="mode-pill${initialMode === "erase" ? " is-selected" : ""}" data-mode="erase" role="radio" aria-checked="${initialMode === "erase"}">${escapeHtml(lang === "ko" ? "AI 지우개" : lang === "ja" ? "AI消しゴム" : lang === "zh" ? "AI消除" : "AI Eraser")}</button>
                <button type="button" class="mode-pill${initialMode === "compress" ? " is-selected" : ""}" data-mode="compress" role="radio" aria-checked="${initialMode === "compress"}">${escapeHtml(lang === "ko" ? "용량 압축" : lang === "ja" ? "容量圧縮" : lang === "zh" ? "图片压缩" : "Compress")}</button>
                <button type="button" class="mode-pill${initialMode === "metadata" ? " is-selected" : ""}" data-mode="metadata" role="radio" aria-checked="${initialMode === "metadata"}">${escapeHtml(lang === "ko" ? "메타데이터" : lang === "ja" ? "メタデータ" : lang === "zh" ? "元数据" : "Metadata")}</button>
              </div>

              <div class="dock-group--cta">
                <button type="button" class="btn btn--primary" id="run-btn">
                  <svg class="btn-spark" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="m12 3 1.9 5.8L20 10.7l-5.2 2.4L12 19l-2.8-5.9L4 10.7l6.1-1.9L12 3Z"></path>
                  </svg>
                  <span id="run-btn-label">${escapeHtml(t.runBtn)}</span>
                </button>
                <button type="button" class="btn btn--secondary" id="cancel-btn" hidden>${escapeHtml(t.cancelBtn)}</button>
              </div>
            </div>

            <div class="dock-engine-row" id="dock-engine-row"${initialMode === "erase" || initialMode === "compress" || initialMode === "metadata" ? " hidden" : ""}>
              <div class="dock-group dock-group--engine">
                <div class="field-label">${escapeHtml(t.engineSectionLabel)}</div>
                <div class="engine-segmented" role="radiogroup" aria-label="${escapeHtml(t.engineSectionLabel)}">
                  <button type="button" class="choice-cell is-selected" data-engine="webgpu" role="radio" aria-checked="true">
                    <span class="choice-head">
                      <span class="choice-title">${escapeHtml(t.engineWebGpuName)}</span>
                      <span class="choice-badge choice-badge--lime">${escapeHtml(t.engineWebGpuBadge)}</span>
                    </span>
                    <span class="choice-note" id="engine-webgpu-note">${escapeHtml(t.engineWebGpuNote)}</span>
                  </button>
                  <button type="button" class="choice-cell" data-engine="kandinsky" role="radio" aria-checked="false">
                    <span class="choice-head">
                      <span class="choice-title">${escapeHtml(t.engineKandinskyName)}</span>
                      <span class="choice-badge" id="engine-kandinsky-badge">${escapeHtml(t.engineKandinskyBadge)}</span>
                    </span>
                    <span class="choice-note" id="engine-kandinsky-note">${escapeHtml(t.engineKandinskyNote)}</span>
                  </button>
                </div>
              </div>

              <div class="dock-group dock-group--scale" id="scale-group"${initialMode === "upscale" ? "" : " hidden"}>
                <div class="field-label">${escapeHtml(t.scaleSectionLabel)}</div>
                <div class="scale-track" role="radiogroup" aria-label="${escapeHtml(t.scaleSectionLabel)}">
                  <button type="button" class="scale-pill" data-scale="1" role="radio" aria-checked="false" disabled>${escapeHtml(t.scale1)}</button>
                  <button type="button" class="scale-pill" data-scale="2" role="radio" aria-checked="false">${escapeHtml(t.scale2)}</button>
                  <button type="button" class="scale-pill is-selected" data-scale="4" role="radio" aria-checked="true">${escapeHtml(t.scale4)}</button>
                </div>
              </div>
            </div>

            <div class="remote-transfer-banner" id="remote-transfer-note" role="status" aria-live="polite" hidden>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
              </svg>
              <span>${escapeHtml(t.ai20RemoteTransferNotice)}</span>
            </div>

            <div class="dock-creativity-row" id="creativity-group" hidden>
              <div class="field-head">
                <label class="field-label" for="creativity-input">${escapeHtml(t.creativityLabel)}</label>
                <span class="field-hint">${escapeHtml(t.creativityHint)}</span>
                <output class="num field-value" id="creativity-output">4</output>
              </div>
              <input id="creativity-input" class="range-input" type="range" min="0" max="8" step="1" value="4">
            </div>

            <div class="dock-options-row" id="local-model-options"${initialMode === "upscale" || initialMode === "remove-bg" ? "" : " hidden"}>
              <div class="option-group" id="upscale-model-group"${initialMode === "upscale" ? "" : " hidden"}>
                <span class="field-label">${lang === "ko" ? "화질 스타일 · 보정" : lang === "ja" ? "画質スタイル・補正" : lang === "zh" ? "画质风格与修复" : "Style & Enhance"}</span>
                <div class="option-pills" role="radiogroup" aria-label="${lang === "ko" ? "업스케일 스타일" : "Upscale style"}">
                  <button type="button" class="option-pill is-selected" data-upscale-model="photo" role="radio" aria-checked="true">${lang === "ko" ? "실사 사진" : lang === "ja" ? "実写写真" : lang === "zh" ? "实拍照片" : "Photo"}</button>
                  <button type="button" class="option-pill" data-upscale-model="anime" role="radio" aria-checked="false">${lang === "ko" ? "애니·일러스트" : lang === "ja" ? "アニメ・イラスト" : lang === "zh" ? "动漫·插画" : "Anime & Art"}</button>
                </div>
                <div class="option-pills" id="photo-style-options" role="radiogroup" aria-label="${photoOptions[0]}">
                  <button type="button" class="option-pill is-selected" data-photo-style="natural" role="radio" aria-checked="true">${photoOptions[1]}</button>
                  <button type="button" class="option-pill" data-photo-style="sharp" role="radio" aria-checked="false">${photoOptions[2]}</button>
                </div>
                <button type="button" class="option-toggle" id="face-restore-btn" aria-pressed="false" title="${lang === "ko" ? "인물 사진의 흐릿한 눈·입·피부를 선명하게 복원합니다" : "Restore blurry faces locally in your browser"}">
                  <span class="option-toggle-dot" aria-hidden="true"></span>
                  <span>${lang === "ko" ? "인물 얼굴 선명 복원" : lang === "ja" ? "顔くっきり補正" : lang === "zh" ? "人脸清晰修复" : "Face Restore"}</span>
                </button>
              </div>
              <div class="option-group" id="bg-model-group"${initialMode === "remove-bg" ? "" : " hidden"}>
                <span class="field-label">${lang === "ko" ? "누끼 모드" : lang === "ja" ? "切り抜きモード" : lang === "zh" ? "抠图模式" : "Cutout Mode"}</span>
                <div class="option-pills" role="radiogroup" aria-label="${lang === "ko" ? "배경 제거 모드" : "Cutout mode"}">
                  <button type="button" class="option-pill is-selected" data-bg-model="ben2" role="radio" aria-checked="true">${lang === "ko" ? "고화질 표준" : lang === "ja" ? "高画質標準" : lang === "zh" ? "高清标准" : "HD Standard"}</button>
                  <button type="button" class="option-pill" data-bg-model="birefnet" role="radio" aria-checked="false">${lang === "ko" ? "머리카락·테두리 정밀" : lang === "ja" ? "毛先・輪郭精密" : lang === "zh" ? "发丝边缘精细" : "Hair & Edge"}</button>
                </div>
              </div>
            </div>

            <div class="dock-cutout-row" id="cutout-studio-controls"${initialMode === "remove-bg" ? "" : " hidden"}>
              <div class="cutout-studio-line">
                <span class="field-label">${lang === "ko" ? "배경 채우기" : lang === "ja" ? "背景カラー" : lang === "zh" ? "背景填充" : "Background"}</span>
                <div class="cutout-bg-pills" id="cutout-bg-pills" role="radiogroup" aria-label="${lang === "ko" ? "배경 채우기 선택" : lang === "ja" ? "背景カラー選択" : lang === "zh" ? "选择背景填充" : "Background fill"}">
                  <button type="button" class="cutout-swatch-btn is-selected" data-cutout-bg="transparent" role="radio" aria-checked="true">
                    <span class="cutout-swatch cutout-swatch--checker" aria-hidden="true"></span>
                    <span>${lang === "ko" ? "투명" : lang === "ja" ? "透過" : lang === "zh" ? "透明" : "Transparent"}</span>
                  </button>
                  <button type="button" class="cutout-swatch-btn" data-cutout-bg="white" role="radio" aria-checked="false">
                    <span class="cutout-swatch" style="background:#ffffff" aria-hidden="true"></span>
                    <span>${lang === "ko" ? "순백" : lang === "ja" ? "純白" : lang === "zh" ? "纯白" : "White"}</span>
                  </button>
                  <button type="button" class="cutout-swatch-btn" data-cutout-bg="studio-gray" role="radio" aria-checked="false">
                    <span class="cutout-swatch" style="background:linear-gradient(135deg,#f8fafc,#cbd5e1)" aria-hidden="true"></span>
                    <span>${lang === "ko" ? "스튜디오" : lang === "ja" ? "スタジオ灰" : lang === "zh" ? "影棚灰" : "Studio"}</span>
                  </button>
                  <button type="button" class="cutout-swatch-btn" data-cutout-bg="id-blue" role="radio" aria-checked="false">
                    <span class="cutout-swatch" style="background:linear-gradient(135deg,#e0f2fe,#7dd3fc)" aria-hidden="true"></span>
                    <span>${lang === "ko" ? "증명 블루" : lang === "ja" ? "証明ブルー" : lang === "zh" ? "证件蓝" : "ID Blue"}</span>
                  </button>
                  <button type="button" class="cutout-swatch-btn" data-cutout-bg="warm-cream" role="radio" aria-checked="false">
                    <span class="cutout-swatch" style="background:linear-gradient(135deg,#fffdf9,#e6decb)" aria-hidden="true"></span>
                    <span>${lang === "ko" ? "웜 크림" : lang === "ja" ? "クリーム" : lang === "zh" ? "暖奶油" : "Cream"}</span>
                  </button>
                  <button type="button" class="cutout-swatch-btn" data-cutout-bg="peach-glow" role="radio" aria-checked="false">
                    <span class="cutout-swatch" style="background:linear-gradient(135deg,#fff1f2,#fdba74)" aria-hidden="true"></span>
                    <span>${lang === "ko" ? "피치" : lang === "ja" ? "ピーチ" : lang === "zh" ? "蜜桃渐变" : "Peach"}</span>
                  </button>
                  <button type="button" class="cutout-swatch-btn" data-cutout-bg="noir-dark" role="radio" aria-checked="false">
                    <span class="cutout-swatch" style="background:linear-gradient(135deg,#2d3342,#0f1117)" aria-hidden="true"></span>
                    <span>${lang === "ko" ? "다크" : lang === "ja" ? "ダーク" : lang === "zh" ? "暗黑" : "Dark"}</span>
                  </button>
                  <label class="cutout-swatch-btn cutout-swatch-btn--custom" data-cutout-bg="custom" role="radio" aria-checked="false">
                    <input type="color" id="cutout-custom-color" class="cutout-color-input" value="#dbeafe" aria-label="${lang === "ko" ? "배경 색상 직접 선택" : lang === "ja" ? "カスタム背景色" : lang === "zh" ? "自定义背景色" : "Custom background color"}">
                    <span>${lang === "ko" ? "직접 선택" : lang === "ja" ? "カスタム" : lang === "zh" ? "自定义" : "Custom"}</span>
                  </label>
                </div>
                <button type="button" class="option-toggle" id="cutout-shadow-btn" aria-pressed="false" title="${lang === "ko" ? "피사체 아래에 자연스러운 스튜디오 바닥·배경 그림자를 추가합니다" : lang === "ja" ? "被写体の下に自然なスタジオ影を追加します" : lang === "zh" ? "为主体添加自然的影棚柔和阴影" : "Add a natural soft studio floor and backdrop shadow"}">
                  <span class="option-toggle-dot" aria-hidden="true"></span>
                  <span>${lang === "ko" ? "자연 그림자" : lang === "ja" ? "自然な影" : lang === "zh" ? "自然阴影" : "Soft Shadow"}</span>
                </button>
              </div>
              <div class="cutout-studio-line">
                <span class="field-label">${lang === "ko" ? "비율 · 규격" : lang === "ja" ? "比率・サイズ" : lang === "zh" ? "画幅规格" : "Canvas Size"}</span>
                <div class="option-pills cutout-aspect-pills" id="cutout-aspect-pills" role="radiogroup" aria-label="${lang === "ko" ? "출력 비율 프리셋" : lang === "ja" ? "出力比率プリセット" : lang === "zh" ? "输出比例预设" : "Output aspect preset"}">
                  <button type="button" class="option-pill is-selected" data-cutout-aspect="original" role="radio" aria-checked="true">${lang === "ko" ? "원본 크기" : lang === "ja" ? "元の比率" : lang === "zh" ? "原图尺寸" : "Original"}</button>
                  <button type="button" class="option-pill" data-cutout-aspect="1:1" role="radio" aria-checked="false">${lang === "ko" ? "1:1 쇼핑몰" : lang === "ja" ? "1:1 EC商品" : lang === "zh" ? "1:1 电商主图" : "1:1 Product"}</button>
                  <button type="button" class="option-pill" data-cutout-aspect="3:4" role="radio" aria-checked="false">${lang === "ko" ? "3:4 증명·프로필" : lang === "ja" ? "3:4 証明・プロフィール" : lang === "zh" ? "3:4 证件/头像" : "3:4 ID / Portrait"}</button>
                  <button type="button" class="option-pill" data-cutout-aspect="4:5" role="radio" aria-checked="false">${lang === "ko" ? "4:5 인스타" : lang === "ja" ? "4:5 フィード" : lang === "zh" ? "4:5 竖版封面" : "4:5 Feed"}</button>
                  <button type="button" class="option-pill" data-cutout-aspect="9:16" role="radio" aria-checked="false">${lang === "ko" ? "9:16 쇼츠" : lang === "ja" ? "9:16 ショート" : lang === "zh" ? "9:16 竖屏" : "9:16 Story"}</button>
                </div>
              </div>
            </div>

            <div class="dock-compress-row" id="compress-controls"${initialMode === "compress" ? "" : " hidden"}>
              <div class="compress-studio-line">
                <span class="field-label">${lang === "ko" ? "출력 포맷" : lang === "ja" ? "出力形式" : lang === "zh" ? "输出格式" : "Format"}</span>
                <div class="option-pills" id="compress-format-pills" role="radiogroup" aria-label="${lang === "ko" ? "압축 출력 포맷" : lang === "ja" ? "圧縮出力形式" : lang === "zh" ? "压缩输出格式" : "Compression format"}">
                  <button type="button" class="option-pill is-selected" data-compress-format="webp" role="radio" aria-checked="true">${lang === "ko" ? "WebP (고압축·투명)" : lang === "ja" ? "WebP (高圧縮・透過)" : lang === "zh" ? "WebP (高压缩·透明)" : "WebP (Smallest)"}</button>
                  <button type="button" class="option-pill" data-compress-format="jpg" role="radio" aria-checked="false">${lang === "ko" ? "JPG (호환)" : lang === "ja" ? "JPG (高互換)" : lang === "zh" ? "JPG (通用)" : "JPG (Universal)"}</button>
                  <button type="button" class="option-pill" data-compress-format="png" role="radio" aria-checked="false">${lang === "ko" ? "PNG (투명 경량화)" : lang === "ja" ? "PNG (透過軽量)" : lang === "zh" ? "PNG (透明轻量)" : "PNG (Quantized)"}</button>
                </div>
                <button type="button" class="option-toggle" id="compress-auto" aria-pressed="false" hidden>
                  <span class="option-toggle-dot" aria-hidden="true"></span>${photoOptions[3]}
                </button>
                <div class="compress-quality-wrap" id="compress-manual">
                  <label class="field-label field-label--inline" for="compress-quality-input">${lang === "ko" ? "화질" : lang === "ja" ? "画質" : lang === "zh" ? "画质" : "Quality"}</label>
                  <input id="compress-quality-input" class="range-input compress-range" type="range" min="40" max="100" step="2" value="84">
                  <output class="num field-value" id="compress-quality-output">84%</output>
                </div>
                <span class="compress-savings-pill num" id="compress-savings-pill" hidden></span>
              </div>
              <div class="compress-studio-line">
                <span class="field-label">${lang === "ko" ? "목표 용량" : lang === "ja" ? "目標容量" : lang === "zh" ? "目标体积" : "Target Size"}</span>
                <div class="option-pills" id="compress-target-pills" role="radiogroup" aria-label="${lang === "ko" ? "목표 최대 용량" : lang === "ja" ? "目標最大容量" : lang === "zh" ? "目标最大体积" : "Target max file size"}">
                  <button type="button" class="option-pill is-selected" data-compress-target="0" role="radio" aria-checked="true">${lang === "ko" ? "제한 없음" : lang === "ja" ? "上限なし" : lang === "zh" ? "不限大小" : "No Cap"}</button>
                  <button type="button" class="option-pill" data-compress-target="1024" role="radio" aria-checked="false">${lang === "ko" ? "1MB 이하" : lang === "ja" ? "1MB以下" : lang === "zh" ? "≤ 1MB" : "≤ 1 MB"}</button>
                  <button type="button" class="option-pill" data-compress-target="500" role="radio" aria-checked="false">${lang === "ko" ? "500KB 이하" : lang === "ja" ? "500KB以下" : lang === "zh" ? "≤ 500KB" : "≤ 500 KB"}</button>
                  <button type="button" class="option-pill" data-compress-target="200" role="radio" aria-checked="false">${lang === "ko" ? "200KB 이하" : lang === "ja" ? "200KB以下" : lang === "zh" ? "≤ 200KB" : "≤ 200 KB"}</button>
                </div>
                <div class="compress-custom-wrap">
                  <input type="number" id="compress-target-custom" class="compress-custom-input num" min="50" max="5000" step="10" inputmode="numeric" placeholder="50~5000" aria-label="${escapeHtml(UI_NEW.customKbLabel)}">
                  <span class="compress-custom-unit num" aria-hidden="true">KB</span>
                  <button type="button" class="tool-btn tool-btn--compact" id="compress-target-apply-btn">${escapeHtml(UI_NEW.customKbApply)}</button>
                </div>
                <span class="field-label field-label--inline">${lang === "ko" ? "최대 크기" : lang === "ja" ? "最大解像度" : lang === "zh" ? "最大尺寸" : "Max Size"}</span>
                <div class="option-pills" id="compress-edge-pills" role="radiogroup" aria-label="${lang === "ko" ? "최대 해상도 제한" : lang === "ja" ? "最大解像度制限" : lang === "zh" ? "最大尺寸限制" : "Max dimension"}">
                  <button type="button" class="option-pill is-selected" data-compress-edge="0" role="radio" aria-checked="true">${lang === "ko" ? "원본 해상도" : lang === "ja" ? "元の解像度" : lang === "zh" ? "原始分辨率" : "Original"}</button>
                  <button type="button" class="option-pill" data-compress-edge="2560" role="radio" aria-checked="false">2560px</button>
                  <button type="button" class="option-pill" data-compress-edge="1920" role="radio" aria-checked="false">1920px</button>
                  <button type="button" class="option-pill" data-compress-edge="1280" role="radio" aria-checked="false">1280px</button>
                </div>
              </div>
              <div class="compress-target-status" id="compress-target-status" role="status" aria-live="polite" hidden></div>
            </div>

            <div class="dock-eraser-row" id="eraser-controls"${initialMode === "erase" ? "" : " hidden"}>
              <div class="eraser-head">
                <div class="eraser-brush-wrap">
                  <div class="eraser-tool-group" role="group" aria-label="${escapeHtml(ex.uiMaskTool)}">
                    <button type="button" class="tool-btn eraser-tool-btn is-selected" data-eraser-tool="paint" aria-pressed="true">🖌 ${escapeHtml(ex.uiPaint)}</button>
                    <button type="button" class="tool-btn eraser-tool-btn" data-eraser-tool="erase" aria-pressed="false">🩹 ${escapeHtml(ex.uiUnmask)}</button>
                  </div>
                  <label class="field-label field-label--inline" for="eraser-brush-size">${escapeHtml(ex.uiSize)}</label>
                  <input id="eraser-brush-size" class="range-input eraser-range" type="range" min="8" max="96" step="2" value="32">
                  <output class="num field-value" id="eraser-brush-val">32px</output>
                </div>
                <div class="eraser-actions">
                  <button type="button" class="tool-btn eraser-auto-btn" id="eraser-auto-corner-btn" title="${escapeHtml(ex.uiAutoCornerTitle)}">✦ ${escapeHtml(ex.uiAutoCorner)}</button>
                  <button type="button" class="tool-btn" id="eraser-undo-btn" disabled>${escapeHtml(ex.uiUndo)}</button>
                  <button type="button" class="tool-btn" id="eraser-clear-btn" disabled>${escapeHtml(ex.uiClear)}</button>
                  <button type="button" class="tool-btn" id="eraser-continue-btn" hidden>${escapeHtml(ex.uiEditResult)}</button>
                </div>
              </div>
              <p class="eraser-hint">${escapeHtml(ex.uiEraserHint)}</p>
            </div>

            <div class="dock-meta-row" id="metadata-controls"${initialMode === "metadata" ? "" : " hidden"}>
              <div class="meta-status-bar" id="meta-status-bar">
                <span class="meta-badge" id="meta-risk-badge">${escapeHtml(ex.uiMetaEmpty)}</span>
                <span class="meta-count num" id="meta-field-count"></span>
              </div>
              <div class="meta-cards" id="meta-cards" hidden>
                <div class="meta-card">
                  <div class="meta-card-title">${escapeHtml(ex.uiMetaCamera)}</div>
                  <div class="meta-kv-list" id="meta-camera-list"></div>
                </div>
                <div class="meta-card" id="meta-ai-card" hidden>
                  <div class="meta-card-head">
                    <span class="meta-card-title">${escapeHtml(ex.uiMetaPrompt)}</span>
                    <button type="button" class="tool-btn meta-copy-btn" id="meta-copy-prompt-btn">${escapeHtml(ex.uiMetaCopyPrompt)}</button>
                  </div>
                  <pre class="meta-prompt-box" id="meta-ai-prompt"></pre>
                </div>
              </div>
              <details class="meta-raw-details" id="meta-raw-details" hidden>
                <summary>${escapeHtml(ex.uiMetaRaw)}</summary>
                <div class="meta-raw-list" id="meta-raw-list"></div>
              </details>
            </div>

            <div class="dock-secondary-row">
              <input id="file-input" type="file" accept="image/png,image/jpeg,image/webp" multiple hidden>
              <div id="dropzone" class="dropzone" tabindex="0" role="button" aria-label="${escapeHtml(t.dropTitle)}">
                <span class="drop-icon-wrap" aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                    <polyline points="17 8 12 3 7 8"></polyline>
                    <line x1="12" y1="3" x2="12" y2="15"></line>
                  </svg>
                </span>
                <span class="drop-copy">
                  <span class="drop-title">${escapeHtml(t.dropTitle)}</span>
                  <span class="drop-hint">${escapeHtml(t.dropHint)}</span>
                </span>
              </div>
              <div class="upload-actions">
                <button type="button" class="btn btn--secondary" id="pick-file-btn">${escapeHtml(t.pickFileBtn)}</button>
                <button type="button" class="btn btn--ghost" id="sample-btn">${escapeHtml(t.sampleBtn)}</button>
              </div>
            </div>

            <div class="dock-batch-row" id="batch-panel" hidden>
              <div class="batch-head">
                <div class="batch-title-wrap">
                  <span class="batch-title">📦 ${escapeHtml(ex.uiBatchTitle)}</span>
                  <span class="batch-count num" id="batch-count">0 / 20</span>
                  <span class="batch-mode-chip" id="batch-mode-chip"></span>
                </div>
                <div class="batch-actions">
                  <button type="button" class="btn btn--primary batch-run-btn" id="batch-run-btn">▶ ${escapeHtml(ex.uiBatchRun)}</button>
                  <button type="button" class="tool-btn batch-retry-btn" id="batch-retry-btn" hidden>↻ ${escapeHtml(UI_NEW.retryBatch)}</button>
                  <button type="button" class="tool-btn tool-btn--save" id="batch-zip-btn" disabled>⬇ ${escapeHtml(ex.uiBatchZip)}</button>
                  <button type="button" class="tool-btn" id="batch-clear-btn">${escapeHtml(ex.uiBatchClear)}</button>
                </div>
              </div>
              <div class="batch-list" id="batch-list"></div>
              <p class="batch-hint">${escapeHtml(ex.uiBatchHint)}</p>
            </div>

            <div id="notice-box" class="notice-box" role="status" aria-live="polite" hidden></div>
          </aside>
        </div>

        <section class="loupe-panel" id="loupe-panel" hidden>
          <div class="loupe-head">
            <div>
              <h2>${escapeHtml(t.loupeTitle)}</h2>
              <p>${escapeHtml(t.loupeHint)}</p>
            </div>
            <div class="loupe-controls">
              <label class="loupe-size-control">
                <span>${escapeHtml(t.loupeSizeLabel)}</span>
                <input id="loupe-size-input" type="range" min="16" max="512" value="192">
                <output id="loupe-size-output" class="num">192 × 192 px</output>
              </label>
              <button type="button" class="tool-btn" id="loupe-actual-btn">${escapeHtml(t.loupeActualBtn)}</button>
            </div>
          </div>
          <div class="loupe-grid">
            <div class="loupe-col">
              <div class="loupe-caption">${escapeHtml(t.loupeRefCaption)}</div>
              <div class="loupe-overview" data-overview tabindex="0" role="group" aria-label="${escapeHtml(t.loupeRefCaption)}">
                <img id="loupe-ref-img" alt="${escapeHtml(t.loupeRefCaption)}" draggable="false">
                <div class="loupe-box" id="loupe-ref-box"></div>
              </div>
              <canvas id="loupe-ref-canvas" class="loupe-canvas" aria-label="${escapeHtml(t.loupeRefCaption)}"></canvas>
            </div>
            <div class="loupe-col">
              <div class="loupe-caption">${escapeHtml(t.loupeResCaption)}</div>
              <div class="loupe-overview" data-overview tabindex="0" role="group" aria-label="${escapeHtml(t.loupeResCaption)}">
                <img id="loupe-res-img" alt="${escapeHtml(t.loupeResCaption)}" draggable="false">
                <div class="loupe-box" id="loupe-res-box"></div>
              </div>
              <canvas id="loupe-res-canvas" class="loupe-canvas" aria-label="${escapeHtml(t.loupeResCaption)}"></canvas>
            </div>
          </div>
        </section>
      </div>
    </section>

${seoStepsHtml}    <section id="engines" class="engines-section">
      <div class="container">
        <div class="section-head">
          <h2>${escapeHtml(t.compareHeading)}</h2>
          <p class="lead">${escapeHtml(t.compareLead)}</p>
        </div>
        <div class="engine-bento">
${orderedEngineCardsHtml}
        </div>
      </div>
    </section>

    <section id="guide" class="guide-section">
      <div class="container guide-layout">
        <div class="guide-intro">
          <h2>${escapeHtml(t.guideHeading)}</h2>
          <p>${escapeHtml(t.guideIntro)}</p>
        </div>
        <div class="faq-list">
          ${seoCopy ? seoCopy.faq.map(([q, a], idx) => `<details class="faq-item"${idx === 0 ? " open" : ""}><summary>${escapeHtml(q)}</summary><p>${escapeHtml(a)}</p></details>`).join("\n          ") : ""}
          <details class="faq-item"${seoCopy ? "" : " open"}>
            <summary>${escapeHtml(t.guideQ1)}</summary>
            <p>${escapeHtml(t.guideA1)}</p>
          </details>
          <details class="faq-item">
            <summary>${escapeHtml(t.guideQ2)}</summary>
            <p>${escapeHtml(t.guideA2)}</p>
          </details>
          <details class="faq-item">
            <summary>${escapeHtml(t.guideQ3)}</summary>
            <p>${escapeHtml(t.guideA3)}</p>
          </details>
          <details class="faq-item">
            <summary>${escapeHtml(ex.q4)}</summary>
            <p>${escapeHtml(ex.a4)}</p>
          </details>
          <details class="faq-item">
            <summary>${escapeHtml(ex.q5)}</summary>
            <p>${escapeHtml(ex.a5)}</p>
          </details>
          <details class="faq-item">
            <summary>${escapeHtml(ex.q6)}</summary>
            <p>${escapeHtml(ex.a6)}</p>
          </details>
        </div>
      </div>
    </section>
  </main>

  <section id="lyric-view" class="lyric-embed-section" hidden aria-label="Lyric Music">
    <iframe id="lyric-frame" class="lyric-embed-frame" title="Lyric Music" loading="lazy"></iframe>
  </section>

  <section id="voice-view" class="lyric-embed-section" hidden aria-label="AI Voice and Subtitles">
    <iframe id="voice-frame" class="lyric-embed-frame" title="AI Voice and Subtitles" loading="lazy"></iframe>
  </section>

  <section id="studio3d-view" class="lyric-embed-section" hidden aria-label="3D Text and Logo Studio">
    <iframe id="studio3d-frame" class="lyric-embed-frame" title="3D Text and Logo Studio" loading="lazy"></iframe>
  </section>

  <section id="camera-view" class="lyric-embed-section" hidden aria-label="3D Camera Prompt Studio">
    <iframe id="camera-frame" class="lyric-embed-frame" title="3D Camera Prompt Studio" loading="lazy"></iframe>
  </section>

  <section id="ideogram-view" class="lyric-embed-section" hidden aria-label="Ideogram 4.6 Local Studio">
    <iframe id="ideogram-frame" class="lyric-embed-frame" title="Ideogram 4.6 Local Studio" loading="lazy"></iframe>
  </section>

  <section id="motion-gif-view" class="lyric-embed-section" hidden aria-label="GIF and Video Motion Studio">
    <iframe id="motion-gif-frame" class="lyric-embed-frame" title="GIF and Video Motion Studio" loading="lazy"></iframe>
  </section>

  <section id="depth3d-view" class="lyric-embed-section" hidden aria-label="3D Depth Photo Studio">
    <iframe id="depth3d-frame" class="lyric-embed-frame" title="3D Depth Photo Studio" loading="lazy"></iframe>
  </section>

  <div class="container" id="sponsor-slot-main" hidden></div>

  <footer class="mast-footer">
    <div class="container footer-inner">
      <div class="footer-brand">
        <span class="footer-title">Zero Work Studio</span>
        <p class="footer-note">${escapeHtml(t.footerRights)}</p>
        <p class="footer-contact">
          <span>${escapeHtml(t.footerContactLabel)}</span>
          <a href="mailto:kangyou04@naver.com">kangyou04@naver.com</a>
        </p>
      </div>
      <div class="footer-links">
        <button type="button" class="footer-link-btn" id="footer-pwa-install-btn" hidden title="${escapeHtml(ex.uiInstallAppTitle)}">${escapeHtml(ex.uiInstallApp)}</button>
        <a href="/advertise">${escapeHtml(ex.uiAdvertise)}</a>
        <a href="/privacy">${escapeHtml(t.footerPrivacy)}</a>
        <a href="/licenses">${escapeHtml(t.footerLicenses)}</a>
      </div>
    </div>
    <nav class="container footer-tools" aria-label="${escapeHtml(ex.uiFooterToolsAria)}">
      <a href="${LANG_PATHS[lang]}">${lang === "ko" ? "AI 사진 업스케일" : lang === "ja" ? "AI画像高画質化" : lang === "zh" ? "AI 图片放大" : "AI Photo Upscale"}</a>
      ${Object.entries(HOME_SEO_TOOLS).map(([slug, item]) => {
        const p = buildToolAlternatePaths(slug)[lang];
        const lbl = (item.copy[lang] || item.copy.ko).navLabel;
        return `<a href="${p}">${escapeHtml(lbl)}</a>`;
      }).join("\n      ")}
      ${Object.entries(MOTION_GIF_SEO_TOOLS).map(([slug, item]) => {
        const p = buildToolAlternatePaths(slug)[lang];
        const lbl = (item.copy[lang] || item.copy.ko).navLabel;
        return `<a href="${p}">${escapeHtml(lbl)}</a>`;
      }).join("\n      ")}
      <a href="/motion-gif/?lang=${lang}">${lang === "ko" ? "GIF 스티커 메이커" : lang === "ja" ? "GIFステッカー" : lang === "zh" ? "GIF 贴纸制作" : "GIF Sticker Maker"}</a>
      <a href="/depth-3d/?lang=${lang}">${lang === "ko" ? "3D 입체 사진 영상" : lang === "ja" ? "3D立体写真動画" : lang === "zh" ? "3D 立体视差视频" : "3D Depth Photo"}</a>
      <a href="/camera-studio/?lang=${lang}">${lang === "ko" ? "3D 카메라 프롬프트" : lang === "ja" ? "3Dカメラプロンプト" : lang === "zh" ? "3D 相机运镜" : "3D Camera Prompt"}</a>
      <a href="/3d-studio/?lang=${lang}">${lang === "ko" ? "3D 텍스트 · 로고" : lang === "ja" ? "3Dテキスト・ロゴ" : lang === "zh" ? "3D 立体文字" : "3D Text & Logo"}</a>
      <a href="/srt-studio/?lang=${lang}">${lang === "ko" ? "AI 성우 · SRT 자막" : lang === "ja" ? "AI音声・SRT字幕" : lang === "zh" ? "AI 配音 · SRT 字幕" : "AI Voice & SRT"}</a>
      <a href="/lyric-music/?lang=${lang}">${lang === "ko" ? "리릭 뮤직 비디오" : lang === "ja" ? "リリック動画作成" : lang === "zh" ? "歌词视频制作" : "Lyric Video Maker"}</a>
      <a href="/ideogram-studio/?lang=${lang}">Ideogram 4.6 Local</a>
    </nav>
  </footer>

  <div class="share-backdrop" id="share-modal" role="dialog" aria-modal="true" aria-labelledby="share-modal-title" hidden>
    <div class="share-dialog">
      <div class="share-dialog-head">
        <div>
          <h2 id="share-modal-title">${escapeHtml(t.shareTitle)}</h2>
          <p>${escapeHtml(t.shareDesc)}</p>
        </div>
        <button type="button" class="share-close-btn" id="share-close-btn" aria-label="${escapeHtml(t.shareClose)}">×</button>
      </div>
      <div class="share-grid">
        <button type="button" class="share-platform-btn" data-share-app="kakao" data-share-label="${lang === "ko" ? "카카오톡" : "KakaoTalk"}">
          <span class="share-platform-icon share-platform-icon--kakao" aria-hidden="true">K</span>
          <span>${lang === "ko" ? "카카오톡" : "KakaoTalk"}</span>
        </button>
        <button type="button" class="share-platform-btn" data-share-app="instagram" data-share-label="Instagram">
          <span class="share-platform-icon share-platform-icon--ig" aria-hidden="true">IG</span>
          <span>Instagram</span>
        </button>
        <button type="button" class="share-platform-btn" data-share-app="tiktok" data-share-label="TikTok">
          <span class="share-platform-icon share-platform-icon--tt" aria-hidden="true">♪</span>
          <span>TikTok</span>
        </button>
        <a class="share-platform-btn" data-share-platform="x" href="#" target="_blank" rel="noopener noreferrer">
          <span class="share-platform-icon share-platform-icon--x" aria-hidden="true">𝕏</span>
          <span>X</span>
        </a>
        <a class="share-platform-btn" data-share-platform="naver" href="#" target="_blank" rel="noopener noreferrer">
          <span class="share-platform-icon share-platform-icon--naver" aria-hidden="true">N</span>
          <span>Naver</span>
        </a>
        <a class="share-platform-btn" data-share-platform="threads" href="#" target="_blank" rel="noopener noreferrer">
          <span class="share-platform-icon share-platform-icon--threads" aria-hidden="true">@</span>
          <span>Threads</span>
        </a>
        <a class="share-platform-btn" data-share-platform="facebook" href="#" target="_blank" rel="noopener noreferrer">
          <span class="share-platform-icon share-platform-icon--fb" aria-hidden="true">f</span>
          <span>Facebook</span>
        </a>
        <a class="share-platform-btn" data-share-platform="line" href="#" target="_blank" rel="noopener noreferrer">
          <span class="share-platform-icon share-platform-icon--line" aria-hidden="true">L</span>
          <span>LINE</span>
        </a>
      </div>
      <p class="share-toast" id="share-toast" role="status" aria-live="polite" hidden></p>
      <div class="share-url-row">
        <input type="text" class="share-url-input" id="share-url-input" readonly value="${escapeHtml(`${origin}${canonicalPath}`)}">
        <button type="button" class="share-copy-btn" id="share-copy-btn">${escapeHtml(t.shareCopy)}</button>
      </div>
    </div>
  </div>

  <div class="share-backdrop" id="feedback-modal" role="dialog" aria-modal="true" aria-labelledby="feedback-modal-title" hidden>
    <div class="share-dialog">
      <div class="share-dialog-head">
        <div>
          <h2 id="feedback-modal-title">${escapeHtml(t.feedbackTitle)}</h2>
          <p>${escapeHtml(t.feedbackDesc)}</p>
        </div>
        <button type="button" class="share-close-btn" id="feedback-close-btn" aria-label="${escapeHtml(t.shareClose)}">×</button>
      </div>
      <form class="feedback-form" id="feedback-form">
        <div class="feedback-cats" role="radiogroup" aria-label="${escapeHtml(t.feedbackTitle)}">
          <button type="button" class="feedback-cat-btn is-selected" data-fb-cat="bug" role="radio" aria-checked="true">${escapeHtml(t.feedbackCatBug)}</button>
          <button type="button" class="feedback-cat-btn" data-fb-cat="idea" role="radio" aria-checked="false">${escapeHtml(t.feedbackCatIdea)}</button>
          <button type="button" class="feedback-cat-btn" data-fb-cat="other" role="radio" aria-checked="false">${escapeHtml(t.feedbackCatOther)}</button>
        </div>
        <textarea class="feedback-textarea" id="feedback-message" rows="4" maxlength="2000" required placeholder="${escapeHtml(t.feedbackPlaceholder)}"></textarea>
        <input type="text" class="feedback-input" id="feedback-contact" maxlength="120" placeholder="${escapeHtml(t.feedbackContactPlaceholder)}">
        <input type="text" id="feedback-hp" name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px;opacity:0;pointer-events:none" aria-hidden="true">
        <p class="feedback-status" id="feedback-status" role="status" aria-live="polite" hidden></p>
        <button type="submit" class="btn btn--primary feedback-submit-btn" id="feedback-submit-btn">${escapeHtml(t.feedbackSubmit)}</button>
      </form>
    </div>
  </div>

  <div class="studio-sheet-backdrop" id="studio-sheet-modal" role="dialog" aria-modal="true" aria-labelledby="studio-sheet-title" hidden>
    <div class="studio-sheet-dialog">
      <div class="studio-sheet-handle" aria-hidden="true"></div>
      <div class="studio-sheet-head">
        <div>
          <h2 id="studio-sheet-title">${escapeHtml(UI_NEW.allToolsTitle)}</h2>
          <p>${escapeHtml(UI_NEW.allToolsSub)}</p>
        </div>
        <button type="button" class="share-close-btn" id="studio-sheet-close-btn" aria-label="${escapeHtml(t.shareClose)}">×</button>
      </div>
      <div class="studio-sheet-quick" id="studio-sheet-quick" hidden></div>
      <div class="studio-sheet-grid" id="studio-sheet-grid">
        ${STUDIO_SHEET_LIST.map((item, idx) => `<div class="studio-sheet-row${idx === 0 ? " is-active" : ""}" data-sheet-row="${item.id}">
          <button type="button" class="studio-sheet-item" data-sheet-tab="${item.id}">
            <span class="studio-sheet-icon" aria-hidden="true">${STUDIO_ICONS[item.id]}</span>
            <span class="studio-sheet-meta">
              <span class="studio-sheet-name">${escapeHtml(item.name)}</span>
              <span class="studio-sheet-desc">${escapeHtml(item.desc)}</span>
            </span>
          </button>
          <button type="button" class="studio-fav-btn" data-fav-tab="${item.id}" aria-pressed="false" aria-label="${escapeHtml(UI_NEW.favToggleAria)}: ${escapeHtml(item.name)}" title="${escapeHtml(UI_NEW.favToggleAria)}">☆</button>
        </div>`).join("\n        ")}
      </div>
      <div class="studio-sheet-footer">
        <button type="button" class="tool-btn" id="sheet-share-btn">${escapeHtml(t.shareBtn)}</button>
        <button type="button" class="tool-btn" id="sheet-feedback-btn">${escapeHtml(t.feedbackBtn)}</button>
      </div>
    </div>
  </div>

  <script id="boot-config" type="application/json">${bootConfig}</script>
  <script type="module" src="/js/app.js"></script>
  <script type="module" src="/js/sponsors.js"></script>
</body>
</html>`;
}

export function renderLegalPage({ kind, origin, env }) {
  const isPrivacy = kind === "privacy";
  const title = isPrivacy ? "개인정보처리방침 | AI 사진 업스케일" : "오픈소스 라이선스 | AI 사진 업스케일";
  const description = isPrivacy
    ? "AI 사진 업스케일의 이미지 처리 방식, 서버 미전송 원칙 및 임시 캐시 삭제 정책 안내"
    : "AI 사진 업스케일에 사용된 오픈소스 모델 및 소프트웨어 라이선스 고지";
  const head = buildHead({
    lang: "ko",
    origin,
    title,
    description,
    canonicalPath: isPrivacy ? "/privacy" : "/licenses",
    alternatePaths: null,
    env,
  });

  const body = isPrivacy
    ? `
      <h1>개인정보처리방침</h1>
      <p class="lead">AI 사진 업스케일은 사용자의 이미지 프라이버시를 최우선으로 설계되었습니다.</p>
      <div class="legal-rows">
        <article class="legal-card">
          <h3>1. 브라우저 WebGPU 기본 모드 (서버 미전송)</h3>
          <p>기본 모드로 선택한 이미지는 사용자의 웹 브라우저(WebGPU 또는 WASM) 내부 메모리에서만 처리됩니다. 이미지 파일은 운영자 서버로 업로드되거나 저장되지 않습니다.</p>
        </article>
        <article class="legal-card">
          <h3>2. AI 2.0 고화질 모드 (선택 시 임시 처리)</h3>
          <p>사용자가 직접 AI 2.0 모드를 선택해 실행하는 경우에만 이미지가 원격 GPU 추론 서버로 전송됩니다. 생성된 결과 파일은 임시 캐시 만료 정책(최대 1시간 주기 정리)에 따라 자동 삭제되며 별도 학습에 사용되지 않습니다.</p>
        </article>
        <article class="legal-card">
          <h3>3. 브라우저 로컬 캐시 및 설정 저장</h3>
          <p>언어, 테마, 프리셋 설정은 이 브라우저의 localStorage에 저장됩니다. AI 모델 등은 다시 내려받는 시간을 줄이기 위해 브라우저 캐시에 보관할 수 있습니다.</p>
          <p>AI 성우의 미리듣기와 음성 합성에 동의하면 같은 약관에 다시 동의할 필요가 없도록 이 브라우저의 localStorage에 약관 버전별 동의 여부를 저장합니다. 동의 기록은 서버로 전송하지 않습니다. AI 성우 화면에서 동의 체크를 해제하면 해당 기록이 삭제됩니다.</p>
          <p>브라우저에서 이 사이트의 데이터를 삭제해 저장된 설정과 동의 기록, 캐시를 지울 수 있습니다. 개인을 식별하는 광고 쿠키는 사용하지 않습니다.</p>
        </article>
        <article class="legal-card">
          <h3>4. 쿠키 없는 익명 접속 통계 및 남용 방지용 IP 해시</h3>
          <p>서비스 품질 개선을 위해 쿠키를 사용하지 않는 개인정보 보호형 통계 도구(Umami Cloud, Cloudflare Web Analytics)로 페이지 방문 수와 기능 사용 횟수만 익명 집계합니다. 또한 피드백 도배·원격 GPU 비정상 자동 요청 방지를 위해 요청 IP의 단방향 SHA-256 해시 프리픽스만 Cloudflare 에지 캐시에 최대 24시간 임시 보관 후 자동 파기합니다.</p>
        </article>
        <article class="legal-card">
          <h3>5. 선택적 외부 처리자·CDN 및 비공개 피드백</h3>
          <p>사용자가 원격 AI 2.0을 선택한 경우 Google Cloud Run(싱가포르) 또는 Modal 원격 GPU로 이미지가 임시 전송되며, 브라우저 AI 모델·폰트·라이브러리 로딩에는 Hugging Face·jsDelivr·Google Fonts CDN이 사용됩니다. 3D 카메라 한글 장면 자동 번역 사용 시에만 입력 문구가 MyMemory 번역 API로 전송됩니다. 상단 피드백 창을 통해 직접 보낸 의견과 선택 입력 연락처만 비공개 저장소에 보관되며, 운영자 확인 후 삭제할 수 있습니다.</p>
        </article>
      </div>`
    : `
      <h1>오픈소스 라이선스 고지</h1>
      <p class="lead">법적 고지 의무가 있는 오픈소스 소프트웨어 및 AI 모델의 저작권, 라이선스 원문, 면책 조항 및 필수 이용 제한 조건입니다.</p>
      <div class="license-notice-bar">
        <a class="btn btn--secondary" href="/THIRD_PARTY_NOTICES.txt" target="_blank" rel="noopener">라이선스 및 제3자 고지문 보기 (THIRD_PARTY_NOTICES.txt)</a>
      </div>
      <div class="legal-rows">
        <article class="legal-card">
          <h3>1. BSD-3-Clause — Real-ESRGAN</h3>
          <ul class="license-list">
            <li><strong>Real-ESRGAN</strong> (<code>realesr-general-x4v3.onnx</code>, <code>RealESRGAN_x4plus_anime_6B.onnx</code>) — Copyright (c) 2021, Xintao Wang. All rights reserved.</li>
          </ul>
          <details class="license-details">
            <summary>라이선스 원문 및 면책 조항 보기 (BSD-3-Clause)</summary>
            <pre class="license-pre">BSD 3-Clause License

Copyright (c) 2021, Xintao Wang
All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.</pre>
          </details>
        </article>

        <article class="legal-card">
          <h3>2. MIT License</h3>
          <ul class="license-list">
            <li><strong>ONNX Runtime Web</strong> (<code>onnxruntime-web</code>) — Copyright (c) Microsoft Corporation</li>
            <li><strong>OpenCV YuNet</strong> — Copyright (c) 2020 Shiqi Yu &lt;shiqi.yu@gmail.com&gt;</li>
            <li><strong>Three.js</strong> (<code>three</code>) — Copyright (c) 2010-2024 three.js authors</li>
            <li><strong>opentype.js</strong> — Copyright (c) 2020 Frederik De Bleser</li>
            <li><strong>mp4-muxer</strong> — Copyright (c) 2023 Vanilagy</li>
            <li><strong>gifenc</strong> — Copyright (c) 2017 Matt DesLauriers</li>
            <li><strong>BEN2</strong> (<code>BEN2-ONNX</code>, PramaLLC/BEN2) — Copyright (c) 2025 Prama LLC</li>
            <li><strong>Whisper</strong> (<code>whisper-large-v3-turbo</code>) — Copyright (c) 2022 OpenAI</li>
          </ul>
          <details class="license-details">
            <summary>라이선스 원문 및 면책 조항 보기 (MIT License)</summary>
            <pre class="license-pre">MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.</pre>
          </details>
        </article>

        <article class="legal-card">
          <h3>3. Apache License 2.0</h3>
          <ul class="license-list">
            <li><strong>Transformers.js</strong> (<code>@huggingface/transformers</code>) — Copyright Hugging Face</li>
            <li><strong>LaMa</strong> (<code>LaMa-ONNX</code>, advimman/lama · Carve/LaMa-ONNX)</li>
            <li><strong>ORMBG</strong> (<code>ormbg-ONNX</code>, schirrmacher/ormbg)</li>
            <li><strong>Depth Anything V2 Small</strong> (<code>Depth-Anything-V2-Small</code>)</li>
            <li><strong>RestoreFormer++</strong> (<code>restoreformer_plus_plus.onnx</code>)</li>
          </ul>
          <details class="license-details">
            <summary>보증 및 책임 제한 원문 (Apache-2.0 제7·8조)</summary>
            <pre class="license-pre">7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.</pre>
          </details>
        </article>

        <article class="legal-card">
          <h3 id="voice-terms">4. BigScience Open RAIL-M — Supertonic 3</h3>
          <ul class="license-list">
            <li><strong>Supertonic 3</strong> (<code>open-world-group/Supertonic-3-ONNX</code> · 원본 <code>supertone-oss-archive/supertonic-3</code>) — Copyright (c) 2026 Supertone Inc.</li>
          </ul>
          <p>미리듣기와 합성, 생성한 음성의 이용에는 제5조와 부록 A의 모든 제한이 적용됩니다. 음성을 사용할 때 AI로 생성했다는 사실을 명확히 밝히세요. 동의 없이 다른 사람을 사칭하거나 미성년자에게 해를 끼치는 등 부록 A에서 금지하는 용도로 사용할 수 없습니다.</p>
          <details class="license-details">
            <summary>사용 제한 원문 (부록 A) 및 보증·책임 제한 원문 (제9·10조)</summary>
            <pre class="license-pre">Attachment A

Use Restrictions

You agree not to use the Model or Derivatives of the Model:
(a) In any way that violates any applicable national, federal, state, local or international law
or regulation;
(b) For the purpose of exploiting, harming or attempting to exploit or harm minors in any
way;
(c) To generate or disseminate verifiably false information and/or content with the purpose of
harming others;
(d) To generate or disseminate personal identifiable information that can be used to harm an
individual;
(e) To generate or disseminate information and/or content (e.g. images, code, posts, articles),
and place the information and/or content in any context (e.g. bot generating tweets)
without expressly and intelligibly disclaiming that the information and/or content is
machine generated;
(f) To defame, disparage or otherwise harass others;
(g) To impersonate or attempt to impersonate (e.g. deepfakes) others without their consent;
(h) For fully automated decision making that adversely impacts an individual’s legal rights or
otherwise creates or modifies a binding, enforceable obligation;
(i) For any use intended to or which has the effect of discriminating against or harming
individuals or groups based on online or offline social behavior or known or predicted
personal or personality characteristics;
(j) To exploit any of the vulnerabilities of a specific group of persons based on their age,
social, physical or mental characteristics, in order to materially distort the behavior of a
person pertaining to that group in a manner that causes or is likely to cause that person or
another person physical or psychological harm;
(k) For any use intended to or which has the effect of discriminating against individuals or
groups based on legally protected characteristics or categories;
(l) To provide medical advice and medical results interpretation;
(m) To generate or disseminate information for the purpose to be used for administration of
justice, law enforcement, immigration or asylum processes, such as predicting an
individual will commit fraud/crime commitment (e.g. by text profiling, drawing causal
relationships between assertions made in documents, indiscriminate and
arbitrarily-targeted use).

9. Disclaimer of Warranty. Unless required by applicable law or agreed to in writing, Licensor provides
the Model and the Complementary Material (and each Contributor provides its Contributions) on an "AS
IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied,
including, without limitation, any warranties or conditions of TITLE, NON-INFRINGEMENT,
MERCHANTABILITY , or FITNESS FOR A PARTICULAR PURPOSE. You are solely responsible for
determining the appropriateness of using or redistributing the Model, Derivatives of the Model, and the
Complementary Material and assume any risks associated with Your exercise of permissions under this
License.

10. Limitation of Liability. In no event and under no legal theory, whether in tort (including negligence),
contract, or otherwise, unless required by applicable law (such as deliberate and grossly negligent acts) or
agreed to in writing, shall any Contributor be liable to You for damages, including any direct, indirect,
special, incidental, or consequential damages of any character arising as a result of this License or out of
the use or inability to use the Model and the Complementary Material (including but not limited to
damages for loss of goodwill, work stoppage, computer failure or malfunction, or any and all other
commercial damages or losses), even if such Contributor has been advised of the possibility of such
damages.</pre>
          </details>
        </article>
      </div>`;

  return `<!doctype html>
<html lang="ko">
${head}
<body>
  <header class="topbar">
    <div class="container topbar-inner">
      <a class="brand brand-tab is-active" href="/"><span class="brand-icon" aria-hidden="true">Z</span><span>Zero Work Studio</span></a>
      <div class="topbar-actions">
        <button type="button" class="icon-pill-btn" id="theme-toggle-btn" aria-label="다크·라이트 테마 전환" title="다크·라이트 테마 전환">
          <svg class="icon-sun" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>
          <svg class="icon-moon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
        </button>
        <a class="btn btn--secondary" href="/">스튜디오로 돌아가기</a>
      </div>
    </div>
  </header>
  <main class="legal-main">
    <div class="container">
      ${body}
    </div>
  </main>
  <script>document.getElementById("theme-toggle-btn")?.addEventListener("click",function(){var h=document.documentElement;h.classList.add("is-theme-switching");var n=h.dataset.theme==="dark"?"light":"dark";h.dataset.theme=n;try{localStorage.setItem("ai-photo-upscale.theme",n);}catch(e){}requestAnimationFrame(function(){requestAnimationFrame(function(){h.classList.remove("is-theme-switching");});});});</script>
</body>
</html>`;
}

export function renderRobotsTxt(origin) {
  return `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${origin}/sitemap.xml\n`;
}

export function renderSitemapXml(origin) {
  const seoSlugs = [...Object.keys(HOME_SEO_TOOLS), ...Object.keys(MOTION_GIF_SEO_TOOLS)];
  const seoUrls = seoSlugs.flatMap((slug) =>
    SUPPORTED_LANGS.map((code) => buildToolAlternatePaths(slug)[code]),
  );
  const urls = [
    "/", "/en", "/ja", "/zh",
    ...seoUrls,
    "/lyric-music/", "/srt-studio/", "/3d-studio/", "/camera-studio/",
    "/depth-3d/", "/ideogram-studio/", "/motion-gif/", "/advertise",
    "/privacy", "/licenses",
  ];
  const items = urls
    .map((path) => `  <url><loc>${escapeHtml(`${origin}${path}`)}</loc></url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items}\n</urlset>\n`;
}

export function renderFeedbackAdminPage({ origin, env }) {
  const head = buildHead({
    lang: "ko",
    origin,
    title: "비밀 피드백 관리 | Zero Work Studio",
    description: "운영자 전용 비공개 피드백 게시판",
    canonicalPath: "/admin/feedback",
    alternatePaths: null,
    privatePage: true,
    env,
  });
  return `<!doctype html>
<html lang="ko">
${head}
<body>
  <header class="topbar">
    <div class="container topbar-inner">
      <a class="brand brand-tab is-active" href="/"><span class="brand-icon" aria-hidden="true">Z</span><span>Zero Work Studio · 비밀 피드백함</span></a>
      <a class="btn btn--secondary" href="/">스튜디오로 돌아가기</a>
    </div>
  </header>
  <main class="legal-main">
    <div class="container" style="max-width:860px">
      <h1>운영자 전용 비밀 피드백함</h1>
      <p class="lead">사용자가 남긴 비공개 개선 요청·오류 제보를 비밀번호 인증 후 확인하고 관리합니다</p>
      <form id="admin-auth-form" style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:18px">
        <input id="admin-key-input" type="password" class="feedback-input" style="flex:1;min-width:220px" placeholder="관리자 비밀번호 입력" required>
        <button type="submit" class="btn btn--primary" style="min-height:42px">로그인 · 잠금 해제</button>
        <button type="button" id="admin-refresh-btn" class="btn btn--secondary" hidden>새로고침</button>
        <button type="button" id="admin-logout-btn" class="btn btn--secondary" hidden>로그아웃</button>
      </form>
      <div id="admin-filters" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px" hidden>
        <button type="button" class="tool-btn is-active" data-filter="all">전체</button>
        <button type="button" class="tool-btn" data-filter="bug">불편·오류</button>
        <button type="button" class="tool-btn" data-filter="idea">기능 제안</button>
        <button type="button" class="tool-btn" data-filter="other">기타 문의</button>
      </div>
      <div id="admin-gpu-stats" class="legal-card" style="padding:14px 16px;margin-bottom:14px;" hidden>
        <strong style="font-size:0.86rem;color:var(--color-ink);display:block;margin-bottom:6px;">오늘 원격 GPU (AI 2.0) 사용 현황</strong>
        <div id="admin-gpu-stats-body" style="font-size:0.82rem;color:var(--color-ink-2);line-height:1.6;"></div>
      </div>
      <p id="admin-status" class="feedback-status" hidden></p>
      <div id="admin-list" style="display:flex;flex-direction:column;gap:12px"></div>
    </div>
  </main>
  <script>
    (function () {
      const form = document.getElementById("admin-auth-form");
      const input = document.getElementById("admin-key-input");
      const refreshBtn = document.getElementById("admin-refresh-btn");
      const logoutBtn = document.getElementById("admin-logout-btn");
      const filtersEl = document.getElementById("admin-filters");
      const statusEl = document.getElementById("admin-status");
      const listEl = document.getElementById("admin-list");
      const gpuStatsCard = document.getElementById("admin-gpu-stats");
      const gpuStatsBody = document.getElementById("admin-gpu-stats-body");
      // Discard keys stored by earlier versions. Keep the current login in memory only.
      try { sessionStorage.removeItem("zws.feedback.adminKey"); } catch {}
      const catNames = { bug: "불편·오류", idea: "기능 제안", other: "기타 문의" };
      const appNames = { upscale: "AI 업스케일", lyric: "리릭 뮤직", voice: "AI 성우·자막", "3d": "3D 텍스트", camera: "3D 카메라", ideogram: "Ideogram 4.6", "motion-gif": "GIF·동영상", "depth-3d": "3D 입체 영상" };
      let cachedItems = [];
      let activeFilter = "all";
      let activeKey = "";

      function showStatus(msg, isError) {
        statusEl.hidden = !msg;
        statusEl.textContent = msg || "";
        statusEl.classList.toggle("is-error", Boolean(isError));
      }

      function renderList() {
        const filtered = activeFilter === "all" ? cachedItems : cachedItems.filter((it) => it.category === activeFilter);
        listEl.innerHTML = "";
        if (!filtered.length) {
          showStatus(cachedItems.length ? "선택한 분류에 등록된 피드백이 없습니다" : "아직 등록된 비밀 피드백이 없습니다", false);
          return;
        }
        showStatus("총 " + cachedItems.length + "건 중 " + filtered.length + "건 표시", false);
        for (const item of filtered) {
          const card = document.createElement("article");
          card.className = "legal-card";
          const head = document.createElement("div");
          head.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;flex-wrap:wrap";
          const meta = document.createElement("div");
          meta.style.cssText = "display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:0.78rem;color:var(--color-muted)";
          const badge = document.createElement("span");
          badge.className = "lime-pill";
          badge.textContent = catNames[item.category] || item.category;
          const info = document.createElement("span");
          info.textContent = (appNames[item.app] || "AI 업스케일") + " · " + (item.lang || "ko").toUpperCase() + " · " + (item.createdAt || "");
          meta.append(badge, info);
          const del = document.createElement("button");
          del.type = "button";
          del.className = "tool-btn";
          del.textContent = "삭제";
          del.addEventListener("click", async () => {
            if (!window.confirm("이 피드백을 삭제할까요?")) return;
            del.disabled = true;
            try {
              const dRes = await fetch("/api/admin/feedback?key=" + encodeURIComponent(item.key), {
                method: "DELETE",
                headers: { authorization: "Bearer " + activeKey },
              });
              if (dRes.ok && activeKey) {
                loadItems(activeKey);
              } else {
                del.disabled = false;
                showStatus("삭제에 실패했습니다 (HTTP " + dRes.status + ")", true);
              }
            } catch {
              del.disabled = false;
              showStatus("네트워크 오류로 삭제하지 못했습니다", true);
            }
          });
          head.append(meta, del);
          const body = document.createElement("p");
          body.style.cssText = "white-space:pre-wrap;color:var(--color-ink);font-size:0.95rem;line-height:1.65;margin-bottom:8px";
          body.textContent = item.message || "";
          card.append(head, body);
          if (item.contact) {
            const contact = document.createElement("p");
            contact.style.cssText = "font-size:0.8rem;color:var(--color-muted)";
            contact.textContent = "회신 연락처: " + item.contact;
            card.append(contact);
          }
          listEl.append(card);
        }
      }

      let requestId = 0;
      async function loadItems(key) {
        const id = ++requestId;
        showStatus("불러오는 중...", false);
        let res;
        try {
          res = await fetch("/api/admin/feedback", {
            headers: { authorization: "Bearer " + key },
            cache: "no-store",
          });
        } catch {
          if (id === requestId) showStatus("네트워크 오류로 목록을 불러오지 못했습니다", true);
          return;
        }
        if (id !== requestId) return;
        if (!res.ok) {
          activeKey = "";
          cachedItems = [];
          refreshBtn.hidden = true;
          logoutBtn.hidden = true;
          filtersEl.hidden = true;
          listEl.innerHTML = "";
          showStatus(res.status === 401 ? "비밀번호가 올바르지 않습니다" : "서버 설정을 확인해 주세요 (HTTP " + res.status + ")", true);
          return;
        }
        activeKey = key;
        input.value = "";
        refreshBtn.hidden = false;
        logoutBtn.hidden = false;
        filtersEl.hidden = false;
        let data;
        try {
          data = await res.json();
        } catch {
          if (id === requestId) showStatus("서버 응답 형식이 올바르지 않습니다", true);
          return;
        }
        if (id !== requestId) return;
        cachedItems = data.items || [];
        renderList();
        try {
          const gRes = await fetch("/api/admin/gpu-stats", {
            headers: { authorization: "Bearer " + key },
            cache: "no-store",
          });
          if (gRes.ok && id === requestId && gpuStatsCard && gpuStatsBody) {
            const gd = await gRes.json();
            const s = gd.stats || {};
            gpuStatsCard.hidden = false;
            gpuStatsBody.textContent =
              (gd.date || "") + " KST · 업스케일 " + (s.enhance || 0) + "회 · 배경 제거 " + (s.removeBg || 0) +
              "회 · 오류 " + (s.errors || 0) + "회 · 버스트 차단 " + (s.burstBlocked || 0) +
              "회 · 중복 차단 " + (s.concurrentBlocked || 0) + "회 · 진행 중 " + (gd.activeInflight || 0) +
              "건 · 일일 한도 " + (gd.ai20DailyLimit === 0 ? "무제한(0)" : gd.ai20DailyLimit + "회") +
              (gd.emergencyDisabled ? " · [비상 중단 활성화]" : "");
          }
        } catch {}
      }

      filtersEl.querySelectorAll("[data-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeFilter = btn.dataset.filter || "all";
          filtersEl.querySelectorAll("[data-filter]").forEach((b) => b.classList.toggle("is-active", b === btn));
          renderList();
        });
      });

      logoutBtn.addEventListener("click", () => {
        ++requestId;
        activeKey = "";
        cachedItems = [];
        input.value = "";
        refreshBtn.hidden = true;
        logoutBtn.hidden = true;
        filtersEl.hidden = true;
        if (gpuStatsCard) gpuStatsCard.hidden = true;
        listEl.innerHTML = "";
        showStatus("로그아웃되었습니다", false);
      });

      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const key = input.value.trim();
        if (key) loadItems(key);
      });
      refreshBtn.addEventListener("click", () => {
        if (activeKey) loadItems(activeKey);
      });
    })();
  </script>
</body>
</html>`;
}

export function renderAdvertisePage({ origin, env }) {
  const head = buildHead({
    lang: "ko",
    origin,
    title: "배너 광고 · 스폰서 협업 안내 (Advertise) | Zero Work Studio",
    description: "AI 영상·이미지 크리에이터 전용 무설치 웹 스튜디오 Zero Work Studio의 직접 배너 스폰서 및 제휴 협업 안내",
    keywords: "Zero Work Studio advertise, AI video sponsor banner, AI creator media kit",
    faqItems: [],
    canonicalPath: "/advertise",
    alternatePaths: null,
    env,
  });

  return `<!doctype html>
<html lang="ko">
${head}
<body>
  <header class="topbar">
    <div class="container topbar-inner">
      <a class="brand brand-tab is-active" href="/"><span class="brand-icon" aria-hidden="true">Z</span><span>Zero Work Studio</span></a>
      <div class="topbar-actions">
        <button type="button" class="icon-pill-btn" id="theme-toggle-btn" aria-label="다크·라이트 테마 전환" title="다크·라이트 테마 전환">
          <svg class="icon-sun" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>
          <svg class="icon-moon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
        </button>
        <a class="btn btn--secondary" href="/">스튜디오로 돌아가기</a>
      </div>
    </div>
  </header>
  <main class="container" style="max-width:880px;padding:36px 20px 64px;">
    <span class="lime-pill" style="margin-bottom:12px;">DIRECT SPONSOR · MEDIA KIT</span>
    <h1 style="margin:0 0 10px;font-size:clamp(26px,4vw,34px);letter-spacing:-0.02em;max-width:100%;">배너 광고 · 스폰서 협업 안내 / Advertise with Us</h1>
    <p style="margin:0 0 28px;color:var(--color-ink-2);font-size:15px;line-height:1.65;max-width:100%;">
      Zero Work Studio는 <strong>AI 영상·이미지 크리에이터</strong>가 매일 사용하는 무료 브라우저 제작 스튜디오입니다.
      AI 영상 생성 플랫폼(Kling, Hailuo, Runway, Vidu, Pollo, Higgsfield 등), GPU 클라우드, 크리에이터 툴의 <strong>직접 배너 스폰서 및 제휴 파트너십</strong>을 받습니다.
    </p>

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;margin-bottom:24px;">
      <div class="legal-card" style="padding:18px;">
        <h3 style="margin:0 0 6px;font-size:15px;color:var(--color-ink);">100% AI 크리에이터 타깃</h3>
        <p style="margin:0;font-size:13px;color:var(--color-ink-2);line-height:1.6;">AI 업스케일·배경제거·AI 지우개, 3D 카메라(ControlNet Depth/OpenPose), 3D 입체 영상, 3D 텍스트, AI 성우·자막, 리릭 뮤직, Ideogram 4.6 사용자</p>
      </div>
      <div class="legal-card" style="padding:18px;">
        <h3 style="margin:0 0 6px;font-size:15px;color:var(--color-ink);">글로벌 4개국어 유입</h3>
        <p style="margin:0;font-size:13px;color:var(--color-ink-2);line-height:1.6;">한국어 · English · 日本語 · 简体中文 네이티브 UI 지원. X(Twitter) 중심 한국·미국·일본·동아시아 크리에이터 유입</p>
      </div>
      <div class="legal-card" style="padding:18px;">
        <h3 style="margin:0 0 6px;font-size:15px;color:var(--color-ink);">투명한 실시간 클릭 리포트</h3>
        <p style="margin:0;font-size:13px;color:var(--color-ink-2);line-height:1.6;">모든 스폰서 배너에 Umami 실시간 클릭 이벤트(<code>sponsor_click</code>)를 연동해 주간·월간 클릭 성과를 투명하게 공유합니다.</p>
      </div>
    </div>

    <section class="legal-card" style="padding:20px 22px;margin-bottom:20px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px;">
        <div>
          <h2 style="margin:0 0 4px;font-size:17px;color:var(--color-ink);">배너 위치 미리보기</h2>
          <p style="margin:0;font-size:13px;color:var(--color-ink-2);">현재 상단 메뉴 아래와 작업 영역 하단에 배너가 표시됩니다.</p>
        </div>
        <a class="btn btn--secondary" href="/?sponsor_preview=1" target="_blank" rel="noopener noreferrer" style="min-height:38px;font-size:13px;">
          실제 화면에서 미리보기 ↗
        </a>
      </div>
      <figure style="margin:0;">
        <a href="/?sponsor_preview=1" target="_blank" rel="noopener noreferrer" style="display:block;border-radius:12px;overflow:hidden;border:1px solid var(--color-rim);background:#0b0c0f;">
          <img src="/assets/advertise-banner-preview.jpg" alt="Zero Work Studio 이전 배너 배치 예시" loading="lazy"
               style="display:block;width:100%;height:auto;" />
        </a>
        <figcaption style="margin-top:10px;font-size:12.5px;color:var(--color-ink-2);line-height:1.6;">
          이전 배치 예시입니다. 현재 우측 배너는 운영하지 않으며, 제휴 배너에는 <code>PARTNER</code> 표시가 붙습니다.
        </figcaption>
      </figure>
    </section>

    <section class="legal-card" style="padding:20px 22px;margin-bottom:20px;">
      <h2 style="margin:0 0 12px;font-size:17px;color:var(--color-ink);">배너 노출 지면 (Banner Placements)</h2>
      <ul style="margin:0;padding-left:20px;color:var(--color-ink-2);font-size:13.5px;line-height:1.85;">
        <li><strong style="color:var(--color-ink);">Slot A · 상단 배너</strong> · 상단 메뉴와 첫 화면 제목 사이에 표시됩니다.</li>
        <li><strong style="color:var(--color-ink);">Slot C · 3D 카메라 배너</strong> · 카메라 스튜디오의 프롬프트 영역 아래에 표시됩니다.</li>
        <li><strong style="color:var(--color-ink);">Slot D · 하단 배너</strong> · 작업 영역 아래에서 화면 너비에 맞춰 표시됩니다.</li>
      </ul>
    </section>

    <section class="legal-card" style="border-color:var(--color-rim-strong);padding:22px;">
      <h2 style="margin:0 0 8px;font-size:17px;color:var(--color-ink);">스폰서 · 제휴 문의 (Contact for Sponsorship)</h2>
      <p style="margin:0 0 16px;color:var(--color-ink-2);font-size:13.5px;line-height:1.65;max-width:100%;">
        월 고정 배너 스폰서, 제휴(Affiliate) 파트너십, 신기능 콜라보레이션 모두 환영합니다. 아래 이메일로 브랜드명과 희망 기간을 보내주시면 24시간 내에 회신드립니다.<br>
        <em>For monthly banner sponsorships, affiliate partnerships, or creator tool collaborations, please email us directly.</em>
      </p>
      <a class="btn btn--primary" href="mailto:kangyou04@naver.com?subject=%5BZero%20Work%20Studio%5D%20Banner%20Sponsor%20%2F%20Partnership%20Inquiry">
        kangyou04@naver.com 으로 광고 문의하기
      </a>
    </section>
  </main>
  <script>document.getElementById("theme-toggle-btn")?.addEventListener("click",function(){var h=document.documentElement;h.classList.add("is-theme-switching");var n=h.dataset.theme==="dark"?"light":"dark";h.dataset.theme=n;try{localStorage.setItem("ai-photo-upscale.theme",n);}catch(e){}requestAnimationFrame(function(){requestAnimationFrame(function(){h.classList.remove("is-theme-switching");});});});</script>
</body>
</html>`;
}

export function renderWebManifest({ lang = "ko" } = {}) {
  const safeLang = SUPPORTED_LANGS.includes(lang) ? lang : "ko";
  const prefix = safeLang === "ko" ? "" : `/${safeLang}`;
  const startUrl = safeLang === "ko" ? "/" : `/${safeLang}`;
  const metaMap = {
    ko: {
      name: "AI 사진 업스케일 · Zero Work Studio",
      shortName: "Zero Work",
      shortcuts: [
        { name: "AI 사진 4배 업스케일", short_name: "업스케일", url: "/" },
        { name: "배경 제거 · 스튜디오 누끼", short_name: "배경 제거", url: "/remove-bg" },
        { name: "AI 이미지 지우개", short_name: "AI 지우개", url: "/ai-eraser" },
        { name: "GIF 모션 · 동영상 변환", short_name: "GIF 모션", url: "/motion-gif/?lang=ko" },
      ],
    },
    en: {
      name: "Zero Work Studio — AI Photo Upscale & Cutout",
      shortName: "Zero Work",
      shortcuts: [
        { name: "AI 4x Photo Upscale", short_name: "Upscale", url: "/en" },
        { name: "Remove Background & Studio Cutout", short_name: "Remove BG", url: "/en/remove-bg" },
        { name: "AI Image Eraser", short_name: "AI Eraser", url: "/en/ai-eraser" },
        { name: "GIF Motion & Video Converter", short_name: "GIF Motion", url: "/motion-gif/?lang=en" },
      ],
    },
    ja: {
      name: "AI写真アップスケール · Zero Work Studio",
      shortName: "Zero Work",
      shortcuts: [
        { name: "AI写真4倍アップスケール", short_name: "高画質化", url: "/ja" },
        { name: "背景透過・証明写真背景", short_name: "背景透過", url: "/ja/remove-bg" },
        { name: "AI画像消しゴム", short_name: "AI消しゴム", url: "/ja/ai-eraser" },
        { name: "GIFモーション・動画変換", short_name: "GIF作成", url: "/motion-gif/?lang=ja" },
      ],
    },
    zh: {
      name: "AI 图片超清放大 · Zero Work Studio",
      shortName: "Zero Work",
      shortcuts: [
        { name: "AI 图片 4 倍超清放大", short_name: "超清放大", url: "/zh" },
        { name: "一键抠图与证件底色", short_name: "抠图去背", url: "/zh/remove-bg" },
        { name: "AI 图片橡皮擦", short_name: "AI 橡皮擦", url: "/zh/ai-eraser" },
        { name: "GIF 动图与视频转换", short_name: "GIF 动图", url: "/motion-gif/?lang=zh" },
      ],
    },
  };
  const info = metaMap[safeLang] || metaMap.ko;
  const manifest = {
    id: startUrl,
    name: info.name,
    short_name: info.shortName,
    description: (COPY[safeLang] || COPY.ko).metaDescription,
    lang: HTML_LANG[safeLang] || "ko-KR",
    dir: "ltr",
    start_url: startUrl,
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#0b0c0f",
    theme_color: "#0b0c0f",
    categories: ["photo", "graphics", "utilities"],
    icons: [
      {
        src: "/assets/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/assets/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/assets/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: info.shortcuts.map((sc) => ({
      name: sc.name,
      short_name: sc.short_name,
      url: sc.url || `${prefix}/`,
      icons: [{ src: "/assets/icon-192.png", sizes: "192x192", type: "image/png" }],
    })),
  };
  return JSON.stringify(manifest, null, 2);
}
