/* A live call between two browsers: turn rules, and the connection the stats server introduces. */
(function(root){
/* i: my player number. s: replay(game). open: the last turn is still running. */
const may=(type,i,s,open)=>(type==='dart'||type==='end'?s.cur:open?s.cur:s.last)===i;

const ask=async(io,action,data)=>{const out=await io.post(action,data);if(!out.ok)throw new Error(out.error);return out};
async function poll(io,code,done){
  for(let n=0;n<(io.tries||150);n++){
    if(io.cancelled&&io.cancelled())throw new Error('cancelled');
    const got=await done(await ask(io,'callPoll',{code}));if(got)return got;
    await io.sleep(2000);
  }
  throw new Error('timeout');
}
function start(io){
  const pc=io.peer(),remote=typeof MediaStream==='undefined'?null:new MediaStream(),tracks=io.stream.getTracks();
  tracks.forEach(t=>pc.addTrack(t,io.stream));
  pc.ontrack=e=>remote.addTrack(e.track);
  return{pc,remote,mic:tracks.some(t=>t.kind==='audio')};
}
/* one description each way, so wait until it lists every route */
async function describe(io,pc,make){
  await pc.setLocalDescription(await pc[make]());
  for(let n=0;n<30&&pc.iceGatheringState!=='complete';n++)await io.sleep(100);
  return pc.localDescription.sdp;
}
async function opened(io,channel){
  for(let n=0;n<60;n++){const ch=channel();if(ch&&ch.readyState==='open')return ch;await io.sleep(500)}
  throw new Error('noconnect');
}
/* keep what arrives before anyone is listening */
const listen=ch=>{ch.early=[];ch.onmessage=e=>ch.early.push(e)};
function wire(pc,ch,remote){
  let over=false,heard=null;
  const link={remote,onclose(){},
    set onmessage(f){heard=f;ch.early.splice(0).forEach(take)},
    send(o){if(ch.readyState==='open')ch.send(JSON.stringify(o))},
    close(){if(over)return;link.send({t:'bye'});over=true;setTimeout(()=>pc.close(),200)}};
  const lost=()=>{if(over)return;over=true;pc.close();link.onclose()};
  const take=e=>{let m;try{m=JSON.parse(e.data)}catch(x){return}if(m.t==='bye')lost();else if(heard)heard(m);else ch.early.push(e)};
  ch.onmessage=take;
  ch.onclose=lost;
  pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed'||pc.connectionState==='closed')lost()};
  return link;
}
async function host(io){
  const{pc,remote,mic}=start(io);let code;
  try{
    if(!mic)pc.addTransceiver('audio',{direction:'recvonly'});   // still hear the guest
    const ch=pc.createDataChannel('game');listen(ch);
    code=(await ask(io,'callCreate',{offer:await describe(io,pc,'createOffer')})).code;io.onCode(code);
    let allowed=false;
    const answer=await poll(io,code,async out=>{
      if(out.guest&&!allowed){if(!await io.approve(out.guest,out.guestPid))throw new Error('refused');await ask(io,'callAllow',{code});allowed=true}
      return out.answer;
    });
    await pc.setRemoteDescription({type:'answer',sdp:answer});
    await opened(io,()=>ch);
    const link=wire(pc,ch,remote);io.post('callEnd',{code}).catch(()=>{});
    return link;
  }catch(e){pc.close();if(code)await io.post('callEnd',{code}).catch(()=>{});throw e}
}
async function guest(code,io){
  if(io.cancelled&&io.cancelled())throw new Error('cancelled');
  await ask(io,'callAsk',{code});
  let pc;
  try{
    const offer=await poll(io,code,async out=>out.offer),started=start(io),remote=started.remote;pc=started.pc;
    let ch;pc.ondatachannel=e=>{ch=e.channel;listen(ch)};
    await pc.setRemoteDescription({type:'offer',sdp:offer});
    await ask(io,'callAnswer',{code,answer:await describe(io,pc,'createAnswer')});
    return wire(pc,await opened(io,()=>ch),remote);
  }catch(e){if(pc)pc.close();await io.post('callEnd',{code}).catch(()=>{});throw e}   // do not leave the creator waiting
}
const api={may,host,guest};
root.Call=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
