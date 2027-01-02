// Zero Work Studio — Direct Sponsor / House Promo Banner Manager
// DropLink 3개국어(KO · EN · JA) 3D 플립(뒤집기) 배너 및 스폰서 슬롯 관리
// 모든 클릭은 Umami Cloud의 `sponsor_click` 이벤트(slot, sponsorId, lang, url)로 자동 집계됩니다.

const DROPLINK_URL = "https://droplink.keywordon.workers.dev/";

const DROPLINK_SLIDES_TOP = [
  {
    lang: "ko",
    title: "글로벌 SNS 크리에이터 라운지 & 실시간 AI 초대장",
    desc: "6대 채널 공구·협찬 매칭 + 피클·버드·뮤즈 공식 초대장",
    cta: "바로가기 ↗",
  },
  {
    lang: "en",
    title: "Global SNS Creator Lounge & Live AI Invite List",
    desc: "6-channel brand collab hub + verified Pickle · Bird · Muse invites",
    cta: "Open ↗",
  },
  {
    lang: "ja",
    title: "SNSクリエイターラウンジ＆リアルタイムAI招待枠",
    desc: "6大SNSコラボ・PR案件マッチング＋公式AI招待リンク共有",
    cta: "今すぐ見る ↗",
  },
];

const DROPLINK_SLIDES_CARD = [
  {
    lang: "ko",
    title: "글로벌 SNS 크리에이터 라운지 & 실시간 AI 초대장",
    desc: "X·인스타·스레드·유튜브·틱톡·블로그 공구·협찬 매칭 + 피클·네이버 버드·메타 뮤즈 공식 초대장 실시간 공유",
    chips: ["6대 SNS 채널", "브랜드 공구·협찬", "Live Verified 초대장", "불량업체 신고 보호"],
    cta: "DropLink 바로가기 ↗",
  },
  {
    lang: "en",
    title: "Global SNS Creator Lounge & Live AI Invite Drops",
    desc: "Direct brand sponsorships & group-buy matching across 6 SNS channels plus verified Pickle, Bird & Muse invite links.",
    chips: ["6 SNS Channels", "Brand Collab", "Live Verified Invites", "Creator Safety Board"],
    cta: "Open DropLink ↗",
  },
  {
    lang: "ja",
    title: "グローバルSNSクリエイターラウンジ＆リアルタイムAI招待枠",
    desc: "X・Instagram・Threads・YouTube・TikTokのPR・コラボ案件マッチング＋Pickle・Bird・Muse公式招待リンク共有",
    chips: ["6大SNS対応", "PR・コラボ案件", "公式招待リスト", "悪質業者通報"],
    cta: "DropLinkを開く ↗",
  },
];

export const SPONSOR_SLOTS = {
  top: {
    enabled: true,
    id: "droplink-top-01",
    brand: "DropLink",
    badge: "PARTNER",
    url: DROPLINK_URL,
    rotateMs: 4200,
    slides: DROPLINK_SLIDES_TOP,
  },
  sideRight: {
    enabled: false,
    id: "sponsor-side-01",
    brand: "DropLink",
    badge: "PARTNER",
    title: "SNS 크리에이터 라운지",
    desc: "6대 채널 공구·협찬 + 실시간 AI 초대장",
    metaTag: "• DropLink · KO / EN / JA",
    cta: "바로가기 ↗",
    i18n: {
      en: { title: "SNS Creator Lounge", desc: "6-channel brand collabs + live AI invites", metaTag: "• DropLink · KO / EN / JA", cta: "Open ↗" },
      ja: { title: "SNSクリエイターラウンジ", desc: "6大SNSコラボ＋リアルタイムAI招待枠", metaTag: "• DropLink · KO / EN / JA", cta: "開く ↗" },
      zh: { title: "SNS 创作者大厅", desc: "6大平台合作与实时 AI 邀请码", metaTag: "• DropLink · KO / EN / JA", cta: "前往 ↗" },
    },
    url: DROPLINK_URL,
    imageUrl: "",
  },
  main: {
    enabled: true,
    id: "droplink-main-01",
    brand: "DropLink",
    badge: "PARTNER",
    url: DROPLINK_URL,
    rotateMs: 4200,
    slides: DROPLINK_SLIDES_CARD,
  },
  camera: {
    enabled: true,
    id: "droplink-camera-01",
    brand: "DropLink",
    badge: "PARTNER",
    url: DROPLINK_URL,
    rotateMs: 4200,
    forceDark: true,
    slides: DROPLINK_SLIDES_CARD,
  },
};

const LINK_ICON_LG_SVG = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`;

function detectSponsorLang() {
  if (typeof window === "undefined" || typeof document === "undefined") return "ko";
  const q = new URLSearchParams(window.location.search).get("lang");
  if (q && ["ko", "en", "ja", "zh"].includes(q)) return q;
  const htmlLang = (document.documentElement.lang || "ko").toLowerCase();
  if (htmlLang.startsWith("en")) return "en";
  if (htmlLang.startsWith("ja")) return "ja";
  if (htmlLang.startsWith("zh")) return "zh";
  return "ko";
}

function localizeSlot(cfg) {
  if (!cfg) return null;
  const lang = detectSponsorLang();
  const loc = cfg.i18n?.[lang];
  return loc ? { ...cfg, ...loc } : cfg;
}

function getInitialSlideIndex(slides) {
  if (!Array.isArray(slides) || slides.length === 0) return 0;
  const lang = detectSponsorLang();
  const idx = slides.findIndex((s) => s.lang === lang);
  return idx >= 0 ? idx : 0;
}

function trackSponsorClick(slot, sponsorId, url, lang) {
  const props = { slot, sponsorId, url, lang: lang || detectSponsorLang() };
  try {
    if (typeof window.zwsTrack === "function") {
      window.zwsTrack("sponsor_click", props);
    } else if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: "zws-track", event: "sponsor_click", props }, window.location.origin);
    } else if (typeof window.umami?.track === "function") {
      window.umami.track("sponsor_click", props);
    }
  } catch {
    // Never block outbound navigation.
  }
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function injectSponsorStyles() {
  if (typeof document === "undefined" || document.getElementById("zws-sponsor-styles")) return;
  const style = document.createElement("style");
  style.id = "zws-sponsor-styles";
  style.textContent = `
    .zws-dl-wrap {
      padding-top: 10px;
      perspective: 1100px;
    }
    .zws-dl-stage {
      perspective: 1100px;
    }
    .zws-dl-card {
      position: relative;
      display: flex;
      align-items: center;
      gap: 14px;
      width: 100%;
      border-radius: 14px;
      text-decoration: none;
      color: #f4f5f7;
      background:
        radial-gradient(480px 150px at 6% 45%, rgba(37, 99, 235, 0.24), transparent 72%),
        linear-gradient(120deg, #111522 0%, #151b2b 58%, #10141e 100%);
      border: 1px solid rgba(96, 165, 250, 0.3);
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.3);
      overflow: hidden;
      transform-style: preserve-3d;
      transform-origin: center center;
      backface-visibility: hidden;
      will-change: transform, opacity;
      transition: border-color 180ms ease, box-shadow 180ms ease;
    }
    .zws-dl-card:hover {
      border-color: rgba(147, 197, 253, 0.62);
      box-shadow: 0 14px 32px rgba(0, 0, 0, 0.38);
    }
    .zws-dl-card--top {
      padding: 18px 22px;
      border-radius: 15px;
      min-height: 104px;
      gap: 18px;
    }
    .zws-dl-card--top .zws-dl-title {
      font-size: 17.5px;
      line-height: 1.25;
    }
    .zws-dl-card--top .zws-dl-desc {
      font-size: 13.5px;
    }
    .zws-dl-card--top .zws-dl-cta {
      padding: 11px 20px;
      font-size: 14px;
      border-radius: 10px;
    }
    .zws-dl-card--main {
      padding: 18px 20px;
      margin: 14px auto 0;
      border-radius: 16px;
      min-height: 112px;
    }
    .zws-dl-icon {
      width: 30px;
      height: 30px;
      border-radius: 8px;
      background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex: 0 0 auto;
      box-shadow: 0 4px 12px rgba(37, 99, 235, 0.42);
    }
    .zws-dl-icon--lg {
      width: 44px;
      height: 44px;
      border-radius: 12px;
    }
    .zws-dl-brand-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 8px;
      border-radius: 999px;
      background: rgba(37, 99, 235, 0.2);
      border: 1px solid rgba(96, 165, 250, 0.36);
      color: #93c5fd;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.01em;
      white-space: nowrap;
      flex: 0 0 auto;
    }
    .zws-dl-live-dot {
      width: 6px;
      height: 6px;
      border-radius: 999px;
      background: #22c55e;
      box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.22);
      display: inline-block;
    }
    .zws-dl-ad-tag {
      font-size: 10px;
      font-weight: 700;
      color: #8a94a6;
      padding: 2px 6px;
      border-radius: 5px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      white-space: nowrap;
      flex: 0 0 auto;
    }
    .zws-dl-stack {
      display: grid;
      flex: 1 1 auto;
      min-width: 0;
    }
    .zws-dl-slide {
      grid-area: 1 / 1;
      min-width: 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
    }
    .zws-dl-slide.is-active {
      opacity: 1;
      visibility: visible;
      pointer-events: auto;
    }
    .zws-dl-copy-inline {
      display: flex;
      align-items: baseline;
      gap: 9px;
      min-width: 0;
      flex: 1 1 auto;
      overflow: hidden;
    }
    .zws-dl-title-inline {
      font-size: 13.5px;
      font-weight: 800;
      color: #ffffff;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .zws-dl-desc-inline {
      font-size: 12px;
      color: #a6b2c6;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .zws-dl-body {
      display: flex;
      flex-direction: column;
      gap: 5px;
      min-width: 0;
      flex: 1 1 auto;
    }
    .zws-dl-meta-row {
      display: flex;
      align-items: center;
      gap: 7px;
      flex-wrap: wrap;
    }
    .zws-dl-title {
      font-size: 16.5px;
      font-weight: 800;
      color: #ffffff;
      letter-spacing: -0.02em;
      line-height: 1.28;
    }
    .zws-dl-desc {
      margin: 0;
      font-size: 12.8px;
      color: #a8b3c7;
      line-height: 1.45;
    }
    .zws-dl-chips {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      margin-top: 2px;
    }
    .zws-dl-chip {
      font-size: 11px;
      font-weight: 600;
      padding: 3px 9px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.11);
      color: #d6deec;
      white-space: nowrap;
    }
    .zws-dl-right {
      display: flex;
      align-items: center;
      gap: 10px;
      flex: 0 0 auto;
    }
    .zws-dl-right--col {
      flex-direction: column;
      align-items: flex-end;
      gap: 8px;
    }
    .zws-dl-cta {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 7px 14px;
      border-radius: 9px;
      background: #e2f855;
      color: #0b0c0f;
      font-size: 12.5px;
      font-weight: 800;
      white-space: nowrap;
      flex: 0 0 auto;
    }
    .zws-dl-card--main .zws-dl-cta {
      padding: 9px 16px;
      font-size: 13px;
    }
    .zws-dl-dots {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      pointer-events: none;
    }
    .zws-dl-dot {
      width: 5px;
      height: 5px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.24);
      transition: width 260ms ease, background-color 260ms ease;
    }
    .zws-dl-dot.is-active {
      width: 16px;
      background: #60a5fa;
    }

    /* Light Mode Polarity (Zero Work Studio Warm Alabaster) */
    :root:not([data-theme="dark"]) .zws-dl-card:not(.zws-dl-card--force-dark) {
      color: #111827;
      background:
        radial-gradient(480px 150px at 6% 45%, rgba(37, 99, 235, 0.1), transparent 70%),
        linear-gradient(120deg, #ffffff 0%, #f7faff 62%, #ffffff 100%);
      border: 1px solid #d5e2fb;
      box-shadow: 0 8px 22px rgba(17, 24, 39, 0.06);
    }
    :root:not([data-theme="dark"]) .zws-dl-card:not(.zws-dl-card--force-dark):hover {
      border-color: #93c5fd;
      box-shadow: 0 12px 28px rgba(37, 99, 235, 0.11);
    }
    :root:not([data-theme="dark"]) .zws-dl-card:not(.zws-dl-card--force-dark) .zws-dl-brand-pill {
      background: #eff6ff;
      border-color: #bfdbfe;
      color: #1d4ed8;
    }
    :root:not([data-theme="dark"]) .zws-dl-card:not(.zws-dl-card--force-dark) .zws-dl-ad-tag {
      color: #6b7280;
      border-color: #e5e7eb;
    }
    :root:not([data-theme="dark"]) .zws-dl-card:not(.zws-dl-card--force-dark) .zws-dl-title-inline,
    :root:not([data-theme="dark"]) .zws-dl-card:not(.zws-dl-card--force-dark) .zws-dl-title {
      color: #111827;
    }
    :root:not([data-theme="dark"]) .zws-dl-card:not(.zws-dl-card--force-dark) .zws-dl-desc-inline,
    :root:not([data-theme="dark"]) .zws-dl-card:not(.zws-dl-card--force-dark) .zws-dl-desc {
      color: #4b5563;
    }
    :root:not([data-theme="dark"]) .zws-dl-card:not(.zws-dl-card--force-dark) .zws-dl-chip {
      background: #f3f6fc;
      border-color: #dbe4f3;
      color: #334155;
    }
    :root:not([data-theme="dark"]) .zws-dl-card:not(.zws-dl-card--force-dark) .zws-dl-cta {
      background: #2563eb;
      color: #ffffff;
    }
    :root:not([data-theme="dark"]) .zws-dl-card:not(.zws-dl-card--force-dark) .zws-dl-dot {
      background: rgba(15, 23, 42, 0.16);
    }
    :root:not([data-theme="dark"]) .zws-dl-card:not(.zws-dl-card--force-dark) .zws-dl-dot.is-active {
      background: #2563eb;
    }

    @media (max-width: 820px) {
      .zws-dl-desc-inline {
        display: none;
      }
      .zws-dl-card--main .zws-dl-slide {
        flex-direction: column;
        align-items: flex-start;
      }
      .zws-dl-card--main .zws-dl-right--col {
        flex-direction: row;
        align-items: center;
        justify-content: space-between;
        width: 100%;
      }
    }
    @media (max-width: 520px) {
      .zws-dl-card--top {
        padding: 14px 14px;
        min-height: 88px;
        gap: 12px;
      }
      .zws-dl-card--top .zws-dl-title {
        font-size: 14.5px;
      }
      .zws-dl-card--top .zws-dl-desc {
        font-size: 12px;
      }
      .zws-dl-cta,
      .zws-dl-card--top .zws-dl-cta {
        padding: 8px 12px;
        font-size: 12px;
      }
    }
  `;
  document.head.appendChild(style);
}

function attachAutoFlipper(cardEl, slides, rotateMs, onSlideChange) {
  if (!cardEl || !Array.isArray(slides) || slides.length <= 1) return;
  const slideEls = Array.from(cardEl.querySelectorAll(".zws-dl-slide"));
  const dots = Array.from(cardEl.querySelectorAll(".zws-dl-dot"));
  const duration = Number(rotateMs) > 1000 ? Number(rotateMs) : 4200;
  let current = getInitialSlideIndex(slides);
  let paused = false;
  let flipping = false;
  let timerId = null;
  let midTimerId = null;
  let endTimerId = null;

  const prefersReduced =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const setActiveFace = (index) => {
    current = ((index % slides.length) + slides.length) % slides.length;
    slideEls.forEach((el, i) => el.classList.toggle("is-active", i === current));
    dots.forEach((dot, i) => dot.classList.toggle("is-active", i === current));
    cardEl.dataset.activeLang = slides[current].lang || "ko";
    if (typeof onSlideChange === "function") onSlideChange(slides[current]);
  };

  const flipTo = (nextIndex) => {
    if (prefersReduced) {
      setActiveFace(nextIndex);
      return;
    }
    flipping = true;
    // Half 1: flip card away around horizontal X-axis (0deg -> 90deg)
    cardEl.style.transition = "transform 250ms cubic-bezier(0.4, 0, 1, 1), opacity 250ms ease-in";
    cardEl.style.transform = "rotateX(90deg) scale(0.985)";
    cardEl.style.opacity = "0.55";

    midTimerId = window.setTimeout(() => {
      // Midpoint (edge-on): swap language face and jump to -90deg
      setActiveFace(nextIndex);
      cardEl.style.transition = "none";
      cardEl.style.transform = "rotateX(-90deg) scale(0.985)";
      void cardEl.offsetWidth;

      // Half 2: flip new face open (-90deg -> 0deg)
      cardEl.style.transition = "transform 360ms cubic-bezier(0.16, 1, 0.3, 1), opacity 300ms ease-out";
      cardEl.style.transform = "rotateX(0deg) scale(1)";
      cardEl.style.opacity = "1";

      endTimerId = window.setTimeout(() => {
        flipping = false;
        cardEl.style.transition = "";
        scheduleNext();
      }, 370);
    }, 255);
  };

  const scheduleNext = () => {
    if (timerId) clearTimeout(timerId);
    if (paused || flipping || prefersReduced) return;
    timerId = window.setTimeout(() => {
      if (document.hidden || paused) {
        scheduleNext();
        return;
      }
      flipTo(current + 1);
    }, duration);
  };

  const pauseAll = () => {
    paused = true;
    if (timerId) clearTimeout(timerId);
  };

  const resumeAll = () => {
    paused = false;
    if (!flipping) {
      scheduleNext();
    }
  };

  cardEl.addEventListener("mouseenter", pauseAll);
  cardEl.addEventListener("mouseleave", resumeAll);
  cardEl.addEventListener("focusin", pauseAll);
  cardEl.addEventListener("focusout", resumeAll);
  window.addEventListener("pagehide", () => {
    if (timerId) clearTimeout(timerId);
    if (midTimerId) clearTimeout(midTimerId);
    if (endTimerId) clearTimeout(endTimerId);
  });

  setActiveFace(current);
  scheduleNext();
}

const isPreviewMode =
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("sponsor_preview") === "1";

function renderTopSlot() {
  if (typeof document === "undefined") return;
  if (document.documentElement.getAttribute("data-embed") === "1") return;
  const cfg = SPONSOR_SLOTS.top;
  if (!cfg || (!cfg.enabled && !isPreviewMode) || !cfg.url || !Array.isArray(cfg.slides)) return;
  const header = document.querySelector("header.topbar");
  if (!header || document.getElementById("zws-sponsor-top")) return;

  injectSponsorStyles();
  const wrap = document.createElement("div");
  wrap.id = "zws-sponsor-top";
  wrap.className = "container zws-dl-wrap";

  const slidesHtml = cfg.slides
    .map(
      (s) => `
        <div class="zws-dl-slide" data-slide-lang="${escapeHtml(s.lang)}">
          <div class="zws-dl-body">
            <div class="zws-dl-meta-row">
              <span class="zws-dl-brand-pill"><span class="zws-dl-live-dot" aria-hidden="true"></span>${escapeHtml(cfg.brand || "DropLink")}</span>
              <span class="zws-dl-ad-tag">${escapeHtml(cfg.badge || "PARTNER")}</span>
            </div>
            <div class="zws-dl-title">${escapeHtml(s.title)}</div>
            <p class="zws-dl-desc">${escapeHtml(s.desc)}</p>
          </div>
          <span class="zws-dl-cta">${escapeHtml(s.cta)}</span>
        </div>`,
    )
    .join("");

  const dotsHtml = cfg.slides.map(() => `<span class="zws-dl-dot"></span>`).join("");

  wrap.innerHTML = `
    <a class="zws-dl-card zws-dl-card--top" href="${escapeHtml(cfg.url)}" target="_blank" rel="noopener noreferrer sponsored" aria-label="DropLink — Global SNS Creator Lounge & Live AI Invite List">
      <span class="zws-dl-icon zws-dl-icon--lg">${LINK_ICON_LG_SVG}</span>
      <div class="zws-dl-stack">${slidesHtml}</div>
      <div class="zws-dl-dots" aria-hidden="true">${dotsHtml}</div>
    </a>
  `;

  header.insertAdjacentElement("afterend", wrap);
  const card = wrap.querySelector("a.zws-dl-card");
  let activeLang = cfg.slides[getInitialSlideIndex(cfg.slides)]?.lang || "ko";
  attachAutoFlipper(card, cfg.slides, cfg.rotateMs, (slide) => {
    activeLang = slide.lang || "ko";
  });
  card?.addEventListener("click", () => trackSponsorClick("top", cfg.id, cfg.url, activeLang));
}

function renderCardSlot(containerId, slotKey) {
  if (typeof document === "undefined") return;
  const el = document.getElementById(containerId);
  const cfg = SPONSOR_SLOTS[slotKey];
  if (!el || !cfg || (!cfg.enabled && !isPreviewMode) || !cfg.url || !Array.isArray(cfg.slides)) return;

  injectSponsorStyles();
  el.hidden = false;
  el.classList.add("zws-dl-stage");
  const forceDarkClass = cfg.forceDark ? " zws-dl-card--force-dark" : "";

  const slidesHtml = cfg.slides
    .map(
      (s) => `
        <div class="zws-dl-slide" data-slide-lang="${escapeHtml(s.lang)}">
          <div class="zws-dl-body">
            <div class="zws-dl-meta-row">
              <span class="zws-dl-brand-pill"><span class="zws-dl-live-dot" aria-hidden="true"></span>${escapeHtml(cfg.brand || "DropLink")}</span>
              <span class="zws-dl-ad-tag">${escapeHtml(cfg.badge || "PARTNER")}</span>
            </div>
            <div class="zws-dl-title">${escapeHtml(s.title)}</div>
            <p class="zws-dl-desc">${escapeHtml(s.desc)}</p>
            ${
              Array.isArray(s.chips) && s.chips.length
                ? `<div class="zws-dl-chips">${s.chips.map((c) => `<span class="zws-dl-chip">${escapeHtml(c)}</span>`).join("")}</div>`
                : ""
            }
          </div>
          <div class="zws-dl-right zws-dl-right--col">
            <span class="zws-dl-cta">${escapeHtml(s.cta)}</span>
          </div>
        </div>`,
    )
    .join("");

  const dotsHtml = cfg.slides.map(() => `<span class="zws-dl-dot"></span>`).join("");

  el.innerHTML = `
    <a class="zws-dl-card zws-dl-card--main${forceDarkClass}" href="${escapeHtml(cfg.url)}" target="_blank" rel="noopener noreferrer sponsored" aria-label="DropLink — Global SNS Creator Lounge & Live AI Invite List">
      <span class="zws-dl-icon zws-dl-icon--lg">${LINK_ICON_LG_SVG}</span>
      <div class="zws-dl-stack">${slidesHtml}</div>
      <div class="zws-dl-dots" aria-hidden="true">${dotsHtml}</div>
    </a>
  `;

  const card = el.querySelector("a.zws-dl-card");
  let activeLang = cfg.slides[getInitialSlideIndex(cfg.slides)]?.lang || "ko";
  attachAutoFlipper(card, cfg.slides, cfg.rotateMs, (slide) => {
    activeLang = slide.lang || "ko";
  });
  card?.addEventListener("click", () => trackSponsorClick(slotKey, cfg.id, cfg.url, activeLang));
}

if (typeof document !== "undefined") {
  renderTopSlot();
  renderCardSlot("sponsor-slot-main", "main");
  renderCardSlot("sponsor-slot-camera", "camera");
}
