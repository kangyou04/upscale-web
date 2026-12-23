import { COPY, HREFLANG, HTML_LANG, LANG_PATHS, SUPPORTED_LANGS } from "./i18n.mjs";
import { ORT_VERSION } from "./ort-version.mjs";

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildHead({ lang, origin, title, description, keywords, faqItems, canonicalPath, env, ogImagePath = "/assets/demo-hd.jpg" }) {
  const canonicalUrl = `${origin}${canonicalPath}`;
  const alternates = SUPPORTED_LANGS.map(
    (code) => `<link rel="alternate" hreflang="${HREFLANG[code]}" href="${escapeHtml(`${origin}${LANG_PATHS[code]}`)}">`,
  ).join("\n  ");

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
  const jsonLd = JSON.stringify(structuredGraph.length === 1 ? structuredGraph[0] : structuredGraph);

  const cfBeaconToken = (env?.CF_WEB_ANALYTICS_TOKEN || "8acdb8e3ed534e3a96d5d813c29ad0c6").trim();
  const isLocalOrigin = origin.includes("127.0.0.1") || origin.includes("localhost");
  const cfBeaconTag =
    !isLocalOrigin && cfBeaconToken
      ? `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "${escapeHtml(cfBeaconToken)}"}'></script>`
      : "";
  const umamiWebsiteId = (env?.UMAMI_WEBSITE_ID || "0700b38c-729c-49a8-9ea6-ea8f18407206").trim();
  const umamiSrc = (env?.UMAMI_SRC || "https://cloud.umami.is/script.js").trim();
  const umamiTag =
    !isLocalOrigin && umamiWebsiteId
      ? `<script defer src="${escapeHtml(umamiSrc)}" data-website-id="${escapeHtml(umamiWebsiteId)}"></script>`
      : "";

  return `<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  ${keywordsMeta}
  <meta name="robots" content="index, follow, max-image-preview:large">
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
  ${alternates}
  <link rel="alternate" hreflang="x-default" href="${escapeHtml(`${origin}/`)}">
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
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
  <link rel="stylesheet" as="style" crossorigin href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Noto+Sans+JP:wght@400;500;700&family=Noto+Sans+KR:wght@400;500;700&family=Noto+Sans+SC:wght@400;500;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/css/app.css">
  <script>(function(){try{var t=localStorage.getItem("ai-photo-upscale.theme");document.documentElement.dataset.theme=t==="light"?"light":"dark";}catch(e){document.documentElement.dataset.theme="dark";}})();</script>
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

export function renderHomePage({ lang, origin, env, appParam = "" }) {
  const t = COPY[lang] || COPY.ko;
  const canonicalPath = LANG_PATHS[lang] || "/";
  const appMeta = APP_OG_META[appParam]?.[lang] || APP_OG_META[appParam]?.ko || null;
  const ogImagePath = APP_OG_IMAGES[appParam] || "/assets/demo-hd.jpg";
  const extraCopy = {
    ko: {
      heroModesPill: `${t.modeUpscale} · ${t.modeRemoveBg} · AI 지우개 · 메타데이터`,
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
      q6: "프로그램 설치가 필요한가요? 처음 실행할 때 용량은 얼마나 쓰나요?",
      a6: "별도 프로그램 설치(.exe, 확장프로그램, 회원가입)는 전혀 필요 없습니다. 사이트 첫 접속 시에는 AI 모델을 미리 받지 않으며(0MB), 사용자가 실행 버튼을 누를 때만 선택한 모델을 브라우저 내부 캐시(Cache API)로 최초 1회 자동 로드합니다. 기본 실사 업스케일은 4.6MB로 즉시 실행되며, 선택 기능인 애니·일러스트 6B(17.1MB), ORMBG 정밀 누끼(84MB), 인물 얼굴 복원 GFPGAN(약 336MB)은 직접 켰을 때만 1회 캐시되고 다음부터는 0MB로 바로 작동합니다.",
    },
    en: {
      heroModesPill: `${t.modeUpscale} · ${t.modeRemoveBg} · AI Eraser · Metadata`,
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
      q4: "Does AI Eraser degrade the rest of my original photo?",
      a4: "No. It restores only the region around your brush mask locally via WebGPU and blends only the masked pixels back onto your full-resolution original. Unmasked areas remain pixel-identical.",
      q5: "What metadata can I inspect and remove?",
      a5: "You can inspect camera make/model, lens, exposure settings, GPS coordinates (with map link), and embedded AI generation prompts from Stable Diffusion (A1111), ComfyUI, and NovelAI. Clicking 'Strip All Metadata' produces a clean file verified to have 0 metadata tags, entirely inside your browser.",
      q6: "Do I need to install anything? How much data is downloaded on first run?",
      a6: "No installation, extension, or signup is required. Opening the page downloads 0 MB of AI models. Only when you run a tool is its ONNX model cached once inside your browser (Cache API): Photo Standard is 4.6 MB, Anime 6B is 17.1 MB, ORMBG Precise cutout is 84 MB, and optional GFPGAN Face Restore is ~336 MB. Subsequent runs load from local cache instantly with 0 MB transfer.",
    },
  };
  const ex = extraCopy[lang] || extraCopy.en;

  const head = buildHead({
    lang,
    origin,
    title: appMeta ? appMeta.title : t.pageTitle,
    description: appMeta ? appMeta.desc : t.metaDescription,
    keywords: t.metaKeywords,
    faqItems: [
      [t.guideQ1, t.guideA1],
      [t.guideQ2, t.guideA2],
      [t.guideQ3, t.guideA3],
      [ex.q4, ex.a4],
      [ex.q5, ex.a5],
      [ex.q6, ex.a6],
    ],
    canonicalPath,
    env,
    ogImagePath,
  });

  const bootConfig = JSON.stringify({
    lang,
    copy: t,
    paths: LANG_PATHS,
    demoImageUrl: "/assets/demo-hd.jpg?v=2",
    modelUrl: "/models/realesr-general-x4v3.onnx",
    animeModelUrl: "https://huggingface.co/deepghs/imgutils-models/resolve/main/real_esrgan/RealESRGAN_x4plus_anime_6B.onnx",
    bgModelUrl: "https://huggingface.co/onnx-community/BEN2-ONNX/resolve/main/onnx/model_fp16.onnx",
    bgPreciseModelUrl: "https://huggingface.co/onnx-community/ormbg-ONNX/resolve/main/onnx/model_fp16.onnx",
    ortWasmPath: `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`,
    kandinskyBackend:
      (env?.KANDINSKY_BACKEND || "cloudrun") === "cloudrun" &&
      (env?.KANDINSKY_CLOUDRUN_URL || "https://rkdxodks82--upscale-ai20-gpu-upscalerservice-web.us-east.modal.run") &&
      (env?.KANDINSKY_API_KEY || env?.CLOUDRUN_API_KEY)
        ? "cloudrun"
        : "hf",
    kandinskySpaceUrl: (env?.KANDINSKY_SPACE_URL || "https://kangyou04-ai-photo-upscale.hf.space").replace(/\/+$/, ""),
    maxFileBytes: 25 * 1024 * 1024,
    maxWebGpuInputSide: 1536,
    maxKandinskyOutputSide: 8192,
    analytics: {
      umamiWebsiteId: env?.UMAMI_WEBSITE_ID || "0700b38c-729c-49a8-9ea6-ea8f18407206",
      umamiSrc: env?.UMAMI_SRC || "https://cloud.umami.is/script.js",
      posthogKey: env?.POSTHOG_KEY || "",
      posthogHost: env?.POSTHOG_HOST || "https://us.i.posthog.com",
    },
  }).replace(/</g, "\\u003c");

  const langItems = [
    ["ko", "한국어"],
    ["en", "English"],
    ["ja", "日本語"],
    ["zh", "简体中文"],
  ];
  const currentLangLabel = langItems.find(([code]) => code === lang)?.[1] || "한국어";
  const langMenuHtml = langItems
    .map(([code, label]) => {
      const active = code === lang;
      return `<a class="lang-option${active ? " is-active" : ""}" href="${LANG_PATHS[code]}" data-lang="${code}" role="menuitemradio" aria-checked="${active}"><span>${label}</span>${active ? '<span class="lang-check" aria-hidden="true">✓</span>' : ""}</a>`;
    })
    .join("");

  return `<!doctype html>
<html lang="${HTML_LANG[lang]}">
${head}
<body>
  <header class="topbar">
    <div class="container topbar-inner">
      <div class="brand-switcher" role="tablist" aria-label="Studio apps">
        <a class="brand brand-tab is-active" href="${canonicalPath}" data-app-tab="upscale" role="tab" aria-selected="true">
          <span class="brand-icon" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="3"></rect>
              <path d="M9 15 15 9"></path>
              <path d="M11 9h4v4"></path>
            </svg>
          </span>
          <span>${escapeHtml(t.siteName)}</span>
        </a>
        <a class="brand brand-tab" href="/lyric-music/?lang=${lang}" data-app-tab="lyric" role="tab" aria-selected="false">
          <span class="brand-icon brand-icon--music" aria-hidden="true">♫</span>
          <span>${lang === "ko" ? "리릭 뮤직" : lang === "ja" ? "リリック動画" : lang === "zh" ? "歌词视频" : "Lyric Music"}</span>
        </a>
        <a class="brand brand-tab" href="/srt-studio/?lang=${lang}" data-app-tab="voice" role="tab" aria-selected="false">
          <span class="brand-icon brand-icon--voice" aria-hidden="true">CC</span>
          <span>${lang === "ko" ? "AI 성우·자막" : lang === "ja" ? "AI音声・字幕" : lang === "zh" ? "AI 配音·字幕" : "AI Voice · SRT"}</span>
        </a>
        <a class="brand brand-tab" href="/3d-studio/?lang=${lang}" data-app-tab="3d" role="tab" aria-selected="false">
          <span class="brand-icon brand-icon--voice" aria-hidden="true">3D</span>
          <span>${lang === "ko" ? "3D 텍스트" : lang === "ja" ? "3Dテキスト" : lang === "zh" ? "3D 文字" : "3D Text"}</span>
        </a>
        <a class="brand brand-tab" href="/camera-studio/?lang=${lang}" data-app-tab="camera" role="tab" aria-selected="false">
          <span class="brand-icon brand-icon--voice" aria-hidden="true">CAM</span>
          <span>${lang === "ko" ? "3D 카메라" : lang === "ja" ? "3Dカメラ" : lang === "zh" ? "3D 运镜" : "3D Camera"}</span>
        </a>
        <a class="brand brand-tab" href="/ideogram-studio/?lang=${lang}" data-app-tab="ideogram" role="tab" aria-selected="false">
          <span class="brand-icon brand-icon--voice" aria-hidden="true">IG</span>
          <span>${lang === "ko" ? "Ideogram 4.6" : "Ideogram 4.6"}</span>
        </a>
        <a class="brand brand-tab" href="/motion-gif/?lang=${lang}" title="${lang === "ko" ? "사진·누끼·동영상을 움직이는 GIF 스티커·움짤로 변환" : "Turn photos, cutouts, and videos into animated GIFs"}">
          <span class="brand-icon brand-icon--voice" aria-hidden="true">GIF</span>
          <span>${lang === "ko" ? "GIF 모션" : lang === "ja" ? "GIFモーション" : lang === "zh" ? "GIF 动图" : "GIF Motion"}</span>
        </a>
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
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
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
            <span>${escapeHtml(currentLangLabel)}</span>
            <svg class="lang-chevron" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="6 9 12 15 18 9"></polyline>
            </svg>
          </button>
          <div class="lang-menu" id="lang-menu" role="menu" aria-label="${escapeHtml(t.langLabel)}" hidden>
            ${langMenuHtml}
          </div>
        </div>
        <button type="button" class="share-pill-btn" id="feedback-btn" title="${escapeHtml(t.feedbackTitle)}" aria-label="${escapeHtml(t.feedbackTitle)}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
          </svg>
          <span>${escapeHtml(t.feedbackBtn)}</span>
        </button>
        <button type="button" class="btn btn--topbar" id="nav-upload-btn" aria-label="${escapeHtml(t.navAction)}">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
            <polyline points="17 8 12 3 7 8"></polyline>
            <line x1="12" y1="3" x2="12" y2="15"></line>
          </svg>
          <span>${escapeHtml(t.navAction)}</span>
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
            </div>
            <h1>${escapeHtml(t.heroTitle)}</h1>
            <p class="lead">${escapeHtml(t.heroLead)}</p>
          </div>
        </div>

        <div class="workbench" id="workbench">
          <section class="stage-panel" id="stage-panel" aria-label="${escapeHtml(t.afterLabel)}">
            <div class="stage-frame" id="stage-frame">
              <div class="stage-single" id="stage-single" hidden>
                <img id="source-preview" alt="${escapeHtml(t.beforeLabel)}">
                <canvas id="eraser-canvas" class="eraser-canvas" hidden aria-label="AI 지우개 마스크 브러시"></canvas>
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
                <div class="compare-demo-banner" id="compare-demo-banner">${escapeHtml(t.demoBanner)}</div>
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
              <div class="stage-meta">
                <div class="stage-specs num" id="stage-specs">${escapeHtml(t.demoSpecs)}</div>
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
                <button type="button" class="tool-btn" id="send-to-camera-btn" disabled title="${lang === "ko" ? "결과 이미지를 3D 카메라 스튜디오 레퍼런스로 바로 적용" : "Send result to 3D Camera Studio"}">
                  <span>${lang === "ko" ? "3D 카메라" : "3D Camera"}</span>
                </button>
                <a class="tool-btn" id="send-to-depth3d-btn" href="/depth-3d/?lang=${lang}" title="${lang === "ko" ? "사진 1장을 Three.js 3D 입체 패럴랙스 영상으로 변환" : "Turn 1 photo into a 3D depth parallax video"}">
                  <span>${lang === "ko" ? "3D 입체 영상" : lang === "ja" ? "3D立体動画" : lang === "zh" ? "3D 立体视频" : "3D Depth Video"}</span>
                </a>
                <a class="tool-btn" id="send-to-motion-gif-btn" href="/motion-gif/?lang=${lang}" title="${lang === "ko" ? "배경 제거·업스케일 결과를 움직이는 GIF 스티커로 바로 제작" : "Turn result into an animated GIF sticker"}">
                  <span>${lang === "ko" ? "GIF 스티커" : lang === "ja" ? "GIFステッカー" : lang === "zh" ? "GIF 贴纸" : "GIF Sticker"}</span>
                </a>
                <button type="button" class="tool-btn" id="clear-btn" disabled>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M3 12a9 9 0 1 0 3-6.7L3 8"></path>
                    <polyline points="3 3 3 8 8 8"></polyline>
                  </svg>
                  <span>${escapeHtml(t.btnClear)}</span>
                </button>
              </div>
            </div>
          </section>

          <aside class="control-board command-dock" aria-label="${escapeHtml(t.navStudio)}">
            <div class="dock-primary-row">
              <div class="dock-group dock-group--mode">
                <div class="field-label">${escapeHtml(t.modeSectionLabel)}</div>
                <div class="mode-track" role="radiogroup" aria-label="${escapeHtml(t.modeSectionLabel)}">
                  <button type="button" class="mode-pill is-selected" data-mode="upscale" role="radio" aria-checked="true">${escapeHtml(t.modeUpscale)}</button>
                  <button type="button" class="mode-pill" data-mode="remove-bg" role="radio" aria-checked="false">${escapeHtml(t.modeRemoveBg)}</button>
                  <button type="button" class="mode-pill" data-mode="erase" role="radio" aria-checked="false">${escapeHtml(lang === "ko" ? "AI 지우개" : lang === "ja" ? "AI消しゴム" : lang === "zh" ? "AI消除" : "AI Eraser")}</button>
                  <button type="button" class="mode-pill" data-mode="metadata" role="radio" aria-checked="false">${escapeHtml(lang === "ko" ? "메타데이터" : lang === "ja" ? "メタデータ" : lang === "zh" ? "元数据" : "Metadata")}</button>
                </div>
              </div>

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

              <div class="dock-group dock-group--scale" id="scale-group">
                <div class="field-label">${escapeHtml(t.scaleSectionLabel)}</div>
                <div class="scale-track" role="radiogroup" aria-label="${escapeHtml(t.scaleSectionLabel)}">
                  <button type="button" class="scale-pill" data-scale="1" role="radio" aria-checked="false" disabled>${escapeHtml(t.scale1)}</button>
                  <button type="button" class="scale-pill" data-scale="2" role="radio" aria-checked="false">${escapeHtml(t.scale2)}</button>
                  <button type="button" class="scale-pill is-selected" data-scale="4" role="radio" aria-checked="true">${escapeHtml(t.scale4)}</button>
                </div>
              </div>

              <div class="dock-group dock-group--cta">
                <button type="button" class="btn btn--primary" id="run-btn">
                  <svg class="btn-spark" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="m12 3 1.9 5.8L20 10.7l-5.2 2.4L12 19l-2.8-5.9L4 10.7l6.1-1.9L12 3Z"></path>
                  </svg>
                  <span id="run-btn-label">${escapeHtml(t.runBtn)}</span>
                </button>
                <button type="button" class="btn btn--secondary" id="cancel-btn" hidden>${escapeHtml(t.cancelBtn)}</button>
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

            <div class="dock-creativity-row" id="creativity-group" hidden>
              <div class="field-head">
                <label class="field-label" for="creativity-input">${escapeHtml(t.creativityLabel)}</label>
                <span class="field-hint">${escapeHtml(t.creativityHint)}</span>
                <output class="num field-value" id="creativity-output">4</output>
              </div>
              <input id="creativity-input" class="range-input" type="range" min="0" max="8" step="1" value="4">
            </div>

            <div class="dock-options-row" id="local-model-options">
              <div class="option-group" id="upscale-model-group">
                <span class="field-label">${lang === "ko" ? "모델 · 보정" : lang === "ja" ? "モデル・補正" : lang === "zh" ? "模型与修复" : "Model & Enhance"}</span>
                <div class="option-pills" role="radiogroup" aria-label="${lang === "ko" ? "업스케일 모델" : "Upscale model"}">
                  <button type="button" class="option-pill is-selected" data-upscale-model="photo" role="radio" aria-checked="true">${lang === "ko" ? "실사 표준" : lang === "ja" ? "実写標準" : lang === "zh" ? "实拍标准" : "Photo"}</button>
                  <button type="button" class="option-pill" data-upscale-model="anime" role="radio" aria-checked="false">${lang === "ko" ? "애니·일러스트 6B" : lang === "ja" ? "アニメ・イラスト 6B" : lang === "zh" ? "动漫插画 6B" : "Anime 6B"}</button>
                </div>
                <button type="button" class="option-toggle" id="face-restore-btn" aria-pressed="false" title="${lang === "ko" ? "인물 사진의 흐릿한 눈·입·피부를 GFPGAN v1.4로 선명하게 복원합니다 (최초 1회 모델 캐시)" : "Restore blurry faces using GFPGAN v1.4 locally in browser"}">
                  <span class="option-toggle-dot" aria-hidden="true"></span>
                  <span>${lang === "ko" ? "인물 얼굴 복원 (GFPGAN)" : lang === "ja" ? "顔補正 (GFPGAN)" : lang === "zh" ? "人脸修复 (GFPGAN)" : "Face Restore (GFPGAN)"}</span>
                </button>
              </div>
              <div class="option-group" id="bg-model-group" hidden>
                <span class="field-label">${lang === "ko" ? "누끼 모델" : lang === "ja" ? "切り抜きモデル" : lang === "zh" ? "抠图模型" : "Cutout Model"}</span>
                <div class="option-pills" role="radiogroup" aria-label="${lang === "ko" ? "배경 제거 모델" : "Cutout model"}">
                  <button type="button" class="option-pill is-selected" data-bg-model="ben2" role="radio" aria-checked="true">${lang === "ko" ? "BEN2 표준 (빠름)" : lang === "ja" ? "BEN2 標準" : lang === "zh" ? "BEN2 标准" : "BEN2 Fast"}</button>
                  <button type="button" class="option-pill" data-bg-model="birefnet" role="radio" aria-checked="false">${lang === "ko" ? "ORMBG 정밀 (머리카락·테두리)" : lang === "ja" ? "ORMBG 高精度" : lang === "zh" ? "ORMBG 精细" : "ORMBG Precise"}</button>
                </div>
              </div>
            </div>

            <div class="dock-eraser-row" id="eraser-controls" hidden>
              <div class="eraser-head">
                <div class="eraser-brush-wrap">
                  <div class="eraser-tool-group" role="group" aria-label="${lang === "ko" ? "마스크 도구" : "Mask tool"}">
                    <button type="button" class="tool-btn eraser-tool-btn is-selected" data-eraser-tool="paint" aria-pressed="true">🖌 ${lang === "ko" ? "칠하기" : "Paint"}</button>
                    <button type="button" class="tool-btn eraser-tool-btn" data-eraser-tool="erase" aria-pressed="false">🩹 ${lang === "ko" ? "마스크 지우기" : "Unmask"}</button>
                  </div>
                  <label class="field-label" for="eraser-brush-size">${lang === "ko" ? "크기" : "Size"}</label>
                  <input id="eraser-brush-size" class="range-input eraser-range" type="range" min="8" max="96" step="2" value="32">
                  <output class="num field-value" id="eraser-brush-val">32px</output>
                </div>
                <div class="eraser-actions">
                  <button type="button" class="tool-btn eraser-auto-btn" id="eraser-auto-corner-btn" title="${lang === "ko" ? "우하단 코너 마크(✦) 영역을 자동 선택합니다" : "Auto-select bottom-right corner mark"}">✦ ${lang === "ko" ? "우하단 마크 자동 선택" : "Auto Corner Mark"}</button>
                  <button type="button" class="tool-btn" id="eraser-undo-btn" disabled>${lang === "ko" ? "되돌리기" : "Undo"}</button>
                  <button type="button" class="tool-btn" id="eraser-clear-btn" disabled>${lang === "ko" ? "초기화" : "Clear"}</button>
                  <button type="button" class="tool-btn" id="eraser-continue-btn" hidden>${lang === "ko" ? "결과 이어서 편집" : "Edit Result"}</button>
                </div>
              </div>
              <p class="eraser-hint">${lang === "ko" ? "사진 위에서 지울 영역을 빨간 브러시로 칠하세요 · 우클릭 드래그로 마스크 부분 지우기 · 여러 영역을 칠하면 각각 개별 크롭해 선명하게 복원합니다" : "Paint areas to remove · Right-click drag to unmask · Multiple separate areas are cropped individually for crisp restoration."}</p>
            </div>

            <div class="dock-meta-row" id="metadata-controls" hidden>
              <div class="meta-status-bar" id="meta-status-bar">
                <span class="meta-badge" id="meta-risk-badge">${lang === "ko" ? "이미지를 올리면 EXIF·GPS·AI 프롬프트를 즉시 분석합니다" : "Upload an image to inspect EXIF, GPS, and AI prompts locally"}</span>
                <span class="meta-count num" id="meta-field-count"></span>
              </div>
              <div class="meta-cards" id="meta-cards" hidden>
                <div class="meta-card">
                  <div class="meta-card-title">${lang === "ko" ? "📷 촬영·기기·GPS 정보" : "📷 Camera & GPS"}</div>
                  <div class="meta-kv-list" id="meta-camera-list"></div>
                </div>
                <div class="meta-card" id="meta-ai-card" hidden>
                  <div class="meta-card-head">
                    <span class="meta-card-title">${lang === "ko" ? "🤖 숨겨진 AI 프롬프트" : "🤖 Embedded AI Prompt"}</span>
                    <button type="button" class="tool-btn meta-copy-btn" id="meta-copy-prompt-btn">${lang === "ko" ? "프롬프트 복사" : "Copy Prompt"}</button>
                  </div>
                  <pre class="meta-prompt-box" id="meta-ai-prompt"></pre>
                </div>
              </div>
              <details class="meta-raw-details" id="meta-raw-details" hidden>
                <summary>${lang === "ko" ? "전체 메타데이터 태그 보기" : "View all raw metadata tags"}</summary>
                <div class="meta-raw-list" id="meta-raw-list"></div>
              </details>
            </div>

            <div class="dock-batch-row" id="batch-panel" hidden>
              <div class="batch-head">
                <div class="batch-title-wrap">
                  <span class="batch-title">📦 ${lang === "ko" ? "일괄 처리 큐" : "Batch Queue"}</span>
                  <span class="batch-count num" id="batch-count">0 / 20</span>
                  <span class="batch-mode-chip" id="batch-mode-chip"></span>
                </div>
                <div class="batch-actions">
                  <button type="button" class="btn btn--primary batch-run-btn" id="batch-run-btn">▶ ${lang === "ko" ? "일괄 실행" : "Run Batch"}</button>
                  <button type="button" class="tool-btn tool-btn--save" id="batch-zip-btn" disabled>⬇ ${lang === "ko" ? "ZIP 다운로드" : "Download ZIP"}</button>
                  <button type="button" class="tool-btn" id="batch-clear-btn">${lang === "ko" ? "큐 비우기" : "Clear Queue"}</button>
                </div>
              </div>
              <div class="batch-list" id="batch-list"></div>
              <p class="batch-hint">${lang === "ko" ? "최대 10장까지 한 번에 올려 선택한 모드(업스케일 · 배경 제거 · AI 지우개 우하단 자동 · 메타데이터 삭제)로 일괄 처리 후 ZIP으로 저장할 수 있습니다" : "Drop up to 10 images to batch-process with the selected mode (Upscale, Remove BG, Auto Corner Eraser, or Metadata Strip) and download as one ZIP."}</p>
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

    <section id="engines" class="engines-section">
      <div class="container">
        <div class="section-head">
          <h2>${escapeHtml(t.compareHeading)}</h2>
          <p class="lead">${escapeHtml(t.compareLead)}</p>
        </div>
        <div class="engine-bento">
          <article class="engine-card engine-card--featured">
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
          </article>

          <article class="engine-card">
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
          </article>

          <article class="engine-card">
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
          </article>

          <article class="engine-card">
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
          </article>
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
          <details class="faq-item" open>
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
        <a href="/advertise">${lang === "ko" ? "배너 광고 · 스폰서 안내" : "Advertise · Sponsor"}</a>
        <a href="/privacy">${escapeHtml(t.footerPrivacy)}</a>
        <a href="/licenses">${escapeHtml(t.footerLicenses)}</a>
      </div>
    </div>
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
          <h3>3. 브라우저 로컬 캐시(Cache API) 및 저장소(localStorage)</h3>
          <p>언어·테마 설정은 브라우저 localStorage에 저장되며, 브라우저에서 실행하는 AI 모델 파일(Real-ESRGAN, GFPGAN, BEN2, ORMBG 등)은 별도 설치 없이 최초 1회 실행 시에만 브라우저 내부 Cache API에 저장됩니다. 사용자는 브라우저의 사이트 데이터 삭제로 언제든 캐시를 비울 수 있으며, 개인을 식별하는 광고 쿠키는 사용하지 않습니다.</p>
        </article>
        <article class="legal-card">
          <h3>4. 쿠키 없는 익명 접속 통계</h3>
          <p>서비스 품질 개선을 위해 쿠키를 사용하지 않는 개인정보 보호형 통계 도구(Cloudflare Web Analytics, Umami)로 페이지 방문 수와 기능 사용 횟수만 익명 집계합니다.</p>
        </article>
      </div>`
    : `
      <h1>오픈소스 라이선스 고지</h1>
      <p class="lead">본 서비스의 브라우저 실행 기능에 포함된 오픈소스 소프트웨어 및 모델의 라이선스를 고지합니다.</p>
      <div class="legal-rows">
        <article class="legal-card">
          <h3>Real-ESRGAN (realesr-general-x4v3) — BSD-3-Clause</h3>
          <p>Copyright (c) 2021, Xintao Wang. 본 서버에 포함된 공식 Real-ESRGAN ONNX 가중치(realesr-general-x4v3)를 브라우저 내 업스케일 추론에 사용합니다.</p>
        </article>
        <article class="legal-card">
          <h3>ONNX Runtime Web — MIT License</h3>
          <p>Copyright (c) Microsoft Corporation. 본 서버에 포함된 브라우저 WebGPU 및 WebAssembly 추론 런타임으로 사용합니다.</p>
        </article>
        <article class="legal-card">
          <h3>Three.js &amp; opentype.js — MIT License</h3>
          <p>Copyright (c) Three.js Authors / Frederik De Bleser. 브라우저 3D 텍스트·카메라·입체 영상 렌더링에 사용합니다.</p>
        </article>
      </div>`;

  return `<!doctype html>
<html lang="ko">
${head}
<body>
  <header class="topbar">
    <div class="container topbar-inner">
      <a class="brand" href="/">AI 사진 업스케일</a>
      <a class="btn btn--secondary" href="/">스튜디오로 돌아가기</a>
    </div>
  </header>
  <main class="legal-main">
    <div class="container">
      ${body}
    </div>
  </main>
</body>
</html>`;
}

export function renderRobotsTxt(origin) {
  return `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`;
}

export function renderSitemapXml(origin) {
  const urls = [
    "/", "/en", "/ja", "/zh",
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
      const STORE_KEY = "zws.feedback.adminKey";
      const catNames = { bug: "불편·오류", idea: "기능 제안", other: "기타 문의" };
      const appNames = { upscale: "AI 업스케일", lyric: "리릭 뮤직", voice: "AI 성우·자막", "3d": "3D 텍스트", camera: "3D 카메라" };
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
            const dRes = await fetch("/api/admin/feedback?key=" + encodeURIComponent(item.key), {
              method: "DELETE",
              headers: { authorization: "Bearer " + activeKey },
            });
            if (dRes.ok) loadItems(activeKey);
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

      async function loadItems(key) {
        showStatus("불러오는 중...", false);
        const res = await fetch("/api/admin/feedback", {
          headers: { authorization: "Bearer " + key },
          cache: "no-store",
        });
        if (!res.ok) {
          sessionStorage.removeItem(STORE_KEY);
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
        sessionStorage.setItem(STORE_KEY, key);
        refreshBtn.hidden = false;
        logoutBtn.hidden = false;
        filtersEl.hidden = false;
        const data = await res.json();
        cachedItems = data.items || [];
        renderList();
      }

      filtersEl.querySelectorAll("[data-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeFilter = btn.dataset.filter || "all";
          filtersEl.querySelectorAll("[data-filter]").forEach((b) => b.classList.toggle("is-active", b === btn));
          renderList();
        });
      });

      logoutBtn.addEventListener("click", () => {
        sessionStorage.removeItem(STORE_KEY);
        activeKey = "";
        cachedItems = [];
        input.value = "";
        refreshBtn.hidden = true;
        logoutBtn.hidden = true;
        filtersEl.hidden = true;
        listEl.innerHTML = "";
        showStatus("로그아웃되었습니다", false);
      });

      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const key = input.value.trim();
        if (key) loadItems(key);
      });
      refreshBtn.addEventListener("click", () => {
        const key = sessionStorage.getItem(STORE_KEY) || input.value.trim();
        if (key) loadItems(key);
      });
      const saved = sessionStorage.getItem(STORE_KEY);
      if (saved) {
        input.value = saved;
        loadItems(saved);
      }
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
    env,
  });

  return `<!doctype html>
<html lang="ko">
${head}
<body>
  <header class="topbar">
    <div class="container topbar-inner">
      <a class="brand" href="/"><span>Zero Work Studio</span></a>
      <a class="btn btn-ghost" href="/">← 스튜디오로 돌아가기</a>
    </div>
  </header>
  <main class="container" style="max-width:880px;padding:36px 20px 64px;">
    <span style="display:inline-block;padding:4px 12px;border-radius:999px;background:rgba(212,255,63,0.14);color:#d4ff3f;font-size:12px;font-weight:700;margin-bottom:12px;">DIRECT SPONSOR · MEDIA KIT</span>
    <h1 style="margin:0 0 10px;font-size:clamp(26px,4vw,34px);letter-spacing:-0.02em;">배너 광고 · 스폰서 협업 안내 / Advertise with Us</h1>
    <p style="margin:0 0 28px;color:var(--muted,#9aa3b2);font-size:15px;line-height:1.65;">
      Zero Work Studio는 <strong>AI 영상·이미지 크리에이터</strong>가 매일 사용하는 무료 브라우저 제작 스튜디오입니다.
      AI 영상 생성 플랫폼(Kling, Hailuo, Runway, Vidu, Pollo, Higgsfield 등), GPU 클라우드, 크리에이터 툴의 <strong>직접 배너 스폰서 및 제휴 파트너십</strong>을 받습니다.
    </p>

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;margin-bottom:24px;">
      <div style="background:var(--surface,#13151b);border:1px solid var(--border,rgba(255,255,255,0.1));border-radius:14px;padding:18px;">
        <h3 style="margin:0 0 6px;font-size:15px;">100% AI 크리에이터 타깃</h3>
        <p style="margin:0;font-size:13px;color:var(--muted,#9aa3b2);line-height:1.6;">AI 업스케일·배경제거·AI 지우개, 3D 카메라(ControlNet Depth/OpenPose), 3D 입체 영상, 3D 텍스트, AI 성우·자막, 리릭 뮤직, Ideogram 4.6 사용자</p>
      </div>
      <div style="background:var(--surface,#13151b);border:1px solid var(--border,rgba(255,255,255,0.1));border-radius:14px;padding:18px;">
        <h3 style="margin:0 0 6px;font-size:15px;">글로벌 4개국어 유입</h3>
        <p style="margin:0;font-size:13px;color:var(--muted,#9aa3b2);line-height:1.6;">한국어 · English · 日本語 · 简体中文 네이티브 UI 지원. X(Twitter) 중심 한국·미국·일본·동아시아 크리에이터 유입</p>
      </div>
      <div style="background:var(--surface,#13151b);border:1px solid var(--border,rgba(255,255,255,0.1));border-radius:14px;padding:18px;">
        <h3 style="margin:0 0 6px;font-size:15px;">투명한 실시간 클릭 리포트</h3>
        <p style="margin:0;font-size:13px;color:var(--muted,#9aa3b2);line-height:1.6;">모든 스폰서 배너에 Umami 실시간 클릭 이벤트(<code>sponsor_click</code>)를 연동해 주간·월간 클릭 성과를 투명하게 공유합니다.</p>
      </div>
    </div>

    <section style="background:var(--surface,#13151b);border:1px solid var(--border,rgba(255,255,255,0.1));border-radius:14px;padding:20px 22px;margin-bottom:20px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px;">
        <div>
          <h2 style="margin:0 0 4px;font-size:17px;">실제 배너 노출 예시 (Live Placement Preview)</h2>
          <p style="margin:0;font-size:13px;color:var(--muted,#9aa3b2);">상단 슬림 띠 배너 · 우측 사이드 세로 스카이스크래퍼(160×560) · 하단 와이드 배너가 작업 영역을 단 1px도 가리지 않고 노출됩니다.</p>
        </div>
        <a href="/?sponsor_preview=1" target="_blank" rel="noopener noreferrer"
           style="display:inline-flex;align-items:center;gap:6px;padding:8px 14px;border-radius:10px;background:rgba(212,255,63,0.14);border:1px solid rgba(212,255,63,0.45);color:#d4ff3f;font-size:13px;font-weight:700;text-decoration:none;white-space:nowrap;">
          실제 화면에서 미리보기 ↗
        </a>
      </div>
      <figure style="margin:0;">
        <a href="/?sponsor_preview=1" target="_blank" rel="noopener noreferrer" style="display:block;border-radius:12px;overflow:hidden;border:1px solid rgba(255,255,255,0.12);background:#0b0c0f;">
          <img src="/assets/advertise-banner-preview.jpg" alt="Zero Work Studio 상단 슬림 배너 및 우측 세로 160x560 사이드 배너 실제 노출 예시" loading="lazy"
               style="display:block;width:100%;height:auto;" />
        </a>
        <figcaption style="margin-top:10px;font-size:12.5px;color:var(--muted,#9aa3b2);line-height:1.6;">
          예시 화면: 상단 슬림 배너(헤더 바로 아래) + 우측 고정 세로 배너(160×560, 1180px 이상 데스크톱 자동 표시) + 스크롤 하단 와이드 배너. 모든 배너에는 <code>Sponsored</code> 배지가 표시됩니다.
        </figcaption>
      </figure>
    </section>

    <section style="background:var(--surface,#13151b);border:1px solid var(--border,rgba(255,255,255,0.1));border-radius:14px;padding:20px 22px;margin-bottom:20px;">
      <h2 style="margin:0 0 12px;font-size:17px;">배너 노출 지면 (Banner Placements)</h2>
      <ul style="margin:0;padding-left:20px;color:var(--muted,#9aa3b2);font-size:13.5px;line-height:1.85;">
        <li><strong style="color:var(--ink,#f4f5f7);">Slot A · 상단 슬림 띠 배너 (Top Slim):</strong> 첫 화면 헤더 바로 아래 배치되어 방문 즉시 100% 시야에 들어오는 최고 노출 지면</li>
        <li><strong style="color:var(--ink,#f4f5f7);">Slot B · 우측 사이드 세로 배너 (160×560 Skyscraper):</strong> 데스크톱(1180px+) 우측 끝에 스크롤을 따라 고정 노출되는 대형 이미지+CTA 배너 (작업 영역 겹침 0px)</li>
        <li><strong style="color:var(--ink,#f4f5f7);">Slot C · 3D 카메라 프롬프트 하단 (최고 전환 지면):</strong> 사용자가 3D 카메라 영문 프롬프트·Depth/OpenPose를 복사한 직후 바로 AI 영상 사이트로 이동하는 위치</li>
        <li><strong style="color:var(--ink,#f4f5f7);">Slot D · 하단 와이드 반응형 배너 (전 도구 공통):</strong> 작업 완료·저장 후 자연스럽게 노출되는 와이드 카드형 배너 (데스크톱/모바일 자동 최적화)</li>
      </ul>
    </section>

    <section style="background:var(--surface,#13151b);border:1px solid rgba(212,255,63,0.3);border-radius:14px;padding:22px;">
      <h2 style="margin:0 0 8px;font-size:17px;">스폰서 · 제휴 문의 (Contact for Sponsorship)</h2>
      <p style="margin:0 0 16px;color:var(--muted,#9aa3b2);font-size:13.5px;line-height:1.65;">
        월 고정 배너 스폰서, 제휴(Affiliate) 파트너십, 신기능 콜라보레이션 모두 환영합니다. 아래 이메일로 브랜드명과 희망 기간을 보내주시면 24시간 내에 회신드립니다.<br>
        <em>For monthly banner sponsorships, affiliate partnerships, or creator tool collaborations, please email us directly.</em>
      </p>
      <a href="mailto:kangyou04@naver.com?subject=%5BZero%20Work%20Studio%5D%20Banner%20Sponsor%20%2F%20Partnership%20Inquiry"
         style="display:inline-flex;align-items:center;gap:8px;padding:10px 18px;border-radius:10px;background:#d4ff3f;color:#0b0c0f;font-size:14px;font-weight:700;text-decoration:none;">
        kangyou04@naver.com 으로 광고 문의하기 ↗
      </a>
    </section>
  </main>
</body>
</html>`;
}
