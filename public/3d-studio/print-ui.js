import { download } from "../js/studio-project.js";
import { makePrint } from "./print-mesh.js?v=print51";

const translations = {
  ko: ["3D 프린팅 모드","STL에만 적용됩니다. 모서리는 평평하게, 빈 치수는 원본 비율로 맞춥니다. 가로·세로는 받침 포함 5~500 mm, 총 두께는 1~100 mm입니다.","가로","세로","총 두께","받침판으로 조각 연결","출력 전 검사","STL 저장","검사 중…","기본 형상 검사 통과","조각","받침 두께","0.4 mm 미만의 좁은 부분이나 얇은 층이 있습니다. 슬라이서에서 확인하세요.","조각이 분리됩니다. 하나로 연결하려면 받침판을 켜세요.","치수 범위와 소수점 두 자리 이내 입력을 확인하세요.","형상을 닫을 수 없거나 너무 복잡합니다. 겹치는 점을 정리하거나 문구를 줄이세요.","경고 확인 후 저장","STL을 저장했습니다.","기본 STL은 받침 없이 긴 변 100 mm, 두께 5 mm로 저장됩니다."],
  en: ["3D printing mode","STL only. Flat edges. Leave a dimension blank to preserve proportions. Size including base 5–500 mm per side, total thickness 1–100 mm.","Width","Height","Thickness","Join pieces with a base","Check model","Save STL","Checking…","Basic mesh checks passed","Pieces","Base thickness","Narrow features under 0.4 mm or thin layers detected. Check your slicer.","Separate pieces. Turn on the base to connect them.","Check the size limits and use up to two decimal places.","Open or complex outline. Simplify the artwork or shorten the text.","Save with warnings","STL saved.","Quick STL uses a 100 mm long side, 5 mm thickness and no base."],
  ja: ["3Dプリントモード","STL専用。角は丸めず、空欄の寸法は元の比率に合わせます。台座を含む幅・高さは5～500 mm、総厚は1～100 mmです。","幅","高さ","総厚","台座でパーツをつなぐ","出力前チェック","STLを保存","確認中…","基本形状チェック通過","パーツ数","台座の厚さ","0.4 mm未満の細部または薄い層があります。スライサーで確認してください。","パーツが分かれます。台座を有効にするとつながります。","範囲内で小数第2位まで入力してください。","形状が閉じていないか複雑です。輪郭を簡略化するか文字を減らしてください。","警告を確認して保存","STLを保存しました。","通常は長辺100 mm、厚さ5 mm、台座なしで保存します。"],
  zh: ["3D 打印模式","仅适用于 STL。使用直角，留空的尺寸按原比例计算。含底板的宽高为 5–500 mm，总厚度为 1–100 mm。","宽度","高度","总厚度","添加底板连接部件","打印前检查","保存 STL","检查中…","基本网格检查通过","部件数","底板厚度","检测到小于 0.4 mm 的细节或薄层，请在切片软件中检查。","部件将分离。启用底板即可连接。","请检查尺寸范围，最多保留两位小数。","轮廓未闭合或过于复杂，请简化轮廓或缩短文字。","确认警告并保存","STL 已保存。","默认按长边 100 mm、厚度 5 mm 保存，不含底板。"]
};

const $ = id => document.getElementById("print-"+id);
const keys = ["title","hint","width","height","depth","plate","check","save","busy","ok","parts","base","fine","separate","size","geometry","confirm","saved","quick"];
const round = n => Math.round(n*100)/100;

function draw({points,faces}, {width,height,thickness}) {
  const canvas=$("preview"), ctx=canvas.getContext("2d");
  const scale=Math.min(610/width,214/height);
  ctx.setTransform(scale,0,0,-scale,(640-width*scale)/2,(240+height*scale)/2);
  ctx.clearRect(-640/scale,-240/scale,1280/scale,480/scale);
  for (const top of [false,true]) {
    ctx.beginPath();
    for (const [a,b,c] of faces) {
      const z=points[a][2];
      if (!z || (z===thickness)!==top || points[b][2]!==z || points[c][2]!==z) continue;
      ctx.moveTo(points[a][0],points[a][1]);
      ctx.lineTo(points[b][0],points[b][1]);
      ctx.lineTo(points[c][0],points[c][1]);
      ctx.closePath();
    }
    ctx.fillStyle=top ? "#e2f855" : "#737e93";
    ctx.fill();
  }
  canvas.hidden=false;
}

export function setupPrint(THREE,lang,build) {
  const t=Object.fromEntries(keys.map((key,i)=>[key,translations[lang][i]]));
  const panel=$("panel"), status=$("status"), quick=document.getElementById("export-stl");
  const fields=[$("width"),$("height"),$("depth")];
  panel.querySelectorAll("[data-print]").forEach(el=>el.textContent=t[el.dataset.print]);
  quick.title=t.quick;
  let revision=0, busy=false, accepted=false, configured=false;
  function reset() {
    revision++;
    accepted=false;
    $("save").textContent=t.save;
    $("preview").hidden=true;
    status.textContent="";
    status.removeAttribute("data-warning");
    fields[0].placeholder=fields[1].placeholder="–";
  }
  function settings() {
    return configured ? {dims:fields.map(el=>el.value),plate:$("plate").checked} : undefined;
  }
  function restore(value) {
    configured=Array.isArray(value?.dims) && value.dims.length===3;
    quick.title=configured ? t.save : t.quick;
    fields.forEach((el,i)=>el.value=value?.dims?.[i] ?? (i===2?"5":""));
    $("plate").checked=value?.plate!==false;
    reset();
  }
  function dimensions(ratio) {
    if (fields.some(el=>!el.validity.valid)) throw new Error("size");
    let [width,height,thickness]=fields.map(el=>Number(el.value));
    const plate=$("plate").checked;
    if (!width && !height) {
      if (ratio>=1) width=100;
      else height=100;
    }
    // The margin is 2 mm, reduced to 10% of the shorter side for small parts.
    const other=(given,r)=>{
      const short=Math.min(given,r*given/(0.8+0.2*r));
      const rim=Math.min(2,short/10);
      return round((given-2*rim)*r+2*rim);
    };
    if (!height) height=plate ? other(width,1/ratio) : round(width/ratio);
    if (!width) width=plate ? other(height,ratio) : round(height*ratio);
    fields[0].placeholder=String(width);
    fields[1].placeholder=String(height);
    return {width,height,thickness,plate};
  }
  async function run(save,shortcut=false) {
    if (busy) return;
    busy=true;
    const controls=[quick,$("check"),$("save")];
    controls.forEach(b=>b.disabled=true);
    const confirmed=accepted && save && !shortcut;
    document.getElementById("studio-feedback").textContent="";
    reset();
    const id=revision;
    status.textContent=t.busy;
    try {
      const shape=await build();
      if (id!==revision) return;
      const dims=dimensions(shape.ratio);
      const model=makePrint(shape.edges,dims);
      const {width,height,thickness}=dims, {parts,fine,base}=model.stats;
      draw(model,dims);
      const notes=[parts>1 && t.separate,fine && t.fine].filter(Boolean);
      const summary=width+" × "+height+" × "+thickness+" mm · "+t.parts+" "+parts+(base?" · "+t.base+" "+base+" mm":"");
      status.textContent=[summary,...(notes.length?notes:[t.ok])].join("\n");
      status.toggleAttribute("data-warning",!!notes.length);
      if (notes.length && !confirmed) {
        accepted=true;
        panel.open=true;
        $("save").textContent=t.confirm;
        return;
      }
      if (!save) return;
      const {STLExporter}=await import("three/addons/exporters/STLExporter.js");
      if (id!==revision) return;
      const geom=new THREE.BufferGeometry();
      try {
        geom.setAttribute("position",new THREE.Float32BufferAttribute(model.points.flat(),3));
        geom.setIndex(model.faces.flat());
        const data=new STLExporter().parse(new THREE.Mesh(geom,null),{binary:true});
        download(new Blob([data],{type:"model/stl"}),"zero-logo.stl");
        status.textContent+="\n"+t.saved;
        document.getElementById("studio-feedback").textContent=t.saved;
      } finally { geom.dispose(); }
    } catch (err) {
      if (id!==revision) return;
      panel.open=true;
      status.setAttribute("data-warning","");
      status.textContent=err.message==="size"?t.size:t.geometry;
    } finally {
      busy=false;
      controls.forEach(b=>b.disabled=false);
    }
  }
  quick.onclick=()=>{
    if (!panel.open && !configured) restore({plate:false});
    run(true,true);
  };
  $("check").onclick=()=>run(false);
  $("save").onclick=()=>run(true);
  panel.addEventListener("toggle",()=>{
    if (panel.open) {
      if (!configured && !status.hasAttribute("data-warning")) restore();
      configured=true;
      quick.title=t.save;
      if (!status.textContent) run(false);
    }
    if (!panel.open) reset();
  });
  panel.addEventListener("input",()=>{ configured=true; });
  document.addEventListener("input",reset);
  return {reset,settings,restore};
}
