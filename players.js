'use strict';
/* screens around the game: saved stats, training and coach, sign-in, hosts, updates */
const APP_VERSION='1.4.0';
const uid=()=>crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2,10);
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
const records=()=>store.get('oche-sessions')||[];
const queued=()=>store.get('oche-queue')||[];
const config=window.CONFIG||{};
const canSignIn=!!(config.CLIENT_ID&&config.API_URL)&&/(\.github\.io|^ghdarts\.marksph\.art|^localhost|^127\.0\.0\.1)$/.test(location.hostname);
let account=store.get('oche-account');
/* the server's key for this device: it outlasts closing the app, Google's token does not */
let token=(account&&store.get('oche-key'))||'',tokenPid=token?account.pid:'';
const isKey=()=>token.startsWith('k.');
const openId=()=>$('play').hidden?undefined:drill?drill.id:game&&game.rid;
const showScreen=id=>{for(const s of['setup','play','progress','register','live'])$(s).hidden=s!==id;scrollTo(0,0)};

/* ---------- saving ---------- */
/* by: the account signed in when play started. pid: whose result it is. A guest has no pid and stays on this device. */
function save(rec,pid,by){
  if(!pid||!by)return store.set('oche-sessions',Stats.upsert(records(),rec));
  const mine=pid===by;
  if(mine&&account&&account.pid===by)store.set('oche-sessions',Stats.upsert(records(),{...rec,owner:by}));
  const item={record:rec,by,...(mine?{}:{for:pid})},key=q=>q.record.id+'|'+(q.for||'');
  store.set('oche-queue',queued().filter(q=>key(q)!==key(item)).concat(item));
}
function forget(id){
  if(records().some(r=>r.id===id))store.set('oche-sessions',Stats.remove(records(),id));
  if(queued().some(q=>q.record.id===id))store.set('oche-queue',queued().filter(q=>q.record.id!==id));
}
function recordGame(s){
  if(game.id!=='x01')return;
  if(!s.winner)return forget(game.rid);
  const turns=[];replay(game,t=>turns.push(t));
  const owner=game.owner||null;
  if(!game.at){game.at=new Date().toISOString();if(!guest())store.set('oche-game',game)}
  game.names.forEach((name,i)=>{
    if(game.live&&i!==game.me)return;   // the other device saves its own player
    if(game.bot&&i===game.bot.i)return;
    const me=owner&&i===game.me,pid=me?owner.pid:(game.pids||[])[i]||null;
    const rec=Stats.summarize(turns.filter(t=>t.p===i),{id:game.rid,at:game.at,type:'x01',solo:game.names.length-(game.bot?1:0)===1,
      name:me?owner.nickname:name,start:+game.o.start});
    save(rec,pid,owner&&owner.pid);
  });
  sync(game.rid);
}

/* ---------- server ---------- */
async function post(action,data){
  if(!token)return{ok:false,error:'auth'};
  const sent=token;
  const res=await fetch(config.API_URL,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({token,action,data}),keepalive:action==='signOut'});
  const out=await res.json();if(out.error==='auth'&&token===sent){token=tokenPid='';if(store.get('oche-key')===sent)store.set('oche-key',null);accountLine()}   // another tab may have saved a newer key
  return out;
}
let syncing=Promise.resolve();
function sync(hold){
  const run=async()=>{
    if(!account||!token||tokenPid!==account.pid)return;
    const sent=queued().filter(q=>q.by===account.pid),left=await Sync.flush(sent,post,hold);
    const done=sent.filter(q=>!left.includes(q)).map(q=>JSON.stringify(q));
    store.set('oche-queue',queued().filter(q=>!done.includes(JSON.stringify(q))));
    accountLine();
  };
  // one upload at a time; a later call still runs, with its own held game
  return syncing=syncing.then(run).catch(()=>{});
}
addEventListener('online',()=>sync(openId()));

/* ---------- sign-in ---------- */
const say=t=>{$('accountMsg').textContent=t};
function accountLine(){
  if(!canSignIn)return;
  const waiting=account?queued().filter(q=>q.by===account.pid).length:0;
  $('signOut').hidden=!account;$('gsi').hidden=!!token;$('liveBtn').hidden=!(account&&token);
  say(!account?'Not needed to play. It saves your progress on any device.'
    :'Signed in as '+account.nickname+(account.host?' (host)':'')+(!token?'. Sign in again to save online.':waiting?'. '+waiting+' waiting to upload.':'.'));
  $('meRow').hidden=!account;fillMe();
  $('rosterRow').hidden=!(account&&account.host);fillRoster();
}
function signedIn(player,host){
  tokenPid=player.pid;account={pid:player.pid,nickname:player.nickname,hostsCanAdd:player.hostsCanAdd,ageGroup:player.ageGroup,liveOk:player.liveOk,host};store.set('oche-account',account);accountLine();
}
async function afterSignIn(){
  say('Signing in…');
  const sent=token;   // a reply for someone who has since signed out or switched is ignored
  try{
    const me=await post('me');if(token!==sent)return;if(!me.ok)throw new Error(me.error);
    if(account&&(!me.player||me.player.pid!==account.pid))dropAccount();
    if(!me.player){showScreen('register');return say('')}
    signedIn(me.player,me.host);await pull();
  }catch(e){say('Sign-in did not finish. Check your internet and try again.')}
}
async function keep(){
  if(isKey())return;
  const sent=token;
  try{const out=await post('keep');if(out.ok&&token===sent){token=out.key;store.set('oche-key',token)}}catch(e){}   // an old server has no keys
}
async function resume(){
  const sent=token;
  try{const me=await post('me');if(!me.ok||!me.player||token!==sent)return;
    if(account&&me.player.pid!==account.pid){dropAccount();store.set('oche-key',sent)}   // the key says who this is
    signedIn(me.player,me.host);await pull()}
  catch(e){accountLine()}   // offline: still signed in, results wait
}
async function pull(){
  await keep();
  if(!account)return;   // signed out while waiting
  const sent=token;
  offerDeviceStats();
  const out=await post('load');if(token!==sent)return;
  if(out.ok)store.set('oche-sessions',Sync.merge(records(),out.records.map(r=>({...r,owner:account.pid}))));
  await sync(openId());if(token!==sent)return;
  if(account.host){const p=await post('players');if(token!==sent)return;if(p.ok)store.set('oche-roster',p.players)}
  accountLine();
}
/* once per account and device: move stats recorded before sign-in into the account */
function offerDeviceStats(){
  const asked=store.get('oche-asked')||[];if(asked.includes(account.pid))return;
  const first=$('n0').value.trim(),mine=records().filter(r=>!r.owner&&r.name===first);
  store.set('oche-asked',asked.concat(account.pid));
  if(!mine.length||!confirm('Add the '+mine.length+' saved results for "'+first+'" on this device to your account?'))return;
  store.set('oche-sessions',records().filter(r=>r.owner||r.name!==first));
  mine.forEach(r=>save({...r,name:account.nickname},account.pid,account.pid));
}
/* a shared device keeps nothing of the account but what still has to be uploaded */
function dropAccount(){
  store.set('oche-sessions',records().filter(r=>r.owner!==account.pid));store.set('oche-roster',null);
  account=null;store.set('oche-account',null);store.set('oche-key',null);
  for(const r of $('names').children)delete r.dataset.pid;
}
function signOut(){
  if(isKey())post('signOut').catch(()=>{});   // sent before the key is forgotten
  if(account)dropAccount();token=tokenPid='';
  window.google&&google.accounts.id.disableAutoSelect();accountLine();
}
$('signOut').onclick=signOut;
$('regAge').onchange=()=>{$('parentRow').hidden=$('regAge').value!=='youth'};
$('regCancel').onclick=()=>{token=tokenPid='';showScreen('setup');accountLine()};
$('regSave').onclick=async()=>{
  const nickname=$('regName').value.trim(),ageGroup=$('regAge').value,parentOk=$('regParent').checked;
  const err=t=>{$('regMsg').textContent=t};
  if(!nickname)return err('Type a nickname.');
  if(!ageGroup)return err('Choose your age group.');
  if(ageGroup==='youth'&&!parentOk)return err('A parent or guardian needs to agree before you can save stats.');
  $('regSave').disabled=true;err('Saving…');
  const sent=token;
  try{
    const out=await post('register',{nickname,ageGroup,parentOk,hostsCanAdd:$('regHosts').checked});if(token!==sent){$('regSave').disabled=false;return err(out.error==='auth'?'Sign in again.':'')}if(!out.ok)throw new Error(out.error);
    err('');signedIn(out.player,out.host);showScreen('setup');await pull();
  }catch(e){err('That did not save. Check your internet and try again.')}
  $('regSave').disabled=false;
};
/* ---------- which name is me, and registered players added by a host ---------- */
const nameBoxes=()=>[...$('names').children].map(r=>r.querySelector('.grow'));
function fillMe(){
  if(!account)return;
  const sel=$('meSel'),was=sel.value,names=nameBoxes().map((e,i)=>e.value.trim()||('Player '+(i+1)));
  sel.replaceChildren(new Option('None of them','-1'),...names.map((n,i)=>new Option(n,i)));
  const rows=[...$('names').children],match=names.findIndex((n,i)=>!rows[i].dataset.pid&&n.toLowerCase()===account.nickname.toLowerCase());
  sel.value=mePicked&&was<names.length&&!(rows[was]&&rows[was].dataset.pid)?was:String(match);
}
let mePicked=false;
$('meSel').onchange=()=>{mePicked=true};
$('names').addEventListener('input',e=>{const row=e.target.closest('.who');if(row&&e.target.type!=='file')delete row.dataset.pid;fillMe()});
$('addPlayer').addEventListener('click',fillMe);
// playing the computer: drop the untouched second player
$('botLevel').onchange=()=>{const rows=[...$('names').children],last=rows[rows.length-1];
  if($('botLevel').value!==''&&rows.length>1&&!last.photo&&!last.dataset.pid&&last.querySelector('.grow').value==='Player 2'){last.remove();fillMe()}};
const roster=()=>(store.get('oche-roster')||[]).filter(p=>!account||p.pid!==account.pid);
function tag(p){return roster().filter(q=>q.nickname===p.nickname).length>1||p.nickname===account.nickname?p.nickname+' '+p.pid.slice(0,4):p.nickname}
function fillRoster(){
  if(!account||!account.host)return;
  $('rosterSel').replaceChildren(new Option('Add a registered player',''),...roster().map(p=>new Option(tag(p),p.pid)));
}
$('rosterSel').onchange=()=>{
  const p=roster().find(x=>x.pid===$('rosterSel').value);$('rosterSel').value='';
  if(!p||[...$('names').children].some(r=>r.dataset.pid===p.pid))return;
  let row=[...$('names').children].find(r=>!r.dataset.pid&&/^(Player \d+)?$/.test(r.querySelector('.grow').value.trim())&&r!==$('names').children[+$('meSel').value]&&r.querySelector('.grow').value.trim()!==account.nickname);
  if(!row){row=field($('names').children.length);$('names').append(row)}
  row.querySelector('.grow').value=tag(p);row.dataset.pid=p.pid;fillMe();
};

/* ---------- training ---------- */
const BEST_UNIT={t20:'points',doubles:'of 63',checkouts:'of 10'};
const coachName=()=>account?account.nickname:(nameBoxes()[0].value.trim()||'Player 1');
let lastTip='';
function coachSay(t){$('tip').textContent=t;if(speak&&t!==lastTip)sayName(t);lastTip=t}
function drillStart(type){
  camStop();$('miss').disabled=false;drill={type,darts:[],seed:1+Math.floor(Math.random()*1e6),id:uid(),name:coachName(),by:account&&account.pid,at:new Date().toISOString()};editing=-1;cam.wait=false;
  showScreen('play');$('play').classList.add('drilling');show(false);lastTip='';
  const v=$('coachVideo');if(!matchMedia('(prefers-reduced-motion: reduce)').matches)v.play().catch(()=>{});
  coachSay('Take your stance. Throw when you are ready.');drillRender();
}
const drillState=()=>Drills.run(drill.type,drill.darts,drill.seed);
const drillHistory=()=>records().filter(r=>r.name===drill.name&&r.type===drill.type&&r.id!==drill.id);
function drillRender(){
  const s=drillState(),hist=drillHistory(),best=hist.length?Math.max(...hist.map(r=>r.score)):null;
  $('title').textContent=Drills.NAMES[drill.type];
  $('msg').textContent=editing>=0?'Tap the board where dart '+(editing+1)+' really landed':s.done?'Finished: '+s.score+' '+BEST_UNIT[drill.type]:'Aim at '+s.target;
  const left=drill.type==='checkouts'?s.remaining+' finishes left':s.remaining+' darts left';
  $('drillInfo').textContent='Score '+s.score+(best===null?'':'   Best '+best)+(s.done?'':'   '+left);
  const shown=s.turns.length?s.turns[s.turns.length-1].darts:[];
  const slots=[0,1,2].map(i=>{const b=el('button',shown[i]?label(shown[i]):'–',editing===i?'on':'');b.disabled=!shown[i];b.title='Correct this dart';
    b.onclick=()=>{editing=editing===i?-1:i;show(false);drillRender()};return b});
  $('darts').replaceChildren(...slots,el('div',String(shown.reduce((a,d)=>a+val(d),0)),'sum'));
  drawBoard(shown);
  $('again').hidden=!s.done;
  if(!s.done){forget(drill.id);return}
  const rec=Drills.record(drill.type,s,drill.darts,{id:drill.id,name:drill.name,at:drill.at});
  save(rec,drill.by,drill.by);coachSay(Coach.tip(rec,hist));sync(drill.id);
}
function drillDart(d,fromCam){
  const s=drillState();
  if(editing>=0){const start=s.thrown-s.turns[s.turns.length-1].darts.length;
    drill.darts[start+editing]=d;editing=-1;
    // if the correction ends the visit sooner, the darts after that never counted
    for(let k=start+1;k<drill.darts.length;k++)if(!Drills.run(drill.type,drill.darts.slice(0,k),drill.seed).open){drill.darts.length=k;break}
    return drillRender()}
  if(s.done||(fromCam&&cam.wait))return;
  drill.darts=drill.darts.slice(0,s.thrown).concat(d);
  const next=drillState();
  if(!next.open&&cam.armed)cam.wait=true;
  if(!next.open&&!next.done){
    const t=Coach.tip(Drills.record(drill.type,next,drill.darts,{id:drill.id,name:drill.name}),[]);
    if(drill.darts.length>=6&&/landing/.test(t))coachSay(t);
  }
  drillRender();
}
function drillUndo(){editing=-1;cam.wait=false;drill.darts.pop();drillRender()}
/* darts pulled before three were read: the rest of the visit were misses */
function drillPulled(waiting){
  cam.wait=false;if(waiting||!drillState().open)return;
  while(drillState().open)drill.darts.push(dart(0,1));
  drillRender();
}
function drillEnd(){if(!drill)return;drill=null;editing=-1;cam.wait=false;$('play').classList.remove('drilling');$('coachVideo').pause();$('again').hidden=true}
$('again').onclick=()=>drillStart(drill.type);
for(const b of document.querySelectorAll('[data-drill]'))b.onclick=()=>drillStart(b.dataset.drill);

/* ---------- my progress ---------- */
function chart(values){
  const box=$('chart');box.replaceChildren();
  if(values.length<2)return box.append(el('p',values.length?'Average '+values[0]+'. Finish one more game to see the line.':'No results yet. Finish an X01 game to see your average.'));
  const lo=Math.min(...values),hi=Math.max(...values),span=hi-lo||1,x=i=>8+i*(304/(values.length-1)),y=v=>112-(v-lo)/span*96;
  box.innerHTML='<svg viewBox="0 0 320 128" role="img"><polyline fill="none" stroke="var(--brass)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></svg>';
  box.firstChild.setAttribute('aria-label','Three dart average over the last '+values.length+' games, from '+values[0]+' to '+values[values.length-1]);
  box.querySelector('polyline').setAttribute('points',values.map((v,i)=>x(i)+','+y(v)).join(' '));
  box.append(el('p','Latest '+values[values.length-1]+'. Lowest '+lo+', highest '+hi+'.'));
}
function progress(){
  const all=records(),names=[...new Set(all.map(r=>r.name))].sort(),sel=$('progName');
  const was=sel.value||(account?account.nickname:coachName());
  sel.replaceChildren(...(names.length?names:[was]).map(n=>new Option(n,n)));
  sel.value=names.includes(was)?was:sel.options[0].value;
  const name=sel.value,mine=all.filter(r=>r.name===name);
  chart(Stats.series(all,name,$('progShared').checked));
  $('bests').replaceChildren(...Object.entries(Drills.NAMES).map(([type,title])=>{
    const s=mine.filter(r=>r.type===type).map(r=>r.score);return el('li',title+': '+(s.length?Math.max(...s)+' '+BEST_UNIT[type]:'not tried yet'))}));
  $('recent').replaceChildren(...mine.slice(-8).reverse().map(r=>el('li',new Date(r.at).toLocaleDateString()+'  '+
    (r.type==='x01'?(r.start||'X01')+(r.solo?'':' shared')+', average '+r.avg:Drills.NAMES[r.type]+', '+r.score+' '+BEST_UNIT[r.type]))));
  $('onlineInfo').hidden=!account;
  if(account){$('pid').textContent=account.pid;$('hostsOk').checked=!!account.hostsCanAdd}
  $('wipe').disabled=!account&&!mine.length;
}
$('myProgress').onclick=()=>{showScreen('progress');progress()};
$('progBack').onclick=()=>showScreen('setup');
$('progName').onchange=$('progShared').onchange=progress;
$('hostsOk').onchange=async()=>{
  const value=$('hostsOk').checked;
  try{const out=await post('setHostsCanAdd',{value});if(!out.ok)throw 0;account.hostsCanAdd=value;store.set('oche-account',account)}
  catch(e){$('hostsOk').checked=!value;$('progMsg').textContent='Sign in again to change this.'}
};
$('wipe').onclick=async()=>{
  const name=$('progName').value;
  if(!confirm(account?'Delete your player and all your saved results, online and on this device? This cannot be undone.':'Delete the results saved for "'+name+'" on this device? This cannot be undone.'))return;
  if(account){
    try{const out=await post('delete',{by:account.pid});if(!out.ok)throw 0}catch(e){$('progMsg').textContent='Nothing was deleted. Sign in again and check your internet.';return}
    const me=account;store.set('oche-queue',queued().filter(q=>q.by!==me.pid));
    store.set('oche-sessions',records().filter(r=>r.name!==me.nickname));signOut();
  }else store.set('oche-sessions',records().filter(r=>r.name!==name));
  $('progMsg').textContent='Deleted.';progress();
};

/* ---------- updates: uploading new files to GitHub is the update ---------- */
$('update').onclick=async()=>{
  const out=$('updateMsg');out.textContent='Checking…';
  try{
    const v=(await(await fetch('version.json?t='+Date.now(),{cache:'no-store'})).json()).version;
    if(!/^\d+\.\d+\.\d+$/.test(v))throw 0;
    const newer=v.localeCompare(APP_VERSION,undefined,{numeric:true})>0;
    out.textContent=newer?'Version '+v+' is ready. Loading it…':'You have the latest version, '+APP_VERSION+'.';
    if(newer){await Promise.all(['','index.html','players.js','stats.js','drills.js','coach.js','sync.js','config.js','detect.js','call.js','live.js','bot.js','calib.js'].map(f=>fetch(f||'./',{cache:'reload'}).catch(()=>{})));location.reload()}
  }catch(e){out.textContent='Could not check. Try again when you are online.'}
};

/* last, because it uses everything above */
if(canSignIn){
  $('account').hidden=false;accountLine();
  const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';
  s.onload=()=>{
    google.accounts.id.initialize({client_id:config.CLIENT_ID,auto_select:true,callback:r=>{token=r.credential;afterSignIn()}});
    google.accounts.id.renderButton($('gsi'),{theme:'outline',size:'large',text:'signin_with'});
    if(account&&!token)google.accounts.id.prompt();
  };
  document.head.append(s);
  if(token)resume();else store.set('oche-key',null);
}
