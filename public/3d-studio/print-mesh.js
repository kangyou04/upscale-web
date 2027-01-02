// All coordinates are millimetres. Use the side walls of an unbevelled
// extrusion as the outline, so cap triangulation cannot introduce T-joints.
const snap = x => Math.round(x * 10000) / 10000;
const ensure = ok => { if (!ok) throw new Error("geometry"); };
const sorted = set => [...set].sort((a,b) => a-b);

export function outline(THREE, group) {
  group.updateMatrixWorld(true);
  const edges = [];
  group.traverse(mesh => {
    if (!mesh.isMesh) return;
    const geom = mesh.geometry;
    const p = geom.attributes.position;
    ensure(!geom.index);
    const point = i => {
      const v = new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
      return [v.x, v.y];
    };
    for (const g of geom.groups) {
      if (g.materialIndex !== 1) continue;
      for (let i = g.start; i < g.start + g.count; i += 3) {
        for (let j = 0; j < 3; j++) {
          const a = i+j, b = i+(j+1)%3;
          if (p.getZ(a) === 0 && p.getZ(b) === 0) edges.push([point(a), point(b)]);
        }
      }
    }
  });
  ensure(edges.length && edges.length <= 24000);
  const bounds = [0,1].map(axis => {
    const values = edges.flatMap(pair => pair.map(p => p[axis]));
    const min = Math.min(...values), size = Math.max(...values) - min;
    ensure(Number.isFinite(size) && size > 0);
    return {min,size};
  });
  return {
    ratio: bounds[0].size / bounds[1].size,
    edges: edges.map(pair => pair.map(p => p.map((v,k) => (v-bounds[k].min)/bounds[k].size)))
  };
}

function segments(lines) {
  const edges = [];
  for (let [a,b] of lines) {
    if (a[1] === b[1]) continue;
    const sign = a[1] < b[1] ? 1 : -1;
    if (sign < 0) [a,b] = [b,a];
    const slope = (b[0]-a[0])/(b[1]-a[1]);
    edges.push({lo:a[1], hi:b[1], sign, slope, x:y => a[0]+(y-a[1])*slope});
  }
  return edges.sort((a,b) => a.lo-b.lo);
}

// Split also at crossings. Non-zero winding merges overlapping strokes.
// Both neighbouring strips share the same row vertices, even at holes.
function sweep(lines, w, h, base, stats, emit) {
  const edges = segments(lines);
  const levels = new Set(edges.flatMap(e => [e.lo,e.hi]));
  if (base) { levels.add(0); levels.add(h); }
  let budget = 2000000;
  for (let i=0; i<edges.length; i++) {
    const e=edges[i];
    for (let j=i+1; j<edges.length && edges[j].lo<e.hi; j++) {
      ensure(--budget>0);
      const f=edges[j], y=f.lo, d=e.slope-f.slope;
      if (!d) continue;
      const cross=y+(f.x(y)-e.x(y))/d;
      if (cross>y && cross<Math.min(e.hi,f.hi)) levels.add(cross);
    }
  }
  const ys=sorted(levels), rows=ys.map(()=>new Set(base?[0,w]:[]));
  const strips=[];
  let active=[], next=0, cells=0;
  for (let i=1; i<ys.length; i++) {
    const a=ys[i-1], b=ys[i], mid=(a+b)/2;
    while (next<edges.length && edges[next].lo<=a) active.push(edges[next++]);
    active=active.filter(e=>e.hi>=b).sort((l,r)=>l.x(mid)-r.x(mid));
    if (snap(a)===snap(b)) { rows[i]=rows[i-1]; continue; }
    let winding=0, left=null, prev=null;
    const spans=[];
    for (const e of active) {
      if (!winding) left=e;
      winding+=e.sign;
      if (winding) continue;
      const lo=[snap(left.x(a)),snap(left.x(b))], hi=[snap(e.x(a)),snap(e.x(b))];
      if (lo[0]===hi[0] && lo[1]===hi[1]) continue;
      if (prev && prev[0]===lo[0] && prev[1]===lo[1]) spans.at(-1)[1]=hi;
      else spans.push([lo,hi]);
      prev=hi;
    }
    ensure(!winding);
    let cursor=[0,0];
    function cell(l,r,raised) {
      ensure(l[0]<=r[0] && l[1]<=r[1]);
      const thin=Math.max(r[0]-l[0],r[1]-l[1]);
      if (thin<=0) return;
      if (thin<0.4 && b-a>0.04) stats.fine=true;
      if (!emit || (!base && !raised)) return;
      ensure(++cells<=60000);
      rows[i-1].add(l[0]).add(r[0]);
      rows[i].add(l[1]).add(r[1]);
      strips.push({i,l,r,raised});
    }
    for (const [l,r] of spans) {
      if (base || cursor[0] || cursor[1]) cell(cursor,l,false);
      cell(l,r,true);
      cursor=r;
    }
    if (base) cell(cursor,[w,w],false);
  }
  if (!emit) return;
  const xs=rows.map(sorted);
  for (const {i,l,r,raised} of strips) {
    const points=(j,k)=>xs[j].filter(x=>x>=l[k] && x<=r[k]).map(x=>[x,snap(ys[j])]);
    const lower=points(i-1,0), upper=points(i,1);
    // Triangulate a monotone strip, retaining every collinear edge vertex.
    let u=0, v=0;
    while (u+1<lower.length || v+1<upper.length) {
      if (v+1===upper.length || (u+1<lower.length && lower[u+1][0]<upper[v+1][0])) {
        emit(lower[u],lower[u+1],upper[v],raised);
        u++;
      } else {
        emit(lower[u],upper[v+1],upper[v],raised);
        v++;
      }
    }
  }
}

export function makePrint(edges, {width, height, thickness, plate}) {
  if (![width,height,thickness].every(Number.isFinite) || width<5 || height<5 ||
      width>500 || height>500 || thickness<1 || thickness>100) throw new Error("size");
  const rim=plate ? snap(Math.min(2,width/10,height/10)) : 0;
  const base=plate ? snap(Math.min(1.6,thickness/2)) : 0;
  const lines=edges.map(pair=>pair.map(([x,y])=>[snap(rim+x*(width-2*rim)),snap(rim+y*(height-2*rim))]));
  const stats={base, fine:thickness-base<0.8 || (plate && base<0.8), parts:0};
  const points=[], faces=[], ids=new Map(), boundary=new Map();
  function vertex(p,z) {
    const key=p.join(",")+","+z;
    if (!ids.has(key)) { ids.set(key, points.length); points.push([...p,z]); }
    return ids.get(key);
  }
  function face(a,b,c) {
    ensure(a!==b && b!==c && c!==a && faces.length<400000);
    faces.push([a,b,c]);
  }
  function edge(a,b) {
    if (!boundary.delete(b+":"+a)) {
      ensure(!boundary.has(a+":"+b));
      boundary.set(a+":"+b,[a,b]);
    }
  }
  sweep(lines,width,height,base,stats,(a,b,c,raised)=>{
    const z=raised ? thickness : base;
    const i=vertex(a,z),j=vertex(b,z),k=vertex(c,z);
    face(i,j,k);
    face(vertex(c,0),vertex(b,0),vertex(a,0));
    if (raised) { edge(i,j); edge(j,k); edge(k,i); }
    else {
      for (const [v,t] of [[i,j],[j,k],[k,i]]) {
        const p=points[v],q=points[t];
        if ((p[0]===q[0] && (p[0]===0 || p[0]===width)) ||
            (p[1]===q[1] && (p[1]===0 || p[1]===height))) edge(v,t);
      }
    }
  });
  sweep(lines.map(pair=>pair.map(([x,y])=>[y,x])),height,width,0,stats);
  const links=new Map();
  for (const [a,b] of boundary.values()) {
    const z=points[a][2]===thickness ? base : 0;
    const bottom=i=>vertex(points[i].slice(0,2),z);
    const u=bottom(a),v=bottom(b);
    face(b,a,u); face(b,u,v);
    ensure(!links.has(a));
    links.set(a,b);
  }
  // One outward loop per separate part. Negative loops are cutouts.
  let islands=0;
  for (const start of links.keys()) {
    let i=start, area=0, minX=width, minY=height, maxX=0, maxY=0;
    do {
      const j=links.get(i);
      ensure(j!==undefined);
      const [x,y]=points[i], [x2,y2]=points[j];
      area+=x*y2-y*x2;
      minX=Math.min(x,minX); maxX=Math.max(x,maxX);
      minY=Math.min(y,minY); maxY=Math.max(y,maxY);
      links.delete(i);
      i=j;
    } while (i!==start);
    if (area>0 && points[start][2]===thickness) islands++;
    if (Math.min(maxX-minX,maxY-minY)<0.4) stats.fine=true;
  }
  ensure(islands>0);
  stats.parts=plate ? 1 : islands;
  // A closed, oriented surface must use each undirected edge exactly twice.
  const pairs=new Map();
  for (const t of faces) for (let k=0;k<3;k++) {
    const a=t[k], b=t[(k+1)%3], key=Math.min(a,b)*points.length+Math.max(a,b);
    const dir=a<b ? 1 : -1;
    if (pairs.has(key)) { ensure(pairs.get(key)===-dir); pairs.set(key,0); }
    else pairs.set(key,dir);
  }
  ensure(pairs.size*2===faces.length*3);
  return {points,faces,stats};
}
