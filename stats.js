'use strict';
/* saved player records; pure functions, shared by the page and the tests */
(root=>{
const doubleChance=left=>left===50||(left>=2&&left<=40&&left%2===0);
function summarize(turns,meta){
  let darts=0,points=0,best=0,ton=0,dblAtt=0,dblHit=0;
  for(const t of turns){
    darts+=t.darts.length;points+=t.points;best=Math.max(best,t.points);if(t.points>=100)ton++;
    dblAtt+=t.darts.filter(d=>doubleChance(d.left)).length;if(t.checkout)dblHit++;
  }
  return{...meta,darts,points,avg:darts?Math.round(points*30/darts)/10:0,best,ton,dblAtt,dblHit,offX:null,offY:null,score:null};
}
const upsert=(list,rec)=>list.filter(r=>r.id!==rec.id||r.name!==rec.name).concat(rec).slice(-500);
const remove=(list,id)=>list.filter(r=>r.id!==id);
const series=(list,name,shared)=>list.filter(r=>r.name===name&&r.type==='x01'&&(shared||r.solo)).slice(-20).map(r=>r.avg);
const api={summarize,upsert,remove,series};
root.Stats=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
