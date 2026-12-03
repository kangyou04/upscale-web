import { resolveLangFromPath } from "./src/i18n.mjs";
import { renderHomePage, renderLegalPage, renderRobotsTxt, renderSitemapXml } from "./src/pages.mjs";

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
        kandinskySpaceUrl: (env?.KANDINSKY_SPACE_URL || "https://kangyou04-ai-photo-upscale.hf.space").replace(/\/+$/, ""),
      });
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
      const responseHeaders = new Headers();
      responseHeaders.set("content-type", upstreamRes.headers.get("content-type") || "application/octet-stream");
      responseHeaders.set("cache-control", "no-store");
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
