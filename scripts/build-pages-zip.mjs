import { cp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, ".pages-dist");

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });

// Copy all static assets from public/ to root of Pages upload directory
await cp(path.join(root, "public"), outDir, { recursive: true });

// Bundle worker.mjs + src/*.mjs into a single self-contained _worker.js for Cloudflare Pages
const importRe = /^import\s+(?:[\s\S]*?\s+from\s+)?["'][^"']+["'];?\r?\n/gm;
const ortVersionSrc = (await readFile(path.join(root, "src", "ort-version.mjs"), "utf8"))
  .replace(/^export\s+/gm, "");
const i18nSrc = (await readFile(path.join(root, "src", "i18n.mjs"), "utf8"))
  .replace(/^export\s+/gm, "");
const motionGifI18nRaw = (await readFile(path.join(root, "public", "motion-gif", "i18n.js"), "utf8"))
  .replace(/^export\s+/gm, "");
const motionGifI18nSrc = `const MOTION_GIF_I18N = (() => {\n${motionGifI18nRaw}\nreturn I18N;\n})();`;
const pagesSrc = (await readFile(path.join(root, "src", "pages.mjs"), "utf8"))
  .replace(importRe, "")
  .replace(/^export\s+/gm, "");
const workerSrc = (await readFile(path.join(root, "worker.mjs"), "utf8"))
  .replace(importRe, "");

const bundledWorker = [
  "// Auto-bundled Cloudflare Pages _worker.js",
  ortVersionSrc.trim(),
  i18nSrc.trim(),
  motionGifI18nSrc.trim(),
  pagesSrc.trim(),
  workerSrc.trim(),
  "",
].join("\n\n");

const workerOut = path.join(outDir, "_worker.js");
await writeFile(workerOut, bundledWorker, "utf8");

const info = await stat(workerOut);
console.log(`Built .pages-dist/_worker.js (${info.size} bytes) and copied public/ assets.`);
