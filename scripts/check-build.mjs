import { access, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CF_ASSET_LIMIT_BYTES = 25 * 1024 * 1024;

const requiredFiles = [
  "worker.mjs",
  "wrangler.jsonc",
  "src/i18n.mjs",
  "src/pages.mjs",
  "src/ort-version.mjs",
  "public/_headers",
  "public/sw.js",
  "public/574ae50976ba710c0038b03675a356bc.txt",
  "public/css/tokens.css",
  "public/css/base.css",
  "public/css/app.css",
  "public/js/app.js",
  "public/js/ort-runtime.js",
  "public/js/webgpu-upscaler.js",
  "public/js/bg-remover.js",
  "public/js/face-restorer.js",
  "public/js/lama-eraser.js",
  "public/js/metadata-inspector.js",
  "public/js/cutout-studio.js",
  "public/js/compare-card.js",
  "public/js/image-compressor.js",
  "public/js/fast-mp4.js",
  "public/js/zip-builder.js",
  "public/js/sponsors.js",
  "public/js/kandinsky-client.js",
  "public/vendor/ort/ort.webgpu.min.mjs",
  "public/assets/demo-hd.jpg",
  "public/assets/icon-192.png",
  "public/assets/icon-512.png",
  "public/assets/icon-maskable-512.png",
  "public/assets/apple-touch-icon.png",
  "public/models/realesr-general-x4v3.onnx",
  "public/motion-gif/index.html",
  "public/motion-gif/frame-extractor.js",
  "public/depth-3d/index.html",
  "public/camera-studio/index.html",
  "public/3d-studio/index.html",
  "public/srt-studio/index.html",
  "public/lyric-music/index.html",
  "public/ideogram-studio/index.html",
];

for (const rel of requiredFiles) {
  await access(path.join(root, rel));
}

async function checkDirectoryAssetLimits(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await checkDirectoryAssetLimits(full);
    } else {
      const info = await stat(full);
      if (info.size >= CF_ASSET_LIMIT_BYTES) {
        throw new Error(
          `Asset exceeds Cloudflare 25 MiB limit: ${path.relative(root, full)} (${(info.size / (1024 * 1024)).toFixed(2)} MiB)`,
        );
      }
    }
  }
}

await checkDirectoryAssetLimits(path.join(root, "public"));

const modelStat = await stat(path.join(root, "public/models/realesr-general-x4v3.onnx"));
if (modelStat.size < 4_000_000 || modelStat.size >= CF_ASSET_LIMIT_BYTES) {
  throw new Error(`Unexpected ONNX model size: ${modelStat.size} bytes`);
}

console.log(`Build check passed (${requiredFiles.length} required files, all assets < 25 MiB, model=${modelStat.size} bytes).`);
