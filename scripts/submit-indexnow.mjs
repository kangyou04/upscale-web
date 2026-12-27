import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const DEFAULT_SITE_ORIGIN = "https://upscale-8yz.pages.dev";
export const INDEXNOW_KEY = "574ae50976ba710c0038b03675a356bc";
export const INDEXNOW_ENDPOINTS = [
  { name: "IndexNow Global (Bing/Naver/Yandex)", url: "https://api.indexnow.org/indexnow" },
  { name: "Naver Search Advisor IndexNow", url: "https://searchadvisor.naver.com/indexnow" },
];

export function extractSitemapUrls(xml, expectedHost = "") {
  const urls = [];
  const seen = new Set();
  for (const m of String(xml || "").matchAll(/<loc>([^<]+)<\/loc>/gi)) {
    const raw = m[1].trim();
    try {
      const parsed = new URL(raw);
      if (expectedHost && parsed.host !== expectedHost) continue;
      if (!seen.has(parsed.href)) {
        seen.add(parsed.href);
        urls.push(parsed.href);
      }
    } catch {
      // Ignore malformed URL entries.
    }
  }
  return urls;
}

export function buildIndexNowPayload({ origin = DEFAULT_SITE_ORIGIN, key = INDEXNOW_KEY, urls = [] } = {}) {
  const cleanOrigin = String(origin || DEFAULT_SITE_ORIGIN).replace(/\/+$/, "");
  const parsed = new URL(cleanOrigin);
  return {
    host: parsed.host,
    key,
    keyLocation: `${cleanOrigin}/${key}.txt`,
    urlList: urls,
  };
}

async function runCli() {
  const origin = (process.env.SITE_ORIGIN || DEFAULT_SITE_ORIGIN).trim().replace(/\/+$/, "");
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const localKeyPath = path.join(rootDir, "public", `${INDEXNOW_KEY}.txt`);
  const localKey = (await readFile(localKeyPath, "utf8")).trim();
  if (localKey !== INDEXNOW_KEY) {
    throw new Error(`IndexNow key mismatch in ${localKeyPath}`);
  }

  const keyLocation = `${origin}/${INDEXNOW_KEY}.txt`;
  const keyRes = await fetch(keyLocation, { cache: "no-store" });
  const liveKey = (await keyRes.text()).trim();
  if (!keyRes.ok || liveKey !== INDEXNOW_KEY) {
    throw new Error(
      `Live IndexNow key check failed (${keyLocation} -> HTTP ${keyRes.status}, body length=${liveKey.length}). Deploy public/${INDEXNOW_KEY}.txt first.`,
    );
  }
  console.log(`Verified live key file: ${keyLocation} (HTTP ${keyRes.status})`);

  const sitemapUrl = `${origin}/sitemap.xml`;
  const smRes = await fetch(sitemapUrl, { cache: "no-store" });
  if (!smRes.ok) {
    throw new Error(`Failed to fetch ${sitemapUrl} (HTTP ${smRes.status})`);
  }
  const smXml = await smRes.text();
  const payload = buildIndexNowPayload({
    origin,
    key: INDEXNOW_KEY,
    urls: extractSitemapUrls(smXml, new URL(origin).host),
  });
  if (!payload.urlList.length) {
    throw new Error(`No URLs extracted from ${sitemapUrl}`);
  }
  console.log(`Extracted ${payload.urlList.length} URLs from ${sitemapUrl}`);

  let acceptedCount = 0;
  for (const ep of INDEXNOW_ENDPOINTS) {
    const res = await fetch(ep.url, {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload),
    });
    const text = (await res.text()).trim().slice(0, 200);
    const ok = res.status === 200 || res.status === 202;
    if (ok) acceptedCount += 1;
    console.log(`[${ok ? "OK" : "WARN"}] ${ep.name} -> HTTP ${res.status}${text ? ` (${text})` : ""}`);
  }

  if (acceptedCount === 0) {
    throw new Error("No IndexNow endpoint accepted the batch submission.");
  }
  console.log(`IndexNow submission complete (${acceptedCount}/${INDEXNOW_ENDPOINTS.length} endpoints accepted ${payload.urlList.length} URLs).`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCli().catch((err) => {
    console.error(`[indexnow-error] ${err?.message || err}`);
    process.exit(1);
  });
}
