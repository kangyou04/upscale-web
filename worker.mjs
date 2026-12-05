import { resolveLangFromPath } from "./src/i18n.mjs";
import { renderHomePage, renderLegalPage, renderRobotsTxt, renderSitemapXml } from "./src/pages.mjs";

const AI20_DAILY_LIMIT = 2;
const memoryQuotaFallback = new Map();

function htmlResponse(html, status = 200) {
  return new Response(html, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=300",
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
    },
  });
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
  const parsed = Number(env?.AI20_DAILY_LIMIT);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : AI20_DAILY_LIMIT;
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
    remaining: Math.max(0, limit - used),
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

    if (pathname === "/privacy") {
      return htmlResponse(renderLegalPage({ kind: "privacy", origin, env }));
    }

    if (pathname === "/licenses") {
      return htmlResponse(renderLegalPage({ kind: "licenses", origin, env }));
    }

    if (pathname === "/api/health") {
      const defaultGpuUrl = "https://rkdxodks82--upscale-ai20-gpu-upscalerservice-web.us-east.modal.run";
      const gpuUrl = (env?.KANDINSKY_CLOUDRUN_URL || defaultGpuUrl).trim().replace(/\/+$/, "");
      const kandinskyBackend =
        (env?.KANDINSKY_BACKEND || "cloudrun") === "cloudrun" && gpuUrl && env?.KANDINSKY_API_KEY ? "cloudrun" : "hf";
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
      const defaultGpuUrl = "https://rkdxodks82--upscale-ai20-gpu-upscalerservice-web.us-east.modal.run";
      const cloudrunBase = (env?.KANDINSKY_CLOUDRUN_URL || defaultGpuUrl).trim().replace(/\/+$/, "");
      if ((env?.KANDINSKY_BACKEND || "cloudrun") !== "cloudrun" || !cloudrunBase || !env?.KANDINSKY_API_KEY) {
        return Response.json({ error: "Dedicated AI 2.0 GPU backend is not configured." }, { status: 503 });
      }
      const contentLength = Number(request.headers.get("content-length") || "0");
      if (contentLength > 25 * 1024 * 1024) {
        return Response.json({ error: "Payload too large" }, { status: 413 });
      }

      // Server-side per-IP daily quota enforcement (2/day, KST)
      const quota = await readIpQuota(request, env, origin);
      if (quota.used >= quota.limit) {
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
      const contentType = request.headers.get("content-type");
      if (contentType) upstreamHeaders.set("content-type", contentType);
      if (env?.KANDINSKY_API_KEY) {
        upstreamHeaders.set("authorization", `Bearer ${env.KANDINSKY_API_KEY}`);
      }
      const targetEndpoint = pathname === "/api/remove-bg" ? "/v1/remove-bg" : "/v1/enhance";
      const upstreamRes = await fetch(`${cloudrunBase}${targetEndpoint}`, {
        method: "POST",
        headers: upstreamHeaders,
        body: request.body,
      });

      let remaining = quota.remaining;
      if (upstreamRes.ok) {
        const nextUsed = quota.used + 1;
        await writeIpQuota(quota.cacheUrl, nextUsed);
        remaining = Math.max(0, quota.limit - nextUsed);
      }

      const responseHeaders = new Headers();
      responseHeaders.set("content-type", upstreamRes.headers.get("content-type") || "application/octet-stream");
      responseHeaders.set("cache-control", "no-store");
      responseHeaders.set("x-ai20-limit", String(quota.limit));
      responseHeaders.set("x-ai20-remaining", String(remaining));
      for (const h of ["x-input-size", "x-output-size", "x-elapsed-ms"]) {
        const v = upstreamRes.headers.get(h);
        if (v) responseHeaders.set(h, v);
      }
      return new Response(upstreamRes.body, {
        status: upstreamRes.status,
        headers: responseHeaders,
      });
    }

    if (pathname === "/" || pathname === "/en" || pathname === "/ja" || pathname === "/zh") {
      const lang = resolveLangFromPath(pathname);
      return htmlResponse(renderHomePage({ lang, origin, env }));
    }

    if (env?.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not Found", { status: 404 });
  },
};
