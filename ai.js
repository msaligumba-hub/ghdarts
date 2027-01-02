/* AI scoring test: the trained network finds dart tips, and pictures are kept for training. */
(function(root){
const SIZE=640,HEAT=160;
/* RGBA pixels to the network's input: all red, then all green, then all blue, 0 to 1 */
function planar(rgba){
  const n=rgba.length/4,out=new Float32Array(n*3);
  for(let i=0;i<n;i++)for(let c=0;c<3;c++)out[c*n+i]=rgba[i*4+c]/255;
  return out;
}
/* dart tips in the first heat map, as fractions of the square; same reading as train.py */
function peaks(logits,floor=.1,most=6){
  const p=new Float32Array(HEAT*HEAT);for(let i=0;i<p.length;i++)p[i]=1/(1+Math.exp(-logits[i]));
  const top=[];
  for(let y=0;y<HEAT;y++)for(let x=0;x<HEAT;x++){
    const v=p[y*HEAT+x];if(v<floor)continue;
    let max=true;
    for(let j=Math.max(0,y-1);max&&j<=Math.min(HEAT-1,y+1);j++)for(let k=Math.max(0,x-1);k<=Math.min(HEAT-1,x+1);k++)if(p[j*HEAT+k]>v){max=false;break}
    if(max)top.push({x,y,p:v});
  }
  const ln=v=>Math.log(Math.max(v,1e-6));
  const sub=(c,a,b,v)=>{const A=ln(a),B=ln(b),bend=A-2*ln(v)+B;return c+(bend<0?.5*(A-B)/bend:0)};
  return top.sort((a,b)=>b.p-a.p).slice(0,most).map(({x,y,p:v})=>{const i=y*HEAT+x;
    return{x:(x>0&&x<HEAT-1?sub(x,p[i-1],p[i+1],v):x)/HEAT,y:(y>0&&y<HEAT-1?sub(y,p[i-HEAT],p[i+HEAT],v):y)/HEAT,p:v}});
}
/* the tip that belongs to the dart just thrown: sure enough, next to what changed, new if possible */
function pick(tips,changed,seen,floor=.4){
  const dist=(a,x,y)=>Math.hypot(a.x-x,a.y-y);
  const old=seen.filter(s=>s.p>=floor);
  return tips.filter(t=>t.p>=floor&&changed.some(([x,y])=>dist(t,x,y)<.06)&&!old.some(s=>dist(t,s.x,s.y)<.012))
    .sort((a,b)=>b.p-a.p)[0]||null;
}
/* the network runs in a worker so the camera keeps going while it thinks */
let worker,waiting=[];
function ask(msg,transfer){return new Promise((ok,no)=>{
  if(!worker)return no(new Error('The AI is not running'));
  worker.postMessage(msg,transfer);waiting.push({ok,no})})}
function load(){
  if(worker)return ask({});
  worker=new Worker('ai-worker.js');
  const fail=m=>{for(const w of waiting.splice(0))w.no(new Error(m));worker&&worker.terminate();worker=null};
  worker.onmessage=({data})=>{if(data.error)return fail(data.error);waiting.shift().ok(data.logits)};
  worker.onerror=e=>fail(e.message||'The AI could not start');
  return ask({});
}
const run=rgba=>{const input=planar(rgba);return ask({input},[input.buffer])};
/* test pictures stay on this device until the player shares them */
let db,mem=[];
const open=()=>db||=new Promise((ok,no)=>{const r=indexedDB.open('oche-ai',1);r.onupgradeneeded=()=>r.result.createObjectStore('shots',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
async function shots(mode,fn){const t=(await open()).transaction('shots',mode),r=fn(t.objectStore('shots'));return new Promise((ok,no)=>{t.oncomplete=()=>ok(r.result);t.onerror=t.onabort=()=>no(t.error)})}
const has=typeof indexedDB!=='undefined';
const put=rec=>has?shots('readwrite',s=>s.put(rec)):(mem=mem.filter(r=>r.id!==rec.id).concat(rec),Promise.resolve());
const all=()=>has?shots('readonly',s=>s.getAll()):Promise.resolve(mem.slice());
const clear=()=>has?shots('readwrite',s=>s.clear()):(mem=[],Promise.resolve());
const api={SIZE,planar,peaks,pick,load,run,put,all,clear};
root.AI=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
