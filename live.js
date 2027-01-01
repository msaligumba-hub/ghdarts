'use strict';
/* Play live: the screens, the sent picture and sound, and the shared game over the call */
const LIVE_SAYS={nocall:'No call with that code. Check it and try again.',taken:'Someone else is already in that call.',
  self:'That is your own code. The other player types it.',parent:'A parent or guardian needs to agree to live calls first.',
  auth:'Sign in again first.',refused:'You said no. Make a new code to try again.',noconnect:'Could not connect the two devices. Try Wi-Fi on both.'};
const liveSay=t=>{$('liveMsg').textContent=t};
const dropped='Call dropped. Make a new code to continue.';
let liveStream=null,liveTimer=0,attempt=0,answerAsk=null;

/* the square the player sees, or the drawn board when the camera is off; never the raw camera picture */
async function openMedia(){
  const c=document.createElement('canvas');c.width=c.height=480;const x=c.getContext('2d');
  const paint=()=>{
    if(cam.stream&&video.videoWidth){const s=side();x.drawImage(video,(video.videoWidth-s)/2,(video.videoHeight-s)/2,s,s,0,0,480,480)}
    else{x.fillStyle='#16100f';x.fillRect(0,0,480,480);x.drawImage($('board'),0,0,480,480)}
  };
  paint();clearInterval(liveTimer);   // stopped by liveStop, even while the microphone is being asked
  liveTimer=setInterval(paint,66);
  const stream=c.captureStream(15);
  try{(await navigator.mediaDevices.getUserMedia({audio:true})).getAudioTracks().forEach(t=>stream.addTrack(t))}catch(e){}
  return stream;
}
function liveStop(){
  clearInterval(liveTimer);liveStream&&liveStream.getTracks().forEach(t=>t.stop());liveStream=null;
  $('them').srcObject=null;$('themBox').hidden=true;$('inviteBtn').hidden=false;
  for(const id of['undo','miss','next'])$(id).disabled=false;
}
function showCall(call){
  const v=$('them');v.srcObject=call.remote;$('themBox').hidden=false;$('inviteBtn').hidden=true;$('hear').hidden=true;
  $('mute').textContent='Mute';$('invite').hidden=true;note('Live call connected.');
  v.play().catch(()=>{$('hear').hidden=false});
}

/* creator: holds the score, and takes the guest's actions only on the guest's turn */
function fromGuest(a){
  if(!link||!link.live||!game||!a)return;
  const s=replay(game),allowed=Call.may(a.type,1,s,!!game.turns.length&&!s.over);
  const waiting=link.wait==='guest';
  // their board is empty again, whoever is throwing now
  if(a.type==='removed'&&waiting){link.wait='';publish()}
  if(!allowed)return;
  editing=-1;remoteAct=true;const held=cam.wait;   // the guest's actions never change the creator's own wait
  try{a.type==='removed'?pulled(waiting):receive(a,'guest')}finally{remoteAct=false;cam.wait=held}
}
function hostGame(call,name,pid){
  const old=store.get('oche-game'),owner={pid:account.pid,nickname:account.nickname};
  link={role:'host',live:call,stops:[],wait:''};
  call.onclose=()=>{if(link&&link.live===call){leave();note(dropped)}};
  const again=!!old&&old.live&&!old.ended&&old.opp===pid&&GAMES[old.id]&&old.owner&&old.owner.pid===owner.pid&&!replay(old).winner;
  if(again){game=old;game.names[1]=name}
  else{const o={};document.querySelectorAll('#opts select').forEach(s=>o[s.dataset.k]=s.value);
    game={id:choice,o,names:[owner.nickname,name],photos:[],pids:[null,null],me:0,owner,turns:[],rid:uid(),live:true,opp:pid}}
  editing=-1;cam.wait=false;showCall(call);enter();show(false);
  if(again)note('Continuing your game with '+name+'.');
  call.onmessage=m=>{if(m.t==='hello')publish();else if(m.t==='act')fromGuest(m.a)};
}
function guestGame(call){
  link={role:'guest',live:call,stops:[]};
  call.onclose=()=>{if(link&&link.live===call){leave();camStop();game=store.get('oche-game');$('resume').hidden=!game;showScreen('live');liveSay(dropped)}};
  let first=true;
  call.onmessage=m=>{
    if(m.t!=='state'||!link||link.live!==call)return;
    let g;try{g=JSON.parse(m.json)}catch(e){return}
    if(!GAMES[g.id])return;
    // this device's own player is number 1, and saves only their own result
    game={...g,photos:[],owner:{pid:account.pid,nickname:account.nickname},me:1,pids:[null,null]};
    cam.wait=m.wait==='guest';
    if(editing>=0&&!mine('fix'))editing=-1;
    if(first){first=false;editing=-1;showCall(call);enter();show(false)}else render();
  };
  call.send({t:'hello'});
}

async function consent(){
  if(account.ageGroup!=='youth'||account.liveOk)return true;
  if(!$('liveOk').checked){liveSay(LIVE_SAYS.parent);return false}
  const out=await post('liveOk',{value:true});if(!out.ok){liveSay(LIVE_SAYS.auth);return false}
  account.liveOk=true;store.set('oche-account',account);$('liveOkRow').hidden=true;return true;
}
function liveReset(){
  attempt++;if(answerAsk)answerAsk(false);
  $('liveAllow').hidden=true;$('liveShare').textContent='';$('liveCreate').disabled=$('liveAsk').disabled=false;
}
async function startCall(code){
  if(!account||!token)return liveSay(LIVE_SAYS.auth);
  $('liveCreate').disabled=$('liveAsk').disabled=true;const mine=++attempt;let guestName='',guestPid='';
  try{
    if(!await consent()||mine!==attempt)return;
    leave();liveSay('Allow the microphone if asked…');
    const stream=await openMedia();
    if(mine!==attempt)return stream.getTracks().forEach(t=>t.stop());
    liveStream=stream;
    const io={post,stream,peer:()=>new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]}),
      sleep:ms=>new Promise(r=>setTimeout(r,ms)),cancelled:()=>mine!==attempt,
      onCode:c=>{if(mine!==attempt)return;liveSay('Waiting for the other player…');
        $('liveShare').textContent='Code: '+c+'\nLink: '+location.origin+location.pathname+'#live-'+c},
      approve:(name,pid)=>new Promise(r=>{guestName=name;guestPid=pid;$('liveWho').textContent=name+' wants to join.';$('liveAllow').hidden=false;
        answerAsk=yes=>{answerAsk=null;$('liveAllow').hidden=true;if(yes)liveSay('Connecting…');r(yes)}})};
    liveSay(code?'Waiting to be let in…':'Making a code…');
    const call=await(code?Call.guest(code,io):Call.host(io));
    if(mine!==attempt)return call.close();
    liveSay('');$('liveShare').textContent='';
    if(code)guestGame(call);else hostGame(call,guestName,guestPid);
  }catch(e){
    if(mine!==attempt)return;
    liveStop();
    liveSay(!code&&e.message==='nocall'?'The other player left. Make a new code.':e.message==='timeout'?(code?'The creator did not let you in.':'Nobody joined in time. Make a new code.'):LIVE_SAYS[e.message]||LIVE_SAYS.noconnect);
  }finally{if(mine===attempt)$('liveCreate').disabled=$('liveAsk').disabled=false}
}

$('liveBtn').onclick=()=>{liveReset();liveSay('');$('liveOk').checked=false;$('liveOkRow').hidden=!(account&&account.ageGroup==='youth'&&!account.liveOk);
  $('liveGame').textContent='Create plays '+GAMES[choice].name+'. Change the game on the menu.';showScreen('live')};
$('liveBack').onclick=()=>{liveReset();if(!link)liveStop();showScreen('setup')};
$('liveCreate').onclick=()=>startCall('');
$('liveAsk').onclick=()=>{const code=$('liveCode').value.trim().toUpperCase();
  /^[A-Z0-9]{6}$/.test(code)?startCall(code):liveSay('Enter the 6-character code from the other player.')};
$('liveYes').onclick=()=>answerAsk&&answerAsk(true);
$('liveNo').onclick=()=>answerAsk&&answerAsk(false);
$('mute').onclick=()=>{const t=liveStream&&liveStream.getAudioTracks()[0];if(!t)return note('Your microphone is off.');
  t.enabled=!t.enabled;$('mute').textContent=t.enabled?'Mute':'Unmute'};
$('hear').onclick=()=>$('them').play().then(()=>{$('hear').hidden=true},()=>{});
$('endCall').onclick=()=>$('quit').onclick();
function liveFromLink(){
  const m=/^#live-([A-Za-z0-9]{6})$/.exec(location.hash);if(!m)return;
  $('liveCode').value=m[1].toUpperCase();$('liveHint').textContent='You have a live call code. Sign in, then tap Play live.';
}
addEventListener('hashchange',liveFromLink);liveFromLink();
