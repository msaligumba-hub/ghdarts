/* Finds the dartboard in a picture from its red and green rings, so nobody has to tap it in.
   find() returns the four line-up points as fractions of the picture, or null. Assumes 20 is at the top. */
(function(root){
const MARKS=[9,99,189,279].map(a=>[170*Math.sin(a*Math.PI/180),-170*Math.cos(a*Math.PI/180)]);
function solve(A,b){const n=b.length;for(let i=0;i<n;i++){let m=i;for(let r=i+1;r<n;r++)if(Math.abs(A[r][i])>Math.abs(A[m][i]))m=r;[A[i],A[m]]=[A[m],A[i]];[b[i],b[m]]=[b[m],b[i]];
  if(Math.abs(A[i][i])<1e-12)return null;for(let r=0;r<n;r++)if(r!==i){const f=A[r][i]/A[i][i];for(let c=i;c<n;c++)A[r][c]-=f*A[i][c];b[r]-=f*b[i]}}return b.map((v,i)=>v/A[i][i])}
/* least squares over many point pairs; coordinates scaled to keep the numbers steady */
function fit(from,to){const big=p=>Math.max(...p.map(q=>Math.max(Math.abs(q[0]),Math.abs(q[1]))))||1,s=big(from),t=big(to);
  const h=fit1(from.map(p=>[p[0]/s,p[1]/s]),to.map(p=>[p[0]/t,p[1]/t]));return h&&[h[0]*t/s,h[1]*t/s,h[2]*t,h[3]*t/s,h[4]*t/s,h[5]*t,h[6]/s,h[7]/s]}
/* refit without the points that disagree most */
function robust(from,to){let h=fit(from,to);for(const cut of[3,2.5]){const e=from.map(([x,y],i)=>{const[u,v]=warp(h,x,y);return Math.hypot(u-to[i][0],v-to[i][1])}),med=[...e].sort((a,b)=>a-b)[e.length>>1],
    keep=e.map((v,i)=>v<=Math.max(1.5,med*cut)?i:-1).filter(i=>i>=0);if(keep.length<12)break;h=fit(keep.map(i=>from[i]),keep.map(i=>to[i]))}return h}
function fit1(from,to){const N=Array.from({length:8},()=>Array(8).fill(0)),b=Array(8).fill(0);
  from.forEach(([x,y],i)=>{const[u,v]=to[i];for(const[row,t]of[[[x,y,1,0,0,0,-u*x,-u*y],u],[[0,0,0,x,y,1,-v*x,-v*y],v]])for(let r=0;r<8;r++){b[r]+=row[r]*t;for(let c=0;c<8;c++)N[r][c]+=row[r]*row[c]}});
  return solve(N,b)}
const warp=(h,x,y)=>{const w=h[6]*x+h[7]*y+1;return[(h[0]*x+h[1]*y+h[2])/w,(h[3]*x+h[4]*y+h[5])/w]};

function read(rgba,W,H){
  const cls=new Uint8Array(W*H);           // 1 red, 2 green
  for(let i=0;i<W*H;i++){const r=rgba[i*4],g=rgba[i*4+1],b=rgba[i*4+2];
    if(r>35&&r-g>22&&r>1.6*g&&r>1.5*b)cls[i]=1;else if(g>30&&g-r>18&&g>1.25*r&&g>1.02*b)cls[i]=2}
  const at=(x,y)=>x>=0&&y>=0&&x<W-.5&&y<H-.5?cls[Math.round(y)*W+Math.round(x)]:0;
  let cx=0,cy=0,n=0;for(let i=0;i<W*H;i++)if(cls[i]){cx+=i%W;cy+=i/W|0;n++}
  if(n<W*H*.003)return null;cx/=n;cy/=n;
  // outermost coloured run on each ray = double ring
  const ring=()=>{const pts=[];for(let k=0;k<360;k++){const a=k*Math.PI/180,s=Math.sin(a),c=-Math.cos(a);let end=0,run=0;
    for(let r=W*.6;r>20;r--){if(at(cx+s*r,cy+c*r)){if(!run)end=r;run++}else{if(run>=4)break;run=0}}
    if(run>=4)pts.push([cx+s*end,cy+c*end,k])}return pts};
  let pts=ring();if(pts.length<180)return null;
  // first guess: conic through the outer edge, trimmed of outliers, gives a better centre
  let el;for(let pass=0;pass<3;pass++){
    const N=Array.from({length:5},()=>Array(5).fill(0)),b=Array(5).fill(0);
    for(const[px,py]of pts){const x=(px-cx)/W,y=(py-cy)/W,row=[x*x,x*y,y*y,x,y];for(let r=0;r<5;r++){b[r]+=row[r];for(let c=0;c<5;c++)N[r][c]+=row[r]*row[c]}}
    el=solve(N,b);const err=p=>{const x=(p[0]-cx)/W,y=(p[1]-cy)/W;return Math.abs(el[0]*x*x+el[1]*x*y+el[2]*y*y+el[3]*x+el[4]*y-1)};
    const cut=[...pts].map(err).sort((a,b)=>a-b)[Math.floor(pts.length*.8)]*2;pts=pts.filter(p=>err(p)<=cut)}
  const[A,B,C,D,E]=el,det=4*A*C-B*B,ox=cx,oy=cy;cx+=(B*E-2*C*D)/det*W;cy+=(B*D-2*A*E)/det*W;
  // colour changes round the double ring = the wires between numbers
  pts=ring();const col=pts.map(([x,y,k])=>{const a=k*Math.PI/180;return[at(x-Math.sin(a)*3,y+Math.cos(a)*3),x,y,k]});
  const edges=[];for(let i=0;i<col.length;i++){const p=col[i],q=col[(i+1)%col.length];if(p[0]&&q[0]&&p[0]!==q[0]&&(q[3]-p[3]+360)%360<=6)edges.push([(p[1]+q[1])/2,(p[2]+q[2])/2,q[0]])}
  if(edges.length!==20)return null;
  // a ray that missed the double ring stops at an inner one: put every wire back on the outline
  for(const e of edges){const l=Math.hypot(e[0]-cx,e[1]-cy),ux=(e[0]-cx)/l,uy=(e[1]-cy)/l,x=(cx-ox)/W,y=(cy-oy)/W,
      a=A*ux*ux+B*ux*uy+C*uy*uy,b=2*A*x*ux+B*(x*uy+y*ux)+2*C*y*uy+D*ux+E*uy,c=A*x*x+B*x*y+C*y*y+D*x+E*y-1,t=(-b+Math.sqrt(b*b-4*a*c))/(2*a)*W;
    e[0]=cx+ux*t;e[1]=cy+uy*t}
  // lines joining opposite wires cross at the bull, which the ellipse centre misses in a side view
  let sa=0,sb=0,sc=0,tx=0,ty=0;for(let i=0;i<10;i++){const p=edges[i],q=edges[i+10],l=Math.hypot(q[0]-p[0],q[1]-p[1]),nx=(q[1]-p[1])/l,ny=(p[0]-q[0])/l,d=nx*p[0]+ny*p[1];
    sa+=nx*nx;sb+=nx*ny;sc+=ny*ny;tx+=nx*d;ty+=ny*d}
  const ux=(sc*tx-sb*ty)/(sa*sc-sb*sb),uy=(sa*ty-sb*tx)/(sa*sc-sb*sb);
  // 20 is the red bed at the top; its left wire is at -9 degrees
  let s0=-1,best=1e9;edges.forEach((e,i)=>{const f=edges[(i+1)%20];if(e[2]!==1)return;const mx=(e[0]+f[0])/2,my=(e[1]+f[1])/2,ang=Math.abs(Math.atan2(mx-ux,uy-my));if(ang<best){best=ang;s0=i}});
  const mm=(r,deg)=>[r*Math.sin(deg*Math.PI/180),-r*Math.cos(deg*Math.PI/180)];
  let from=[],to=[];for(let i=0;i<20;i++){const e=edges[(s0+i)%20];from.push([e[0]/W,e[1]/W]);to.push(mm(170,i*18-9))}
  const R=pts.reduce((t,p)=>t+Math.hypot(p[0]-cx,p[1]-cy),0)/pts.length;
  let bx=0,by=0,bn=0;for(let y=Math.max(0,cy-.15*R|0);y<Math.min(H,cy+.15*R);y++)for(let x=Math.max(0,cx-.15*R|0);x<Math.min(W,cx+.15*R);x++)if(cls[y*W+x]){bx+=x;by+=y;bn++}
  const bull=bn>8?[bx/bn/W,by/bn/W]:null;if(bull)for(let i=0;i<5;i++){from.push(bull);to.push([0,0])}
  let h=fit(from,to);
  // refine: search along true board angles for every ring edge and wire, then refit
  for(let pass=0;pass<4;pass++){
    const inv=fit(to,from),img=([x,y])=>{const[u,v]=warp(inv,x,y);return[u*W,v*W]};from=bull?[bull,bull,bull,bull]:[];to=bull?[[0,0],[0,0],[0,0],[0,0]]:[];
    for(let i=0;i<20;i++)for(const[r0,dir]of[[170,1],[162,-1],[107,1],[99,-1]]){      // radial ring edges
      for(const off of[-4,0,4]){const deg=i*18+off;let last=null;
        for(let d=-9;d<=9;d+=.25){const p=img(mm(r0+d*dir,deg)),on=!!at(p[0],p[1]);if(last&&!on){const q=img(mm(r0+(d-.125)*dir,deg));from.push([q[0]/W,q[1]/W]);to.push(mm(r0,deg));break}last=on}}}
    for(let i=0;i<20;i++)for(const r of[166,103]){const a0=i*18-9;let last=0,la=0;          // wires
      for(let d=-6;d<=6;d+=.25){const p=img(mm(r,a0+d)),c=at(p[0],p[1]);if(c){if(last&&c!==last){const m=(la+d)/2,q=img(mm(r,a0+m));from.push([q[0]/W,q[1]/W]);to.push(mm(r,a0));break}last=c;la=d}}}
    if(from.length<60)return null;
    h=robust(from,to)}
  const inv=fit(to,from),img=(x,y)=>{const[u,v]=warp(inv,x,y);return[u*W,v*W]};
  let good=0,all=0;for(let i=0;i<20;i++)for(const r of[166,103])for(const off of[-6,0,6]){const p=img(...mm(r,i*18+off));all++;if(at(p[0],p[1])===(i%2?2:1))good++}
  // believe it only if the colours are where a board has them
  return good/all<.9?null:MARKS.map(m=>warp(inv,...m));
}
/* a picture too odd to fit counts as no board */
function find(rgba,W,H){try{const p=read(rgba,W,H);return p&&p.every(q=>q.every(isFinite))?p:null}catch(e){return null}}
const same=(a,b,tol=.004)=>a.length===b.length&&a.every((p,i)=>Math.hypot(p[0]-b[i][0],p[1]-b[i][1])<=tol);
const api={find,same};
root.Calib=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
