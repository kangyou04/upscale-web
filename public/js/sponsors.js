// Zero Work Studio — Direct Sponsor / Affiliate Banner Manager
// 스폰서나 제휴 배너를 켜려면 아래 해당 슬롯의 enabled를 true로 바꾸고 title/desc/cta/url을 입력하면 즉시 반영됩니다.
// 모든 클릭은 Umami Cloud의 `sponsor_click` 이벤트(slot, sponsorId)로 자동 집계됩니다.

export const SPONSOR_SLOTS = {
  top: {
    enabled: false,
    id: "sponsor-top-01",
    badge: "Sponsored",
    title: "AI 영상 생성 파트너 — 4K 시네마틱 비디오 바로 만들기",
    desc: "무료 크레딧으로 텍스트·이미지를 5초 만에 고화질 AI 영상으로 변환해 보세요.",
    cta: "무료 체험 ↗",
    i18n: {
      en: {
        title: "AI Video Partner — Create 4K Cinematic Videos Instantly",
        desc: "Turn your upscaled photos and 3D compositions into 4K AI videos in seconds.",
        cta: "Try Free ↗",
      },
      ja: {
        title: "AI動画生成パートナー — 4Kシネマティック動画を即作成",
        desc: "高画質化した画像や3D構図から数秒で4K AI動画を作成できます。",
        cta: "無料体験 ↗",
      },
      zh: {
        title: "AI 视频合作伙伴 — 立即制作 4K 电影级视频",
        desc: "使用免费额度，几秒内将高清图片与 3D 构图转换为 4K AI 视频。",
        cta: "免费体验 ↗",
      },
    },
    url: "https://upscale-8yz.pages.dev/advertise",
    imageUrl: "",
  },
  sideRight: {
    enabled: false,
    id: "sponsor-side-01",
    badge: "Sponsored",
    title: "AI 영상 프로",
    desc: "업스케일·3D 구도 이미지를 바로 4K 영상으로",
    metaTag: "• 4K AI 영상 · 160×560",
    cta: "바로가기 ↗",
    i18n: {
      en: { title: "AI Video Pro", desc: "Turn upscaled & 3D frames straight into 4K video", metaTag: "• 4K AI Video · 160×560", cta: "Open ↗" },
      ja: { title: "AI動画プロ", desc: "高画質化・3D構図画像をそのまま4K動画へ", metaTag: "• 4K AI動画 · 160×560", cta: "開く ↗" },
      zh: { title: "AI 视频专业版", desc: "将超清图片与 3D 构图一键转为 4K 视频", metaTag: "• 4K AI 视频 · 160×560", cta: "前往 ↗" },
    },
    url: "https://upscale-8yz.pages.dev/advertise",
    imageUrl: "/ideogram-studio/assets/showcase-rooftop.jpg",
  },
  main: {
    enabled: false,
    id: "sponsor-main-01",
    badge: "Sponsored",
    title: "AI 영상 생성 파트너 배너 자리",
    desc: "고화질 업스케일·3D 구도 이미지를 바로 시네마틱 AI 영상으로 변환해 보세요.",
    cta: "바로가기 ↗",
    i18n: {
      en: {
        title: "Featured AI Video Sponsor Slot",
        desc: "Bring your upscaled photos and 3D camera prompts into cinematic AI video.",
        cta: "Learn More ↗",
      },
      ja: {
        title: "AI動画パートナー スポンサー枠",
        desc: "高画質化画像と3DカメラプロンプトでシネマティックAI動画を作成。",
        cta: "詳細を見る ↗",
      },
      zh: {
        title: "AI 视频合作伙伴赞助展位",
        desc: "将超清图片与 3D 运镜提示词一键转换为电影级 AI 视频。",
        cta: "查看详情 ↗",
      },
    },
    url: "https://upscale-8yz.pages.dev/advertise",
    imageUrl: "",
  },
  camera: {
    enabled: false,
    id: "sponsor-camera-01",
    badge: "Sponsored",
    title: "복사한 3D 카메라 프롬프트로 바로 AI 영상 생성",
    desc: "Depth Map · OpenPose · 영문 카메라 프롬프트를 그대로 붙여넣어 4K 영상을 만들어 보세요.",
    cta: "영상 만들기 ↗",
    i18n: {
      en: {
        title: "Generate AI Video with Your Copied 3D Camera Prompt",
        desc: "Paste your Depth Map, OpenPose, and merged English camera prompt to render 4K video.",
        cta: "Create Video ↗",
      },
      ja: {
        title: "コピーした3DカメラプロンプトですぐAI動画生成",
        desc: "Depth Map・OpenPose・英語カメラプロンプトを貼り付けて4K動画を作成。",
        cta: "動画を作る ↗",
      },
      zh: {
        title: "用刚复制的 3D 运镜提示词立即生成 AI 视频",
        desc: "直接粘贴 Depth 深度图、OpenPose 与英文运镜提示词生成 4K 视频。",
        cta: "制作视频 ↗",
      },
    },
    url: "https://upscale-8yz.pages.dev/advertise",
    imageUrl: "",
  },
};

function detectSponsorLang() {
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

function trackSponsorClick(slot, sponsorId, url) {
  const props = { slot, sponsorId, url };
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

const isPreviewMode = new URLSearchParams(window.location.search).get("sponsor_preview") === "1";

function renderSlot(containerId, slotKey) {
  const el = document.getElementById(containerId);
  const cfg = localizeSlot(SPONSOR_SLOTS[slotKey]);
  if (!el || !cfg || (!cfg.enabled && !isPreviewMode) || !cfg.url) return;

  el.hidden = false;
  el.innerHTML = `
    <a class="zws-sponsor-card" href="${escapeHtml(cfg.url)}" target="_blank" rel="noopener noreferrer sponsored"
       style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;padding:12px 16px;margin:14px auto 0;border-radius:12px;background:rgba(20,23,31,0.92);border:1px solid rgba(212,255,63,0.28);text-decoration:none;color:#f4f5f7;transition:border-color 0.2s ease;">
      <div style="display:flex;align-items:center;gap:12px;min-width:0;flex:1 1 260px;">
        ${cfg.imageUrl ? `<img src="${escapeHtml(cfg.imageUrl)}" alt="${escapeHtml(cfg.title)}" style="width:68px;height:44px;object-fit:cover;border-radius:8px;flex:0 0 auto;">` : ""}
        <div style="min-width:0;">
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:3px;">
            <span style="display:inline-block;padding:2px 7px;border-radius:999px;background:rgba(212,255,63,0.16);color:#d4ff3f;font-size:10.5px;font-weight:700;letter-spacing:0.03em;">${escapeHtml(cfg.badge || "Sponsored")}</span>
            <strong style="font-size:13.5px;color:#ffffff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(cfg.title)}</strong>
          </div>
          <p style="margin:0;font-size:12px;color:#9aa3b2;line-height:1.45;">${escapeHtml(cfg.desc)}</p>
        </div>
      </div>
      <span style="display:inline-flex;align-items:center;padding:7px 14px;border-radius:8px;background:#d4ff3f;color:#0b0c0f;font-size:12.5px;font-weight:700;white-space:nowrap;">${escapeHtml(cfg.cta || "자세히 보기 ↗")}</span>
    </a>
  `;

  const link = el.querySelector("a.zws-sponsor-card");
  link?.addEventListener("click", () => trackSponsorClick(slotKey, cfg.id, cfg.url));
}

function renderTopSlot() {
  const cfg = localizeSlot(SPONSOR_SLOTS.top);
  if (!cfg || (!cfg.enabled && !isPreviewMode) || !cfg.url) return;
  const header = document.querySelector("header.topbar");
  if (!header || document.getElementById("zws-sponsor-top")) return;

  const wrap = document.createElement("div");
  wrap.id = "zws-sponsor-top";
  wrap.className = "container";
  wrap.style.cssText = "padding-top:10px;";
  wrap.innerHTML = `
    <a class="zws-sponsor-card" href="${escapeHtml(cfg.url)}" target="_blank" rel="noopener noreferrer sponsored"
       style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:8px 14px;border-radius:10px;background:linear-gradient(90deg,rgba(19,22,30,0.96),rgba(26,32,44,0.92));border:1px solid rgba(212,255,63,0.26);text-decoration:none;color:#f4f5f7;">
      <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1 1 260px;">
        <span style="padding:2px 7px;border-radius:999px;background:rgba(212,255,63,0.16);color:#d4ff3f;font-size:10.5px;font-weight:700;">${escapeHtml(cfg.badge || "Sponsored")}</span>
        <strong style="font-size:13px;color:#ffffff;">${escapeHtml(cfg.title)}</strong>
        <span style="font-size:12px;color:#9aa3b2;">${escapeHtml(cfg.desc)}</span>
      </div>
      <span style="padding:5px 12px;border-radius:7px;background:#d4ff3f;color:#0b0c0f;font-size:12px;font-weight:700;white-space:nowrap;">${escapeHtml(cfg.cta || "자세히 보기 ↗")}</span>
    </a>
  `;
  header.insertAdjacentElement("afterend", wrap);
  wrap.querySelector("a")?.addEventListener("click", () => trackSponsorClick("top", cfg.id, cfg.url));
}

function renderSideRightSlot() {
  const cfg = localizeSlot(SPONSOR_SLOTS.sideRight);
  if (!cfg || (!cfg.enabled && !isPreviewMode) || !cfg.url) return;
  if (document.getElementById("zws-sponsor-side-right")) return;

  const aside = document.createElement("aside");
  aside.id = "zws-sponsor-side-right";
  aside.setAttribute("aria-label", "Sponsored");
  aside.style.cssText = "position:fixed;right:12px;top:126px;width:160px;height:560px;z-index:40;border-radius:14px;overflow:hidden;background:linear-gradient(180deg,#11141c 0%,#0b0d13 100%);border:1px solid rgba(212,255,63,0.3);box-shadow:0 18px 42px rgba(0,0,0,0.55);display:flex;flex-direction:column;";
  aside.innerHTML = `
    <a href="${escapeHtml(cfg.url)}" target="_blank" rel="noopener noreferrer sponsored" style="display:flex;flex-direction:column;height:100%;text-decoration:none;color:#f4f5f7;">
      <div style="position:relative;flex:1 1 auto;min-height:330px;overflow:hidden;">
        ${cfg.imageUrl ? `<img src="${escapeHtml(cfg.imageUrl)}" alt="${escapeHtml(cfg.title)}" style="display:block;width:100%;height:100%;object-fit:cover;">` : ""}
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(11,13,19,0.2) 0%,rgba(11,13,19,0.05) 45%,rgba(11,13,19,0.96) 100%);"></div>
        <span style="position:absolute;top:10px;left:10px;padding:3px 8px;border-radius:999px;background:rgba(11,13,19,0.82);border:1px solid rgba(212,255,63,0.45);color:#d4ff3f;font-size:10px;font-weight:700;letter-spacing:0.04em;">${escapeHtml(cfg.badge || "Sponsored")}</span>
      </div>
      <div style="padding:14px 12px 14px;display:flex;flex-direction:column;gap:8px;background:#0e1118;">
        <div style="font-size:15px;font-weight:800;color:#ffffff;line-height:1.25;letter-spacing:-0.02em;">${escapeHtml(cfg.title)}</div>
        <p style="margin:0;font-size:12px;color:#a5aec0;line-height:1.5;">${escapeHtml(cfg.desc)}</p>
        <div style="font-size:11px;color:#d4ff3f;font-weight:600;">${escapeHtml(cfg.metaTag || "• 4K AI Video · 160×560")}</div>
        <span style="display:block;text-align:center;margin-top:4px;padding:9px 10px;border-radius:9px;background:#d4ff3f;color:#0b0c0f;font-size:12.5px;font-weight:800;">${escapeHtml(cfg.cta || "바로가기 ↗")}</span>
      </div>
    </a>
  `;
  const syncSideVisibility = () => {
    const w = window.innerWidth;
    if (w >= 1480) {
      aside.style.display = "flex";
    } else {
      aside.style.display = "none";
    }
  };
  syncSideVisibility();
  window.addEventListener("resize", syncSideVisibility);
  document.body.appendChild(aside);
  aside.querySelector("a")?.addEventListener("click", () => trackSponsorClick("sideRight", cfg.id, cfg.url));
}

renderTopSlot();
renderSideRightSlot();
renderSlot("sponsor-slot-main", "main");
renderSlot("sponsor-slot-camera", "camera");
