// Zero Work Studio — Direct Sponsor / Affiliate Banner Manager
// 스폰서나 제휴 배너를 켜려면 아래 해당 슬롯의 enabled를 true로 바꾸고 title/desc/cta/url을 입력하면 즉시 반영됩니다.
// 모든 클릭은 Umami Cloud의 `sponsor_click` 이벤트(slot, sponsorId)로 자동 집계됩니다.

export const SPONSOR_SLOTS = {
  main: {
    enabled: false,
    id: "sponsor-main-01",
    badge: "Sponsored",
    title: "AI 영상 생성 파트너 배너 자리",
    desc: "고화질 업스케일·3D 구도 이미지를 바로 시네마틱 AI 영상으로 변환해 보세요.",
    cta: "바로가기 ↗",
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
    url: "https://upscale-8yz.pages.dev/advertise",
    imageUrl: "",
  },
};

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

function renderSlot(containerId, slotKey) {
  const el = document.getElementById(containerId);
  const cfg = SPONSOR_SLOTS[slotKey];
  if (!el || !cfg || !cfg.enabled || !cfg.url) return;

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

renderSlot("sponsor-slot-main", "main");
renderSlot("sponsor-slot-camera", "camera");
