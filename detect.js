/* Picks the new dart out of the changed pixels (indexes into a picture w wide). */
(function(root){
/* connected pieces, bridging small gaps, biggest first */
function pieces(list,w){
  const set=new Set(list),out=[];
  for(const start of list){if(!set.delete(start))continue;const q=[start];
    for(let k=0;k<q.length;k++){const i=q[k];for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){const j=i+dy*w+dx;if(set.delete(j))q.push(j)}}
    out.push(q)}
  return out.sort((a,b)=>b.length-a.length);
}
function axis(P){
  const n=P.length;let mx=0,my=0;for(const[x,y]of P){mx+=x;my+=y}mx/=n;my/=n;
  let xx=0,yy=0,xy=0;for(const[x,y]of P){xx+=(x-mx)**2;yy+=(y-my)**2;xy+=(x-mx)*(y-my)}
  const a=.5*Math.atan2(2*xy,xx-yy),c=Math.cos(a),s=Math.sin(a);
  return([x,y])=>({x,y,t:(x-mx)*c+(y-my)*s,u:-(x-mx)*s+(y-my)*c});
}
/* the biggest piece, plus pieces on its line: a shaft can vanish against a segment of the same shade */
function blob(list,w){
  const[main,...rest]=pieces(list,w);if(!main)return[];
  const at=i=>[i%w,i/w|0],along=axis(main.map(at));
  let lo=0,hi=0;for(const i of main){const{t}=along(at(i));if(t<lo)lo=t;if(t>hi)hi=t}
  const out=main.slice(),gap=w*.06,off=w*.015;
  const left=rest.filter(p=>p.length>=6).map(p=>{const q=p.map(i=>along(at(i)));
    return{p,u:q.reduce((m,v)=>m+Math.abs(v.u),0)/q.length,a:Math.min(...q.map(v=>v.t)),b:Math.max(...q.map(v=>v.t))}}).filter(f=>f.u<=off);
  for(let i=0;i<left.length;i++){const f=left[i];
    if(f.a<=hi+gap&&f.b>=lo-gap){lo=Math.min(lo,f.a);hi=Math.max(hi,f.b);out.push(...f.p);left.splice(i,1);i=-1}}
  return out;
}
/* a dart is long and thin with wide flights: the tip is the narrower end of the blob */
function findTip(px,w){
  const P=px.map(i=>[i%w,i/w|0]),n=P.length,Q=P.map(axis(P)).sort((p,q)=>p.t-q.t);
  const t0=Q[0].t,len=Q[n-1].t-t0;
  const width=f=>{const e=Q.filter(q=>f(q.t-t0));return e.reduce((m,q)=>m+Math.abs(q.u),0)/(e.length||1)};
  const lowIsTip=width(t=>t<len*.3)<width(t=>t>len*.7);
  const k=Math.max(3,Math.min(8,n*.02|0)),end=lowIsTip?Q.slice(0,k):Q.slice(-k);   // few pixels, or the tip reads short
  return[end.reduce((m,q)=>m+q.x,0)/end.length,end.reduce((m,q)=>m+q.y,0)/end.length];
}
const api={blob,findTip};
Object.assign(root,api);if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
