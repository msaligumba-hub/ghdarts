/* A simulated player: aim where a person would, then scatter each dart around that point. */
(function(root){
const LEVELS=[['Beginner',55],['Casual',38],['Club',25],['Strong',16],['Pro',9]];   // scatter in mm
const ORDER=[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5],NUMS=[20,19,18,17,16,15,25];
const d=(n,m)=>({n,m});

function aim(id,s,p,left,checkout,halve){
  if(id==='x01'){
    if(!p.inn)return d(20,2);
    const c=checkout(p.score,left,s.o.out);if(c)return c[0];
    if(p.score<62)return d(p.score>32&&p.score-32<=20?p.score-32:1,1);
    return d(20,3);
  }
  if(id==='cricket'){
    const n=NUMS.find(k=>p.marks[k]<3)||(s.o.mode!=='no points'&&NUMS.find(k=>s.p.some(q=>q.marks[k]<3)))||20;
    return d(n,n===25?2:3);
  }
  if(id==='clock')return d(p.score===21?25:p.score,1);
  if(id==='shanghai'||id==='baseball')return d(s.round,3);
  if(id==='halve'){const t=halve[s.round-1];return t==='Any double'?d(16,2):t==='Any triple'?d(20,3):t==='Bull'?d(25,2):d(+t,3)}
  if(id==='bobs')return s.round===21?d(25,2):d(s.round,2);
  if(id==='killer'){if(!p.killer)return d(p.num,2);const v=s.p.find(q=>q!==p&&!q.out);return d((v||p).num,2)}
  return d(20,3);
}
/* millimetres from the bull, y down */
function point({n,m}){
  if(n===25)return[0,0];
  const a=ORDER.indexOf(n)*18*Math.PI/180,r=m===3?103:m===2?166:134;
  return[r*Math.sin(a),-r*Math.cos(a)];
}
function scatter([x,y],sigma,rand=Math.random){
  const r=sigma*Math.sqrt(-2*Math.log(1-rand()*.999999)),a=2*Math.PI*rand();
  return[x+r*Math.cos(a),y+r*Math.sin(a)];
}
const api={LEVELS,aim,point,scatter};
root.Bot=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
