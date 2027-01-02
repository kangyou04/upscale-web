import test from "node:test";
import assert from "node:assert/strict";
import { makePrint } from "../public/3d-studio/print-mesh.js";

const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
const edges=(...loops)=>loops.flatMap(loop=>loop.map((p,i)=>[p,loop[(i+1)%loop.length]]));
function model(lines,plate=false,width=100) {
  const m=makePrint(lines,{plate,width,height:50,thickness:4});
  const mesh=m.faces.map(t=>t.map(i=>m.points[i]));
  let volume=0;
  const sides=new Map();
  for(const [a,b,c] of mesh){
    volume+=a[2]*((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))/2;
    for(const [u,v] of [[a,b],[b,c],[c,a]]){
      const key=[u.join(),v.join()].sort().join("/");
      sides.set(key,(sides.get(key)||0)+1);
    }
  }
  assert.ok([...sides.values()].every(n=>n===2));
  return {...m.stats,volume};
}
test("print: closed plate and raised pieces share a surface without internal faces",()=>{
  const lines=edges(rect(0,0,.25,1),rect(.75,0,.25,1));
  assert.equal(model(lines).parts,2);
  const m=model(lines,true);
  assert.equal(m.parts,1);
  assert.ok(Math.abs(m.volume-(100*50*1.6+96*46*.5*2.4))<1e-5);
});
test("print: keep collinear holes, merge overlapping rectangles and flag narrow detail",()=>{
  const lines=edges(rect(0,0,1,1),rect(.2,.2,.003,.1).reverse(),rect(.5,.2,.1,.1).reverse());
  assert.equal(model(lines).fine,true);
  assert.ok(Math.abs(model(lines).volume-20000*(1-.0103))<1e-5);
  assert.equal(model(lines,true).parts,1);
  assert.equal(model(edges(rect(0,0,.7,1),rect(.4,0,.6,1))).volume,20000);
});
test("print: split slanted crossings, reject invalid dimensions and point contacts",()=>{
  assert.equal(model(edges([[0,0],[1,0],[.5,1]],rect(.1,.45,.8,.1))).parts,1);
  assert.throws(()=>model(edges(rect(0,0,1,1)),false,NaN),/size/);
  assert.throws(()=>model(edges(rect(0,0,.5,.5),rect(.5,.5,.5,.5))),/geometry/);
});
