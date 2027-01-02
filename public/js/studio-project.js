// Project files are local. Only decode embedded data, never a URL supplied by a project.
const MAX_BYTES = 64 * 1024 * 1024;

export function check(value) {
  if (!value) throw new Error("Invalid studio project");
}

export function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

export function encodeAsset(file) {
  if (!file) return null;
  check(file.size <= MAX_BYTES);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ name: file.name || "image.png", data: reader.result });
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function decodeAsset(asset, font = false) {
  if (!asset) return null;
  check(typeof asset.name === "string" && asset.name.length <= 512 && typeof asset.data === "string");
  const i = asset.data.indexOf(",");
  const header = asset.data.slice(0, i);
  check(font ? /^data:[\w.+/-]*;base64$/.test(header) && /\.(ttf|otf|woff)$/i.test(asset.name)
    : /^data:image\/(png|jpeg|webp|svg\+xml);base64$/i.test(header));
  const binary = atob(asset.data.slice(i + 1));
  const bytes = new Uint8Array(binary.length);
  for (let j = 0; j < bytes.length; j++) bytes[j] = binary.charCodeAt(j);
  return new File([bytes], asset.name, { type: header.slice(5, -7) });
}

export function parseProject(text, tool) {
  const doc = JSON.parse(text);
  check(doc?.format === "zero-work" && doc.version === 1 && doc.tool === tool);
  check(doc.data && typeof doc.data === "object" && !Array.isArray(doc.data));
  return doc.data;
}

export function bindProjects(tool, capture, restore, message, report) {
  const save = document.getElementById("project-save");
  const open = document.getElementById("project-open");
  const input = document.getElementById("project-file");
  async function run(action) {
    save.disabled = open.disabled = true;
    try { await action(); }
    catch { report(message("error")); }
    finally { save.disabled = open.disabled = false; }
  }
  save.onclick = () => run(async () => {
    const data = await capture();
    const file = new Blob([JSON.stringify({ format: "zero-work", version: 1, tool, data })], { type: "application/json" });
    check(file.size <= MAX_BYTES);
    download(file, "zero-" + tool + ".json");
    report(message("saved"));
  });
  open.onclick = () => input.click();
  input.onchange = () => run(async () => {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    check(file.size <= MAX_BYTES);
    await restore(parseProject(await file.text(), tool));
    report(message("loaded"));
  });
}
