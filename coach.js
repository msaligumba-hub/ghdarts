'use strict';
/* built-in coaching tips, first matching rule wins */
(root=>{
function tip(cur,history){
  const past=history.filter(r=>r.type===cur.type&&r.score!==null);
  if(past.length&&cur.score>Math.max(...past.map(r=>r.score)))return 'New personal best. Well thrown.';
  const where=[cur.offY>10?'low':cur.offY<-10?'high':'',cur.offX<-10?'left':cur.offX>10?'right':''].filter(Boolean);
  if(where.length){
    const fix=[cur.offY>10?'higher':cur.offY<-10?'lower':'',cur.offX<-10?'to the right':cur.offX>10?'to the left':''].filter(Boolean);
    return 'You are landing '+where.join(' and ')+'. Aim a touch '+fix.join(' and ')+'.';
  }
  if(cur.dblAtt>=10&&cur.dblHit/cur.dblAtt<.2)return 'The doubles are costing you. Take your time and follow through.';
  return past.length?'Steady work. Same stance, same rhythm, and go again.':'Good start. Do it again and we have a score to beat.';
}
const api={tip};
root.Coach=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
