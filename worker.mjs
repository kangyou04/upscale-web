import { resolveLangFromPath } from "./src/i18n.mjs";
import { renderAdvertisePage, renderFeedbackAdminPage, renderHomePage, renderLegalPage, renderRobotsTxt, renderSitemapXml, renderWebManifest, resolveSeoToolRoute, rewriteMotionGifSeoHtml } from "./src/pages.mjs";

const AI20_DAILY_LIMIT = 0; // 0 = unlimited (override via env.AI20_DAILY_LIMIT)
const FEEDBACK_DAILY_LIMIT = 5;
const ADMIN_AUTH_MAX_FAILS = 10;
const MAX_FEEDBACK_BYTES = 16 * 1024;
const MAX_GPU_UPLOAD_BYTES = 20 * 1024 * 1024;
const memoryQuotaFallback = new Map();
const memoryFeedbackFallback = new Map();
const adminFailFallback = new Map();

function isAllowedApiOrigin(request, siteOrigin) {
  const reqOrigin = (request.headers.get("origin") || "").trim();
  if (!reqOrigin) return true;
  if (reqOrigin === siteOrigin) return true;
  try {
    const parsed = new URL(reqOrigin);
    if (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost") return true;
    if (parsed.protocol === "https:" && (parsed.hostname === "upscale-8yz.pages.dev" || parsed.hostname.endsWith(".upscale-8yz.pages.dev"))) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

async function readBoundedBody(request, maxBytes) {
  const declared = Number(request.headers.get("content-length") || "0");
  if (declared > maxBytes) return null;
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return merged;
}

const SECURITY_HEADERS = {
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "x-frame-options": "SAMEORIGIN",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "content-security-policy": "frame-ancestors 'self'; object-src 'none'; base-uri 'self'",
};

function methodNotAllowedHtml() {
  return new Response("Method Not Allowed", {
    status: 405,
    headers: {
      allow: "GET, HEAD",
      "content-type": "text/plain; charset=utf-8",
      ...SECURITY_HEADERS,
    },
  });
}

function isReadMethod(request) {
  return request.method === "GET" || request.method === "HEAD";
}

function htmlResponse(html, status = 200, extraHeaders = {}) {
  return new Response(html, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=300",
      ...SECURITY_HEADERS,
      ...extraHeaders,
    },
  });
}

function timingSafeEqualStr(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i += 1) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

function verifyFeedbackAdmin(request, env) {
  const expected = env?.FEEDBACK_ADMIN_KEY?.trim();
  if (!expected) return { ok: false, status: 503, error: "Admin passcode not configured" };
  const auth = request.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token || !timingSafeEqualStr(token, expected)) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }
  return { ok: true };
}

async function readFeedbackRate(request, origin) {
  const date = getKstDateKey();
  const ipHash = await hashIp(`fb:${getClientIp(request)}`);
  const cacheUrl = `${origin}/__internal/fb-quota/${date}/${ipHash}`;
  let used = 0;
  try {
    if (typeof caches !== "undefined" && caches?.default) {
      const hit = await caches.default.match(new Request(cacheUrl));
      if (hit) used = Math.max(0, Number((await hit.json())?.used) || 0);
    } else {
      used = Math.max(0, Number(memoryQuotaFallback.get(cacheUrl)) || 0);
    }
  } catch {
    used = Math.max(0, Number(memoryQuotaFallback.get(cacheUrl)) || 0);
  }
  return { cacheUrl, used };
}

async function readAdminFailRate(request, origin) {
  const date = getKstDateKey();
  const ipHash = await hashIp(`admin-fail:${getClientIp(request)}`);
  const cacheUrl = `${origin}/__internal/admin-fail/${date}/${ipHash}`;
  let fails = 0;
  try {
    if (typeof caches !== "undefined" && caches?.default) {
      const hit = await caches.default.match(new Request(cacheUrl));
      if (hit) fails = Math.max(0, Number((await hit.json())?.used) || 0);
    } else {
      fails = Math.max(0, Number(adminFailFallback.get(cacheUrl)) || 0);
    }
  } catch {
    fails = Math.max(0, Number(adminFailFallback.get(cacheUrl)) || 0);
  }
  return { cacheUrl, fails };
}

async function writeAdminFailRate(cacheUrl, fails) {
  adminFailFallback.set(cacheUrl, fails);
  await writeIpQuota(cacheUrl, fails);
}

async function clearAdminFailRate(cacheUrl) {
  adminFailFallback.delete(cacheUrl);
  memoryQuotaFallback.delete(cacheUrl);
  try {
    if (typeof caches !== "undefined" && caches?.default) {
      await caches.default.delete(new Request(cacheUrl));
    }
  } catch {
    // Ignore edge cache delete errors in non-edge runtimes.
  }
}

function resolveOrigin(request, env) {
  const configured = env?.SITE_ORIGIN?.trim();
  const url = new URL(request.url);
  if (url.hostname === "127.0.0.1" || url.hostname === "localhost") {
    return url.origin;
  }
  return (configured || url.origin).replace(/\/+$/, "");
}

function getKstDateKey() {
  const kstMs = Date.now() + 9 * 60 * 60 * 1000;
  return new Date(kstMs).toISOString().slice(0, 10);
}

function getClientIp(request) {
  const cfIp = request.headers.get("cf-connecting-ip");
  if (cfIp) return cfIp.trim();
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return "local";
}

async function hashIp(ip) {
  const data = new TextEncoder().encode(`ai20-quota:${ip}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)]
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function resolveDailyLimit(env) {
  if (env?.AI20_DAILY_LIMIT !== undefined && env?.AI20_DAILY_LIMIT !== "") {
    const parsed = Number(env.AI20_DAILY_LIMIT);
    if (Number.isInteger(parsed) && parsed >= 0) return parsed;
  }
  return AI20_DAILY_LIMIT;
}

async function buildQuotaKey(request, origin) {
  const date = getKstDateKey();
  const ipHash = await hashIp(getClientIp(request));
  return {
    date,
    cacheUrl: `${origin}/__internal/ai20-quota/${date}/${ipHash}`,
  };
}

async function readIpQuota(request, env, origin) {
  const limit = resolveDailyLimit(env);
  const { date, cacheUrl } = await buildQuotaKey(request, origin);
  let used = 0;

  try {
    if (typeof caches !== "undefined" && caches?.default) {
      const hit = await caches.default.match(new Request(cacheUrl));
      if (hit) {
        const body = await hit.json();
        used = Math.max(0, Number(body?.used) || 0);
      }
    } else {
      used = Math.max(0, Number(memoryQuotaFallback.get(cacheUrl)) || 0);
    }
  } catch {
    used = Math.max(0, Number(memoryQuotaFallback.get(cacheUrl)) || 0);
  }

  return {
    date,
    cacheUrl,
    limit,
    used,
    unlimited: limit === 0,
    remaining: limit === 0 ? null : Math.max(0, limit - used),
  };
}

async function writeIpQuota(cacheUrl, used) {
  memoryQuotaFallback.set(cacheUrl, used);
  try {
    if (typeof caches !== "undefined" && caches?.default) {
      const res = new Response(JSON.stringify({ used }), {
        headers: {
          "content-type": "application/json",
          "cache-control": "public, max-age=86400",
        },
      });
      await caches.default.put(new Request(cacheUrl), res);
    }
  } catch {
    // Ignore edge cache put errors in non-edge runtimes.
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, "") || "/";
    const origin = resolveOrigin(request, env);

    if (pathname === "/robots.txt") {
      return new Response(renderRobotsTxt(origin), {
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" },
      });
    }

    if (pathname === "/sitemap.xml") {
      return new Response(renderSitemapXml(origin), {
        headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" },
      });
    }

    if (pathname === "/manifest.webmanifest" || pathname === "/site.webmanifest") {
      if (!isReadMethod(request)) {
        return Response.json({ error: "Method Not Allowed" }, { status: 405 });
      }
      const reqLang = (url.searchParams.get("lang") || "ko").trim().toLowerCase();
      return new Response(renderWebManifest({ lang: reqLang }), {
        headers: {
          ...SECURITY_HEADERS,
          "content-type": "application/manifest+json; charset=utf-8",
          "cache-control": "public, max-age=3600",
        },
      });
    }

    if (pathname === "/privacy") {
      if (!isReadMethod(request)) return methodNotAllowedHtml();
      return htmlResponse(renderLegalPage({ kind: "privacy", origin, env }));
    }

    if (pathname === "/licenses") {
      if (!isReadMethod(request)) return methodNotAllowedHtml();
      return htmlResponse(renderLegalPage({ kind: "licenses", origin, env }));
    }

    if (pathname === "/advertise") {
      if (!isReadMethod(request)) return methodNotAllowedHtml();
      return htmlResponse(renderAdvertisePage({ origin, env }));
    }

    if (pathname === "/admin" || pathname === "/admin/feedback") {
      if (!isReadMethod(request)) return methodNotAllowedHtml();
      return htmlResponse(renderFeedbackAdminPage({ origin, env }), 200, {
        "cache-control": "no-store",
        "x-robots-tag": "noindex, nofollow",
      });
    }

    if (pathname === "/api/feedback") {
      if (request.method !== "POST") {
        return Response.json({ error: "Method Not Allowed" }, { status: 405 });
      }
      if (!isAllowedApiOrigin(request, origin)) {
        return Response.json({ error: "Forbidden origin" }, { status: 403 });
      }
      const fbContentType = (request.headers.get("content-type") || "").toLowerCase();
      if (!fbContentType.startsWith("application/json")) {
        return Response.json({ error: "Unsupported Media Type" }, { status: 415 });
      }
      const rawFb = await readBoundedBody(request, MAX_FEEDBACK_BYTES);
      if (rawFb === null) {
        return Response.json({ error: "Payload too large" }, { status: 413 });
      }
      let body;
      try {
        body = JSON.parse(new TextDecoder().decode(rawFb) || "{}");
      } catch {
        return Response.json({ error: "Invalid JSON" }, { status: 400 });
      }
      // Silent honeypot trap for bots
      if (typeof body?.website === "string" && body.website.trim().length > 0) {
        return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
      }
      const message = String(body?.message || "").trim();
      if (message.length < 3 || message.length > 2000) {
        return Response.json({ error: "INVALID_MESSAGE" }, { status: 400 });
      }
      const rate = await readFeedbackRate(request, origin);
      if (rate.used >= FEEDBACK_DAILY_LIMIT) {
        return Response.json({ error: "FEEDBACK_DAILY_LIMIT" }, { status: 429, headers: { "cache-control": "no-store" } });
      }
      const allowedCats = new Set(["bug", "idea", "other"]);
      const category = allowedCats.has(body?.category) ? body.category : "other";
      const contact = String(body?.contact || "").trim().slice(0, 120);
      const allowedApps = new Set(["upscale", "lyric", "voice", "3d", "camera", "ideogram", "motion-gif", "depth-3d"]);
      const app = allowedApps.has(body?.app) ? body.app : "upscale";
      const lang = ["ko", "en", "ja", "zh"].includes(body?.lang) ? body.lang : "ko";
      const now = Date.now();
      const rand = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
      const reverseTs = String(9999999999999 - now).padStart(13, "0");
      const key = `fb:${reverseTs}:${rand}`;
      const record = {
        key,
        createdAt: new Date(now + 9 * 60 * 60 * 1000).toISOString().replace("T", " ").slice(0, 19) + " KST",
        category,
        app,
        lang,
        contact,
        message,
      };
      if (env?.FEEDBACK_KV) {
        await env.FEEDBACK_KV.put(key, JSON.stringify(record));
      } else {
        memoryFeedbackFallback.set(key, record);
      }
      await writeIpQuota(rate.cacheUrl, rate.used + 1);
      return Response.json({ ok: true }, { status: 201, headers: { "cache-control": "no-store" } });
    }

    if (pathname === "/api/admin/feedback") {
      const failState = await readAdminFailRate(request, origin);
      if (failState.fails >= ADMIN_AUTH_MAX_FAILS) {
        return Response.json(
          { error: "Too many failed authentication attempts" },
          { status: 429, headers: { "cache-control": "no-store" } },
        );
      }
      const auth = verifyFeedbackAdmin(request, env);
      if (!auth.ok) {
        if (auth.status === 401) {
          await writeAdminFailRate(failState.cacheUrl, failState.fails + 1);
        }
        return Response.json({ error: auth.error }, { status: auth.status, headers: { "cache-control": "no-store" } });
      }
      await clearAdminFailRate(failState.cacheUrl);
      if (request.method === "GET") {
        let items = [];
        if (env?.FEEDBACK_KV) {
          const list = await env.FEEDBACK_KV.list({ prefix: "fb:", limit: 100 });
          const values = await Promise.all(list.keys.map((k) => env.FEEDBACK_KV.get(k.name, "json")));
          items = values.filter(Boolean);
        } else {
          items = [...memoryFeedbackFallback.entries()]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([, v]) => v);
        }
        return Response.json({ ok: true, items }, { headers: { "cache-control": "no-store" } });
      }
      if (request.method === "DELETE") {
        const key = url.searchParams.get("key") || "";
        if (!key.startsWith("fb:")) {
          return Response.json({ error: "Invalid key" }, { status: 400 });
        }
        if (env?.FEEDBACK_KV) {
          await env.FEEDBACK_KV.delete(key);
        } else {
          memoryFeedbackFallback.delete(key);
        }
        return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
      }
      return Response.json({ error: "Method Not Allowed" }, { status: 405 });
    }

    if (pathname === "/api/health") {
      const defaultGpuUrl = "https://rkdxodks82--upscale-ai20-gpu-upscalerservice-web.us-east.modal.run";
      const gpuUrl = (env?.KANDINSKY_CLOUDRUN_URL || defaultGpuUrl).trim().replace(/\/+$/, "");
      const kandinskyBackend =
        (env?.KANDINSKY_BACKEND || "cloudrun") === "cloudrun" &&
        gpuUrl &&
        (env?.KANDINSKY_API_KEY || env?.CLOUDRUN_API_KEY)
          ? "cloudrun"
          : "hf";
      return Response.json({
        ok: true,
        engines: ["webgpu", "kandinsky"],
        kandinskyBackend,
        ai20DailyLimit: resolveDailyLimit(env),
        kandinskySpaceUrl: (env?.KANDINSKY_SPACE_URL || "https://kangyou04-ai-photo-upscale.hf.space").replace(/\/+$/, ""),
      });
    }

    if (pathname === "/api/ai20/quota") {
      const quota = await readIpQuota(request, env, origin);
      return Response.json(
        {
          ok: true,
          date: quota.date,
          limit: quota.limit,
          used: quota.used,
          remaining: quota.remaining,
        },
        { headers: { "cache-control": "no-store" } },
      );
    }

    if (pathname === "/api/kandinsky/enhance" || pathname === "/api/remove-bg") {
      if (request.method !== "POST") {
        return Response.json({ error: "Method Not Allowed" }, { status: 405 });
      }
      const defaultModalUrl = "https://rkdxodks82--upscale-ai20-gpu-upscalerservice-web.us-east.modal.run";
      const defaultSgCloudRunUrl = "https://kandinsky-imagesr-api-834912043365.asia-southeast1.run.app";
      const isEnhance = pathname === "/api/kandinsky/enhance";
      const useSgCloudRun = isEnhance && Boolean(env?.CLOUDRUN_API_KEY);
      const cloudrunBase = (
        useSgCloudRun
          ? (env?.CLOUDRUN_ENHANCE_URL || defaultSgCloudRunUrl)
          : (env?.KANDINSKY_CLOUDRUN_URL || defaultModalUrl)
      ).trim().replace(/\/+$/, "");
      const activeApiKey = (useSgCloudRun ? env.CLOUDRUN_API_KEY : env?.KANDINSKY_API_KEY || "").trim();
      if ((env?.KANDINSKY_BACKEND || "cloudrun") !== "cloudrun" || !cloudrunBase || !activeApiKey) {
        return Response.json({ error: "Dedicated AI 2.0 GPU backend is not configured." }, { status: 503 });
      }
      if (!isAllowedApiOrigin(request, origin)) {
        return Response.json({ error: "Forbidden origin" }, { status: 403 });
      }
      const contentType = (request.headers.get("content-type") || "").toLowerCase();
      if (!contentType.startsWith("multipart/form-data") && !contentType.startsWith("image/")) {
        return Response.json({ error: "Unsupported Media Type" }, { status: 415 });
      }
      const bodyBytes = await readBoundedBody(request, MAX_GPU_UPLOAD_BYTES);
      if (bodyBytes === null) {
        return Response.json({ error: "Payload too large" }, { status: 413 });
      }

      // Server-side per-IP daily quota enforcement (active only when limit > 0)
      const quota = await readIpQuota(request, env, origin);
      if (quota.limit > 0 && quota.used >= quota.limit) {
        return Response.json(
          {
            error: "AI20_DAILY_LIMIT",
            date: quota.date,
            limit: quota.limit,
            used: quota.used,
            remaining: 0,
          },
          {
            status: 429,
            headers: {
              "cache-control": "no-store",
              "x-ai20-limit": String(quota.limit),
              "x-ai20-remaining": "0",
            },
          },
        );
      }

      const upstreamHeaders = new Headers();
      const rawContentType = request.headers.get("content-type");
      if (rawContentType) upstreamHeaders.set("content-type", rawContentType);
      if (activeApiKey) {
        upstreamHeaders.set("authorization", `Bearer ${activeApiKey}`);
      }
      const targetEndpoint = pathname === "/api/remove-bg" ? "/v1/remove-bg" : "/v1/enhance";
      let upstreamRes;
      try {
        upstreamRes = await fetch(`${cloudrunBase}${targetEndpoint}`, {
          method: "POST",
          headers: upstreamHeaders,
          body: bodyBytes,
        });
      } catch {
        return Response.json({ error: "Upstream GPU backend unavailable" }, { status: 502, headers: { "cache-control": "no-store" } });
      }

      let remaining = quota.remaining;
      if (upstreamRes.ok && quota.limit > 0) {
        const nextUsed = quota.used + 1;
        await writeIpQuota(quota.cacheUrl, nextUsed);
        remaining = Math.max(0, quota.limit - nextUsed);
      }

      const rawUpstreamType = upstreamRes.headers.get("content-type") || "application/octet-stream";
      const safeContentType = rawUpstreamType.toLowerCase().startsWith("text/html")
        ? "application/octet-stream"
        : rawUpstreamType;
      const responseHeaders = new Headers();
      responseHeaders.set("content-type", safeContentType);
      responseHeaders.set("x-content-type-options", "nosniff");
      responseHeaders.set("cache-control", "no-store");
      if (quota.limit > 0) {
        responseHeaders.set("x-ai20-limit", String(quota.limit));
        responseHeaders.set("x-ai20-remaining", String(remaining));
      }
      for (const h of ["x-input-size", "x-output-size", "x-elapsed-ms"]) {
        const v = upstreamRes.headers.get(h);
        if (v) responseHeaders.set(h, v);
      }
      return new Response(upstreamRes.body, {
        status: upstreamRes.status,
        headers: responseHeaders,
      });
    }

    if (pathname === "/api/analytics-config" && request.method === "GET") {
      return Response.json(
        {
          umamiWebsiteId: env?.UMAMI_WEBSITE_ID || "",
          umamiSrc: env?.UMAMI_SRC || "https://cloud.umami.is/script.js",
          posthogKey: env?.POSTHOG_KEY || "",
          posthogHost: env?.POSTHOG_HOST || "https://us.i.posthog.com",
        },
        { headers: { "cache-control": "public, max-age=300" } },
      );
    }

    if (pathname === "/" || pathname === "/en" || pathname === "/ja" || pathname === "/zh") {
      if (!isReadMethod(request)) return methodNotAllowedHtml();
      const lang = resolveLangFromPath(pathname);
      const appParam = url.searchParams.get("app") || "";
      return htmlResponse(renderHomePage({ lang, origin, env, appParam }));
    }

    const seoRoute = resolveSeoToolRoute(pathname);
    if (seoRoute) {
      if (!isReadMethod(request)) return methodNotAllowedHtml();
      if (seoRoute.kind === "home") {
        return htmlResponse(renderHomePage({ lang: seoRoute.lang, origin, env, seoSlug: seoRoute.slug }));
      }
      if (seoRoute.kind === "motion-gif" && env?.ASSETS) {
        const assetReq = new Request(new URL("/motion-gif/index.html", request.url), { method: "GET" });
        const assetRes = await env.ASSETS.fetch(assetReq);
        if (assetRes.ok) {
          const rawHtml = await assetRes.text();
          const rewritten = rewriteMotionGifSeoHtml({
            html: rawHtml,
            slug: seoRoute.slug,
            lang: seoRoute.lang,
            origin,
          });
          return htmlResponse(rewritten);
        }
      }
    }

    if (env?.ASSETS) {
      const assetRes = await env.ASSETS.fetch(request);
      if (pathname === "/sw.js" && assetRes.ok) {
        const headers = new Headers(assetRes.headers);
        headers.set("content-type", "application/javascript; charset=utf-8");
        headers.set("cache-control", "no-cache");
        headers.set("service-worker-allowed", "/");
        headers.set("x-content-type-options", "nosniff");
        return new Response(assetRes.body, {
          status: assetRes.status,
          statusText: assetRes.statusText,
          headers,
        });
      }
      const ct = assetRes.headers.get("content-type") || "";
      if (ct.includes("text/html")) {
        const headers = new Headers(assetRes.headers);
        for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
          if (!headers.has(k)) headers.set(k, v);
        }
        return new Response(assetRes.body, {
          status: assetRes.status,
          statusText: assetRes.statusText,
          headers,
        });
      }
      return assetRes;
    }

    return new Response("Not Found", { status: 404 });
  },
};
