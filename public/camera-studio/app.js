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

  // ==================== CUSTOM I2V PHOTO STAND ====================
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
    const cameraOnlyPrompt = parts.filter(Boolean).join(" ");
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
      const assembled = [cleanScene, cameraOnlyPrompt, atmosPrompt, modelObj?.suffix || ""].filter(Boolean).join(" ");
      $("prompt-output").value = assembled;
    }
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

    // Show 4 mannequin pose pills only when 3D Mannequin subject is active
    const poseStrip = $("pose-strip-group");
    if (poseStrip) {
      poseStrip.hidden = st.subjectId !== "human";
      $("studio-poses").querySelectorAll("[data-pose]").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.pose === (st.poseId || "neutral"));
      });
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
  function applyLanguage(lang) {
    if (!I18N.SUPPORTED_LANGS.includes(lang)) lang = "ko";
    activeLang = lang;
    try { localStorage.setItem("cineprompt.lang", lang); } catch {}
    document.documentElement.lang = I18N.HTML_LANG[lang] || lang;

    const d = ui();
    document.title = d.pageTitle;

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.dataset.i18n;
      if (typeof d[key] === "string") el.textContent = d[key];
    });

    $("scene-input").placeholder = d.scenePlaceholder;
    $("move-search").placeholder = d.searchPlaceholder;

    $("lang-pills").querySelectorAll("[data-lang]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.lang === lang);
    });

    if (studio) {
      const playing = studio.getState().playing;
      $("studio-play-btn").textContent = playing ? d.playOn : d.playOff;
      studio.setLang(lang);
    }

    updateThemeButton();
    renderAtmospheres();
    renderModels();
    renderStudioControls();
    updateStudioPrompt();
    updateTranslateHint();
  }

  // ==================== EVENT BINDINGS ====================
  $("lang-pills").querySelectorAll("[data-lang]").forEach((btn) => {
    btn.addEventListener("click", () => applyLanguage(btn.dataset.lang));
  });

  $("theme-toggle-btn").addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    setTheme(next);
  });

  window.addEventListener("storage", (e) => {
    if (e.key === "ai-photo-upscale.theme" && e.newValue) setTheme(e.newValue);
  });
  window.addEventListener("message", (e) => {
    const msg = e.data;
    if (!msg || typeof msg !== "object") return;
    if ((msg.type === "theme" || msg.type === "set-theme") && (msg.theme === "light" || msg.theme === "dark")) setTheme(msg.theme);
    if (msg.type === "lang" && I18N.SUPPORTED_LANGS.includes(msg.lang)) applyLanguage(msg.lang);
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

  // 3D Pre-vis Video Export (clean WebGL + optional Weather FX, zero HUD/minimap)
  const previsBtn = $("btn-export-previs");
  previsBtn?.addEventListener("click", async () => {
    if (!studio?.exportPrevisVideo || previsBtn.disabled) return;
    const aspect = $("previs-aspect")?.value || "16:9";
    const durationSec = Number($("previs-duration")?.value || 5);
    const origText = previsBtn.textContent;
    previsBtn.disabled = true;
    previsBtn.textContent = "렌더링 중 0%";
    try {
      const result = await studio.exportPrevisVideo({
        aspect,
        durationSec,
        onProgress: (pct) => {
          previsBtn.textContent = `렌더링 중 ${pct}%`;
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
      showToast(`3D 프리비즈 영상 저장 완료 (${result.ext.toUpperCase()} · ${result.sizeKb}KB)`);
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

  // Prompt Style Toggle (Concise / Natural / Detailed)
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
      studio.setPose(btn.dataset.pose);
      renderStudioControls();
    });
  });

  $("move-search").addEventListener("input", renderStudioControls);

  $("studio-play-btn").addEventListener("click", () => {
    const playing = studio.togglePlay();
    const btn = $("studio-play-btn");
    btn.classList.toggle("is-on", playing);
    btn.setAttribute("aria-pressed", String(playing));
    btn.textContent = playing ? ui().playOn : ui().playOff;
  });

  $("studio-reset-btn").addEventListener("click", () => {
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
    const clamped = Math.max(0.57, Math.min(1.82, Number(factor) || 1));
    studio.setZoomScale(1 / clamped);
  };
  $("side-zoom").addEventListener("input", (e) => setZoomByFactor(e.target.value));
  $("btn-zoom-out").addEventListener("click", () => setZoomByFactor((1 / (studio.getState().dragZoomScale || 1)) - 0.18));
  $("btn-zoom-in").addEventListener("click", () => setZoomByFactor((1 / (studio.getState().dragZoomScale || 1)) + 0.18));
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
    copyText($("prompt-camera").textContent, ui().copyCamToast, e.currentTarget, ui().copySmall);
  });

  $("btn-copy-atmos").addEventListener("click", (e) => {
    const box = $("prompt-atmos");
    if (box.classList.contains("is-empty") || selectedAtmos.size === 0) {
      showToast(ui().toastNoAtmos);
      return;
    }
    copyText(box.textContent, ui().copyAtmosToast, e.currentTarget, ui().copySmall);
  });

  $("btn-copy-main").addEventListener("click", (e) => {
    copyText($("prompt-output").value, ui().copyToast, e.currentTarget, ui().copyBtn);
  });

  // Boot 3D Studio
  studio = Studio3D.create($("studio-canvas"), $("studio-mini"), () => {
    if (studio && studio.getState().dragging) isManualPromptEdit = false;
    updateStudioPrompt();
  });
  applyLanguage(activeLang);
})();
