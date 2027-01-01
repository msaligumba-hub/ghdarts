'use strict';
/* training drills; state is rebuilt from the dart list so undo is exact */
(root=>{
const ORDER=[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5];
const NAMES={t20:'20s drill',doubles:'Doubles',checkouts:'Checkouts'};
const val=d=>d.n*d.m;
const doubleAim=n=>{if(n===25)return{x:0,y:0};const a=ORDER.indexOf(n)*Math.PI/10;return{x:166*Math.sin(a),y:-166*Math.cos(a)}};
function targets(seed){let x=(seed%2147483646)+1;return Array.from({length:10},()=>{for(let i=0;i<3;i++)x=x*16807%2147483647;return 40+x%61})}
function run(type,darts,seed){
  const turns=[],list=type==='checkouts'?targets(seed):null;
  let i=0,score=0,done=false,left=list?list[0]:null,turn=null,goal=0;
  const limit=type==='t20'?30:type==='doubles'?63:Infinity;
  const num=()=>goal<20?goal+1:25;
  for(const d of darts){
    if(done)break;
    if(!turn){turn={p:0,darts:[],points:0,bust:false,checkout:false};turns.push(turn)}
    turn.darts.push({...d,left:type==='doubles'?(num()===25?50:num()*2):type==='checkouts'?left:999});i++;
    let end=turn.darts.length===3;
    if(type==='t20'){turn.points+=val(d);score+=val(d)}
    else if(type==='doubles'){if(d.n===num()&&d.m===2){score++;turn.points+=val(d)}if(end)goal++}
    else{
      const after=left-val(d);
      if(after===0&&d.m===2){turn.points+=val(d);turn.checkout=true;score++;end=true}
      else if(after<2){turn.bust=true;turn.points=0;end=true}
      else{left=after;turn.points+=val(d)}
      if(end){goal++;left=goal<10?list[goal]:0}
    }
    if(end)turn=null;
    done=i>=limit||(type==='checkouts'&&goal>=10);
  }
  const target=done?'Done':type==='t20'?'T20':type==='doubles'?(num()===25?'Bull':'D'+num()):String(left);
  const aim=type==='t20'?{x:0,y:-103}:type==='doubles'?doubleAim(num()):null;
  const remaining=type==='checkouts'?10-goal:limit-i;
  return{target,aim,score,thrown:i,remaining,done,left,turns,open:!!turn&&!done};
}
function record(type,state,darts,meta){
  const r=root.Stats.summarize(state.turns,{solo:true,start:null,at:new Date().toISOString(),...meta,type});
  r.score=state.score;
  if(type==='doubles'){r.dblAtt=state.thrown;r.dblHit=state.score}
  const xs=[],ys=[];
  darts.slice(0,state.thrown).forEach((d,i)=>{if(d.x===undefined)return;const aim=run(type,darts.slice(0,i),0).aim;if(!aim)return;xs.push(d.x-aim.x);ys.push(d.y-aim.y)});
  const mean=a=>a.length?Math.round(a.reduce((s,v)=>s+v,0)/a.length):null;
  r.offX=mean(xs);r.offY=mean(ys);
  return r;
}
const api={run,record,NAMES};
root.Drills=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
