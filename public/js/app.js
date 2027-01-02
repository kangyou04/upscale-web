import { removeBackgroundInBrowser, removeBackgroundOnServer } from "./bg-remover.js";
import { exportCompareCardPng } from "./compare-card.js";
import { composeCutoutStudio, isCutoutPassthrough, normalizeHexColor } from "./cutout-studio.js";
import {
  compressImageInBrowser,
  computeResizeDimensions,
  formatByteSize,
  normalizeCompressFormat,
} from "./image-compressor.js";
import { restoreFacesOnBlob } from "./face-restorer.js";
import { buildAutoCornerMaskCanvas, eraseInBrowser } from "./lama-eraser.js";
import { inspectImageMetadata, stripImageMetadata } from "./metadata-inspector.js";
import { buildZipBlob } from "./zip-builder.js";
import { upscaleWithKandinsky } from "./kandinsky-client.js";
import {
  computeSafeWebGpuDimensions,
  fitDimensions,
  getDevicePerfProfile,
  probeBrowserAccelerator,
  upscaleInBrowser,
} from "./webgpu-upscaler.js";
import { initAnalytics, trackEvent } from "./analytics.js";
import { consumeStudioHandoffBlob } from "../motion-gif/frame-extractor.js";

const configEl = document.getElementById("boot-config");
if (!configEl) {
  throw new Error("Missing boot-config element.");
}

const CONFIG = JSON.parse(configEl.textContent);
const T = CONFIG.copy;
const APP_RT_I18N = {
  ko: {
    specEraser: "AI 지우개",
    specMeta: "EXIF · AI 프롬프트 검사",
    specCompress: "로컬 용량 압축 · 포맷 변환",
    tagCompressed: (fmt, pct) => (pct > 0 ? `${fmt.toUpperCase()} (-${pct}%)` : fmt.toUpperCase()),
    compressSummary: (origTxt, compTxt, pct) =>
      pct > 0 ? `${origTxt} → ${compTxt} (-${pct}% 절감)` : `${origTxt} → ${compTxt}`,
    batchCompress: (fmt, kb) =>
      `용량 압축 (${fmt.toUpperCase()}${kb > 0 ? ` · ≤${kb >= 1024 ? "1MB" : `${kb}KB`}` : ""})`,
    metaVerified: "메타데이터 0건 검증 완료",
    eraseRunning: "AI 지우개 처리 중...",
    erasePrep: "AI 지우개 엔진 준비 중...",
    eraseInit: "브라우저 가속 세션 초기화 중...",
    eraseInfer: (p, d, tot) => `주변 픽셀 복원 중 (${p}${tot > 1 ? ` · 영역 ${d}/${tot}` : ""})...`,
    eraseComp: "원본 무손실 합성 중...",
    faceRunning: "인물 얼굴 선명 복원 중...",
    facePrep: "인물 얼굴 복원 엔진 준비 중...",
    faceDetect: "얼굴 위치 탐지 중...",
    faceStep: (d, tot) => `얼굴 선명 복원 중 (${d}/${tot})...`,
    tagMetaClean: "메타데이터 삭제됨 (안전)",
    tagErased: "AI 지우개 결과",
    faceCount: (n) => ` · 얼굴 ${n}명 복원`,
    faceZero: " · 얼굴 미탐지",
    styleAnime: "애니·일러스트, ",
    bgPrecise: "머리카락 정밀, ",
    bgStd: "고화질 표준, ",
    cutoutShadowTag: "자연그림자",
    cutoutBgTags: {
      transparent: "투명",
      white: "순백",
      "studio-gray": "스튜디오",
      "id-blue": "증명블루",
      "warm-cream": "웜크림",
      "peach-glow": "피치",
      "noir-dark": "다크",
      custom: "커스텀색",
    },
    metaStrippedSafe: "✓ EXIF · GPS · AI 메타데이터 완전 삭제됨 (0건 · 안전) — 저장 버튼으로 다운로드하세요",
    metaGpsWarn: "⚠ GPS 위치정보(위도·경도) 포함됨! SNS 업로드 전 삭제를 권장합니다",
    metaFound: (n) => `ℹ 메타데이터 ${n}개 항목 감지됨 (기기·촬영정보 또는 AI 프롬프트)`,
    metaClean: "✓ 개인정보·EXIF·AI 프롬프트가 없는 깨끗한 이미지입니다 (0건)",
    metaGpsKey: "GPS 위치",
    metaMapLink: "지도 보기 ↗",
    metaDevice: "기기/카메라",
    metaLens: "렌즈",
    metaDate: "촬영 일시",
    metaExposure: "촬영 설정",
    metaSoftware: "소프트웨어",
    metaStatus: "상태",
    metaNone: "감지된 촬영·GPS 정보 없음",
    copied: "✓ 복사됨",
    batchUp: (s, ani, face) => `업스케일 ×${s}${ani ? " · 애니" : ""}${face ? " · 얼굴복원" : ""}`,
    batchBg: (prec) => `배경 제거 (${prec ? "정밀" : "고화질 표준"})`,
    batchErase: "AI 지우개 (우하단 자동)",
    batchMeta: "메타데이터 완전 삭제",
    batchZipBtn: (n) => `⬇ ZIP 다운로드 (${n}장)`,
    batchStatusRun: "처리 중...",
    batchStatusDone: "✓ 완료",
    batchStatusErr: "오류",
    batchStatusWait: "대기 중",
    batchCapNotice: (max) => `일괄 처리는 한 번에 최대 ${max}장까지 지원합니다 (앞 ${max}장 등록됨).`,
    batchProg: (i, tot, name) => `일괄 처리 중 (${i} / ${tot}): ${name}`,
    batchFail: "처리 실패",
    batchDone: (ok, tot) => `일괄 처리 완료 (${ok} / ${tot}장) — ZIP으로 저장하세요`,
    batchRetryBtn: (n) => `↻ 미완료 재시도 (${n})`,
    compressTargetMet: (kb, actualTxt, pct) =>
      `✓ 목표 ${kb}KB 이하 달성 · 최종 ${actualTxt}${pct > 0 ? ` (-${pct}% 절감)` : ""}`,
    compressTargetUnmet: (kb, actualTxt) =>
      `⚠ 목표 ${kb}KB에 도달할 수 없습니다 (최소 ${actualTxt}) — 최대 크기를 줄이거나 WebP/JPG를 선택해 보세요`,
    compressCustomRangeErr: "목표 용량은 50~5000 KB 범위로 자동 보정되었습니다.",
    sheetFavLabel: "★ 즐겨찾기",
    sheetRecentLabel: "최근 사용",
    historyMode: {
      upscale: "업스케일",
      "remove-bg": "배경 제거",
      erase: "AI 지우개",
      compress: "용량 압축",
      metadata: "메타 정리",
    },
    historyDownloadTitle: "이 결과 다운로드",
    historyRemoveTitle: "기록에서 삭제",
    deviceClampNotice: (w, h, scale) =>
      `기기 메모리 보호를 위해 출력 해상도가 ${w}×${h} px로 자동 최적화됩니다 (선택 배율 ×${scale} 유지).`,
    errGpuConcurrent: "현재 원격 AI 2.0 요청을 처리 중입니다. 완료 후 다시 시도하거나 무료 브라우저 WebGPU 모드를 이용해 주세요.",
    errGpuBurst: "단시간에 요청이 집중되어 잠시 대기 중입니다. 잠시 후 다시 시도하거나 무제한 무료 브라우저 WebGPU 모드를 바로 이용해 주세요.",
    errGpuEmergency: "원격 AI 2.0 서버가 일시 점검 중입니다. 무제한 무료 브라우저 WebGPU 모드로 즉시 작업하실 수 있습니다.",
    shareTabs: {
      lyric: ["리릭 뮤직 공유하기", "음원과 SRT 가사로 리릭비디오를 무료 제작하는 도구를 공유해 보세요"],
      voice: ["AI 성우·자막 공유하기", "브라우저에서 무료 AI 성우 음성과 오타 0% SRT 자막을 만드는 도구를 공유해 보세요"],
      "3d": ["3D 텍스트·로고 공유하기", "브라우저에서 3D 입체 글자·로고 PNG와 회전 영상을 무료로 만드는 도구를 공유해 보세요"],
      camera: ["3D 카메라 프롬프트 공유하기", "100종 3D 카메라 무빙과 16종 날씨 FX로 AI 영상 프롬프트를 1초 만에 복사하는 도구를 공유해 보세요"],
      ideogram: ["Ideogram 4.6 스튜디오 공유하기", "로컬 PC ComfyUI 위에서 4K 이미지 생성과 정밀 편집을 무료로 실행하는 스튜디오를 공유해 보세요"],
      "motion-gif": ["GIF 모션 · 프레임 추출 공유하기", "사진·동영상 GIF 변환과 무손실 프레임 추출을 브라우저에서 무료로 실행하는 도구를 공유해 보세요"],
      "depth-3d": ["3D 입체 사진 영상 공유하기", "사진 1장을 로컬 AI 깊이맵으로 3D 입체 패럴랙스 영상으로 변환하는 도구를 공유해 보세요"],
    },
  },
  en: {
    specEraser: "AI Eraser",
    specMeta: "EXIF & AI Prompt Inspector",
    specCompress: "Local Compress & Convert",
    tagCompressed: (fmt, pct) => (pct > 0 ? `${fmt.toUpperCase()} (-${pct}%)` : fmt.toUpperCase()),
    compressSummary: (origTxt, compTxt, pct) =>
      pct > 0 ? `${origTxt} → ${compTxt} (-${pct}% saved)` : `${origTxt} → ${compTxt}`,
    batchCompress: (fmt, kb) =>
      `Compress (${fmt.toUpperCase()}${kb > 0 ? ` · ≤${kb >= 1024 ? "1MB" : `${kb}KB`}` : ""})`,
    metaVerified: "Verified 0 metadata tags",
    eraseRunning: "Erasing marked region...",
    erasePrep: "Preparing AI Eraser...",
    eraseInit: "Initializing browser accelerator...",
    eraseInfer: (p, d, tot) => `Inpainting pixels (${p}${tot > 1 ? ` · ${d}/${tot}` : ""})...`,
    eraseComp: "Compositing lossless result...",
    faceRunning: "Restoring facial details...",
    facePrep: "Preparing face restoration...",
    faceDetect: "Detecting faces...",
    faceStep: (d, tot) => `Restoring face (${d}/${tot})...`,
    tagMetaClean: "Metadata Stripped",
    tagErased: "AI Erased",
    faceCount: (n) => ` · ${n} face(s) restored`,
    faceZero: " · 0 faces",
    styleAnime: "Anime & Art, ",
    bgPrecise: "Hair & Edge, ",
    bgStd: "HD Standard, ",
    cutoutShadowTag: "Shadow",
    cutoutBgTags: {
      transparent: "Transparent",
      white: "White",
      "studio-gray": "Studio",
      "id-blue": "ID Blue",
      "warm-cream": "Cream",
      "peach-glow": "Peach",
      "noir-dark": "Dark",
      custom: "Custom",
    },
    metaStrippedSafe: "✓ All EXIF, GPS & AI metadata stripped (0 tags) — ready to download",
    metaGpsWarn: "⚠ GPS coordinates detected! Strip metadata before sharing online",
    metaFound: (n) => `ℹ ${n} metadata tag(s) found (device info or AI prompt)`,
    metaClean: "✓ Clean image — no EXIF, GPS, or AI prompt metadata found (0 tags)",
    metaGpsKey: "GPS",
    metaMapLink: "View Map ↗",
    metaDevice: "Camera",
    metaLens: "Lens",
    metaDate: "Date",
    metaExposure: "Exposure",
    metaSoftware: "Software",
    metaStatus: "Status",
    metaNone: "No camera or GPS tags found",
    copied: "✓ Copied",
    batchUp: (s, ani, face) => `Upscale ×${s}${ani ? " · Anime" : ""}${face ? " · Face" : ""}`,
    batchBg: (prec) => `Remove BG (${prec ? "Hair & Edge" : "HD Standard"})`,
    batchErase: "AI Eraser (Auto Corner)",
    batchMeta: "Strip Metadata",
    batchZipBtn: (n) => `⬇ Download ZIP (${n})`,
    batchStatusRun: "Processing...",
    batchStatusDone: "✓ Done",
    batchStatusErr: "Error",
    batchStatusWait: "Pending",
    batchCapNotice: (max) => `Batch queue supports up to ${max} images at once (first ${max} added).`,
    batchProg: (i, tot, name) => `Batch (${i} / ${tot}): ${name}`,
    batchFail: "Failed",
    batchDone: (ok, tot) => `Batch complete (${ok} / ${tot}) — save as ZIP`,
    batchRetryBtn: (n) => `↻ Retry Remaining (${n})`,
    compressTargetMet: (kb, actualTxt, pct) =>
      `✓ Target ≤${kb}KB achieved · Final ${actualTxt}${pct > 0 ? ` (-${pct}% saved)` : ""}`,
    compressTargetUnmet: (kb, actualTxt) =>
      `⚠ Cannot reach ${kb}KB target (minimum ${actualTxt}) — try lowering Max Size or switching to WebP/JPG`,
    compressCustomRangeErr: "Custom target size was clamped to the 50–5000 KB range.",
    sheetFavLabel: "★ Favorites",
    sheetRecentLabel: "Recent",
    historyMode: {
      upscale: "Upscale",
      "remove-bg": "Cutout",
      erase: "AI Eraser",
      compress: "Compress",
      metadata: "Clean Meta",
    },
    historyDownloadTitle: "Download this result",
    historyRemoveTitle: "Remove from history",
    deviceClampNotice: (w, h, scale) =>
      `Output is optimized to ${w}×${h} px to protect device memory (selected ×${scale} preserved).`,
    errGpuConcurrent: "Your previous remote AI 2.0 request is still processing. Please wait a moment or use unlimited Browser WebGPU.",
    errGpuBurst: "Too many remote GPU requests in a short window. Wait briefly or switch to unlimited Browser WebGPU.",
    errGpuEmergency: "Remote AI 2.0 is temporarily paused for maintenance. Unlimited Browser WebGPU is ready immediately.",
    shareTabs: {
      lyric: ["Share Lyric Music", "Share this free browser tool for creating lyric videos from audio and SRT subtitles"],
      voice: ["Share AI Voice & SRT", "Share this free local AI voiceover and exact-sync SRT subtitle studio"],
      "3d": ["Share 3D Text & Logo", "Share this free browser 3D typography, transparent 4K PNG, and spin video maker"],
      camera: ["Share 3D Camera Studio", "Share 100 3D camera moves and 16 live weather FX for instant AI video prompts"],
      ideogram: ["Share Ideogram 4.6 Local Studio", "Share free local 4K text-to-image and multi-turn precision editing on ComfyUI"],
      "motion-gif": ["Share GIF Motion & Frame Studio", "Share free local GIF sticker motion, GIF-to-MP4 conversion, and lossless video frame extraction"],
      "depth-3d": ["Share 3D Depth Photo Maker", "Share this free local AI tool that turns a single photo into a 3D parallax video"],
    },
  },
  ja: {
    specEraser: "AI消しゴム",
    specMeta: "EXIF・AIプロンプト解析",
    specCompress: "ローカル容量圧縮・変換",
    tagCompressed: (fmt, pct) => (pct > 0 ? `${fmt.toUpperCase()} (-${pct}%)` : fmt.toUpperCase()),
    compressSummary: (origTxt, compTxt, pct) =>
      pct > 0 ? `${origTxt} → ${compTxt} (-${pct}% 削減)` : `${origTxt} → ${compTxt}`,
    batchCompress: (fmt, kb) =>
      `容量圧縮（${fmt.toUpperCase()}${kb > 0 ? ` · ≤${kb >= 1024 ? "1MB" : `${kb}KB`}` : ""}）`,
    metaVerified: "メタデータ 0件を検証完了",
    eraseRunning: "AI消しゴムで処理中...",
    erasePrep: "AI消しゴムを準備中...",
    eraseInit: "ブラウザ高速セッションを初期化中...",
    eraseInfer: (p, d, tot) => `周辺ピクセルを補完中 (${p}${tot > 1 ? ` · ${d}/${tot}` : ""})...`,
    eraseComp: "元画質のまま無劣化合成中...",
    faceRunning: "人物の顔を鮮明に補正中...",
    facePrep: "顔補正エンジンを準備中...",
    faceDetect: "顔の位置を検出中...",
    faceStep: (d, tot) => `顔を鮮明に補正中 (${d}/${tot})...`,
    tagMetaClean: "メタデータ削除済（安全）",
    tagErased: "AI消しゴム結果",
    faceCount: (n) => ` · 顔${n}名を補正`,
    faceZero: " · 顔未検出",
    styleAnime: "アニメ・イラスト, ",
    bgPrecise: "毛先精密, ",
    bgStd: "高画質標準, ",
    cutoutShadowTag: "影あり",
    cutoutBgTags: {
      transparent: "透過",
      white: "純白",
      "studio-gray": "スタジオ灰",
      "id-blue": "証明ブルー",
      "warm-cream": "クリーム",
      "peach-glow": "ピーチ",
      "noir-dark": "ダーク",
      custom: "カスタム色",
    },
    metaStrippedSafe: "✓ EXIF・GPS・AIメタデータを完全削除しました（0件・安全）— 保存ボタンでダウンロードできます",
    metaGpsWarn: "⚠ GPS位置情報が含まれています！SNS投稿前の削除を推奨します",
    metaFound: (n) => `ℹ メタデータ ${n}件を検出（端末・撮影情報またはAIプロンプト）`,
    metaClean: "✓ 個人情報・EXIF・AIプロンプトのないクリーンな画像です（0件）",
    metaGpsKey: "GPS位置",
    metaMapLink: "地図で見る ↗",
    metaDevice: "機種・カメラ",
    metaLens: "レンズ",
    metaDate: "撮影日時",
    metaExposure: "露出設定",
    metaSoftware: "ソフトウェア",
    metaStatus: "状態",
    metaNone: "撮影・GPS情報は検出されませんでした",
    copied: "✓ コピー済",
    batchUp: (s, ani, face) => `高画質化 ×${s}${ani ? " · アニメ" : ""}${face ? " · 顔補正" : ""}`,
    batchBg: (prec) => `背景透過（${prec ? "毛先精密" : "高画質標準"}）`,
    batchErase: "AI消しゴム（右下自動）",
    batchMeta: "メタデータ完全削除",
    batchZipBtn: (n) => `⬇ ZIPダウンロード (${n}枚)`,
    batchStatusRun: "処理中...",
    batchStatusDone: "✓ 完了",
    batchStatusErr: "エラー",
    batchStatusWait: "待機中",
    batchCapNotice: (max) => `一括処理は1回につき最大${max}枚まで対応しています（先頭${max}枚を登録しました）。`,
    batchProg: (i, tot, name) => `一括処理中 (${i} / ${tot}): ${name}`,
    batchFail: "処理失敗",
    batchDone: (ok, tot) => `一括処理完了 (${ok} / ${tot}枚) — ZIPで保存してください`,
    batchRetryBtn: (n) => `↻ 未完了を再実行 (${n})`,
    compressTargetMet: (kb, actualTxt, pct) =>
      `✓ 目標${kb}KB以下を達成 · 最終${actualTxt}${pct > 0 ? ` (-${pct}% 削減)` : ""}`,
    compressTargetUnmet: (kb, actualTxt) =>
      `⚠ 目標${kb}KBに到達できません (最小${actualTxt}) — 最大解像度を下げるかWebP/JPGをお試しください`,
    compressCustomRangeErr: "目標容量は50〜5000 KBの範囲に自動調整されました。",
    sheetFavLabel: "★ お気に入り",
    sheetRecentLabel: "最近使用",
    historyMode: {
      upscale: "高画質化",
      "remove-bg": "背景透過",
      erase: "AI消しゴム",
      compress: "容量圧縮",
      metadata: "メタ削除",
    },
    historyDownloadTitle: "この結果をダウンロード",
    historyRemoveTitle: "履歴から削除",
    deviceClampNotice: (w, h, scale) =>
      `端末メモリ保護のため出力解像度を ${w}×${h} px に自動最適化します（選択倍率 ×${scale} 維持）。`,
    errGpuConcurrent: "前のリモートAI 2.0リクエストを処理中です。完了後に再試行するか無料WebGPUモードをご利用ください。",
    errGpuBurst: "短時間にリクエストが集中しました。少し待つか無制限の無料ブラウザWebGPUモードをご利用ください。",
    errGpuEmergency: "リモートAI 2.0は一時メンテナンス中です。無制限の無料ブラウザWebGPUモードで今すぐ作業できます。",
    shareTabs: {
      lyric: ["リリック動画を共有", "音源とSRT歌詞からブラウザで無料リリック動画を作れるツールを共有できます"],
      voice: ["AI音声・字幕を共有", "ブラウザ内でAIナレーション音声と高精度SRT字幕を無料作成できるツールを共有"],
      "3d": ["3Dテキスト・ロゴを共有", "透過4K PNGや回転動画を作れる無料3D文字・ロゴ作成ツールを共有"],
      camera: ["3Dカメラプロンプトを共有", "100種3Dカメラワークと16種天気FXでAI動画プロンプトを1秒コピーできるツールを共有"],
      ideogram: ["Ideogram 4.6 スタジオを共有", "ローカルComfyUIで4K画像生成と精密編集を無料実行できるスタジオを共有"],
      "motion-gif": ["GIFモーション・フレーム抽出を共有", "写真・動画のGIF変換と無劣化フレーム抽出がブラウザ内で無料利用できるツールを共有"],
      "depth-3d": ["3D立体写真メーカーを共有", "1枚の写真からローカルAI深度推定で3Dパララックス動画を作れるツールを共有"],
    },
  },
  zh: {
    specEraser: "AI 橡皮擦",
    specMeta: "EXIF · AI 提示词检测",
    specCompress: "本地压缩与格式转换",
    tagCompressed: (fmt, pct) => (pct > 0 ? `${fmt.toUpperCase()} (-${pct}%)` : fmt.toUpperCase()),
    compressSummary: (origTxt, compTxt, pct) =>
      pct > 0 ? `${origTxt} → ${compTxt} (省 ${pct}%)` : `${origTxt} → ${compTxt}`,
    batchCompress: (fmt, kb) =>
      `体积压缩（${fmt.toUpperCase()}${kb > 0 ? ` · ≤${kb >= 1024 ? "1MB" : `${kb}KB`}` : ""}）`,
    metaVerified: "已验证 0 条元数据标签",
    eraseRunning: "AI 橡皮擦正在处理中...",
    erasePrep: "正在准备 AI 橡皮擦...",
    eraseInit: "正在初始化浏览器加速会话...",
    eraseInfer: (p, d, tot) => `正在修复周边像素 (${p}${tot > 1 ? ` · 区域 ${d}/${tot}` : ""})...`,
    eraseComp: "正在无损合成原图...",
    faceRunning: "正在清晰修复人脸细节...",
    facePrep: "正在准备人脸修复引擎...",
    faceDetect: "正在检测人脸位置...",
    faceStep: (d, tot) => `正在修复人脸 (${d}/${tot})...`,
    tagMetaClean: "元数据已清除（安全）",
    tagErased: "AI 消除结果",
    faceCount: (n) => ` · 已修复 ${n} 张人脸`,
    faceZero: " · 未检测到人脸",
    styleAnime: "动漫·插画, ",
    bgPrecise: "发丝精细, ",
    bgStd: "高清标准, ",
    cutoutShadowTag: "自然阴影",
    cutoutBgTags: {
      transparent: "透明",
      white: "纯白",
      "studio-gray": "影棚灰",
      "id-blue": "证件蓝",
      "warm-cream": "暖奶油",
      "peach-glow": "蜜桃渐变",
      "noir-dark": "暗黑",
      custom: "自定义色",
    },
    metaStrippedSafe: "✓ 已彻底清除全部 EXIF · GPS · AI 元数据（0 条 · 安全）— 请点击保存下载",
    metaGpsWarn: "⚠ 检测到 GPS 经纬度定位信息！建议在分享前清除元数据",
    metaFound: (n) => `ℹ 检测到 ${n} 项元数据（设备拍摄信息或 AI 提示词）`,
    metaClean: "✓ 图片干净无隐私风险 — 未检测到 EXIF、GPS 或 AI 提示词（0 条）",
    metaGpsKey: "GPS 定位",
    metaMapLink: "查看地图 ↗",
    metaDevice: "设备/相机",
    metaLens: "镜头",
    metaDate: "拍摄时间",
    metaExposure: "曝光参数",
    metaSoftware: "软件",
    metaStatus: "状态",
    metaNone: "未检测到拍摄或 GPS 信息",
    copied: "✓ 已复制",
    batchUp: (s, ani, face) => `超清放大 ×${s}${ani ? " · 动漫" : ""}${face ? " · 人脸" : ""}`,
    batchBg: (prec) => `抠图去背景（${prec ? "发丝精细" : "高清标准"}）`,
    batchErase: "AI 橡皮擦（右下角自动）",
    batchMeta: "彻底清除元数据",
    batchZipBtn: (n) => `⬇ 下载 ZIP (${n}张)`,
    batchStatusRun: "处理中...",
    batchStatusDone: "✓ 完成",
    batchStatusErr: "错误",
    batchStatusWait: "等待中",
    batchCapNotice: (max) => `批量队列单次最多支持 ${max} 张图片（已添加前 ${max} 张）。`,
    batchProg: (i, tot, name) => `正在批量处理 (${i} / ${tot}): ${name}`,
    batchFail: "处理失败",
    batchDone: (ok, tot) => `批量处理完成 (${ok} / ${tot}张) — 请点击下载 ZIP`,
    batchRetryBtn: (n) => `↻ 重试未完成 (${n})`,
    compressTargetMet: (kb, actualTxt, pct) =>
      `✓ 已达到目标 ≤${kb}KB · 最终 ${actualTxt}${pct > 0 ? ` (省 ${pct}%)` : ""}`,
    compressTargetUnmet: (kb, actualTxt) =>
      `⚠ 无法压缩至 ${kb}KB 以内 (最低 ${actualTxt}) — 建议降低最大尺寸或切换 WebP/JPG`,
    compressCustomRangeErr: "自定义目标体积已自动调整至 50–5000 KB 范围。",
    sheetFavLabel: "★ 收藏",
    sheetRecentLabel: "最近使用",
    historyMode: {
      upscale: "超清放大",
      "remove-bg": "抠图去背",
      erase: "AI 消除",
      compress: "图片压缩",
      metadata: "清除元数据",
    },
    historyDownloadTitle: "下载此结果",
    historyRemoveTitle: "从历史中删除",
    deviceClampNotice: (w, h, scale) =>
      `为保护设备内存，输出分辨率将自动优化为 ${w}×${h} px（保留所选 ×${scale} 倍率）。`,
    errGpuConcurrent: "您上一个远程 AI 2.0 任务仍在处理中，请稍候或直接使用免费无限制的浏览器 WebGPU 模式。",
    errGpuBurst: "短时间内请求过于频繁，请稍后再试或立即切换免费无限制的浏览器 WebGPU 模式。",
    errGpuEmergency: "远程 AI 2.0 正在临时维护，您可以立即使用免费无限制的浏览器 WebGPU 模式。",
    shareTabs: {
      lyric: ["分享歌词视频工作室", "分享这款用音频与 SRT 歌词在浏览器免费制作短视频的工具"],
      voice: ["分享 AI 配音·字幕", "分享这款在浏览器本地免费生成自然配音与精准 SRT 字幕的工具"],
      "3d": ["分享 3D 立体文字·标志", "分享这款在浏览器免费制作 4K 透明 PNG 与旋转视频的 3D 工具"],
      camera: ["分享 3D 相机运镜工作室", "分享 100 种 3D 运镜与 16 种天气特效一键生成 AI 视频提示词的工具"],
      ideogram: ["分享 Ideogram 4.6 工作室", "分享在本地 ComfyUI 免费无限运行 4K 图像生成与精细编辑的工具"],
      "motion-gif": ["分享 GIF 动图与抽帧工作室", "分享在浏览器本地免费制作动态 GIF 贴纸、视频互转与无损提取尾帧的工具"],
      "depth-3d": ["分享 3D 立体照片工作室", "分享用单张照片在浏览器本地生成 3D 视差短视频的免费工具"],
    },
  },
};
const RT = APP_RT_I18N[CONFIG.lang] || APP_RT_I18N.en;
const LANG_STORAGE_KEY = "ai-photo-upscale.lang";
const THEME_STORAGE_KEY = "ai-photo-upscale.theme";
const AI20_QUOTA_KEY = "ai-photo-upscale.ai20-quota";
const ZWS_RECENT_KEY = "zws.recentTools";
const ZWS_FAV_KEY = "zws.favoriteTools";
const VALID_STUDIO_TABS = ["upscale", "lyric", "voice", "3d", "camera", "ideogram", "motion-gif", "depth-3d"];
const AI20_DAILY_LIMIT = CONFIG.ai20DailyLimit ?? 0; // 0 = unlimited

function getTodayKey() {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function getAi20UsedToday() {
  try {
    const raw = localStorage.getItem(AI20_QUOTA_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    if (parsed?.date !== getTodayKey()) return 0;
    return Math.max(0, Number(parsed.used) || 0);
  } catch {
    return 0;
  }
}

function incrementAi20UsedToday() {
  const next = getAi20UsedToday() + 1;
  try {
    localStorage.setItem(AI20_QUOTA_KEY, JSON.stringify({ date: getTodayKey(), used: next }));
  } catch {
    // Ignore storage errors.
  }
  return next;
}

let serverAi20Remaining = null;

function getAi20Remaining() {
  if (AI20_DAILY_LIMIT <= 0) return Infinity;
  const localLeft = Math.max(0, AI20_DAILY_LIMIT - getAi20UsedToday());
  if (typeof serverAi20Remaining === "number") {
    return Math.min(localLeft, Math.max(0, serverAi20Remaining));
  }
  return localLeft;
}

async function syncServerAi20Quota() {
  if (AI20_DAILY_LIMIT <= 0) return;
  try {
    const res = await fetch("/api/ai20/quota", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    if (typeof data?.remaining === "number") {
      serverAi20Remaining = Math.max(0, data.remaining);
      if (usesRemoteEngine()) {
        const left = getAi20Remaining();
        showNotice(
          formatAi20Message(left > 0 ? T.ai20BetaNotice : T.ai20BetaExhausted, left),
          left <= 0,
        );
      }
    }
  } catch {
    // Ignore offline quota probe errors.
  }
}

function formatAi20Message(template, left) {
  return String(template || "")
    .replaceAll("{limit}", String(AI20_DAILY_LIMIT))
    .replaceAll("{left}", String(left));
}

(function restoreTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    document.documentElement.dataset.theme = saved === "light" ? "light" : "dark";
  } catch {
    document.documentElement.dataset.theme = "dark";
  }
})();

const el = {
  langDropdown: document.getElementById("lang-dropdown"),
  langTrigger: document.getElementById("lang-trigger"),
  langMenu: document.getElementById("lang-menu"),
  themeToggleBtn: document.getElementById("theme-toggle-btn"),
  navUploadBtn: document.getElementById("nav-upload-btn"),
  runtimePill: document.getElementById("runtime-pill"),
  runtimeState: document.getElementById("runtime-state"),
  modeButtons: [...document.querySelectorAll("[data-mode]")],
  engineButtons: [...document.querySelectorAll("[data-engine]")],
  engineWebGpuNote: document.getElementById("engine-webgpu-note"),
  engineKandinskyNote: document.getElementById("engine-kandinsky-note"),
  engineKandinskyBadge: document.getElementById("engine-kandinsky-badge"),
  scaleGroup: document.getElementById("scale-group"),
  scaleButtons: [...document.querySelectorAll("[data-scale]")],
  localModelOptions: document.getElementById("local-model-options"),
  upscaleModelGroup: document.getElementById("upscale-model-group"),
  upscaleModelButtons: [...document.querySelectorAll("[data-upscale-model]")],
  photoStyleOptions: document.getElementById("photo-style-options"),
  photoStyleButtons: [...document.querySelectorAll("[data-photo-style]")],
  faceRestoreBtn: document.getElementById("face-restore-btn"),
  bgModelGroup: document.getElementById("bg-model-group"),
  bgModelButtons: [...document.querySelectorAll("[data-bg-model]")],
  cutoutStudioControls: document.getElementById("cutout-studio-controls"),
  cutoutBgButtons: [...document.querySelectorAll("[data-cutout-bg]")],
  cutoutCustomColor: document.getElementById("cutout-custom-color"),
  cutoutShadowBtn: document.getElementById("cutout-shadow-btn"),
  cutoutAspectButtons: [...document.querySelectorAll("[data-cutout-aspect]")],
  compressControls: document.getElementById("compress-controls"),
  compressFormatButtons: [...document.querySelectorAll("[data-compress-format]")],
  compressQualityInput: document.getElementById("compress-quality-input"),
  compressAuto: document.getElementById("compress-auto"),
  compressManual: document.getElementById("compress-manual"),
  compressQualityOutput: document.getElementById("compress-quality-output"),
  compressTargetButtons: [...document.querySelectorAll("[data-compress-target]")],
  compressTargetCustom: document.getElementById("compress-target-custom"),
  compressTargetApplyBtn: document.getElementById("compress-target-apply-btn"),
  compressTargetStatus: document.getElementById("compress-target-status"),
  compressEdgeButtons: [...document.querySelectorAll("[data-compress-edge]")],
  compressSavingsPill: document.getElementById("compress-savings-pill"),
  creativityGroup: document.getElementById("creativity-group"),
  creativityInput: document.getElementById("creativity-input"),
  creativityOutput: document.getElementById("creativity-output"),
  fileInput: document.getElementById("file-input"),
  dropzone: document.getElementById("dropzone"),
  pickFileBtn: document.getElementById("pick-file-btn"),
  sampleBtn: document.getElementById("sample-btn"),
  noticeBox: document.getElementById("notice-box"),
  runBtn: document.getElementById("run-btn"),
  runBtnLabel: document.getElementById("run-btn-label"),
  cancelBtn: document.getElementById("cancel-btn"),
  stagePanel: document.getElementById("stage-panel"),
  stageFrame: document.getElementById("stage-frame"),
  stageSingle: document.getElementById("stage-single"),
  sourcePreview: document.getElementById("source-preview"),
  compareStage: document.getElementById("compare-stage"),
  compareBefore: document.getElementById("compare-before"),
  compareAfter: document.getElementById("compare-after"),
  compareBeforeWrap: document.getElementById("compare-before-wrap"),
  compareDivider: document.getElementById("compare-divider"),
  compareSlider: document.getElementById("compare-slider"),
  compareTagLeft: document.getElementById("compare-tag-left"),
  compareTagRight: document.getElementById("compare-tag-right"),
  compareDemoBanner: document.getElementById("compare-demo-banner"),
  progressOverlay: document.getElementById("progress-overlay"),
  progressText: document.getElementById("progress-text"),
  progressFill: document.getElementById("progress-fill"),
  progressMeta: document.getElementById("progress-meta"),
  stageSpecs: document.getElementById("stage-specs"),
  zoomOutBtn: document.getElementById("zoom-out-btn"),
  zoomResetBtn: document.getElementById("zoom-reset-btn"),
  zoomInBtn: document.getElementById("zoom-in-btn"),
  loupeToggleBtn: document.getElementById("loupe-toggle-btn"),
  fullscreenBtn: document.getElementById("fullscreen-btn"),
  fullscreenLabel: document.getElementById("fullscreen-label"),
  downloadBtn: document.getElementById("download-btn"),
  saveCompareBtn: document.getElementById("save-compare-btn"),
  pwaInstallBtn: document.getElementById("pwa-install-btn"),
  footerPwaInstallBtn: document.getElementById("footer-pwa-install-btn"),
  sendToCompressBtn: document.getElementById("send-to-compress-btn"),
  sendToCameraBtn: document.getElementById("send-to-camera-btn"),
  sendToDepth3dBtn: document.getElementById("send-to-depth3d-btn"),
  sendToMotionGifBtn: document.getElementById("send-to-motion-gif-btn"),
  clearBtn: document.getElementById("clear-btn"),
  eraserCanvas: document.getElementById("eraser-canvas"),
  eraserCursor: document.getElementById("eraser-cursor"),
  eraserControls: document.getElementById("eraser-controls"),
  eraserToolButtons: Array.from(document.querySelectorAll("[data-eraser-tool]")),
  eraserBrushSize: document.getElementById("eraser-brush-size"),
  eraserBrushVal: document.getElementById("eraser-brush-val"),
  eraserAutoCornerBtn: document.getElementById("eraser-auto-corner-btn"),
  eraserUndoBtn: document.getElementById("eraser-undo-btn"),
  eraserClearBtn: document.getElementById("eraser-clear-btn"),
  eraserContinueBtn: document.getElementById("eraser-continue-btn"),
  batchPanel: document.getElementById("batch-panel"),
  batchCount: document.getElementById("batch-count"),
  batchModeChip: document.getElementById("batch-mode-chip"),
  batchRunBtn: document.getElementById("batch-run-btn"),
  batchRetryBtn: document.getElementById("batch-retry-btn"),
  batchZipBtn: document.getElementById("batch-zip-btn"),
  batchClearBtn: document.getElementById("batch-clear-btn"),
  batchList: document.getElementById("batch-list"),
  historyStrip: document.getElementById("history-strip"),
  historyCount: document.getElementById("history-count"),
  historyMem: document.getElementById("history-mem"),
  historyList: document.getElementById("history-list"),
  historyClearBtn: document.getElementById("history-clear-btn"),
  mobileStudioTrigger: document.getElementById("mobile-studio-trigger"),
  mobileStudioIcon: document.getElementById("mobile-studio-icon"),
  mobileStudioName: document.getElementById("mobile-studio-name"),
  studioSheetBtn: document.getElementById("studio-sheet-btn"),
  studioSheetModal: document.getElementById("studio-sheet-modal"),
  studioSheetCloseBtn: document.getElementById("studio-sheet-close-btn"),
  studioSheetQuick: document.getElementById("studio-sheet-quick"),
  studioSheetGrid: document.getElementById("studio-sheet-grid"),
  sheetShareBtn: document.getElementById("sheet-share-btn"),
  sheetFeedbackBtn: document.getElementById("sheet-feedback-btn"),
  metadataControls: document.getElementById("metadata-controls"),
  metaRiskBadge: document.getElementById("meta-risk-badge"),
  metaFieldCount: document.getElementById("meta-field-count"),
  metaCards: document.getElementById("meta-cards"),
  metaCameraList: document.getElementById("meta-camera-list"),
  metaAiCard: document.getElementById("meta-ai-card"),
  metaAiPrompt: document.getElementById("meta-ai-prompt"),
  metaCopyPromptBtn: document.getElementById("meta-copy-prompt-btn"),
  metaRawDetails: document.getElementById("meta-raw-details"),
  metaRawList: document.getElementById("meta-raw-list"),
  dockEngineRow: document.getElementById("dock-engine-row"),
  engineGroup: document.querySelector(".dock-group--engine"),
  loupePanel: document.getElementById("loupe-panel"),
  loupeSizeInput: document.getElementById("loupe-size-input"),
  loupeSizeOutput: document.getElementById("loupe-size-output"),
  loupeActualBtn: document.getElementById("loupe-actual-btn"),
  loupeOverviews: [...document.querySelectorAll("[data-overview]")],
  loupeImages: [document.getElementById("loupe-ref-img"), document.getElementById("loupe-res-img")],
  loupeBoxes: [document.getElementById("loupe-ref-box"), document.getElementById("loupe-res-box")],
  loupeCanvases: [document.getElementById("loupe-ref-canvas"), document.getElementById("loupe-res-canvas")],
};

const VALID_INITIAL_MODES = new Set(["upscale", "remove-bg", "erase", "compress", "metadata"]);
const INITIAL_MODE = VALID_INITIAL_MODES.has(CONFIG.initialMode) ? CONFIG.initialMode : "upscale";

const state = {
  mode: INITIAL_MODE,
  lastResultMode: INITIAL_MODE,
  engine: "webgpu",
  scale: 4,
  upscaleModel: "photo",
  photoStyle: "natural",
  faceRestore: false,
  bgModel: "ben2",
  cutoutBg: "transparent",
  cutoutCustomColor: "#dbeafe",
  cutoutShadow: false,
  cutoutAspect: "original",
  compressFormat: "webp",
  compressQuality: 84,
  compressAuto: true,
  compressTargetKB: 0,
  compressMaxEdge: 0,
  rawCutoutBlob: null,
  rawCutoutRefBlob: null,
  rawCutoutMeta: null,
  rawCutoutSec: "0.0",
  rawCutoutProvider: "LOCAL",
  creativity: 4,
  isDemoShowcase: true,
  sourceFile: null,
  sourceBitmap: null,
  sourceUrl: null,
  referenceUrl: null,
  referenceBlob: null,
  resultUrl: null,
  resultBlob: null,
  abortController: null,
  busy: false,
  comparePercent: 50,
  view: {
    zoom: 1,
    panX: 0,
    panY: 0,
    minZoom: 1,
    maxZoom: 8,
    dragMode: null,
    dragStartX: 0,
    dragStartY: 0,
    panStartX: 0,
    panStartY: 0,
  },
  loupe: {
    centerX: 0,
    centerY: 0,
    cropSize: 192,
    needsReset: true,
    focusNormX: 0.5,
    focusNormY: 0.5,
  },
};

function showNotice(message, isError = false) {
  if (!message) {
    el.noticeBox.hidden = true;
    el.noticeBox.textContent = "";
    el.noticeBox.classList.remove("is-error");
    return;
  }
  el.noticeBox.hidden = false;
  el.noticeBox.textContent = message;
  el.noticeBox.classList.toggle("is-error", isError);
}

function revokeUrl(key) {
  if (state[key]) {
    URL.revokeObjectURL(state[key]);
    state[key] = null;
  }
}

function setComparePosition(percent) {
  const clamped = Math.max(0, Math.min(100, Number(percent)));
  state.comparePercent = clamped;
  el.compareBeforeWrap.style.clipPath = `inset(0 ${100 - clamped}% 0 0)`;
  el.compareDivider.style.left = `${clamped}%`;
  el.compareSlider.value = String(clamped);
}

function clampPan(panX, panY, zoom) {
  if (zoom <= 1.001) return { panX: 0, panY: 0 };
  const rect = el.stageFrame.getBoundingClientRect();
  const maxX = Math.max(0, (rect.width * (zoom - 1)) / 2);
  const maxY = Math.max(0, (rect.height * (zoom - 1)) / 2);
  return {
    panX: Math.max(-maxX, Math.min(maxX, panX)),
    panY: Math.max(-maxY, Math.min(maxY, panY)),
  };
}

function applyStageTransform() {
  const { zoom, panX, panY } = state.view;
  const value = zoom <= 1.001 ? "translate(0px, 0px) scale(1)" : `translate(${panX.toFixed(1)}px, ${panY.toFixed(1)}px) scale(${zoom.toFixed(4)})`;
  el.compareBefore.style.transform = value;
  el.compareAfter.style.transform = value;
  el.sourcePreview.style.transform = value;

  const isZoomed = zoom > 1.01;
  el.stageFrame.classList.toggle("is-zoomed", isZoomed);
  el.zoomResetBtn.textContent = `${Math.round(zoom * 100)}%`;
  el.zoomOutBtn.disabled = !isZoomed;
  el.zoomInBtn.disabled = zoom >= state.view.maxZoom - 0.01;
}

function resetStageZoom() {
  state.view.zoom = 1;
  state.view.panX = 0;
  state.view.panY = 0;
  applyStageTransform();
}

function setStageZoom(nextZoom, clientX, clientY) {
  const clampedZoom = Math.max(state.view.minZoom, Math.min(state.view.maxZoom, nextZoom));
  if (clampedZoom <= 1.01) {
    resetStageZoom();
    return;
  }
  const rect = el.stageFrame.getBoundingClientRect();
  const dx = typeof clientX === "number" ? clientX - rect.left - rect.width / 2 : 0;
  const dy = typeof clientY === "number" ? clientY - rect.top - rect.height / 2 : 0;
  const scaleRatio = clampedZoom / state.view.zoom;
  const rawPanX = dx - (dx - state.view.panX) * scaleRatio;
  const rawPanY = dy - (dy - state.view.panY) * scaleRatio;
  const clamped = clampPan(rawPanX, rawPanY, clampedZoom);

  state.view.zoom = clampedZoom;
  state.view.panX = clamped.panX;
  state.view.panY = clamped.panY;
  applyStageTransform();
}

function showDemoShowcase() {
  resetStageZoom();
  state.isDemoShowcase = true;
  if (el.saveCompareBtn) el.saveCompareBtn.disabled = true;
  el.stageSingle.hidden = true;
  el.compareStage.hidden = false;
  el.compareBefore.src = CONFIG.demoImageUrl;
  el.compareAfter.src = CONFIG.demoImageUrl;
  const isSeoToolDemo = Boolean(CONFIG.seoMeta) && state.mode === INITIAL_MODE && state.mode !== "upscale";
  el.compareBefore.classList.toggle("compare-img--demo-blur", !isSeoToolDemo);
  el.compareTagLeft.hidden = isSeoToolDemo;
  el.compareTagRight.hidden = isSeoToolDemo;
  el.compareDivider.hidden = isSeoToolDemo;
  el.compareSlider.hidden = isSeoToolDemo;
  el.compareTagLeft.textContent = isSeoToolDemo ? T.beforeLabel : T.demoBeforeLabel;
  el.compareTagRight.textContent = isSeoToolDemo ? T.afterLabelBg : T.demoAfterLabel;
  el.compareDemoBanner.textContent = isSeoToolDemo ? CONFIG.seoMeta.demoBanner : T.demoBanner;
  el.compareDemoBanner.hidden = false;
  el.stageSpecs.textContent = isSeoToolDemo ? CONFIG.seoMeta.demoSpecs : T.demoSpecs;
  setComparePosition(isSeoToolDemo ? 0 : 50);
}

function updateExpectedSpecs() {
  // Preserve completed result specs on stage until user switches mode or loads a new image
  if (state.resultBlob && !el.compareStage.hidden && state.lastResultMode === state.mode) {
    return;
  }
  if (!state.sourceBitmap) {
    if (state.isDemoShowcase) {
      const isSeoToolDemo = Boolean(CONFIG.seoMeta) && state.mode === INITIAL_MODE && state.mode !== "upscale";
      el.stageSpecs.textContent = isSeoToolDemo ? CONFIG.seoMeta.demoSpecs : T.demoSpecs;
      el.compareDemoBanner.textContent = isSeoToolDemo ? CONFIG.seoMeta.demoBanner : T.demoBanner;
      el.compareBefore.classList.toggle("compare-img--demo-blur", !isSeoToolDemo);
      el.compareTagLeft.hidden = isSeoToolDemo;
      el.compareTagRight.hidden = isSeoToolDemo;
      el.compareDivider.hidden = isSeoToolDemo;
      el.compareSlider.hidden = isSeoToolDemo;
      el.compareTagLeft.textContent = isSeoToolDemo ? T.beforeLabel : T.demoBeforeLabel;
      el.compareTagRight.textContent = isSeoToolDemo ? T.afterLabelBg : T.demoAfterLabel;
    }
    return;
  }
  const { width, height } = state.sourceBitmap;
  if (state.mode === "remove-bg") {
    el.stageSpecs.textContent = `${T.metaInput} ${width}×${height} → ${T.metaOutput} ${width}×${height} px (PNG)`;
    if (!el.noticeBox.classList.contains("is-error")) {
      showNotice("");
    }
    return;
  }
  if (state.mode === "erase") {
    el.stageSpecs.textContent = `${T.metaInput} ${width}×${height} → ${T.metaOutput} ${width}×${height} px (${RT.specEraser})`;
    if (!el.noticeBox.classList.contains("is-error")) {
      showNotice("");
    }
    return;
  }
  if (state.mode === "metadata") {
    const kb = Math.max(1, Math.round((state.sourceFile?.size || 0) / 1024));
    el.stageSpecs.textContent = `${T.metaInput} ${width}×${height} px · ${kb} KB (${RT.specMeta})`;
    if (!el.noticeBox.classList.contains("is-error")) {
      showNotice("");
    }
    return;
  }
  if (state.mode === "compress") {
    const dims = computeResizeDimensions(width, height, state.compressMaxEdge);
    const origTxt = formatByteSize(state.sourceFile?.size || 0);
    const capTxt = state.compressTargetKB > 0 ? ` · ≤${state.compressTargetKB >= 1024 ? "1 MB" : `${state.compressTargetKB} KB`}` : "";
    el.stageSpecs.textContent = `${T.metaInput} ${width}×${height} (${origTxt}) → ${T.metaOutput} ${dims.width}×${dims.height} px (${state.compressFormat.toUpperCase()}${capTxt})`;
    if (!el.noticeBox.classList.contains("is-error")) {
      showNotice("");
    }
    return;
  }
  if (state.engine === "webgpu") {
    const safeDims = computeSafeWebGpuDimensions(width, height, CONFIG.maxWebGpuInputSide, state.scale, 4);
    el.stageSpecs.textContent = `${T.metaInput} ${width}×${height} → ${T.metaOutput} ${safeDims.outputWidth}×${safeDims.outputHeight} px (×${state.scale})`;
    if (safeDims.deviceClamped) {
      showNotice(RT.deviceClampNotice(safeDims.outputWidth, safeDims.outputHeight, state.scale), false);
    } else if (safeDims.resized) {
      showNotice(T.warnResized, false);
    } else if (!el.noticeBox.classList.contains("is-error")) {
      showNotice("");
    }
    return;
  }
  const maxSide = Math.floor(CONFIG.maxKandinskyOutputSide / state.scale);
  const fitted = fitDimensions(width, height, maxSide);
  const outW = fitted.width * state.scale;
  const outH = fitted.height * state.scale;
  el.stageSpecs.textContent = `${T.metaInput} ${width}×${height} → ${T.metaOutput} ${outW}×${outH} px (×${state.scale})`;
  if (fitted.resized) {
    showNotice(T.warnResized, false);
  } else if (state.engine !== "kandinsky" && !el.noticeBox.classList.contains("is-error")) {
    showNotice("");
  }
}

function syncEngineControls() {
  const isBg = state.mode === "remove-bg";
  const isErase = state.mode === "erase";
  const isMeta = state.mode === "metadata";
  const isCompress = state.mode === "compress";

  el.modeButtons.forEach((btn) => {
    const active = btn.dataset.mode === state.mode;
    btn.classList.toggle("is-selected", active);
    btn.setAttribute("aria-checked", String(active));
  });

  el.engineButtons.forEach((btn) => {
    const active = btn.dataset.engine === state.engine;
    btn.classList.toggle("is-selected", active);
    btn.setAttribute("aria-checked", String(active));
  });

  if (el.dockEngineRow) {
    el.dockEngineRow.hidden = isErase || isMeta || isCompress;
  }
  if (el.engineGroup) {
    el.engineGroup.hidden = isErase || isMeta || isCompress;
  }
  if (el.eraserControls) {
    el.eraserControls.hidden = !isErase;
  }
  if (el.metadataControls) {
    el.metadataControls.hidden = !isMeta;
  }
  if (el.compressControls) {
    el.compressControls.hidden = !isCompress;
  }
  el.compressFormatButtons.forEach((btn) => {
    const active = btn.dataset.compressFormat === state.compressFormat;
    btn.classList.toggle("is-selected", active);
    btn.setAttribute("aria-checked", String(active));
  });
  const allowAuto = state.compressTargetKB > 0 && state.compressFormat !== "png";
  if (el.compressAuto && el.compressManual) {
    el.compressAuto.hidden = !allowAuto;
    el.compressAuto.classList.toggle("is-active", allowAuto && state.compressAuto);
    el.compressAuto.setAttribute("aria-pressed", String(allowAuto && state.compressAuto));
    el.compressManual.hidden = allowAuto && state.compressAuto;
  }
  if (el.compressQualityOutput) {
    el.compressQualityOutput.textContent = `${state.compressQuality}%`;
  }
  el.compressTargetButtons.forEach((btn) => {
    const active = Number(btn.dataset.compressTarget) === state.compressTargetKB;
    btn.classList.toggle("is-selected", active);
    btn.setAttribute("aria-checked", String(active));
  });
  el.compressEdgeButtons.forEach((btn) => {
    const active = Number(btn.dataset.compressEdge) === state.compressMaxEdge;
    btn.classList.toggle("is-selected", active);
    btn.setAttribute("aria-checked", String(active));
  });

  if (el.engineWebGpuNote) {
    el.engineWebGpuNote.textContent = isBg ? T.engineWebGpuNoteBg : T.engineWebGpuNote;
  }
  if (el.engineKandinskyNote) {
    el.engineKandinskyNote.textContent = isBg ? T.engineKandinskyNoteBg : T.engineKandinskyNote;
  }
  if (el.engineKandinskyBadge) {
    el.engineKandinskyBadge.textContent = isBg ? T.engineKandinskyBadgeBg : T.engineKandinskyBadge;
  }
  if (el.runBtnLabel) {
    el.runBtnLabel.textContent = isMeta
      ? (CONFIG.uiExtra?.runBtnMeta || "Strip All Metadata")
      : isCompress
        ? (CONFIG.uiExtra?.runBtnCompress || "Compress Image")
        : isErase
          ? (CONFIG.uiExtra?.runBtnErase || "Erase Marked Area")
          : (isBg ? T.runBtnBg : T.runBtn);
  }

  const isKandinsky = state.engine === "kandinsky";
  if (el.scaleGroup) {
    el.scaleGroup.hidden = isBg || isErase || isMeta || isCompress;
  }
  el.creativityGroup.hidden = isBg || isErase || isMeta || isCompress || !isKandinsky;

  const showUpscaleLocalOpts = !isBg && !isErase && !isMeta && !isCompress && !isKandinsky;
  const showBgLocalOpts = isBg && !isKandinsky;
  if (el.localModelOptions) {
    el.localModelOptions.hidden = !showUpscaleLocalOpts && !showBgLocalOpts;
  }
  if (el.upscaleModelGroup) {
    el.upscaleModelGroup.hidden = !showUpscaleLocalOpts;
  }
  if (el.photoStyleOptions) el.photoStyleOptions.hidden = !showUpscaleLocalOpts || state.upscaleModel !== "photo";
  el.photoStyleButtons.forEach((btn) => {
    const active = btn.dataset.photoStyle === state.photoStyle;
    btn.classList.toggle("is-selected", active);
    btn.setAttribute("aria-checked", String(active));
  });
  if (el.bgModelGroup) {
    el.bgModelGroup.hidden = !showBgLocalOpts;
  }
  el.upscaleModelButtons.forEach((btn) => {
    const active = btn.dataset.upscaleModel === state.upscaleModel;
    btn.classList.toggle("is-selected", active);
    btn.setAttribute("aria-checked", String(active));
  });
  if (el.faceRestoreBtn) {
    el.faceRestoreBtn.classList.toggle("is-active", state.faceRestore);
    el.faceRestoreBtn.setAttribute("aria-pressed", String(state.faceRestore));
  }
  el.bgModelButtons.forEach((btn) => {
    const active = btn.dataset.bgModel === state.bgModel;
    btn.classList.toggle("is-selected", active);
    btn.setAttribute("aria-checked", String(active));
  });
  if (el.cutoutStudioControls) {
    el.cutoutStudioControls.hidden = !isBg;
  }
  el.cutoutBgButtons.forEach((btn) => {
    const active = btn.dataset.cutoutBg === state.cutoutBg;
    btn.classList.toggle("is-selected", active);
    btn.setAttribute("aria-checked", String(active));
  });
  if (el.cutoutShadowBtn) {
    el.cutoutShadowBtn.classList.toggle("is-active", state.cutoutShadow);
    el.cutoutShadowBtn.setAttribute("aria-pressed", String(state.cutoutShadow));
  }
  el.cutoutAspectButtons.forEach((btn) => {
    const active = btn.dataset.cutoutAspect === state.cutoutAspect;
    btn.classList.toggle("is-selected", active);
    btn.setAttribute("aria-checked", String(active));
  });

  if (isErase && state.sourceBitmap && !el.stageSingle.hidden) {
    syncEraserOverlay();
  } else if (el.eraserCanvas) {
    el.eraserCanvas.hidden = true;
    if (el.eraserCursor) el.eraserCursor.hidden = true;
  }
  const scale1Btn = el.scaleButtons.find((btn) => Number(btn.dataset.scale) === 1);
  if (scale1Btn) {
    scale1Btn.disabled = !isKandinsky;
    if (!isKandinsky && state.scale === 1) {
      state.scale = 4;
    }
  }

  updateBatchModeChip();
  el.scaleButtons.forEach((btn) => {
    const active = Number(btn.dataset.scale) === state.scale;
    btn.classList.toggle("is-selected", active);
    btn.setAttribute("aria-checked", String(active));
  });

  const remoteTransferNote = document.getElementById("remote-transfer-note");
  if (remoteTransferNote) {
    remoteTransferNote.hidden = !usesRemoteEngine();
  }

  if (usesRemoteEngine() && AI20_DAILY_LIMIT > 0) {
    const left = getAi20Remaining();
    showNotice(
      formatAi20Message(left > 0 ? T.ai20BetaNotice : T.ai20BetaExhausted, left),
      left <= 0,
    );
  } else {
    showNotice("");
  }

  updateExpectedSpecs();
}

function clearResultOnly() {
  ++compressLiveSeq;
  ++cutoutComposeSeq;
  clearTimeout(compressSliderTimer);
  revokeUrl("referenceUrl");
  revokeUrl("resultUrl");
  state.referenceBlob = null;
  state.resultBlob = null;
  state.rawCutoutBlob = null;
  state.rawCutoutRefBlob = null;
  state.rawCutoutMeta = null;
  state.loupe.focusNormX = 0.5;
  state.loupe.focusNormY = 0.5;
  el.stageFrame.classList.remove("is-cutout");
  el.loupePanel.hidden = true;
  el.loupeToggleBtn.classList.remove("is-active");
  el.loupeToggleBtn.disabled = true;
  el.downloadBtn.disabled = true;
  if (el.saveCompareBtn) el.saveCompareBtn.disabled = true;
  if (el.sendToCompressBtn) el.sendToCompressBtn.disabled = true;
  if (el.sendToCameraBtn) el.sendToCameraBtn.disabled = true;
  if (el.compressSavingsPill) {
    el.compressSavingsPill.hidden = true;
    el.compressSavingsPill.textContent = "";
  }
  if (el.compressTargetStatus) {
    el.compressTargetStatus.hidden = true;
    el.compressTargetStatus.textContent = "";
    el.compressTargetStatus.classList.remove("is-ok", "is-warn");
  }
  el.loupeImages.forEach((img) => img.removeAttribute("src"));
}

function resetAll() {
  ++imageLoadSeq;
  if (state.abortController) {
    state.abortController.abort();
  }
  clearBatchQueue();
  clearResultOnly();
  revokeUrl("sourceUrl");
  state.sourceBitmap?.close?.();
  state.sourceBitmap = null;
  state.sourceFile = null;
  eraserState.history = [];
  eraserState.hasMask = false;
  if (el.eraserCanvas) {
    el.eraserCanvas.width = 0;
    el.eraserCanvas.height = 0;
    el.eraserCanvas.hidden = true;
  }
  updateEraserButtons();
  el.fileInput.value = "";
  el.sourcePreview.removeAttribute("src");
  el.clearBtn.disabled = true;
  showNotice("");
  showDemoShowcase();
}

function imageFileError(file) {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) return T.errFileType;
  return file.size > CONFIG.maxFileBytes ? T.errFileSize : "";
}

let imageLoadSeq = 0;
async function loadImageFile(file) {
  if (state.busy) return false;
  const seq = ++imageLoadSeq;
  const error = imageFileError(file);
  showNotice(error, Boolean(error));
  if (error) return false;
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    if (seq === imageLoadSeq) showNotice(T.errDecode, true);
    return false;
  }
  if (seq !== imageLoadSeq || state.busy) {
    bitmap.close();
    return false;
  }
  clearResultOnly();
  revokeUrl("sourceUrl");
  state.sourceBitmap?.close?.();

  state.isDemoShowcase = false;
  state.sourceFile = file;
  state.sourceBitmap = bitmap;
  state.sourceUrl = URL.createObjectURL(file);

  el.sourcePreview.src = state.sourceUrl;
  el.compareStage.hidden = true;
  el.stageSingle.hidden = false;
  el.clearBtn.disabled = false;
  if (el.sendToCompressBtn) el.sendToCompressBtn.disabled = state.mode === "compress";
  if (el.sendToCameraBtn) el.sendToCameraBtn.disabled = false;
  if (el.eraserContinueBtn) el.eraserContinueBtn.hidden = true;
  initEraserMaskForBitmap(bitmap);
  refreshMetadataView(file);
  resetStageZoom();
  updateExpectedSpecs();
  return true;
}

async function createSamplePhotoFile() {
  const res = await fetch(CONFIG.demoImageUrl);
  const blob = await res.blob();
  const bmp = await createImageBitmap(blob);

  if (state.mode === "compress") {
    const canvas = document.createElement("canvas");
    canvas.width = bmp.width;
    canvas.height = bmp.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bmp, 0, 0);
    bmp.close?.();
    const fullBlob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    return new File([fullBlob], "studio-portrait-hd-sample.png", { type: "image/png" });
  }

  // Downscale studio demo photo to a real 256px-wide low-res input so 4x AI upscaling produces 1024px output
  const targetW = 256;
  const targetH = Math.max(1, Math.round((bmp.height / bmp.width) * targetW));
  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, targetW, targetH);
  bmp.close?.();

  const lowResBlob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  return new File([lowResBlob], "studio-camera-sample-256.png", { type: "image/png" });
}

function setBusy(isBusy) {
  state.busy = isBusy;
  if (el.compressQualityInput) el.compressQualityInput.disabled = isBusy;
  el.runBtn.disabled = isBusy;
  el.navUploadBtn.disabled = isBusy;
  el.pickFileBtn.disabled = isBusy;
  el.sampleBtn.disabled = isBusy;
  el.clearBtn.disabled = isBusy || !state.sourceFile;
  el.scaleButtons.forEach((btn) => {
    btn.disabled = isBusy || (btn.dataset.scale === "1" && state.engine !== "kandinsky");
  });
  if (el.batchRunBtn) el.batchRunBtn.disabled = isBusy || usesRemoteEngine();
  el.cancelBtn.hidden = !isBusy;
  el.progressOverlay.hidden = !isBusy;
  el.modeButtons.forEach((btn) => {
    btn.disabled = isBusy;
  });
  el.engineButtons.forEach((btn) => {
    btn.disabled = isBusy;
  });
  if (!isBusy && el.noticeBox.hidden) syncEngineControls();
}

function setProgress(text, percent, metaText) {
  el.progressText.textContent = text;
  const clamped = Math.max(0, Math.min(100, percent));
  el.progressFill.style.transform = `scaleX(${clamped / 100})`;
  el.progressMeta.textContent = metaText || `${clamped}%`;
}

async function runUpscale() {
  if (!state.sourceFile || !state.sourceBitmap) {
    showNotice(T.errNoImage, true);
    return;
  }
  const isBg = state.mode === "remove-bg";
  const isErase = state.mode === "erase";
  const isMeta = state.mode === "metadata";
  const isCompress = state.mode === "compress";
  if (isErase && !eraserState.hasMask) {
    showNotice(
      CONFIG.uiExtra?.errNeedMask || "Paint over the area to remove or click Auto Corner Mark first.",
      true,
    );
    return;
  }
  if (!isErase && !isMeta && !isCompress && state.engine === "kandinsky" && AI20_DAILY_LIMIT > 0 && getAi20Remaining() <= 0) {
    showNotice(formatAi20Message(T.ai20BetaExhausted, 0), true);
    return;
  }
  if (!isBg && !isErase && !isMeta && !isCompress && state.engine === "webgpu" && state.scale === 1) {
    showNotice(T.errWebGpuScale1, true);
    return;
  }

  showNotice("");
  state.abortController = new AbortController();
  setBusy(true);
  setProgress(
    isMeta
      ? (CONFIG.uiExtra?.runStripMeta || "Stripping all metadata...")
      : isCompress
        ? (CONFIG.uiExtra?.runCompress || "Compressing & optimizing image...")
        : isErase
          ? (CONFIG.uiExtra?.runEraserPrep || "Preparing AI Eraser...")
          : (isBg ? T.runningBgDownload : T.runningInit),
    isMeta || isCompress ? 40 : 4,
    isMeta || isCompress ? "40%" : "4%",
  );

  trackEvent(isMeta ? "metadata_strip" : isCompress ? "image_compress_start" : "upscale_start", {
    mode: state.mode,
    engine: isMeta || isCompress ? "local-canvas" : (isErase ? "lama-webgpu" : state.engine),
    scale: state.scale,
    format: isCompress ? state.compressFormat : undefined,
  });

  try {
    let outcome;
    if (isMeta) {
      const fmt = saveFormatSelect?.value || "png";
      outcome = await stripImageMetadata(state.sourceBitmap, fmt, state.sourceFile);
      setProgress(RT.metaVerified, 100, "100%");
      renderMetadataReport(outcome.verified, true);
    } else if (isCompress) {
      outcome = await compressImageInBrowser({
        imageBitmap: state.sourceBitmap,
        sourceFile: state.sourceFile,
        format: state.compressFormat,
        quality: state.compressQuality,
        autoQuality: state.compressAuto,
        targetMaxKB: state.compressTargetKB,
        maxEdge: state.compressMaxEdge,
        signal: state.abortController.signal,
      });
      setProgress("100%", 100, "100%");
    } else if (isErase) {
      outcome = await eraseInBrowser({
        imageBitmap: state.sourceBitmap,
        maskCanvas: el.eraserCanvas,
        wasmPath: CONFIG.ortWasmPath,
        signal: state.abortController.signal,
        onProgress: ({ stage, percent, provider, regionDone, regionTotal }) => {
          let label = RT.eraseRunning;
          if (stage === "download") {
            label = RT.erasePrep;
          } else if (stage === "init") {
            label = RT.eraseInit;
          } else if (stage === "infer") {
            label = RT.eraseInfer((provider || "webgpu").toUpperCase(), regionDone, regionTotal);
          } else if (stage === "composite") {
            label = RT.eraseComp;
          }
          setProgress(label, percent, `${percent}%`);
        },
      });
    } else if (isBg) {
      if (state.engine === "webgpu") {
        const bgUrl = state.bgModel === "birefnet" && CONFIG.bgPreciseModelUrl
          ? CONFIG.bgPreciseModelUrl
          : CONFIG.bgModelUrl;
        outcome = await removeBackgroundInBrowser({
          imageBitmap: state.sourceBitmap,
          modelUrl: bgUrl,
          wasmPath: CONFIG.ortWasmPath,
          signal: state.abortController.signal,
          onProgress: ({ stage, percent }) => {
            const label = stage === "download" ? T.runningBgDownload : T.runningBgLocal;
            setProgress(label, percent, `${percent}%`);
          },
        });
      } else {
        outcome = await removeBackgroundOnServer({
          file: state.sourceFile,
          signal: state.abortController.signal,
          onProgress: ({ percent }) => {
            setProgress(T.runningBgServer, percent, `${percent}%`);
          },
        });
      }
    } else if (state.engine === "webgpu") {
      const upUrl = state.upscaleModel === "anime" && CONFIG.animeModelUrl
        ? CONFIG.animeModelUrl
        : CONFIG.modelUrl;
      outcome = await upscaleInBrowser({
        imageBitmap: state.sourceBitmap,
        scale: state.scale,
        modelUrl: upUrl,
        photoStyle: state.upscaleModel === "photo" ? state.photoStyle : "sharp",
        wasmPath: CONFIG.ortWasmPath,
        maxInputSide: CONFIG.maxWebGpuInputSide,
        signal: state.abortController.signal,
        onProgress: ({ stage, percent, done, total, provider }) => {
          const scaledPct = state.faceRestore ? Math.min(68, Math.round(percent * 0.68)) : percent;
          if (stage === "download" || stage === "init") {
            const initLabel = state.upscaleModel === "anime" && CONFIG.uiExtra?.animeInitLabel
              ? CONFIG.uiExtra.animeInitLabel
              : T.runningInit;
            setProgress(initLabel, scaledPct, `${scaledPct}%`);
          } else if (stage === "tile") {
            const label = provider ? `${T.runningTile} (${provider.toUpperCase()})` : T.runningTile;
            setProgress(label, scaledPct, `${done} / ${total} (${scaledPct}%)`);
          } else {
            setProgress(T.runningTile, scaledPct, `${scaledPct}%`);
          }
        },
      });
      if (state.faceRestore && outcome?.resultBlob) {
        const faceRes = await restoreFacesOnBlob({
          imageBlob: outcome.resultBlob,
          wasmPath: CONFIG.ortWasmPath,
          signal: state.abortController.signal,
          onProgress: ({ stage, percent, done, total }) => {
            const overallPct = Math.min(99, 68 + Math.round(percent * 0.31));
            let label = RT.faceRunning;
            if (stage === "download") {
              label = RT.facePrep;
            } else if (stage === "detect") {
              label = RT.faceDetect;
            } else if (stage === "restore") {
              label = RT.faceStep(done || 0, total || 1);
            }
            setProgress(label, overallPct, `${overallPct}%`);
          },
        });
        outcome = {
          ...outcome,
          resultBlob: faceRes.resultBlob,
          elapsedMs: (outcome.elapsedMs || 0) + (faceRes.elapsedMs || 0),
          facesRestored: faceRes.facesRestored || 0,
        };
      }
    } else {
      outcome = await upscaleWithKandinsky({
        backend: CONFIG.kandinskyBackend || "hf",
        spaceUrl: CONFIG.kandinskySpaceUrl,
        file: state.sourceFile,
        scale: state.scale,
        creativity: state.creativity,
        signal: state.abortController.signal,
        onProgress: ({ percent }) => {
          setProgress(T.runningServer, percent, `${percent}%`);
        },
      });
    }

    clearResultOnly();
    state.isDemoShowcase = false;
    state.lastResultMode = state.mode;
    const rawSec = ((Number(outcome.elapsedMs) || 0) / 1000).toFixed(1);
    const rawProvider = String(outcome.provider || "local").toUpperCase();

    let finalReferenceBlob = outcome.referenceBlob;
    let finalResultBlob = outcome.resultBlob;

    if (isBg) {
      state.rawCutoutBlob = outcome.resultBlob;
      state.rawCutoutRefBlob = outcome.referenceBlob;
      state.rawCutoutMeta = null;
      state.rawCutoutSec = rawSec;
      state.rawCutoutProvider = rawProvider;
      if (!isCutoutPassthrough({ bgId: state.cutoutBg, shadow: state.cutoutShadow, aspectId: state.cutoutAspect })) {
        const styled = await composeCutoutStudio({
          rawCutoutBlob: state.rawCutoutBlob,
          rawReferenceBlob: state.rawCutoutRefBlob,
          bgId: state.cutoutBg,
          customColor: state.cutoutCustomColor,
          shadow: state.cutoutShadow,
          aspectId: state.cutoutAspect,
        });
        state.rawCutoutMeta = styled.cachedMeta;
        state.loupe.focusNormX = styled.focusNormX ?? 0.5;
        state.loupe.focusNormY = styled.focusNormY ?? 0.5;
        finalResultBlob = styled.resultBlob;
        finalReferenceBlob = styled.referenceBlob || outcome.referenceBlob;
      }
    }

    state.referenceBlob = finalReferenceBlob;
    state.referenceUrl = URL.createObjectURL(finalReferenceBlob);
    state.resultUrl = URL.createObjectURL(finalResultBlob);
    state.resultBlob = finalResultBlob;

    el.stageFrame.classList.toggle(
      "is-cutout",
      (isBg && state.cutoutBg === "transparent") || (isCompress && state.compressFormat !== "jpg"),
    );
    el.compareBefore.classList.remove("compare-img--demo-blur");
    el.compareBefore.src = state.referenceUrl;
    el.compareAfter.src = state.resultUrl;
    el.compareTagLeft.hidden = false;
    el.compareTagRight.hidden = false;
    el.compareDivider.hidden = false;
    el.compareSlider.hidden = false;
    el.compareTagLeft.textContent = T.beforeLabel;
    el.compareTagRight.textContent = isMeta
      ? RT.tagMetaClean
      : isCompress
        ? RT.tagCompressed(outcome.format || state.compressFormat, outcome.savedPercent)
        : isErase
          ? RT.tagErased
          : (isBg ? T.afterLabelBg : T.afterLabel);
    if (isCompress) {
      const actualFmt = normalizeCompressFormat(outcome.format || state.compressFormat);
      if (saveFormatSelect) {
        saveFormatSelect.value = actualFmt;
        syncDownloadLabel();
      }
      if (el.compressSavingsPill) {
        el.compressSavingsPill.textContent = RT.compressSummary(
          outcome.originalText,
          outcome.compressedText,
          outcome.savedPercent,
        );
        el.compressSavingsPill.hidden = false;
      }
      updateCompressTargetStatus(outcome);
    }
    el.compareDemoBanner.hidden = true;
    el.stageSingle.hidden = true;
    if (el.eraserCanvas) el.eraserCanvas.hidden = true;
    if (el.eraserContinueBtn) el.eraserContinueBtn.hidden = !isErase;
    el.compareStage.hidden = false;
    resetStageZoom();
    setComparePosition(isBg ? 35 : 50);

    el.loupeImages[0].src = state.referenceUrl;
    el.loupeImages[1].src = state.resultUrl;
    const loupeResCapEl = el.loupePanel?.querySelector(".loupe-col:last-child .loupe-caption");
    if (loupeResCapEl) {
      loupeResCapEl.textContent = state.mode === "upscale" ? T.loupeResCaption : el.compareTagRight.textContent;
    }
    state.loupe.needsReset = true;

    el.loupeToggleBtn.disabled = false;
    el.downloadBtn.disabled = false;
    if (el.saveCompareBtn) el.saveCompareBtn.disabled = isMeta;
    if (el.sendToCompressBtn) el.sendToCompressBtn.disabled = isCompress;
    if (el.sendToCameraBtn) el.sendToCameraBtn.disabled = false;

    const outBmp = await createImageBitmap(finalResultBlob);
    const outW = outBmp.width;
    const outH = outBmp.height;
    outBmp.close?.();

    if (usesRemoteEngine() && AI20_DAILY_LIMIT > 0) {
      incrementAi20UsedToday();
      if (typeof serverAi20Remaining === "number") {
        serverAi20Remaining = Math.max(0, serverAi20Remaining - 1);
      }
      syncServerAi20Quota();
    }

    const sec = rawSec;
    const providerLabel = rawProvider;
    trackEvent("upscale_complete", {
      mode: state.mode,
      engine: isCompress || isMeta ? "local-canvas" : state.engine,
      provider: outcome.provider || "local",
      scale: state.scale,
      format: isCompress ? (outcome.format || state.compressFormat) : undefined,
      savedPercent: isCompress ? outcome.savedPercent : undefined,
      sec: Number(sec),
    });
    const faceNote = outcome.facesRestored > 0
      ? RT.faceCount(outcome.facesRestored)
      : (state.faceRestore && !isBg && !isErase && !isMeta && !isCompress ? RT.faceZero : "");
    const modelNote = isBg
      ? (state.bgModel === "birefnet" ? RT.bgPrecise : RT.bgStd)
      : (state.mode === "upscale" && state.engine === "webgpu"
          ? state.upscaleModel === "anime" ? RT.styleAnime : photoStyleLabel() + ", "
          : "");
    const cutoutStyleNote = isBg ? formatCutoutStyleNote() : "";
    const cleanProvider = providerLabel === "LOCAL" ? (isMeta ? RT.tagMetaClean : RT.specEraser) : providerLabel;
    const finalSpecsText = isCompress
      ? `${state.sourceBitmap.width}×${state.sourceBitmap.height} → ${outW}×${outH} px · ${RT.compressSummary(outcome.originalText, outcome.compressedText, outcome.savedPercent)} (${(outcome.format || state.compressFormat).toUpperCase()}, ${sec}s)`
      : isBg
        ? `${state.sourceBitmap.width}×${state.sourceBitmap.height} → ${outW}×${outH} px (PNG, ${modelNote}${cutoutStyleNote}${providerLabel}, ${sec}s)`
        : (isMeta || isErase)
          ? `${state.sourceBitmap.width}×${state.sourceBitmap.height} → ${outW}×${outH} px (${cleanProvider}, ${sec}s)`
          : `${state.sourceBitmap.width}×${state.sourceBitmap.height} → ${outW}×${outH} px (×${state.scale}, ${modelNote}${providerLabel}, ${sec}s${faceNote})`;
    el.stageSpecs.textContent = finalSpecsText;
    pushSessionHistory({
      mode: state.mode,
      scale: state.scale,
      width: outW,
      height: outH,
      resultBlob: finalResultBlob,
      referenceBlob: finalReferenceBlob,
      baseName: (state.sourceFile?.name || "photo").replace(/\.[^.]+$/, ""),
      ext: isCompress
        ? normalizeCompressFormat(outcome.format || state.compressFormat)
        : (saveFormatSelect?.value || "png"),
      specsText: finalSpecsText,
      compareRightTag: el.compareTagRight.textContent,
      isCutout: (isBg && state.cutoutBg === "transparent") || (isCompress && state.compressFormat !== "jpg"),
    });
  } catch (err) {
    if (err?.name === "AbortError") {
      trackEvent("upscale_abort", { mode: state.mode, engine: state.engine });
      showNotice(T.errAborted, false);
    } else if (err?.code === "GPU_CONCURRENT_LIMIT") {
      showNotice(RT.errGpuConcurrent, true);
    } else if (err?.code === "GPU_BURST_LIMIT") {
      showNotice(RT.errGpuBurst, true);
    } else if (err?.code === "AI20_EMERGENCY_DISABLED") {
      showNotice(RT.errGpuEmergency, true);
    } else if (err?.code === "AI20_DAILY_LIMIT" && AI20_DAILY_LIMIT > 0) {
      serverAi20Remaining = 0;
      try {
        localStorage.setItem(AI20_QUOTA_KEY, JSON.stringify({ date: getTodayKey(), used: AI20_DAILY_LIMIT }));
      } catch {
        // Ignore storage errors.
      }
      showNotice(formatAi20Message(T.ai20BetaExhausted, 0), true);
    } else if (err?.code === "GPU_UPLOAD_SIZE") {
      showNotice(T.errGpuUploadSize, true);
    } else if (err?.code === "BG_SERVER_LIMIT" || (isBg && err?.code === "AI20_DAILY_LIMIT")) {
      showNotice(T.errBgServerLimit, true);
    } else if (err?.code === "KANDINSKY_LIMIT" || err?.code === "AI20_DAILY_LIMIT") {
      showNotice(T.errKandinskyLimit, true);
    } else {
      console.error("[studio-run-error]", err);
      showNotice(err?.message || String(err) || "Processing failed", true);
    }
  } finally {
    state.abortController = null;
    setBusy(false);
  }
}

// 1:1 Pixel Detail Inspector
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function getOverviewBounds(overview, img) {
  const { clientWidth, clientHeight } = overview;
  const scale = Math.min(clientWidth / img.naturalWidth, clientHeight / img.naturalHeight);
  return {
    scale,
    left: (clientWidth - img.naturalWidth * scale) / 2,
    top: (clientHeight - img.naturalHeight * scale) / 2,
  };
}

function renderLoupe() {
  if (el.loupePanel.hidden) return;
  if (!el.loupeImages.every((img) => img.complete && img.naturalWidth > 0)) return;

  const { naturalWidth: width, naturalHeight: height } = el.loupeImages[0];
  const minSize = Math.min(16, width, height);
  const maxSize = Math.min(width, height);

  if (state.loupe.needsReset) {
    state.loupe.centerX = width * (state.loupe.focusNormX ?? 0.5);
    state.loupe.centerY = height * (state.loupe.focusNormY ?? 0.5);
    state.loupe.cropSize = clamp(Math.round(Math.min(width, height) / 3), minSize, maxSize);
    state.loupe.needsReset = false;
  }

  el.loupeSizeInput.min = String(minSize);
  el.loupeSizeInput.max = String(maxSize);
  state.loupe.cropSize = clamp(state.loupe.cropSize, minSize, maxSize);
  el.loupeSizeInput.value = String(state.loupe.cropSize);
  el.loupeSizeOutput.textContent = `${state.loupe.cropSize} × ${state.loupe.cropSize} px`;

  const crop = state.loupe.cropSize;
  const x = clamp(Math.round(state.loupe.centerX - crop / 2), 0, width - crop);
  const y = clamp(Math.round(state.loupe.centerY - crop / 2), 0, height - crop);
  state.loupe.centerX = x + crop / 2;
  state.loupe.centerY = y + crop / 2;

  el.loupeOverviews.forEach((overview, idx) => {
    const img = el.loupeImages[idx];
    const box = el.loupeBoxes[idx];
    const bounds = getOverviewBounds(overview, img);
    box.style.display = "block";
    box.style.left = `${bounds.left + x * bounds.scale}px`;
    box.style.top = `${bounds.top + y * bounds.scale}px`;
    box.style.width = `${crop * bounds.scale}px`;
    box.style.height = `${crop * bounds.scale}px`;

    const canvas = el.loupeCanvases[idx];
    const pixels = Math.max(1, Math.round(canvas.clientWidth * window.devicePixelRatio));
    if (canvas.width !== pixels || canvas.height !== pixels) {
      canvas.width = pixels;
      canvas.height = pixels;
    }
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, pixels, pixels);
    ctx.drawImage(img, x, y, crop, crop, 0, 0, pixels, pixels);
  });
}

function moveLoupePointer(event, overview, idx) {
  const img = el.loupeImages[idx];
  if (!img.naturalWidth || state.loupe.needsReset) return;
  const bounds = getOverviewBounds(overview, img);
  if (!bounds.scale) return;
  const rect = overview.getBoundingClientRect();
  state.loupe.centerX = (event.clientX - rect.left - bounds.left) / bounds.scale;
  state.loupe.centerY = (event.clientY - rect.top - bounds.top) / bounds.scale;
  renderLoupe();
}

// Event bindings
const appTabs = [...document.querySelectorAll("[data-app-tab]")];
const upscaleView = document.getElementById("upscale-view");
const upscaleTopnav = document.getElementById("upscale-topnav");
const lyricView = document.getElementById("lyric-view");
const lyricFrame = document.getElementById("lyric-frame");
const voiceView = document.getElementById("voice-view");
const voiceFrame = document.getElementById("voice-frame");
const studio3dView = document.getElementById("studio3d-view");
const studio3dFrame = document.getElementById("studio3d-frame");
const cameraView = document.getElementById("camera-view");
const cameraFrame = document.getElementById("camera-frame");
const ideogramView = document.getElementById("ideogram-view");
const ideogramFrame = document.getElementById("ideogram-frame");
const motionGifView = document.getElementById("motion-gif-view");
const motionGifFrame = document.getElementById("motion-gif-frame");
const depth3dView = document.getElementById("depth3d-view");
const depth3dFrame = document.getElementById("depth3d-frame");
let activeAppTab = "upscale";
let lyricLoaded = false;
let voiceLoaded = false;
let studio3dLoaded = false;
let cameraLoaded = false;
let ideogramLoaded = false;
let motionGifLoaded = false;
let depth3dLoaded = false;
let pendingLyricPayload = null;
let pendingMotionGifPayload = null;
let pendingDepth3dPayload = null;

function setActiveAppTab(tab, updateHistory = true) {
  const isLyric = tab === "lyric";
  const isVoice = tab === "voice";
  const is3d = tab === "3d";
  const isCamera = tab === "camera";
  const isIdeogram = tab === "ideogram";
  const isMotionGif = tab === "motion-gif";
  const isDepth3d = tab === "depth-3d";
  activeAppTab = isLyric
    ? "lyric"
    : isVoice
      ? "voice"
      : is3d
        ? "3d"
        : isCamera
          ? "camera"
          : isIdeogram
            ? "ideogram"
            : isMotionGif
              ? "motion-gif"
              : isDepth3d
                ? "depth-3d"
                : "upscale";
  const isUpscale = activeAppTab === "upscale";
  if (updateHistory) {
    trackEvent("tab_switch", { tab: activeAppTab });
  }

  appTabs.forEach((btn) => {
    const selected = btn.dataset.appTab === activeAppTab;
    btn.classList.toggle("is-active", selected);
    btn.setAttribute("aria-selected", String(selected));
  });
  if (upscaleView) upscaleView.hidden = !isUpscale;
  if (upscaleTopnav) upscaleTopnav.hidden = !isUpscale;
  if (el.navUploadBtn) el.navUploadBtn.hidden = !isUpscale;
  if (el.runtimePill) el.runtimePill.hidden = !isUpscale;
  if (lyricView) lyricView.hidden = !isLyric;
  if (voiceView) voiceView.hidden = !isVoice;
  if (studio3dView) studio3dView.hidden = !is3d;
  if (cameraView) cameraView.hidden = !isCamera;
  if (ideogramView) ideogramView.hidden = !isIdeogram;
  if (motionGifView) motionGifView.hidden = !isMotionGif;
  if (depth3dView) depth3dView.hidden = !isDepth3d;

  if (isLyric && lyricFrame && !lyricLoaded) {
    lyricFrame.src = `/lyric-music/?lang=${encodeURIComponent(CONFIG.lang)}&embed=1`;
    lyricLoaded = true;
  }
  if (isVoice && voiceFrame && !voiceLoaded) {
    voiceFrame.src = `/srt-studio/?lang=${encodeURIComponent(CONFIG.lang)}&embed=1`;
    voiceLoaded = true;
  }
  if (is3d && studio3dFrame && !studio3dLoaded) {
    studio3dFrame.src = `/3d-studio/?lang=${encodeURIComponent(CONFIG.lang)}&embed=1`;
    studio3dLoaded = true;
  }
  if (isCamera && cameraFrame && !cameraLoaded) {
    cameraFrame.src = `/camera-studio/?lang=${encodeURIComponent(CONFIG.lang)}&embed=1`;
    cameraLoaded = true;
  }
  if (isIdeogram && ideogramFrame && !ideogramLoaded) {
    ideogramFrame.src = `/ideogram-studio/?lang=${encodeURIComponent(CONFIG.lang)}&embed=1`;
    ideogramLoaded = true;
  }
  if (isMotionGif && motionGifFrame && !motionGifLoaded) {
    motionGifFrame.src = `/motion-gif/?lang=${encodeURIComponent(CONFIG.lang)}&embed=1`;
    motionGifLoaded = true;
  }
  if (isDepth3d && depth3dFrame && !depth3dLoaded) {
    depth3dFrame.src = `/depth-3d/?lang=${encodeURIComponent(CONFIG.lang)}&embed=1`;
    depth3dLoaded = true;
  }

  const lyricTitleMap = {
    ko: "리릭 뮤직 | Zero Work Studio",
    en: "Lyric Music | Zero Work Studio",
    ja: "リリック動画 | Zero Work Studio",
    zh: "歌词视频 | Zero Work Studio",
  };
  const voiceTitleMap = {
    ko: "AI 성우·자막 | Zero Work Studio",
    en: "AI Voice & SRT | Zero Work Studio",
    ja: "AI音声・字幕 | Zero Work Studio",
    zh: "AI 配音·字幕 | Zero Work Studio",
  };
  const studio3dTitleMap = {
    ko: "3D 텍스트·로고 | Zero Work Studio",
    en: "3D Text & Logo | Zero Work Studio",
    ja: "3Dテキスト・ロゴ | Zero Work Studio",
    zh: "3D 文字·标志 | Zero Work Studio",
  };
  const cameraTitleMap = {
    ko: "3D 카메라 프롬프트 | Zero Work Studio",
    en: "3D Camera Prompt | Zero Work Studio",
    ja: "3Dカメラプロンプト | Zero Work Studio",
    zh: "3D 相机运镜提示词 | Zero Work Studio",
  };
  const ideogramTitleMap = {
    ko: "Ideogram 4.6 Local Studio | Zero Work Studio",
    en: "Ideogram 4.6 Local Studio | Zero Work Studio",
    ja: "Ideogram 4.6 Local Studio | Zero Work Studio",
    zh: "Ideogram 4.6 Local Studio | Zero Work Studio",
  };
  const motionGifTitleMap = {
    ko: "움직이는 GIF · 프레임 추출 | Zero Work Studio",
    en: "GIF Motion & Frame Studio | Zero Work Studio",
    ja: "GIFモーション・フレーム抽出 | Zero Work Studio",
    zh: "GIF 动图与抽帧工作室 | Zero Work Studio",
  };
  const depth3dTitleMap = {
    ko: "3D 입체 사진 · 패럴랙스 영상 | Zero Work Studio",
    en: "3D Depth Photo & Parallax Video | Zero Work Studio",
    ja: "3D立体写真・パララックス動画 | Zero Work Studio",
    zh: "3D 立体照片与视差视频 | Zero Work Studio",
  };
  document.title = isLyric
    ? lyricTitleMap[CONFIG.lang] || lyricTitleMap.en
    : isVoice
      ? voiceTitleMap[CONFIG.lang] || voiceTitleMap.en
      : is3d
        ? studio3dTitleMap[CONFIG.lang] || studio3dTitleMap.en
        : isCamera
          ? cameraTitleMap[CONFIG.lang] || cameraTitleMap.en
          : isIdeogram
            ? ideogramTitleMap[CONFIG.lang] || ideogramTitleMap.en
            : isMotionGif
              ? motionGifTitleMap[CONFIG.lang] || motionGifTitleMap.en
              : isDepth3d
                ? depth3dTitleMap[CONFIG.lang] || depth3dTitleMap.en
                : T.pageTitle;

  if (updateHistory) {
    const url = new URL(window.location.href);
    if (isLyric) url.searchParams.set("app", "lyric");
    else if (isVoice) url.searchParams.set("app", "voice");
    else if (is3d) url.searchParams.set("app", "3d");
    else if (isCamera) url.searchParams.set("app", "camera");
    else if (isIdeogram) url.searchParams.set("app", "ideogram");
    else if (isMotionGif) url.searchParams.set("app", "motion-gif");
    else if (isDepth3d) url.searchParams.set("app", "depth-3d");
    else url.searchParams.delete("app");
    history.replaceState(null, "", url.pathname + url.search);
  }
  recordRecentTool(activeAppTab);
  syncStudioSheetUi();
  broadcastIframeVisibility();
  window.scrollTo({ top: 0, behavior: "instant" });
}

function broadcastIframeVisibility() {
  const pageVisible = !document.hidden;
  const frames = [
    ["lyric", lyricLoaded, lyricFrame],
    ["voice", voiceLoaded, voiceFrame],
    ["3d", studio3dLoaded, studio3dFrame],
    ["camera", cameraLoaded, cameraFrame],
    ["ideogram", ideogramLoaded, ideogramFrame],
    ["motion-gif", motionGifLoaded, motionGifFrame],
    ["depth-3d", depth3dLoaded, depth3dFrame],
  ];
  for (const [id, loaded, frame] of frames) {
    if (!loaded || !frame?.contentWindow) continue;
    try {
      frame.contentWindow.postMessage(
        { type: "zws-visibility", active: pageVisible && activeAppTab === id },
        window.location.origin,
      );
    } catch {}
  }
}

document.addEventListener("visibilitychange", broadcastIframeVisibility);

appTabs.forEach((btn) => {
  btn.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    setActiveAppTab(btn.dataset.appTab, true);
  });
});

let pendingVoicePayload = null;
let pendingCameraRefPayload = null;

cameraFrame?.addEventListener("load", () => {
  if (pendingCameraRefPayload && cameraFrame?.contentWindow) {
    const payload = pendingCameraRefPayload;
    pendingCameraRefPayload = null;
    setTimeout(() => {
      cameraFrame.contentWindow?.postMessage({ type: "load-ref-image", ...payload }, window.location.origin);
    }, 280);
  }
});

lyricFrame?.addEventListener("load", () => {
  if (pendingLyricPayload && lyricFrame?.contentWindow) {
    const payload = pendingLyricPayload;
    pendingLyricPayload = null;
    setTimeout(() => {
      lyricFrame.contentWindow?.postMessage({ type: "load-from-voice", ...payload }, window.location.origin);
    }, 220);
  }
});

voiceFrame?.addEventListener("load", () => {
  if (pendingVoicePayload && voiceFrame?.contentWindow) {
    const payload = pendingVoicePayload;
    pendingVoicePayload = null;
    setTimeout(() => {
      voiceFrame.contentWindow?.postMessage({ type: "load-from-lyric", ...payload }, window.location.origin);
    }, 220);
  }
});

motionGifFrame?.addEventListener("load", () => {
  if (pendingMotionGifPayload && motionGifFrame?.contentWindow) {
    const payload = pendingMotionGifPayload;
    pendingMotionGifPayload = null;
    setTimeout(() => {
      motionGifFrame.contentWindow?.postMessage({ type: "load-motion-image", ...payload }, window.location.origin);
    }, 220);
  }
});

depth3dFrame?.addEventListener("load", () => {
  if (pendingDepth3dPayload && depth3dFrame?.contentWindow) {
    const payload = pendingDepth3dPayload;
    pendingDepth3dPayload = null;
    setTimeout(() => {
      depth3dFrame.contentWindow?.postMessage({ type: "load-depth-image", ...payload }, window.location.origin);
    }, 240);
  }
});

window.addEventListener("message", (event) => {
  if (event.origin !== window.location.origin) return;
  if (event.data?.type === "lyric-height" && lyricFrame && typeof event.data.height === "number") {
    lyricFrame.style.height = `${Math.max(760, Math.ceil(event.data.height) + 16)}px`;
  }
  if (event.data?.type === "voice-height" && voiceFrame && typeof event.data.height === "number") {
    voiceFrame.style.height = `${Math.max(760, Math.ceil(event.data.height) + 16)}px`;
  }
  if (event.data?.type === "studio3d-height" && studio3dFrame && typeof event.data.height === "number") {
    studio3dFrame.style.height = `${Math.max(760, Math.ceil(event.data.height) + 16)}px`;
  }
  if (event.data?.type === "camera-height" && cameraFrame && typeof event.data.height === "number") {
    cameraFrame.style.height = `${Math.max(760, Math.ceil(event.data.height) + 16)}px`;
  }
  if (event.data?.type === "ideogram-height" && ideogramFrame && typeof event.data.height === "number") {
    ideogramFrame.style.height = `${Math.max(760, Math.ceil(event.data.height) + 16)}px`;
  }
  if (event.data?.type === "motion-gif-height" && motionGifFrame && typeof event.data.height === "number") {
    motionGifFrame.style.height = `${Math.max(760, Math.ceil(event.data.height) + 16)}px`;
  }
  if (event.data?.type === "depth3d-height" && depth3dFrame && typeof event.data.height === "number") {
    depth3dFrame.style.height = `${Math.max(760, Math.ceil(event.data.height) + 16)}px`;
  }
  // Note: "zws-track" postMessage is handled exclusively by initAnalytics() in analytics.js to prevent double-counting.
  if (event.data?.type === "handoff-from-frame" && event.data.blob) {
    const targetMode = VALID_INITIAL_MODES.has(event.data.targetMode) ? event.data.targetMode : "upscale";
    state.mode = targetMode;
    syncEngineControls();
    setActiveAppTab("upscale", true);
    const file = new File([event.data.blob], event.data.name || "extracted-frame.png", {
      type: event.data.blob.type || "image/png",
    });
    loadImageFile(file);
  }
  if (event.data?.type === "send-to-lyric" && event.data.audioBlob) {
    const payload = {
      audioBlob: event.data.audioBlob,
      audioName: event.data.audioName || "ai-voice.wav",
      srtText: event.data.srtText || "",
    };
    const wasLoaded = lyricLoaded;
    setActiveAppTab("lyric", true);
    if (wasLoaded && lyricFrame?.contentWindow) {
      lyricFrame.contentWindow.postMessage({ type: "load-from-voice", ...payload }, window.location.origin);
    } else {
      pendingLyricPayload = payload;
    }
  }
  if (event.data?.type === "open-voice-sync") {
    const payload = {
      audioBlob: event.data.audioBlob || null,
      audioName: event.data.audioName || "",
    };
    const wasLoaded = voiceLoaded;
    setActiveAppTab("voice", true);
    if (wasLoaded && voiceFrame?.contentWindow) {
      voiceFrame.contentWindow.postMessage({ type: "load-from-lyric", ...payload }, window.location.origin);
    } else {
      pendingVoicePayload = payload;
    }
  }
});

const initialAppParam = new URLSearchParams(window.location.search).get("app");
initAnalytics(CONFIG.analytics);
if (
  initialAppParam === "lyric" ||
  initialAppParam === "voice" ||
  initialAppParam === "3d" ||
  initialAppParam === "camera" ||
  initialAppParam === "ideogram" ||
  initialAppParam === "motion-gif" ||
  initialAppParam === "depth-3d"
) {
  setActiveAppTab(initialAppParam, false);
}

el.themeToggleBtn?.addEventListener("click", () => {
  const htmlEl = document.documentElement;
  const next = htmlEl.dataset.theme === "dark" ? "light" : "dark";
  htmlEl.classList.add("is-theme-switching");
  htmlEl.dataset.theme = next;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      htmlEl.classList.remove("is-theme-switching");
    });
  });
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
    localStorage.setItem("lyric-music-web-mode", next);
  } catch {
    // Ignore storage errors.
  }
  lyricFrame?.contentWindow?.postMessage({ type: "set-theme", theme: next }, window.location.origin);
  voiceFrame?.contentWindow?.postMessage({ type: "set-theme", theme: next }, window.location.origin);
  studio3dFrame?.contentWindow?.postMessage({ type: "set-theme", theme: next }, window.location.origin);
  cameraFrame?.contentWindow?.postMessage({ type: "set-theme", theme: next }, window.location.origin);
  ideogramFrame?.contentWindow?.postMessage({ type: "set-theme", theme: next }, window.location.origin);
  motionGifFrame?.contentWindow?.postMessage({ type: "set-theme", theme: next }, window.location.origin);
  depth3dFrame?.contentWindow?.postMessage({ type: "set-theme", theme: next }, window.location.origin);
});

// Multi-platform Share modal
const shareModal = document.getElementById("share-modal");
const shareBtn = document.getElementById("share-btn");
const shareCloseBtn = document.getElementById("share-close-btn");
const shareUrlInput = document.getElementById("share-url-input");
const shareCopyBtn = document.getElementById("share-copy-btn");
const shareToast = document.getElementById("share-toast");
const sharePlatformLinks = [...document.querySelectorAll("[data-share-platform]")];
const shareAppButtons = [...document.querySelectorAll("[data-share-app]")];

function getSharePayload() {
  const url = `${window.location.origin}${window.location.pathname}${window.location.search}`;
  const title = document.title || CONFIG.seoMeta?.title || T.pageTitle;
  const text = (activeAppTab === "upscale" && CONFIG.seoMeta?.shareDesc) ? CONFIG.seoMeta.shareDesc : (T.shareText || title);
  return { url, title, text };
}

async function copyShareText(value) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fallback below.
  }
  if (shareUrlInput) {
    const prev = shareUrlInput.value;
    shareUrlInput.value = value;
    shareUrlInput.select();
    document.execCommand("copy");
    shareUrlInput.value = prev;
    return true;
  }
  return false;
}

function openShareModal() {
  if (!shareModal) return;
  const { url, title, text } = getSharePayload();
  const shareTitleEl = document.getElementById("share-modal-title");
  const shareDescEl = shareTitleEl?.nextElementSibling;
  if (shareTitleEl) {
    const custom = RT.shareTabs?.[activeAppTab] || null;
    const seoDefaultTitle = activeAppTab === "upscale" ? CONFIG.seoMeta?.shareTitle : null;
    const seoDefaultDesc = activeAppTab === "upscale" ? CONFIG.seoMeta?.shareDesc : null;
    shareTitleEl.textContent = custom ? custom[0] : (seoDefaultTitle || T.shareTitle || title);
    if (shareDescEl) shareDescEl.textContent = custom ? custom[1] : (seoDefaultDesc || T.shareDesc || text);
  }
  const encUrl = encodeURIComponent(url);
  const encText = encodeURIComponent(text);
  const encTitle = encodeURIComponent(title);
  const encCombined = encodeURIComponent(`${text}\n${url}`);

  const hrefMap = {
    x: `https://twitter.com/intent/tweet?text=${encText}&url=${encUrl}`,
    naver: `https://share.naver.com/web/shareView?url=${encUrl}&title=${encTitle}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encUrl}`,
    threads: `https://www.threads.net/intent/post?text=${encCombined}`,
    line: `https://social-plugins.line.me/lineit/share?url=${encUrl}`,
  };
  sharePlatformLinks.forEach((link) => {
    const key = link.dataset.sharePlatform;
    if (hrefMap[key]) link.href = hrefMap[key];
  });
  if (shareUrlInput) shareUrlInput.value = url;
  if (shareCopyBtn) shareCopyBtn.textContent = T.shareCopy || "Copy link";
  if (shareToast) {
    shareToast.hidden = true;
    shareToast.textContent = "";
  }
  shareModal.hidden = false;
}

function closeShareModal() {
  if (shareModal) shareModal.hidden = true;
}

shareBtn?.addEventListener("click", openShareModal);
shareCloseBtn?.addEventListener("click", closeShareModal);
shareModal?.addEventListener("click", (event) => {
  if (event.target === shareModal) closeShareModal();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && shareModal && !shareModal.hidden) {
    closeShareModal();
  }
});

shareCopyBtn?.addEventListener("click", async () => {
  const { url } = getSharePayload();
  const copied = await copyShareText(url);
  if (copied && shareCopyBtn) {
    shareCopyBtn.textContent = T.shareCopied || "Copied";
    setTimeout(() => {
      shareCopyBtn.textContent = T.shareCopy || "Copy link";
    }, 1800);
  }
});

shareAppButtons.forEach((btn) => {
  btn.addEventListener("click", async () => {
    const appKey = btn.dataset.shareApp;
    const appLabel = btn.dataset.shareLabel || appKey;
    const { url, title, text } = getSharePayload();
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text, url });
        closeShareModal();
        return;
      } catch {
        // User cancelled or unsupported desktop share; fall back to copy + guidance.
      }
    }
    await copyShareText(url);
    if (shareToast) {
      shareToast.textContent = (T.sharePasteHint || "Link copied for {app}").replaceAll("{app}", appLabel);
      shareToast.hidden = false;
    }
    if (appKey === "instagram") {
      window.open("https://www.instagram.com/", "_blank", "noopener,noreferrer");
    } else if (appKey === "tiktok") {
      window.open("https://www.tiktok.com/", "_blank", "noopener,noreferrer");
    }
  });
});

// Private Feedback modal
const feedbackBtn = document.getElementById("feedback-btn");
const feedbackModal = document.getElementById("feedback-modal");
const feedbackCloseBtn = document.getElementById("feedback-close-btn");
const feedbackForm = document.getElementById("feedback-form");
const feedbackMessage = document.getElementById("feedback-message");
const feedbackContact = document.getElementById("feedback-contact");
const feedbackHp = document.getElementById("feedback-hp");
const feedbackStatus = document.getElementById("feedback-status");
const feedbackSubmitBtn = document.getElementById("feedback-submit-btn");
const feedbackCatButtons = [...document.querySelectorAll("[data-fb-cat]")];
let feedbackCategory = "bug";

function setFeedbackStatus(msg, isError = false) {
  if (!feedbackStatus) return;
  feedbackStatus.hidden = !msg;
  feedbackStatus.textContent = msg || "";
  feedbackStatus.classList.toggle("is-error", isError);
}

function openFeedbackModal() {
  if (!feedbackModal) return;
  setFeedbackStatus("");
  feedbackModal.hidden = false;
  setTimeout(() => feedbackMessage?.focus(), 40);
}

function closeFeedbackModal() {
  if (feedbackModal) feedbackModal.hidden = true;
}

feedbackBtn?.addEventListener("click", openFeedbackModal);
feedbackCloseBtn?.addEventListener("click", closeFeedbackModal);
feedbackModal?.addEventListener("click", (event) => {
  if (event.target === feedbackModal) closeFeedbackModal();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && feedbackModal && !feedbackModal.hidden) {
    closeFeedbackModal();
  }
});

feedbackCatButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    feedbackCategory = btn.dataset.fbCat || "other";
    feedbackCatButtons.forEach((b) => {
      const selected = b === btn;
      b.classList.toggle("is-selected", selected);
      b.setAttribute("aria-checked", String(selected));
    });
  });
});

feedbackForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = (feedbackMessage?.value || "").trim();
  if (message.length < 3) {
    setFeedbackStatus(T.feedbackErrShort || "Please enter at least 3 characters", true);
    return;
  }
  if (feedbackSubmitBtn) {
    feedbackSubmitBtn.disabled = true;
    feedbackSubmitBtn.textContent = T.feedbackSending || "Sending";
  }
  setFeedbackStatus("");
  try {
    const res = await fetch("/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        category: feedbackCategory,
        message,
        contact: (feedbackContact?.value || "").trim(),
        website: feedbackHp?.value || "",
        app: activeAppTab,
        lang: CONFIG.lang,
      }),
    });
    if (res.status === 429) {
      setFeedbackStatus(T.feedbackErrLimit || "Daily limit reached", true);
    } else if (!res.ok) {
      setFeedbackStatus(T.feedbackErrFail || "Failed to send", true);
    } else {
      if (feedbackMessage) feedbackMessage.value = "";
      if (feedbackContact) feedbackContact.value = "";
      setFeedbackStatus(T.feedbackSuccess || "Sent privately", false);
    }
  } catch {
    setFeedbackStatus(T.feedbackErrFail || "Failed to send", true);
  } finally {
    if (feedbackSubmitBtn) {
      feedbackSubmitBtn.disabled = false;
      feedbackSubmitBtn.textContent = T.feedbackSubmit || "Send privately";
    }
  }
});

// Topbar downward language dropdown
function closeLangMenu() {
  if (!el.langMenu || !el.langTrigger) return;
  el.langMenu.hidden = true;
  el.langTrigger.setAttribute("aria-expanded", "false");
}

el.langTrigger?.addEventListener("click", (event) => {
  event.stopPropagation();
  if (!el.langMenu) return;
  const willOpen = el.langMenu.hidden;
  el.langMenu.hidden = !willOpen;
  el.langTrigger.setAttribute("aria-expanded", String(willOpen));
});

el.langMenu?.querySelectorAll("[data-lang]").forEach((item) => {
  item.addEventListener("click", (event) => {
    const targetLang = item.dataset.lang;
    try {
      localStorage.setItem(LANG_STORAGE_KEY, targetLang);
      localStorage.setItem("lyric-music-lang", targetLang);
    } catch {
      // Ignore.
    }
    if (activeAppTab && activeAppTab !== "upscale") {
      event.preventDefault();
      window.location.href = `${item.getAttribute("href")}?app=${activeAppTab}`;
    }
  });
});

document.addEventListener("click", (event) => {
  if (el.langDropdown && !el.langDropdown.contains(event.target)) {
    closeLangMenu();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeLangMenu();
});

el.modeButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    if (btn.disabled) return;
    const prevMode = state.mode;
    state.mode = btn.dataset.mode;
    if (state.mode === "compress" && saveFormatSelect) {
      saveFormatSelect.value = state.compressFormat;
      syncDownloadLabel();
    } else if (prevMode === "compress" && state.mode !== "compress" && saveFormatSelect) {
      saveFormatSelect.value = "png";
      syncDownloadLabel();
    }
    if (state.mode === "erase" && state.sourceBitmap) {
      el.compareStage.hidden = true;
      el.stageSingle.hidden = false;
    }
    syncEngineControls();
    updateExpectedSpecs();
  });
});

// ==================== AI ERASER (BRUSH, UNMASK, CURSOR & AUTO CORNER) ====================
const eraserState = {
  tool: "paint", // "paint" | "erase"
  activeStrokeTool: "paint",
  brushSize: 32,
  drawing: false,
  lastPt: null,
  hasMask: false,
  history: [],
};

function recalcHasMask() {
  if (!el.eraserCanvas || !el.eraserCanvas.width) {
    eraserState.hasMask = false;
    return;
  }
  const data = el.eraserCanvas.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, el.eraserCanvas.width, el.eraserCanvas.height).data;
  let any = false;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] > 20) { any = true; break; }
  }
  eraserState.hasMask = any;
}

function setEraserTool(tool) {
  eraserState.tool = tool === "erase" ? "erase" : "paint";
  el.eraserToolButtons.forEach((btn) => {
    const active = btn.dataset.eraserTool === eraserState.tool;
    btn.classList.toggle("is-selected", active);
    btn.setAttribute("aria-pressed", String(active));
  });
  if (el.eraserCursor) {
    el.eraserCursor.classList.toggle("is-unmask", eraserState.tool === "erase");
  }
}

el.eraserToolButtons.forEach((btn) => {
  btn.addEventListener("click", () => setEraserTool(btn.dataset.eraserTool));
});

function updateEraserCursor(clientX, clientY, isUnmaskOverride = false) {
  const cur = el.eraserCursor;
  const stage = el.stageSingle;
  if (!cur || !stage || el.eraserCanvas?.hidden) return;
  const sRect = stage.getBoundingClientRect();
  const sz = Math.max(8, eraserState.brushSize);
  cur.style.width = `${sz}px`;
  cur.style.height = `${sz}px`;
  cur.style.left = `${clientX - sRect.left}px`;
  cur.style.top = `${clientY - sRect.top}px`;
  cur.classList.toggle("is-unmask", isUnmaskOverride || eraserState.tool === "erase");
  cur.hidden = false;
}

function updateEraserButtons() {
  if (el.eraserUndoBtn) el.eraserUndoBtn.disabled = eraserState.history.length === 0;
  if (el.eraserClearBtn) el.eraserClearBtn.disabled = !eraserState.hasMask;
}

function initEraserMaskForBitmap(bitmap) {
  if (!el.eraserCanvas || !bitmap) return;
  el.eraserCanvas.width = bitmap.width;
  el.eraserCanvas.height = bitmap.height;
  const ctx = el.eraserCanvas.getContext("2d", { willReadFrequently: true });
  ctx.clearRect(0, 0, bitmap.width, bitmap.height);
  eraserState.history = [];
  eraserState.hasMask = false;
  updateEraserButtons();
  syncEraserOverlay();
}

function syncEraserOverlay() {
  if (!el.eraserCanvas) return;
  const show = state.mode === "erase" && Boolean(state.sourceBitmap) && !el.stageSingle.hidden;
  el.eraserCanvas.hidden = !show;
}

function pushEraserHistory() {
  if (!el.eraserCanvas || !el.eraserCanvas.width) return;
  const ctx = el.eraserCanvas.getContext("2d", { willReadFrequently: true });
  const snap = ctx.getImageData(0, 0, el.eraserCanvas.width, el.eraserCanvas.height);
  eraserState.history.push(snap);
  if (eraserState.history.length > 8) eraserState.history.shift();
}

function getEraserImageCoords(clientX, clientY) {
  const canvas = el.eraserCanvas;
  if (!canvas || !canvas.width || !canvas.height) return null;
  const rect = canvas.getBoundingClientRect();
  const cs = getComputedStyle(canvas);
  const padL = parseFloat(cs.paddingLeft) || 0;
  const padR = parseFloat(cs.paddingRight) || 0;
  const padT = parseFloat(cs.paddingTop) || 0;
  const padB = parseFloat(cs.paddingBottom) || 0;
  const boxW = Math.max(1, rect.width - padL - padR);
  const boxH = Math.max(1, rect.height - padT - padB);
  const imgRatio = canvas.width / canvas.height;
  const boxRatio = boxW / boxH;
  let drawW = boxW;
  let drawH = boxH;
  let offsetX = 0;
  let offsetY = 0;
  if (imgRatio > boxRatio) {
    drawH = boxW / imgRatio;
    offsetY = (boxH - drawH) / 2;
  } else {
    drawW = boxH * imgRatio;
    offsetX = (boxW - drawW) / 2;
  }
  const relX = (clientX - rect.left - padL - offsetX) / drawW;
  const relY = (clientY - rect.top - padT - offsetY) / drawH;
  if (relX < 0 || relX > 1 || relY < 0 || relY > 1) return null;
  const scaleToImg = canvas.width / drawW;
  return {
    x: relX * canvas.width,
    y: relY * canvas.height,
    radius: Math.max(4, (eraserState.brushSize * 0.5) * scaleToImg),
  };
}

function drawEraserStroke(fromPt, toPt, mode = eraserState.activeStrokeTool) {
  const ctx = el.eraserCanvas?.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  ctx.save();
  if (mode === "erase") {
    ctx.globalCompositeOperation = "destination-out";
    ctx.strokeStyle = "rgba(0, 0, 0, 1)";
    ctx.fillStyle = "rgba(0, 0, 0, 1)";
  } else {
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = "rgba(239, 68, 68, 0.72)";
    ctx.fillStyle = "rgba(239, 68, 68, 0.72)";
  }
  ctx.lineWidth = toPt.radius * 2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (fromPt) {
    ctx.beginPath();
    ctx.moveTo(fromPt.x, fromPt.y);
    ctx.lineTo(toPt.x, toPt.y);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(toPt.x, toPt.y, toPt.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  if (mode === "paint") {
    eraserState.hasMask = true;
    updateEraserButtons();
  }
}

el.eraserCanvas?.addEventListener("contextmenu", (e) => {
  if (state.mode === "erase") e.preventDefault();
});

el.eraserCanvas?.addEventListener("pointerdown", (e) => {
  if (state.mode !== "erase" || !state.sourceBitmap) return;
  const isRightBtn = e.button === 2;
  if (e.button !== 0 && !isRightBtn && e.pointerType === "mouse") return;
  const pt = getEraserImageCoords(e.clientX, e.clientY);
  if (!pt) return;
  e.stopPropagation();
  e.preventDefault();
  el.eraserCanvas.setPointerCapture(e.pointerId);
  pushEraserHistory();
  eraserState.activeStrokeTool = isRightBtn ? "erase" : eraserState.tool;
  eraserState.drawing = true;
  eraserState.lastPt = pt;
  updateEraserCursor(e.clientX, e.clientY, eraserState.activeStrokeTool === "erase");
  drawEraserStroke(null, pt, eraserState.activeStrokeTool);
});

el.eraserCanvas?.addEventListener("pointermove", (e) => {
  if (state.mode === "erase" && !el.eraserCanvas.hidden) {
    updateEraserCursor(e.clientX, e.clientY, eraserState.drawing && eraserState.activeStrokeTool === "erase");
  }
  if (!eraserState.drawing) return;
  const pt = getEraserImageCoords(e.clientX, e.clientY);
  if (!pt) return;
  e.stopPropagation();
  drawEraserStroke(eraserState.lastPt, pt, eraserState.activeStrokeTool);
  eraserState.lastPt = pt;
});

el.eraserCanvas?.addEventListener("pointerleave", () => {
  if (el.eraserCursor && !eraserState.drawing) el.eraserCursor.hidden = true;
});

const endEraserDraw = (e) => {
  if (!eraserState.drawing) return;
  const wasUnmask = eraserState.activeStrokeTool === "erase";
  eraserState.drawing = false;
  eraserState.lastPt = null;
  if (wasUnmask) {
    recalcHasMask();
    updateEraserButtons();
  }
  if (el.eraserCanvas?.hasPointerCapture?.(e.pointerId)) {
    el.eraserCanvas.releasePointerCapture(e.pointerId);
  }
};
el.eraserCanvas?.addEventListener("pointerup", endEraserDraw);
el.eraserCanvas?.addEventListener("pointercancel", endEraserDraw);

el.eraserBrushSize?.addEventListener("input", () => {
  eraserState.brushSize = Number(el.eraserBrushSize.value) || 32;
  if (el.eraserBrushVal) el.eraserBrushVal.textContent = `${eraserState.brushSize}px`;
});

el.eraserAutoCornerBtn?.addEventListener("click", () => {
  if (!state.sourceBitmap || !el.eraserCanvas) {
    showNotice(T.errNoImage, true);
    return;
  }
  el.compareStage.hidden = true;
  el.stageSingle.hidden = false;
  syncEraserOverlay();
  pushEraserHistory();
  const W = state.sourceBitmap.width;
  const H = state.sourceBitmap.height;
  const shortSide = Math.min(W, H);
  const isLarge = W > 1024 && H > 1024;
  const wmSize = shortSide < 420 ? Math.max(20, Math.round(shortSide * 0.17)) : (isLarge ? 96 : 48);
  const margin = shortSide < 420 ? Math.max(8, Math.round(shortSide * 0.075)) : (isLarge ? 64 : 32);
  const pad = Math.max(6, Math.round(wmSize * 0.24));
  const x = Math.max(0, W - margin - wmSize - pad);
  const y = Math.max(0, H - margin - wmSize - pad);
  const w = Math.min(W - x, wmSize + pad * 2);
  const h = Math.min(H - y, wmSize + pad * 2);
  const ctx = el.eraserCanvas.getContext("2d", { willReadFrequently: true });
  ctx.save();
  ctx.fillStyle = "rgba(239, 68, 68, 0.72)";
  ctx.fillRect(x, y, w, h);
  ctx.restore();
  eraserState.hasMask = true;
  updateEraserButtons();
  showNotice("");
});

el.eraserUndoBtn?.addEventListener("click", () => {
  if (!eraserState.history.length || !el.eraserCanvas) return;
  const prev = eraserState.history.pop();
  const ctx = el.eraserCanvas.getContext("2d", { willReadFrequently: true });
  ctx.putImageData(prev, 0, 0);
  const data = prev.data;
  let any = false;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] > 20) { any = true; break; }
  }
  eraserState.hasMask = any;
  updateEraserButtons();
});

el.eraserClearBtn?.addEventListener("click", () => {
  if (!el.eraserCanvas) return;
  pushEraserHistory();
  const ctx = el.eraserCanvas.getContext("2d", { willReadFrequently: true });
  ctx.clearRect(0, 0, el.eraserCanvas.width, el.eraserCanvas.height);
  eraserState.hasMask = false;
  updateEraserButtons();
});

el.eraserContinueBtn?.addEventListener("click", async () => {
  if (!state.resultBlob) return;
  const nextFile = new File([state.resultBlob], `erased-${state.sourceFile?.name || "image.png"}`, { type: "image/png" });
  await loadImageFile(nextFile);
  syncEraserOverlay();
});

// ==================== METADATA (EXIF · GPS · AI PROMPT) INSPECTOR ====================
let lastExtractedAiPrompt = "";

function escapeMetaHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderMetadataReport(report, isCleaned = false) {
  if (!el.metaRiskBadge || !report) return;
  el.metaRiskBadge.classList.remove("is-danger", "is-warn", "is-safe");

  if (isCleaned && report.totalFields === 0) {
    el.metaRiskBadge.classList.add("is-safe");
    el.metaRiskBadge.textContent = RT.metaStrippedSafe;
  } else if (report.hasGps) {
    el.metaRiskBadge.classList.add("is-danger");
    el.metaRiskBadge.textContent = RT.metaGpsWarn;
  } else if (report.hasPrivacyRisk || report.totalFields > 0) {
    el.metaRiskBadge.classList.add("is-warn");
    el.metaRiskBadge.textContent = RT.metaFound(report.totalFields);
  } else {
    el.metaRiskBadge.classList.add("is-safe");
    el.metaRiskBadge.textContent = RT.metaClean;
  }

  if (el.metaFieldCount) {
    const kb = Math.max(1, Math.round((report.fileSize || 0) / 1024));
    el.metaFieldCount.textContent = `${report.format} · ${kb} KB · ${report.totalFields} tags`;
  }

  const cam = report.camera || {};
  const rows = [];
  if (report.gps) {
    const mapsUrl = `https://www.google.com/maps?q=${report.gps.lat},${report.gps.lng}`;
    rows.push([
      RT.metaGpsKey,
      `<a class="meta-map-link" href="${mapsUrl}" target="_blank" rel="noopener noreferrer">${report.gps.lat}, ${report.gps.lng} (${escapeMetaHtml(RT.metaMapLink)})</a>`,
    ]);
  }
  const device = [cam.make, cam.model].filter(Boolean).join(" ");
  if (device) rows.push([RT.metaDevice, escapeMetaHtml(device)]);
  if (cam.lens) rows.push([RT.metaLens, escapeMetaHtml(cam.lens)]);
  if (cam.dateTime) rows.push([RT.metaDate, escapeMetaHtml(cam.dateTime)]);
  const exposure = [cam.focalLength, cam.fNumber, cam.exposure, cam.iso].filter(Boolean).join(" · ");
  if (exposure) rows.push([RT.metaExposure, escapeMetaHtml(exposure)]);
  if (cam.software) rows.push([RT.metaSoftware, escapeMetaHtml(cam.software)]);

  if (el.metaCameraList) {
    el.metaCameraList.innerHTML = rows.length
      ? rows.map(([k, v]) => `<span class="meta-k">${escapeMetaHtml(k)}</span><span class="meta-v">${v}</span>`).join("")
      : `<span class="meta-k">${escapeMetaHtml(RT.metaStatus)}</span><span class="meta-v">${escapeMetaHtml(RT.metaNone)}</span>`;
  }

  if (el.metaCards) {
    el.metaCards.hidden = false;
  }

  if (el.metaAiCard && el.metaAiPrompt) {
    if (report.aiPrompts && report.aiPrompts.length > 0) {
      lastExtractedAiPrompt = report.aiPrompts.map((p) => `[${p.source}]\n${p.text}`).join("\n\n");
      el.metaAiPrompt.textContent = lastExtractedAiPrompt;
      el.metaAiCard.hidden = false;
    } else {
      lastExtractedAiPrompt = "";
      el.metaAiPrompt.textContent = "";
      el.metaAiCard.hidden = true;
    }
  }

  if (el.metaRawDetails && el.metaRawList) {
    if (report.rawFields && report.rawFields.length > 0) {
      el.metaRawDetails.hidden = false;
      el.metaRawList.innerHTML = report.rawFields
        .map((f) => `<span class="meta-k">${escapeMetaHtml(f.key)}</span><span class="meta-v">${escapeMetaHtml(f.value)}</span>`)
        .join("");
    } else {
      el.metaRawDetails.hidden = true;
      el.metaRawList.innerHTML = "";
    }
  }
}

async function refreshMetadataView(file) {
  if (!file || !el.metaRiskBadge) return;
  try {
    const report = await inspectImageMetadata(file);
    renderMetadataReport(report, false);
    if (state.mode === "metadata") {
      trackEvent("metadata_inspect", {
        format: report.format,
        tags: report.totalFields,
        hasGps: report.hasGps,
        hasAiPrompt: report.aiPrompts.length > 0,
      });
    }
  } catch {
    // Ignore parse errors on malformed files.
  }
}

el.metaCopyPromptBtn?.addEventListener("click", async () => {
  if (!lastExtractedAiPrompt) return;
  try {
    await navigator.clipboard.writeText(lastExtractedAiPrompt);
    const orig = el.metaCopyPromptBtn.textContent;
    el.metaCopyPromptBtn.textContent = RT.copied;
    setTimeout(() => { el.metaCopyPromptBtn.textContent = orig; }, 1400);
  } catch {}
});

el.engineButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    state.engine = btn.dataset.engine;
    syncEngineControls();
    if (state.engine === "kandinsky") {
      syncServerAi20Quota();
    }
  });
});

el.scaleButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    if (btn.disabled) return;
    state.scale = Number(btn.dataset.scale);
    syncEngineControls();
  });
});

el.creativityInput.addEventListener("input", () => {
  state.creativity = Number(el.creativityInput.value);
  el.creativityOutput.textContent = String(state.creativity);
});

const openFilePicker = () => el.fileInput.click();
el.pickFileBtn.addEventListener("click", openFilePicker);
el.navUploadBtn.addEventListener("click", openFilePicker);
el.dropzone.addEventListener("click", openFilePicker);
el.dropzone.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    openFilePicker();
  }
});

el.dropzone.addEventListener("dragover", (event) => {
  event.preventDefault();
  el.dropzone.classList.add("is-dragover");
});

el.dropzone.addEventListener("dragleave", () => {
  el.dropzone.classList.remove("is-dragover");
});

el.dropzone.addEventListener("drop", (event) => {
  event.preventDefault();
  el.dropzone.classList.remove("is-dragover");
  handleIncomingFiles(event.dataTransfer?.files);
});

el.stageFrame.addEventListener("dragover", (event) => {
  event.preventDefault();
  el.stageFrame.classList.add("is-dragover");
});

el.stageFrame.addEventListener("dragleave", () => {
  el.stageFrame.classList.remove("is-dragover");
});

el.stageFrame.addEventListener("drop", (event) => {
  event.preventDefault();
  el.stageFrame.classList.remove("is-dragover");
  handleIncomingFiles(event.dataTransfer?.files);
});

el.fileInput.addEventListener("change", async () => {
  const files = Array.from(el.fileInput.files);
  el.fileInput.value = "";
  if (!files.length) return;
  await handleIncomingFiles(files);
  if (window.matchMedia("(max-width: 48rem)").matches) {
    const target = el.noticeBox.classList.contains("is-error") ? el.noticeBox : el.stageFrame;
    target.scrollIntoView({ block: "start", behavior: "instant" });
    if (target === el.stageFrame) {
      const offset = Math.min(target.getBoundingClientRect().top - 4, el.runBtn.getBoundingClientRect().bottom - innerHeight + 4);
      if (offset > 0) window.scrollBy({ top: offset, behavior: "instant" });
    }
  }
});

// ==================== BATCH QUEUE & ZIP DOWNLOAD ====================
const MAX_BATCH_FILES = 20;
const batchState = {
  items: [], // { file, name, thumbUrl, status: 'pending'|'running'|'done'|'error', resultBlob, outName, errMsg }
  running: false,
};

function formatCutoutStyleNote() {
  const parts = [];
  if (state.cutoutBg !== "transparent") {
    parts.push(RT.cutoutBgTags?.[state.cutoutBg] || state.cutoutBg);
  }
  if (state.cutoutAspect !== "original") {
    parts.push(state.cutoutAspect);
  }
  if (state.cutoutShadow) {
    parts.push(RT.cutoutShadowTag || "Shadow");
  }
  return parts.length ? `${parts.join(" · ")}, ` : "";
}

function buildCutoutFilenameSuffix() {
  if (isCutoutPassthrough({ bgId: state.cutoutBg, shadow: state.cutoutShadow, aspectId: state.cutoutAspect })) {
    return "nobg";
  }
  const parts = ["nobg"];
  if (state.cutoutBg !== "transparent") parts.push(state.cutoutBg);
  if (state.cutoutAspect !== "original") parts.push(state.cutoutAspect.replace(":", "x"));
  if (state.cutoutShadow) parts.push("shadow");
  return parts.join("-");
}

let cutoutComposeSeq = 0;

async function applyCutoutStudioLive() {
  syncEngineControls();
  if (state.lastResultMode !== "remove-bg" || !state.rawCutoutBlob || state.busy) return;
  const seq = ++cutoutComposeSeq;
  try {
    const styled = await composeCutoutStudio({
      rawCutoutBlob: state.rawCutoutBlob,
      rawReferenceBlob: state.rawCutoutRefBlob,
      cachedMeta: state.rawCutoutMeta,
      bgId: state.cutoutBg,
      customColor: state.cutoutCustomColor,
      shadow: state.cutoutShadow,
      aspectId: state.cutoutAspect,
    });
    if (seq !== cutoutComposeSeq || state.mode !== "remove-bg" || state.busy) return;
    state.rawCutoutMeta = styled.cachedMeta;

    revokeUrl("referenceUrl");
    revokeUrl("resultUrl");
    const nextRefBlob = styled.referenceBlob || state.rawCutoutRefBlob || styled.resultBlob;
    state.referenceBlob = nextRefBlob;
    state.referenceUrl = URL.createObjectURL(nextRefBlob);
    state.resultUrl = URL.createObjectURL(styled.resultBlob);
    state.resultBlob = styled.resultBlob;
    if (el.saveCompareBtn) el.saveCompareBtn.disabled = false;

    el.stageFrame.classList.toggle("is-cutout", state.cutoutBg === "transparent");
    el.compareBefore.src = state.referenceUrl;
    el.compareAfter.src = state.resultUrl;
    el.loupeImages[0].src = state.referenceUrl;
    el.loupeImages[1].src = state.resultUrl;
    state.loupe.focusNormX = styled.focusNormX ?? 0.5;
    state.loupe.focusNormY = styled.focusNormY ?? 0.5;
    state.loupe.needsReset = true;

    const srcW = state.sourceBitmap?.width || styled.width;
    const srcH = state.sourceBitmap?.height || styled.height;
    const modelNote = state.bgModel === "birefnet" ? RT.bgPrecise : RT.bgStd;
    el.stageSpecs.textContent = `${srcW}×${srcH} → ${styled.width}×${styled.height} px (PNG, ${modelNote}${formatCutoutStyleNote()}${state.rawCutoutProvider}, ${state.rawCutoutSec}s)`;
    trackEvent("cutout_studio_style", {
      bg: state.cutoutBg,
      aspect: state.cutoutAspect,
      shadow: state.cutoutShadow,
    });
  } catch (err) {
    console.error("[cutout-studio-error]", err);
  }
}

function usesRemoteEngine() {
  return state.engine === "kandinsky" && (state.mode === "upscale" || state.mode === "remove-bg");
}

function updateBatchModeChip() {
  const remote = usesRemoteEngine();
  if (el.batchRunBtn) el.batchRunBtn.disabled = state.busy || remote;
  if (!el.batchModeChip) return;
  if (remote) {
    el.batchModeChip.textContent = T.batchLocalOnly;
    return;
  }
  const bgExtra = formatCutoutStyleNote().replace(/,\s*$/, "");
  const labels = {
    upscale: RT.batchUp(state.scale, state.upscaleModel === "anime", state.faceRestore)
      + (state.upscaleModel === "photo" ? " · " + photoStyleLabel() : ""),
    "remove-bg": `${RT.batchBg(state.bgModel === "birefnet")}${bgExtra ? ` · ${bgExtra}` : ""}`,
    erase: RT.batchErase,
    compress: RT.batchCompress(state.compressFormat, state.compressTargetKB),
    metadata: RT.batchMeta,
  };
  el.batchModeChip.textContent = labels[state.mode] || labels.upscale;
}

function renderBatchQueue() {
  if (!el.batchPanel || !el.batchList) return;
  const total = batchState.items.length;
  el.batchPanel.hidden = total < 2;
  if (total < 2) {
    el.batchList.replaceChildren();
    return;
  }

  const doneCount = batchState.items.filter((it) => it.status === "done" && it.resultBlob).length;
  const errorCount = batchState.items.filter((it) => it.status === "error").length;
  const unfinishedCount = total - doneCount;
  if (el.batchCount) el.batchCount.textContent = `${doneCount} / ${total}`;
  if (el.batchClearBtn) el.batchClearBtn.disabled = batchState.running;
  if (el.batchRetryBtn) {
    const canRetry = !batchState.running && unfinishedCount > 0 && (doneCount > 0 || errorCount > 0);
    el.batchRetryBtn.hidden = !canRetry;
    el.batchRetryBtn.disabled = state.busy || usesRemoteEngine();
    if (canRetry) el.batchRetryBtn.textContent = RT.batchRetryBtn(unfinishedCount);
  }
  if (el.batchZipBtn) {
    el.batchZipBtn.disabled = batchState.running || doneCount === 0;
    el.batchZipBtn.textContent = RT.batchZipBtn(doneCount);
  }
  updateBatchModeChip();

  const statusLabel = (it) => {
    if (it.status === "running") return RT.batchStatusRun;
    if (it.status === "done") return RT.batchStatusDone;
    if (it.status === "error") return it.errMsg || RT.batchStatusErr;
    return RT.batchStatusWait;
  };

  el.batchList.innerHTML = batchState.items
    .map(
      (it) => `<div class="batch-item is-${it.status}">
        <img class="batch-thumb" src="${it.thumbUrl}" alt="">
        <div class="batch-item-info">
          <div class="batch-item-name" title="${escapeMetaHtml(it.name)}">${escapeMetaHtml(it.name)}</div>
          <div class="batch-item-status">${escapeMetaHtml(statusLabel(it))}</div>
        </div>
      </div>`,
    )
    .join("");
}

function clearBatchQueue() {
  batchState.items.forEach((it) => {
    try { URL.revokeObjectURL(it.thumbUrl); } catch {}
  });
  batchState.items = [];
  renderBatchQueue();
}

async function handleIncomingFiles(fileList) {
  if (state.busy) return;
  const files = Array.from(fileList || []);
  if (!files.length) return;
  for (const file of files.slice(0, MAX_BATCH_FILES)) {
    const error = imageFileError(file);
    if (error) {
      showNotice(file.name + " · " + error, true);
      return;
    }
  }
  if (files.length === 1) {
    clearBatchQueue();
    return loadImageFile(files[0]);
  }
  clearBatchQueue();
  const sliced = files.slice(0, MAX_BATCH_FILES);
  batchState.items = sliced.map((file, idx) => ({
    file,
    name: file.name || `image-${idx + 1}.png`,
    thumbUrl: URL.createObjectURL(file),
    status: "pending",
    resultBlob: null,
    outName: "",
    errMsg: "",
  }));
  renderBatchQueue();
  if (!await loadImageFile(sliced[0])) return;
  if (files.length > MAX_BATCH_FILES) {
    showNotice(RT.batchCapNotice(MAX_BATCH_FILES), false);
  }
}

async function runBatchQueue(options = {}) {
  const retryOnly = Boolean(options?.retryOnly);
  if (state.busy || usesRemoteEngine() || batchState.items.length < 2) return;
  showNotice("");
  if (!retryOnly) {
    for (const item of batchState.items) {
      item.status = "pending";
      item.resultBlob = null;
      item.errMsg = "";
    }
  }
  const targetIndices = batchState.items
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => !retryOnly || item.status !== "done" || !item.resultBlob)
    .map(({ idx }) => idx);
  if (!targetIndices.length) return;
  batchState.running = true;
  state.abortController = new AbortController();
  const signal = state.abortController.signal;
  const fmt = state.mode === "compress" ? state.compressFormat : (saveFormatSelect?.value || "png");
  const ext = fmt === "jpg" ? "jpg" : fmt === "webp" ? "webp" : "png";
  const mode = state.mode;
  const total = batchState.items.length;

  setBusy(true);
  renderBatchQueue();
  trackEvent(retryOnly ? "batch_retry_start" : "batch_start", { mode, count: targetIndices.length, total, scale: state.scale });

  try {
    for (let step = 0; step < targetIndices.length; step++) {
      if (signal.aborted) break;
      const item = batchState.items[targetIndices[step]];
      item.status = "running";
      item.errMsg = "";
      renderBatchQueue();
      const overallBase = Math.round((step / targetIndices.length) * 100);
      setProgress(
        RT.batchProg(step + 1, targetIndices.length, item.name),
        Math.max(4, overallBase),
        `${step + 1} / ${targetIndices.length}`,
      );

      let bmp = null;
      try {
        bmp = await createImageBitmap(item.file);
        let outcome;
        if (mode === "metadata") {
          outcome = await stripImageMetadata(bmp, fmt, item.file);
        } else if (mode === "compress") {
          outcome = await compressImageInBrowser({
            imageBitmap: bmp,
            sourceFile: item.file,
            format: state.compressFormat,
            quality: state.compressQuality,
            autoQuality: state.compressAuto,
            targetMaxKB: state.compressTargetKB,
            maxEdge: state.compressMaxEdge,
            signal,
          });
        } else if (mode === "erase") {
          const autoMask = buildAutoCornerMaskCanvas(bmp.width, bmp.height);
          outcome = await eraseInBrowser({
            imageBitmap: bmp,
            maskCanvas: autoMask,
            wasmPath: CONFIG.ortWasmPath,
            signal,
          });
        } else if (mode === "remove-bg") {
          const bgUrl = state.bgModel === "birefnet" && CONFIG.bgPreciseModelUrl
            ? CONFIG.bgPreciseModelUrl
            : CONFIG.bgModelUrl;
          outcome = await removeBackgroundInBrowser({
            imageBitmap: bmp,
            modelUrl: bgUrl,
            wasmPath: CONFIG.ortWasmPath,
            signal,
          });
        } else {
          const upUrl = state.upscaleModel === "anime" && CONFIG.animeModelUrl
            ? CONFIG.animeModelUrl
            : CONFIG.modelUrl;
          outcome = await upscaleInBrowser({
            imageBitmap: bmp,
            scale: state.scale,
            modelUrl: upUrl,
            photoStyle: state.upscaleModel === "photo" ? state.photoStyle : "sharp",
            wasmPath: CONFIG.ortWasmPath,
            maxInputSide: CONFIG.maxWebGpuInputSide,
            signal,
          });
          if (state.faceRestore && outcome?.resultBlob) {
            const faceRes = await restoreFacesOnBlob({
              imageBlob: outcome.resultBlob,
              wasmPath: CONFIG.ortWasmPath,
              signal,
            });
            outcome = { ...outcome, resultBlob: faceRes.resultBlob };
          }
        }

        let finalBlob = outcome.resultBlob;
        if (mode === "remove-bg" && !isCutoutPassthrough({ bgId: state.cutoutBg, shadow: state.cutoutShadow, aspectId: state.cutoutAspect })) {
          const styled = await composeCutoutStudio({
            rawCutoutBlob: finalBlob,
            bgId: state.cutoutBg,
            customColor: state.cutoutCustomColor,
            shadow: state.cutoutShadow,
            aspectId: state.cutoutAspect,
          });
          finalBlob = styled.resultBlob;
        }
        if (fmt !== "png" && mode !== "metadata" && mode !== "compress") {
          const conv = await convertBlobFormat(finalBlob, fmt);
          finalBlob = conv.blob;
        }
        const baseName = item.name.replace(/\.[^.]+$/, "");
        const actualItemExt =
          mode === "compress"
            ? (finalBlob.type === "image/jpeg" ? "jpg" : finalBlob.type === "image/png" ? "png" : "webp")
            : ext;
        const suffix =
          mode === "metadata"
            ? "clean"
            : mode === "compress"
              ? "compressed"
              : mode === "erase"
                ? "erased"
                : mode === "remove-bg"
                  ? buildCutoutFilenameSuffix()
                  : `upscale-x${state.scale}`;
        signal.throwIfAborted();
        item.resultBlob = finalBlob;
        item.outName = `${baseName}-${suffix}.${actualItemExt}`;
        item.status = "done";
      } catch (err) {
        if (signal.aborted || err?.name === "AbortError") {
          item.status = "pending";
          state.abortController.abort();
          break;
        }
        item.status = "error";
        item.errMsg = RT.batchFail;
      } finally {
        bmp?.close?.();
        renderBatchQueue();
      }
    }
    const okCount = batchState.items.filter((it) => it.status === "done").length;
    if (signal.aborted) {
      trackEvent("batch_abort", { mode, total, okCount });
      return;
    }
    setProgress(
      RT.batchDone(okCount, total),
      100,
      `${okCount} / ${total}`,
    );
    trackEvent("batch_complete", { mode, total, okCount });
  } finally {
    batchState.running = false;
    state.abortController = null;
    setBusy(false);
    if (signal.aborted) showNotice(T.errAborted);
    renderBatchQueue();
  }
}

el.batchRunBtn?.addEventListener("click", () => runBatchQueue({ retryOnly: false }));
el.batchRetryBtn?.addEventListener("click", () => runBatchQueue({ retryOnly: true }));
el.batchClearBtn?.addEventListener("click", clearBatchQueue);
el.batchZipBtn?.addEventListener("click", async () => {
  const ready = batchState.items.filter((it) => it.status === "done" && it.resultBlob);
  if (!ready.length) return;
  try {
    const zipBlob = await buildZipBlob(ready.map((it) => ({ name: it.outName, blob: it.resultBlob })));
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `zero-work-batch-${state.mode}-${ready.length}files.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    trackEvent("batch_zip_download", { mode: state.mode, count: ready.length });
  } catch (err) {
    showNotice(err?.message || T.errGeneric, true);
  }
});

window.addEventListener("paste", (event) => {
  const items = event.clipboardData?.items || [];
  for (const item of items) {
    if (item.type.startsWith("image/")) {
      const file = item.getAsFile();
      if (file) {
        loadImageFile(file);
        break;
      }
    }
  }
});

el.sampleBtn.addEventListener("click", async () => {
  try {
    const sample = await createSamplePhotoFile();
    await loadImageFile(sample);
  } catch (err) {
    showNotice(err?.message || T.errDecode, true);
  }
});

el.runBtn.addEventListener("click", runUpscale);
el.cancelBtn.addEventListener("click", () => state.abortController?.abort());
el.compareSlider.addEventListener("input", () => setComparePosition(el.compareSlider.value));

// Mouse wheel zoom + click-drag pan / before-after divider on stage
el.stageFrame.addEventListener(
  "wheel",
  (event) => {
    if (state.busy) return;
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.22 : 1 / 1.22;
    setStageZoom(state.view.zoom * factor, event.clientX, event.clientY);
  },
  { passive: false },
);

el.stageFrame.addEventListener("dblclick", (event) => {
  if (state.busy) return;
  if (state.view.zoom > 1.01) {
    resetStageZoom();
  } else {
    setStageZoom(2.5, event.clientX, event.clientY);
  }
});

function updateCompareFromClientX(clientX) {
  const rect = el.compareStage.getBoundingClientRect();
  if (!rect.width) return;
  const pct = ((clientX - rect.left) / rect.width) * 100;
  setComparePosition(pct);
}

el.stageFrame.addEventListener("pointerdown", (event) => {
  if (state.busy || !event.isPrimary || event.button !== 0) return;
  const inCompare = !el.compareStage.hidden;
  if (inCompare) {
    const rect = el.compareStage.getBoundingClientRect();
    const dividerX = rect.left + (rect.width * state.comparePercent) / 100;
    const nearDivider = Math.abs(event.clientX - dividerX) <= 30;
    if (state.view.zoom <= 1.01 || nearDivider) {
      state.view.dragMode = "slider";
      el.stageFrame.setPointerCapture(event.pointerId);
      updateCompareFromClientX(event.clientX);
      return;
    }
  }
  if (state.view.zoom > 1.01) {
    state.view.dragMode = "pan";
    state.view.dragStartX = event.clientX;
    state.view.dragStartY = event.clientY;
    state.view.panStartX = state.view.panX;
    state.view.panStartY = state.view.panY;
    el.stageFrame.classList.add("is-panning");
    el.stageFrame.setPointerCapture(event.pointerId);
  }
});

el.stageFrame.addEventListener("pointermove", (event) => {
  if (!state.view.dragMode || !el.stageFrame.hasPointerCapture(event.pointerId)) return;
  if (state.view.dragMode === "slider") {
    updateCompareFromClientX(event.clientX);
  } else if (state.view.dragMode === "pan") {
    const nextPanX = state.view.panStartX + (event.clientX - state.view.dragStartX);
    const nextPanY = state.view.panStartY + (event.clientY - state.view.dragStartY);
    const clamped = clampPan(nextPanX, nextPanY, state.view.zoom);
    state.view.panX = clamped.panX;
    state.view.panY = clamped.panY;
    applyStageTransform();
  }
});

function endStageDrag(event) {
  if (!state.view.dragMode) return;
  state.view.dragMode = null;
  el.stageFrame.classList.remove("is-panning");
  if (el.stageFrame.hasPointerCapture(event.pointerId)) {
    el.stageFrame.releasePointerCapture(event.pointerId);
  }
}

el.stageFrame.addEventListener("pointerup", endStageDrag);
el.stageFrame.addEventListener("pointercancel", endStageDrag);

el.zoomInBtn.addEventListener("click", () => setStageZoom(state.view.zoom * 1.4));
el.zoomOutBtn.addEventListener("click", () => setStageZoom(state.view.zoom / 1.4));
el.zoomResetBtn.addEventListener("click", resetStageZoom);

el.loupeToggleBtn.addEventListener("click", () => {
  const willShow = el.loupePanel.hidden;
  el.loupePanel.hidden = !willShow;
  el.loupeToggleBtn.classList.toggle("is-active", willShow);
  if (willShow) {
    renderLoupe();
    el.loupePanel.scrollIntoView({ behavior: "smooth", block: "start" });
  }
});

el.fullscreenBtn.addEventListener("click", async () => {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else if (el.stagePanel.requestFullscreen) {
      await el.stagePanel.requestFullscreen();
    }
  } catch {
    // Ignore unsupported or rejected fullscreen requests (e.g. iOS Safari).
  }
});

document.addEventListener("fullscreenchange", () => {
  const active = document.fullscreenElement === el.stagePanel;
  el.fullscreenLabel.textContent = active ? T.btnExitFullscreen : T.btnFullscreen;
});

const saveFormatSelect = document.getElementById("save-format-select");
const downloadBtnLabel = document.getElementById("download-btn-label");

function syncDownloadLabel() {
  if (!downloadBtnLabel || !saveFormatSelect) return;
  const fmt = saveFormatSelect.value.toUpperCase();
  downloadBtnLabel.textContent = String(T.btnDownload || "Save PNG").replace(/PNG/i, fmt);
}

saveFormatSelect?.addEventListener("change", syncDownloadLabel);
syncDownloadLabel();

async function convertBlobFormat(blob, format) {
  if (format === "png") return { blob, ext: "png" };
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    if (format === "jpg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(bitmap, 0, 0);
    const mime = format === "jpg" ? "image/jpeg" : "image/webp";
    const quality = format === "jpg" ? 0.94 : 0.92;
    const converted = await new Promise((resolve, reject) => {
      canvas.toBlob((out) => (out ? resolve(out) : reject(new Error("Export failed"))), mime, quality);
    });
    return { blob: converted, ext: format };
  } finally {
    bitmap.close();
  }
}

el.downloadBtn.addEventListener("click", async () => {
  if (!state.resultUrl || !state.resultBlob) return;
  const fmt = saveFormatSelect?.value || "png";
  trackEvent("upscale_download", { mode: state.lastResultMode || state.mode, format: fmt, scale: state.scale });
  const baseName = (state.sourceFile?.name || "photo").replace(/\.[^.]+$/, "");
  const suffix = state.lastResultMode === "metadata"
    ? "clean"
    : state.lastResultMode === "compress"
      ? "compressed"
      : state.lastResultMode === "erase"
        ? "erased"
        : (state.lastResultMode === "remove-bg" ? buildCutoutFilenameSuffix() : `upscale-x${state.scale}`);
  const targetMime = fmt === "jpg" ? "image/jpeg" : fmt === "webp" ? "image/webp" : "image/png";
  if (state.resultBlob.type === targetMime) {
    const link = document.createElement("a");
    link.href = state.resultUrl;
    link.download = `${baseName}-${suffix}.${fmt}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    return;
  }
  el.downloadBtn.disabled = true;
  try {
    const { blob, ext } = await convertBlobFormat(state.resultBlob, fmt);
    const tempUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = tempUrl;
    link.download = `${baseName}-${suffix}.${ext}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(tempUrl), 1500);
  } finally {
    el.downloadBtn.disabled = false;
  }
});

el.saveCompareBtn?.addEventListener("click", async () => {
  if (state.isDemoShowcase || !state.resultBlob || state.lastResultMode === "metadata") return;
  const mode = state.lastResultMode || state.mode;
  const showCheckerboard = mode === "remove-bg" && state.cutoutBg === "transparent";
  el.saveCompareBtn.disabled = true;
  try {
    const card = await exportCompareCardPng({
      beforeSource: state.referenceBlob || el.compareBefore,
      afterSource: state.resultBlob || el.compareAfter,
      splitPercent: state.comparePercent,
      lang: CONFIG.lang,
      mode,
      scale: state.scale,
      showCheckerboard,
      afterLabel: mode === "compress" ? el.compareTagRight?.textContent : undefined,
    });
    const baseName = (state.sourceFile?.name || "photo").replace(/\.[^.]+$/, "");
    const modeTag =
      mode === "remove-bg"
        ? buildCutoutFilenameSuffix()
        : mode === "compress"
          ? `compressed-${state.compressFormat}`
          : mode === "erase"
            ? "erased"
            : `x${state.scale}`;
    const tempUrl = URL.createObjectURL(card.blob);
    const link = document.createElement("a");
    link.href = tempUrl;
    link.download = `${baseName}-before-after-${modeTag}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(tempUrl), 1800);
    trackEvent("compare_card_download", {
      mode,
      scale: state.scale,
      splitPercent: Math.round(card.splitPercent),
      width: card.width,
      height: card.height,
    });
  } catch (err) {
    console.error("[compare-card-error]", err);
    showNotice(err?.message || "Failed to export comparison card", true);
  } finally {
    el.saveCompareBtn.disabled = Boolean(
      state.isDemoShowcase || !state.resultBlob || state.lastResultMode === "metadata",
    );
  }
});

function getHandoffBlob() {
  return state.resultBlob || (!state.isDemoShowcase ? state.sourceFile : null);
}

el.sendToCompressBtn?.addEventListener("click", async () => {
  const srcBlob = getHandoffBlob();
  if (!srcBlob || state.busy) return;
  const extFromType = srcBlob.type === "image/jpeg" ? "jpg" : srcBlob.type === "image/webp" ? "webp" : "png";
  const baseName = (state.sourceFile?.name || "result").replace(/\.[^.]+$/, "");
  const handoffFile = new File([srcBlob], `${baseName}-full.${extFromType}`, { type: srcBlob.type || "image/png" });
  trackEvent("handoff_to_compress", { fromMode: state.lastResultMode || state.mode, bytes: srcBlob.size });
  state.mode = "compress";
  syncEngineControls();
  if (await loadImageFile(handoffFile)) await runUpscale();
});

el.sendToCameraBtn?.addEventListener("click", () => {
  const srcBlob = getHandoffBlob();
  if (!srcBlob) return;
  trackEvent("upscale_to_camera_ref", { mode: state.lastResultMode || state.mode, scale: state.scale });
  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = String(reader.result || "");
    if (!dataUrl) return;
    const payload = { dataUrl, name: state.sourceFile?.name || "upscaled.png" };
    const wasLoaded = cameraLoaded;
    setActiveAppTab("camera", true);
    if (wasLoaded && cameraFrame?.contentWindow) {
      cameraFrame.contentWindow.postMessage({ type: "load-ref-image", ...payload }, window.location.origin);
    } else {
      pendingCameraRefPayload = payload;
    }
  };
  reader.readAsDataURL(srcBlob);
});

el.sendToDepth3dBtn?.addEventListener("click", async (event) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  let payload = null;
  const srcBlob = getHandoffBlob();
  if (srcBlob) {
    trackEvent("upscale_to_depth3d", { mode: state.lastResultMode || state.mode, scale: state.scale });
    try {
      const bmp = await createImageBitmap(srcBlob);
      const maxSide = 1600;
      const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
      const w = Math.max(1, Math.round(bmp.width * scale));
      const h = Math.max(1, Math.round(bmp.height * scale));
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      c.getContext("2d").drawImage(bmp, 0, 0, w, h);
      bmp.close?.();
      const dataUrl = c.toDataURL("image/jpeg", 0.92);
      payload = { dataUrl, name: state.sourceFile?.name || "upscaled.jpg" };
      sessionStorage.setItem("zws.depth3dHandoff", JSON.stringify(payload));
    } catch {
      // Ignore storage quota limits; postMessage still delivers in-memory dataUrl.
    }
  }
  const wasLoaded = depth3dLoaded;
  setActiveAppTab("depth-3d", true);
  if (payload) {
    if (wasLoaded && depth3dFrame?.contentWindow) {
      depth3dFrame.contentWindow.postMessage({ type: "load-depth-image", ...payload }, window.location.origin);
    } else {
      pendingDepth3dPayload = payload;
    }
  }
});

el.sendToMotionGifBtn?.addEventListener("click", async (event) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  let payload = null;
  const srcBlob = getHandoffBlob();
  if (srcBlob) {
    trackEvent("upscale_to_motion_gif", { mode: state.lastResultMode || state.mode, scale: state.scale });
    try {
      const bmp = await createImageBitmap(srcBlob);
      const maxSide = 720;
      const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
      const w = Math.max(1, Math.round(bmp.width * scale));
      const h = Math.max(1, Math.round(bmp.height * scale));
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      c.getContext("2d").drawImage(bmp, 0, 0, w, h);
      bmp.close?.();
      const dataUrl = c.toDataURL("image/png");
      payload = { dataUrl, name: state.sourceFile?.name || "sticker.png" };
      sessionStorage.setItem("zws.motionGifHandoff", JSON.stringify(payload));
    } catch {
      // Ignore storage quota limits; postMessage still delivers in-memory dataUrl.
    }
  }
  const wasLoaded = motionGifLoaded;
  setActiveAppTab("motion-gif", true);
  if (payload) {
    if (wasLoaded && motionGifFrame?.contentWindow) {
      motionGifFrame.contentWindow.postMessage({ type: "load-motion-image", ...payload }, window.location.origin);
    } else {
      pendingMotionGifPayload = payload;
    }
  } else if (wasLoaded && motionGifFrame?.contentWindow) {
    motionGifFrame.contentWindow.postMessage({ type: "set-motion-mode", mode: "single" }, window.location.origin);
  }
});

el.clearBtn.addEventListener("click", resetAll);

el.loupeOverviews.forEach((overview, idx) => {
  overview.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    overview.setPointerCapture(event.pointerId);
    moveLoupePointer(event, overview, idx);
  });
  overview.addEventListener("pointermove", (event) => {
    if (overview.hasPointerCapture(event.pointerId)) moveLoupePointer(event, overview, idx);
  });
  overview.addEventListener("keydown", (event) => {
    const map = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const delta = map[event.key];
    if (!delta || state.loupe.needsReset) return;
    event.preventDefault();
    const step = Math.max(1, Math.round(state.loupe.cropSize * (event.shiftKey ? 0.5 : 0.1)));
    state.loupe.centerX += delta[0] * step;
    state.loupe.centerY += delta[1] * step;
    renderLoupe();
  });
});

el.loupeSizeInput.addEventListener("input", () => {
  state.loupe.cropSize = Number(el.loupeSizeInput.value);
  renderLoupe();
});

el.loupeActualBtn.addEventListener("click", () => {
  if (el.loupeCanvases[0].width > 0) {
    state.loupe.cropSize = el.loupeCanvases[0].width;
    renderLoupe();
  }
});

el.loupeImages.forEach((img) => img.addEventListener("load", renderLoupe));
const loupeResizeObserver = new ResizeObserver(renderLoupe);
el.loupeOverviews.forEach((overview) => loupeResizeObserver.observe(overview));

// Model & enhancement option buttons
function photoStyleLabel() {
  return el.photoStyleButtons.find((btn) => btn.dataset.photoStyle === state.photoStyle)?.textContent || state.photoStyle;
}

el.photoStyleButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    if (state.busy) return;
    state.photoStyle = btn.dataset.photoStyle;
    syncEngineControls();
  });
});

el.upscaleModelButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    if (state.busy) return;
    state.upscaleModel = btn.dataset.upscaleModel === "anime" ? "anime" : "photo";
    syncEngineControls();
  });
});

el.faceRestoreBtn?.addEventListener("click", () => {
  if (state.busy) return;
  state.faceRestore = !state.faceRestore;
  syncEngineControls();
});

el.bgModelButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    if (state.busy) return;
    state.bgModel = btn.dataset.bgModel === "birefnet" ? "birefnet" : "ben2";
    syncEngineControls();
  });
});

el.cutoutBgButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    if (state.busy) return;
    state.cutoutBg = btn.dataset.cutoutBg || "transparent";
    applyCutoutStudioLive();
  });
});

el.cutoutCustomColor?.addEventListener("input", (event) => {
  state.cutoutCustomColor = normalizeHexColor(event.target.value, state.cutoutCustomColor);
  if (state.cutoutBg !== "custom") {
    state.cutoutBg = "custom";
  }
  applyCutoutStudioLive();
});

el.cutoutShadowBtn?.addEventListener("click", () => {
  if (state.busy) return;
  state.cutoutShadow = !state.cutoutShadow;
  applyCutoutStudioLive();
});

el.cutoutAspectButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    if (state.busy) return;
    state.cutoutAspect = btn.dataset.cutoutAspect || "original";
    applyCutoutStudioLive();
  });
});

let compressLiveSeq = 0;
let compressSliderTimer = null;

async function applyCompressStudioLive() {
  syncEngineControls();
  if (saveFormatSelect && state.mode === "compress") {
    saveFormatSelect.value = state.compressFormat;
    syncDownloadLabel();
  }
  if (state.mode !== "compress" || state.lastResultMode !== "compress" || !state.resultBlob || !state.sourceBitmap || state.busy) return;
  const seq = ++compressLiveSeq;
  try {
    const outcome = await compressImageInBrowser({
      imageBitmap: state.sourceBitmap,
      sourceFile: state.sourceFile,
      format: state.compressFormat,
      quality: state.compressQuality,
      autoQuality: state.compressAuto,
      targetMaxKB: state.compressTargetKB,
      maxEdge: state.compressMaxEdge,
    });
    if (seq !== compressLiveSeq || state.mode !== "compress" || state.busy) return;
    revokeUrl("referenceUrl");
    revokeUrl("resultUrl");
    state.referenceBlob = outcome.referenceBlob;
    state.referenceUrl = URL.createObjectURL(outcome.referenceBlob);
    state.resultUrl = URL.createObjectURL(outcome.resultBlob);
    state.resultBlob = outcome.resultBlob;
    const actualFmt = normalizeCompressFormat(outcome.format || state.compressFormat);
    if (saveFormatSelect) {
      saveFormatSelect.value = actualFmt;
      syncDownloadLabel();
    }
    el.stageFrame.classList.toggle("is-cutout", actualFmt !== "jpg");
    el.compareBefore.src = state.referenceUrl;
    el.compareAfter.src = state.resultUrl;
    el.compareTagRight.textContent = RT.tagCompressed(actualFmt, outcome.savedPercent);
    el.loupeImages[0].src = state.referenceUrl;
    el.loupeImages[1].src = state.resultUrl;
    const loupeResCapEl = el.loupePanel?.querySelector(".loupe-col:last-child .loupe-caption");
    if (loupeResCapEl) loupeResCapEl.textContent = el.compareTagRight.textContent;
    state.loupe.needsReset = true;
    if (el.compressSavingsPill) {
      el.compressSavingsPill.textContent = RT.compressSummary(
        outcome.originalText,
        outcome.compressedText,
        outcome.savedPercent,
      );
      el.compressSavingsPill.hidden = false;
    }
    updateCompressTargetStatus(outcome);
    const sec = ((Number(outcome.elapsedMs) || 0) / 1000).toFixed(1);
    el.stageSpecs.textContent = `${state.sourceBitmap.width}×${state.sourceBitmap.height} → ${outcome.width}×${outcome.height} px · ${RT.compressSummary(outcome.originalText, outcome.compressedText, outcome.savedPercent)} (${actualFmt.toUpperCase()}, ${sec}s)`;
  } catch (err) {
    console.error("[compress-live-error]", err);
  }
}

function updateCompressTargetStatus(outcome) {
  if (!el.compressTargetStatus) return;
  if (state.compressTargetKB <= 0 || !outcome) {
    el.compressTargetStatus.hidden = true;
    el.compressTargetStatus.textContent = "";
    el.compressTargetStatus.classList.remove("is-ok", "is-warn");
    return;
  }
  const met = outcome.compressedBytes <= state.compressTargetKB * 1024;
  el.compressTargetStatus.hidden = false;
  el.compressTargetStatus.classList.toggle("is-ok", met);
  el.compressTargetStatus.classList.toggle("is-warn", !met);
  el.compressTargetStatus.textContent = met
    ? RT.compressTargetMet(state.compressTargetKB, outcome.compressedText, outcome.savedPercent)
    : RT.compressTargetUnmet(state.compressTargetKB, outcome.compressedText);
  if (state.compressAuto && outcome.format !== "png") {
    el.compressTargetStatus.textContent += " · " + outcome.qualityUsed + "%";
  }
}

function applyCustomCompressTarget() {
  if (state.busy || !el.compressTargetCustom) return;
  const raw = el.compressTargetCustom.value.trim();
  if (!raw) {
    if (state.compressTargetKB === 0) return;
    state.compressTargetKB = 0;
    showNotice("");
    applyCompressStudioLive();
    return;
  }
  const parsed = Math.round(Number(raw));
  if (!Number.isFinite(parsed) || parsed <= 0) {
    state.compressTargetKB = 0;
    el.compressTargetCustom.value = "";
    applyCompressStudioLive();
    return;
  }
  const clamped = Math.max(50, Math.min(5000, parsed));
  el.compressTargetCustom.value = String(clamped);
  if (clamped === parsed && state.compressTargetKB === clamped && state.lastResultMode === "compress" && state.resultBlob) {
    return;
  }
  state.compressTargetKB = clamped;
  applyCompressStudioLive();
  if (clamped !== parsed) {
    showNotice(RT.compressCustomRangeErr, false);
  }
}

el.compressFormatButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    if (state.busy) return;
    state.compressFormat = normalizeCompressFormat(btn.dataset.compressFormat);
    applyCompressStudioLive();
  });
});

el.compressAuto?.addEventListener("click", () => {
  if (state.busy) return;
  state.compressAuto = !state.compressAuto;
  applyCompressStudioLive();
});

el.compressQualityInput?.addEventListener("input", () => {
  state.compressQuality = Number(el.compressQualityInput.value) || 84;
  if (el.compressQualityOutput) el.compressQualityOutput.textContent = `${state.compressQuality}%`;
  clearTimeout(compressSliderTimer);
  compressSliderTimer = setTimeout(() => {
    if (!state.busy) applyCompressStudioLive();
  }, 90);
});

el.compressTargetButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    if (state.busy) return;
    state.compressTargetKB = Number(btn.dataset.compressTarget) || 0;
    if (el.compressTargetCustom) {
      el.compressTargetCustom.value = state.compressTargetKB > 0 ? String(state.compressTargetKB) : "";
    }
    applyCompressStudioLive();
  });
});

el.compressTargetApplyBtn?.addEventListener("click", applyCustomCompressTarget);
el.compressTargetCustom?.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    applyCustomCompressTarget();
  }
});
el.compressTargetCustom?.addEventListener("change", applyCustomCompressTarget);

el.compressEdgeButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    if (state.busy) return;
    state.compressMaxEdge = Number(btn.dataset.compressEdge) || 0;
    applyCompressStudioLive();
  });
});

// ==================== MOBILE BOTTOM SHEET + RECENT 3 + FAVORITES ====================

function readStoredToolList(key, maxLen) {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || "[]");
    if (!Array.isArray(raw)) return [];
    const seen = new Set();
    const out = [];
    for (const id of raw) {
      if (VALID_STUDIO_TABS.includes(id) && !seen.has(id)) {
        seen.add(id);
        out.push(id);
        if (out.length >= maxLen) break;
      }
    }
    return out;
  } catch {
    return [];
  }
}

function writeStoredToolList(key, list) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {}
}

function recordRecentTool(tabId) {
  if (!VALID_STUDIO_TABS.includes(tabId)) return;
  const prev = readStoredToolList(ZWS_RECENT_KEY, 3).filter((id) => id !== tabId);
  writeStoredToolList(ZWS_RECENT_KEY, [tabId, ...prev].slice(0, 3));
}

function toggleFavoriteTool(tabId) {
  if (!VALID_STUDIO_TABS.includes(tabId)) return;
  const prev = readStoredToolList(ZWS_FAV_KEY, 8);
  const next = prev.includes(tabId) ? prev.filter((id) => id !== tabId) : [...prev, tabId];
  writeStoredToolList(ZWS_FAV_KEY, next);
  syncStudioSheetUi();
}

function getStudioMetaFromTab(tabId) {
  const tabEl = appTabs.find((a) => a.dataset.appTab === tabId) || appTabs[0];
  return {
    id: tabId,
    name: tabEl?.querySelector("span:last-child")?.textContent?.trim() || tabId,
    iconHtml: tabEl?.querySelector(".brand-icon")?.innerHTML || "",
  };
}

function syncStudioSheetUi() {
  const activeMeta = getStudioMetaFromTab(activeAppTab);
  if (el.mobileStudioIcon && activeMeta.iconHtml) {
    el.mobileStudioIcon.innerHTML = activeMeta.iconHtml;
  }
  if (el.mobileStudioName) {
    el.mobileStudioName.textContent = activeMeta.name;
  }
  const favs = readStoredToolList(ZWS_FAV_KEY, 8);
  const recent = readStoredToolList(ZWS_RECENT_KEY, 3);

  el.studioSheetGrid?.querySelectorAll("[data-sheet-row]").forEach((row) => {
    row.classList.toggle("is-active", row.dataset.sheetRow === activeAppTab);
  });
  el.studioSheetGrid?.querySelectorAll("[data-fav-tab]").forEach((btn) => {
    const isFav = favs.includes(btn.dataset.favTab);
    btn.classList.toggle("is-fav", isFav);
    btn.setAttribute("aria-pressed", String(isFav));
    btn.textContent = isFav ? "★" : "☆";
  });

  if (el.studioSheetQuick) {
    const blocks = [];
    if (favs.length) {
      const chips = favs
        .map((id) => {
          const m = getStudioMetaFromTab(id);
          return `<button type="button" class="studio-quick-chip is-fav" data-sheet-tab="${id}"><span>★</span><span>${escapeMetaHtml(m.name)}</span></button>`;
        })
        .join("");
      blocks.push(`<div class="studio-quick-group"><span class="studio-quick-label">${escapeMetaHtml(RT.sheetFavLabel)}</span>${chips}</div>`);
    }
    if (recent.length) {
      const chips = recent
        .map((id) => {
          const m = getStudioMetaFromTab(id);
          return `<button type="button" class="studio-quick-chip" data-sheet-tab="${id}"><span>${escapeMetaHtml(m.name)}</span></button>`;
        })
        .join("");
      blocks.push(`<div class="studio-quick-group"><span class="studio-quick-label">${escapeMetaHtml(RT.sheetRecentLabel)}</span>${chips}</div>`);
    }
    el.studioSheetQuick.hidden = blocks.length === 0;
    el.studioSheetQuick.innerHTML = blocks.join("");
  }
}

let sheetOpenerEl = null;

function openStudioSheet(opener) {
  if (!el.studioSheetModal) return;
  sheetOpenerEl = opener || document.activeElement;
  syncStudioSheetUi();
  el.studioSheetModal.hidden = false;
  el.mobileStudioTrigger?.setAttribute("aria-expanded", "true");
  setTimeout(() => el.studioSheetCloseBtn?.focus(), 30);
}

function closeStudioSheet() {
  if (!el.studioSheetModal || el.studioSheetModal.hidden) return;
  el.studioSheetModal.hidden = true;
  el.mobileStudioTrigger?.setAttribute("aria-expanded", "false");
  if (sheetOpenerEl && typeof sheetOpenerEl.focus === "function") {
    sheetOpenerEl.focus();
  }
}

el.mobileStudioTrigger?.addEventListener("click", () => openStudioSheet(el.mobileStudioTrigger));
el.studioSheetBtn?.addEventListener("click", () => openStudioSheet(el.studioSheetBtn));
el.studioSheetCloseBtn?.addEventListener("click", closeStudioSheet);
el.studioSheetModal?.addEventListener("click", (event) => {
  if (event.target === el.studioSheetModal) {
    closeStudioSheet();
    return;
  }
  const favBtn = event.target.closest?.("[data-fav-tab]");
  if (favBtn) {
    event.stopPropagation();
    toggleFavoriteTool(favBtn.dataset.favTab);
    return;
  }
  const tabBtn = event.target.closest?.("[data-sheet-tab]");
  if (tabBtn) {
    const nextTab = tabBtn.dataset.sheetTab;
    closeStudioSheet();
    setActiveAppTab(nextTab, true);
  }
});
el.sheetShareBtn?.addEventListener("click", () => {
  closeStudioSheet();
  openShareModal();
});
el.sheetFeedbackBtn?.addEventListener("click", () => {
  closeStudioSheet();
  openFeedbackModal();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && el.studioSheetModal && !el.studioSheetModal.hidden) {
    closeStudioSheet();
  }
});

// ==================== SESSION RESULT HISTORY (MAX 5, MEMORY-CAPPED) ====================
const MAX_HISTORY_ITEMS = 5;
const DEVICE_PERF = getDevicePerfProfile();
const MAX_HISTORY_BYTES = DEVICE_PERF.isMobile ? 15 * 1024 * 1024 : 40 * 1024 * 1024;
const sessionHistory = [];
let activeHistoryId = null;
let historySeq = 0;

async function createHistoryThumbUrl(blob) {
  try {
    const bmp = await createImageBitmap(blob);
    const maxThumb = 96;
    const scale = Math.min(1, maxThumb / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d").drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const thumbBlob = await new Promise((resolve) =>
      c.toBlob((b) => resolve(b), "image/webp", 0.72),
    );
    if (thumbBlob) return URL.createObjectURL(thumbBlob);
  } catch {}
  return URL.createObjectURL(blob);
}

function getHistoryTotalBytes() {
  return sessionHistory.reduce((sum, item) => sum + (item.bytes || 0), 0);
}

function evictHistoryItem(item) {
  if (!item) return;
  try {
    if (item.thumbUrl) URL.revokeObjectURL(item.thumbUrl);
  } catch {}
}

function renderSessionHistory() {
  if (!el.historyStrip || !el.historyList) return;
  el.historyStrip.hidden = sessionHistory.length === 0;
  if (el.historyCount) {
    el.historyCount.textContent = `${sessionHistory.length} / ${MAX_HISTORY_ITEMS}`;
  }
  if (el.historyMem) {
    el.historyMem.textContent = sessionHistory.length ? formatByteSize(getHistoryTotalBytes()) : "";
  }
  if (!sessionHistory.length) {
    el.historyList.replaceChildren();
    return;
  }
  el.historyList.innerHTML = sessionHistory
    .map(
      (item) => `<div class="history-card${item.id === activeHistoryId ? " is-active" : ""}" data-history-id="${item.id}">
        <button type="button" class="history-preview-btn" data-history-action="restore" data-history-id="${item.id}">
          <img class="history-thumb" src="${item.thumbUrl}" alt="">
          <span class="history-meta">
            <span class="history-label">${escapeMetaHtml(item.label)}</span>
            <span class="history-sub num">${escapeMetaHtml(item.sub)}</span>
          </span>
        </button>
        <div class="history-actions">
          <button type="button" class="history-icon-btn" data-history-action="download" data-history-id="${item.id}" title="${escapeMetaHtml(RT.historyDownloadTitle)}" aria-label="${escapeMetaHtml(RT.historyDownloadTitle)}">⬇</button>
          <button type="button" class="history-icon-btn" data-history-action="delete" data-history-id="${item.id}" title="${escapeMetaHtml(RT.historyRemoveTitle)}" aria-label="${escapeMetaHtml(RT.historyRemoveTitle)}">×</button>
        </div>
      </div>`,
    )
    .join("");
}

async function pushSessionHistory(entry) {
  if (!entry?.resultBlob) return;
  const thumbUrl = await createHistoryThumbUrl(entry.resultBlob);
  const modeLabel = RT.historyMode?.[entry.mode] || entry.mode;
  const label = entry.mode === "upscale" ? `${modeLabel} ×${entry.scale}` : modeLabel;
  const sub = `${entry.width}×${entry.height} · ${formatByteSize(entry.resultBlob.size)}`;
  const id = `h-${++historySeq}`;
  const item = {
    ...entry,
    id,
    label,
    sub,
    thumbUrl,
    bytes: (entry.resultBlob?.size || 0) + (entry.referenceBlob?.size || 0),
  };
  sessionHistory.unshift(item);
  activeHistoryId = id;

  while (
    sessionHistory.length > MAX_HISTORY_ITEMS ||
    (sessionHistory.length > 1 && getHistoryTotalBytes() > MAX_HISTORY_BYTES)
  ) {
    const removed = sessionHistory.pop();
    evictHistoryItem(removed);
  }
  renderSessionHistory();
}

function restoreHistoryItem(id) {
  const item = sessionHistory.find((it) => it.id === id);
  if (!item || state.busy) return;
  activeHistoryId = item.id;
  clearResultOnly();
  state.isDemoShowcase = false;
  state.lastResultMode = item.mode;
  state.referenceBlob = item.referenceBlob || item.resultBlob;
  state.resultBlob = item.resultBlob;
  state.referenceUrl = URL.createObjectURL(state.referenceBlob);
  state.resultUrl = URL.createObjectURL(state.resultBlob);
  el.stageFrame.classList.toggle("is-cutout", Boolean(item.isCutout));
  el.compareBefore.classList.remove("compare-img--demo-blur");
  el.compareBefore.src = state.referenceUrl;
  el.compareAfter.src = state.resultUrl;
  el.compareTagLeft.hidden = false;
  el.compareTagRight.hidden = false;
  el.compareDivider.hidden = false;
  el.compareSlider.hidden = false;
  el.compareTagLeft.textContent = T.beforeLabel;
  el.compareTagRight.textContent = item.compareRightTag || T.afterLabel;
  el.compareDemoBanner.hidden = true;
  el.stageSingle.hidden = true;
  el.compareStage.hidden = false;
  resetStageZoom();
  setComparePosition(item.mode === "remove-bg" ? 35 : 50);
  el.loupeImages[0].src = state.referenceUrl;
  el.loupeImages[1].src = state.resultUrl;
  state.loupe.needsReset = true;
  el.loupeToggleBtn.disabled = false;
  el.downloadBtn.disabled = false;
  if (el.saveCompareBtn) el.saveCompareBtn.disabled = item.mode === "metadata";
  if (el.sendToCompressBtn) el.sendToCompressBtn.disabled = item.mode === "compress";
  if (el.sendToCameraBtn) el.sendToCameraBtn.disabled = false;
  if (saveFormatSelect && item.ext) {
    saveFormatSelect.value = item.ext;
    syncDownloadLabel();
  }
  el.stageSpecs.textContent = item.specsText || item.sub;
  renderSessionHistory();
}

function downloadHistoryItem(id) {
  const item = sessionHistory.find((it) => it.id === id);
  if (!item?.resultBlob) return;
  const ext = item.ext || "png";
  const url = URL.createObjectURL(item.resultBlob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${item.baseName || "result"}-${item.mode}.${ext}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1600);
}

function clearSessionHistory() {
  while (sessionHistory.length) {
    evictHistoryItem(sessionHistory.pop());
  }
  activeHistoryId = null;
  renderSessionHistory();
}

el.historyList?.addEventListener("click", (event) => {
  const btn = event.target.closest?.("[data-history-action]");
  if (!btn) return;
  const id = btn.dataset.historyId;
  const action = btn.dataset.historyAction;
  if (action === "restore") {
    restoreHistoryItem(id);
  } else if (action === "download") {
    downloadHistoryItem(id);
  } else if (action === "delete") {
    const idx = sessionHistory.findIndex((it) => it.id === id);
    if (idx >= 0) {
      evictHistoryItem(sessionHistory[idx]);
      sessionHistory.splice(idx, 1);
      if (activeHistoryId === id) activeHistoryId = null;
      renderSessionHistory();
    }
  }
});

el.historyClearBtn?.addEventListener("click", clearSessionHistory);
window.addEventListener("pagehide", clearSessionHistory);

// Persist explicit ?lang= query preference if supplied
(function persistExplicitLangQuery() {
  try {
    const qLang = new URLSearchParams(window.location.search).get("lang");
    if (qLang && ["ko", "en", "ja", "zh"].includes(qLang)) {
      localStorage.setItem(LANG_STORAGE_KEY, qLang);
    }
  } catch {}
})();

// Initialize
recordRecentTool(activeAppTab);
syncStudioSheetUi();
syncEngineControls();
syncServerAi20Quota();
showDemoShowcase();
consumeStudioHandoffBlob()
  .then(async (handoff) => {
    if (!handoff?.blob) return;
    if (handoff.targetMode && VALID_INITIAL_MODES.has(handoff.targetMode)) {
      state.mode = handoff.targetMode;
      syncEngineControls();
    }
    const file = new File([handoff.blob], handoff.name || "extracted-frame.png", {
      type: handoff.blob.type || "image/png",
    });
    await loadImageFile(file);
  })
  .catch(() => {});
probeBrowserAccelerator().then((mode) => {
  el.runtimeState.textContent = mode === "webgpu" ? T.statusWebGpu : T.statusWasm;
  el.runtimePill.classList.toggle("is-webgpu", mode === "webgpu");
});

// PWA Service Worker & Home-Screen App Installability (0 MB pre-download)
let deferredPwaPrompt = null;

function syncPwaInstallButtons(visible) {
  const isStandalone =
    Boolean(window.matchMedia?.("(display-mode: standalone)")?.matches) ||
    Boolean(window.navigator?.standalone);
  const show = Boolean(visible && !isStandalone);
  if (el.pwaInstallBtn) el.pwaInstallBtn.hidden = !show;
  if (el.footerPwaInstallBtn) el.footerPwaInstallBtn.hidden = !show;
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredPwaPrompt = event;
  syncPwaInstallButtons(true);
});

async function handlePwaInstallClick() {
  if (!deferredPwaPrompt) return;
  const promptEvent = deferredPwaPrompt;
  deferredPwaPrompt = null;
  try {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    trackEvent("pwa_install_prompt", { outcome: choice?.outcome || "unknown" });
    if (choice?.outcome !== "accepted") {
      syncPwaInstallButtons(false);
    }
  } catch {
    syncPwaInstallButtons(false);
  }
}

el.pwaInstallBtn?.addEventListener("click", handlePwaInstallClick);
el.footerPwaInstallBtn?.addEventListener("click", handlePwaInstallClick);

window.addEventListener("appinstalled", () => {
  deferredPwaPrompt = null;
  syncPwaInstallButtons(false);
  trackEvent("pwa_installed", { lang: CONFIG.lang });
});

function registerStudioServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
}

if (document.readyState === "complete") {
  registerStudioServiceWorker();
} else {
  window.addEventListener("load", registerStudioServiceWorker, { once: true });
}
