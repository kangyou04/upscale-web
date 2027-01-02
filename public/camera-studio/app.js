(() => {
  const Studio3D = window.CINEPROMPT_STUDIO3D;
  const I18N = window.CINEPROMPT_I18N;

  const MODELS = [
    { id: "HappyWan", suffix: "continuous natural physics, 24fps cinematic film cadence, coherent long-take motion." },
    { id: "Kling", suffix: "cinematic 4K, fluid motion physics, rich contrast, ultra-detailed realism." },
    { id: "MiniMax H3", suffix: "consistent character identity, natural facial dynamics, crisp cinematic framing." },
    { id: "Wan 2.5", suffix: "high temporal consistency, smooth camera trajectory, realistic textures." },
    { id: "Veo", suffix: "photorealistic cinematography, rich atmospheric depth, movie-grade color grading." },
    { id: "Seedance", suffix: "expressive emotional continuity, subtle body language, cinema lens bokeh." }
  ];

  const FAV_STORAGE_KEY = "cineprompt.favs.v1";
  const USER_PRESETS_KEY = "cineprompt.userPresets.v1";
  const MAX_USER_PRESETS = 24;

  function loadUserPresets() {
    try {
      const raw = JSON.parse(localStorage.getItem(USER_PRESETS_KEY) || "[]");
      if (Array.isArray(raw)) {
        return raw.filter((p) => p && typeof p === "object" && p.id && p.snapshot).slice(0, MAX_USER_PRESETS);
      }
    } catch {}
    return [];
  }

  function saveUserPresets(list) {
    try { localStorage.setItem(USER_PRESETS_KEY, JSON.stringify(list.slice(0, MAX_USER_PRESETS))); } catch {}
  }

  let userPresets = loadUserPresets();
  let activeUserPresetId = null;

  function loadFavorites() {
    try {
      const raw = JSON.parse(localStorage.getItem(FAV_STORAGE_KEY) || "[]");
      if (Array.isArray(raw)) return new Set(raw);
    } catch {}
    return new Set();
  }

  function saveFavorites(set) {
    try { localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify([...set])); } catch {}
  }

  let activeLang = I18N.getLang();
  let activeModel = "Pure";
  let activeMoveGroup = "all";
  let activePromptStyle = "natural"; // "concise" | "natural" | "structured"
  let activeVfAspect = "16:9"; // "16:9" | "9:16" | "2.39:1" | "4:5" | "1:1"
  let showVfThirds = false;
  let selectedAtmos = new Set();
  let favorites = loadFavorites();
  let hasCustomPhoto = false;
  let customPhotoUrl = null;
  let lastSourceScene = "";
  let isTranslating = false;
  let isManualPromptEdit = false;
  let studio = null;

  const $ = (id) => document.getElementById(id);
  const HAS_NON_LATIN_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/;

  const ui = () => I18N.UI[activeLang] || I18N.UI.ko;

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => t.classList.remove("show"), 2000);
  }

  function copyText(txt, msg, btnEl = null, restoreLabel = null) {
    const done = () => {
      showToast(msg || ui().copyToast);
      if (btnEl) {
        const prev = restoreLabel || ui().copyBtn;
        btnEl.textContent = ui().copiedBtn;
        clearTimeout(btnEl._copyTimer);
        btnEl._copyTimer = setTimeout(() => {
          btnEl.textContent = restoreLabel || ui().copyBtn || prev;
        }, 1600);
      }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done).catch(() => {
        fallbackCopy(txt);
        done();
      });
    } else {
      fallbackCopy(txt);
      done();
    }
  }

  function fallbackCopy(txt) {
    const ta = document.createElement("textarea");
    ta.value = txt;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
  }

  // ==================== THEME SYNC ====================
  function updateThemeButton() {
    const isDark = document.documentElement.dataset.theme !== "light";
    const d = ui();
    $("theme-toggle-btn").textContent = isDark ? `☀ ${d.themeLight}` : `🌙 ${d.themeDark}`;
  }

  function setTheme(theme) {
    const next = theme === "light" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("ai-photo-upscale.theme", next); } catch {}
    updateThemeButton();
  }

  // ==================== ANALYTICS (EMBED + STANDALONE) ====================
  function trackCameraEvent(eventName, props = {}) {
    if (!eventName) return;
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: "zws-track", event: eventName, props }, window.location.origin);
      } else {
        if (typeof window.umami?.track === "function") window.umami.track(eventName, props);
        if (typeof window.posthog?.capture === "function") window.posthog.capture(eventName, props);
      }
    } catch {}
  }

  // ==================== CUSTOM I2V PHOTO STAND ====================
  function loadCustomPhotoDataUrl(dataUrl, toastMsg) {
    if (!dataUrl || typeof dataUrl !== "string") return;
    const img = new Image();
    img.onload = () => {
      hasCustomPhoto = true;
      $("btn-clear-photo").hidden = false;
      studio?.setCustomImage?.(img);
      studio?.setSubject?.("custom");
      renderStudioControls();
      updateStudioPrompt();
      showToast(toastMsg || ui().photoLoadedToast);
    };
    img.src = dataUrl;
  }

  function loadCustomPhotoFile(file) {
    if (!file || !file.type.startsWith("image/")) return;
    if (customPhotoUrl) URL.revokeObjectURL(customPhotoUrl);
    customPhotoUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      hasCustomPhoto = true;
      $("btn-clear-photo").hidden = false;
      studio.setCustomImage(img);
      renderStudioControls();
      showToast(ui().photoLoadedToast);
    };
    img.src = customPhotoUrl;
  }

  function clearCustomPhoto() {
    if (customPhotoUrl) {
      URL.revokeObjectURL(customPhotoUrl);
      customPhotoUrl = null;
    }
    hasCustomPhoto = false;
    $("btn-clear-photo").hidden = true;
    $("custom-photo-file").value = "";
    studio.setCustomImage(null);
    renderStudioControls();
    showToast(ui().photoClearedToast);
  }

  // ==================== TRANSLATION (KO / JA / ZH -> EN) ====================
  const FALLBACK_DICT = [
    ["폭우", "heavy torrential rain"], ["빗줄기", "pouring rain"], ["함박눈", "heavy falling snow"],
    ["눈보라", "swirling blizzard"], ["안개", "dense fog"], ["강풍", "strong gusting wind"],
    ["번개", "flashes of lightning"], ["불티", "glowing embers"], ["연기", "billowing smoke"],
    ["비 오는", "rainy"], ["서울", "Seoul"], ["네온", "neon-lit"], ["골목", "alley"],
    ["카페", "minimalist cafe"], ["커피", "artisan coffee"], ["밤", "at night"],
    ["여성", "woman"], ["남성", "man"], ["향수병", "perfume bottle"],
    ["雨", "rainy"], ["雪", "snow"], ["風", "wind"], ["夜", "at night"],
    ["暴雨", "torrential rain"], ["大雪", "heavy snow"], ["浓雾", "dense fog"], ["霓虹", "neon-lit"]
  ];

  function fallbackTranslate(text) {
    const out = [];
    for (const [k, e] of FALLBACK_DICT) if (text.includes(k) && !out.includes(e)) out.push(e);
    return out.length ? `Cinematic scene featuring ${out.join(", ")}` : text;
  }

  function updateTranslateHint() {
    const status = $("translate-status");
    const val = $("scene-input").value.trim();
    if (isTranslating) return;
    if (HAS_NON_LATIN_RE.test(val)) {
      status.className = "translate-status warn";
      status.textContent = ui().hintNonEn;
    } else if (!status.classList.contains("ok")) {
      status.className = "translate-status";
      status.textContent = "";
    }
  }

  async function translateSceneToEnglish() {
    const inputEl = $("scene-input");
    const btn = $("btn-translate");
    const undoBtn = $("btn-undo-translate");
    const status = $("translate-status");
    const raw = inputEl.value.trim();
    if (!raw) { showToast(ui().toastNeedText); return; }
    if (!HAS_NON_LATIN_RE.test(raw)) { showToast(ui().toastAlreadyEn); return; }
    if (isTranslating) return;

    const srcLang = /[가-힣]/.test(raw) ? "ko" : /[\u3040-\u30ff]/.test(raw) ? "ja" : "zh-CN";

    isTranslating = true;
    btn.disabled = true;
    btn.textContent = ui().translatingBtn;
    status.className = "translate-status";
    status.textContent = ui().hintTranslating;

    let translated = "";
    let usedFallback = false;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(raw)}&langpair=${srcLang}|en`, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const cand = (data?.responseData?.translatedText || "").trim();
      if (!cand || /MYMEMORY WARNING/i.test(cand)) throw new Error("API limit");
      translated = cand.replace(/[.]+$/, "").trim();
    } catch {
      usedFallback = true;
      translated = fallbackTranslate(raw);
    } finally {
      isTranslating = false;
      btn.disabled = false;
      btn.textContent = ui().translateBtn;
    }

    lastSourceScene = raw;
    inputEl.value = translated;
    undoBtn.hidden = false;
    isManualPromptEdit = false;
    updateStudioPrompt();
    status.className = usedFallback ? "translate-status warn" : "translate-status ok";
    status.textContent = usedFallback ? ui().hintFallback : ui().hintTranslated;
    showToast(usedFallback ? ui().toastFallback : ui().toastTranslated);
  }

  // ==================== WEATHER / ATMOSPHERE FX CHIPS ====================
  function renderAtmospheres() {
    const list = I18N.ATMOSPHERES || [];
    $("atmos-chips").innerHTML = list
      .map((a) => {
        const lbl = a.labels[activeLang] || a.labels.ko;
        return `<button class="atmos-chip ${selectedAtmos.has(a.id) ? "is-active" : ""}" type="button" data-atmos="${escapeHtml(a.id)}">${escapeHtml(lbl)}</button>`;
      })
      .join("");

    $("btn-clear-atmos").hidden = selectedAtmos.size === 0;

    $("atmos-chips").querySelectorAll("[data-atmos]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.atmos;
        if (selectedAtmos.has(id)) selectedAtmos.delete(id);
        else selectedAtmos.add(id);
        if (studio) studio.setAtmospheres([...selectedAtmos]);
        isManualPromptEdit = false;
        renderAtmospheres();
        updateStudioPrompt();
      });
    });
  }

  // ==================== 3D STUDIO SYNC & SPLIT + UNIFIED PROMPTS ====================
  function updateWordCount() {
    const val = ($("prompt-output").value || "").trim();
    const words = val ? val.split(/\s+/).length : 0;
    const chars = val.length;
    $("prompt-word-count").textContent = ui().wordCount(words, chars);
  }

  function syncStudioSliders() {
    if (!studio) return;
    const st = studio.getState();
    const d = ui();

    // Speed
    const spd = Number(st.speed).toFixed(1);
    const spdIdx = st.speed <= 0.55 ? 0 : st.speed <= 0.8 ? 1 : st.speed >= 1.85 ? 4 : st.speed >= 1.35 ? 3 : 2;
    $("studio-speed").value = spd;
    $("speed-val").textContent = `${spd}x`;
    $("side-speed").value = spd;
    $("side-speed-val").textContent = `${spd}x (${d.speedTags[spdIdx]})`;
    $("side-speed-presets").querySelectorAll("[data-speed-set]").forEach((b) => {
      b.classList.toggle("is-active", Math.abs(Number(b.dataset.speedSet) - st.speed) < 0.08);
    });

    // Zoom (INTUITIVE ORDER: left = Wide/0.57x <-> right = Close-Up/1.82x; zoomFactor = 1 / dragZoomScale)
    const zoomFactor = 1 / (Number(st.dragZoomScale) || 1);
    const zIdx = zoomFactor < 0.82 ? 0 : zoomFactor > 1.24 ? 2 : 1; // [Wide, Medium, Close-Up]
    $("side-zoom").value = zoomFactor.toFixed(2);
    $("side-zoom-val").textContent = `${d.zoomTags[zIdx]} (${zoomFactor.toFixed(2)}x)`;
    $("side-zoom-presets").querySelectorAll("[data-zoom-factor]").forEach((b) => {
      b.classList.toggle("is-active", Math.abs(Number(b.dataset.zoomFactor) - zoomFactor) < 0.16);
    });

    // Lens
    const mm = Math.round(st.baseLensMm);
    const mmIdx = mm <= 20 ? 0 : mm <= 45 ? 1 : mm <= 95 ? 2 : 3;
    $("studio-lens").value = String(mm);
    $("lens-val").textContent = `${mm}mm`;
    $("side-lens").value = String(mm);
    $("side-lens-val").textContent = `${mm}mm (${d.lensTags[mmIdx]})`;
    $("side-lens-presets").querySelectorAll("[data-lens-set]").forEach((b) => {
      b.classList.toggle("is-active", Math.abs(Number(b.dataset.lensSet) - mm) <= 3);
    });
  }

  function updateStudioPrompt() {
    if (!studio) return;
    syncStudioSliders();
    const d = ui();
    const { move, parts } = studio.getPromptParts(activePromptStyle);
    $("studio-move-title").textContent = move.label;
    $("studio-move-en").textContent = move.en;
    $("studio-viewpoint").textContent = move.viewpoint;
    $("studio-viewpoint").title = move.viewpoint;

    const scene = $("scene-input").value.trim();
    const ensureSentence = (txt) => {
      const s = String(txt || "").trim();
      if (!s) return "";
      return /[.!?]$/.test(s) ? s : `${s}.`;
    };
    const cameraOnlyPrompt = parts.filter(Boolean).map(ensureSentence).join(" ");
    const atmosList = (I18N.ATMOSPHERES || []).filter((a) => selectedAtmos.has(a.id));
    const atmosPrompt = atmosList.length
      ? activePromptStyle === "concise"
        ? `${atmosList.map((a) => a.en).join(", ")}.`
        : activePromptStyle === "natural"
        ? `With ${atmosList.map((a) => a.en).join(", ")}.`
        : `Atmosphere & Environment: ${atmosList.map((a) => a.en).join(", ")}.`
      : "";
    const modelObj = activeModel === "Pure" ? null : MODELS.find((m) => m.id === activeModel);

    // 1. Standalone Camera Prompt Box
    $("prompt-camera").textContent = cameraOnlyPrompt;

    // 2. Standalone Weather / Atmosphere Prompt Box
    const atmosBox = $("prompt-atmos");
    if (atmosPrompt) {
      atmosBox.classList.remove("is-empty");
      atmosBox.textContent = atmosPrompt;
    } else {
      atmosBox.classList.add("is-empty");
      atmosBox.textContent = d.atmosEmptyHint;
    }

    // 3. Final Unified Prompt Box (Editable Textarea)
    const tags = [d.tagCamera];
    if (atmosList.length) tags.push(d.tagAtmos(atmosList.length));
    if (scene) tags.push(d.tagScene);
    if (modelObj) tags.push(d.tagModel(activeModel));
    $("merged-tags").innerHTML = tags.map((t) => `<span class="merged-tag">${escapeHtml(t)}</span>`).join("");

    if (!isManualPromptEdit) {
      const cleanScene = scene ? (/[.!?]$/.test(scene) ? scene : `${scene}.`) : "";
      const bridgeClause = includePrevisBridge
        ? "Use the attached reference photograph as the photorealistic live-action visual subject and strictly follow the exact camera movement and timing from the attached 3D previs video (never render 3D mannequins or gray grid)."
        : "";
      const aspectClauseMap = {
        "9:16": "Framed in 9:16 vertical mobile aspect ratio.",
        "2.39:1": "Framed in 2.39:1 anamorphic widescreen cinema aspect ratio.",
        "4:5": "Framed in 4:5 vertical portrait aspect ratio.",
        "1:1": "Framed in 1:1 square aspect ratio.",
      };
      const aspectClause = aspectClauseMap[activeVfAspect] || "";
      const assembled = [bridgeClause, cleanScene, cameraOnlyPrompt, aspectClause, atmosPrompt, modelObj?.suffix || ""].filter(Boolean).join(" ");
      $("prompt-output").value = assembled;
    }
    updateDirectorViewfinder();
    $("prompt-manual-badge").hidden = !isManualPromptEdit;
    $("btn-resync-prompt").hidden = !isManualPromptEdit;
    updateWordCount();
  }

  function renderStudioControls() {
    const st = studio.getState();
    const d = ui();

    const allGroups = [...new Set(Studio3D.MOVES.map((m) => m.group))];
    const q = ($("move-search")?.value || "").trim().toLowerCase();

    $("move-group-tabs").innerHTML = [
      `<button class="group-tab-chip ${activeMoveGroup === "all" ? "is-active" : ""}" type="button" data-mgroup="all">${escapeHtml(d.allGroup)} (${Studio3D.MOVES.length})</button>`,
      `<button class="group-tab-chip ${activeMoveGroup === "fav" ? "is-active" : ""}" type="button" data-mgroup="fav">${escapeHtml(d.favGroup)} (${favorites.size})</button>`,
      ...allGroups.map((g) => {
        const cnt = Studio3D.MOVES.filter((m) => m.group === g).length;
        const gLabel = I18N.tGroup(g, activeLang);
        return `<button class="group-tab-chip ${activeMoveGroup === g ? "is-active" : ""}" type="button" data-mgroup="${escapeHtml(g)}">${escapeHtml(gLabel)} (${cnt})</button>`;
      })
    ].join("");

    $("move-group-tabs").querySelectorAll("[data-mgroup]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeMoveGroup = btn.dataset.mgroup;
        renderStudioControls();
      });
    });

    const filteredMoves = Studio3D.MOVES.filter((m) => {
      const gOk =
        activeMoveGroup === "all" ? true :
        activeMoveGroup === "fav" ? favorites.has(m.id) :
        m.group === activeMoveGroup;
      if (!gOk) return false;
      if (!q) return true;
      const loc = I18N.tMove(m, activeLang);
      const grpLoc = I18N.tGroup(m.group, activeLang);
      return (
        loc.label.toLowerCase().includes(q) ||
        loc.viewpoint.toLowerCase().includes(q) ||
        m.label.toLowerCase().includes(q) ||
        m.en.toLowerCase().includes(q) ||
        m.group.toLowerCase().includes(q) ||
        grpLoc.toLowerCase().includes(q)
      );
    });

    if ($("move-count-badge")) $("move-count-badge").textContent = String(filteredMoves.length);

    const visibleGroups = [...new Set(filteredMoves.map((m) => m.group))];
    $("studio-move-groups").innerHTML = visibleGroups.length
      ? visibleGroups
          .map((grp) => {
            const items = filteredMoves.filter((m) => m.group === grp);
            const gLabel = I18N.tGroup(grp, activeLang);
            return `<div>
              <div class="move-group-title">${escapeHtml(gLabel)} (${items.length})</div>
              <div class="chip-grid">
                ${items
                  .map((m) => {
                    const loc = I18N.tMove(m, activeLang);
                    const isFav = favorites.has(m.id);
                    return `<div class="move-chip-row">
                      <button class="ctrl-chip ${st.moveId === m.id ? "is-active" : ""}" type="button" data-move="${escapeHtml(m.id)}">${escapeHtml(loc.label)}</button>
                      <button class="fav-star-btn ${isFav ? "is-fav" : ""}" type="button" data-fav="${escapeHtml(m.id)}" aria-label="Favorite">${isFav ? "★" : "☆"}</button>
                      <button class="seq-add-btn" type="button" data-seq-add="${escapeHtml(m.id)}" title="롱테이크 순서에 추가" aria-label="롱테이크 추가">+</button>
                    </div>`;
                  })
                  .join("")}
              </div>
            </div>`;
          })
          .join("")
      : `<div style="padding:14px;text-align:center;color:var(--muted);font-size:12.5px;">${escapeHtml(activeMoveGroup === "fav" ? d.noFavs : d.noMatch)}</div>`;

    $("studio-move-groups").querySelectorAll("[data-move]").forEach((btn) => {
      btn.addEventListener("click", () => {
        isManualPromptEdit = false;
        studio.setMove(btn.dataset.move);
        renderStudioControls();
      });
    });

    $("studio-move-groups").querySelectorAll("[data-fav]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = btn.dataset.fav;
        if (favorites.has(id)) favorites.delete(id);
        else favorites.add(id);
        saveFavorites(favorites);
        renderStudioControls();
      });
    });

    $("studio-move-groups").querySelectorAll("[data-seq-add]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (!studio?.addToSequence) return;
        const curSeq = studio.getState().sequence || [];
        const maxSeq = studio.MAX_SEQUENCE || 8;
        if (curSeq.length >= maxSeq) {
          showToast(`롱테이크는 최대 ${maxSeq}단계까지 조합할 수 있습니다`);
          return;
        }
        const nextSeq = studio.addToSequence(btn.dataset.seqAdd);
        isManualPromptEdit = false;
        renderLongtakeBar();
        renderStudioControls();
        updateStudioPrompt();
        if (nextSeq.length >= 2) {
          const durSel = $("previs-duration");
          if (durSel && durSel.value === "5" && nextSeq.length >= 3) durSel.value = "8";
          showToast(`롱테이크 ${nextSeq.length}단계 연속 무빙 적용됨`);
        }
      });
    });

    renderLongtakeBar();

    // Subjects (3 built-in + Custom Photo if loaded)
    const subjLabels = { human: d.subjHuman, product: d.subjProduct, sphere: d.subjSphere, custom: d.subjCustom };
    const subjList = hasCustomPhoto ? [...Studio3D.SUBJECTS, { id: "custom", label: d.subjCustom }] : Studio3D.SUBJECTS;
    $("studio-subjects").innerHTML = subjList
      .map((s) => `<button class="${st.subjectId === s.id ? "is-active" : ""}" type="button" data-subj="${escapeHtml(s.id)}">${escapeHtml(subjLabels[s.id] || s.label)}</button>`)
      .join("");
    $("studio-subjects").querySelectorAll("[data-subj]").forEach((btn) => {
      btn.addEventListener("click", () => {
        studio.setSubject(btn.dataset.subj);
        renderStudioControls();
      });
    });

    // Show mannequin quick pose pills + 20-pose grouped selector when 3D Mannequin subject is active
    const poseStrip = $("pose-strip-group");
    if (poseStrip) {
      poseStrip.hidden = st.subjectId !== "human";
      const curMotion = st.motionId || "none";
      const motionStrip = $("motion-strip-group");
      if (motionStrip) {
        motionStrip.hidden = st.subjectId !== "human";
        $("studio-motions")?.querySelectorAll("[data-motion]").forEach((b) => {
          const match = b.dataset.motion === curMotion;
          b.classList.toggle("is-active", match);
          b.setAttribute("aria-pressed", String(match));
        });
      }
      const curPose = st.poseId || "neutral";
      $("studio-poses").querySelectorAll("[data-pose]").forEach((b) => {
        b.classList.toggle("is-active", curMotion === "none" && b.dataset.pose === curPose);
      });
      const selEl = $("studio-pose-select");
      if (selEl && selEl.dataset.readyLang !== activeLang && Studio3D.POSES) {
        selEl.dataset.readyLang = activeLang;
        const groups = [...new Set(Studio3D.POSES.map((p) => p.group))];
        selEl.innerHTML = groups.map((grp) => {
          const grpLabel = I18N.tPoseGroup ? I18N.tPoseGroup(grp, activeLang) : grp;
          const opts = Studio3D.POSES
            .filter((p) => p.group === grp)
            .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(I18N.tPose ? I18N.tPose(p, activeLang) : p.label)}</option>`)
            .join("");
          return `<optgroup label="${escapeHtml(grpLabel)} (${Studio3D.POSES.filter((p) => p.group === grp).length})">${opts}</optgroup>`;
        }).join("");
      }
      if (selEl) selEl.value = curPose;
    }
  }

  function renderModels() {
    const allModels = [{ id: "Pure", label: ui().modelPure }, ...MODELS.map((m) => ({ id: m.id, label: m.id }))];
    $("model-pills").innerHTML = allModels
      .map((m) => `<button class="model-pill ${m.id === activeModel ? "is-active" : ""}" type="button" data-model="${escapeHtml(m.id)}">${escapeHtml(m.label)}</button>`)
      .join("");
    $("model-pills").querySelectorAll("[data-model]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeModel = btn.dataset.model;
        isManualPromptEdit = false;
        renderModels();
        updateStudioPrompt();
      });
    });
  }

  // ==================== APPLY LANGUAGE ====================
  function applyLanguage(lang, syncUrl = false) {
    if (!I18N.SUPPORTED_LANGS.includes(lang)) lang = "ko";
    activeLang = lang;
    translateExportTools();
    try { localStorage.setItem("cineprompt.lang", lang); } catch {}
    if (syncUrl) {
      try {
        const u = new URL(window.location.href);
        if (lang === "ko") u.searchParams.delete("lang");
        else u.searchParams.set("lang", lang);
        window.history.replaceState(null, "", `${u.pathname}${u.search}${u.hash}`);
      } catch {}
    }
    document.documentElement.lang = I18N.HTML_LANG[lang] || lang;

    const d = ui();
    document.title = d.pageTitle;

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.dataset.i18n;
      if (typeof d[key] === "string") el.textContent = d[key];
    });

    $("scene-input").placeholder = d.scenePlaceholder;
    $("move-search").placeholder = d.searchPlaceholder;
    if ($("preset-name-input") && d.presetNamePlaceholder) {
      $("preset-name-input").placeholder = d.presetNamePlaceholder;
    }
    if (Array.isArray(d.qtagValues)) {
      $("move-quick-tags")?.querySelectorAll(".move-qtag").forEach((b, idx) => {
        if (d.qtagValues[idx]) b.dataset.qtag = d.qtagValues[idx];
      });
    }
    const camFooterNav = $("camera-footer-nav");
    if (camFooterNav && Array.isArray(d.footerLinks)) {
      const q = lang === "ko" ? "" : `?lang=${lang}`;
      camFooterNav.querySelectorAll("a").forEach((a, idx) => {
        if (d.footerLinks[idx]) a.textContent = d.footerLinks[idx];
        const rawHref = (a.getAttribute("href") || "").split("?")[0];
        if (rawHref === "/" || /^\/(en|ja|zh)$/.test(rawHref)) {
          a.setAttribute("href", lang === "ko" ? "/" : `/${lang}`);
        } else if (rawHref.endsWith("/")) {
          a.setAttribute("href", `${rawHref}${q}`);
        }
      });
    }

    $("lang-pills").querySelectorAll("[data-lang]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.lang === lang);
    });
    const backLink = document.querySelector('.brand[data-i18n="backStudio"]');
    if (backLink) backLink.setAttribute("href", lang === "ko" ? "/" : `/${lang}`);

    if (studio) {
      const playing = studio.getState().playing;
      $("studio-play-btn").textContent = playing ? d.playOn : d.playOff;
      syncPlayButtons(playing);
      studio.setLang(lang);
    }

    updateThemeButton();
    renderAtmospheres();
    renderModels();
    renderDualCamBar();
    renderUserPresets();
    renderStageBuilder();
    renderStudioControls();
    updateOutputModeLabels();
    updateStudioPrompt();
    updateTranslateHint();
  }

  // ==================== EVENT BINDINGS ====================
  $("lang-pills").querySelectorAll("[data-lang]").forEach((btn) => {
    btn.addEventListener("click", () => applyLanguage(btn.dataset.lang, true));
  });

  $("theme-toggle-btn").addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    setTheme(next);
  });

  window.addEventListener("storage", (e) => {
    if (e.key === "ai-photo-upscale.theme" && e.newValue) setTheme(e.newValue);
  });
  window.addEventListener("message", (e) => {
    if (e.origin && e.origin !== window.location.origin) return;
    const msg = e.data;
    if (!msg || typeof msg !== "object") return;
    if ((msg.type === "theme" || msg.type === "set-theme") && (msg.theme === "light" || msg.theme === "dark")) setTheme(msg.theme);
    if (msg.type === "lang" && I18N.SUPPORTED_LANGS.includes(msg.lang)) applyLanguage(msg.lang);
    if (msg.type === "load-ref-image" && typeof msg.dataUrl === "string") {
      loadCustomPhotoDataUrl(msg.dataUrl, "업스케일 결과 이미지를 2D 레퍼런스로 적용했습니다");
    }
  });

  if (document.documentElement.dataset.embed === "1" && window.parent !== window) {
    let lastSentHeight = 0;
    const postCameraHeight = () => {
      const mainEl = document.querySelector("main") || document.body;
      const rect = mainEl.getBoundingClientRect();
      const h = Math.min(10000, Math.max(760, Math.ceil(rect.height + 32)));
      if (Math.abs(h - lastSentHeight) < 4) return;
      lastSentHeight = h;
      window.parent.postMessage({ type: "camera-height", height: h }, window.location.origin);
    };
    if (typeof ResizeObserver !== "undefined") {
      new ResizeObserver(postCameraHeight).observe(document.querySelector("main") || document.body);
    }
    window.addEventListener("load", postCameraHeight);
    setTimeout(postCameraHeight, 150);
    setTimeout(postCameraHeight, 600);
  }

  let selectedTimingIdx = 0;
  let isTimelineResizing = false;
  let hasManualPrevisDuration = false;
  let includePrevisBridge = false;

  const getTimelinePxPerSec = () => (window.innerWidth <= 760 ? 46 : 54);

  function renderLongtakeTimeline(st) {
    const wrap = $("longtake-timeline-wrap");
    const scrollEl = $("tl-scroll");
    const canvasEl = $("tl-canvas");
    const blocksEl = $("tl-blocks");
    const rulerMarksEl = $("tl-ruler-marks");
    const readoutEl = $("seq-time-readout");
    const playheadEl = $("tl-playhead");
    const targetEl = $("tl-timing-target");
    const durValEl = $("tl-cut-dur-val");
    const transValEl = $("tl-cut-trans-val");
    const transGroup = $("tl-trans-group");
    if (!wrap || !blocksEl) return;

    const seq = st.sequence || [];
    wrap.hidden = seq.length === 0;

    // Sync timeline duration preset option in #previs-duration
    const tlOption = $("previs-dur-timeline");
    const durSel = $("previs-duration");
    const totalDur = Math.max(0.8, Number(st.seqTotalDuration) || seq.reduce((acc, s) => acc + (Number(s.duration) || 3), 0) || 3);
    if (tlOption && durSel) {
      tlOption.hidden = seq.length < 2;
      const d = ui();
      tlOption.textContent = typeof d.durTimeline === "function"
        ? d.durTimeline(totalDur.toFixed(1))
        : (totalDur > 24 ? `타임라인 길이 (${totalDur.toFixed(1)}초 → 24초 MP4 상한)` : `타임라인 길이 (${totalDur.toFixed(1)}초)`);
      if (seq.length >= 2 && !hasManualPrevisDuration) {
        durSel.value = "timeline";
      } else if (seq.length < 2 && durSel.value === "timeline") {
        durSel.value = "5";
      }
    }

    if (!seq.length) return;

    const pxPerSec = getTimelinePxPerSec();
    const minTrackW = scrollEl ? Math.max(280, scrollEl.clientWidth - 2) : 640;
    const desiredSecs = Math.max(12, Math.ceil(totalDur + 2));
    const canvasW = Math.max(minTrackW, Math.round(desiredSecs * pxPerSec));
    if (canvasEl) {
      canvasEl.style.width = `${canvasW}px`;
      canvasEl.style.setProperty("--px-sec", `${pxPerSec}px`);
    }

    if (st.editingSeqIndex >= 0 && st.editingSeqIndex < seq.length) {
      selectedTimingIdx = st.editingSeqIndex;
    } else if (selectedTimingIdx >= seq.length) {
      selectedTimingIdx = seq.length - 1;
    }

    const curTime = Math.max(0, Math.min(totalDur, Number(st.seqCurrentTime) || 0));
    if (readoutEl) readoutEl.textContent = `${curTime.toFixed(1)}s / ${totalDur.toFixed(1)}s`;
    if (playheadEl) playheadEl.style.left = `${(curTime * pxPerSec).toFixed(1)}px`;

    const selStep = seq[selectedTimingIdx] || seq[0];
    const selDur = Number(selStep?.duration) || 3.0;
    const selTrans = Number(selStep?.transition ?? 0.6);
    if (targetEl) targetEl.textContent = `${selectedTimingIdx + 1}번 컷 타이밍`;
    if (durValEl) durValEl.textContent = `${selDur.toFixed(1)}s`;
    if (transValEl) transValEl.textContent = `${selTrans.toFixed(1)}s`;
    if (transGroup) transGroup.hidden = seq.length < 2;

    if (rulerMarksEl) {
      const maxSecTick = Math.floor(canvasW / pxPerSec);
      const ticks = [];
      for (let s = 0; s <= maxSecTick; s += 2) {
        if (Math.abs(s - totalDur) * pxPerSec >= 44) {
          ticks.push(`<span class="tl-tick" style="left:${(s * pxPerSec).toFixed(1)}px">${s}s</span>`);
        }
      }
      ticks.push(`<span class="tl-tick tl-tick-end" style="left:${(totalDur * pxPerSec).toFixed(1)}px">총 ${totalDur.toFixed(1)}s</span>`);
      rulerMarksEl.innerHTML = ticks.join("");
    }

    const tlSignature = seq.map((s) => s.moveId).join("|");
    if (isTimelineResizing || (blocksEl.dataset.tlSig === tlSignature && blocksEl.querySelectorAll(".tl-block").length === seq.length)) {
      let accStart = 0;
      blocksEl.querySelectorAll(".tl-block").forEach((blk, idx) => {
        const step = seq[idx];
        if (!step) return;
        const dur = Number(step.duration) || 3.0;
        const trans = Number(step.transition ?? 0.6);
        const startT = accStart;
        accStart += dur;
        blk.style.width = `${(dur * pxPerSec).toFixed(1)}px`;
        blk.classList.toggle("is-selected", idx === selectedTimingIdx);
        blk.classList.toggle("is-active-play", st.editingSeqIndex < 0 && seq.length >= 2 && idx === st.activeSeqIndex);
        const durEl = blk.querySelector(".tl-block-dur");
        if (durEl) durEl.textContent = `${dur.toFixed(1)}s`;
        const subEl = blk.querySelector(".tl-block-sub");
        if (subEl) {
          subEl.textContent = `${startT.toFixed(1)}-${accStart.toFixed(1)}s`;
        }
      });
      return;
    }

    blocksEl.dataset.tlSig = tlSignature;
    let cursor = 0;
    blocksEl.innerHTML = seq
      .map((step, idx) => {
        const mv = Studio3D.MOVES.find((m) => m.id === step.moveId);
        const loc = mv ? I18N.tMove(mv, activeLang) : { label: step.moveId };
        const shortName = loc.label.replace(/\s*\([^)]*\)\s*/g, "").trim() || loc.label;
        const dur = Number(step.duration) || 3.0;
        const trans = Number(step.transition ?? 0.6);
        const startT = cursor;
        cursor += dur;
        const wPx = (dur * pxPerSec).toFixed(1);
        const selCls = idx === selectedTimingIdx ? "is-selected" : "";
        const playCls = (st.editingSeqIndex < 0 && seq.length >= 2 && idx === st.activeSeqIndex) ? "is-active-play" : "";
        return `<div class="tl-block ${selCls} ${playCls}" data-tl-idx="${idx}" data-cut-color="${idx % 8}" style="width:${wPx}px">
          <div class="tl-block-top"><span class="tl-block-name">${idx + 1}. ${escapeHtml(shortName)}</span><span class="tl-block-dur">${dur.toFixed(1)}s</span></div>
          <div class="tl-block-sub">${startT.toFixed(1)}-${cursor.toFixed(1)}s</div>
          <div class="tl-resize-handle" data-tl-resize="${idx}" title="드래그해서 ${idx + 1}번 컷 길이 늘이기/줄이기"></div>
        </div>`;
      })
      .join("");

    blocksEl.querySelectorAll(".tl-block").forEach((blk) => {
      blk.addEventListener("click", (e) => {
        if (e.target.closest("[data-tl-resize]")) return;
        const idx = Number(blk.dataset.tlIdx);
        selectedTimingIdx = idx;
        studio.focusSequenceStep(idx);
        renderLongtakeBar();
        renderStudioControls();
        updateStudioPrompt();
      });
    });

    blocksEl.querySelectorAll("[data-tl-resize]").forEach((handle) => {
      handle.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        e.preventDefault();
        const idx = Number(handle.dataset.tlResize);
        selectedTimingIdx = idx;
        const curSt = studio.getState();
        const step = curSt.sequence[idx];
        if (!step) return;
        const pxRate = getTimelinePxPerSec();
        const startX = e.clientX;
        const startDur = Number(step.duration) || 3.0;
        const blkEl = handle.closest(".tl-block");
        isTimelineResizing = true;
        if (blkEl) blkEl.classList.add("is-resizing");
        try { handle.setPointerCapture(e.pointerId); } catch {}

        const onMove = (ev) => {
          const deltaSec = (ev.clientX - startX) / pxRate;
          const nextDur = Math.max(0.8, Math.min(10.0, Math.round((startDur + deltaSec) * 10) / 10));
          isManualPromptEdit = false;
          studio.setSequenceStepTiming(idx, { duration: nextDur });
        };
        const onUp = (ev) => {
          isTimelineResizing = false;
          if (blkEl) blkEl.classList.remove("is-resizing");
          try { handle.releasePointerCapture(ev.pointerId); } catch {}
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          window.removeEventListener("pointercancel", onUp);
          renderLongtakeBar();
          updateStudioPrompt();
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
      });
    });
  }

  function renderLongtakeBar() {
    if (!studio) return;
    const trackEl = $("longtake-track");
    const badgeEl = $("longtake-badge");
    const clearBtn = $("btn-seq-clear");
    const playAllBtn = $("btn-seq-playall");
    const angleBar = $("longtake-angle-bar");
    const editLabel = $("seq-edit-label");
    if (!trackEl) return;

    const st = studio.getState();
    const seq = st.sequence || [];
    const editIdx = typeof st.editingSeqIndex === "number" ? st.editingSeqIndex : -1;
    const isPreviewingSingle = Boolean(st.previewSingleMove && seq.length > 0);
    if (clearBtn) clearBtn.hidden = seq.length === 0;
    if (playAllBtn) playAllBtn.hidden = !((editIdx >= 0 || isPreviewingSingle) && seq.length >= 2);
    if (angleBar) angleBar.hidden = seq.length === 0;

    renderLongtakeTimeline(st);

    if (badgeEl) {
      const d = ui();
      const totalTxt = (st.seqTotalDuration || 0).toFixed(1);
      badgeEl.textContent = isPreviewingSingle
        ? (typeof d.longtakePreviewBadge === "function" ? d.longtakePreviewBadge(seq.length) : `기법 미리보기 · (${seq.length}컷 대기)`)
        : editIdx >= 0 && seq[editIdx]
        ? (typeof d.longtakeEditBadge === "function" ? d.longtakeEditBadge(editIdx + 1, (Number(seq[editIdx].duration) || 3).toFixed(1)) : `${editIdx + 1}번 컷 편집 · ${(Number(seq[editIdx].duration) || 3).toFixed(1)}s`)
        : seq.length >= 2 ? (typeof d.longtakeMulti === "function" ? d.longtakeMulti(seq.length, totalTxt) : `${seq.length}단계 · 총 ${totalTxt}초`)
        : seq.length === 1 ? (d.longtakeWait1 || "1단계 대기")
        : (d.longtakeSingle || "단독 모드");
      badgeEl.classList.toggle("is-multi", !isPreviewingSingle && (seq.length >= 2 || editIdx >= 0));
    }

    if (!seq.length) {
      trackEl.innerHTML = `<span class="longtake-empty">${ui().longtakeEmptyHtml || "오른쪽 기법의 <strong>+</strong> 버튼이나 <strong>+ 현재 기법 담기</strong>로 2~8개 무빙을 순서대로 이어붙여 보세요"}</span>`;
      return;
    }

    const fmtTag = (step) => {
      const info = studio.describeAngleOffset?.(step.yaw, step.pitch, step.zoomScale);
      const ang = info ? info.shortTag : "정면";
      const dur = `${(Number(step.duration) || 3.0).toFixed(1)}s`;
      return `${ang} · ${dur}`;
    };

    const targetStep = editIdx >= 0 && seq[editIdx] ? seq[editIdx] : (seq[st.activeSeqIndex] || seq[0]);
    if (editLabel && targetStep) {
      if (isPreviewingSingle) {
        editLabel.textContent = "선택한 기법 미리보기 중 · 마음에 들면 '+ 현재 기법 담기' 또는 기법의 '+' 클릭";
        editLabel.classList.add("is-focused");
      } else if (editIdx >= 0) {
        editLabel.textContent = `${editIdx + 1}번 컷 각도 편집 중 (${fmtTag(targetStep)}) · 화면 드래그/줌 또는 프리셋 선택`;
        editLabel.classList.add("is-focused");
      } else if (seq.length >= 2) {
        editLabel.textContent = "▶ 전체 연속 재생 중 · 각 컷이나 타임라인을 클릭하면 컷별 각도·길이를 조절합니다";
        editLabel.classList.remove("is-focused");
      } else {
        editLabel.textContent = `1번 컷 각도 (${fmtTag(targetStep)}) · 기법의 + 버튼으로 다음 컷 추가`;
        editLabel.classList.add("is-focused");
      }
    }

    $("seq-angle-presets")?.querySelectorAll("[data-yaw]").forEach((btn) => {
      if (!targetStep || editIdx < 0) {
        btn.classList.remove("is-active");
        return;
      }
      const py = Number(btn.dataset.yaw);
      const pp = Number(btn.dataset.pitch);
      const pz = Number(btn.dataset.zoom);
      const match = Math.abs((targetStep.yaw || 0) - py) < 0.08
        && Math.abs((targetStep.pitch || 0) - pp) < 0.08
        && Math.abs((targetStep.zoomScale || 1) - pz) < 0.08;
      btn.classList.toggle("is-active", match);
    });

    const seqSignature = seq.map((s) => s.moveId).join("|");
    if (isTimelineResizing || (trackEl.dataset.seqSig === seqSignature && trackEl.querySelectorAll(".seq-step-chip").length === seq.length)) {
      trackEl.querySelectorAll(".seq-step-chip").forEach((chip, idx) => {
        const step = seq[idx];
        chip.classList.toggle("is-editing", idx === editIdx);
        chip.classList.toggle("is-playing", editIdx < 0 && seq.length >= 2 && idx === st.activeSeqIndex);
        const angleBadge = chip.querySelector(".seq-step-angle");
        if (angleBadge && step) angleBadge.textContent = fmtTag(step);
      });
      return;
    }

    trackEl.dataset.seqSig = seqSignature;
    trackEl.innerHTML = seq
      .map((step, idx) => {
        const mv = Studio3D.MOVES.find((m) => m.id === step.moveId);
        const loc = mv ? I18N.tMove(mv, activeLang) : { label: step.moveId };
        const isEditing = idx === editIdx;
        const isPlaying = editIdx < 0 && seq.length >= 2 && idx === st.activeSeqIndex;
        const cls = isEditing ? "is-editing" : (isPlaying ? "is-playing" : "");
        const tag = fmtTag(step);
        const arrow = idx < seq.length - 1 ? `<span class="seq-arrow">→</span>` : "";
        return `<span class="seq-step-chip ${cls}" data-seq-idx="${idx}" title="클릭해서 ${idx + 1}번 컷 각도 편집"><span class="seq-step-num">${idx + 1}</span><span>${escapeHtml(loc.label)}</span><span class="seq-step-angle">${escapeHtml(tag)}</span><button type="button" class="seq-step-del" data-seq-del="${idx}" aria-label="단계 삭제">×</button></span>${arrow}`;
      })
      .join("");

    trackEl.querySelectorAll("[data-seq-idx]").forEach((chip) => {
      chip.addEventListener("click", (e) => {
        if (e.target.closest("[data-seq-del]")) return;
        const idx = Number(chip.dataset.seqIdx);
        const curSt = studio.getState();
        const curSeq = curSt.sequence || [];
        const nextIdx = (curSt.editingSeqIndex === idx && curSeq.length >= 2) ? -1 : idx;
        studio.focusSequenceStep(nextIdx);
        renderLongtakeBar();
        renderStudioControls();
        updateStudioPrompt();
      });
    });

    trackEl.querySelectorAll("[data-seq-del]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        studio.removeFromSequence(Number(btn.dataset.seqDel));
        isManualPromptEdit = false;
        renderLongtakeBar();
        renderStudioControls();
        updateStudioPrompt();
      });
    });
  }

  $("btn-seq-playall")?.addEventListener("click", () => {
    if (!studio?.focusSequenceStep) return;
    studio.focusSequenceStep(-1);
    studio.setPlaying?.(true);
    userManualPaused = false;
    autoPausedForEdit = false;
    renderLongtakeBar();
    updateStudioPrompt();
    showToast("롱테이크 처음부터 1회 재생");
  });

  $("seq-angle-presets")?.querySelectorAll("[data-yaw]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!studio?.setSequenceStepAngle) return;
      const st = studio.getState();
      if (!st.sequence.length) return;
      const targetIdx = st.editingSeqIndex >= 0
        ? st.editingSeqIndex
        : Math.max(0, Math.min(st.sequence.length - 1, st.activeSeqIndex || 0));
      studio.setSequenceStepAngle(targetIdx, {
        yaw: Number(btn.dataset.yaw),
        pitch: Number(btn.dataset.pitch),
        zoomScale: Number(btn.dataset.zoom),
      });
      isManualPromptEdit = false;
      renderLongtakeBar();
      updateStudioPrompt();
    });
  });

  $("btn-seq-add-current")?.addEventListener("click", () => {
    if (!studio?.addToSequence) return;
    const st = studio.getState();
    const maxSeq = studio.MAX_SEQUENCE || 8;
    if ((st.sequence || []).length >= maxSeq) {
      showToast(`롱테이크는 최대 ${maxSeq}단계까지 조합할 수 있습니다`);
      return;
    }
    const nextSeq = studio.addToSequence(st.moveId);
    isManualPromptEdit = false;
    renderLongtakeBar();
    renderStudioControls();
    updateStudioPrompt();
    showToast(nextSeq.length >= 2 ? `롱테이크 ${nextSeq.length}단계 적용 · 컷 클릭 시 각도 개별 편집` : "1단계 담김 · 다음 기법의 + 버튼을 눌러보세요");
  });

  $("btn-seq-clear")?.addEventListener("click", () => {
    if (!studio?.clearSequence) return;
    studio.clearSequence();
    isManualPromptEdit = false;
    renderLongtakeBar();
    renderStudioControls();
    updateStudioPrompt();
    showToast("카메라 컷을 비워 단독 모드로 복귀했습니다");
  });

  $("btn-scene-reset-all")?.addEventListener("click", () => {
    if (!studio?.resetAllScene) return;
    studio.resetAllScene();
    selectedAtmos.clear();
    activeScenePreset = "solo";
    hasManualPrevisDuration = false;
    userManualPaused = false;
    autoPausedForEdit = false;
    isManualPromptEdit = false;
    renderAtmospheres();
    renderStageBuilder();
    renderLongtakeBar();
    renderDualCamBar();
    renderStudioControls();
    updateStudioPrompt();
    showToast("롱테이크·소품·날씨·각도를 기본 상태로 초기화했습니다");
  });

  $("tl-fit-group")?.querySelectorAll("[data-seq-fit]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!studio?.fitSequenceToDuration) return;
      const target = Number(btn.dataset.seqFit) || 8;
      const nextTotal = studio.fitSequenceToDuration(target);
      hasManualPrevisDuration = false;
      isManualPromptEdit = false;
      renderLongtakeBar();
      updateStudioPrompt();
      showToast(`전체 타임라인을 ${nextTotal.toFixed(1)}초에 자동 맞춤했습니다`);
    });
  });

  function camMsg(ko, en, ja, zh) {
    if (activeLang === "en") return en;
    if (activeLang === "ja") return ja;
    if (activeLang === "zh") return zh;
    return ko;
  }

  $("btn-previs-bridge")?.addEventListener("click", (e) => {
    includePrevisBridge = !includePrevisBridge;
    const btn = e.currentTarget;
    btn.classList.toggle("is-active", includePrevisBridge);
    btn.setAttribute("aria-pressed", String(includePrevisBridge));
    isManualPromptEdit = false;
    updateStudioPrompt();
    showToast(
      includePrevisBridge
        ? camMsg(
            "프리비즈 MP4 실사 연동 문구를 프롬프트에 포함했습니다",
            "Included Previs MP4 reference bridge in the prompt",
            "プレビズMP4連動文言をプロンプトに追加しました",
            "已在提示词中加入预演 MP4 参考联动说明",
          )
        : camMsg(
            "프리비즈 연동 문구를 해제했습니다",
            "Removed Previs reference bridge from prompt",
            "プレビズ連動文言を解除しました",
            "已取消预演参考联动说明",
          ),
    );
  });

  $("btn-copy-quick-prompt")?.addEventListener("click", (e) => {
    trackCameraEvent("camera_prompt_copy", { target: "quick" });
    const resetLabel = e.currentTarget.textContent || ui().copyBtn || "Copy Prompt";
    copyText($("prompt-output").value, ui().copyToast, e.currentTarget, resetLabel);
  });

  $("move-quick-tags")?.querySelectorAll("[data-qtag]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const searchEl = $("move-search");
      if (!searchEl) return;
      const tag = btn.dataset.qtag || "";
      const nextVal = searchEl.value.trim() === tag ? "" : tag;
      searchEl.value = nextVal;
      $("move-quick-tags").querySelectorAll("[data-qtag]").forEach((b) => {
        b.classList.toggle("is-active", Boolean(nextVal) && b.dataset.qtag === nextVal);
      });
      renderStudioControls();
    });
  });

  window.addEventListener("cineprompt-seq-step", (ev) => {
    if (!studio) return;
    const st = studio.getState();
    if (st.editingSeqIndex >= 0) return;
    const idx = Number(ev.detail?.index ?? 0);
    document.querySelectorAll(".seq-step-chip").forEach((el) => {
      el.classList.toggle("is-playing", Number(el.dataset.seqIdx) === idx);
    });
    document.querySelectorAll(".tl-block").forEach((el) => {
      el.classList.toggle("is-active-play", Number(el.dataset.tlIdx) === idx);
    });
  });

  window.addEventListener("cineprompt-playhead", (ev) => {
    const playheadEl = $("tl-playhead");
    const readoutEl = $("seq-time-readout");
    if (!playheadEl && !readoutEl) return;
    const total = Math.max(0.8, Number(ev.detail?.total) || 3);
    const time = Math.max(0, Math.min(total, Number(ev.detail?.time) || 0));
    if (playheadEl) playheadEl.style.left = `${(time * getTimelinePxPerSec()).toFixed(1)}px`;
    if (readoutEl) readoutEl.textContent = `${time.toFixed(1)}s / ${total.toFixed(1)}s`;
  });

  // Timeline ruler click/drag scrubbing
  const tlRuler = $("tl-ruler");
  if (tlRuler) {
    const scrubTo = (clientX) => {
      if (!studio?.seekSequenceTime) return;
      const st = studio.getState();
      if (!st.sequence.length) return;
      const rect = tlRuler.getBoundingClientRect();
      const targetSec = Math.max(0, Math.min(st.seqTotalDuration || 3, (clientX - rect.left) / getTimelinePxPerSec()));
      studio.seekSequenceTime(targetSec);
    };
    tlRuler.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      scrubTo(e.clientX);
      try { tlRuler.setPointerCapture(e.pointerId); } catch {}
      const onMove = (ev) => scrubTo(ev.clientX);
      const onUp = (ev) => {
        try { tlRuler.releasePointerCapture(ev.pointerId); } catch {}
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    });
  }

  // Per-cut timing +/- buttons
  const adjustTiming = (deltaDur, deltaTrans) => {
    if (!studio?.setSequenceStepTiming) return;
    const st = studio.getState();
    const seq = st.sequence || [];
    if (!seq.length) return;
    const idx = st.editingSeqIndex >= 0 ? st.editingSeqIndex : Math.max(0, Math.min(seq.length - 1, selectedTimingIdx));
    const step = seq[idx];
    if (!step) return;
    isManualPromptEdit = false;
    studio.setSequenceStepTiming(idx, {
      duration: deltaDur ? (Number(step.duration) || 3.0) + deltaDur : undefined,
      transition: deltaTrans ? (Number(step.transition ?? 0.6)) + deltaTrans : undefined,
    });
    renderLongtakeBar();
    updateStudioPrompt();
  };
  $("btn-cut-dur-minus")?.addEventListener("click", () => adjustTiming(-0.5, 0));
  $("btn-cut-dur-plus")?.addEventListener("click", () => adjustTiming(0.5, 0));
  $("previs-duration")?.addEventListener("change", () => {
    hasManualPrevisDuration = $("previs-duration").value !== "timeline";
  });

  // 3D Pre-vis Video Export (clean WebGL + optional Weather FX, zero HUD/minimap)
  const previsBtn = $("btn-export-previs");
  previsBtn?.addEventListener("click", async () => {
    if (!studio?.exportPrevisVideo || previsBtn.disabled) return;
    const aspect = $("previs-aspect")?.value || "16:9";
    const rawDurVal = $("previs-duration")?.value || "5";
    trackCameraEvent("camera_previs_export", { aspect, duration: rawDurVal });
    const durationSec = rawDurVal === "timeline" ? "timeline" : (Number(rawDurVal) || 5);
    const origText = previsBtn.textContent;
    const d = ui();
    previsBtn.disabled = true;
    previsBtn.textContent = typeof d.renderingPct === "function" ? d.renderingPct(0) : "렌더링 중 0%";
    try {
      const result = await studio.exportPrevisVideo({
        aspect,
        durationSec,
        onProgress: (pct) => {
          previsBtn.textContent = typeof d.renderingPct === "function" ? d.renderingPct(pct) : `렌더링 중 ${pct}%`;
        },
      });
      if (!result) return;
      previsBtn.dataset.lastExport = `${result.ext.toUpperCase()} ${result.sizeKb}KB ${result.frames}f`;
      window.__lastCameraVideoExport = { size: result.blob.size, type: result.blob.type, filename: result.filename, frames: result.frames };
      const url = URL.createObjectURL(result.blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = result.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2500);
      showToast(typeof d.previsSavedToast === "function" ? d.previsSavedToast(result.ext.toUpperCase(), result.sizeKb) : `3D 프리비즈 영상 저장 완료 (${result.ext.toUpperCase()} · ${result.sizeKb}KB)`);
    } catch (err) {
      showToast(err?.message || "영상 저장에 실패했습니다");
    } finally {
      previsBtn.disabled = false;
      previsBtn.textContent = origText;
    }
  });

  // Custom Photo Upload & Drag-and-Drop onto 3D viewport
  $("custom-photo-file").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (file) loadCustomPhotoFile(file);
  });
  $("btn-clear-photo").addEventListener("click", clearCustomPhoto);

  const well = $("canvas-well");
  well.addEventListener("dragover", (e) => {
    e.preventDefault();
    well.classList.add("is-drop-hover");
  });
  well.addEventListener("dragleave", () => well.classList.remove("is-drop-hover"));
  well.addEventListener("drop", (e) => {
    e.preventDefault();
    well.classList.remove("is-drop-hover");
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type.startsWith("image/")) loadCustomPhotoFile(file);
  });

  // Top-level Video vs Image Composition Mode Switcher
  let activeOutputMode = "video";
  let lastVideoPromptStyle = "natural";
  function updateOutputModeLabels() {
    const previsLbl = $("previs-bar-label");
    if (!previsLbl) return;
    const d = ui();
    previsLbl.innerHTML = activeOutputMode === "image"
      ? (d.previsBarImageHtml || '📷 3D 구도 레퍼런스 이미지 저장 <small>(UI·미니맵 제외 · AI 이미지 생성용)</small>')
      : (d.previsBarVideoHtml || '🎬 3D 프리비즈 영상 <small>(UI 제외 · AI 레퍼런스용)</small>');
  }
  function setOutputMode(mode) {
    activeOutputMode = mode === "image" ? "image" : "video";
    document.body.classList.toggle("is-image-mode", activeOutputMode === "image");
    $("studio-output-mode-bar")?.querySelectorAll("[data-outmode]").forEach((btn) => {
      const on = btn.dataset.outmode === activeOutputMode;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-selected", on ? "true" : "false");
    });
    updateOutputModeLabels();
    if (activeOutputMode === "image") {
      if (activePromptStyle !== "still") lastVideoPromptStyle = activePromptStyle;
      activePromptStyle = "still";
      studio?.setPlaying?.(false);
    } else {
      activePromptStyle = lastVideoPromptStyle || "natural";
    }
    $("prompt-style-pills")?.querySelectorAll("[data-pstyle]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.pstyle === activePromptStyle);
    });
    isManualPromptEdit = false;
    updateStudioPrompt();
  }
  $("studio-output-mode-bar")?.querySelectorAll("[data-outmode]").forEach((btn) => {
    btn.addEventListener("click", () => setOutputMode(btn.dataset.outmode));
  });

  // Clean 3D Composition PNG Export (UI & minimap excluded)
  const stillPngBtn = $("btn-export-still-png");
  if (stillPngBtn) {
    stillPngBtn.addEventListener("click", async () => {
      if (!studio?.exportCleanFramePng || stillPngBtn.disabled) return;
      const origLabel = stillPngBtn.textContent;
      stillPngBtn.disabled = true;
      stillPngBtn.textContent = ui().capturingBtn || "캡처 중...";
      try {
        const aspect = $("previs-aspect")?.value || "16:9";
        const res = await studio.exportCleanFramePng({ aspect });
        if (res?.blob) {
          const url = URL.createObjectURL(res.blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = res.filename;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 15000);
          trackCameraEvent("camera_export_still_png", { aspect, width: res.width, height: res.height });
          showToast(typeof ui().stillSavedToast === "function" ? ui().stillSavedToast(res.width, res.height) : `📷 UI 제외 구도 PNG 저장 완료 (${res.width}×${res.height})`);
        }
      } catch (err) {
        showToast(err?.message || "구도 PNG 저장 실패");
      } finally {
        stillPngBtn.disabled = false;
        stillPngBtn.textContent = origLabel;
      }
    });
  }

  // ControlNet Depth Map & OpenPose COCO-18 PNG Export
  const cnPreviewBar = $("controlnet-preview-bar");
  const cnPreviewImg = $("controlnet-preview-img");
  const cnPreviewLabel = $("controlnet-preview-label");
  const cnPreviewMeta = $("controlnet-preview-meta");
  $("btn-controlnet-preview-close")?.addEventListener("click", () => {
    cancelPreview();
    if (cnPreviewBar) cnPreviewBar.hidden = true;
  });

  function translateExportTools() {
    $("depth-label").textContent = camMsg("깊이맵 밝기", "Depth brightness", "深度の明るさ", "深度图亮度");
    $("invert-label").textContent = camMsg("반전", "Invert", "反転", "反转");
    $("depth-reset").textContent = camMsg("초기화", "Reset", "リセット", "重置");
    $("export-pack").textContent = "Depth + OpenPose + " + camMsg("프롬프트", "Prompt", "プロンプト", "提示词") + " ZIP ↓";
    $("project-save").textContent = camMsg("프로젝트 저장", "Save project", "プロジェクト保存", "保存项目");
    $("project-save").title = camMsg("참조 사진과 프롬프트가 파일에 포함됩니다.", "Includes the reference photo and prompt.", "参照写真とプロンプトが含まれます。", "包含参考图片和提示词。");
    $("project-open").textContent = camMsg("불러오기", "Open project", "読み込む", "打开项目");
  }

  function depthSettings() {
    return {
      aspect: $("previs-aspect").value,
      brightness: Number($("depth-brightness").value) / 100,
      invert: $("depth-invert").checked,
    };
  }

  let depthTimer, previewId = 0;
  function cancelPreview() {
    clearTimeout(depthTimer);
    previewId++;
  }
  function previewDepth() {
    $("depth-value").textContent = $("depth-brightness").value + "%";
    cancelPreview();
    const id = previewId;
    depthTimer = setTimeout(async () => {
      try {
        const result = await studio.exportDepthMapPng(depthSettings());
        if (id !== previewId) return;
        cnPreviewImg.src = result.dataUrl;
        cnPreviewLabel.textContent = camMsg("깊이맵 미리보기", "Depth preview", "深度プレビュー", "深度预览");
        cnPreviewMeta.textContent = result.width + " × " + result.height;
        cnPreviewBar.hidden = false;
      } catch { showToast(camMsg("깊이맵을 확인해 주세요.", "Depth preview unavailable.", "深度を確認してください。", "请检查深度图。")); }
    }, 180);
  }
  $("depth-brightness").oninput = previewDepth;
  $("depth-invert").onchange = previewDepth;
  $("depth-reset").onclick = () => {
    $("depth-brightness").value = 100;
    $("depth-invert").checked = false;
    previewDepth();
  };
  $("previs-aspect").addEventListener("change", () => {
    cancelPreview();
    cnPreviewBar.hidden = true;
  });

  $("export-pack").onclick = async (event) => {
    const btn = event.currentTarget;
    btn.disabled = true;
    cancelPreview();
    try {
      const opts = depthSettings();
      const st = studio.getState();
      const hasPeople = st.subjectId === "human" || st.sceneProps.some((p) => p.type === "mannequin");
      const prompt = $("prompt-output").value;
      // Both render calls submit their canvases before the next animation frame.
      const [depth, pose, { buildZipBlob }, { download }] = await Promise.all([
        studio.exportDepthMapPng(opts), hasPeople ? studio.exportOpenPosePng(opts) : null,
        import("../js/zip-builder.js"), import("../js/studio-project.js"),
      ]);
      const entries = [
        { name: "depth.png", blob: depth.blob },
        { name: "prompt.txt", blob: new Blob([prompt], { type: "text/plain;charset=utf-8" }) },
      ];
      if (pose) entries.push({ name: "openpose.png", blob: pose.blob });
      download(await buildZipBlob(entries), "controlnet-" + depth.width + "x" + depth.height + ".zip");
      showToast(pose ? camMsg("파일 3개를 ZIP으로 저장했습니다.", "Saved 3 files in ZIP.", "3ファイルをZIPに保存しました。", "已将3个文件保存为ZIP。")
        : camMsg("인물이 없어 깊이맵과 프롬프트만 저장했습니다.", "No figure. Saved depth and prompt only.", "人物がいないため深度とプロンプトのみ保存しました。", "无人物，仅保存深度图和提示词。"));
    } catch { showToast(camMsg("ZIP 저장 실패", "ZIP export failed", "ZIP保存に失敗", "ZIP保存失败")); }
    finally { btn.disabled = false; }
  };

  function bindControlNetExport(btnId, methodName, labelText, eventName) {
    const btn = $(btnId);
    if (!btn) return;
    btn.addEventListener("click", async () => {
      if (!studio?.[methodName] || btn.disabled) return;
      cancelPreview();
      const origLabel = btn.textContent;
      btn.disabled = true;
      btn.textContent = ui().extractingBtn || camMsg("추출 중...", "Exporting...", "抽出中...", "正在导出...");
      try {
        const opts = depthSettings();
        const { aspect } = opts;
        const res = await studio[methodName](opts);
        if (res?.blob) {
          const url = URL.createObjectURL(res.blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = res.filename;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 15000);
          if (cnPreviewBar && cnPreviewImg) {
            cnPreviewImg.src = res.dataUrl;
            if (cnPreviewLabel) {
              cnPreviewLabel.textContent = camMsg(
                `${labelText} 추출 완료`,
                `${labelText} exported`,
                `${labelText} 書き出し完了`,
                `${labelText} 导出完成`,
              );
            }
            if (cnPreviewMeta) {
              cnPreviewMeta.textContent = camMsg(
                `${res.filename} · ${res.width}×${res.height} · ComfyUI / ControlNet 바로 사용`,
                `${res.filename} · ${res.width}×${res.height} · Ready for ComfyUI / ControlNet`,
                `${res.filename} · ${res.width}×${res.height} · ComfyUI / ControlNet 対応`,
                `${res.filename} · ${res.width}×${res.height} · 可直接用于 ComfyUI / ControlNet`,
              );
            }
            cnPreviewBar.hidden = false;
          }
          trackCameraEvent(eventName, { aspect, width: res.width, height: res.height });
          showToast(
            camMsg(
              `${labelText} 저장 완료 (${res.width}×${res.height})`,
              `${labelText} saved (${res.width}×${res.height})`,
              `${labelText} 保存完了 (${res.width}×${res.height})`,
              `${labelText} 已保存 (${res.width}×${res.height})`,
            ),
          );
        }
      } catch (err) {
        showToast(
          err?.message ||
            camMsg(
              `${labelText} 추출 실패`,
              `${labelText} export failed`,
              `${labelText} の書き出しに失敗しました`,
              `${labelText} 导出失败`,
            ),
        );
      } finally {
        btn.disabled = false;
        btn.textContent = origLabel;
      }
    });
  }
  bindControlNetExport("btn-export-depth-png", "exportDepthMapPng", "ControlNet Depth Map", "camera_export_depth");
  bindControlNetExport("btn-export-openpose-png", "exportOpenPosePng", "ControlNet OpenPose (COCO-18)", "camera_export_openpose");

  // Prompt Style Toggle (Concise / Natural / Detailed / Still)
  $("prompt-style-pills").querySelectorAll("[data-pstyle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activePromptStyle = btn.dataset.pstyle;
      isManualPromptEdit = false;
      $("prompt-style-pills").querySelectorAll("[data-pstyle]").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.pstyle === activePromptStyle);
      });
      updateStudioPrompt();
    });
  });

  // Editable final prompt textarea + resync button
  $("prompt-output").addEventListener("input", () => {
    isManualPromptEdit = true;
    $("prompt-manual-badge").hidden = false;
    $("btn-resync-prompt").hidden = false;
    updateWordCount();
  });
  $("btn-resync-prompt").addEventListener("click", () => {
    isManualPromptEdit = false;
    updateStudioPrompt();
  });

  $("btn-clear-atmos").addEventListener("click", () => {
    selectedAtmos.clear();
    if (studio) studio.setAtmospheres([]);
    isManualPromptEdit = false;
    renderAtmospheres();
    updateStudioPrompt();
  });

  $("studio-poses").querySelectorAll("[data-pose]").forEach((btn) => {
    btn.addEventListener("click", () => {
      isManualPromptEdit = false;
      studio.setPose(btn.dataset.pose);
      renderStudioControls();
      updateStudioPrompt();
    });
  });

  $("studio-motions")?.querySelectorAll("[data-motion]").forEach((btn) => {
    btn.addEventListener("click", () => {
      isManualPromptEdit = false;
      studio.setMotion?.(btn.dataset.motion || "none", 0.35);
      renderStudioControls();
      updateStudioPrompt();
    });
  });

  $("btn-motion-all")?.addEventListener("click", () => {
    if (!studio?.setAllHumanMotion) return;
    const curMotion = studio.getState?.().motionId || "none";
    isManualPromptEdit = false;
    studio.setAllHumanMotion(curMotion, 0.35);
    renderStudioControls();
    renderStageBuilder();
    updateStudioPrompt();
    const mObj = (Studio3D.MOTIONS || []).find((m) => m.id === curMotion);
    showToast(`주인공·추가 인물 모두 '${mObj?.label || curMotion}' 모션 일괄 적용됨`);
  });

  $("studio-pose-select")?.addEventListener("change", (e) => {
    isManualPromptEdit = false;
    studio.setPose(e.target.value);
    renderStudioControls();
    updateStudioPrompt();
  });

  const stepHeroPose = (dir) => {
    const list = Studio3D.POSES || [];
    if (!list.length || !studio) return;
    const curId = studio.getState().poseId || "neutral";
    const curIdx = Math.max(0, list.findIndex((p) => p.id === curId));
    const next = list[(curIdx + dir + list.length) % list.length];
    isManualPromptEdit = false;
    studio.setPose(next.id);
    renderStudioControls();
    updateStudioPrompt();
  };
  $("btn-pose-prev")?.addEventListener("click", () => stepHeroPose(-1));
  $("btn-pose-next")?.addEventListener("click", () => stepHeroPose(1));

  $("move-search").addEventListener("input", renderStudioControls);

  function syncPlayButtons(playing) {
    const d = ui();
    const topBtn = $("studio-play-btn");
    if (topBtn) {
      topBtn.classList.toggle("is-on", playing);
      topBtn.setAttribute("aria-pressed", String(playing));
      topBtn.textContent = playing ? d.playOn : d.playOff;
    }
    const vpBtn = $("btn-viewport-play");
    if (vpBtn) {
      vpBtn.classList.toggle("is-playing", playing);
      vpBtn.classList.toggle("is-paused", !playing);
      vpBtn.setAttribute("aria-pressed", String(playing));
      vpBtn.textContent = playing ? (d.vpPause || "⏸ 멈춤") : (d.vpPlay || "▶ 재생");
    }
  }

  $("studio-play-btn").addEventListener("click", () => {
    autoPausedForEdit = false;
    const playing = studio.togglePlay();
    userManualPaused = !playing;
    syncPlayButtons(playing);
  });

  $("studio-reset-btn").addEventListener("click", () => {
    isManualPromptEdit = false;
    studio.resetView();
    showToast(ui().resetToast);
  });

  $("btn-viewport-play")?.addEventListener("click", () => {
    if (!studio?.togglePlay) return;
    autoPausedForEdit = false;
    const playing = studio.togglePlay();
    userManualPaused = !playing;
    syncPlayButtons(playing);
  });

  $("btn-viewport-reset")?.addEventListener("click", () => {
    if (!studio?.resetView) return;
    isManualPromptEdit = false;
    studio.resetView();
    showToast(ui().resetToast);
  });

  $("studio-lens").addEventListener("input", (e) => { isManualPromptEdit = false; studio.setLens(e.target.value); });
  $("studio-speed").addEventListener("input", (e) => { isManualPromptEdit = false; studio.setSpeed(e.target.value); });

  $("side-speed").addEventListener("input", (e) => { isManualPromptEdit = false; studio.setSpeed(e.target.value); });
  $("side-speed-presets").querySelectorAll("[data-speed-set]").forEach((btn) => {
    btn.addEventListener("click", () => { isManualPromptEdit = false; studio.setSpeed(btn.dataset.speedSet); });
  });

  // Intuitive zoom slider: right (+) zooms IN (smaller dragZoomScale), left (-) zooms OUT (larger dragZoomScale)
  const setZoomByFactor = (factor) => {
    isManualPromptEdit = false;
    const clamped = Math.max(0.25, Math.min(5.00, Number(factor) || 1));
    studio.setZoomScale(1 / clamped);
  };
  $("side-zoom").addEventListener("input", (e) => setZoomByFactor(e.target.value));
  $("btn-zoom-out").addEventListener("click", () => setZoomByFactor((1 / (studio.getState().dragZoomScale || 1)) * 0.80));
  $("btn-zoom-in").addEventListener("click", () => setZoomByFactor((1 / (studio.getState().dragZoomScale || 1)) * 1.22));
  $("side-zoom-presets").querySelectorAll("[data-zoom-factor]").forEach((btn) => {
    btn.addEventListener("click", () => setZoomByFactor(btn.dataset.zoomFactor));
  });

  $("side-lens").addEventListener("input", (e) => { isManualPromptEdit = false; studio.setLens(e.target.value); });
  $("side-lens-presets").querySelectorAll("[data-lens-set]").forEach((btn) => {
    btn.addEventListener("click", () => { isManualPromptEdit = false; studio.setLens(btn.dataset.lensSet); });
  });

  $("scene-input").addEventListener("input", () => {
    isManualPromptEdit = false;
    $("translate-status").classList.remove("ok");
    updateTranslateHint();
    updateStudioPrompt();
  });
  $("scene-input").addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      translateSceneToEnglish();
    }
  });
  $("btn-translate").addEventListener("click", translateSceneToEnglish);
  $("btn-undo-translate").addEventListener("click", () => {
    if (!lastSourceScene) return;
    $("scene-input").value = lastSourceScene;
    $("btn-undo-translate").hidden = true;
    isManualPromptEdit = false;
    $("translate-status").className = "translate-status warn";
    $("translate-status").textContent = ui().hintRestored;
    updateStudioPrompt();
  });
  $("btn-clear-scene").addEventListener("click", () => {
    $("scene-input").value = "";
    lastSourceScene = "";
    $("btn-undo-translate").hidden = true;
    isManualPromptEdit = false;
    $("translate-status").className = "translate-status";
    $("translate-status").textContent = "";
    updateStudioPrompt();
  });

  $("btn-copy-camera").addEventListener("click", (e) => {
    trackCameraEvent("camera_prompt_copy", { target: "camera", model: activeModel, move: studio?.getState?.()?.moveId || "" });
    copyText($("prompt-camera").textContent, ui().copyCamToast, e.currentTarget, ui().copySmall);
  });

  $("btn-copy-atmos").addEventListener("click", (e) => {
    const box = $("prompt-atmos");
    if (box.classList.contains("is-empty") || selectedAtmos.size === 0) {
      showToast(ui().toastNoAtmos);
      return;
    }
    trackCameraEvent("camera_prompt_copy", { target: "atmos", count: selectedAtmos.size });
    copyText(box.textContent, ui().copyAtmosToast, e.currentTarget, ui().copySmall);
  });

  $("btn-copy-main").addEventListener("click", (e) => {
    trackCameraEvent("camera_prompt_copy", {
      target: "main",
      model: activeModel,
      style: activePromptStyle,
      move: studio?.getState?.()?.moveId || "",
    });
    copyText($("prompt-output").value, ui().copyToast, e.currentTarget, ui().copyBtn);
  });

  let activeScenePreset = "solo";
  let userManualPaused = false;
  let autoPausedForEdit = false;

  function renderInteractionMode(st) {
    const mode = st.interactionMode || "camera";
    const canvasEl = $("studio-canvas");
    if (canvasEl) canvasEl.dataset.canvasMode = mode;
    $("canvas-mode-pills")?.querySelectorAll("[data-cmode]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.cmode === mode);
    });
    syncPlayButtons(Boolean(st.playing));
  }

  $("canvas-mode-pills")?.querySelectorAll("[data-cmode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!studio) return;
      const nextMode = btn.dataset.cmode;
      const curState = studio.getState();
      if ((nextMode === "move" || nextMode === "rotate") && curState.playing && !userManualPaused) {
        autoPausedForEdit = true;
        studio.setPlaying(false);
      } else if (nextMode === "camera" && autoPausedForEdit && !userManualPaused && !curState.playing) {
        autoPausedForEdit = false;
        studio.setPlaying(true);
      }
      studio.setInteractionMode(nextMode);
    });
  });

  function renderStageBuilder() {
    if (!studio) return;
    const st = studio.getState();
    renderInteractionMode(st);
    const props = st.sceneProps || [];
    const maxProps = studio.MAX_STAGE_PROPS || 10;
    const badge = $("stage-count-badge");
    const clearBtn = $("btn-stage-clear");
    const presetsEl = $("stage-presets");
    const addBtnsEl = $("stage-add-btns");
    const chipsEl = $("stage-prop-chips");
    const editorEl = $("stage-prop-editor");
    if (!presetsEl || !addBtnsEl) return;

    if (badge) {
      const d = ui();
      badge.textContent = typeof d.stageCountFmt === "function" ? d.stageCountFmt(props.length, maxProps) : `${props.length}/${maxProps}개`;
      badge.classList.toggle("is-active-count", props.length > 0);
    }
    if (clearBtn) clearBtn.hidden = props.length === 0;

    if (presetsEl.dataset.readyLang !== activeLang) {
      presetsEl.dataset.readyLang = activeLang;
      presetsEl.innerHTML = (Studio3D.SCENE_PRESETS || [])
        .map((pr) => `<button type="button" class="stage-preset-btn ${activeScenePreset === pr.id ? "is-active" : ""}" data-scene-preset="${escapeHtml(pr.id)}">${escapeHtml(I18N.tScenePreset ? I18N.tScenePreset(pr, activeLang) : pr.label)}</button>`)
        .join("");
      presetsEl.querySelectorAll("[data-scene-preset]").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeScenePreset = btn.dataset.scenePreset;
          isManualPromptEdit = false;
          studio.applyScenePreset(activeScenePreset);
          renderStageBuilder();
          updateStudioPrompt();
        });
      });
    } else {
      presetsEl.querySelectorAll("[data-scene-preset]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.scenePreset === activeScenePreset);
      });
    }

    if (addBtnsEl.dataset.readyLang !== activeLang) {
      addBtnsEl.dataset.readyLang = activeLang;
      addBtnsEl.innerHTML = (Studio3D.SCENE_PROPS || [])
        .map((sp) => `<button type="button" class="stage-add-btn" data-prop-add="${escapeHtml(sp.id)}">+ ${sp.icon} ${escapeHtml(I18N.tSceneProp ? I18N.tSceneProp(sp, activeLang) : sp.label)}</button>`)
        .join("");
      addBtnsEl.querySelectorAll("[data-prop-add]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const curCount = (studio.getState().sceneProps || []).length;
          if (curCount >= maxProps) {
            showToast(`오브제는 최대 ${maxProps}개까지 배치할 수 있습니다`);
            return;
          }
          activeScenePreset = "";
          isManualPromptEdit = false;
          studio.addSceneProp(btn.dataset.propAdd);
          renderStageBuilder();
          updateStudioPrompt();
        });
      });
    }

    if (chipsEl) {
      const hasHeroMoved = Math.abs(st.heroX || 0) > 0.05 || Math.abs(st.heroZ || 0) > 0.05 || Math.abs(st.heroRotDeg || 0) > 1;
      const showChips = props.length > 0 || st.selectedPropId === "__hero__" || hasHeroMoved;
      chipsEl.hidden = !showChips;
      const chipsSig = `${activeLang}|${st.selectedPropId || ""}|${props.map((p) => `${p.uid}:${p.type}`).join(",")}`;
      if (showChips && chipsEl.dataset.chipsSig !== chipsSig) {
        chipsEl.dataset.chipsSig = chipsSig;
        const heroLbl = activeLang === "en" ? "🎯 Main Subject" : activeLang === "ja" ? "🎯 メイン被写体" : activeLang === "zh" ? "🎯 主角人偶" : "🎯 기본 주인공";
        const heroChip = `<span class="stage-prop-chip ${st.selectedPropId === "__hero__" ? "is-selected" : ""}" data-prop-sel="__hero__">${heroLbl}</span>`;
        const propChips = props
          .map((p, idx) => {
            const spec = (Studio3D.SCENE_PROPS || []).find((s) => s.id === p.type);
            const isSel = p.uid === st.selectedPropId;
            const pLabel = spec ? (I18N.tSceneProp ? I18N.tSceneProp(spec, activeLang) : spec.label) : p.type;
            return `<span class="stage-prop-chip ${isSel ? "is-selected" : ""}" data-prop-sel="${escapeHtml(p.uid)}">${spec?.icon || "📦"} ${idx + 1}. ${escapeHtml(pLabel)}<button type="button" class="seq-step-del" data-prop-del="${escapeHtml(p.uid)}" aria-label="Delete">×</button></span>`;
          })
          .join("");
        chipsEl.innerHTML = heroChip + propChips;

        chipsEl.querySelectorAll("[data-prop-sel]").forEach((el) => {
          el.addEventListener("click", (e) => {
            if (e.target.closest("[data-prop-del]")) return;
            studio.selectSceneProp(el.dataset.propSel);
            renderStageBuilder();
          });
        });
        chipsEl.querySelectorAll("[data-prop-del]").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            activeScenePreset = "";
            isManualPromptEdit = false;
            studio.removeSceneProp(btn.dataset.propDel);
            renderStageBuilder();
            updateStudioPrompt();
          });
        });
      }
    }

    const isHeroSel = st.selectedPropId === "__hero__";
    const sel = isHeroSel
      ? { uid: "__hero__", type: "__hero__", x: st.heroX || 0, y: 0, z: st.heroZ || 0, rotDeg: st.heroRotDeg || 0, scale: 1 }
      : (props.find((p) => p.uid === st.selectedPropId) || null);

    if (editorEl) {
      editorEl.hidden = !sel;
      if (sel) {
        const spec = isHeroSel ? null : (Studio3D.SCENE_PROPS || []).find((s) => s.id === sel.type);
        $("stage-editor-title").textContent = isHeroSel
          ? "🎯 기본 주인공 위치·방향 조절"
          : `${spec?.icon || ""} ${spec?.label || sel.type} 위치·크기 조절`;
        const delBtn = $("btn-prop-delete");
        if (delBtn) delBtn.textContent = isHeroSel ? "원위치 (0,0)" : "오브제 삭제";
        $("prop-x").value = String(sel.x ?? 0);
        $("prop-val-x").textContent = `${Number(sel.x || 0).toFixed(1)}m`;
        $("prop-y").closest(".stage-slider-item").hidden = isHeroSel;
        $("prop-scale").closest(".stage-slider-item").hidden = isHeroSel;
        $("prop-y").value = String(sel.y ?? 0);
        $("prop-val-y").textContent = `${Number(sel.y || 0).toFixed(1)}m`;
        $("prop-z").value = String(sel.z ?? 0);
        $("prop-val-z").textContent = `${Number(sel.z || 0).toFixed(1)}m`;
        $("prop-rot").value = String(sel.rotDeg ?? 0);
        $("prop-val-rot").textContent = `${Math.round(sel.rotDeg || 0)}°`;
        $("prop-scale").value = String(sel.scale ?? 1);
        $("prop-val-scale").textContent = `${Number(sel.scale || 1).toFixed(2)}x`;
        const poseRow = $("prop-pose-row");
        const propMotionRow = $("prop-motion-row");
        if (propMotionRow) {
          propMotionRow.hidden = sel.type !== "mannequin";
          const curPropMotion = sel.motion || "none";
          $("prop-motion-pills")?.querySelectorAll("[data-prop-motion]").forEach((b) => {
            const match = b.dataset.propMotion === curPropMotion;
            b.classList.toggle("is-active", match);
            b.setAttribute("aria-pressed", String(match));
          });
        }
        if (poseRow) {
          poseRow.hidden = sel.type !== "mannequin";
          const curPropPose = sel.pose || "neutral";
          const curPropMotion = sel.motion || "none";
          $("prop-pose-pills")?.querySelectorAll("[data-prop-pose]").forEach((b) => {
            b.classList.toggle("is-active", curPropMotion === "none" && b.dataset.propPose === curPropPose);
          });
          const pSel = $("prop-pose-select");
          if (pSel && pSel.dataset.readyLang !== activeLang && Studio3D.POSES) {
            pSel.dataset.readyLang = activeLang;
            const groups = [...new Set(Studio3D.POSES.map((p) => p.group))];
            pSel.innerHTML = groups.map((grp) => {
              const grpLabel = I18N.tPoseGroup ? I18N.tPoseGroup(grp, activeLang) : grp;
              const opts = Studio3D.POSES
                .filter((p) => p.group === grp)
                .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(I18N.tPose ? I18N.tPose(p, activeLang) : p.label)}</option>`)
                .join("");
              return `<optgroup label="${escapeHtml(grpLabel)}">${opts}</optgroup>`;
            }).join("");
          }
          if (pSel) pSel.value = curPropPose;
        }
      }
    }
  }

  $("btn-stage-clear")?.addEventListener("click", () => {
    activeScenePreset = "solo";
    isManualPromptEdit = false;
    studio?.clearSceneProps?.();
    renderStageBuilder();
    updateStudioPrompt();
    showToast("배치된 오브제를 모두 비웠습니다");
  });

  $("btn-prop-delete")?.addEventListener("click", () => {
    const selId = studio?.getState?.().selectedPropId;
    if (!selId) return;
    isManualPromptEdit = false;
    if (selId === "__hero__") {
      studio.resetHeroTransform?.();
    } else {
      activeScenePreset = "";
      studio.removeSceneProp(selId);
    }
    renderStageBuilder();
    updateStudioPrompt();
  });

  [
    ["prop-x", "x"],
    ["prop-y", "y"],
    ["prop-z", "z"],
    ["prop-rot", "rotDeg"],
    ["prop-scale", "scale"]
  ].forEach(([elId, key]) => {
    $(elId)?.addEventListener("input", (e) => {
      const selId = studio?.getState?.().selectedPropId;
      if (!selId) return;
      isManualPromptEdit = false;
      studio.updateSceneProp(selId, { [key]: Number(e.target.value) });
      renderStageBuilder();
      updateStudioPrompt();
    });
  });

  $("prop-pose-pills")?.querySelectorAll("[data-prop-pose]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const selId = studio?.getState?.().selectedPropId;
      if (!selId) return;
      isManualPromptEdit = false;
      studio.updateSceneProp(selId, { pose: btn.dataset.propPose });
      renderStageBuilder();
      updateStudioPrompt();
    });
  });

  $("prop-pose-select")?.addEventListener("change", (e) => {
    const selId = studio?.getState?.().selectedPropId;
    if (!selId) return;
    isManualPromptEdit = false;
    studio.updateSceneProp(selId, { pose: e.target.value });
    renderStageBuilder();
    updateStudioPrompt();
  });

  $("prop-motion-pills")?.querySelectorAll("[data-prop-motion]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const selId = studio?.getState?.().selectedPropId;
      if (!selId) return;
      isManualPromptEdit = false;
      studio.updateSceneProp(selId, { motion: btn.dataset.propMotion || "none" });
      renderStageBuilder();
      updateStudioPrompt();
    });
  });

  // ==================== DUAL CAMERA A/B CUT COMPARE ====================
  function formatSlotSummary(slot) {
    if (!slot || !studio) return "";
    const mv = Studio3D.MOVES.find((m) => m.id === slot.moveId) || Studio3D.MOVES[0];
    const loc = mv ? I18N.tMove(mv, activeLang) : { label: slot.moveId || "orbit-360" };
    const shortName = loc.label.replace(/\s*\([^)]*\)\s*/g, "").trim() || loc.label;
    const mm = Math.round(Number(slot.baseLensMm) || 35);
    const ang = studio.describeAngleOffset?.(Number(slot.dragYaw) || 0, Number(slot.dragPitch) || 0, Number(slot.dragZoomScale) || 1.0);
    const angTag = ang ? ang.shortTag : "정면";
    return `${shortName} · ${mm}mm · ${angTag}`;
  }

  function renderDualCamBar() {
    if (!studio?.getDualState) return;
    const ds = studio.getDualState();
    const topBtn = $("btn-dual-toggle-top");
    const bar = $("dual-cam-bar");
    const d = ui();
    if (topBtn) {
      topBtn.classList.toggle("is-on", ds.enabled);
      topBtn.setAttribute("aria-pressed", String(ds.enabled));
      topBtn.textContent = ds.enabled
        ? (typeof d.dualCompareOn === "function" ? d.dualCompareOn(ds.activeSlot) : `⚖ 듀얼 비교 중 (${ds.activeSlot})`)
        : (d.dualCompareOff || "⚖ 듀얼 비교");
    }
    if (!bar) return;
    bar.hidden = !ds.enabled;
    if (!ds.enabled) return;

    $("btn-dual-slot-a")?.classList.toggle("is-active", ds.activeSlot === "A");
    $("btn-dual-slot-b")?.classList.toggle("is-active", ds.activeSlot === "B");
    $("dual-card-a")?.classList.toggle("is-active", ds.activeSlot === "A");
    $("dual-card-b")?.classList.toggle("is-active", ds.activeSlot === "B");

    bar.querySelectorAll("[data-dual-layout]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.dualLayout === ds.layout);
    });

    const syncBtn = $("btn-dual-sync");
    if (syncBtn) {
      syncBtn.classList.toggle("is-sync-on", Boolean(ds.sync));
      syncBtn.setAttribute("aria-pressed", String(Boolean(ds.sync)));
      syncBtn.textContent = ds.sync ? (d.dualSyncOnBtn || "🔗 A/B 싱크 ON") : (d.dualSyncOffBtn || "🔗 A/B 싱크");
    }
    const copyBtn = $("btn-dual-copy-ab");
    if (copyBtn) {
      copyBtn.textContent = typeof d.dualCloneBtn === "function" ? d.dualCloneBtn(ds.activeSlot) : (ds.activeSlot === "A" ? "A→B 복제" : "B→A 복제");
    }
    const commitBtn = $("btn-dual-commit");
    if (commitBtn) {
      commitBtn.textContent = typeof d.dualCommitBtn === "function" ? d.dualCommitBtn(ds.activeSlot) : `CAM ${ds.activeSlot} 확정`;
    }

    const sumA = $("dual-summary-a");
    const sumB = $("dual-summary-b");
    if (sumA) sumA.textContent = formatSlotSummary(ds.slotA);
    if (sumB) sumB.textContent = formatSlotSummary(ds.slotB);

    const hintEl = bar.querySelector(".dual-cam-hint");
    if (hintEl) {
      hintEl.textContent = ds.layout === "wipe"
        ? (d.dualHintWipe || "가운데 슬라이더(◀▶)를 좌우로 드래그해 A/B 컷을 겹쳐 비교하세요 · CAM A/B 버튼으로 활성 카메라 전환")
        : (d.dualHintSide || "좌/우 화면을 각각 클릭·드래그·휠로 독립 조작하거나, 오른쪽 기법·렌즈·내 프리셋을 활성 카메라에 바로 적용해 비교하세요");
    }
  }

  function copyDualSlotPrompt(slotName, btnEl) {
    if (!studio?.getDualState) return;
    const ds = studio.getDualState();
    const prevSlot = ds.activeSlot;
    if (ds.enabled && prevSlot !== slotName) {
      studio.setDualActiveSlot(slotName);
      updateStudioPrompt();
    }
    const txt = $("prompt-output")?.value || "";
    if (ds.enabled && prevSlot !== slotName) {
      studio.setDualActiveSlot(prevSlot);
      updateStudioPrompt();
    }
    const resetLabel = btnEl?.textContent || `CAM ${slotName}`;
    copyText(
      txt,
      camMsg(
        `CAM ${slotName} 프롬프트를 복사했습니다`,
        `Copied CAM ${slotName} prompt`,
        `CAM ${slotName} プロンプトをコピーしました`,
        `已复制 CAM ${slotName} 提示词`,
      ),
      btnEl,
      resetLabel,
    );
    trackCameraEvent("camera_prompt_copy", { target: slotName === "B" ? "dual_b" : "dual_a", model: activeModel });
  }

  $("btn-dual-toggle-top")?.addEventListener("click", () => {
    if (!studio?.getDualState) return;
    const next = !studio.getDualState().enabled;
    studio.setDualCompare(next);
    isManualPromptEdit = false;
    renderDualCamBar();
    renderStudioControls();
    updateStudioPrompt();
    trackCameraEvent("camera_dual_toggle", { enabled: next });
    showToast(
      next
        ? camMsg(
            "듀얼 카메라 비교 시작 · 좌(CAM A) / 우(CAM B)를 각각 드래그해 비교하세요",
            "Dual Cam A/B active · Drag left (CAM A) and right (CAM B) to compare",
            "デュアルカメラ比較開始 · 左(CAM A) / 右(CAM B)をドラッグして比較",
            "已开启双机位对比 · 分别拖动左(CAM A)与右(CAM B)视图对比",
          )
        : camMsg(
            "듀얼 카메라 비교를 종료했습니다",
            "Exited Dual Camera comparison",
            "デュアルカメラ比較を終了しました",
            "已退出双机位对比",
          ),
    );
  });

  $("btn-dual-close")?.addEventListener("click", () => {
    if (!studio?.setDualCompare) return;
    studio.setDualCompare(false);
    renderDualCamBar();
    updateStudioPrompt();
    showToast("듀얼 카메라 비교를 종료했습니다");
  });

  document.querySelectorAll("[data-dual-slot]").forEach((btn) => {
    btn.addEventListener("click", () => {
      studio?.setDualActiveSlot?.(btn.dataset.dualSlot);
      isManualPromptEdit = false;
      renderDualCamBar();
      renderStudioControls();
      updateStudioPrompt();
    });
  });

  document.querySelectorAll("[data-dual-pick]").forEach((card) => {
    card.addEventListener("click", (e) => {
      if (e.target.closest("button")) return;
      studio?.setDualActiveSlot?.(card.dataset.dualPick);
      isManualPromptEdit = false;
      renderDualCamBar();
      renderStudioControls();
      updateStudioPrompt();
    });
  });

  document.querySelectorAll("[data-dual-layout]").forEach((btn) => {
    btn.addEventListener("click", () => {
      studio?.setDualLayout?.(btn.dataset.dualLayout);
      renderDualCamBar();
    });
  });

  $("btn-dual-sync")?.addEventListener("click", () => {
    if (!studio?.getDualState) return;
    const next = !studio.getDualState().sync;
    studio.setDualSync?.(next);
    renderDualCamBar();
    showToast(next ? "A/B 싱크 ON · 드래그·줌·속도·위상이 두 카메라에 동시 연동됩니다" : "A/B 싱크 OFF · 각 카메라를 독립 조작합니다");
  });

  $("btn-dual-sync-angle")?.addEventListener("click", () => {
    if (!studio?.syncDualAngle) return;
    const cur = studio.getDualState?.().activeSlot || "A";
    studio.syncDualAngle();
    isManualPromptEdit = false;
    renderDualCamBar();
    updateStudioPrompt();
    showToast(`CAM ${cur} 기준으로 두 카메라의 각도·거리·타이밍을 맞췄습니다 (기법·렌즈 유지)`);
  });

  $("btn-dual-copy-ab")?.addEventListener("click", () => {
    if (!studio?.getDualState) return;
    const cur = studio.getDualState().activeSlot;
    studio.copyDualSlot(cur);
    renderDualCamBar();
    showToast(cur === "A" ? "CAM A 세팅을 CAM B로 복제했습니다" : "CAM B 세팅을 CAM A로 복제했습니다");
  });

  $("btn-dual-swap")?.addEventListener("click", () => {
    studio?.swapDualSlots?.();
    isManualPromptEdit = false;
    renderDualCamBar();
    renderStudioControls();
    updateStudioPrompt();
    showToast("CAM A와 CAM B를 서로 교체했습니다");
  });

  $("btn-dual-png")?.addEventListener("click", () => {
    if (!studio?.captureCompositePngDataUrl) return;
    try {
      const dataUrl = studio.captureCompositePngDataUrl();
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `camera-studio-ab-compare-${new Date().toISOString().slice(0, 10)}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      trackCameraEvent("camera_dual_snapshot_png", { layout: studio.getDualState?.()?.layout || "side" });
      showToast("A/B 비교 스틸컷 PNG를 저장했습니다");
    } catch {
      showToast("이미지 저장에 실패했습니다");
    }
  });

  $("btn-dual-commit")?.addEventListener("click", () => {
    if (!studio?.getDualState) return;
    const cur = studio.getDualState().activeSlot;
    studio.commitDualSlot(cur);
    isManualPromptEdit = false;
    renderDualCamBar();
    renderStudioControls();
    updateStudioPrompt();
    showToast(`CAM ${cur} 컷으로 확정했습니다`);
  });

  $("btn-copy-prompt-a")?.addEventListener("click", (e) => copyDualSlotPrompt("A", e.currentTarget));
  $("btn-copy-prompt-b")?.addEventListener("click", (e) => copyDualSlotPrompt("B", e.currentTarget));

  // ==================== USER CUSTOM PRESETS (SAVE / LOAD / JSON IO) ====================
  function buildAutoPresetName(snap) {
    const mv = Studio3D.MOVES.find((m) => m.id === snap.moveId) || Studio3D.MOVES[0];
    const loc = mv ? I18N.tMove(mv, activeLang) : { label: snap.moveId || "프리셋" };
    const shortName = loc.label.replace(/\s*\([^)]*\)\s*/g, "").trim() || loc.label;
    const mm = Math.round(Number(snap.baseLensMm) || 35);
    const ang = studio?.describeAngleOffset?.(snap.dragYaw, snap.dragPitch, snap.dragZoomScale);
    return ang ? `${shortName} · ${mm}mm · ${ang.shortTag}` : `${shortName} · ${mm}mm`;
  }

  function renderUserPresets() {
    const listEl = $("user-preset-list");
    const countEl = $("user-preset-count");
    if (countEl) countEl.textContent = `${userPresets.length}/${MAX_USER_PRESETS}`;
    if (!listEl) return;

    if (!userPresets.length) {
      listEl.innerHTML = `<span class="user-preset-empty">${escapeHtml(ui().userPresetEmpty || "마음에 드는 카메라 각도·렌즈·기법 세팅을 저장해 두고 원클릭으로 불러오세요 (듀얼 모드에서는 활성 카메라 A/B에 즉시 적용)")}</span>`;
      return;
    }

    listEl.innerHTML = userPresets
      .map((pr) => {
        const snap = pr.snapshot || {};
        const mm = Math.round(Number(snap.baseLensMm) || 35);
        const isAct = pr.id === activeUserPresetId;
        const hasMmInName = new RegExp(`\\b${mm}mm\\b`, "i").test(String(pr.name || ""));
        const metaHtml = hasMmInName ? "" : `<span class="user-preset-meta mono">${mm}mm</span>`;
        return `<span class="user-preset-chip ${isAct ? "is-active" : ""}" data-preset-load="${escapeHtml(pr.id)}" title="클릭해서 프리셋 적용 (${mm}mm)">
          <span>${escapeHtml(pr.name)}</span>
          ${metaHtml}
          <button type="button" class="user-preset-del" data-preset-del="${escapeHtml(pr.id)}" aria-label="프리셋 삭제">×</button>
        </span>`;
      })
      .join("");

    listEl.querySelectorAll("[data-preset-load]").forEach((chip) => {
      chip.addEventListener("click", (e) => {
        if (e.target.closest("[data-preset-del]")) return;
        const id = chip.dataset.presetLoad;
        const found = userPresets.find((p) => p.id === id);
        if (!found || !studio?.applySnapshot) return;
        const dual = studio.getDualState?.();
        const isDual = Boolean(dual?.enabled);
        activeUserPresetId = id;
        isManualPromptEdit = false;

        if (isDual) {
          studio.applySnapshot(found.snapshot, { cameraOnly: true });
          showToast(`"${found.name}" → CAM ${dual.activeSlot}에 적용했습니다`);
        } else {
          studio.applySnapshot(found.snapshot, { cameraOnly: false });
          selectedAtmos = new Set(Array.isArray(found.snapshot.atmospheres) ? found.snapshot.atmospheres : []);
          if (typeof found.sceneText === "string" && $("scene-input")) {
            $("scene-input").value = found.sceneText;
            updateTranslateHint();
          }
          if (found.modelId) activeModel = found.modelId;
          if (found.promptStyle) {
            activePromptStyle = found.promptStyle;
            $("prompt-style-pills")?.querySelectorAll("[data-pstyle]").forEach((b) => {
              b.classList.toggle("is-active", b.dataset.pstyle === activePromptStyle);
            });
          }
          renderAtmospheres();
          renderModels();
          renderStageBuilder();
          renderLongtakeBar();
          showToast(`프리셋 "${found.name}"을(를) 불러왔습니다`);
        }
        renderDualCamBar();
        renderUserPresets();
        renderStudioControls();
        updateStudioPrompt();
        trackCameraEvent("camera_preset_load", { dual: isDual });
      });
    });

    listEl.querySelectorAll("[data-preset-del]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = btn.dataset.presetDel;
        const target = userPresets.find((p) => p.id === id);
        userPresets = userPresets.filter((p) => p.id !== id);
        if (activeUserPresetId === id) activeUserPresetId = null;
        saveUserPresets(userPresets);
        renderUserPresets();
        renderStoryboardSheet();
        showToast(target ? `프리셋 "${target.name}"을(를) 삭제했습니다` : "프리셋을 삭제했습니다");
      });
    });
  }

  function saveCurrentAsPreset() {
    if (!studio?.exportSnapshot) return;
    if (userPresets.length >= MAX_USER_PRESETS) {
      showToast(`프리셋은 최대 ${MAX_USER_PRESETS}개까지 저장할 수 있습니다`);
      return;
    }
    const snap = studio.exportSnapshot();
    const inputEl = $("preset-name-input");
    const customName = (inputEl?.value || "").trim();
    const name = customName || buildAutoPresetName(snap);
    const entry = {
      id: `pr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      createdAt: Date.now(),
      sceneText: $("scene-input")?.value || "",
      modelId: activeModel,
      promptStyle: activePromptStyle,
      snapshot: snap
    };
    userPresets = [entry, ...userPresets].slice(0, MAX_USER_PRESETS);
    activeUserPresetId = entry.id;
    saveUserPresets(userPresets);
    if (inputEl) inputEl.value = "";
    renderUserPresets();
    renderStoryboardSheet();
    trackCameraEvent("camera_preset_save", { total: userPresets.length, lens: snap.baseLensMm });
    showToast(`프리셋 "${name}" 저장 완료`);
  }

  // ==================== PRESET URL SHARE LINK ====================
  function encodePresetParam(payload) {
    const json = JSON.stringify(payload);
    const bytes = new TextEncoder().encode(json);
    let bin = "";
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function decodePresetParam(str) {
    try {
      const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
      const bin = atob(padded);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      return null;
    }
  }

  function applySharedPresetFromUrl() {
    const param = new URLSearchParams(window.location.search).get("preset");
    if (!param || !studio?.applySnapshot) return;
    const data = decodePresetParam(param);
    if (!data || !data.s) return;
    const snap = {
      moveId: data.s.m || "orbit-360",
      dragYaw: Number(data.s.y) || 0,
      dragPitch: Number(data.s.p) || 0,
      dragZoomScale: Number(data.s.z) || 1.0,
      baseLensMm: Number(data.s.l) || 35,
      speed: Number(data.s.sp) || 1.0,
      lightId: data.s.lt || "none",
      subjectId: data.s.sb || "human",
      poseId: data.s.po || "neutral",
      motionId: data.s.mo || "none",
      atmospheres: Array.isArray(data.s.at) ? data.s.at : []
    };
    studio.applySnapshot(snap, { cameraOnly: false });
    selectedAtmos = new Set(snap.atmospheres);
    if (typeof data.t === "string" && $("scene-input")) {
      $("scene-input").value = data.t;
      updateTranslateHint();
    }
    renderAtmospheres();
    renderStudioControls();
    updateStudioPrompt();
    showToast("공유된 카메라 프리셋을 불러왔습니다");
  }

  $("btn-preset-share-link")?.addEventListener("click", (e) => {
    if (!studio?.exportSnapshot) return;
    const snap = studio.exportSnapshot();
    const compact = {
      v: 1,
      t: ($("scene-input")?.value || "").slice(0, 140),
      s: {
        m: snap.moveId,
        y: Number((snap.dragYaw || 0).toFixed(3)),
        p: Number((snap.dragPitch || 0).toFixed(3)),
        z: Number((snap.dragZoomScale || 1).toFixed(3)),
        l: Math.round(snap.baseLensMm || 35),
        sp: Number((snap.speed || 1).toFixed(2)),
        lt: snap.lightId || "none",
        sb: snap.subjectId || "human",
        po: snap.poseId || "neutral",
        mo: snap.motionId || "none",
        at: Array.isArray(snap.atmospheres) ? snap.atmospheres : []
      }
    };
    const encoded = encodePresetParam(compact);
    const shareUrl = `${window.location.origin}/camera-studio/?preset=${encoded}`;
    trackCameraEvent("camera_preset_share_link", { move: snap.moveId, lens: snap.baseLensMm });
    const resetShareLabel = e.currentTarget.textContent || "Share Link";
    copyText(
      shareUrl,
      camMsg(
        "프리셋 공유 링크를 복사했습니다! 링크를 열면 동일한 각도·렌즈가 바로 적용됩니다",
        "Preset share link copied! Opening it restores the exact camera angle & lens.",
        "プリセット共有リンクをコピーしました！同じ角度・レンズをすぐ復元できます",
        "已复制预设分享链接！打开即可直接恢复相同机位与镜头",
      ),
      e.currentTarget,
      resetShareLabel,
    );
  });

  // ==================== STORYBOARD MULTI-CUT SHOT LIST ====================
  function buildStoryboardText() {
    if (!userPresets.length || !studio?.buildPromptForSnapshot) return "";
    // Chronological order (oldest saved = Shot 1)
    const ordered = [...userPresets].reverse();
    const lines = ordered.map((pr, idx) => {
      const camPrompt = studio.buildPromptForSnapshot(pr.snapshot);
      const scenePart = (pr.sceneText || "").trim();
      const body = [scenePart ? `Scene: ${scenePart}` : "", camPrompt].filter(Boolean).join(" | ");
      return `Shot ${idx + 1} [${pr.name}]: ${body}`;
    });
    return lines.join("\n");
  }

  function renderStoryboardSheet() {
    const panel = $("storyboard-panel");
    const out = $("storyboard-output");
    const cnt = $("storyboard-count");
    if (!panel || !out) return;
    if (cnt) cnt.textContent = `${userPresets.length} cuts`;
    if (!panel.hidden) {
      out.value = userPresets.length
        ? buildStoryboardText()
        : "저장된 내 프리셋이 없습니다. 먼저 '+ 현재 세팅 저장'으로 컷을 1개 이상 저장해 주세요.";
    }
  }

  $("btn-storyboard-toggle")?.addEventListener("click", () => {
    const panel = $("storyboard-panel");
    if (!panel) return;
    panel.hidden = !panel.hidden;
    renderStoryboardSheet();
  });

  $("btn-storyboard-close")?.addEventListener("click", () => {
    const panel = $("storyboard-panel");
    if (panel) panel.hidden = true;
  });

  $("btn-storyboard-copy")?.addEventListener("click", (e) => {
    const text = buildStoryboardText();
    if (!text) {
      showToast("복사할 프리셋 컷이 없습니다. 먼저 프리셋을 저장해 주세요");
      return;
    }
    trackCameraEvent("camera_storyboard_copy", { cuts: userPresets.length });
    copyText(text, `스토리보드 ${userPresets.length}컷 샷 리스트를 복사했습니다`, e.currentTarget, "전체 샷 리스트 복사");
  });

  // ==================== KEYBOARD SHORTCUTS ====================
  window.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (e.target?.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select" || e.target?.isContentEditable) return;
    if (e.code === "Space") {
      e.preventDefault();
      $("btn-viewport-play")?.click();
    } else if (e.key === "d" || e.key === "D") {
      e.preventDefault();
      $("btn-dual-toggle-top")?.click();
    } else if (e.key === "1") {
      if (studio?.getDualState?.()?.enabled) {
        e.preventDefault();
        $("btn-dual-slot-a")?.click();
      }
    } else if (e.key === "2") {
      if (studio?.getDualState?.()?.enabled) {
        e.preventDefault();
        $("btn-dual-slot-b")?.click();
      }
    } else if (e.key === "r" || e.key === "R") {
      e.preventDefault();
      $("btn-viewport-reset")?.click();
    } else if (e.key === "s" || e.key === "S") {
      e.preventDefault();
      saveCurrentAsPreset();
    }
  });

  $("btn-preset-save")?.addEventListener("click", saveCurrentAsPreset);
  $("preset-name-input")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      saveCurrentAsPreset();
    }
  });

  $("btn-preset-export")?.addEventListener("click", () => {
    if (!userPresets.length) {
      showToast("내보낼 저장 프리셋이 없습니다");
      return;
    }
    const payload = { app: "camera-studio", version: 1, exportedAt: new Date().toISOString(), presets: userPresets };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `camera-studio-presets-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast(`프리셋 ${userPresets.length}개를 JSON으로 내보냈습니다`);
  });

  $("preset-import-file")?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "{}"));
        const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.presets) ? parsed.presets : []);
        const valid = list.filter((p) => p && typeof p === "object" && p.snapshot && typeof p.snapshot === "object");
        if (!valid.length) {
          showToast("유효한 프리셋 데이터가 없습니다");
          return;
        }
        const existingIds = new Set(userPresets.map((p) => p.id));
        const merged = [...userPresets];
        let added = 0;
        for (const item of valid) {
          if (merged.length >= MAX_USER_PRESETS) break;
          const id = item.id && !existingIds.has(item.id)
            ? String(item.id)
            : `pr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          existingIds.add(id);
          merged.push({
            id,
            name: String(item.name || "가져온 프리셋").slice(0, 32),
            createdAt: Number(item.createdAt) || Date.now(),
            sceneText: typeof item.sceneText === "string" ? item.sceneText : "",
            modelId: item.modelId || "Pure",
            promptStyle: item.promptStyle || "natural",
            snapshot: item.snapshot
          });
          added += 1;
        }
        userPresets = merged;
        saveUserPresets(userPresets);
        renderUserPresets();
        showToast(`프리셋 ${added}개를 불러왔습니다`);
      } catch {
        showToast("프리셋 JSON 파일을 읽지 못했습니다");
      }
    };
    reader.readAsText(file);
  });

  // ==================== 3D DIRECTOR VIEWFINDER & SHORT-DRAMA PRESETS ====================
  const VF_RATIOS = {
    "16:9": 16 / 9,
    "9:16": 9 / 16,
    "2.39:1": 2.39,
    "4:5": 4 / 5,
    "1:1": 1,
  };

  function updateDirectorViewfinder() {
    const well = $("canvas-well");
    const overlay = $("director-vf-overlay");
    const frame = $("vf-frame");
    const thirds = $("vf-thirds");
    const hud = $("vf-hud");
    if (!well || !overlay || !frame) return;

    const needsOverlay = activeVfAspect !== "16:9" || showVfThirds;
    overlay.hidden = !needsOverlay;
    if (!needsOverlay) return;

    const cw = Math.max(1, well.clientWidth);
    const ch = Math.max(1, well.clientHeight);
    const targetR = VF_RATIOS[activeVfAspect] || (16 / 9);
    const curR = cw / ch;

    let fw = cw;
    let fh = ch;
    if (curR > targetR) {
      fw = Math.min(cw, Math.round(ch * targetR));
      fh = ch;
    } else {
      fw = cw;
      fh = Math.min(ch, Math.round(cw / targetR));
    }
    const left = Math.max(0, Math.round((cw - fw) / 2));
    const top = Math.max(0, Math.round((ch - fh) / 2));
    const right = Math.max(0, cw - left - fw);
    const bottom = Math.max(0, ch - top - fh);

    frame.style.left = `${left}px`;
    frame.style.top = `${top}px`;
    frame.style.width = `${fw}px`;
    frame.style.height = `${fh}px`;

    const mTop = $("vf-matte-top");
    const mBot = $("vf-matte-bottom");
    const mLeft = $("vf-matte-left");
    const mRight = $("vf-matte-right");
    if (mTop) mTop.style.height = `${top}px`;
    if (mBot) mBot.style.height = `${bottom}px`;
    if (mLeft) { mLeft.style.top = `${top}px`; mLeft.style.height = `${fh}px`; mLeft.style.width = `${left}px`; }
    if (mRight) { mRight.style.top = `${top}px`; mRight.style.height = `${fh}px`; mRight.style.width = `${right}px`; }

    if (thirds) thirds.hidden = !showVfThirds;
    if (hud) {
      const st = studio?.getState?.();
      const lens = st?.lens ?? st?.focalLength ?? $("side-lens")?.value ?? 35;
      const thirdsLbl = ui().thirdsShort || "3분할";
      hud.textContent = `${lens}mm · ${activeVfAspect}${showVfThirds ? ` · ${thirdsLbl}` : ""}`;
    }
  }

  $("df-aspect-pills")?.querySelectorAll("[data-vf-aspect]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeVfAspect = btn.dataset.vfAspect || "16:9";
      $("df-aspect-pills").querySelectorAll("[data-vf-aspect]").forEach((b) => {
        b.classList.toggle("is-active", b === btn);
      });
      const previsSel = $("previs-aspect");
      if (previsSel && (activeVfAspect === "9:16" || activeVfAspect === "16:9")) {
        previsSel.value = activeVfAspect;
      }
      isManualPromptEdit = false;
      updateDirectorViewfinder();
      updateStudioPrompt();
    });
  });

  $("btn-vf-thirds")?.addEventListener("click", (e) => {
    showVfThirds = !showVfThirds;
    e.currentTarget.classList.toggle("is-active", showVfThirds);
    e.currentTarget.setAttribute("aria-pressed", String(showVfThirds));
    updateDirectorViewfinder();
  });

  $("director-frame-bar")?.querySelectorAll("[data-dir-scene]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!studio) return;
      const key = btn.dataset.dirScene;
      $("director-frame-bar").querySelectorAll("[data-dir-scene]").forEach((b) => {
        b.classList.toggle("is-active", b === btn);
      });
      studio.setSubject?.("human");
      isManualPromptEdit = false;
      if (key === "ots2") {
        activeScenePreset = "ots2";
        studio.applyScenePreset?.("ots2");
        studio.setLens?.(85);
        activeVfAspect = "9:16";
      } else if (key === "crowd3") {
        activeScenePreset = "crowd";
        studio.applyScenePreset?.("crowd");
        studio.setLens?.(35);
        activeVfAspect = "2.39:1";
      } else if (key === "walk2") {
        activeScenePreset = "walk2";
        studio.applyScenePreset?.("walk2");
        studio.setLens?.(50);
        activeVfAspect = "16:9";
      }
      showVfThirds = true;
      $("btn-vf-thirds")?.classList.add("is-active");
      $("btn-vf-thirds")?.setAttribute("aria-pressed", "true");
      $("df-aspect-pills")?.querySelectorAll("[data-vf-aspect]").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.vfAspect === activeVfAspect);
      });
      renderStudioControls();
      renderStageBuilder();
      updateDirectorViewfinder();
      updateStudioPrompt();
      showToast(`디렉터 씬 프리셋 적용됨 (${activeVfAspect})`);
    });
  });

  if (typeof ResizeObserver !== "undefined" && $("canvas-well")) {
    new ResizeObserver(() => updateDirectorViewfinder()).observe($("canvas-well"));
  }

  function projectMessage(key) {
    if (key === "saved") return camMsg("프로젝트를 저장했습니다.", "Project saved.", "保存しました。", "项目已保存。");
    if (key === "loaded") return camMsg("저장한 구도를 열었습니다.", "Project opened.", "読み込みました。", "已打开项目。");
    return camMsg("프로젝트 형식과 크기(최대 64MB)를 확인해 주세요.", "Check project format and size (64 MB max).", "形式とサイズ（最大64MB）を確認してください。", "请检查格式和大小（最大64MB）。");
  }

  import("../js/studio-project.js").then(({ bindProjects, encodeAsset, decodeAsset, check }) => {
    async function capture() {
      const st = studio.getState();
      const image = st.customImage;
      const project = {
        snapshot: studio.exportSnapshot(), time: st.t, editing: st.editingSeqIndex, single: st.previewSingleMove,
        dual: structuredClone(st.dualCam), mode: activeOutputMode, model: activeModel, style: activePromptStyle,
        scene: $("scene-input").value, prompt: isManualPromptEdit ? $("prompt-output").value : null,
        depth: depthSettings(), duration: $("previs-duration").value,
        frame: activeVfAspect, thirds: showVfThirds, bridge: includePrevisBridge,
      };
      if (image) {
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        canvas.getContext("2d").drawImage(image, 0, 0);
        const blob = await new Promise((done) => canvas.toBlob(done, "image/png"));
        check(blob);
        project.image = await encodeAsset(blob);
      }
      return project;
    }

    async function restore(p) {
      const s = p.snapshot;
      const known = (list, id) => list.some((v) => v.id === id);
      const numbers = (item, keys) => keys.every((k) => Number.isFinite(item[k]) && Math.abs(item[k]) < 1e6);
      const validCamera = (slot) => known(Studio3D.MOVES, slot.moveId) &&
        numbers(slot, ["dragYaw", "dragPitch", "dragZoomScale", "baseLensMm", "speed"]);
      check(s.version === 1 && validCamera(s) && numbers(s, ["heroX", "heroZ", "heroRotDeg"]));
      check(known(Studio3D.SUBJECTS, s.subjectId) || (s.subjectId === "custom" && p.image));
      check(Array.isArray(s.sceneProps) && s.sceneProps.length <= studio.MAX_STAGE_PROPS && s.sceneProps.every((item) =>
        known(Studio3D.SCENE_PROPS, item.type) && numbers(item, ["x", "y", "z", "rotDeg", "scale"]) &&
        (!item.pose || known(Studio3D.POSES, item.pose)) && (!item.motion || known(Studio3D.MOTIONS, item.motion))));
      check(Array.isArray(s.sequence) && s.sequence.length <= 8 && s.sequence.every((item) =>
        known(Studio3D.MOVES, item.moveId) && numbers(item, ["yaw", "pitch", "zoomScale", "duration", "transition"]) && item.duration > 0));
      check(Array.isArray(s.atmospheres) && s.atmospheres.every((id) => known(I18N.ATMOSPHERES, id)));
      check(typeof p.scene === "string" && (p.prompt === null || typeof p.prompt === "string"));
      check(typeof p.single === "boolean" && Number.isInteger(p.editing) && p.editing >= -1 && p.editing < s.sequence.length);
      check(numbers(p, ["time"]) && ["image", "video"].includes(p.mode) && ["natural", "structured", "concise", "still"].includes(p.style));
      check(["16:9", "9:16", "2.39:1", "4:5", "1:1"].includes(p.frame) && (p.model === "Pure" || known(MODELS, p.model)));
      check(["16:9", "9:16"].includes(p.depth.aspect) && Number.isFinite(p.depth.brightness) &&
        p.depth.brightness >= 0.4 && p.depth.brightness <= 1.6 && typeof p.depth.invert === "boolean");
      check([...$("previs-duration").options].some((opt) => opt.value === p.duration));
      const dual = p.dual;
      check(["A", "B"].includes(dual.activeSlot) && ["side", "wipe"].includes(dual.layout) && numbers(dual, ["wipeRatio"]));
      check(typeof dual.enabled === "boolean" && typeof dual.sync === "boolean" && dual.wipeRatio >= 0 && dual.wipeRatio <= 1);
      check(dual.otherSlot ? validCamera(dual.otherSlot) : !dual.enabled);
      const image = p.image ? new Image() : null;
      if (image) {
        const url = URL.createObjectURL(decodeAsset(p.image));
        try { image.src = url; await image.decode(); }
        finally { URL.revokeObjectURL(url); }
      }
      cancelPreview();
      cnPreviewBar.hidden = true;
      if (customPhotoUrl) URL.revokeObjectURL(customPhotoUrl);
      customPhotoUrl = null;
      hasCustomPhoto = Boolean(image);
      $("btn-clear-photo").hidden = !image;
      $("custom-photo-file").value = "";
      studio.setCustomImage(image);
      studio.applySnapshot(s, { project: p });
      userManualPaused = true;
      autoPausedForEdit = false;
      activeUserPresetId = null;
      selectedAtmos = new Set(s.atmospheres);
      activeModel = p.model;
      activeVfAspect = p.frame;
      showVfThirds = Boolean(p.thirds);
      includePrevisBridge = Boolean(p.bridge);
      for (const [id, on] of [["btn-vf-thirds", showVfThirds], ["btn-previs-bridge", includePrevisBridge]]) {
        $(id).classList.toggle("is-active", on);
        $(id).setAttribute("aria-pressed", String(on));
      }
      document.querySelectorAll("[data-vf-aspect]").forEach((b) => b.classList.toggle("is-active", b.dataset.vfAspect === p.frame));
      $("scene-input").value = p.scene;
      $("depth-brightness").value = Math.round(p.depth.brightness * 100);
      $("depth-value").textContent = $("depth-brightness").value + "%";
      $("depth-invert").checked = Boolean(p.depth.invert);
      $("previs-aspect").value = p.depth.aspect;
      lastVideoPromptStyle = p.mode === "video" ? p.style : "natural";
      setOutputMode(p.mode);
      renderAtmospheres();
      renderModels();
      renderStudioControls();
      renderLongtakeBar();
      renderUserPresets();
      $("previs-duration").value = p.duration;
      updateTranslateHint();
      isManualPromptEdit = p.prompt !== null;
      if (isManualPromptEdit) $("prompt-output").value = p.prompt;
      updateStudioPrompt();
    }
    bindProjects("camera", capture, restore, projectMessage, showToast);
  });

  // Boot 3D Studio
  studio = Studio3D.create($("studio-canvas"), $("studio-mini"), () => {
    if (studio && studio.getState().dragging) isManualPromptEdit = false;
    if (studio && (studio.getState().sequence || []).length > 0) renderLongtakeBar();
    if (studio) renderDualCamBar();
    if (studio) renderStageBuilder();
    updateStudioPrompt();
  });
  renderDualCamBar();
  renderUserPresets();
  renderStageBuilder();
  applyLanguage(activeLang);
  applySharedPresetFromUrl();
  updateDirectorViewfinder();
})();
