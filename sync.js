'use strict';
/* queued upload of records; nothing leaves the queue until the server confirms */
(root=>{
async function flush(queue,post,hold){
  const keep=[];let stopped=false;
  for(const item of queue){
    if(stopped||item.record.id===hold){keep.push(item);continue}
    try{
      const res=await post('save',{records:[item.record],...(item.for?{for:item.for}:{}),...(item.by?{by:item.by}:{})});
      if(!res.ok&&res.error!=='bad'&&res.error!=='forbidden'){keep.push(item);stopped=true}
    }catch(e){keep.push(item);stopped=true}
  }
  return keep;
}
function merge(local,remote){
  const key=r=>r.id+'|'+r.name,m=new Map(local.map(r=>[key(r),r]));
  remote.forEach(r=>m.set(key(r),r));
  return[...m.values()].sort((a,b)=>String(a.at||'').localeCompare(String(b.at||'')));
}
const api={flush,merge};
root.Sync=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
