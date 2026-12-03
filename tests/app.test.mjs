import assert from "node:assert/strict";
import test from "node:test";

import worker from "../worker.mjs";
import { detectPreferredLang, resolveLangFromPath } from "../src/i18n.mjs";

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
  assert.ok(licensesHtml.includes("Apache License 2.0"));
  assert.ok(licensesHtml.includes("MIT License"));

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
