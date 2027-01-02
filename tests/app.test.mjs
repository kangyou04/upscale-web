import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import worker from "../worker.mjs";
import { parseProject, decodeAsset } from "../public/js/studio-project.js";
import { COPY, detectPreferredLang, resolveLangFromPath } from "../src/i18n.mjs";
import { inspectImageMetadata, stripPngChunksLossless } from "../public/js/metadata-inspector.js";
import {
  computeCompareSplitX,
  getCompareCardLabels,
  normalizeCompareSplitPercent,
  resolveCompareCardDimensions,
} from "../public/js/compare-card.js";
import {
  COMPRESS_FORMATS,
  COMPRESS_MAX_EDGE_PRESETS,
  COMPRESS_TARGET_KB_PRESETS,
  compressImageInBrowser,
  computeResizeDimensions,
  encodeQuantizedPngBytes,
  formatByteSize,
  formatToMime,
  normalizeCompressFormat,
  summarizeCompression,
} from "../public/js/image-compressor.js";
import {
  CUTOUT_ASPECTS,
  CUTOUT_BACKGROUNDS,
  computeCutoutPlacement,
  findAlphaBoundingBox,
  isCutoutPassthrough,
  normalizeHexColor,
} from "../public/js/cutout-studio.js";
import { buildConstantFpsTicks, computeQualityBitrate, toEvenDim } from "../public/js/fast-mp4.js";
import { clampDelaySec, summarizeMultiTiming } from "../public/motion-gif/timing.js";
import { decodeGifBytesFallback } from "../public/motion-gif/gif-decoder.js";
import {
  DEFAULT_VIDEO_FPS,
  FRAME_EXPORT_FORMATS,
  buildExtractedFrameFilename,
  clampFrameTimestamp,
  computeSafeLastFrameTime,
  formatFrameTimecode,
  frameFormatToMime,
  normalizeFrameFormat,
  stepFrameTimestamp,
} from "../public/motion-gif/frame-extractor.js";
import { I18N as MOTION_GIF_I18N, SEO_LANDING_COPY } from "../public/motion-gif/i18n.js";

const ENV = {
  SITE_ORIGIN: "https://upscale.example.com",
  KANDINSKY_SPACE_URL: "https://kangyou04-ai-photo-upscale.hf.space",
  GOOGLE_SITE_VERIFICATION: "google-token-test",
  NAVER_SITE_VERIFICATION: "naver-token-test",
};

test("language helpers resolve paths and Accept-Language headers", () => {
  assert.equal(resolveLangFromPath("/"), "ko");
  assert.equal(resolveLangFromPath("/en/"), "en");
  assert.equal(resolveLangFromPath("/ja"), "ja");
  assert.equal(resolveLangFromPath("/zh"), "zh");
  assert.equal(resolveLangFromPath("/unknown"), "ko");

  assert.equal(detectPreferredLang("en-US,en;q=0.9"), "en");
  assert.equal(detectPreferredLang("ja-JP,ja;q=0.9"), "ja");
  assert.equal(detectPreferredLang("zh-CN,zh;q=0.9"), "zh");
  assert.equal(detectPreferredLang("fr-FR,de;q=0.8"), "ko");
});

test("home routes return localized SSR HTML with full SEO metadata", async () => {
  const cases = [
    ["/", "ko", "AI 사진 업스케일", "https://upscale.example.com/"],
    ["/en", "en", "AI Photo Upscale", "https://upscale.example.com/en"],
    ["/ja", "ja", "AI写真アップスケール", "https://upscale.example.com/ja"],
    ["/zh", "zh-CN", "AI 图片超清放大", "https://upscale.example.com/zh"],
  ];

  for (const [pathname, htmlLang, brandText, canonical] of cases) {
    const res = await worker.fetch(new Request(`https://upscale.example.com${pathname}`), ENV);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, new RegExp(`<html lang="${htmlLang}">`));
    assert.ok(html.includes(brandText), `missing brand text for ${pathname}`);
    assert.ok(html.includes(`<link rel="canonical" href="${canonical}">`), `missing canonical for ${pathname}`);
    assert.ok(html.includes('hreflang="ko"'));
    assert.ok(html.includes('hreflang="en"'));
    assert.ok(html.includes('hreflang="ja"'));
    assert.ok(html.includes('hreflang="zh-Hans"'));
    assert.ok(html.includes('name="google-site-verification" content="google-token-test"'));
    assert.ok(html.includes('name="naver-site-verification" content="naver-token-test"'));
    assert.ok(!html.includes('content="Gradio"'), "Gradio default OG tag must not exist");
    assert.ok(!html.includes('content="{url}"'), "Unexpanded {url} placeholder must not exist");
    const visibleHtml = html.replace(/<script id="boot-config"[\s\S]*?<\/script>/, "");
    assert.ok(!visibleHtml.includes("Real-ESRGAN"), `Model name Real-ESRGAN must not appear on ${pathname}`);
    assert.ok(!visibleHtml.includes("Kandinsky"), `Model name Kandinsky must not appear on ${pathname}`);
    assert.ok(!visibleHtml.includes("ImageSR"), `Model name ImageSR must not appear on ${pathname}`);
  }
});

test("robots.txt, sitemap.xml, privacy, licenses, and health endpoints respond cleanly", async () => {
  const robotsRes = await worker.fetch(new Request("https://upscale.example.com/robots.txt"), ENV);
  assert.equal(robotsRes.status, 200);
  const robots = await robotsRes.text();
  assert.ok(robots.includes("Sitemap: https://upscale.example.com/sitemap.xml"));

  const sitemapRes = await worker.fetch(new Request("https://upscale.example.com/sitemap.xml"), ENV);
  assert.equal(sitemapRes.status, 200);
  const sitemap = await sitemapRes.text();
  for (const loc of ["/", "/en", "/ja", "/zh", "/privacy", "/licenses"]) {
    assert.ok(sitemap.includes(`<loc>https://upscale.example.com${loc}</loc>`));
  }

  const privacyRes = await worker.fetch(new Request("https://upscale.example.com/privacy"), ENV);
  assert.equal(privacyRes.status, 200);
  assert.ok((await privacyRes.text()).includes("개인정보처리방침"));

  const licensesRes = await worker.fetch(new Request("https://upscale.example.com/licenses"), ENV);
  assert.equal(licensesRes.status, 200);
  const licensesHtml = await licensesRes.text();
  assert.ok(licensesHtml.includes("BSD-3-Clause"));
  assert.ok(licensesHtml.includes("MIT License"));
  assert.ok(!licensesHtml.includes("Kandinsky"));
  assert.ok(!licensesHtml.includes("BiRefNet"));
  assert.ok(!licensesHtml.includes("FLUX"));

  const healthRes = await worker.fetch(new Request("https://upscale.example.com/api/health"), ENV);
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assert.equal(health.ok, true);
  assert.equal(health.kandinskyBackend, "hf");
  assert.deepEqual(health.engines, ["webgpu", "kandinsky"]);

  const methodRes = await worker.fetch(new Request("https://upscale.example.com/api/kandinsky/enhance"), ENV);
  assert.equal(methodRes.status, 405);

  const unconfiguredRes = await worker.fetch(
    new Request("https://upscale.example.com/api/kandinsky/enhance", { method: "POST" }),
    ENV,
  );
  assert.equal(unconfiguredRes.status, 503);
});

test("server-side per-IP daily AI 2.0 quota enforces 2 runs/day across enhance and remove-bg", async () => {
  const ai20Env = {
    ...ENV,
    KANDINSKY_BACKEND: "cloudrun",
    KANDINSKY_CLOUDRUN_URL: "https://gpu.example.com",
    KANDINSKY_API_KEY: "test-secret-key",
    AI20_DAILY_LIMIT: "2",
  };
  const ipA = "203.0.113.10";
  const ipB = "203.0.113.20";

  // Initial quota for IP A is 2 remaining
  const q0 = await worker.fetch(
    new Request("https://upscale.example.com/api/ai20/quota", {
      headers: { "cf-connecting-ip": ipA },
    }),
    ai20Env,
  );
  assert.equal(q0.status, 200);
  const q0Body = await q0.json();
  assert.equal(q0Body.ok, true);
  assert.equal(q0Body.limit, 2);
  assert.equal(q0Body.used, 0);
  assert.equal(q0Body.remaining, 2);

  let upstreamCalls = 0;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    upstreamCalls += 1;
    return new Response(new Uint8Array([137, 80, 78, 71]), {
      status: 200,
      headers: { "content-type": "image/png" },
    });
  };

  try {
    // 1st call (enhance) succeeds -> remaining 1
    const r1 = await worker.fetch(
      new Request("https://upscale.example.com/api/kandinsky/enhance", {
        method: "POST",
        headers: { "cf-connecting-ip": ipA, "content-type": "multipart/form-data; boundary=x" },
        body: "--x--",
      }),
      ai20Env,
    );
    assert.equal(r1.status, 200);
    assert.equal(r1.headers.get("x-ai20-remaining"), "1");
    assert.equal(upstreamCalls, 1);

    // 2nd call (remove-bg, shared quota) succeeds -> remaining 0
    const r2 = await worker.fetch(
      new Request("https://upscale.example.com/api/remove-bg", {
        method: "POST",
        headers: { "cf-connecting-ip": ipA, "content-type": "multipart/form-data; boundary=x" },
        body: "--x--",
      }),
      ai20Env,
    );
    assert.equal(r2.status, 200);
    assert.equal(r2.headers.get("x-ai20-remaining"), "0");
    assert.equal(upstreamCalls, 2);

    // 3rd call from same IP A is blocked with HTTP 429 before calling upstream
    const r3 = await worker.fetch(
      new Request("https://upscale.example.com/api/kandinsky/enhance", {
        method: "POST",
        headers: { "cf-connecting-ip": ipA, "content-type": "multipart/form-data; boundary=x" },
        body: "--x--",
      }),
      ai20Env,
    );
    assert.equal(r3.status, 429);
    const r3Body = await r3.json();
    assert.equal(r3Body.error, "AI20_DAILY_LIMIT");
    assert.equal(r3Body.remaining, 0);
    assert.equal(upstreamCalls, 2);

    // Quota endpoint for IP A reports 0 remaining
    const qAfter = await worker.fetch(
      new Request("https://upscale.example.com/api/ai20/quota", {
        headers: { "cf-connecting-ip": ipA },
      }),
      ai20Env,
    );
    const qAfterBody = await qAfter.json();
    assert.equal(qAfterBody.used, 2);
    assert.equal(qAfterBody.remaining, 0);

    // Different IP B still has full 2 remaining
    const qB = await worker.fetch(
      new Request("https://upscale.example.com/api/ai20/quota", {
        headers: { "cf-connecting-ip": ipB },
      }),
      ai20Env,
    );
    const qBBody = await qB.json();
    assert.equal(qBBody.remaining, 2);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("private feedback API stores messages privately and enforces admin auth", async () => {
  const fbEnv = { ...ENV, FEEDBACK_ADMIN_KEY: "secret-admin-pass-123" };

  // Unauthorized admin read is blocked
  const unauth = await worker.fetch(new Request("https://upscale.example.com/api/admin/feedback"), fbEnv);
  assert.equal(unauth.status, 401);

  // Too-short message rejected
  const bad = await worker.fetch(
    new Request("https://upscale.example.com/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "198.51.100.5" },
      body: JSON.stringify({ message: "hi" }),
    }),
    fbEnv,
  );
  assert.equal(bad.status, 400);

  // Valid submission succeeds
  const postRes = await worker.fetch(
    new Request("https://upscale.example.com/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "198.51.100.5" },
      body: JSON.stringify({ category: "idea", app: "lyric", lang: "ko", contact: "test@example.com", message: "가사 폰트 크기 옵션도 있으면 좋겠어요" }),
    }),
    fbEnv,
  );
  assert.equal(postRes.status, 201);

  // Authorized admin reads the private message
  const listRes = await worker.fetch(
    new Request("https://upscale.example.com/api/admin/feedback", {
      headers: { authorization: "Bearer secret-admin-pass-123" },
    }),
    fbEnv,
  );
  assert.equal(listRes.status, 200);
  const listData = await listRes.json();
  assert.equal(listData.ok, true);
  assert.equal(listData.items.length, 1);
  assert.equal(listData.items[0].message, "가사 폰트 크기 옵션도 있으면 좋겠어요");

  // Authorized admin deletes the message
  const delRes = await worker.fetch(
    new Request(`https://upscale.example.com/api/admin/feedback?key=${encodeURIComponent(listData.items[0].key)}`, {
      method: "DELETE",
      headers: { authorization: "Bearer secret-admin-pass-123" },
    }),
    fbEnv,
  );
  assert.equal(delRes.status, 200);

  // Admin HTML page renders with noindex header
  const adminPage = await worker.fetch(new Request("https://upscale.example.com/admin/feedback"), fbEnv);
  assert.equal(adminPage.status, 200);
  assert.equal(adminPage.headers.get("x-robots-tag"), "noindex, nofollow");
  const adminHtml = await adminPage.text();
  assert.match(adminHtml, /name="robots" content="noindex, nofollow"/);
  assert.doesNotMatch(adminHtml, /<script[^>]+src=|sessionStorage\.(getItem|setItem)/);
});

test("security hardening: GPU origin/type checks, feedback size cap, and admin auth rate limit", async () => {
  const secEnv = {
    ...ENV,
    KANDINSKY_BACKEND: "cloudrun",
    KANDINSKY_CLOUDRUN_URL: "https://gpu.example.com",
    KANDINSKY_API_KEY: "test-secret-key",
    FEEDBACK_ADMIN_KEY: "admin-key-xyz",
  };

  // Cross-origin GPU request is rejected with 403
  const badOrigin = await worker.fetch(
    new Request("https://upscale.example.com/api/kandinsky/enhance", {
      method: "POST",
      headers: { origin: "https://evil.attacker.test", "content-type": "image/png" },
      body: new Uint8Array([1, 2, 3]),
    }),
    secEnv,
  );
  assert.equal(badOrigin.status, 403);

  // Non-image content-type to GPU endpoint is rejected with 415
  const badType = await worker.fetch(
    new Request("https://upscale.example.com/api/remove-bg", {
      method: "POST",
      headers: { origin: "https://upscale.example.com", "content-type": "application/json" },
      body: "{}",
    }),
    secEnv,
  );
  assert.equal(badType.status, 415);

  // Oversized feedback payload (>16KB) is rejected with 413
  const bigFb = await worker.fetch(
    new Request("https://upscale.example.com/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: "a".repeat(20_000) }),
    }),
    secEnv,
  );
  assert.equal(bigFb.status, 413);

  // Admin brute-force attempts trigger 429 after 10 failures
  for (let i = 0; i < 10; i += 1) {
    const r = await worker.fetch(
      new Request("https://upscale.example.com/api/admin/feedback", {
        headers: { "cf-connecting-ip": "198.51.100.77", authorization: "Bearer wrong" },
      }),
      secEnv,
    );
    assert.equal(r.status, 401);
  }
  const locked = await worker.fetch(
    new Request("https://upscale.example.com/api/admin/feedback", {
      headers: { "cf-connecting-ip": "198.51.100.77", authorization: "Bearer wrong" },
    }),
    secEnv,
  );
  assert.equal(locked.status, 429);
});

test("security & config regressions: feedback origin/type/honeypot/limit, admin 503/400, GPU 502/nosniff, Umami dedup, CLOUDRUN_API_KEY", async () => {
  const secEnv = {
    ...ENV,
    UMAMI_WEBSITE_ID: "test-umami-id",
    KANDINSKY_BACKEND: "cloudrun",
    CLOUDRUN_API_KEY: "sg-cloudrun-only-key",
    FEEDBACK_ADMIN_KEY: "admin-key-check",
  };

  // Umami script tag appears only once even when UMAMI_WEBSITE_ID is set
  const homeRes = await worker.fetch(new Request("https://upscale.example.com/"), secEnv);
  const homeHtml = await homeRes.text();
  assert.equal((homeHtml.match(/data-website-id=/g) || []).length, 1);

  // CLOUDRUN_API_KEY alone resolves backend to cloudrun in /api/health
  const healthRes = await worker.fetch(new Request("https://upscale.example.com/api/health"), secEnv);
  const healthJson = await healthRes.json();
  assert.equal(healthJson.kandinskyBackend, "cloudrun");

  // Cross-origin /api/feedback blocked (403)
  const badOriginFb = await worker.fetch(
    new Request("https://upscale.example.com/api/feedback", {
      method: "POST",
      headers: { origin: "https://evil.attacker.test", "content-type": "application/json" },
      body: JSON.stringify({ message: "cross origin spam" }),
    }),
    secEnv,
  );
  assert.equal(badOriginFb.status, 403);

  // Non-JSON /api/feedback blocked (415)
  const badTypeFb = await worker.fetch(
    new Request("https://upscale.example.com/api/feedback", {
      method: "POST",
      headers: { origin: "https://upscale.example.com", "content-type": "text/plain" },
      body: JSON.stringify({ message: "plain text spam" }),
    }),
    secEnv,
  );
  assert.equal(badTypeFb.status, 415);

  // Honeypot silently returns 200 without storing
  const hpRes = await worker.fetch(
    new Request("https://upscale.example.com/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "198.51.100.88" },
      body: JSON.stringify({ website: "https://spam.bot", message: "bot message here" }),
    }),
    secEnv,
  );
  assert.equal(hpRes.status, 200);

  // Daily feedback rate limit (5/day -> 6th returns 429)
  for (let i = 0; i < 5; i += 1) {
    const r = await worker.fetch(
      new Request("https://upscale.example.com/api/feedback", {
        method: "POST",
        headers: { "content-type": "application/json", "cf-connecting-ip": "198.51.100.91" },
        body: JSON.stringify({ message: `valid feedback #${i + 1}` }),
      }),
      secEnv,
    );
    assert.equal(r.status, 201);
  }
  const rateLimited = await worker.fetch(
    new Request("https://upscale.example.com/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "198.51.100.91" },
      body: JSON.stringify({ message: "sixth feedback today" }),
    }),
    secEnv,
  );
  assert.equal(rateLimited.status, 429);

  // Admin returns 503 when FEEDBACK_ADMIN_KEY is missing
  const noKeyAdmin = await worker.fetch(
    new Request("https://upscale.example.com/api/admin/feedback"),
    { ...ENV },
  );
  assert.equal(noKeyAdmin.status, 503);

  // Admin DELETE rejects keys without fb: prefix
  const badDelKey = await worker.fetch(
    new Request("https://upscale.example.com/api/admin/feedback?key=other:123", {
      method: "DELETE",
      headers: { authorization: "Bearer admin-key-check" },
    }),
    secEnv,
  );
  assert.equal(badDelKey.status, 400);

  // GPU proxy returns 502 JSON on upstream fetch failure and sanitizes text/html with nosniff
  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => {
      throw new Error("network down");
    };
    const proxyFail = await worker.fetch(
      new Request("https://upscale.example.com/api/kandinsky/enhance", {
        method: "POST",
        headers: { origin: "https://upscale.example.com", "content-type": "image/png" },
        body: new Uint8Array([1, 2, 3]),
      }),
      secEnv,
    );
    assert.equal(proxyFail.status, 502);

    globalThis.fetch = async () =>
      new Response("<html>bad gateway</html>", {
        status: 502,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    const proxyHtml = await worker.fetch(
      new Request("https://upscale.example.com/api/kandinsky/enhance", {
        method: "POST",
        headers: { origin: "https://upscale.example.com", "content-type": "image/png" },
        body: new Uint8Array([1, 2, 3]),
      }),
      secEnv,
    );
    assert.equal(proxyHtml.headers.get("x-content-type-options"), "nosniff");
    assert.equal(proxyHtml.headers.get("content-type"), "application/octet-stream");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("inspectImageMetadata parses PNG tEXt AI prompt chunks and COPY has matching i18n keys", async () => {
  const koKeys = Object.keys(COPY.ko).sort();
  for (const lang of ["en", "ja", "zh"]) {
    assert.deepEqual(Object.keys(COPY[lang]).sort(), koKeys, `i18n key mismatch for ${lang}`);
  }

  // Minimal PNG with tEXt chunk: keyword "parameters" + NUL + prompt text
  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const enc = new TextEncoder();
  const payload = enc.encode("parameters\0masterpiece, studio portrait");
  const type = enc.encode("tEXt");
  const len = new Uint8Array(4);
  new DataView(len.buffer).setUint32(0, payload.length, false);
  const crc = new Uint8Array(4);
  const iend = new Uint8Array([0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
  const pngBytes = new Uint8Array(sig.length + 4 + 4 + payload.length + 4 + iend.length);
  let off = 0;
  for (const part of [sig, len, type, payload, crc, iend]) {
    pngBytes.set(part, off);
    off += part.length;
  }
  const report = await inspectImageMetadata(new Blob([pngBytes], { type: "image/png" }));
  assert.equal(report.format, "PNG");
  assert.ok(report.aiPrompts.length >= 1);
  assert.ok(report.aiPrompts[0].text.includes("masterpiece"));
});

test("motion-gif timing helpers clamp delays, summarize per-frame durations, and keep 4-lang i18n keys aligned", () => {
  // Clamping & 0.05s quantization
  assert.equal(clampDelaySec(0.01), 0.05);
  assert.equal(clampDelaySec(5.5), 3.0);
  assert.equal(clampDelaySec("bad", 0.4), 0.4);
  assert.equal(clampDelaySec(0.42), 0.4);

  // Per-frame variable durations summary (slow start -> fast end)
  const sum = summarizeMultiTiming([1.0, 0.55, 0.3, 0.2, 0.1]);
  assert.equal(sum.count, 5);
  assert.equal(sum.totalSec, 2.15);
  assert.equal(sum.firstSec, 1.0);
  assert.equal(sum.lastSec, 0.1);
  assert.equal(sum.isUniform, false);

  const sumUniform = summarizeMultiTiming([0.4, 0.4, 0.4]);
  assert.equal(sumUniform.isUniform, true);
  assert.equal(sumUniform.totalSec, 1.2);

  // Motion GIF 4-language i18n key parity
  const koKeys = Object.keys(MOTION_GIF_I18N.ko).sort();
  for (const lang of ["en", "ja", "zh"]) {
    assert.deepEqual(Object.keys(MOTION_GIF_I18N[lang]).sort(), koKeys, `motion-gif i18n mismatch for ${lang}`);
  }
});

test("gif-decoder fallback decodes a multi-frame animated GIF89a with exact colors and frame delays", () => {
  // Hand-built valid 2x2 2-frame GIF89a:
  // Global palette: index 0 = red (255,0,0), index 1 = blue (0,0,255)
  // Frame 1: delay 50cs (500ms), all red pixels (0,0,0,0) -> LZW minCodeSize=2, codes: clear(4),0,0,0,0,eoi(5)
  // Frame 2: delay 20cs (200ms), all blue pixels (1,1,1,1) -> LZW minCodeSize=2, codes: clear(4),1,1,1,1,eoi(5)
  // Bitstream for 3-bit codes [4,0,0,0,0,5]:
  //   4(100) + 0(000) + 0(000) + 0(000) + 0(000) + 5(101) = 18 bits:
  //   byte0 = 0b00000100 = 0x04, byte1 = 0b10000000 = 0x80 (wait: bits 0..2=100, 3..5=000, 6..8=000 -> byte0=0x04, bit8=0; bits 9..11=000, 12..14=000, 15..17=101 -> byte1=0x80, byte2=0x02)
  //   Let's pack programmatically so there is zero bit-math error!
  function packLzw(codes, initBits = 3) {
    let bits = 0, n = 0;
    const out = [];
    for (const c of codes) {
      bits |= (c << n);
      n += initBits;
      while (n >= 8) {
        out.push(bits & 0xff);
        bits >>= 8;
        n -= 8;
      }
    }
    if (n > 0) out.push(bits & 0xff);
    return out;
  }
  const f1Data = packLzw([4, 0, 0, 0, 0, 5], 3);
  const f2Data = packLzw([4, 1, 1, 1, 1, 5], 3);
  const bytes = new Uint8Array([
    0x47, 0x49, 0x46, 0x38, 0x39, 0x61, // GIF89a
    2, 0, 2, 0, 0x80, 0, 0,             // 2x2, GCT size 2
    255, 0, 0,  0, 0, 255,              // GCT: red, blue
    // Frame 1 GCE (delay = 50cs = 500ms)
    0x21, 0xf9, 4, 0x04, 50, 0, 0, 0,
    0x2c, 0, 0, 0, 0, 2, 0, 2, 0, 0,
    2, f1Data.length, ...f1Data, 0,
    // Frame 2 GCE (delay = 20cs = 200ms)
    0x21, 0xf9, 4, 0x04, 20, 0, 0, 0,
    0x2c, 0, 0, 0, 0, 2, 0, 2, 0, 0,
    2, f2Data.length, ...f2Data, 0,
    0x3b, // Trailer
  ]);

  const decoded = decodeGifBytesFallback(bytes);
  assert.equal(decoded.width, 2);
  assert.equal(decoded.height, 2);
  assert.equal(decoded.frames.length, 2);
  assert.equal(decoded.frames[0].delayMs, 500);
  assert.equal(decoded.frames[1].delayMs, 200);
  // Pixel (0,0) of frame 0 is red, frame 1 is blue
  assert.deepEqual(Array.from(decoded.frames[0].rgba.slice(0, 4)), [255, 0, 0, 255]);
  assert.deepEqual(Array.from(decoded.frames[1].rgba.slice(0, 4)), [0, 0, 255, 255]);
});

test("dedicated SEO tool routes serve unique localized metadata, initial modes, sitemap entries, and 404 boundaries", async () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const motionHtml = fs.readFileSync(path.join(testDir, "..", "public", "motion-gif", "index.html"), "utf8");
  const mockEnv = {
    ...ENV,
    ASSETS: {
      async fetch(req) {
        const u = new URL(req.url);
        if (u.pathname === "/motion-gif/index.html") {
          return new Response(motionHtml, {
            status: 200,
            headers: { "content-type": "text/html; charset=utf-8" },
          });
        }
        return new Response("Not Found", { status: 404 });
      },
    },
  };

  // Home-backed SEO routes (unique title, canonical, hreflang, initialMode, H1)
  const homeChecks = [
    ["/remove-bg", "remove-bg", "배경 제거", "https://upscale.example.com/remove-bg", "/en/remove-bg"],
    ["/en/ai-eraser", "erase", "Eraser", "https://upscale.example.com/en/ai-eraser", "/ja/ai-eraser"],
    ["/ja/photo-metadata", "metadata", "EXIF", "https://upscale.example.com/ja/photo-metadata", "/zh/photo-metadata"],
  ];
  const titles = new Set();
  for (const [route, mode, keyword, canonical, altHref] of homeChecks) {
    const res = await worker.fetch(new Request(`https://upscale.example.com${route}`), mockEnv);
    assert.equal(res.status, 200, `Expected 200 for ${route}`);
    const html = await res.text();
    const titleMatch = html.match(/<title>([^<]+)<\/title>/);
    assert.ok(titleMatch && titleMatch[1].includes(keyword), `Title missing keyword for ${route}`);
    assert.ok(!titles.has(titleMatch[1]), `Duplicate title for ${route}`);
    titles.add(titleMatch[1]);
    assert.ok(html.includes(`<link rel="canonical" href="${canonical}">`), `Missing canonical for ${route}`);
    assert.ok(html.includes(`href="https://upscale.example.com${altHref}"`), `Missing hreflang alt for ${route}`);
    assert.ok(html.includes(`"initialMode":"${mode}"`), `Missing initialMode ${mode} for ${route}`);
    assert.ok(html.includes("<h1>") && html.includes(keyword), `Missing localized H1 for ${route}`);
  }

  // Motion-GIF-backed SEO routes
  const gifChecks = [
    ["/gif-to-mp4", "gif2vid", "ko", "MP4", "https://upscale.example.com/gif-to-mp4"],
    ["/en/video-to-gif", "video", "en", "Video to GIF", "https://upscale.example.com/en/video-to-gif"],
    ["/zh/photo-to-gif", "multi", "zh", "多张图片合成 GIF", "https://upscale.example.com/zh/photo-to-gif"],
  ];
  for (const [route, mode, lang, keyword, canonical] of gifChecks) {
    const res = await worker.fetch(new Request(`https://upscale.example.com${route}`), mockEnv);
    assert.equal(res.status, 200, `Expected 200 for ${route}`);
    const html = await res.text();
    const titleMatch = html.match(/<title>([^<]+)<\/title>/);
    assert.ok(titleMatch && titleMatch[1].includes(keyword), `Title missing keyword for ${route}`);
    assert.ok(!titles.has(titleMatch[1]), `Duplicate title for ${route}`);
    titles.add(titleMatch[1]);
    assert.ok(html.includes('<base href="/motion-gif/" />'), `Missing base href for ${route}`);
    assert.ok(html.includes(`data-initial-mode="${mode}"`), `Missing data-initial-mode for ${route}`);
    assert.ok(html.includes(`data-ssr-lang="${lang}"`), `Missing data-ssr-lang for ${route}`);
    assert.ok(html.includes(`<link rel="canonical" href="${canonical}" />`), `Missing canonical for ${route}`);
    assert.ok(html.includes('"@type":"FAQPage"'), `Missing FAQPage JSON-LD for ${route}`);
    assert.ok(html.includes('data-seo-faq="1"'), `Missing matching SSR FAQ HTML body for ${route}`);
    assert.ok(html.includes('property="og:locale"'), `Missing og:locale for ${route}`);
  }

  // Trailing slash normalizes to canonical without slash
  const slashRes = await worker.fetch(new Request("https://upscale.example.com/gif-to-mp4/"), mockEnv);
  assert.equal(slashRes.status, 200);
  const slashHtml = await slashRes.text();
  assert.ok(slashHtml.includes('<link rel="canonical" href="https://upscale.example.com/gif-to-mp4" />'));

  // Unknown paths return 404 safely
  for (const bad of ["/en/unknown-tool", "/remove-bg/evil", "/gif-to-mp4/extra"]) {
    const badRes = await worker.fetch(new Request(`https://upscale.example.com${bad}`), mockEnv);
    assert.equal(badRes.status, 404, `Expected 404 for ${bad}`);
  }

  // Sitemap includes all 6 slugs x 4 languages (24 URLs)
  const smRes = await worker.fetch(new Request("https://upscale.example.com/sitemap.xml"), mockEnv);
  const smXml = await smRes.text();
  for (const slug of ["remove-bg", "ai-eraser", "photo-metadata", "gif-to-mp4", "video-to-gif", "photo-to-gif"]) {
    for (const prefix of ["", "/en", "/ja", "/zh"]) {
      assert.ok(smXml.includes(`<loc>https://upscale.example.com${prefix}/${slug}</loc>`), `Sitemap missing ${prefix}/${slug}`);
    }
  }

  // Motion-GIF SEO_LANDING_COPY 4-lang key parity & FAQ coverage
  for (const slug of ["gif-to-mp4", "video-to-gif", "photo-to-gif"]) {
    const koKeys = Object.keys(SEO_LANDING_COPY[slug].ko).sort();
    for (const lang of ["ko", "en", "ja", "zh"]) {
      assert.deepEqual(Object.keys(SEO_LANDING_COPY[slug][lang]).sort(), koKeys, `SEO_LANDING_COPY mismatch ${slug}/${lang}`);
      assert.ok(Array.isArray(SEO_LANDING_COPY[slug][lang].faq) && SEO_LANDING_COPY[slug][lang].faq.length >= 2, `Missing FAQ array for ${slug}/${lang}`);
    }
  }

  // 2nd Red-Team regressions: JA/ZH 4-lang parity, SEO steps/demo/share, POST -> 405, localhost Umami guard
  const jaEraserRes = await worker.fetch(new Request("https://upscale.example.com/ja/ai-eraser"), mockEnv);
  const jaEraserHtml = await jaEraserRes.text();
  assert.ok(jaEraserHtml.includes("AI画像消しゴム（人物・不要物・ロゴ除去）"), "JA extraCopy card missing");
  assert.ok(jaEraserHtml.includes("右下マーク自動選択"), "JA eraser button missing");
  assert.ok(jaEraserHtml.includes('"runBtnErase":"AI消しゴムを実行"'), "JA runBtnErase missing");
  assert.ok(jaEraserHtml.includes("seo-steps-section"), "JA 3-step guide missing");
  assert.ok(!jaEraserHtml.includes("Metadata Viewer &amp; Scrubber"), "English leakage in JA page");

  const zhMetaRes = await worker.fetch(new Request("https://upscale.example.com/zh/photo-metadata"), mockEnv);
  const zhMetaHtml = await zhMetaRes.text();
  assert.ok(zhMetaHtml.includes("元数据查看与一键清除"), "ZH extraCopy card missing");
  assert.ok(zhMetaHtml.includes("复制提示词"), "ZH metadata copy button missing");
  assert.ok(zhMetaHtml.includes('"runBtnMeta":"彻底清除元数据"'), "ZH runBtnMeta missing");
  assert.ok(!zhMetaHtml.includes("Metadata Viewer &amp; Scrubber"), "English leakage in ZH page");

  const removeBgRes = await worker.fetch(new Request("https://upscale.example.com/remove-bg"), mockEnv);
  const removeBgHtml = await removeBgRes.text();
  assert.ok(removeBgHtml.includes('class="mode-pill is-selected" data-mode="remove-bg"'), "SSR active mode pill mismatch");
  assert.ok(removeBgHtml.includes('"shareTitle":"무료 AI 배경 제거 공유하기"'), "Missing SEO shareTitle in bootConfig");

  const enGifRes = await worker.fetch(new Request("https://upscale.example.com/en/gif-to-mp4"), mockEnv);
  const enGifHtml = await enGifRes.text();
  assert.ok(enGifHtml.includes('data-seo-faq-idx="0"'), "Missing indexed SEO FAQ attribute");
  assert.ok(enGifHtml.includes('property="og:image:alt" content="Free GIF to MP4 Video Converter'), "Missing localized og:image:alt");

  const postHome = await worker.fetch(new Request("https://upscale.example.com/remove-bg", { method: "POST" }), mockEnv);
  assert.equal(postHome.status, 405);
  const postGif = await worker.fetch(new Request("https://upscale.example.com/gif-to-mp4", { method: "POST" }), mockEnv);
  assert.equal(postGif.status, 405);

  assert.ok(motionHtml.includes('location.hostname==="127.0.0.1"'), "motion-gif Umami script must skip localhost");
});

test("step 1 hardening: Cache-backed admin brute-force lockout, 20MB GPU cap, 8-app feedback tags, and privacy disclosures", async () => {
  const secEnv = {
    ...ENV,
    KANDINSKY_BACKEND: "cloudrun",
    KANDINSKY_CLOUDRUN_URL: "https://gpu.example.com",
    KANDINSKY_API_KEY: "test-secret-key",
    FEEDBACK_ADMIN_KEY: "admin-cache-key-999",
  };

  // 1. 21 MiB (> 20 MiB aligned backend limit) GPU upload is blocked at Worker edge with 413
  let upstreamHit = false;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    upstreamHit = true;
    return new Response("ok");
  };
  try {
    const over20Mb = await worker.fetch(
      new Request("https://upscale.example.com/api/kandinsky/enhance", {
        method: "POST",
        headers: {
          origin: "https://upscale.example.com",
          "content-type": "image/png",
          "content-length": String(21 * 1024 * 1024),
        },
        body: new Uint8Array([1]),
      }),
      secEnv,
    );
    assert.equal(over20Mb.status, 413);
    assert.equal(upstreamHit, false, "Worker must block >20MB upload before calling GPU upstream");
  } finally {
    globalThis.fetch = origFetch;
  }

  // 2. Cache API persistence for admin brute-force lockout & unlock on valid login
  const edgeCacheMap = new Map();
  const prevCaches = globalThis.caches;
  globalThis.caches = {
    default: {
      async match(req) {
        const hit = edgeCacheMap.get(req.url);
        return hit ? hit.clone() : undefined;
      },
      async put(req, res) {
        edgeCacheMap.set(req.url, res.clone());
      },
      async delete(req) {
        return edgeCacheMap.delete(req.url);
      },
    },
  };
  try {
    for (let i = 0; i < 10; i += 1) {
      const r = await worker.fetch(
        new Request("https://upscale.example.com/api/admin/feedback", {
          headers: { "cf-connecting-ip": "198.51.100.201", authorization: "Bearer wrong" },
        }),
        secEnv,
      );
      assert.equal(r.status, 401);
    }
    assert.equal(edgeCacheMap.size, 1, "Admin fail counter must persist in Edge Cache API");
    const locked = await worker.fetch(
      new Request("https://upscale.example.com/api/admin/feedback", {
        headers: { "cf-connecting-ip": "198.51.100.201", authorization: "Bearer admin-cache-key-999" },
      }),
      secEnv,
    );
    assert.equal(locked.status, 429, "11th attempt must remain locked even with valid key");

    // Different IP logs in cleanly after 2 failed tries and clears its fail counter in Edge Cache
    for (let i = 0; i < 2; i += 1) {
      const r = await worker.fetch(
        new Request("https://upscale.example.com/api/admin/feedback", {
          headers: { "cf-connecting-ip": "198.51.100.202", authorization: "Bearer wrong" },
        }),
        secEnv,
      );
      assert.equal(r.status, 401);
    }
    assert.equal(edgeCacheMap.size, 2);
    const okLogin = await worker.fetch(
      new Request("https://upscale.example.com/api/admin/feedback", {
        headers: { "cf-connecting-ip": "198.51.100.202", authorization: "Bearer admin-cache-key-999" },
      }),
      secEnv,
    );
    assert.equal(okLogin.status, 200);
    assert.equal(edgeCacheMap.size, 1, "Successful login must clear IP fail counter from Edge Cache");
  } finally {
    globalThis.caches = prevCaches;
  }

  // 3. Feedback accepts motion-gif & depth-3d app tags and uses 8-char hex UUID suffix
  for (const appId of ["motion-gif", "depth-3d"]) {
    const fbRes = await worker.fetch(
      new Request("https://upscale.example.com/api/feedback", {
        method: "POST",
        headers: { "content-type": "application/json", "cf-connecting-ip": "198.51.100.210" },
        body: JSON.stringify({ category: "idea", app: appId, lang: "ko", message: `${appId} 피드백 테스트입니다` }),
      }),
      secEnv,
    );
    assert.equal(fbRes.status, 201);
  }
  const adminListRes = await worker.fetch(
    new Request("https://upscale.example.com/api/admin/feedback", {
      headers: { "cf-connecting-ip": "198.51.100.211", authorization: "Bearer admin-cache-key-999" },
    }),
    secEnv,
  );
  const adminList = await adminListRes.json();
  const savedApps = adminList.items.map((it) => it.app);
  assert.ok(savedApps.includes("motion-gif") && savedApps.includes("depth-3d"));
  for (const it of adminList.items.filter((x) => x.app === "motion-gif" || x.app === "depth-3d")) {
    assert.match(it.key, /^fb:\d{13}:[0-9a-f]{8}$/);
  }

  // 4. Privacy & Admin HTML pages reflect clean plain-language disclosures and all 8 studio labels
  const privHtml = await (await worker.fetch(new Request("https://upscale.example.com/privacy"), secEnv)).text();
  for (const kw of ["자동 번역", "피드백", "localStorage"]) {
    assert.ok(privHtml.includes(kw), `/privacy missing disclosure for ${kw}`);
  }
  const adminHtml = await (await worker.fetch(new Request("https://upscale.example.com/admin/feedback"), secEnv)).text();
  assert.ok(adminHtml.includes('"motion-gif": "GIF·동영상"') && adminHtml.includes('"depth-3d": "3D 입체 영상"'));
});

test("step 2 quality-first & memory efficiency: BEN2 HD default preserved, no model-size/jargon clutter in UI, and single-buffer stream reader", async () => {
  const { fetchModelBytesWithCache } = await import("../public/js/bg-remover.js");

  // 1. Quality-first: BEN2 HD Standard remains the default selected cutout mode, with zero raw MB numbers or internal model names cluttered on UI pills/FAQ
  for (const route of ["/", "/en", "/ja", "/zh", "/remove-bg", "/en/remove-bg"]) {
    const res = await worker.fetch(new Request(`https://upscale.example.com${route}`), ENV);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(
      html.includes('class="option-pill is-selected" data-bg-model="ben2" role="radio" aria-checked="true"'),
      `Quality-first BEN2 must remain default selected cutout mode on ${route}`,
    );
    const visibleHtml = html.replace(/<script id="boot-config"[\s\S]*?<\/script>/, "");
    for (const clutter of ["209MB", "198MB", "336MB", "84MB", "BEN2", "ORMBG", "GFPGAN"]) {
      assert.ok(!visibleHtml.includes(clutter), `Unnecessary technical clutter "${clutter}" must not appear on ${route}`);
    }
  }

  // 2. Single-buffer stream reader preserves 100% bit-identical model bytes while halving peak memory
  const origFetch = globalThis.fetch;
  const chunkA = new Uint8Array(1048576).fill(0x11);
  const chunkB = new Uint8Array(1048576).fill(0x22);
  const progressEvents = [];
  globalThis.fetch = async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(chunkA);
        controller.enqueue(chunkB);
        controller.close();
      },
    });
    return new Response(stream, {
      status: 200,
      headers: { "content-length": String(chunkA.byteLength + chunkB.byteLength) },
    });
  };
  try {
    const bytes = await fetchModelBytesWithCache(
      "https://models.example.test/ben2-stream-test.onnx",
      undefined,
      (ev) => progressEvents.push(ev),
    );
    assert.equal(bytes.byteLength, 2 * 1048576);
    assert.equal(bytes[0], 0x11);
    assert.equal(bytes[1048576 - 1], 0x11);
    assert.equal(bytes[1048576], 0x22);
    assert.equal(bytes[2 * 1048576 - 1], 0x22);
    assert.ok(progressEvents.length >= 2);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("step 3 analytics, localhost Umami guards, WebCodecs fast-mp4 fidelity, and lossless image preservation", async () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const pubDir = path.join(testDir, "..", "public");

  // 1. All 6 standalone sub-studios block Umami script loading on 127.0.0.1 & localhost
  for (const studio of ["motion-gif", "camera-studio", "3d-studio", "lyric-music", "srt-studio", "depth-3d"]) {
    const html = fs.readFileSync(path.join(pubDir, studio, "index.html"), "utf8");
    assert.ok(
      html.includes('location.hostname==="127.0.0.1"') && html.includes('location.hostname==="localhost"'),
      `${studio}/index.html must guard Umami from firing on localhost`,
    );
  }

  // 2. Camera Studio recovers missing prompt-copy/preset/still analytics and drops redundant /api/analytics-config fetch
  const camApp = fs.readFileSync(path.join(pubDir, "camera-studio", "app.js"), "utf8");
  assert.ok(!camApp.includes("/api/analytics-config"), "camera-studio must not issue redundant /api/analytics-config fetch");
  for (const evName of ["camera_prompt_copy", "camera_export_still_png", "camera_preset_load"]) {
    assert.ok(camApp.includes(`"${evName}"`), `camera-studio missing analytics event ${evName}`);
  }
  assert.ok((camApp.match(/camera_prompt_copy/g) || []).length >= 4, "All 4 copy surfaces (main/camera/atmos/dual) must track camera_prompt_copy");

  // 3. Depth-3D uses @huggingface/transformers@4.3.2, wires /js/fast-mp4.js, and avoids SRGBColorSpace gamma crush on custom ShaderMaterial
  const depthHtml = fs.readFileSync(path.join(pubDir, "depth-3d", "index.html"), "utf8");
  assert.ok(depthHtml.includes("@huggingface/transformers@4.3.2"), "depth-3d must use transformers@4.3.2");
  assert.ok(!depthHtml.includes("@huggingface/transformers@3.5.1"), "stale transformers@3.5.1 must be removed");
  assert.ok(depthHtml.includes("/js/fast-mp4.js"), "depth-3d must wire /js/fast-mp4.js");
  assert.ok(!depthHtml.includes("imgTex.colorSpace = THREE.SRGBColorSpace"), "depth-3d custom ShaderMaterial must not double-darken sRGB photos");

  // 4. All 4 video exporters wire /js/fast-mp4.js with MediaRecorder fallback
  for (const rel of ["motion-gif/app.js", "3d-studio/app.js", "camera-studio/studio3d.js", "depth-3d/index.html"]) {
    const src = fs.readFileSync(path.join(pubDir, rel), "utf8");
    assert.ok(src.includes("/js/fast-mp4.js"), `${rel} must integrate /js/fast-mp4.js`);
    assert.ok(src.includes("MediaRecorder"), `${rel} must preserve MediaRecorder fallback`);
  }

  // 5. fast-mp4 helpers: even H.264 dimensions, quality-first adaptive bitrate floor, and exact variable-delay tick schedule
  assert.equal(toEvenDim(513), 514);
  assert.equal(toEvenDim(720), 720);
  assert.equal(toEvenDim(5), 16);
  assert.ok(computeQualityBitrate(512, 512, 30, 0) >= 5_000_000, "512p MP4 must maintain >= 5 Mbps quality floor");
  assert.ok(computeQualityBitrate(1920, 1080, 30, 8_000_000) >= 13_000_000, "1080p MP4 must scale up bitrate for crisp text/edges");

  const ticks = buildConstantFpsTicks(
    [
      { stepIndex: 0, durationMs: 500 },
      { stepIndex: 1, durationMs: 200 },
      { stepIndex: 2, durationMs: 100 },
    ],
    30,
  );
  // 500ms @ 30fps = 15 frames, 200ms = 6 frames, 100ms = 3 frames -> total 24 frames (0.80s exact)
  assert.equal(ticks.length, 24);
  assert.equal(ticks.filter((t) => t === 0).length, 15);
  assert.equal(ticks.filter((t) => t === 1).length, 6);
  assert.equal(ticks.filter((t) => t === 2).length, 3);

  // 6. Lossless PNG chunk scrubber removes tEXt AI prompts to 0 tags while preserving 100% bit-identical IDAT pixel bytes
  const enc = new TextEncoder();
  const makeChunk = (typeStr, dataBytes) => {
    const typeBytes = enc.encode(typeStr);
    const lenBuf = new Uint8Array(4);
    new DataView(lenBuf.buffer).setUint32(0, dataBytes.length, false);
    const crcBuf = new Uint8Array([0x12, 0x34, 0x56, 0x78]);
    const out = new Uint8Array(12 + dataBytes.length);
    out.set(lenBuf, 0);
    out.set(typeBytes, 4);
    out.set(dataBytes, 8);
    out.set(crcBuf, 8 + dataBytes.length);
    return out;
  };
  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = makeChunk("IHDR", new Uint8Array([0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]));
  const textChunk = makeChunk("tEXt", enc.encode("parameters\0secret promptSteps: 25"));
  const idatPayload = new Uint8Array([0x78, 0x9c, 0x63, 0xf8, 0xcf, 0xc0, 0xf0, 0x1f, 0x00, 0x05, 0x00, 0x01, 0xff]);
  const idat = makeChunk("IDAT", idatPayload);
  const iend = new Uint8Array([0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
  const dirtyPng = new Uint8Array(sig.length + ihdr.length + textChunk.length + idat.length + iend.length);
  let pos = 0;
  for (const p of [sig, ihdr, textChunk, idat, iend]) {
    dirtyPng.set(p, pos);
    pos += p.length;
  }

  const beforeMeta = await inspectImageMetadata(new Blob([dirtyPng], { type: "image/png" }));
  assert.equal(beforeMeta.totalFields, 1);

  const strippedBytes = stripPngChunksLossless(dirtyPng);
  assert.ok(strippedBytes instanceof Uint8Array);
  assert.equal(strippedBytes.byteLength, dirtyPng.byteLength - textChunk.byteLength);

  const afterMeta = await inspectImageMetadata(new Blob([strippedBytes], { type: "image/png" }));
  assert.equal(afterMeta.totalFields, 0);
  // Verify exact IDAT chunk bytes exist verbatim inside strippedBytes (0% pixel modification)
  let foundExactIdat = false;
  for (let i = 0; i <= strippedBytes.length - idat.length; i += 1) {
    let match = true;
    for (let j = 0; j < idat.length; j += 1) {
      if (strippedBytes[i + j] !== idat[j]) { match = false; break; }
    }
    if (match) { foundExactIdat = true; break; }
  }
  assert.equal(foundExactIdat, true, "Lossless PNG metadata strip must keep IDAT pixel stream 100% bit-identical");
});

test("step 4 unified 8-studio navigation, dark/light theme sync, and sub-studio canonical/JSON-LD SEO", async () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const pubDir = path.join(testDir, "..", "public");

  // 1. Main hub SSR topbar GNB & footer tools link all 8 studios across all 4 languages
  for (const [route, langCode] of [["/", "ko"], ["/en", "en"], ["/ja", "ja"], ["/zh", "zh"]]) {
    const res = await worker.fetch(new Request(`https://upscale.example.com${route}`), ENV);
    assert.equal(res.status, 200);
    const html = await res.text();
    for (const studioHref of [
      `/lyric-music/?lang=${langCode}`,
      `/srt-studio/?lang=${langCode}`,
      `/3d-studio/?lang=${langCode}`,
      `/camera-studio/?lang=${langCode}`,
      `/ideogram-studio/?lang=${langCode}`,
      `/motion-gif/?lang=${langCode}`,
      `/depth-3d/?lang=${langCode}`,
    ]) {
      assert.ok(html.includes(`href="${studioHref}"`), `${route} must link ${studioHref} in 8-studio navigation`);
    }
  }

  // 2. All 7 standalone sub-studios have canonical, og:url, favicon, valid WebApplication JSON-LD, theme persistence, and cross-studio links
  const standaloneStudios = [
    "motion-gif",
    "depth-3d",
    "camera-studio",
    "3d-studio",
    "lyric-music",
    "srt-studio",
    "ideogram-studio",
  ];
  for (const studio of standaloneStudios) {
    const html = fs.readFileSync(path.join(pubDir, studio, "index.html"), "utf8");
    assert.ok(
      html.includes(`<link rel="canonical" href="https://upscale-8yz.pages.dev/${studio}/"`),
      `${studio}/index.html missing canonical tag`,
    );
    assert.ok(
      html.includes(`content="https://upscale-8yz.pages.dev/${studio}/"`),
      `${studio}/index.html missing og:url tag`,
    );
    assert.ok(html.includes('rel="icon" href="/favicon.ico"'), `${studio}/index.html missing favicon`);
    assert.ok(html.includes("ai-photo-upscale.theme"), `${studio}/index.html must read shared theme key`);

    const ldMatches = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)];
    assert.equal(ldMatches.length, 1, `${studio}/index.html must contain exactly 1 JSON-LD block`);
    const parsedLd = JSON.parse(ldMatches[0][1]);
    assert.equal(parsedLd["@type"], "WebApplication");
    assert.equal(parsedLd.url, `https://upscale-8yz.pages.dev/${studio}/`);
  }

  // 3. Motion-GIF SEO routes replace #motion-gif-jsonld cleanly without duplicating JSON-LD blocks
  const motionHtml = fs.readFileSync(path.join(pubDir, "motion-gif", "index.html"), "utf8");
  const mockEnv = {
    ...ENV,
    ASSETS: {
      async fetch() {
        return new Response(motionHtml, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
      },
    },
  };
  for (const seoRoute of ["/gif-to-mp4", "/en/video-to-gif", "/ja/photo-to-gif"]) {
    const res = await worker.fetch(new Request(`https://upscale.example.com${seoRoute}`), mockEnv);
    assert.equal(res.status, 200);
    const html = await res.text();
    const ldBlocks = html.match(/<script[^>]*type="application\/ld\+json"[^>]*>/gi) || [];
    assert.equal(ldBlocks.length, 1, `${seoRoute} must have exactly 1 JSON-LD script tag (found ${ldBlocks.length})`);
  }

  // 4. Main hub forwards set-theme to all 5 embedded frames (including ideogramFrame) and motion-gif persists theme
  const hubJs = fs.readFileSync(path.join(pubDir, "js", "app.js"), "utf8");
  assert.ok(hubJs.includes('ideogramFrame?.contentWindow?.postMessage({ type: "set-theme"'), "hub app.js must sync theme to ideogramFrame");
  const motionJs = fs.readFileSync(path.join(pubDir, "motion-gif", "app.js"), "utf8");
  assert.ok(motionJs.includes('localStorage.setItem("ai-photo-upscale.theme"'), "motion-gif app.js must persist theme to localStorage");
});

test("step 5 4-language (KO/EN/JA/ZH) polish, zero '화면서' typos, localized sponsors, and zero runtime technical jargon", () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.join(testDir, "..");
  const pubDir = path.join(rootDir, "public");

  // 1. Zero '화면서' typos anywhere in camera-studio or src/public
  for (const rel of [
    "public/camera-studio/index.html",
    "public/camera-studio/i18n.js",
    "public/camera-studio/app.js",
    "public/js/app.js",
    "src/i18n.mjs",
  ]) {
    const content = fs.readFileSync(path.join(rootDir, rel), "utf8");
    assert.equal(content.includes("화면서"), false, `${rel} must not contain typo '화면서'`);
  }
  const camHtml = fs.readFileSync(path.join(pubDir, "camera-studio", "index.html"), "utf8");
  assert.ok(camHtml.includes("화면에서 위치 이동") && camHtml.includes("화면에서 방향 회전"));

  // 2. Runtime UI in public/js/app.js and public/depth-3d/index.html strips model/vendor jargon
  const hubAppJs = fs.readFileSync(path.join(pubDir, "js", "app.js"), "utf8");
  const rtDeclIdx = hubAppJs.indexOf("const RT = APP_RT_I18N[");
  const runUpscaleIdx = hubAppJs.indexOf("async function runUpscale()");
  assert.ok(rtDeclIdx > 0 && rtDeclIdx < runUpscaleIdx, "RT must be declared at module top-level before runUpscale/updateBatchModeChip");
  for (const jargon of ["GFPGAN 1.4", "YOLOFace", "애니6B", "Anime 6B", "BEN2 정밀", "ORMBG 고속"]) {
    assert.equal(hubAppJs.includes(jargon), false, `public/js/app.js must not expose runtime jargon '${jargon}'`);
  }

  const depthHtml = fs.readFileSync(path.join(pubDir, "depth-3d", "index.html"), "utf8");
  assert.equal(depthHtml.includes("Depth Anything V2"), false, "depth-3d UI must not expose 'Depth Anything V2'");
  assert.equal(depthHtml.includes("Three.js WebGL"), false, "depth-3d badge must not expose 'Three.js WebGL' jargon");
  assert.ok(depthHtml.includes('id="footer-nav"'), "depth-3d must localize #footer-nav across 4 languages");

  // 3. sponsors.js supports 4-language localization (ko/en/ja/zh)
  const sponsorsJs = fs.readFileSync(path.join(pubDir, "js", "sponsors.js"), "utf8");
  for (const fnOrLang of ["detectSponsorLang", "localizeSlot", "en:", "ja:", "zh:"]) {
    assert.ok(sponsorsJs.includes(fnOrLang), `sponsors.js missing 4-language support marker: ${fnOrLang}`);
  }

  // 4. Sub-studios (srt-studio, 3d-studio, camera-studio, motion-gif, lyric-music, ideogram-studio) support 4-language UI & footers
  const srtHtml = fs.readFileSync(path.join(pubDir, "srt-studio", "index.html"), "utf8");
  const srtJs = fs.readFileSync(path.join(pubDir, "srt-studio", "app.js"), "utf8");
  for (const key of ["ttsScriptLabel", "ttsVoiceLabel", "vF1", "vM5", "runTtsBtn", "uploadFileTitle", "runAiBtn"]) {
    assert.ok(srtHtml.includes(`data-i18n="${key}"`), `srt-studio/index.html missing data-i18n="${key}"`);
    assert.ok(srtJs.includes(`${key}:`), `srt-studio/app.js missing translation key ${key}`);
  }

  const s3dHtml = fs.readFileSync(path.join(pubDir, "3d-studio", "index.html"), "utf8");
  const s3dJs = fs.readFileSync(path.join(pubDir, "3d-studio", "app.js"), "utf8");
  for (const key of ["brandTitle", "size2k", "fontBlackhan", "matGold", "matChrome", "matPrism", "matNeon"]) {
    assert.ok(s3dHtml.includes(`data-i18n="${key}"`), `3d-studio/index.html missing data-i18n="${key}"`);
    assert.ok(s3dJs.includes(`${key}:`), `3d-studio/app.js missing translation key ${key}`);
  }

  const camI18n = fs.readFileSync(path.join(pubDir, "camera-studio", "i18n.js"), "utf8");
  for (const key of ["cmodeCamera", "cmodeMove", "cmodeRotate", "userPresetLbl", "longtakeLbl", "btnExportPrevis", "footerLinks"]) {
    assert.ok(camI18n.includes(`${key}:`), `camera-studio/i18n.js missing 4-lang key ${key}`);
  }
});

test("step 6 cutout studio: passthrough fidelity, alpha bbox portrait vs product framing, native pixel preservation, and 4-lang SSR UI", async () => {
  // 1. Default transparent + no shadow + original aspect is 100% lossless passthrough
  assert.equal(isCutoutPassthrough({ bgId: "transparent", shadow: false, aspectId: "original" }), true);
  assert.equal(isCutoutPassthrough({ bgId: "white", shadow: false, aspectId: "original" }), false);
  assert.equal(isCutoutPassthrough({ bgId: "transparent", shadow: true, aspectId: "original" }), false);
  assert.equal(isCutoutPassthrough({ bgId: "transparent", shadow: false, aspectId: "1:1" }), false);
  assert.equal(normalizeHexColor("#FFF"), "#ffffff");
  assert.equal(normalizeHexColor("#1a2B3c"), "#1a2b3c");
  assert.equal(normalizeHexColor("javascript:alert(1)", "#dbeafe"), "#dbeafe");
  assert.ok(Object.keys(CUTOUT_BACKGROUNDS).length >= 8);
  assert.deepEqual(Object.keys(CUTOUT_ASPECTS), ["original", "1:1", "3:4", "4:5", "9:16"]);

  // 2. Freestanding product bbox (not touching bottom) centers inside 1:1 >= 1200x1200 & preserves 1:1 native pixels on high-res subject
  const W = 200;
  const H = 120;
  const prodRgba = new Uint8ClampedArray(W * H * 4);
  for (let y = 25; y <= 84; y += 1) {
    for (let x = 110; x <= 159; x += 1) {
      const idx = (y * W + x) * 4;
      prodRgba[idx] = 240;
      prodRgba[idx + 1] = 80;
      prodRgba[idx + 2] = 40;
      prodRgba[idx + 3] = 255;
    }
  }
  const prodBox = findAlphaBoundingBox(prodRgba, W, H, 16);
  assert.equal(prodBox.empty, false);
  assert.equal(prodBox.minX, 110);
  assert.equal(prodBox.maxX, 159);
  assert.equal(prodBox.width, 50);
  assert.equal(prodBox.height, 60);
  assert.equal(prodBox.touchesBottom, false);

  const sqSmall = computeCutoutPlacement({ srcW: W, srcH: H, bbox: prodBox, aspectId: "1:1", shadow: true });
  assert.equal(sqSmall.outW, 1200);
  assert.equal(sqSmall.outH, 1200);
  assert.ok(Math.abs(sqSmall.subjectCenterX - 600) <= 2, "Off-center product must be auto-centered horizontally in 1:1 e-commerce frame");
  assert.ok(sqSmall.subjectBottomY < 1180, "Freestanding product with shadow must leave floor margin below subject");

  // High-res 1300x1100 product must NOT be downscaled below 1.0x scale (100% native pixels preserved)
  const hiBox = { minX: 150, minY: 80, maxX: 1249, maxY: 1179, width: 1100, height: 1100, touchesBottom: false };
  const sqHi = computeCutoutPlacement({ srcW: 1600, srcH: 1300, bbox: hiBox, aspectId: "1:1", shadow: false });
  assert.equal(sqHi.scale, 1, "High-res subject must preserve exact 1:1 scale without downscaling");
  assert.equal(sqHi.outW, sqHi.outH);
  assert.ok(sqHi.outW >= 1340);

  // 3. Half-body portrait touching bottom edge anchors flush to bottom of 3:4 ID photo (zero amputated floating gap!)
  const portRgba = new Uint8ClampedArray(100 * 120 * 4);
  for (let y = 20; y < 120; y += 1) {
    for (let x = 25; x < 75; x += 1) {
      portRgba[(y * 100 + x) * 4 + 3] = 255;
    }
  }
  const portBox = findAlphaBoundingBox(portRgba, 100, 120, 16);
  assert.equal(portBox.touchesBottom, true);
  const idPlacement = computeCutoutPlacement({ srcW: 100, srcH: 120, bbox: portBox, aspectId: "3:4", shadow: true });
  assert.equal(idPlacement.outW, 900);
  assert.equal(idPlacement.outH, 1200);
  assert.ok(Math.abs(idPlacement.subjectBottomY - 1200) <= 1, `Half-body ID portrait must anchor flush to bottom 1200 (got ${idPlacement.subjectBottomY})`);

  // 3b. Cinema close-up touching BOTH top and bottom edges (like 16:9 tight portrait) covers full vertical height so top-cropped head never floats
  const closeBox = {
    minX: 280,
    minY: 0,
    maxX: 1120,
    maxY: 767,
    width: 841,
    height: 768,
    empty: false,
    touchesTop: true,
    touchesBottom: true,
    touchesLeft: false,
    touchesRight: false,
  };
  const close34 = computeCutoutPlacement({ srcW: 1376, srcH: 768, bbox: closeBox, aspectId: "3:4", shadow: true });
  assert.equal(close34.outW, 900);
  assert.equal(close34.outH, 1200);
  assert.equal(close34.fullDy, 0, "Top-and-bottom cropped close-up must span y=0..outH with zero floating top cut");
  assert.equal(close34.fullDh, 1200);

  // 4. All 4 SSR languages render #cutout-studio-controls with localized background, shadow, and aspect presets
  for (const [route, expectedText] of [
    ["/remove-bg", "배경 채우기"],
    ["/en/remove-bg", "Soft Shadow"],
    ["/ja/remove-bg", "1:1 EC商品"],
    ["/zh/remove-bg", "3:4 证件/头像"],
  ]) {
    const res = await worker.fetch(new Request(`https://upscale.example.com${route}`), ENV);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes('id="cutout-studio-controls"'), `${route} missing #cutout-studio-controls`);
    assert.ok(html.includes(expectedText), `${route} missing localized Step 6 label '${expectedText}'`);
  }
});

test("step 7 PWA installability & before/after comparison card: 4-lang manifest, zero-ONNX service worker, and split card math", async () => {
  const pubDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");

  // 1. 4-language /manifest.webmanifest responses & valid PWA fields
  for (const [lang, expectedStartUrl, expectedNameFragment] of [
    ["ko", "/", "AI 사진 업스케일"],
    ["en", "/en", "Zero Work Studio"],
    ["ja", "/ja", "AI写真アップスケール"],
    ["zh", "/zh", "AI 图片超清放大"],
  ]) {
    const mRes = await worker.fetch(
      new Request(`https://upscale.example.com/manifest.webmanifest?lang=${lang}`),
      ENV,
    );
    assert.equal(mRes.status, 200);
    assert.ok((mRes.headers.get("content-type") || "").includes("application/manifest+json"));
    const manifest = await mRes.json();
    assert.equal(manifest.start_url, expectedStartUrl);
    assert.equal(manifest.display, "standalone");
    assert.equal(manifest.scope, "/");
    assert.ok(manifest.name.includes(expectedNameFragment), `manifest (${lang}) name missing ${expectedNameFragment}`);
    assert.equal(manifest.icons.length, 3);
    assert.ok(manifest.icons.some((ic) => ic.sizes === "192x192" && ic.purpose === "any"));
    assert.ok(manifest.icons.some((ic) => ic.sizes === "512x512" && ic.purpose === "any"));
    assert.ok(manifest.icons.some((ic) => ic.sizes === "512x512" && ic.purpose === "maskable"));
    assert.ok(Array.isArray(manifest.shortcuts) && manifest.shortcuts.length === 4);
  }

  // POST to /manifest.webmanifest returns 405
  const postManifest = await worker.fetch(
    new Request("https://upscale.example.com/manifest.webmanifest", { method: "POST" }),
    ENV,
  );
  assert.equal(postManifest.status, 405);

  // 2. PWA PNG icon binaries exist and have valid PNG signatures + exact IHDR dimensions
  for (const [relFile, expW, expH] of [
    ["assets/icon-192.png", 192, 192],
    ["assets/icon-512.png", 512, 512],
    ["assets/icon-maskable-512.png", 512, 512],
    ["assets/apple-touch-icon.png", 180, 180],
  ]) {
    const buf = fs.readFileSync(path.join(pubDir, relFile));
    assert.equal(buf[0], 0x89);
    assert.equal(buf.toString("ascii", 1, 4), "PNG");
    assert.equal(buf.toString("ascii", 12, 16), "IHDR");
    assert.equal(buf.readUInt32BE(16), expW, `${relFile} width mismatch`);
    assert.equal(buf.readUInt32BE(20), expH, `${relFile} height mismatch`);
  }

  // 3. Service Worker (public/sw.js) never pre-caches or intercepts .onnx / .wasm / /api/ or wipes model caches
  const swJs = fs.readFileSync(path.join(pubDir, "sw.js"), "utf8");
  assert.ok(swJs.includes("zw-studio-shell-v1"), "sw.js must define zw-studio-shell-v1 cache");
  assert.ok(swJs.includes("onnx") && swJs.includes("wasm"), "sw.js must explicitly exclude .onnx and .wasm from interception");
  assert.ok(swJs.includes('"/api/"'), "sw.js must bypass /api/ routes");
  assert.equal(swJs.includes("realesr-general"), false, "sw.js must never pre-cache ONNX weights");
  assert.ok(swJs.includes('startsWith("zw-studio-shell-")'), "sw.js activate cleanup must only delete zw-studio-shell-* caches and preserve user ONNX model caches");

  // 4. Before/After Split Comparison Card math & 4-language labels
  assert.equal(normalizeCompareSplitPercent(50), 50);
  assert.equal(normalizeCompareSplitPercent(0), 50, "0% inspection slider snaps to 50% card split");
  assert.equal(normalizeCompareSplitPercent(100), 50, "100% inspection slider snaps to 50% card split");
  assert.equal(normalizeCompareSplitPercent(35), 35, "35% cutout split is preserved verbatim");
  assert.equal(normalizeCompareSplitPercent(6), 10, "6% clamps to 10% minimum visible split");
  assert.equal(normalizeCompareSplitPercent(94), 90, "94% clamps to 90% maximum visible split");

  const nativeDims = resolveCompareCardDimensions(1920, 1080, 2560);
  assert.deepEqual(nativeDims, { width: 1920, height: 1080, scale: 1 });
  const tinyDims = resolveCompareCardDimensions(256, 143, 2560);
  assert.equal(tinyDims.width, 960, "Tiny 256px thumbnail cards upscale to 960px SNS floor so badges/divider stay crisp");
  assert.equal(tinyDims.height, 536);
  const cappedDims = resolveCompareCardDimensions(5120, 2880, 2560);
  assert.equal(cappedDims.width, 2560);
  assert.equal(cappedDims.height, 1440);
  assert.equal(computeCompareSplitX(1200, 35), 420);

  assert.deepEqual(getCompareCardLabels({ lang: "ko", mode: "upscale", scale: 4 }), { before: "원본", after: "4× 업스케일" });
  assert.deepEqual(getCompareCardLabels({ lang: "en", mode: "remove-bg", scale: 1 }), { before: "BEFORE", after: "CUTOUT" });
  assert.deepEqual(getCompareCardLabels({ lang: "ja", mode: "erase", scale: 1 }), { before: "元画像", after: "AI消しゴム" });
  assert.deepEqual(getCompareCardLabels({ lang: "zh", mode: "upscale", scale: 2 }), { before: "原图", after: "2× 超清" });

  // 5. All 4 SSR homepages include manifest link, #save-compare-btn, and hidden #pwa-install-btn
  for (const [route, expectedCompareText, expectedManifestHref] of [
    ["/", "전후 비교 저장", "/manifest.webmanifest?lang=ko"],
    ["/en", "Save Before/After", "/manifest.webmanifest?lang=en"],
    ["/ja", "比較カード保存", "/manifest.webmanifest?lang=ja"],
    ["/zh", "保存对比图", "/manifest.webmanifest?lang=zh"],
  ]) {
    const res = await worker.fetch(new Request(`https://upscale.example.com${route}`), ENV);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes(expectedManifestHref), `${route} missing ${expectedManifestHref}`);
    assert.ok(html.includes('id="save-compare-btn"'), `${route} missing #save-compare-btn`);
    assert.ok(html.includes('id="pwa-install-btn" hidden'), `${route} missing hidden #pwa-install-btn`);
    assert.ok(html.includes(expectedCompareText), `${route} missing '${expectedCompareText}'`);
  }
});

test("step 8 local image compressor & WebP/JPG/PNG converter: quantized PNG-8 RGBA encoder, resize/savings math, and 4-lang /image-compress SEO routes", async () => {
  // 1. Format & dimension helpers never upscale and cap longest edge accurately
  assert.deepEqual(COMPRESS_FORMATS, ["webp", "jpg", "png"]);
  assert.deepEqual(COMPRESS_TARGET_KB_PRESETS, [0, 1024, 500, 200]);
  assert.deepEqual(COMPRESS_MAX_EDGE_PRESETS, [0, 2560, 1920, 1280]);
  assert.equal(normalizeCompressFormat("jpeg"), "jpg");
  assert.equal(normalizeCompressFormat("PNG"), "png");
  assert.equal(normalizeCompressFormat("unknown"), "webp");
  assert.equal(formatToMime("jpg"), "image/jpeg");
  assert.equal(formatToMime("webp"), "image/webp");
  assert.equal(formatToMime("png"), "image/png");

  assert.deepEqual(computeResizeDimensions(1376, 768, 0), { width: 1376, height: 768, resized: false, scale: 1 });
  assert.deepEqual(computeResizeDimensions(1376, 768, 1920), { width: 1376, height: 768, resized: false, scale: 1 });
  const r1280 = computeResizeDimensions(2560, 1440, 1280);
  assert.equal(r1280.width, 1280);
  assert.equal(r1280.height, 720);
  assert.equal(r1280.resized, true);

  assert.equal(formatByteSize(512), "512 B");
  assert.equal(formatByteSize(204800), "200 KB");
  assert.equal(formatByteSize(3 * 1024 * 1024), "3.00 MB");
  const summary = summarizeCompression({ originalBytes: 1_000_000, compressedBytes: 125_000 });
  assert.equal(summary.savedBytes, 875_000);
  assert.equal(summary.savedPercent, 87.5);

  // 2. Perceptual Median-Cut Indexed PNG-8 RGBA encoder produces valid colorType=3 PNG with PLTE + tRNS
  const W = 96;
  const H = 64;
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const idx = (y * W + x) * 4;
      rgba[idx] = Math.round((x / (W - 1)) * 255);
      rgba[idx + 1] = Math.round((y / (H - 1)) * 220);
      rgba[idx + 2] = 140;
      rgba[idx + 3] = x < 16 ? 0 : (x < 32 ? 128 : 255);
    }
  }
  const qPng = await encodeQuantizedPngBytes(rgba, W, H, 128);
  assert.ok(qPng instanceof Uint8Array && qPng.byteLength > 64 && qPng.byteLength < rgba.byteLength * 0.45);
  const qBuf = Buffer.from(qPng);
  assert.equal(qBuf[0], 0x89);
  assert.equal(qBuf.toString("ascii", 1, 4), "PNG");
  assert.equal(qBuf.toString("ascii", 12, 16), "IHDR");
  assert.equal(qBuf.readUInt32BE(16), W);
  assert.equal(qBuf.readUInt32BE(20), H);
  assert.equal(qBuf[24], 8, "bitDepth must be 8");
  assert.equal(qBuf[25], 3, "colorType must be 3 (palette-indexed PNG-8)");
  assert.ok(qBuf.includes(Buffer.from("PLTE", "ascii")), "Quantized PNG must include PLTE chunk");
  assert.ok(qBuf.includes(Buffer.from("tRNS", "ascii")), "Semi-transparent quantized PNG must include tRNS alpha chunk");

  // 3. 4-language /image-compress SEO routes, initialMode="compress", visible #compress-controls, and sitemap inclusion
  for (const [route, expectedH1Fragment, expectedBtnText] of [
    ["/image-compress", "이미지 용량 줄이기", "200KB 이하"],
    ["/en/image-compress", "Image Compressor", "≤ 200 KB"],
    ["/ja/image-compress", "無料画像圧縮", "200KB以下"],
    ["/zh/image-compress", "免费本地图片压缩", "≤ 200KB"],
  ]) {
    const res = await worker.fetch(new Request(`https://upscale.example.com${route}`), ENV);
    assert.equal(res.status, 200, `${route} expected 200`);
    const html = await res.text();
    assert.ok(html.includes('"initialMode":"compress"'), `${route} missing initialMode compress`);
    assert.ok(html.includes('id="compress-controls">'), `${route} #compress-controls must be visible without hidden attribute`);
    assert.ok(html.includes(expectedH1Fragment), `${route} missing localized H1 '${expectedH1Fragment}'`);
    assert.ok(html.includes(expectedBtnText), `${route} missing localized target button '${expectedBtnText}'`);
    assert.ok(html.includes('id="send-to-compress-btn"'), `${route} missing #send-to-compress-btn`);
  }

  const smRes = await worker.fetch(new Request("https://upscale.example.com/sitemap.xml"), ENV);
  const smXml = await smRes.text();
  for (const prefix of ["", "/en", "/ja", "/zh"]) {
    assert.ok(smXml.includes(`<loc>https://upscale.example.com${prefix}/image-compress</loc>`));
  }
});

test("step 9 lossless video frame & last-frame extractor: safe pre-EOF seek math, frame stepping, filename builder, and 4-lang /video-frame-extractor SEO routes", async () => {
  const pubDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
  const motionHtml = fs.readFileSync(path.join(pubDir, "motion-gif", "index.html"), "utf8");
  const mockEnv = {
    ...ENV,
    ASSETS: {
      async fetch(req) {
        const u = new URL(req.url);
        if (u.pathname === "/motion-gif/index.html") {
          return new Response(motionHtml, {
            status: 200,
            headers: { "content-type": "text/html; charset=utf-8" },
          });
        }
        return new Response("Not Found", { status: 404 });
      },
    },
  };

  // 1. Safe last-frame pre-EOF math, 1-frame stepping, and timecode/filename formatting
  assert.equal(DEFAULT_VIDEO_FPS, 30);
  assert.deepEqual(FRAME_EXPORT_FORMATS, ["png", "webp", "jpg"]);
  assert.equal(normalizeFrameFormat("JPEG"), "jpg");
  assert.equal(normalizeFrameFormat("webp"), "webp");
  assert.equal(normalizeFrameFormat("anything"), "png");
  assert.equal(frameFormatToMime("png"), "image/png");
  assert.equal(frameFormatToMime("webp"), "image/webp");
  assert.equal(frameFormatToMime("jpg"), "image/jpeg");

  const last5s = computeSafeLastFrameTime(5.0, 30);
  assert.ok(last5s >= 4.95 && last5s < 5.0, `Expected pre-EOF last frame in [4.95, 5.0), got ${last5s}`);
  assert.equal(computeSafeLastFrameTime(0, 30), 0);
  assert.equal(clampFrameTimestamp(99, 5.0, 30), last5s);
  assert.equal(clampFrameTimestamp(-2, 5.0, 30), 0);

  const stepFwd = stepFrameTimestamp(1.0, 1, 5.0, 30);
  assert.equal(stepFwd, 1.033);
  const stepBack = stepFrameTimestamp(1.033, -1, 5.0, 30);
  assert.equal(stepBack, 1.0);
  assert.equal(formatFrameTimecode(4.965), "00:04.965");
  assert.equal(formatFrameTimecode(65.04), "01:05.040");

  const lastFname = buildExtractedFrameFilename({
    baseName: "my:clip?.mp4",
    timeSec: 4.965,
    width: 1920,
    height: 1080,
    isLastFrame: true,
    format: "png",
  });
  assert.ok(lastFname.includes("last-frame") && lastFname.includes("1920x1080") && lastFname.endsWith(".png"));

  // 2. 4-language /video-frame-extractor SSR SEO routes, data-initial-mode="frame", FAQPage JSON-LD, and sitemap
  for (const [route, langAttr, expectedKeyword] of [
    ["/video-frame-extractor", "ko", "마지막 프레임"],
    ["/en/video-frame-extractor", "en", "Last Frame"],
    ["/ja/video-frame-extractor", "ja", "最終フレーム"],
    ["/zh/video-frame-extractor", "zh-CN", "最后一帧"],
  ]) {
    const res = await worker.fetch(new Request(`https://upscale.example.com${route}`), mockEnv);
    assert.equal(res.status, 200, `${route} expected 200`);
    const html = await res.text();
    assert.ok(html.includes(`lang="${langAttr}"`), `${route} missing lang=${langAttr}`);
    assert.ok(html.includes('data-initial-mode="frame"'), `${route} missing data-initial-mode="frame"`);
    assert.ok(html.includes(expectedKeyword), `${route} missing keyword '${expectedKeyword}'`);
    assert.ok(html.includes('id="frame-controls"'), `${route} missing #frame-controls`);
  }

  // Motion-GIF SEO_LANDING_COPY 4-lang key parity for video-frame-extractor
  const koKeys = Object.keys(SEO_LANDING_COPY["video-frame-extractor"].ko).sort();
  for (const lang of ["en", "ja", "zh"]) {
    assert.deepEqual(Object.keys(SEO_LANDING_COPY["video-frame-extractor"][lang]).sort(), koKeys);
  }

  const smRes = await worker.fetch(new Request("https://upscale.example.com/sitemap.xml"), mockEnv);
  const smXml = await smRes.text();
  for (const prefix of ["", "/en", "/ja", "/zh"]) {
    assert.ok(smXml.includes(`<loc>https://upscale.example.com${prefix}/video-frame-extractor</loc>`));
  }
});

test("step 10 final full-site integrity: all 46 sitemap URLs, zero non-KO SSR Hangul leakage, 7 sub-studio PWA heads, and mode-switch format safety", async () => {
  const pubDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
  const fullEnv = {
    ...ENV,
    ASSETS: {
      async fetch(req) {
        const u = new URL(req.url);
        let rel = u.pathname.replace(/^\/+/, "");
        if (!rel || u.pathname.endsWith("/")) rel = path.join(rel, "index.html");
        const full = path.join(pubDir, rel);
        if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) {
          const idx = path.join(full, "index.html");
          if (fs.existsSync(idx)) {
            return new Response(fs.readFileSync(idx), {
              status: 200,
              headers: { "content-type": "text/html; charset=utf-8" },
            });
          }
          return new Response("Not Found", { status: 404 });
        }
        return new Response(fs.readFileSync(full), {
          status: 200,
          headers: { "content-type": full.endsWith(".html") ? "text/html; charset=utf-8" : "application/octet-stream" },
        });
      },
    },
  };

  // 1. Every single URL in /sitemap.xml (46 URLs) returns HTTP 200 with matching canonical, og:url, and valid JSON-LD
  const smRes = await worker.fetch(new Request("https://upscale.example.com/sitemap.xml"), fullEnv);
  assert.equal(smRes.status, 200);
  const smXml = await smRes.text();
  const locs = [...smXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.equal(locs.length, 46, `Expected 46 URLs in sitemap.xml, got ${locs.length}`);

  for (const loc of locs) {
    const res = await worker.fetch(new Request(loc), fullEnv);
    assert.equal(res.status, 200, `Sitemap URL ${loc} returned ${res.status}`);
    const html = await res.text();
    const expectedCanon = loc.startsWith("https://upscale.example.com/") && loc.endsWith("/") && loc !== "https://upscale.example.com/"
      ? loc.replace("https://upscale.example.com", "https://upscale-8yz.pages.dev")
      : loc;
    const canon = html.match(/<link[^>]+rel="canonical"[^>]+href="([^"]+)"/i)?.[1];
    assert.ok(canon === loc || canon === expectedCanon, `${loc} canonical mismatch: ${canon}`);
    const ldBlocks = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)];
    assert.ok(ldBlocks.length >= 1, `${loc} missing JSON-LD`);
    for (const block of ldBlocks) {
      assert.doesNotThrow(() => JSON.parse(block[1]), `${loc} invalid JSON-LD`);
    }
  }

  // 2. All 27 non-Korean (/en, /ja, /zh) SSR routes have ZERO stray Hangul characters outside language switcher ("한국어")
  for (const lang of ["en", "ja", "zh"]) {
    const routes = [
      `/${lang}`,
      `/${lang}/remove-bg`,
      `/${lang}/ai-eraser`,
      `/${lang}/photo-metadata`,
      `/${lang}/image-compress`,
      `/${lang}/gif-to-mp4`,
      `/${lang}/video-to-gif`,
      `/${lang}/photo-to-gif`,
      `/${lang}/video-frame-extractor`,
    ];
    for (const route of routes) {
      const res = await worker.fetch(new Request(`https://upscale.example.com${route}`), fullEnv);
      assert.equal(res.status, 200);
      const html = await res.text();
      const visible = html.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/한국어/g, "");
      const strayHangul = visible.match(/[가-힣]+/g);
      assert.equal(strayHangul, null, `${route} contains stray Hangul in SSR HTML: ${strayHangul?.slice(0, 5)}`);
    }
  }

  // 3. All 7 standalone sub-studios include PWA manifest, apple-touch-icon, icon-192, theme-color, theme sync, and localhost Umami guard
  for (const sub of ["motion-gif", "depth-3d", "camera-studio", "3d-studio", "srt-studio", "lyric-music", "ideogram-studio"]) {
    const subHtml = fs.readFileSync(path.join(pubDir, sub, "index.html"), "utf8");
    assert.ok(subHtml.includes('href="/assets/icon-192.png"'), `${sub} missing icon-192.png`);
    assert.ok(subHtml.includes('href="/assets/apple-touch-icon.png"'), `${sub} missing apple-touch-icon.png`);
    assert.ok(subHtml.includes('href="/manifest.webmanifest"'), `${sub} missing manifest.webmanifest`);
    assert.ok(subHtml.includes('name="theme-color"'), `${sub} missing theme-color`);
    assert.ok(subHtml.includes("ai-photo-upscale.theme"), `${sub} missing theme sync`);
    assert.ok(subHtml.includes("127.0.0.1"), `${sub} missing localhost Umami guard`);
  }

  // 4. Mode-switch format reset guard exists in public/js/app.js so leaving compress mode restores PNG default
  const appJs = fs.readFileSync(path.join(pubDir, "js", "app.js"), "utf8");
  assert.ok(
    appJs.includes('prevMode === "compress" && state.mode !== "compress"') && appJs.includes('saveFormatSelect.value = "png"'),
    "app.js must reset saveFormatSelect to png when switching away from compress mode",
  );

  // 5. All 8 topbar studio tabs stay inside the unified topbar shell via data-app-tab + embed sections
  const homeHtml = await (await worker.fetch(new Request("https://upscale.example.com/"), fullEnv)).text();
  for (const tabId of ["upscale", "lyric", "voice", "3d", "camera", "ideogram", "motion-gif", "depth-3d"]) {
    assert.ok(homeHtml.includes(`data-app-tab="${tabId}"`), `Homepage topbar missing data-app-tab="${tabId}"`);
  }
  assert.ok(homeHtml.includes('id="motion-gif-view"') && homeHtml.includes('id="motion-gif-frame"'));
  assert.ok(homeHtml.includes('id="depth3d-view"') && homeHtml.includes('id="depth3d-frame"'));

  // 6. Command dock single-row 5-mode layout guard (no hardcoded 4-col grid wrapping 5 mode pills)
  const appCss = fs.readFileSync(path.join(pubDir, "css", "app.css"), "utf8");
  assert.ok(!appCss.includes("grid-template-columns: repeat(4, auto)"), "mode-track must not use hardcoded 4-col grid for 5 modes");
  assert.ok(homeHtml.includes('class="dock-header-bar"') && homeHtml.includes('id="dock-engine-row"'));

  // 7. Bundled .pages-dist/_worker.js builder produces a self-contained worker with MOTION_GIF_I18N included (zero ReferenceError on localized motion-gif SEO routes)
  const { execFileSync } = await import("node:child_process");
  const rootDir = path.join(pubDir, "..");
  execFileSync(process.execPath, [path.join(rootDir, "scripts", "build-pages-zip.mjs")], { cwd: rootDir, stdio: "pipe" });
  const bundledUrl = new URL(`../.pages-dist/_worker.js?t=${Date.now()}`, import.meta.url);
  const bundledMod = await import(bundledUrl.href);
  for (const route of ["/en/gif-to-mp4", "/ja/video-frame-extractor", "/zh/photo-to-gif"]) {
    const bRes = await bundledMod.default.fetch(new Request(`https://upscale.example.com${route}`), fullEnv);
    assert.equal(bRes.status, 200, `Bundled _worker.js failed on ${route} with HTTP ${bRes.status}`);
  }

  // 8. Red-Team UI & cross-tab handoff guards: /advertise semantic Light/Dark tokens, non-wrapping .tool-btn, 7-iframe footer/height parity, sourceFile handoff fallback, and zero raw "LOCAL" specs
  const advHtml = await (await worker.fetch(new Request("https://upscale.example.com/advertise"), fullEnv)).text();
  assert.ok(!advHtml.includes("var(--surface"), "/advertise must use semantic tokens.css classes (.legal-card), not dark-only --surface");
  assert.ok(!advHtml.includes("btn-ghost"), "/advertise must not use nonexistent .btn-ghost class");
  assert.ok(appCss.includes("white-space: nowrap;") && appCss.includes(":root:not([data-theme=\"dark\"]) .cutout-swatch-btn.is-selected"));
  const analyticsJs = fs.readFileSync(path.join(pubDir, "js", "analytics.js"), "utf8");
  assert.ok(appJs.includes('event.data?.type === "ideogram-height"') && analyticsJs.includes('event.data?.type === "zws-track"'));
  assert.ok(!appJs.includes('event.data?.type === "zws-track"'), "zws-track must not be double-dispatched in both analytics.js and app.js");
  assert.ok(appJs.includes("state.resultBlob || (!state.isDemoShowcase ? state.sourceFile : null)"));
  assert.ok(appJs.includes('providerLabel === "LOCAL" ? (isMeta ? RT.tagMetaClean : RT.specEraser)'));
  const camCss = fs.readFileSync(path.join(pubDir, "camera-studio", "styles.css"), "utf8");
  assert.ok(camCss.includes('html[data-embed="1"] .site-footer'));
  const ideoHtml = fs.readFileSync(path.join(pubDir, "ideogram-studio", "index.html"), "utf8");
  assert.ok(ideoHtml.includes('"ideogram-height"') && ideoHtml.includes('html[data-embed="1"] .studio-footer'));

  // 9. IndexNow verification key file & batch submission helper integrity
  const { INDEXNOW_KEY, extractSitemapUrls, buildIndexNowPayload } = await import("../scripts/submit-indexnow.mjs");
  assert.match(INDEXNOW_KEY, /^[a-f0-9]{32}$/);
  const keyFileText = fs.readFileSync(path.join(pubDir, `${INDEXNOW_KEY}.txt`), "utf8").trim();
  assert.equal(keyFileText, INDEXNOW_KEY);
  const extracted = extractSitemapUrls(smXml, "upscale.example.com");
  assert.equal(extracted.length, 46);
  const inPayload = buildIndexNowPayload({ origin: "https://upscale.example.com", key: INDEXNOW_KEY, urls: extracted });
  assert.equal(inPayload.host, "upscale.example.com");
  assert.equal(inPayload.keyLocation, `https://upscale.example.com/${INDEXNOW_KEY}.txt`);
  assert.equal(inPayload.urlList.length, 46);

  // 10. DropLink 3-language (KO/EN/JA) auto-sliding banner config & copy order integrity
  const { SPONSOR_SLOTS, localizeSlot } = await import("../public/js/sponsors.js");
  for (const key of ["top", "main", "camera"]) {
    const slot = SPONSOR_SLOTS[key];
    assert.equal(slot.enabled, true, `DropLink sponsor slot "${key}" must be enabled`);
    assert.equal(slot.url, "https://droplink.keywordon.workers.dev/");
    assert.deepEqual(
      slot.slides.map((s) => s.lang),
      ["ko", "en", "ja"],
      `Slot "${key}" must auto-slide through KO, EN, JA`,
    );
    const zh = localizeSlot(slot, "zh");
    assert.equal(zh.slides[0].lang, "zh");
    assert.match(zh.slides[0].title, /创作者/);
    assert.match(zh.label, /创作者/);
    assert.equal(slot.slides.length, 3);
    const koTitle = slot.slides[0].title;
    assert.ok(
      koTitle.indexOf("SNS 크리에이터 라운지") >= 0 &&
        koTitle.indexOf("실시간 AI 초대장") > koTitle.indexOf("SNS 크리에이터 라운지"),
      `KO title in "${key}" must place SNS 크리에이터 라운지 before 실시간 AI 초대장`,
    );
  }
});

test("ZIP keeps every result when generated suffixes collide with supplied names", async () => {
  const { buildZipBlob } = await import("../public/js/zip-builder.js");
  const files = ["test.png", "test.png", "test-2.png", "TEST.PNG", "사진.webp", "사진.webp"];
  const zip = await buildZipBlob(files.map((name, i) => ({ name, blob: new Blob([String(i)]) })));
  const bytes = Buffer.from(await zip.arrayBuffer());
  const names = new Set();
  let cursor = bytes.readUInt32LE(bytes.length - 6);
  for (const [i] of files.entries()) {
    assert.equal(bytes.readUInt32LE(cursor), 0x02014b50);
    const len = bytes.readUInt16LE(cursor + 28);
    const local = bytes.readUInt32LE(cursor + 42);
    const name = bytes.toString("utf8", cursor + 46, cursor + 46 + len);
    assert.equal(bytes.toString("utf8", local + 30, local + 30 + len), name);
    assert.equal(bytes[local + 30 + len], String(i).charCodeAt(0));
    names.add(name.toLowerCase());
    cursor += 46 + len;
  }
  assert.equal(names.size, files.length);
});

test("localized output limits and daily quotas follow the selected backend", async () => {
  for (const route of ["/", "/en", "/ja", "/zh", "/image-compress"]) {
    for (const proxy of [false, true]) {
      const env = proxy ? { CLOUDRUN_API_KEY: "test-only", AI20_DAILY_LIMIT: "3" } : {};
      const html = await (await worker.fetch(new Request("https://upscale.example.com" + route), env)).text();
      const boot = JSON.parse(html.match(/<script id="boot-config"[^>]*>([^<]+)<\/script>/)[1]);
      assert.equal(boot.ai20DailyLimit, proxy ? 3 : 0);
      assert.equal(boot.maxKandinskyOutputSide, proxy ? 4096 : 8192);
      assert.ok(boot.copy.guideA2.includes(String(boot.maxKandinskyOutputSide)));
      assert.ok(!html.includes("{maxOutput}"));
    }
  }
});

test("post-Codex red-team fixes: single-lang hreflang, admin origin, robots /admin, zh card chips, SRT ms/CJK, and 1920px topbar", async () => {
  const pubDir = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..", "public");
  const fullEnv = { ...ENV, FEEDBACK_ADMIN_KEY: "admin-key-check" };

  // 1. Single-language pages must not emit non-reciprocal homepage hreflang tags
  for (const singlePath of ["/privacy", "/licenses", "/advertise", "/admin/feedback"]) {
    const html = await (await worker.fetch(new Request(`https://upscale.example.com${singlePath}`), fullEnv)).text();
    assert.ok(!html.includes('rel="alternate" hreflang='), `${singlePath} must not emit non-reciprocal hreflang tags`);
  }

  // 2. robots.txt disallows /admin and /api/
  const robots = await (await worker.fetch(new Request("https://upscale.example.com/robots.txt"), fullEnv)).text();
  assert.ok(robots.includes("Disallow: /admin") && robots.includes("Disallow: /api/"));

  // 3. /api/admin/feedback enforces same-origin check
  const crossAdmin = await worker.fetch(
    new Request("https://upscale.example.com/api/admin/feedback", {
      headers: { origin: "https://evil.attacker.test", authorization: "Bearer admin-key-check" },
    }),
    fullEnv,
  );
  assert.equal(crossAdmin.status, 403);

  // 4. Language-scoped webfont loading (no redundant Noto Sans KR or unused JP/SC on /en)
  const koHtml = await (await worker.fetch(new Request("https://upscale.example.com/"), fullEnv)).text();
  const enHtml = await (await worker.fetch(new Request("https://upscale.example.com/en"), fullEnv)).text();
  assert.ok(koHtml.includes("pretendard") && !koHtml.includes("Noto+Sans+KR") && !koHtml.includes("Noto+Sans+JP"));
  assert.ok(!enHtml.includes("pretendard") && !enHtml.includes("Noto+Sans+JP") && !enHtml.includes("Noto+Sans+SC"));

  // 5. sponsors.js zh card slot preserves 4 feature chips
  const { SPONSOR_SLOTS, localizeSlot } = await import("../public/js/sponsors.js");
  const zhMain = localizeSlot(SPONSOR_SLOTS.main, "zh");
  assert.equal(zhMain.slides[0].lang, "zh");
  assert.equal(zhMain.slides[0].chips?.length, 4);

  // 6. srt-studio fixes: millisecond carry (no ",1000") & Unicode JA/ZH lyrics align regex
  const srtJs = fs.readFileSync(path.join(pubDir, "srt-studio", "app.js"), "utf8");
  assert.ok(srtJs.includes("const totalMs = Math.max(0, Math.round("), "formatSrtTime must round totalMs to avoid ,1000 overflow");
  assert.ok(srtJs.includes("/[^\\p{L}\\p{N}]/gu"), "normalizeForAlign must preserve JA/ZH Unicode letters");
  assert.ok(!srtJs.includes("/[^a-z0-9가-힣]/g"));

  // 7. 1920px desktop topbar keeps 8-tab brand-switcher unclipped & hides .topnav/.runtime-pill
  const appCss = fs.readFileSync(path.join(pubDir, "css", "app.css"), "utf8");
  assert.ok(appCss.includes(".topbar-inner:has(.brand-switcher) .topnav"));
});

test("remote GPU anti-abuse guardrails: concurrent lock, burst limit, emergency kill switch, and admin GPU stats", async () => {
  const gpuEnv = {
    ...ENV,
    KANDINSKY_BACKEND: "cloudrun",
    KANDINSKY_CLOUDRUN_URL: "https://gpu.example.com",
    KANDINSKY_API_KEY: "test-secret-key",
    FEEDBACK_ADMIN_KEY: "gpu-admin-secret",
    AI20_DAILY_LIMIT: "0",
    AI20_BURST_LIMIT: "2",
  };

  // Unused /api/analytics-config is removed
  const deadRes = await worker.fetch(new Request("https://upscale.example.com/api/analytics-config"), gpuEnv);
  assert.equal(deadRes.status, 404);

  // Emergency kill switch blocks GPU proxy with 503 and surfaces in /api/health
  const killEnv = { ...gpuEnv, AI20_EMERGENCY_DISABLE: "1" };
  const killHealth = await (await worker.fetch(new Request("https://upscale.example.com/api/health"), killEnv)).json();
  assert.equal(killHealth.ai20EmergencyDisabled, true);
  const killCall = await worker.fetch(
    new Request("https://upscale.example.com/api/kandinsky/enhance", {
      method: "POST",
      headers: { "cf-connecting-ip": "198.51.100.201", "content-type": "image/png" },
      body: new Uint8Array([1, 2, 3]),
    }),
    killEnv,
  );
  assert.equal(killCall.status, 503);
  assert.equal((await killCall.json()).error, "AI20_EMERGENCY_DISABLED");

  // Concurrent duplicate submission lock + anti-bot burst limit
  let releaseFirst;
  const firstGate = new Promise((resolve) => {
    releaseFirst = resolve;
  });
  let upstreamCount = 0;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    upstreamCount += 1;
    if (upstreamCount === 1) await firstGate;
    return new Response(new Uint8Array([137, 80, 78, 71]), {
      status: 200,
      headers: { "content-type": "image/png" },
    });
  };

  const ipTest = "198.51.100.202";
  try {
    const req1Promise = worker.fetch(
      new Request("https://upscale.example.com/api/kandinsky/enhance", {
        method: "POST",
        headers: { "cf-connecting-ip": ipTest, "content-type": "image/png" },
        body: new Uint8Array([1, 2, 3]),
      }),
      gpuEnv,
    );
    // Let req1 enter inflight
    await new Promise((r) => setTimeout(r, 15));

    // Concurrent second request from same IP is blocked with 429 GPU_CONCURRENT_LIMIT
    const reqConcurrent = await worker.fetch(
      new Request("https://upscale.example.com/api/kandinsky/enhance", {
        method: "POST",
        headers: { "cf-connecting-ip": ipTest, "content-type": "image/png" },
        body: new Uint8Array([1, 2, 3]),
      }),
      gpuEnv,
    );
    assert.equal(reqConcurrent.status, 429);
    assert.equal((await reqConcurrent.json()).error, "GPU_CONCURRENT_LIMIT");

    // Release first request -> succeeds
    releaseFirst();
    const req1 = await req1Promise;
    assert.equal(req1.status, 200);

    // 2nd sequential request succeeds (within burst limit 2)
    const req2 = await worker.fetch(
      new Request("https://upscale.example.com/api/remove-bg", {
        method: "POST",
        headers: { "cf-connecting-ip": ipTest, "content-type": "image/png" },
        body: new Uint8Array([1, 2, 3]),
      }),
      gpuEnv,
    );
    assert.equal(req2.status, 200);

    // 3rd rapid request within 60s exceeds AI20_BURST_LIMIT=2 -> 429 GPU_BURST_LIMIT
    const req3 = await worker.fetch(
      new Request("https://upscale.example.com/api/kandinsky/enhance", {
        method: "POST",
        headers: { "cf-connecting-ip": ipTest, "content-type": "image/png" },
        body: new Uint8Array([1, 2, 3]),
      }),
      gpuEnv,
    );
    assert.equal(req3.status, 429);
    assert.equal((await req3.json()).error, "GPU_BURST_LIMIT");
  } finally {
    globalThis.fetch = origFetch;
  }

  // Admin GPU stats endpoint: rejects unauth (401), rejects cross-origin (403), returns stats when authorized (200)
  const unauthStats = await worker.fetch(new Request("https://upscale.example.com/api/admin/gpu-stats"), gpuEnv);
  assert.equal(unauthStats.status, 401);
  const crossStats = await worker.fetch(
    new Request("https://upscale.example.com/api/admin/gpu-stats", {
      headers: { origin: "https://evil.attacker.test", authorization: "Bearer gpu-admin-secret" },
    }),
    gpuEnv,
  );
  assert.equal(crossStats.status, 403);
  const okStats = await worker.fetch(
    new Request("https://upscale.example.com/api/admin/gpu-stats", {
      headers: { authorization: "Bearer gpu-admin-secret" },
    }),
    gpuEnv,
  );
  assert.equal(okStats.status, 200);
  const statsJson = await okStats.json();
  assert.equal(statsJson.ok, true);
  assert.equal(statsJson.ai20DailyLimit, 0);
  assert.equal(statsJson.burstLimitPerMin, 2);
  assert.ok(statsJson.stats.enhance >= 1);
  assert.ok(statsJson.stats.removeBg >= 1);
  assert.ok(statsJson.stats.concurrentBlocked >= 1);
  assert.ok(statsJson.stats.burstBlocked >= 1);
});

test("shared ONNX runtime, safe device output parity, and client error code forwarding", async () => {
  const pubDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
  const ortMod = await import("../public/js/ort-runtime.js");
  for (const fn of [
    "getOrt",
    "hasWorkingWebGpu",
    "fetchCachedModelBytes",
    "canvasToBlob",
    "buildReferenceBlobFromResult",
    "fitFileForRemoteUpload",
  ]) {
    assert.equal(typeof ortMod[fn], "function", `ort-runtime.js missing export ${fn}`);
  }
  const ortSrc = fs.readFileSync(path.join(pubDir, "js", "ort-runtime.js"), "utf8");
  assert.ok(ortSrc.includes("detectCanvasAlpha"), "fitFileForRemoteUpload must detect alpha to preserve transparent PNG");

  for (const rel of ["js/bg-remover.js", "js/face-restorer.js", "js/lama-eraser.js", "js/kandinsky-client.js"]) {
    const src = fs.readFileSync(path.join(pubDir, rel), "utf8");
    assert.ok(src.includes("./ort-runtime.js"), `${rel} must reuse shared ./ort-runtime.js`);
  }

  const { computeSafeWebGpuDimensions, resolveAutoTileSize, getDevicePerfProfile } = await import(
    "../public/js/webgpu-upscaler.js"
  );
  const profile = getDevicePerfProfile();
  assert.equal(typeof profile.isMobile, "boolean");
  assert.ok(resolveAutoTileSize("webgpu") >= 64 && resolveAutoTileSize("wasm") >= 64);

  // Mobile profile clamps oversized 1536x1536 @ x4 so expected output matches <= 4096px / <= 16MP without altering requested scale
  const mobDims = computeSafeWebGpuDimensions(1536, 1536, 1536, 4, 4, {
    isMobile: true,
    isSafari: false,
    isLowMemory: true,
    maxOutputSide: 4096,
    maxOutputPixels: 16_000_000,
  });
  assert.equal(mobDims.deviceClamped, true);
  assert.ok(mobDims.outputWidth <= 4096 && mobDims.outputHeight <= 4096);
  assert.ok(mobDims.outputWidth * mobDims.outputHeight <= 16_000_000);
});

test("v2 mobile UX, 6 convenience features, Dark Mode legal/advertise, 3D Camera i18n, and background rAF pause", async () => {
  const pubDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");

  // 1. All 4 homepages render mobile single-row trigger, bottom sheet, custom KB input, batch retry, history strip, and uniform SVG icons
  for (const route of ["/", "/en", "/ja", "/zh"]) {
    const res = await worker.fetch(new Request(`https://upscale.example.com${route}`), ENV);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes('id="mobile-studio-trigger"'), `${route} missing #mobile-studio-trigger`);
    assert.ok(html.includes('id="studio-sheet-modal"'), `${route} missing #studio-sheet-modal`);
    assert.ok(html.includes('id="compress-target-custom"') && html.includes('min="50" max="5000"'), `${route} missing custom KB input`);
    assert.ok(html.includes('id="compress-target-status"'), `${route} missing #compress-target-status`);
    assert.ok(html.includes('id="batch-retry-btn"'), `${route} missing #batch-retry-btn`);
    assert.ok(html.includes('id="history-strip"'), `${route} missing #history-strip`);
    assert.ok(!html.includes(">CAM<") && !html.includes(">2.5D<"), `${route} topbar must use unified SVG icons instead of overflowing text badges`);
    if (route === "/") {
      assert.ok(html.includes('localStorage.getItem("ai-photo-upscale.lang")'), "root / must include zero-flash language auto-restore");
    }
  }

  // 2. /privacy, /licenses, /advertise support instant zero-flicker Dark Mode & updated legal disclosures
  for (const route of ["/privacy", "/licenses", "/advertise"]) {
    const html = await (await worker.fetch(new Request(`https://upscale.example.com${route}`), ENV)).text();
    assert.ok(html.includes('id="theme-toggle-btn"'), `${route} missing #theme-toggle-btn`);
    assert.ok(html.includes("is-theme-switching"), `${route} missing zero-flicker theme switch`);
  }
  const privHtml = await (await worker.fetch(new Request("https://upscale.example.com/privacy"), ENV)).text();
  assert.ok(privHtml.includes("SHA-256") && privHtml.includes("Google Cloud Run"));
  const licHtml = await (await worker.fetch(new Request("https://upscale.example.com/licenses"), ENV)).text();
  assert.ok(licHtml.includes("Open RAIL-M") && licHtml.includes("OpenCV YuNet") && licHtml.includes("RestoreFormer++"));

  // 3. CSS zero-flicker theme switch, bottom sheet, and >=44px mobile controls
  const appCss = fs.readFileSync(path.join(pubDir, "css", "app.css"), "utf8");
  assert.ok(appCss.includes("html.is-theme-switching"));
  assert.ok(appCss.includes(".studio-sheet-dialog") && appCss.includes("min-height: 44px;"));

  // 4. 3D Camera localized copy/share restore labels (no hardcoded Korean restore) & background rAF pause across 3D/GIF sub-studios
  const camAppJs = fs.readFileSync(path.join(pubDir, "camera-studio", "app.js"), "utf8");
  assert.ok(camAppJs.includes("function camMsg(") && !camAppJs.includes("img-guide-compare"));
  for (const rel of ["js/app.js", "3d-studio/app.js", "camera-studio/studio3d.js", "motion-gif/app.js", "depth-3d/index.html"]) {
    const src = fs.readFileSync(path.join(pubDir, rel), "utf8");
    assert.ok(src.includes("zws-visibility"), `${rel} missing zws-visibility iframe pause support`);
  }
});

test("license compliance audit: verbatim notices file, collapsible /licenses disclaimers, Supertonic Open RAIL-M, YuNet and RestoreFormer++, and single footer link", async () => {
  const pubDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");

  // 1. /THIRD_PARTY_NOTICES.txt exists with verbatim license texts, exact copyright holders, and zero server/GPU internals
  const noticesPath = path.join(pubDir, "THIRD_PARTY_NOTICES.txt");
  assert.ok(fs.existsSync(noticesPath), "public/THIRD_PARTY_NOTICES.txt must exist");
  const notices = fs.readFileSync(noticesPath, "utf8");
  for (const required of [
    "BSD 3-Clause License",
    "Copyright (c) 2021, Xintao Wang",
    "MIT License",
    "Copyright (c) Microsoft Corporation",
    "three.js authors",
    "Frederik De Bleser",
    "Vanilagy",
    "Matt DesLauriers",
    "Prama LLC",
    "OpenAI",
    "Apache License",
    "Copyright (c) 2020 Shiqi Yu",
    "BigScience Open RAIL-M License",
    "Copyright (c) 2026 Supertone Inc.",
    "Attachment A",
    "machine generated",
    "OpenCV YuNet",
    "Shiqi Yu",
    "RestoreFormer++",
    "restoreformer_plus_plus.onnx",
    "WITHOUT WARRANTY OF ANY KIND",
  ]) {
    assert.ok(notices.includes(required), `THIRD_PARTY_NOTICES.txt missing mandatory text: ${required}`);
  }
  for (const forbidden of ["Cloud Run", "Modal", "NVIDIA L4", "Kandinsky", "BiRefNet", "FLUX", "YOLOFace", "yoloface_8n", "AGPL-3.0", "GFPGAN", "THL A29"]) {
    assert.ok(!notices.includes(forbidden), `THIRD_PARTY_NOTICES.txt must not expose internal/server-only term: ${forbidden}`);
  }

  // 2. /licenses page includes collapsible <details> disclaimers, /THIRD_PARTY_NOTICES.txt link, mandatory notices, and zero server/GPU explanations
  const licRes = await worker.fetch(new Request("https://upscale.example.com/licenses"), ENV);
  assert.equal(licRes.status, 200);
  const licHtml = await licRes.text();
  assert.ok(licHtml.includes('href="/THIRD_PARTY_NOTICES.txt"'), "/licenses must link to /THIRD_PARTY_NOTICES.txt");
  assert.equal((licHtml.match(/<details class="license-details">/g) || []).length, 4, "/licenses must have 4 collapsible license detail blocks");
  for (const required of [
    "Real-ESRGAN",
    "Xintao Wang",
    "ONNX Runtime Web",
    "Microsoft Corporation",
    "Supertonic 3",
    "Supertone Inc.",
    "Attachment A",
    "OpenCV YuNet",
    "Shiqi Yu",
    "RestoreFormer++",
    "restoreformer_plus_plus.onnx",
    "WITHOUT WARRANTY",
  ]) {
    assert.ok(licHtml.includes(required), `/licenses missing mandatory notice: ${required}`);
  }
  for (const forbidden of ["Cloud Run", "Modal", "NVIDIA L4", "Kandinsky", "BiRefNet", "FLUX", "YOLOFace", "yoloface_8n", "AGPL-3.0", "GFPGAN", "THL A29"]) {
    assert.ok(!licHtml.includes(forbidden), `/licenses must not expose internal/server-only term: ${forbidden}`);
  }

  // 3. Homepage footer preserves exactly ONE /licenses link across all 4 languages
  for (const route of ["/", "/en", "/ja", "/zh"]) {
    const html = await (await worker.fetch(new Request(`https://upscale.example.com${route}`), ENV)).text();
    const footerMatch = html.match(/<footer[\s\S]*?<\/footer>/i);
    assert.ok(footerMatch, `${route} missing <footer>`);
    const licenseLinks = footerMatch[0].match(/href="\/licenses"/g) || [];
    assert.equal(licenseLinks.length, 1, `${route} footer must contain exactly 1 /licenses link`);
  }
});

test("voice terms retain the audited Open RAIL-M text and apply to synthesis and previews", async () => {
  const { createHash } = await import("node:crypto");
  const asset = (name) => fs.readFileSync(new URL("../public/" + name, import.meta.url), "utf8");
  const txt = asset("THIRD_PARTY_NOTICES.txt").replaceAll("\r\n", "\n");
  const rail = txt.slice(txt.indexOf("BigScience Open RAIL-M License\ndated")).trim();
  assert.equal(createHash("sha256").update(rail).digest("hex"), "9040da0651f9f3fce79fee16dd7e646a7714d9b211fc6ad637692466fd25150c");
  const app = asset("srt-studio/app.js");
  assert.equal((app.match(/voiceAccept:/g) || []).length, 4);
  for (const button of ["previewVoiceBtn?", "runTtsBtn"]) {
    const start = app.indexOf(button + '.addEventListener("click"');
    const init = app.indexOf("await ensureTtsPipeline(signal)", start);
    assert.ok(start >= 0 && init > start);
    assert.ok(app.slice(start, init).includes("if (!canUseVoice()) return;"));
  }
  assert.match(asset("srt-studio/index.html"), /id="voice-agreement" type="checkbox" required/);
  assert.ok(asset("srt-studio/index.html").includes("/THIRD_PARTY_NOTICES.txt"));
});

test("YuNet cell decoding and FFHQ alignment preserve landmark coordinates", async () => {
  const { decodeYuNet, faceTransform } = await import("../public/js/face-restorer.js");
  const points = [0,0, 2,0, 1,1, 0,2, 2,2];
  const boxes = decodeYuNet([1], [0.81], [1,1,0,0], points, 16, 640, 4, 2, 0.5);
  assert.equal(boxes.length, 1);
  assert.equal(boxes[0].x1, 8);
  assert.deepEqual(boxes[0].landmarks[1], [56, -4]);
  assert.equal(decodeYuNet([1], [0.1], [1,1,0,0], points, 16, 640, 0, 0, 0.5).length, 0);
  assert.equal(faceTransform(Array(5).fill([1, 1])), null);
  const target = [[193,240],[319,240],[256,314],[202,371],[313,371]];
  const rotated = target.map(([x,y]) => [800 - y * 2, x * 2 + 40]);
  const [a,b,c,d,e,f] = faceTransform(rotated);
  rotated.forEach(([x,y], i) => {
    assert.ok(Math.abs(a*x+c*y+e-target[i][0]) < 1e-6);
    assert.ok(Math.abs(b*x+d*y+f-target[i][1]) < 1e-6);
  });
});

test("shipped camera uses the native rig and Modal packages its MIT license", () => {
  const root = new URL("../", import.meta.url);
  const source = (name) => fs.readFileSync(new URL(name, root), "utf8");
  assert.ok(!fs.existsSync(new URL("public/camera-studio/assets/xbot.glb", root)));
  assert.doesNotMatch(source("public/camera-studio/studio-gl.js"), /xbot|mixamo/i);
  assert.match(source("public/camera-studio/studio-gl.js"), /getOpenPose2D: mq.getOpenPose2D/);
  assert.doesNotMatch(source("public/js/face-restorer.js"), /yoloface|gfpgan/i);
  assert.match(source("modal-kandinsky/modal_app.py"), /cloudrun-kandinsky" \/ "LICENSE"/);
  assert.match(source("cloudrun-kandinsky/LICENSE"), /MIT License/);
});

test("retired mannequin bypasses cached Pages assets", async () => {
  const stale = { ASSETS: { fetch: async () => new Response("stale asset") } };
  for (const method of ["GET", "HEAD"]) {
    const res = await worker.fetch(new Request("https://upscale.example.com/camera-studio/assets/xbot.glb", { method }), stale);
    assert.equal(res.status, 410);
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.equal(await res.text(), "");
  }
});

test("license disclosures reproduce the complete warranty exceptions and all voice restrictions", async () => {
  const notices = fs.readFileSync(new URL("../public/THIRD_PARTY_NOTICES.txt", import.meta.url), "utf8").replaceAll("\r\n", "\n");
  const body = await (await worker.fetch(new Request("https://upscale.example.com/licenses"), ENV)).text();
  const texts = Array.from(body.matchAll(/<pre class="license-pre">([\s\S]*?)<\/pre>/g), m => m[1].replaceAll("\r\n", "\n").trim());
  const section = (start, stop) => {
    const from = notices.indexOf(start);
    const to = stop ? notices.indexOf(stop, from) : notices.length;
    assert.ok(from >= 0 && to > from, start);
    return notices.slice(from, to).trim();
  };
  assert.equal(texts[2], section("7. Disclaimer of Warranty.", "9. Accepting Warranty"));
  const restrictions = section("Attachment A\n\nUse Restrictions");
  const limitations = section("9. Disclaimer of Warranty.", "11. Accepting Warranty");
  assert.equal(texts[3], [restrictions, limitations].join("\n\n"));
});

test("privacy describes the voice consent storage and how to revoke it", async () => {
  const res = await worker.fetch(new Request("https://upscale.example.com/privacy"), ENV);
  const html = await res.text();
  assert.equal(res.status, 200);
  for (const text of ["localStorage에 약관 버전별 동의 여부", "동의 기록은 서버로 전송하지 않습니다", "동의 체크를 해제하면 해당 기록이 삭제"]) {
    assert.ok(html.includes(text), text);
  }
  const voice = fs.readFileSync(new URL("../public/srt-studio/app.js", import.meta.url), "utf8");
  assert.ok(voice.includes('localStorage.setItem(voiceTermsKey, "accepted")'));
  assert.ok(voice.includes("localStorage.removeItem(voiceTermsKey)"));
});

test("photo finish and opt-out target quality are available in four languages", async () => {
  for (const [route, natural, sharp, auto] of [
    ["/", "자연스럽게", "선명하게", "고화질 자동 압축"],
    ["/en", "Natural", "Sharp", "Auto high quality"],
    ["/ja", "ナチュラル", "くっきり", "高画質で自動圧縮"],
    ["/zh", "自然", "清晰", "自动高画质压缩"],
  ]) {
    const html = await (await worker.fetch(new Request("https://upscale.example.com" + route), ENV)).text();
    assert.ok(html.includes('data-photo-style="natural" role="radio" aria-checked="true">' + natural));
    assert.ok(html.includes('data-photo-style="sharp" role="radio" aria-checked="false">' + sharp));
    assert.ok(html.includes('id="compress-auto" aria-pressed="false" hidden') && html.includes(auto));
  }
});

test("auto quality uses available bytes, respects caps and preserves manual settings", async () => {
  const previous = globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas = class {
    getContext() { return { fillRect() {}, drawImage() {}, clearRect() {} }; }
    async convertToBlob({ type, quality }) {
      return new Blob([new Uint8Array(Math.round(quality * 100) * 1024)], { type });
    }
  };
  try {
    for (const format of ["webp", "jpg"]) {
      const run = (targetMaxKB, autoQuality) => compressImageInBrowser({
        imageBitmap: { width: 320, height: 176 }, sourceFile: new Blob(["input"]),
        format, quality: 70, autoQuality, targetMaxKB,
      });
      for (const cap of [84, 85, 91, 95, 96, 200]) {
        const r = await run(cap, true);
        assert.equal(r.qualityUsed, Math.min(cap, 96));
        assert.ok(r.targetMet && r.resultBlob.size <= cap * 1024);
      }
      assert.ok((await run(55, true)).targetMet);
      assert.equal((await run(100, false)).qualityUsed, 70);
      assert.equal((await run(0, true)).qualityUsed, 70);
    }
  } finally {
    if (previous === undefined) delete globalThis.OffscreenCanvas;
    else globalThis.OffscreenCanvas = previous;
  }
});

test("Studio projects keep Unicode prompts and reject a wrong tool, version or format", () => {
  const data = { prompt: "구도 · 人物 · 照明", depth: { brightness: 0.75, invert: true } };
  const project = { format: "zero-work", version: 1, tool: "camera", data };
  assert.deepEqual(parseProject(JSON.stringify(project), "camera"), data);
  assert.throws(() => parseProject(JSON.stringify(project), "logo"));
  for (const patch of [{ version: 2 }, { format: "other" }, { data: [] }, { data: null }]) {
    assert.throws(() => parseProject(JSON.stringify({ ...project, ...patch }), "camera"));
  }
});

test("Studio assets round-trip embedded bytes without accepting remote or HTML inputs", async () => {
  const asset = { name: "원본.png", data: "data:image/png;base64,iVBORw0KGgo=" };
  const image = decodeAsset(asset);
  assert.equal(image.name, asset.name);
  assert.equal(image.type, "image/png");
  assert.deepEqual(new Uint8Array(await image.arrayBuffer()), Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10));
  assert.equal(decodeAsset(null), null);
  assert.throws(() => decodeAsset({ ...asset, data: "https://example.org/logo.png" }));
  assert.throws(() => decodeAsset({ ...asset, data: "data:text/html;base64,YQ==" }));
  assert.throws(() => decodeAsset(asset, true));
});
