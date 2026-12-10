/* ================= ШАХИ-БУРЯ: WEATHER FX (canvas) =================
   Every weather event is drawn on a full-screen canvas on top of the page: a real particle tornado,
   a hand-drawn crow with flapping wings, fractal lightning, a flying saucer, a meteor…
   The new position is committed to the real board (commit()) at the exact moment the pieces land,
   so nothing ever jumps afterwards.  window.STORM_FX.play(k, X, commit) -> Promise */
(function(){
'use strict';
const LOWF=(window.matchMedia&&matchMedia('(pointer:coarse)').matches)||innerWidth<760||(navigator.hardwareConcurrency||8)<=4;
const Q=n=>Math.max(1,Math.round(n*(LOWF?.45:1)));
const TAU=Math.PI*2,rand=(a,b)=>a+Math.random()*(b-a),clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),lerp=(a,b,k)=>a+(b-a)*k;
const ease=k=>k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2,easeO=k=>1-Math.pow(1-k,3),easeI=k=>k*k*k;
const seg=(t,a,b)=>clamp((t-a)/(b-a));
/* recorded sounds from snd/ (loaded by mate.js) */
let REC_AC=null;const rec=(n,v=.8,r=1)=>{try{return REC_AC&&window.STORM_MATE&&STORM_MATE.sample(REC_AC,n,v,r)}catch(e){return false}};
const sqN8=(f,r)=>'abcdefgh'[f]+(r+1);
function loadImg(src){return new Promise(r=>{if(!src)return r(null);const im=new Image();im.onload=()=>{if(!/^data:image\/svg/.test(src))return r(im);const c=document.createElement('canvas');c.width=c.height=224;c.getContext('2d').drawImage(im,0,0,224,224);r(c)};im.onerror=()=>r(null);im.src=src})}

/* ---------- drawing helpers ---------- */
function drawPiece(x,img,cx,cy,s,{rot=0,a=1,dark=0,glow=null,sx=1}={}){if(!img)return;x.save();x.globalAlpha=a;x.translate(cx,cy);x.rotate(rot);x.scale(sx,1);if(glow){x.shadowColor=glow;x.shadowBlur=s*.35}
  if(dark&&'filter' in x)x.filter=`brightness(${1-dark})`;x.drawImage(img,-s/2,-s/2,s,s);x.restore()}
function softBlob(x,cx,cy,r,col,a){const g=x.createRadialGradient(cx,cy,0,cx,cy,r);g.addColorStop(0,col.replace('A',a));g.addColorStop(1,col.replace('A',0));x.fillStyle=g;x.fillRect(cx-r,cy-r,r*2,r*2)}
function boltPath(x0,y0,x1,y1,disp,depth,out){if(depth===0){out.push([x1,y1]);return}const mx=(x0+x1)/2+rand(-disp,disp),my=(y0+y1)/2+rand(-disp*.3,disp*.3);boltPath(x0,y0,mx,my,disp/2,depth-1,out);boltPath(mx,my,x1,y1,disp/2,depth-1,out)}
function makeBolt(x0,y0,x1,y1){const main=[[x0,y0]];boltPath(x0,y0,x1,y1,Math.abs(y1-y0)*.25,7,main);const br=[];for(let i=0;i<3;i++){const j=4+Math.floor(Math.random()*(main.length*.6));const p=main[j];if(!p)continue;const b=[[p[0],p[1]]];boltPath(p[0],p[1],p[0]+rand(-120,120),p[1]+rand(60,180),40,5,b);br.push(b)}return{main,br}}
function strokePath(x,pts,w,col,blur,bc){x.save();x.lineJoin='round';x.lineCap='round';x.strokeStyle=col;x.lineWidth=w;if(blur){x.shadowBlur=blur;x.shadowColor=bc||col}x.beginPath();pts.forEach((p,i)=>i?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1]));x.stroke();x.restore()}
/* a crow drawn from curves: body, head, beak, tail fan, two feathered wings that flap */
function drawCrow(x,cx,cy,s,ph,dir=1,tilt=0,carrying=false){
  x.save();x.translate(cx,cy);x.scale(dir,1);x.rotate(tilt);
  const flap=Math.sin(ph);const blk='#0d0f14',blue='#1f2a44';
  const wing=(far)=>{x.save();x.translate(s*.05,-s*.14);const sc=far?.85:1;x.scale(sc,sc);
    /* wing points backwards (-x) from the shoulder; positive rotation lifts it */
    x.rotate((far?.15:0)+.25+flap*1.05);
    const g=x.createLinearGradient(0,0,-s*1.1,0);g.addColorStop(0,far?'#0b0d12':'#1c2740');g.addColorStop(1,far?'#050608':blk);x.fillStyle=g;
    for(let i=0;i<6;i++){x.save();x.translate(-s*(.62+i*.035),s*(-.05+i*.035));x.rotate((i-2.5)*.13+.08);x.beginPath();x.ellipse(-s*.16,0,s*.3,s*.055,0,0,TAU);x.fill();x.restore()}
    for(let i=0;i<5;i++){x.save();x.translate(-s*(.22+i*.08),s*.08);x.rotate(.35);x.beginPath();x.ellipse(0,0,s*.17,s*.055,0,0,TAU);x.fill();x.restore()}
    x.beginPath();x.ellipse(-s*.32,0,s*.36,s*.12,0,0,TAU);x.fill();
    x.strokeStyle=far?'rgba(80,100,150,.15)':'rgba(120,150,220,.3)';x.lineWidth=s*.012;x.beginPath();x.moveTo(-s*.05,-s*.03);x.quadraticCurveTo(-s*.35,-s*.09,-s*.62,-s*.03);x.stroke();
    x.restore()};
  wing(true);
  /* tail */
  x.fillStyle=blk;x.beginPath();x.moveTo(-s*.45,s*.02);x.lineTo(-s*.95,-s*.05);x.lineTo(-s*.98,s*.12);x.lineTo(-s*.9,s*.2);x.lineTo(-s*.45,s*.14);x.fill();
  /* body */
  const bg=x.createLinearGradient(0,-s*.3,0,s*.3);bg.addColorStop(0,'#2b3a5c');bg.addColorStop(.35,blk);bg.addColorStop(1,'#05060a');x.fillStyle=bg;
  x.beginPath();x.ellipse(0,0,s*.55,s*.26,-.08,0,TAU);x.fill();
  /* head + beak + eye */
  x.beginPath();x.arc(s*.52,-s*.16,s*.2,0,TAU);x.fill();
  x.fillStyle='#2a2a2a';x.beginPath();x.moveTo(s*.66,-s*.22);x.quadraticCurveTo(s*.98,-s*.2,s*1.02,-s*.1);x.lineTo(s*.67,-s*.08);x.fill();
  x.strokeStyle='#555';x.lineWidth=s*.015;x.beginPath();x.moveTo(s*.68,-s*.14);x.lineTo(s*.95,-s*.13);x.stroke();
  x.fillStyle='#e8e0c8';x.beginPath();x.arc(s*.56,-s*.21,s*.045,0,TAU);x.fill();x.fillStyle='#000';x.beginPath();x.arc(s*.57,-s*.21,s*.025,0,TAU);x.fill();
  x.fillStyle='rgba(120,150,220,.35)';x.beginPath();x.ellipse(s*.05,-s*.14,s*.3,s*.05,-.1,0,TAU);x.fill();
  /* legs */
  x.strokeStyle='#1a1a1a';x.lineWidth=s*.04;const ly=carrying?s*.42:s*.3;x.beginPath();x.moveTo(-s*.05,s*.18);x.lineTo(-s*.08,ly);x.moveTo(s*.1,s*.18);x.lineTo(s*.12,ly);x.stroke();
  wing(false);x.restore()}
function drawSaucer(x,cx,cy,s,t){x.save();x.translate(cx,cy);
  const g=x.createRadialGradient(0,s*.05,s*.1,0,0,s);g.addColorStop(0,'#9fffe0');g.addColorStop(1,'rgba(0,255,170,0)');x.fillStyle=g;x.fillRect(-s,-s,s*2,s*2);
  const dome=x.createLinearGradient(0,-s*.5,0,0);dome.addColorStop(0,'rgba(200,255,255,.95)');dome.addColorStop(1,'rgba(60,180,220,.6)');x.fillStyle=dome;x.beginPath();x.ellipse(0,-s*.12,s*.32,s*.3,0,Math.PI,0);x.fill();
  const body=x.createLinearGradient(0,-s*.15,0,s*.18);body.addColorStop(0,'#eef3f7');body.addColorStop(.45,'#9aa6b2');body.addColorStop(1,'#46505c');x.fillStyle=body;x.beginPath();x.ellipse(0,0,s*.75,s*.18,0,0,TAU);x.fill();
  x.fillStyle='#2f3842';x.beginPath();x.ellipse(0,s*.12,s*.35,s*.08,0,0,TAU);x.fill();
  for(let i=0;i<7;i++){const a=i/7*TAU+t*3;const lx=Math.cos(a)*s*.62,ly=Math.sin(a)*s*.08;if(Math.sin(a)<-.2)continue;x.fillStyle=['#ff5252','#ffd740','#69f0ae','#40c4ff'][i%4];x.shadowColor=x.fillStyle;x.shadowBlur=10;x.beginPath();x.arc(lx,ly+s*.02,s*.045,0,TAU);x.fill()}
  x.restore()}

/* ---------- the player ---------- */
async function play(k,X,commit){
  const B=document.getElementById('board');if(!B){commit();return}
  const res=X.res||{ch:[]},H=X.H;REC_AC=H.ac||null;
  const cv=document.createElement('canvas');cv.style.cssText='position:fixed;left:0;top:0;width:100%;height:100%;z-index:950;pointer-events:none';document.body.appendChild(cv);
  const dpr=Math.min(devicePixelRatio||1,LOWF?1.6:2);let x=cv.getContext('2d');
  const fit=()=>{cv.width=innerWidth*dpr;cv.height=innerHeight*dpr;x.setTransform(dpr,0,0,dpr,0,0)};fit();addEventListener('resize',fit);
  const noScroll=e=>{if(e.cancelable)e.preventDefault()};addEventListener('touchmove',noScroll,{passive:false});addEventListener('wheel',noScroll,{passive:false});
  const br=()=>B.getBoundingClientRect();
  const sqEl=sq=>{for(let i=0;i<64;i++)if(X.board.idxToSq(i)===sq)return X.board.sqs[i];return null};
  const C=sq=>{const r=sqEl(sq).getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}};
  const S=()=>br().width/8;
  /* hide the real pieces that this event touches; clones are drawn instead until commit() */
  const hidden=[];const hide=sq=>{const e=sqEl(sq);if(!e)return;const im=e.querySelector('img.pc');if(im){im.style.visibility='hidden';hidden.push(im)}};
  let committed=false;const doCommit=()=>{if(committed)return;committed=true;try{commit()}catch(e){console.warn(e)}};
  const imgs={};for(const c of res.ch){const p=c.p;if(p){const key=p.color+p.type;if(!imgs[key])imgs[key]=await loadImg(PIC(p.color,p.type))}}
  const im=p=>p?imgs[p.color+p.type]:null;
  /* particles */
  const P=[];const add=o=>{if(P.length<(LOWF?900:2200))P.push(Object.assign({x:0,y:0,vx:0,vy:0,g:0,drag:0,life:0,max:1,size:3,col:'#fff',rot:0,vr:0,kind:'dot',add:false},o))};
  const stepP=dt=>{for(let i=P.length-1;i>=0;i--){const p=P[i];p.life+=dt;if(p.life>=p.max){P.splice(i,1);continue}p.vy+=p.g*dt;const d=Math.pow(1-p.drag,dt*60);p.vx*=d;p.vy*=d;p.x+=p.vx*dt;p.y+=p.vy*dt;p.rot+=p.vr*dt}};
  const drawP=(filter)=>{for(const p of P){if(filter&&!filter(p))continue;const k=p.life/p.max,a=(p.a??1)*(k<.1?k/.1:1-Math.max(0,k-.6)/.4);x.save();x.globalAlpha=a;if(p.add)x.globalCompositeOperation='lighter';x.translate(p.x,p.y);x.rotate(p.rot);x.fillStyle=p.col;
      if(p.kind==='dot'){x.beginPath();x.arc(0,0,p.size,0,TAU);x.fill()}
      else if(p.kind==='soft'){const r=p.size*(1+k*(p.grow||1));const gr=x.createRadialGradient(0,0,0,0,0,r);gr.addColorStop(0,p.col);gr.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=gr;x.fillRect(-r,-r,r*2,r*2)}
      else if(p.kind==='leaf'){x.beginPath();x.ellipse(0,0,p.size,p.size*.45,0,0,TAU);x.fill();x.strokeStyle='rgba(0,0,0,.3)';x.lineWidth=1;x.beginPath();x.moveTo(-p.size,0);x.lineTo(p.size,0);x.stroke()}
      else if(p.kind==='rock'){x.beginPath();x.moveTo(-p.size,-p.size*.4);x.lineTo(-p.size*.2,-p.size);x.lineTo(p.size,-p.size*.3);x.lineTo(p.size*.6,p.size*.8);x.lineTo(-p.size*.7,p.size*.6);x.closePath();x.fill()}
      else if(p.kind==='flake'){x.strokeStyle=p.col;x.lineWidth=Math.max(1,p.size*.18);for(let j=0;j<3;j++){x.rotate(Math.PI/3);x.beginPath();x.moveTo(-p.size,0);x.lineTo(p.size,0);x.stroke()}}
      else if(p.kind==='streak'){x.strokeStyle=p.col;x.lineWidth=p.size;x.beginPath();x.moveTo(0,0);x.lineTo(-p.vx*.03,-p.vy*.03);x.stroke()}
      x.restore()}};
  const shakeB=(amp,ms)=>{try{B.animate([0,1,2,3,4,5,6,7].map(i=>({transform:i===7?'none':`translate(${rand(-amp,amp)}px,${rand(-amp,amp)}px) rotate(${rand(-amp,amp)*.08}deg)`})),{duration:ms,easing:'linear'})}catch(e){}};
  const once=(()=>{const s=new Set();return(id,f)=>{if(!s.has(id)){s.add(id);f()}}})();
  /* ---------- per-event scripts: {dur, frame(t,dt)} ---------- */
  let E=null;const sz0=S(),b0=br();
  const moves=res.ch.filter(c=>c.t==='move'),kills=res.ch.filter(c=>c.t==='kill'),adds=res.ch.filter(c=>c.t==='add');
  /* a piece flying along an arc from a to b between t0 and t1, with a spin */
  const arcPiece=(img,a,b,t,t0,t1,h,spin=0,s=S())=>{const k=clamp((t-t0)/(t1-t0));const e=ease(k);drawPiece(x,img,lerp(a.x,b.x,e),lerp(a.y,b.y,e)-Math.sin(k*Math.PI)*h,s,{rot:spin*k})};

  if(k==='tornado'){
    /* The storm comes down in the middle of the board: a rope funnel touches down, widens into a huge
       spinning tornado, and the two rings of pieces ride around it along their squares; pawns blown off the
       board spiral up into the cloud. Then the funnel ropes out and lifts back into the sky. */
    const s=sz0,D=7,TD=1.5,FULL=2.3,MV0=2.5,MV1=4.6,ROPE=5.2,UP=6.1;
    const cx0=b0.left+b0.width/2,gy=b0.top+b0.height/2+s*.15,cloudY=Math.max(s*.35,b0.top-s*1.9),Hh=gy-cloudY;
    const LOWT=LOWF,NS=LOWT?30:52;
    H.SFX.wind&&H.SFX.wind(6);H.noise(6.4,{type:'bandpass',f:180,f2:520,q:.5,g:.3,att:1.4});H.noise(6,{type:'lowpass',f:90,g:.45,att:2});
    /* the board under it */
    const g0=X.board.g,RG=window.STORM_RINGS||{},spin=res.spin||{a:0,b:0};
    const slotsOf=R=>(R||[]).filter(q=>{const p=g0.get(q);return!(p&&p.type==='k')});
    const S1=slotsOf(RG.r1),S2=slotsOf(RG.r2);
    const along=(S,i,n,u)=>{const L=S.length,v=i+n*u,a=Math.floor(v),f=v-a,A=C(S[((a%L)+L)%L]),B=C(S[(((a+1)%L)+L)%L]);return{x:lerp(A.x,B.x,f),y:lerp(A.y,B.y,f)}};
    const riders=moves.map(c=>{const in1=S1.indexOf(c.from)>=0,S=in1?S1:S2,n=in1?spin.a:spin.b;return{c,S,i:S.indexOf(c.from),n:n||1,img:im(c.p),d:rand(0,.25),sp:rand(-1,1)}}).filter(r=>r.i>=0);
    riders.forEach(r=>hide(r.c.from));
    const sucked=kills.map((c,i)=>({c,p:C(c.sq),img:im(c.p),t0:MV0+.2+i*.18,a0:rand(0,TAU)}));sucked.forEach(d=>hide(d.c.sq));
    /* shape of the funnel at the moment t: how far down it reaches, how wide it is */
    const reach=t=>t<TD?0:t<FULL?easeO(seg(t,TD,FULL)):t<ROPE?1:1-easeI(seg(t,ROPE+.35,UP+.2));
    const fat=t=>t<FULL?seg(t,TD+.3,FULL)*.55:t<ROPE?.55+.45*easeO(seg(t,FULL,FULL+.6)):1-easeO(seg(t,ROPE,ROPE+.6))*.88;
    const bend=(h,t)=>s*(.75*Math.sin(h*2.3-t*1.25)*Math.pow(h,.8)+.25*Math.sin(h*7-t*3.1)*h)*(t>ROPE?1+2.2*seg(t,ROPE,UP):1);
    const rad=(h,t)=>{const f=fat(t);return s*((.16+.5*f)+(.35+2.4*f)*Math.pow(h,1.55))*(1+.06*Math.sin(h*13-t*9))};
    const fy=(h,t)=>{const r=reach(t);return lerp(cloudY,gy,1-h)*1+(1-r)*0};
    /* where a point at height h (0 = ground, 1 = cloud) is, if the funnel only reaches down to r */
    const yAt=(h,t)=>{const lo=lerp(cloudY,gy,reach(t));return lerp(lo,cloudY,h)};
    const xAt=(h,t)=>cx0+bend(h,t);
    /* things that orbit the funnel: dust, leaves, stones */
    const orb=[];for(let i=0;i<(LOWT?90:200);i++)orb.push({h:Math.pow(Math.random(),.7),a:rand(0,TAU),w:rand(2.2,4.2),r:rand(.9,1.35),s:rand(1.2,3.6),k:Math.random()<.16?(Math.random()<.5?'leaf':'rock'):'dust',col:['#6d8f2f','#8d6e63','#a1887f','#5d4037'][i%4],sh:rand(.5,1)});
    const clouds=[];for(let i=0;i<(LOWT?12:22);i++){const a=rand(0,TAU);clouds.push({a,r:rand(.4,1)*Math.max(innerWidth,b0.width)*.62,y:rand(-.5,.7)*s,size:s*rand(1.6,3.2),c:rand(26,58)|0,sp:rand(.08,.2)})}
    const rain=[];for(let i=0;i<(LOWT?70:150);i++)rain.push({x:rand(-.2,1.2)*innerWidth,y:rand(0,innerHeight),v:rand(900,1400),l:rand(14,26)});
    let flash=0,bolt=null,lastBolt=0;
    const bolt3=(x0,y0,x1,y1)=>{const p=[[x0,y0]];const n=14;for(let i=1;i<=n;i++){const k=i/n;p.push([lerp(x0,x1,k)+(i<n?rand(-1,1)*s*.45:0),lerp(y0,y1,k)])}return p};
    E={dur:D,frame(t,dt){
      const dark=ease(seg(t,0,1.1))*(1-ease(seg(t,UP-.1,D-.1)));
      /* storm light */
      x.fillStyle=`rgba(14,18,26,${.55*dark})`;x.fillRect(0,0,innerWidth,innerHeight);
      {const g=x.createRadialGradient(cx0,gy,s*.5,cx0,gy,s*7);g.addColorStop(0,'rgba(90,110,80,0)');g.addColorStop(1,`rgba(20,30,20,${.35*dark})`);x.fillStyle=g;x.fillRect(0,0,innerWidth,innerHeight)}
      /* lightning inside the cloud */
      if(t>.9&&t<ROPE+.4&&t-lastBolt>1.25&&Math.random()<dt*1.6){lastBolt=t;flash=1;const bx=cx0+rand(-2.5,2.5)*s;bolt={p:bolt3(bx,cloudY-s*.8,bx+rand(-1.5,1.5)*s,cloudY+s*rand(.2,1.2)),t};H.SFX.thunder&&H.SFX.thunder(.15)}
      if(flash>0){x.fillStyle=`rgba(225,235,255,${.35*flash*dark})`;x.fillRect(0,0,innerWidth,innerHeight);flash=Math.max(0,flash-dt*4)}
      if(bolt&&t-bolt.t<.22){strokePath(x,bolt.p,s*.07,'rgba(200,220,255,.8)',LOWT?0:s*.4,'#9ec5ff');strokePath(x,bolt.p,s*.025,'#fff',0)}
      /* rain */
      x.strokeStyle=`rgba(180,200,225,${.45*dark})`;x.lineWidth=1.2;x.beginPath();for(const r of rain){r.y+=r.v*dt;r.x-=r.v*dt*.28;if(r.y>innerHeight){r.y-=innerHeight+30;r.x=rand(-.1,1.3)*innerWidth}x.moveTo(r.x,r.y);x.lineTo(r.x+r.l*.28,r.y-r.l)}x.stroke();
      /* ground: dark shadow and a swirling dust skirt */
      const rc=reach(t),f=fat(t);
      if(rc>.97||t>TD+.6){const k=t<ROPE?seg(t,FULL-.4,FULL+.3):1-seg(t,ROPE,ROPE+.7);x.save();x.globalAlpha=k;softBlob(x,cx0,gy+s*.2,s*(1.4+2*f),'rgba(10,8,6,A)',.45);x.restore()}
      /* the back half of what orbits */
      const pos=(o,t2)=>{const h=o.h,R=rad(h,t2)*o.r,X0=xAt(h,t2),Y0=yAt(h,t2);return{x:X0+Math.cos(o.a)*R,y:Y0+Math.sin(o.a)*R*.26,z:Math.sin(o.a)}};
      const drawOrb=front=>{for(const o of orb){if(rc<.15&&o.h<.8)continue;const q=pos(o,t);if((q.z>0)!==front)continue;const a=(front?1:.55)*o.sh*clamp(rc*1.4)*(1-seg(t,UP-.5,UP));if(a<=.02)continue;x.globalAlpha=a;
        if(o.k==='dust'){x.fillStyle=front?'#a39b90':'#6f675e';x.beginPath();x.arc(q.x,q.y,o.s*(front?1.15:.8),0,TAU);x.fill()}
        else{x.save();x.translate(q.x,q.y);x.rotate(o.a*3+t*4);x.fillStyle=o.col;if(o.k==='leaf'){x.beginPath();x.ellipse(0,0,o.s*1.8,o.s*.8,0,0,TAU);x.fill()}else{x.fillRect(-o.s,-o.s*.7,o.s*2,o.s*1.4)}x.restore()}}x.globalAlpha=1};
      for(const o of orb)o.a+=dt*o.w*(1.5-o.h*.7)*(.4+.6*f+(t>ROPE?.8:0));
      drawOrb(false);
      /* the body of the funnel */
      if(rc>0){const L=[],R=[];for(let i=0;i<=NS;i++){const h=i/NS,r=rad(h,t),cx=xAt(h,t),y=yAt(h,t);L.push([cx-r,y]);R.push([cx+r,y])}
        const top=rad(1,t);const gb=x.createLinearGradient(cx0-top*1.1,0,cx0+top*1.1,0);gb.addColorStop(0,'rgba(60,56,52,0)');gb.addColorStop(.16,'rgba(108,100,90,.62)');gb.addColorStop(.42,'rgba(58,53,48,.88)');gb.addColorStop(.6,'rgba(74,68,61,.86)');gb.addColorStop(.86,'rgba(132,123,111,.62)');gb.addColorStop(1,'rgba(60,56,52,0)');
        x.save();x.globalAlpha=Math.min(1,.4+rc)*(1-seg(t,UP-.3,UP+.3));x.fillStyle=gb;x.beginPath();L.forEach((p,i)=>i?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1]));for(let i=R.length-1;i>=0;i--)x.lineTo(R[i][0],R[i][1]);x.closePath();x.fill();
          /* spinning bands on the front */
          x.lineCap='round';for(let i=0;i<NS;i++){const h=i/NS,r=rad(h,t),cx=xAt(h,t),y=yAt(h,t),sp=t*(6.5-h*2.5)+i*.73;
            for(let j=0;j<2;j++){const a0=(sp+j*Math.PI)%TAU;x.strokeStyle=j?`rgba(190,180,166,${.32*(1-h*.35)})`:`rgba(30,26,22,${.38*(1-h*.4)})`;x.lineWidth=Math.max(1,r*.11*(j?.8:1.1));x.beginPath();x.ellipse(cx,y,r*.97,r*.26,0,Math.max(.05,a0%Math.PI),Math.min(Math.PI-.05,(a0%Math.PI)+1.05));x.stroke()}}
          /* bright rim light */
          x.strokeStyle='rgba(220,215,205,.22)';x.lineWidth=Math.max(1,s*.04);x.beginPath();R.forEach((p,i)=>i?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1]));x.stroke();
        x.restore()}
      /* wall cloud that rotates over the board */
      {const k=dark;for(const c of clouds){c.a+=dt*c.sp*(1+f);const px=cx0+Math.cos(c.a)*c.r,py=cloudY+c.y+Math.sin(c.a)*s*.55;x.save();x.globalAlpha=k*.78;softBlob(x,px,py,c.size,`rgba(${c.c},${c.c+4},${c.c+12},A)`,.95);x.restore()}
        x.save();x.globalAlpha=k;x.translate(cx0+bend(1,t),cloudY);x.rotate(t*.6);for(let i=0;i<6;i++){x.rotate(TAU/6);softBlob(x,s*1.1,0,s*1.6,'rgba(38,40,48,A)',.8)}x.restore()}
      /* pieces riding around the storm along their rings */
      for(const r of riders){const u=ease(seg(t,MV0+r.d,MV1+r.d*.4));if(committed)break;
        if(u<=0){const p=C(r.c.from),w=t>FULL?Math.sin(t*28+r.sp*5)*S()*.02*seg(t,FULL,MV0):0;drawPiece(x,r.img,p.x+w,p.y,S());continue}
        const q=along(r.S,r.i,r.n,u),lift=Math.sin(u*Math.PI)*S()*.55;
        if(u>.05&&u<.95){const q2=along(r.S,r.i,r.n,Math.max(0,u-.06));x.save();x.globalAlpha=.25;x.strokeStyle='rgba(230,225,215,.9)';x.lineWidth=S()*.08;x.lineCap='round';x.beginPath();x.moveTo(q2.x,q2.y-lift);x.lineTo(q.x,q.y-lift);x.stroke();x.restore()}
        drawPiece(x,r.img,q.x,q.y-lift,S()*(1+Math.sin(u*Math.PI)*.12),{rot:Math.sin(u*Math.PI)*(r.sp>0?.35:-.35)});
        if(u>=1)once('ld'+r.c.from,()=>{for(let i=0;i<Q(6);i++)add({kind:'soft',x:q.x+rand(-.2,.2)*S(),y:q.y+S()*.38,vx:rand(-40,40),vy:rand(-30,-5),size:S()*.14,grow:1.6,max:.6,col:'rgba(140,125,105,.45)'})})}
      /* blown pawns spiral into the funnel and up into the cloud */
      for(const d of sucked){if(t<d.t0){drawPiece(x,d.img,d.p.x+Math.sin(t*30)*S()*.03*seg(t,FULL,d.t0),d.p.y,S());continue}
        const u=seg(t,d.t0,d.t0+1.6);if(u>=1)continue;const h=easeI(u)*.95,a=d.a0+u*14,R=rad(h,t)*lerp(2.2,1,easeO(seg(u,0,.35))),X0=lerp(d.p.x,xAt(h,t)+Math.cos(a)*R,easeO(seg(u,0,.3))),Y0=lerp(d.p.y,yAt(h,t)+Math.sin(a)*R*.26,easeO(seg(u,0,.3)));
        drawPiece(x,d.img,X0,Y0,S()*(1-u*.55)*(1+.15*Math.sin(a)),{rot:a*.8,a:1-seg(u,.75,1)})}
      drawOrb(true);
      /* debris thrown off the base */
      if(rc>.9&&t<ROPE&&Math.random()<dt*(LOWT?14:34)){const a=rand(0,TAU),v=rand(.8,2.4)*s;add({kind:Math.random()<.5?'soft':'leaf',x:cx0+Math.cos(a)*s*.5,y:gy+rand(-.1,.3)*s,vx:Math.cos(a)*v,vy:rand(-1.4,-.2)*s,g:s*1.2,size:Math.random()<.5?s*.22:rand(3,6),grow:1.6,max:rand(.6,1.3),rot:rand(0,6),vr:rand(-9,9),col:Math.random()<.5?'rgba(130,115,95,.45)':'#7cb342'})}
      if(t>TD+.55)once('touch',()=>{shakeB(s*.12,600);for(let i=0;i<Q(30);i++){const a=rand(0,TAU),v=rand(60,260);add({kind:'soft',x:cx0,y:gy,vx:Math.cos(a)*v,vy:Math.sin(a)*v*.4-30,size:s*.3,grow:2.2,max:1.2,col:'rgba(140,125,105,.5)'})}});
      if(t>FULL&&t<ROPE&&Math.random()<dt*5)shakeB(s*.05,160);
      stepP(dt);drawP();
      if(t>=MV1+.35)doCommit()}}}

  else if(k==='lightning'){
    H.SFX.rain&&H.SFX.rain(4.5);H.noise(4.6,{type:'highpass',f:2500,g:.08,att:.5});
    const D=4.8;const hits=kills.map((c,i)=>({c,p:C(c.sq),img:im(c.p),t:1.1+i*1.15,bolt:null}));hits.forEach(h=>hide(h.c.sq));
    const drops=[];for(let i=0;i<Q(220);i++)drops.push({x:Math.random()*innerWidth,y:Math.random()*innerHeight,v:rand(900,1400)});
    let flash=0;
    E={dur:D,frame(t,dt){const env=clamp(t/.5)*clamp((D-t)/.6);
      x.fillStyle=`rgba(8,10,25,${.55*env})`;x.fillRect(0,0,innerWidth,innerHeight);
      x.strokeStyle=`rgba(170,190,230,${.35*env})`;x.lineWidth=1.2;x.beginPath();for(const d of drops){d.y+=d.v*dt;d.x-=d.v*dt*.15;if(d.y>innerHeight){d.y=-20;d.x=Math.random()*innerWidth*1.2}x.moveTo(d.x,d.y);x.lineTo(d.x+3,d.y-18)}x.stroke();
      for(const h of hits){const dt2=t-h.t;
        if(dt2<0){drawPiece(x,h.img,h.p.x,h.p.y,S());continue}
        if(!h.bolt){h.bolt=makeBolt(h.p.x+rand(-200,200),-20,h.p.x,h.p.y);flash=1;H.SFX.thunder&&H.SFX.thunder();shakeB(S()*.08,400);
          for(let i=0;i<Q(60);i++){const a=rand(0,TAU),v=rand(100,500);add({x:h.p.x,y:h.p.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-200,g:900,size:rand(1.2,3),max:rand(.4,.9),col:i%2?'#fff59d':'#ffffff',add:true})}}
        if(dt2<.45&&(dt2<.12||(dt2>.2&&dt2<.32))){const w=S()*.06;h.bolt.br.forEach(b=>strokePath(x,b,w*.5,'rgba(220,235,255,.8)',18,'#9ecbff'));strokePath(x,h.bolt.main,w*2.4,'rgba(160,200,255,.35)',40,'#9ecbff');strokePath(x,h.bolt.main,w,'#ffffff',22,'#cfe6ff')}
        /* scorch + the piece turns to ash */
        x.save();x.globalAlpha=clamp(dt2*3)*env*.8;softBlob(x,h.p.x,h.p.y+S()*.2,S()*.6,'rgba(20,12,5,A)',1);x.restore();
        const burn=clamp(dt2/.6);if(burn<1)drawPiece(x,h.img,h.p.x,h.p.y,S(),{dark:.85*burn,a:1});
        else once('ash'+h.c.sq,()=>{for(let i=0;i<Q(70);i++)add({kind:i%4?'dot':'soft',x:h.p.x+rand(-S()*.3,S()*.3),y:h.p.y+rand(-S()*.4,S()*.3),vx:rand(-40,40),vy:rand(-120,-20),drag:.02,size:i%4?rand(1,2.5):S()*.25,grow:2,max:rand(.8,1.8),col:i%4?(i%3?'#3a3a3a':'#ff7043'):'rgba(90,90,90,.5)',add:i%4&&i%3===0})});
        if(dt2>.6&&dt2<2.2&&Math.random()<dt*20)add({kind:'soft',x:h.p.x+rand(-8,8),y:h.p.y,vx:rand(-10,10),vy:-50,size:S()*.25,grow:3,max:1.6,col:'rgba(80,80,80,.35)'})}
      stepP(dt);drawP();
      if(flash>0){x.fillStyle=`rgba(235,242,255,${flash*.75})`;x.fillRect(0,0,innerWidth,innerHeight);flash=Math.max(0,flash-dt*4)}
      if(hits.length&&t>hits[hits.length-1].t+.75)doCommit();if(!hits.length&&t>1)doCommit()}}}

  else if(k==='crow'||k==='crowBack'){
    /* crow: swoops in, grabs the piece and carries it away off the screen. crowBack: brings it back and drops it */
    const back=k==='crowBack',c=back?adds[0]:kills[0];H.SFX.caw&&H.SFX.caw();
    const at=c?C(c.sq):{x:b0.left+b0.width/2,y:b0.top+b0.height/2},img=c?im(c.p):null;if(c&&!back)hide(c.sq);
    const s=sz0*1.55,bez=(a,b,c2,d,k)=>{const u=1-k;return{x:u*u*u*a.x+3*u*u*k*b.x+3*u*k*k*c2.x+k*k*k*d.x,y:u*u*u*a.y+3*u*u*k*b.y+3*u*k*k*c2.y+k*k*k*d.y}};
    const L0={x:-s*2,y:b0.top+b0.height*.3},R0={x:innerWidth+s*2,y:Math.max(s,b0.top-s*.5)},hov={x:at.x,y:at.y-s*.75};
    let fx=null;
    if(!back){const grab=1.6,lift=2.2,D=3.9;
      E={dur:D,frame(t,dt){let pos,dir=1,tilt=0,ph=t*14,carry=false;
        if(t<grab){const k=easeO(t/grab);pos=bez(L0,{x:at.x-s*3,y:L0.y},{x:at.x-s*2,y:at.y-s*1.2},hov,k);tilt=.25*(1-k)}
        else if(t<lift){pos={x:hov.x,y:hov.y+Math.sin((t-grab)*9)*s*.04};ph=t*22;once('caw2',()=>H.SFX.caw&&H.SFX.caw())}
        else{const k=easeI(seg(t,lift,D-.1));pos=bez(hov,{x:hov.x+s*.6,y:hov.y-s*1.6},{x:R0.x-s*4,y:R0.y+s},R0,k);carry=true;tilt=-.35*k;ph=t*17;if(!committed)doCommit()}
        pos.y=Math.max(pos.y,s*.75);
        x.save();x.globalAlpha=.25*(1-seg(t,lift,lift+.8));x.fillStyle='#000';x.beginPath();x.ellipse(pos.x+s*.3,Math.max(pos.y+s*1.3,b0.top),s*.5,s*.15,0,0,TAU);x.fill();x.restore();
        if(img){if(t<grab)drawPiece(x,img,at.x,at.y,S());else if(t<lift){const k=seg(t,grab,lift);drawPiece(x,img,at.x,lerp(at.y,hov.y+s*.78,easeI(k)),S()*lerp(1,.92,k),{rot:Math.sin(t*30)*.1})}
          else drawPiece(x,img,pos.x,pos.y+s*.78,S()*.92,{rot:Math.sin(t*6)*.25})}
        if(t>grab&&t<lift)once('dust',()=>{for(let i=0;i<Q(16);i++)add({kind:'leaf',x:at.x+rand(-.4,.4)*S(),y:at.y,vx:rand(-90,90),vy:rand(-160,-40),g:380,size:rand(3,6),max:rand(.6,1),rot:rand(0,6),vr:rand(-9,9),col:i%2?'#14161c':'#2b3a5c'})});
        drawCrow(x,pos.x,pos.y,s,ph,dir,tilt,carry);stepP(dt);drawP()}}}
    else{const arrive=1.7,drop=1.95,D=3.5;
      E={dur:D,frame(t,dt){let pos,dir=-1,tilt=0,ph=t*15,carry=t<arrive;
        if(t<arrive){const k=easeO(t/arrive);pos=bez(R0,{x:R0.x-s*4,y:R0.y+s},{x:hov.x+s*2.4,y:hov.y-s*1.4},hov,k);tilt=.2*(1-k)}
        else if(t<drop){pos={x:hov.x,y:hov.y+Math.sin(t*9)*s*.04};ph=t*22;once('caw2',()=>H.SFX.caw&&H.SFX.caw())}
        else{const k=easeI(seg(t,drop,D-.1));pos=bez(hov,{x:hov.x-s*.5,y:hov.y-s*1.8},{x:L0.x+s*4,y:L0.y-s},{x:L0.x,y:L0.y-s*2},k);tilt=-.3*k}
        pos.y=Math.max(pos.y,s*.75);
        if(img){if(t<arrive)drawPiece(x,img,pos.x,pos.y+s*.78,S()*.92,{rot:Math.sin(t*6)*.25});
          else if(t<drop+.25){const k=seg(t,arrive+.1,drop+.25);drawPiece(x,img,at.x,lerp(hov.y+s*.78,at.y,k*k),S()*lerp(.92,1,k),{rot:(1-k)*.3})}
          else{if(!committed){doCommit();shakeB(2,160);for(let i=0;i<Q(14);i++)add({kind:'soft',x:at.x+rand(-10,10),y:at.y+S()*.35,vx:rand(-60,60),vy:rand(-30,0),size:S()*.15,grow:2,max:.7,col:'rgba(160,140,110,.5)'})}}}
        else if(t>drop)doCommit();
        drawCrow(x,pos.x,pos.y,s,ph,dir,tilt,carry);
        if(t>drop&&!fx)fx={x:pos.x,y:pos.y,t};if(fx){const k=t-fx.t;x.save();x.translate(fx.x+Math.sin(k*3)*20,fx.y+k*45);x.rotate(Math.sin(k*3)*.6);x.fillStyle='#111';x.beginPath();x.ellipse(0,0,s*.2,s*.05,0,0,TAU);x.fill();x.restore()}
        stepP(dt);drawP()}}}}

  else if(k==='ghost'&&adds.length){
    /* a soul wisp rises from its own side of the board, drifts to the square and becomes a see-through piece */
    const D=3.1,s=sz0,c=adds[0],at=C(c.sq),img=im(c.p),white=c.p.color==='w',bottom=white!==!!X.board.flip;
    const st0={x:at.x+rand(-1,1)*s,y:bottom?b0.bottom+s*.4:b0.top-s*.4},tint=white?'rgba(200,235,255,A)':'rgba(170,140,230,A)',dot=white?'#e1f5fe':'#d1c4e9';
    rec('bh_open',.55,.7);setTimeout(()=>rec('bh_drag',.35,.65),1300);
    const fog=[];for(let i=0;i<Q(26);i++)fog.push({x:rand(b0.left,b0.right),y:rand(b0.top,b0.bottom),r:s*rand(.8,1.6),v:rand(-14,14),ph:rand(0,6)});
    E={dur:D,frame(t,dt){const env=clamp(t/.5)*(1-seg(t,D-.6,D));
      x.fillStyle=`rgba(8,16,34,${.42*env})`;x.fillRect(b0.left,b0.top,b0.width,b0.height);
      x.save();x.globalAlpha=env*.5;for(const f of fog){f.x+=f.v*dt;softBlob(x,f.x+Math.sin(t+f.ph)*s*.3,f.y,f.r,'rgba(190,210,235,A)',.28)}x.restore();
      const k=ease(seg(t,.3,1.9));
      if(k<1){const px=lerp(st0.x,at.x,k)+Math.sin(k*TAU*1.5)*s*.6*(1-k),py=lerp(st0.y,at.y,k);
        x.save();x.globalCompositeOperation='lighter';softBlob(x,px,py,s*.55,tint,.9*env);x.restore();
        if(t>.3&&Math.random()<dt*60)add({kind:'soft',x:px,y:py,vx:rand(-15,15),vy:rand(-25,5),size:s*.16,grow:1.4,max:.9,col:tint.replace('A','.45'),add:true})}
      const f=seg(t,1.7,2.6);
      if(f>0){x.save();x.globalCompositeOperation='lighter';softBlob(x,at.x,at.y,s*(.9+.3*Math.sin(t*5)),tint,.55*(1-seg(t,2.6,D))*env+.2);x.restore();
        once('ring',()=>{for(let i=0;i<Q(30);i++){const a=rand(0,TAU);add({kind:'dot',x:at.x+Math.cos(a)*s*.5,y:at.y+Math.sin(a)*s*.5,vx:Math.cos(a)*40,vy:Math.sin(a)*40-30,size:rand(1,2.4),max:rand(.6,1.1),col:dot,add:true})}});
        if(!committed)drawPiece(x,img,at.x,at.y+(1-easeO(f))*s*.35,s,{a:.62*easeO(f),glow:white?'#b3e5fc':'#9575cd'})}
      if(t>2.6)doCommit();stepP(dt);drawP()}}}

  else if(k==='ghostGone'&&kills.length){
    const D=1.9,s=sz0,c=kills[0],at=C(c.sq),img=im(c.p),white=c.p.color==='w',tint=white?'rgba(200,235,255,A)':'rgba(170,140,230,A)';hide(c.sq);rec('bh_close',.5,.8);
    E={dur:D,frame(t,dt){const k=easeI(seg(t,.1,1.6));doCommit();
      if(k<1){drawPiece(x,img,at.x+Math.sin(t*6)*s*.06,at.y-k*s*1.4,s*(1-k*.2),{a:.62*(1-k),glow:white?'#b3e5fc':'#9575cd'});if(Math.random()<dt*50)add({kind:'soft',x:at.x+rand(-.3,.3)*s,y:at.y-k*s*1.4+s*.3,vx:rand(-10,10),vy:rand(-50,-20),size:s*.14,grow:1.5,max:.8,col:tint.replace('A','.4'),add:true})}
      stepP(dt);drawP()}}}

  else if(k==='reverse'){
    /* the board turns over once, red arrows chase round it: for one move each, pieces may hit their own */
    const D=1.9,s=sz0,cx=b0.left+b0.width/2,cy=b0.top+b0.height/2,R=b0.width*.62;
    rec('swing1',.6,.8);setTimeout(()=>rec('swing3',.6,.65),450);setTimeout(()=>rec('clash2',.35,.7),1150);
    try{B.animate([{transform:'perspective(1100px) rotateX(0deg)'},{transform:'perspective(1100px) rotateX(180deg) scale(.92)',offset:.5},{transform:'perspective(1100px) rotateX(360deg)'}],{duration:1150,easing:'cubic-bezier(.45,0,.3,1)',delay:150})}catch(e){}
    E={dur:D,frame(t,dt){const env=clamp(t/.3)*(1-seg(t,D-.4,D));
      x.save();x.translate(cx,cy);x.rotate(-t*4.2);x.globalAlpha=env;
      for(let i=0;i<2;i++){x.save();x.rotate(i*Math.PI);x.strokeStyle=i?'#e53935':'#8e24aa';x.lineWidth=s*.16;x.lineCap='round';x.shadowColor=x.strokeStyle;x.shadowBlur=s*.3;
        x.beginPath();x.arc(0,0,R,.2,Math.PI-.5);x.stroke();const a=Math.PI-.5;x.fillStyle=x.strokeStyle;x.translate(Math.cos(a)*R,Math.sin(a)*R);x.rotate(a+Math.PI/2);x.beginPath();x.moveTo(s*.32,0);x.lineTo(-s*.12,-s*.3);x.lineTo(-s*.12,s*.3);x.closePath();x.fill();x.restore()}
      x.restore();
      if(t>.7&&t<.75)once('fl',()=>{for(let i=0;i<Q(40);i++){const a=rand(0,TAU),v=rand(100,380);add({kind:'dot',x:cx,y:cy,vx:Math.cos(a)*v,vy:Math.sin(a)*v,size:rand(1.5,3),max:rand(.4,.8),col:i%2?'#ff5252':'#ce93d8',add:true})}});
      if(t>D-.4)doCommit();stepP(dt);drawP()}}}

  else if(k==='kswap'&&moves.filter(c=>c.p.type==='k').length===2){
    /* both kings rise in golden light, circle round each other across the board and land on each other's square */
    let D=3.9;const s=sz0,K=moves.filter(c=>c.p.type==='k').map(c=>({c,a:C(c.from),b:C(c.to),img:im(c.p)}));K.forEach(h=>hide(h.c.from));
    const PU=moves.filter(c=>c.p.type!=='k').map(c=>({c,a:C(c.from),b:C(c.to),img:im(c.p)})),KL=kills.map(c=>({c,a:C(c.sq),img:im(c.p),dx:rand(-1,1),sp:rand(-9,9)}));PU.forEach(h=>hide(h.c.from));KL.forEach(h=>hide(h.c.sq));
    /* pieces that would attack a king: their squares turn red first (with a line to that king), then the wave throws them */
    const TH=PU.length+KL.length>0,P0=TH?4.25:3.05;if(TH)D=5.35;const kingOf=c=>{const h=K.find(q=>q.c.p.color!==c.p.color);return h?h.b:mid};
    const mid={x:(K[0].a.x+K[1].a.x)/2,y:(K[0].a.y+K[1].a.y)/2},dist=Math.hypot(K[0].a.x-K[1].a.x,K[0].a.y-K[1].a.y);
    rec('ev_sun2',.7);rec('ev_sun',.45);setTimeout(()=>rec('swing2',.6,.75),1150);setTimeout(()=>rec('swing4',.5,.7),1450);setTimeout(()=>{rec('clash3',.6,.85);rec('ev_sun2',.4,1.3)},1880);setTimeout(()=>{rec('shield1',.7,.8);rec('shield3',.5,.9)},3050);
    const crown=(cx,cy,w,a)=>{x.save();x.globalAlpha=a;x.translate(cx,cy);x.fillStyle='#ffd54f';x.strokeStyle='#7a5a0c';x.lineWidth=w*.06;x.lineJoin='round';x.shadowColor='#ffcc33';x.shadowBlur=w*.5;
      x.beginPath();x.moveTo(-w/2,w*.3);x.lineTo(-w*.55,-w*.25);x.lineTo(-w*.25,0);x.lineTo(0,-w*.4);x.lineTo(w*.25,0);x.lineTo(w*.55,-w*.25);x.lineTo(w/2,w*.3);x.closePath();x.fill();x.stroke();x.restore()};
    E={dur:D,frame(t,dt){const env=clamp(t/.4)*(1-seg(t,D-.5,D));
      x.fillStyle=`rgba(25,15,0,${.4*env})`;x.fillRect(b0.left,b0.top,b0.width,b0.height);
      const up=easeO(seg(t,.55,1.1)),fly=ease(seg(t,1.1,2.7)),down=easeI(seg(t,2.7,3.05));
      K.forEach((h,i)=>{const sg=i?-1:1,nx=-(h.b.y-h.a.y)/(dist||1),ny=(h.b.x-h.a.x)/(dist||1),bow=Math.sin(fly*Math.PI)*Math.max(dist*.42,s*1.6)*sg;
        const px=lerp(h.a.x,h.b.x,fly)+nx*bow,py=lerp(h.a.y,h.b.y,fly)+ny*bow-(up-down)*s*.55,sc=s*(1+.35*(up-down));
        /* light beam on the start square */
        if(t<1.3){const k=clamp(t/.5)*(1-seg(t,1.0,1.3));const g=x.createLinearGradient(0,b0.top-s*2,0,h.a.y+s*.5);g.addColorStop(0,'rgba(255,240,180,0)');g.addColorStop(1,`rgba(255,215,90,${.6*k})`);x.fillStyle=g;x.beginPath();x.moveTo(h.a.x-s*.35,b0.top-s*2);x.lineTo(h.a.x+s*.35,b0.top-s*2);x.lineTo(h.a.x+s*.6,h.a.y+s*.5);x.lineTo(h.a.x-s*.6,h.a.y+s*.5);x.closePath();x.fill()}
        if(fly>0&&fly<1&&Math.random()<dt*70)add({kind:'dot',x:px+rand(-.25,.25)*s,y:py+rand(-.25,.25)*s,vx:rand(-20,20),vy:rand(10,50),size:rand(1.4,3),max:rand(.5,1),col:i?'#ffe082':'#fff8e1',add:true});
        x.save();x.globalCompositeOperation='lighter';softBlob(x,px,py,sc*(.85+.1*Math.sin(t*9+i)),'rgba(255,205,80,A)',.55*env);x.restore();
        if(!committed)drawPiece(x,h.img,px,py,sc,{rot:Math.sin(fly*Math.PI)*.35*sg,glow:'#ffd54f'})});
      if(fly>.48)once('cross',()=>{shakeB(3,220);for(let i=0;i<Q(60);i++){const a=rand(0,TAU),v=rand(120,420);add({kind:'dot',x:mid.x,y:mid.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,g:90,size:rand(1.5,3.5),max:rand(.5,1.1),col:i%3?'#ffd54f':'#fff',add:true})}});
      {const f=seg(t,1.85,2.25);if(f>0&&f<1){x.save();x.globalCompositeOperation='lighter';softBlob(x,mid.x,mid.y,s*3*f,'rgba(255,240,190,A)',.7*(1-f));x.restore()}}
      /* the pieces the landing wave throws away */
      if(TH&&t>3.2&&t<P0+.35){const a=seg(t,3.2,3.45)*(1-seg(t,P0,P0+.35)),pl=.65+.35*Math.sin(t*14);once('warn',()=>{rec('clash1',.35,.6);rec('bh_pulse',.45,1.5)});
        for(const h of[...PU,...KL]){const kb=kingOf(h.c);x.save();x.globalAlpha=a;x.fillStyle=`rgba(255,23,68,${.55*pl})`;x.fillRect(h.a.x-s/2,h.a.y-s/2,s,s);x.strokeStyle='#ff1744';x.lineWidth=s*.07;x.strokeRect(h.a.x-s/2+s*.035,h.a.y-s/2+s*.035,s*.93,s*.93);
          x.setLineDash([s*.16,s*.12]);x.lineDashOffset=-t*s*1.5;x.lineWidth=s*.06;x.beginPath();x.moveTo(h.a.x,h.a.y);x.lineTo(kb.x,kb.y);x.stroke();x.setLineDash([]);
          x.beginPath();x.arc(kb.x,kb.y,s*.55,0,TAU);x.stroke();x.restore()}}
      for(const h of PU){const q=seg(t,P0,P0+.55);if(q>=1)continue;const e=easeO(q);drawPiece(x,h.img,lerp(h.a.x,h.b.x,e),lerp(h.a.y,h.b.y,e)-Math.sin(q*Math.PI)*s*.9,s,{rot:Math.sin(q*Math.PI)*1.2})}
      for(const h of KL){const q=seg(t,P0,P0+.85);if(q>=1)continue;const vx=(h.a.x-mid.x)||h.dx;const n=Math.hypot(vx,h.a.y-mid.y)||1;drawPiece(x,h.img,h.a.x+vx/n*q*s*6,h.a.y+(h.a.y-mid.y)/n*q*s*6-Math.sin(q*Math.PI)*s*2,s*(1+q*.4),{rot:h.sp*q,a:1-seg(q,.6,1)})}
      if(t>=P0)once('wave',()=>{if(TH){shakeB(3,200);rec('swing1',.6,.7);rec('kill',.5,.9)}});
      if(t>=3.05){once('land',()=>{shakeB(4,260);K.forEach(h=>{for(let i=0;i<Q(24);i++){const a=rand(0,TAU);add({kind:'soft',x:h.b.x,y:h.b.y+s*.3,vx:Math.cos(a)*90,vy:Math.sin(a)*30-20,size:s*.14,grow:2,max:.7,col:'rgba(200,170,110,.5)'})}})});
        const r=seg(t,3.05,3.6);K.forEach(h=>{x.save();x.globalAlpha=1-r;x.strokeStyle='#ffd54f';x.lineWidth=s*.08*(1-r);x.beginPath();x.ellipse(h.b.x,h.b.y+s*.3,s*(.4+r*1.2),s*(.15+r*.45),0,0,TAU);x.stroke();x.restore();
          crown(h.b.x,h.b.y-s*(.75+r*.25),s*.55,Math.sin(seg(t,3.05,D)*Math.PI))})}
      if(t>=(TH?P0+.6:3.05))doCommit();
      stepP(dt);drawP()}}}

  else if(k==='quake'){
    /* the rank breaks into eight stone blocks; a wave runs along it, every block is thrown up like a
       catapult and tosses its piece to the next square, then the blocks slam back */
    const R=(res.rank!=null?res.rank:3)+1,D=4.5,WAVE=1.25,GAP=.17;
    const row=[...'abcdefgh'].map(f=>({sq:f+R,c:C(f+R)})).sort((a,b)=>a.c.x-b.c.x),s=sz0;
    const dir=moves.length?Math.sign(C(moves[0].to).x-C(moves[0].from).x)||1:1;
    const L=row[0].c.x-s/2,Rr=row[7].c.x+s/2,Y=row[0].c.y,top=Y-s/2,bot=Y+s/2;
    const texs={};
    for(let i=0;i<8;i++){const o=row[i],e=sqEl(o.sq),cs=getComputedStyle(e);o.i=i;o.col=cs.backgroundColor;
      const u=[...cs.backgroundImage.matchAll(/url\("?([^")]+)"?\)/g)].pop();if(u){texs[u[1]]=texs[u[1]]||await loadImg(u[1]);o.tex=texs[u[1]];const q=cs.backgroundPosition.split(' ').map(parseFloat);o.tp=[(q[0]||0)/100,(q[1]||0)/100]}
      const ord=dir>0?7-i:i;o.t=WAVE+ord*GAP;o.j=rand(-1,1);o.sink=rand(.05,.11);o.mv=moves.find(m=>m.from===o.sq)||null;
      const p=X.board.g.get(o.sq);if(p){const key=p.color+p.type;o.img=imgs[key]||(imgs[key]=await loadImg(PIC(p.color,p.type)))}
      o.stones=[];for(let k=0;k<7;k++)o.stones.push([rand(.06,.9),rand(0,1),rand(.04,.1),k%3])}
    row.forEach(o=>{if(o.img)hide(o.sq)});
    const jag=(y)=>{const a=[];for(let i=0;i<=40;i++)a.push([L+(Rr-L)*i/40,y+rand(-s*.06,s*.06)]);return dir>0?a.reverse():a};
    const cr1=jag(top),cr2=jag(bot);
    /* side cracks that run away into the board */
    const side=[];for(let i=0;i<10;i++){const up=i%2?1:-1;let px=rand(L+s*.3,Rr-s*.3),py=up<0?top:bot;const pts=[[px,py]];const n=3+Math.floor(rand(0,3));for(let k=0;k<n;k++){px+=rand(-.35,.35)*s;py+=up*rand(.15,.4)*s;pts.push([px,clamp(py,b0.top,b0.bottom)])}side.push({pts,d:rand(0,.5)})}
    const smp=(n,v,r)=>{try{H.ac&&window.STORM_MATE&&STORM_MATE.sample(H.ac,n,v,r)}catch(e){}};
    const shake=(amp,ms)=>{const kf=[0,1,2,3,4,5].map(i=>({transform:i===5?'none':`translate(${rand(-amp,amp)}px,${rand(-amp,amp)}px)`}));try{B.animate(kf,{duration:ms});cv.animate(kf,{duration:ms})}catch(e){}};
    const dirt=(px,py,n,v=1)=>{for(let i=0;i<Q(n);i++)add({kind:'rock',x:px+rand(-.3,.3)*s,y:py,vx:rand(-2,2)*s*v,vy:rand(-5,-1.5)*s*v,g:12*s,size:rand(.02,.07)*s,max:rand(.5,1),rot:rand(0,6),vr:rand(-12,12),col:['#5d4037','#795548','#3e2723','#8d7b68'][i%4]})};
    const dust=(px,py,n)=>{for(let i=0;i<Q(n);i++)add({kind:'soft',x:px+rand(-.4,.4)*s,y:py,vx:rand(-.7,.7)*s,vy:rand(-.6,-.1)*s,size:s*rand(.15,.3),grow:1.6,max:rand(.6,1.2),col:'rgba(150,128,100,.4)'})};
    H.SFX.rumble&&H.SFX.rumble(4);H.noise(3.6,{f:90,g:.5,att:.4});
    const END=WAVE+7*GAP+.95;
    /* height of a block (in squares), its tilt and size */
    const block=(o,t)=>{const br0=seg(t,.75,1.05),close=easeI(seg(t,END,END+.22));let h=-o.sink*easeO(br0)*(1-close),a=o.j*.03*br0*(1-close),z=1-.06*br0*(1-close);
      const q=(t-o.t)/.62;if(q>0&&q<1){const up=q<.22?easeO(q/.22):1-ease((q-.22)/.78);h+=up*(o.mv?.62:.38);a+=dir*up*(o.mv?.3:.1)}
      return{h,a,z}};
    const prevOf=o=>row[o.i+dir];
    const drawBlock=(o,t)=>{const b=block(o,t),w=s*b.z,hh=Math.max(0,b.h)*s,cx=o.c.x,cy=Y-b.h*s;
      x.save();x.translate(cx,cy);x.rotate(b.a);
      /* earth under the top face */
      const depth=hh+s*.16;if(b.h>-.02||t<END){x.save();const g=x.createLinearGradient(0,w/2,0,w/2+depth);g.addColorStop(0,'#7a5c43');g.addColorStop(.5,'#4e3726');g.addColorStop(1,'#2a1a10');x.fillStyle=g;x.beginPath();x.moveTo(-w/2,w/2-1);x.lineTo(w/2,w/2-1);x.lineTo(w*.44,w/2+depth*.8);x.lineTo(w*.2,w/2+depth);x.lineTo(-w*.12,w/2+depth*.85);x.lineTo(-w*.4,w/2+depth);x.closePath();if(hh>1){x.fill();x.clip();for(const q of o.stones){x.fillStyle=['#8d7b68','#5d4037','#3e2723'][q[2]>.08?0:q[3]];x.beginPath();x.arc((q[0]-.5)*w,w/2+q[1]*depth,q[2]*s*.7,0,TAU);x.fill()}}x.restore()}
      /* the square itself */
      x.fillStyle=o.col;x.fillRect(-w/2,-w/2,w,w);
      if(o.tex){const iw=o.tex.width,ih=o.tex.height;x.drawImage(o.tex,o.tp[0]*(iw-iw/3),o.tp[1]*(ih-ih/3),iw/3,ih/3,-w/2,-w/2,w,w)}
      if(b.h<-.01){x.fillStyle=`rgba(0,0,0,${clamp(-b.h*2.2,0,.3)})`;x.fillRect(-w/2,-w/2,w,w)}
      if(b.z<.999){x.strokeStyle='rgba(25,12,5,.8)';x.lineWidth=s*.025;x.strokeRect(-w/2,-w/2,w,w);x.strokeStyle='rgba(255,255,255,.22)';x.beginPath();x.moveTo(-w/2,-w/2+1);x.lineTo(w/2,-w/2+1);x.stroke()}
      x.restore();return b};
    const FLY=.5;
    const drawRider=(o,t)=>{if(!o.img)return;const t0=o.t+.07,b=block(o,t),jit=t<.75||t>END+.3?0:rand(-1,1)*s*.008;
      if(o.mv){const tgt=prevOf(o),k=seg(t,t0,t0+FLY);
        if(k<=0){x.save();x.translate(o.c.x+jit,Y-b.h*s);x.rotate(b.a);drawPiece(x,o.img,0,0,s);x.restore()}
        else if(k<1){const y0=Y-.5*s;drawPiece(x,o.img,lerp(o.c.x,tgt.c.x,k),lerp(y0,Y,k)-Math.sin(k*Math.PI)*s*1.05,s,{rot:dir*k*TAU})}
        else{const tb=block(tgt,t),sq=Math.sin(seg(t,t0+FLY,t0+FLY+.2)*Math.PI)*.14;once('ld'+o.i,()=>{smp('shield'+(1+o.i%4),.5);dust(tgt.c.x,bot-s*.1,8);shake(s*.05,110)});
          x.save();x.translate(tgt.c.x+jit,Y-tb.h*s+s/2);x.rotate(tb.a);x.scale(1+sq,1-sq);drawPiece(x,o.img,0,-s/2,s);x.restore()}}
      else{const k=seg(t,t0,t0+.5);x.save();x.translate(o.c.x+jit,Y-b.h*s-Math.sin(k*Math.PI)*s*.3);x.rotate(b.a*.6);drawPiece(x,o.img,0,0,s);x.restore()}};
    E={dur:D,frame(t,dt){
      /* trembling that grows, then stops */
      if(t<1.2&&Math.random()<dt*9)shake(s*.02+s*.06*t,150);
      if(t<.9&&Math.random()<dt*14)dust(rand(b0.left,b0.right),rand(b0.top,b0.bottom),1);
      const fade=1-ease(seg(t,D-.45,D-.05)),open=seg(t,.15,.8),shut=seg(t,END,END+.25);
      /* cracks away from the rank */
      x.save();x.globalAlpha=fade;for(const c of side){const k=easeO(seg(t,.3+c.d,.8+c.d));if(k<=0)continue;const n=1+Math.ceil(k*(c.pts.length-1));const pts=c.pts.slice(0,n);strokePath(x,pts,s*.045,'#20140c',0);strokePath(x,pts,s*.016,`rgba(255,120,30,${.8*(1-shut)})`,s*.08,'#ff6d00')}x.restore();
      x.save();x.globalAlpha=fade;
      if(t>=.75){
        /* the hole with glowing magma under the blocks */
        once('brk',()=>{smp('break',.9,.75);shake(s*.14,320);for(let i=0;i<8;i++){dirt(row[i].c.x,top,3,.8);dirt(row[i].c.x,bot,3,.8)}});
        const gl=.75+.25*Math.sin(t*7);x.save();x.beginPath();x.rect(L,top,Rr-L,s);x.clip();const g=x.createLinearGradient(0,top,0,bot);g.addColorStop(0,'#150804');g.addColorStop(.55,`rgb(${190*gl|0},${60*gl|0},8)`);g.addColorStop(1,`rgb(${255*gl|0},${140*gl|0},30)`);x.fillStyle=g;x.fillRect(L,top,Rr-L,s);x.restore();
        if(Math.random()<dt*35*(1-shut)*fade)add({kind:'dot',x:rand(L,Rr),y:rand(top,bot),vx:rand(-.3,.3)*s,vy:rand(-1.6,-.5)*s,size:rand(.012,.03)*s,max:rand(.5,1.1),col:'#ffb74d',add:true});
        for(const o of row){if(t>=o.t)once('up'+o.i,()=>{smp('break',.35,rand(.9,1.2));shake(s*.07,130);dirt(o.c.x,bot,9);dust(o.c.x,bot,5)})}
        /* blocks: the ones that stand higher are drawn later */
        [...row].sort((a,b)=>block(a,t).h-block(b,t).h).forEach(o=>drawBlock(o,t));
      }else if(open>0){for(const cr of[cr1,cr2]){const n=Math.max(2,Math.round(open*cr.length)),pts=cr.slice(0,n);strokePath(x,pts,s*.11*open,'rgba(255,110,20,.6)',s*.2,'#ff6d00');strokePath(x,pts,s*.06,'#1b0f08',0);if(Math.random()<dt*40){const p=pts[n-1];dirt(p[0],p[1],2,.6)}}
        const n=Math.floor(open*8);for(let i=0;i<n;i++){const px=dir>0?Rr-(i+1)*s:L+(i+1)*s;if(px>L+1&&px<Rr-1)strokePath(x,[[px,top],[px+s*.05,Y-s*.2],[px-s*.05,Y+s*.15],[px,bot]],s*.04,'#1b0f08',0)}}
      if(t>=END+.2){once('shut',()=>{smp('kill',.35,.6);smp('shield4',.8,.8);shake(s*.16,300);for(const o of row)dust(o.c.x,bot,7)});
        /* the seams glow and cool down */
        const gk=1-seg(t,END+.2,END+.7);if(gk>0){for(const cr of[cr1,cr2])strokePath(x,cr,s*.05*gk,`rgba(255,120,30,${gk})`,s*.15,'#ff6d00')}}
      for(const o of row)if(!o.mv)drawRider(o,t);for(const o of row)if(o.mv)drawRider(o,t);
      x.restore();
      if(t>END+.25)doCommit();
      stepP(dt);drawP()}}}

  else if(k==='frost'){
    const D=4.4;H.SFX.freeze&&H.SFX.freeze();H.noise(4,{type:'highpass',f:5000,g:.06,att:1});
    const fr=(res.freeze||[]).map(sq=>({sq,p:C(sq)}));
    const branches=[];const grow=(x0,y0,a,len,d)=>{if(d<=0||len<6)return;const x1=x0+Math.cos(a)*len,y1=y0+Math.sin(a)*len;branches.push({x0,y0,x1,y1,d,o:Math.random()*.4});for(let i=0;i<2;i++)grow(lerp(x0,x1,rand(.4,.9)),lerp(y0,y1,rand(.4,.9)),a+rand(-.9,.9),len*rand(.45,.7),d-1)};
    [[b0.left,b0.top,.8],[b0.right,b0.top,2.35],[b0.left,b0.bottom,-.8],[b0.right,b0.bottom,-2.35]].forEach(([a,b,ang])=>{for(let i=0;i<3;i++)grow(a,b,ang+rand(-.4,.4),sz0*rand(1.4,2.2),LOWF?4:5)});
    E={dur:D,frame(t,dt){const env=clamp((D-t)/.7);
      const vg=x.createRadialGradient(innerWidth/2,innerHeight/2,Math.min(innerWidth,innerHeight)*.3,innerWidth/2,innerHeight/2,Math.max(innerWidth,innerHeight)*.75);vg.addColorStop(0,'rgba(200,235,255,0)');vg.addColorStop(1,`rgba(210,240,255,${.55*env*clamp(t/.8)})`);x.fillStyle=vg;x.fillRect(0,0,innerWidth,innerHeight);
      const gk=easeO(seg(t,.2,2));x.save();x.globalAlpha=env;x.strokeStyle='rgba(235,250,255,.9)';x.shadowColor='#bfefff';x.shadowBlur=6;
      for(const b of branches){const k=clamp((gk-b.o)/.6);if(k<=0)continue;x.lineWidth=b.d*.55;x.beginPath();x.moveTo(b.x0,b.y0);x.lineTo(lerp(b.x0,b.x1,k),lerp(b.y0,b.y1,k));x.stroke()}x.restore();
      if(Math.random()<dt*40*env)add({kind:'flake',x:rand(0,innerWidth),y:-10,vx:rand(-20,20),vy:rand(40,90),size:rand(2,5),max:5,rot:rand(0,6),vr:rand(-1,1),col:'rgba(255,255,255,.9)'});
      for(const f of fr){const k=easeO(seg(t,1.3,2.1));if(k<=0)continue;const s=S()*.92*k;x.save();x.globalAlpha=env;x.translate(f.p.x,f.p.y);
        const g=x.createLinearGradient(-s/2,-s/2,s/2,s/2);g.addColorStop(0,'rgba(230,250,255,.75)');g.addColorStop(1,'rgba(110,185,235,.45)');x.fillStyle=g;x.strokeStyle='rgba(255,255,255,.9)';x.lineWidth=2;
        x.beginPath();x.moveTo(-s*.5,-s*.3);x.lineTo(-s*.25,-s*.5);x.lineTo(s*.35,-s*.48);x.lineTo(s*.5,-s*.1);x.lineTo(s*.4,s*.48);x.lineTo(-s*.3,s*.5);x.lineTo(-s*.5,s*.15);x.closePath();x.fill();x.stroke();
        x.strokeStyle='rgba(255,255,255,.7)';x.beginPath();x.moveTo(-s*.3,-s*.35);x.lineTo(s*.1,s*.2);x.moveTo(s*.2,-s*.4);x.lineTo(s*.35,-s*.1);x.stroke();x.restore();
        if(Math.random()<dt*6)add({kind:'dot',x:f.p.x+rand(-S()*.4,S()*.4),y:f.p.y+rand(-S()*.4,S()*.4),size:2,max:.5,col:'#fff',add:true})}
      if(t>2.1)doCommit();stepP(dt);drawP()}}}

  else if(k==='ufo'||k==='ufoBack'){
    const D=5;H.SFX.ufo&&H.SFX.ufo();H.tone(300,4.5,{type:'sine',f2:420,g:.04});
    const back=k==='ufoBack';const c=back?adds[0]:kills[0];const sq=c?c.sq:'e5';const p0=C(sq);const img=c?im(c.p):null;if(c&&!back)hide(sq);
    const s=sz0*1.7;const hov={x:p0.x,y:Math.max(p0.y-sz0*2.6,s*.45)};
    E={dur:D,frame(t,dt){let pos;
      if(t<1.3){const k=easeO(t/1.3);pos={x:lerp(innerWidth+s,hov.x,k),y:lerp(-s,hov.y,k)+Math.sin(k*Math.PI)*sz0}}
      else if(t<3.4)pos={x:hov.x+Math.sin(t*2)*4,y:hov.y+Math.sin(t*3)*4};
      else{const k=easeI(seg(t,3.4,4.1));pos={x:lerp(hov.x,-s*2,k),y:lerp(hov.y,-s*2,k)};if(k>0&&k<1)for(let i=0;i<3;i++)add({kind:'dot',x:pos.x,y:pos.y,vx:0,vy:0,size:rand(2,4),max:.4,col:'#b9f6ca',add:true})}
      const beam=clamp(seg(t,1.4,1.7))*clamp((3.3-t)/.3);
      if(beam>0){x.save();x.globalAlpha=beam*.7;const g=x.createLinearGradient(0,pos.y,0,p0.y+sz0*.5);g.addColorStop(0,'rgba(140,255,200,.75)');g.addColorStop(1,'rgba(140,255,200,.15)');x.fillStyle=g;x.globalCompositeOperation='lighter';
        x.beginPath();x.moveTo(pos.x-s*.2,pos.y+s*.1);x.lineTo(pos.x+s*.2,pos.y+s*.1);x.lineTo(p0.x+sz0*.7,p0.y+sz0*.5);x.lineTo(p0.x-sz0*.7,p0.y+sz0*.5);x.closePath();x.fill();
        for(let i=0;i<4;i++){const k=((t*1.2+i/4)%1);const yy=lerp(p0.y+sz0*.4,pos.y+s*.1,k);const w=lerp(sz0*.7,s*.2,k);x.strokeStyle='rgba(200,255,230,.8)';x.lineWidth=2;x.beginPath();x.ellipse(lerp(p0.x,pos.x,k),yy,w,w*.2,0,0,TAU);x.stroke()}x.restore()}
      if(img){const k=back?easeO(seg(t,1.8,3.0)):easeI(seg(t,1.8,3.0));
        if(!back){if(k<1)drawPiece(x,img,lerp(p0.x,pos.x,k),lerp(p0.y,pos.y+s*.1,k),S()*(1-k*.7),{rot:k*12,a:1-k*.3,glow:'#69f0ae'});else doCommit()}
        else{if(t>1.8&&k<1)drawPiece(x,img,lerp(pos.x,p0.x,k),lerp(pos.y+s*.1,p0.y,k),S()*(.3+k*.7),{rot:(1-k)*10,glow:'#69f0ae'});if(k>=1)doCommit()}}
      else if(t>3)doCommit();
      drawSaucer(x,pos.x,pos.y,s,t);stepP(dt);drawP()}}}

  else if(k==='meteor'){
    const D=5.8;H.noise(1.9,{type:'bandpass',f:300,f2:2000,g:.4,att:1.5});
    const blk=(res.block||['d4','e4','d5','e5']).map(C);const tgt={x:blk.reduce((a,b)=>a+b.x,0)/blk.length,y:blk.reduce((a,b)=>a+b.y,0)/blk.length};
    const dead=kills.filter(c=>!c.frag).map(c=>({c,p:C(c.sq),img:im(c.p),a:rand(0,TAU),v:rand(3,6),spin:rand(-12,12)}));dead.forEach(d=>hide(d.c.sq));
    const frags=kills.filter(c=>c.frag).map((c,i)=>({c,p:C(c.sq),img:im(c.p),t:2.45+i*.35}));frags.forEach(d=>hide(d.c.sq));
    const psh=moves.map(c=>({a:C(c.from),b:C(c.to),img:im(c.p),sq:c.from}));psh.forEach(d=>hide(d.sq));
    const start={x:innerWidth+sz0*3,y:-sz0*4};const T=1.9;
    E={dur:D,frame(t,dt){const env=clamp((D-t)/.8);
      x.fillStyle=`rgba(120,20,0,${.35*clamp(t/1.2)*env})`;x.fillRect(0,0,innerWidth,innerHeight);
      if(t<T){const k=easeI(t/T);const p={x:lerp(start.x,tgt.x,k),y:lerp(start.y,tgt.y,k)};const r=sz0*(.35+k*.8);
        for(let i=0;i<4;i++)add({kind:'soft',x:p.x+rand(-r*.3,r*.3),y:p.y+rand(-r*.3,r*.3),vx:rand(-30,30)+(start.x-tgt.x)*.15,vy:(start.y-tgt.y)*.15,size:r*.9,grow:1.2,max:.55,col:i%2?'rgba(255,140,0,.8)':'rgba(255,230,120,.8)',add:true});
        x.save();x.shadowColor='#ffab40';x.shadowBlur=40;const g=x.createRadialGradient(p.x,p.y,0,p.x,p.y,r);g.addColorStop(0,'#fff');g.addColorStop(.4,'#ffd54f');g.addColorStop(1,'rgba(255,87,34,0)');x.fillStyle=g;x.beginPath();x.arc(p.x,p.y,r,0,TAU);x.fill();x.restore();
        for(const d of dead)drawPiece(x,d.img,d.p.x,d.p.y,S())}
      else{once('boom',()=>{H.SFX.boom&&H.SFX.boom();shakeB(sz0*.25,700);for(let i=0;i<Q(90);i++){const a=rand(0,TAU),v=rand(150,700);add({kind:i%3?'rock':'dot',x:tgt.x,y:tgt.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-250,g:900,size:i%3?rand(3,8):rand(2,4),max:rand(.8,1.6),rot:rand(0,6),vr:rand(-10,10),col:i%3?['#4e342e','#6d4c41','#3e2723'][i%3]:'#ffab40',add:!(i%3)})}
          for(let i=0;i<Q(30);i++)add({kind:'soft',x:tgt.x+rand(-sz0,sz0),y:tgt.y+rand(-sz0,sz0),vx:rand(-80,80),vy:rand(-120,-20),size:sz0*.6,grow:2.5,max:2.2,col:'rgba(90,70,60,.5)'})});
        const k=t-T;x.save();x.globalAlpha=clamp(1-k/.5);x.fillStyle='#fff8e1';x.fillRect(0,0,innerWidth,innerHeight);x.restore();
        for(let i=0;i<2;i++){const kk=clamp((k-i*.15)/.9);if(kk>0&&kk<1){x.strokeStyle=`rgba(255,220,150,${1-kk})`;x.lineWidth=sz0*.15*(1-kk);x.beginPath();x.ellipse(tgt.x,tgt.y,sz0*4*kk,sz0*3*kk,0,0,TAU);x.stroke()}}
        x.save();x.globalAlpha=env*.85;softBlob(x,tgt.x,tgt.y,sz0*1.3,'rgba(30,15,5,A)',1);softBlob(x,tgt.x,tgt.y,sz0*.6,'rgba(255,90,0,A)',.6*clamp(1-k/2));x.restore();
        for(const d of dead){const kk=clamp(k/1);drawPiece(x,d.img,d.p.x+Math.cos(d.a)*kk*S()*d.v,d.p.y+Math.sin(d.a)*kk*S()*d.v-Math.sin(kk*Math.PI)*S()*2,S()*(1-kk*.5),{rot:d.spin*kk,a:1-kk})}
        }
      /* pieces thrown by the shock wave */
      for(const d of psh){const t0=T+.06+Math.hypot(d.a.x-tgt.x,d.a.y-tgt.y)/sz0*.05;if(committed)break;if(t<t0)drawPiece(x,d.img,d.a.x,d.a.y,S());else{const q=seg(t,t0,t0+.55);drawPiece(x,d.img,lerp(d.a.x,d.b.x,easeO(q)),lerp(d.a.y,d.b.y,easeO(q))-Math.sin(q*Math.PI)*S()*.75,S(),{rot:Math.sin(q*Math.PI)*(d.b.x>=d.a.x?1:-1)*.7})}}
      /* burning fragments fly out of the crater and fall on their victims */
      for(const d of frags){const q=seg(t,d.t-.8,d.t);if(t<d.t){drawPiece(x,d.img,d.p.x,d.p.y,S());
          if(q>0&&t>T){const px=lerp(tgt.x,d.p.x,q),py=lerp(tgt.y,d.p.y,q)-Math.sin(q*Math.PI)*sz0*3,r=sz0*.26;for(let j=0;j<2;j++)add({kind:'soft',x:px,y:py,vx:rand(-20,20),vy:rand(-20,20),size:r*.9,grow:1,max:.4,col:j?'rgba(255,140,0,.8)':'rgba(255,230,120,.8)',add:true});x.fillStyle='#fff3c4';x.beginPath();x.arc(px,py,r*.6,0,TAU);x.fill()}}
        else{once('fr'+d.c.sq,()=>{H.SFX.thunder?H.noise(.9,{f:500,f2:60,g:.6,att:.005}):0;shakeB(sz0*.14,320);for(let i=0;i<Q(45);i++){const a=rand(0,TAU),v=rand(80,420);add({kind:i%3?'rock':'dot',x:d.p.x,y:d.p.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-160,g:800,size:rand(2,5),max:rand(.5,1.1),vr:rand(-10,10),col:i%3?'#4e342e':'#ffab40',add:!(i%3)})}});
          const e=seg(t,d.t,d.t+.7);if(e<1)drawPiece(x,d.img,d.p.x,d.p.y,S()*(1-e*.4),{dark:.85,a:1-e});x.save();x.globalAlpha=env*.8;softBlob(x,d.p.x,d.p.y,sz0*.6,'rgba(30,15,5,A)',.9);x.restore();const f2=1-seg(t,d.t,d.t+.25);if(f2>0){x.save();x.globalAlpha=f2*.8;softBlob(x,d.p.x,d.p.y,sz0*1.3,'rgba(255,200,90,A)',1);x.restore()}}}
      if(t>(frags.length?3.6:T+.7))doCommit();
      stepP(dt);drawP()}}}
  else if(k==='drop'&&adds.length){
    /* a pawn comes down under a parachute */
    const D=3.6,c=adds[0],p=C(c.sq),img=im(c.p),s=sz0,LAND=2.6,y0=Math.min(b0.top,p.y)-s*3.2,ph=rand(0,6);
    H.noise(2.4,{type:'bandpass',f:400,f2:700,q:.7,g:.1,att:.8});
    E={dur:D,frame(t,dt){const q=seg(t,0,LAND),sw=Math.sin(t*2.3+ph)*(1-q),px=p.x+sw*s*.75,py=lerp(y0,p.y,q<1?1-Math.pow(1-q,1.25):1),tilt=Math.cos(t*2.3+ph)*.22*(1-q);
      x.fillStyle=`rgba(0,0,0,${.3*q*(1-seg(t,LAND+.3,LAND+.7))})`;x.beginPath();x.ellipse(p.x+sw*s*.2,p.y+s*.4,s*(.15+.2*q),s*(.05+.06*q),0,0,TAU);x.fill();
      /* canopy: inflates, then falls aside */
      const col=seg(t,LAND,LAND+.75),op=clamp(t/.35),cx=px+Math.sin(tilt)*s*1.1+col*s*1.1,cy=py-s*1.35+col*s*1.25;
      if(col<1){x.save();x.globalAlpha=op*(1-col);x.strokeStyle='rgba(255,255,255,.85)';x.lineWidth=Math.max(1,s*.018);for(const e of[-.62,-.22,.22,.62]){x.beginPath();x.moveTo(px,py-s*.12);x.lineTo(cx+e*s,cy+s*.08);x.stroke()}
        x.translate(cx,cy);x.rotate(tilt+col*1.2);x.scale(1+Math.sin(t*6)*.02,(1-col*.75));const C5=['#e53935','#fff','#1e88e5','#fff','#e53935'];
        for(let i=0;i<5;i++){const a0=-.72+i*.288,a1=a0+.288;x.fillStyle=C5[i];x.strokeStyle='#263238';x.lineWidth=s*.02;x.beginPath();x.moveTo(a0*s,s*.1);x.bezierCurveTo(a0*s*.95,-s*.35,a0*s*.45,-s*.62,0,-s*.66);x.bezierCurveTo(a1*s*.45,-s*.62,a1*s*.95,-s*.35,a1*s,s*.1);x.quadraticCurveTo((a0+a1)/2*s,-s*.02,a0*s,s*.1);x.fill();x.stroke()}x.restore()}
      const sq=Math.sin(seg(t,LAND,LAND+.22)*Math.PI)*.16;
      if(!committed){x.save();x.globalAlpha=op;x.translate(px,py+s/2);x.rotate(tilt*.7);x.scale(1+sq,1-sq);drawPiece(x,img,0,-s/2,s);x.restore()}
      if(t>=LAND)once('land',()=>{try{H.ac&&window.STORM_MATE&&STORM_MATE.sample(H.ac,'shield2',.6)}catch(e){}for(let i=0;i<Q(16);i++)add({kind:'soft',x:p.x+rand(-.3,.3)*s,y:p.y+s*.42,vx:rand(-.9,.9)*s,vy:rand(-.4,-.05)*s,size:s*.16,grow:1.7,max:.7,col:'rgba(150,135,110,.45)'})});
      if(t>LAND+.5)doCommit();stepP(dt);drawP()}}}
  else if(k==='train'||k==='trainGo'){
    const go=k==='trainGo',TR=res.train||res.trainGo||{f:3,dir:1},file='abcdefgh'[TR.f],s=sz0;
    const col=[1,2,3,4,5,6,7,8].map(r=>({sq:file+r,c:C(file+r)})).sort((a,b)=>a.c.y-b.c.y),X0=col[0].c.x,bt=b0.top,bb=b0.bottom;
    /* it comes from white's or black's side */
    const up=(C(file+'8').y<C(file+'1').y)===(TR.dir>0)?-1:1;  /* -1 = moves up the screen */
    const smp=(n,v,r)=>{try{H.ac&&window.STORM_MATE&&STORM_MATE.sample(H.ac,n,v,r)}catch(e){}};
    const shake=(amp,ms)=>{const kf=[0,1,2,3,4,5].map(i=>({transform:i===5?'none':`translate(${rand(-amp,amp)}px,${rand(-amp,amp)}px)`}));try{B.animate(kf,{duration:ms});cv.animate(kf,{duration:ms})}catch(e){}};
    const horn=(d=0)=>{[311,370,466,622].forEach(f=>H.tone(f,.7,{type:'sawtooth',g:.045,att:.06,delay:d}));H.noise(.7,{type:'bandpass',f:1400,q:1.2,g:.12,att:.08,delay:d})};
    const smoke=(px,py,n,v=1)=>{for(let i=0;i<Q(n);i++)add({kind:'soft',x:px+rand(-.1,.1)*s,y:py,vx:rand(-.5,.5)*s*v,vy:rand(-.4,.4)*s*v,size:s*rand(.18,.34),grow:2.2,max:rand(.7,1.5),col:Math.random()<.5?'rgba(70,70,74,.5)':'rgba(150,150,155,.45)'})};
    const sleeper=(y,z=1,a=1)=>{x.save();x.globalAlpha*=a;x.translate(X0,y);x.scale(z,z);x.fillStyle='#5d4037';x.strokeStyle='#2e1c14';x.lineWidth=s*.01;x.beginPath();x.rect(-s*.34,-s*.05,s*.68,s*.1);x.fill();x.stroke();x.restore()};
    const rails=(y0,y1)=>{for(const q of[-1,1]){x.fillStyle='#b0bec5';x.strokeStyle='#37474f';x.lineWidth=s*.01;x.beginPath();x.rect(X0+q*s*.2-s*.03,Math.min(y0,y1),s*.06,Math.abs(y1-y0));x.fill();x.stroke()}};
    const ys=[];for(let i=0;i<32;i++)ys.push(bt+s*(.125+i*.25));if(up<0)ys.reverse();
    /* ---- the rolling stock, seen from above; origin = front, the train points up (-y) ---- */
    const rr=(a,b,w,h,r)=>{x.beginPath();x.moveTo(a+r,b);x.arcTo(a+w,b,a+w,b+h,r);x.arcTo(a+w,b+h,a,b+h,r);x.arcTo(a,b+h,a,b,r);x.arcTo(a,b,a+w,b,r);x.closePath()};
    const LOCO=2.9,CAR=2.35,N=5,LEN=LOCO+N*CAR+.2;
    const drawLoco=t=>{x.lineWidth=.025;x.strokeStyle='#0b0d0f';
      /* cow-catcher */
      x.fillStyle='#c62828';x.beginPath();x.moveTo(0,-.02);x.lineTo(.4,.4);x.lineTo(-.4,.4);x.closePath();x.fill();x.stroke();x.strokeStyle='#5f0f0f';for(let i=-3;i<=3;i++){x.beginPath();x.moveTo(i*.02,.04);x.lineTo(i*.11,.4);x.stroke()}x.strokeStyle='#0b0d0f';
      /* frame and rods */
      x.fillStyle='#1b1f23';rr(-.44,.36,.88,2.4,.08);x.fill();x.stroke();
      for(const q of[-1,1]){for(const w of[.75,1.2,1.65]){x.fillStyle='#37474f';x.fillRect(q*.42-.05,w-.16,.1,.32)}x.fillStyle='#cfd8dc';const o=Math.sin(t*38)*.1;x.fillRect(q*.45-.02,.7+o,.04,1.05)}
      /* boiler */
      const g=x.createLinearGradient(-.33,0,.33,0);g.addColorStop(0,'#10161a');g.addColorStop(.35,'#4f6069');g.addColorStop(.5,'#78909c');g.addColorStop(.65,'#4f6069');g.addColorStop(1,'#10161a');x.fillStyle=g;rr(-.33,.34,.66,1.55,.14);x.fill();x.stroke();
      x.fillStyle='#ffb300';for(const y of[.62,1.05,1.48])x.fillRect(-.335,y,.67,.045);
      /* lamp, chimney, dome */
      x.fillStyle='#fff8c4';x.beginPath();x.arc(0,.36,.11,0,TAU);x.fill();x.stroke();
      x.fillStyle='#263238';x.beginPath();x.arc(0,.83,.17,0,TAU);x.fill();x.stroke();x.fillStyle='#000';x.beginPath();x.arc(0,.83,.1,0,TAU);x.fill();x.strokeStyle='#ffb300';x.beginPath();x.arc(0,.83,.14,0,TAU);x.stroke();x.strokeStyle='#0b0d0f';
      x.fillStyle='#ffb300';x.beginPath();x.arc(0,1.27,.13,0,TAU);x.fill();x.stroke();x.fillStyle='#fff3c4';x.beginPath();x.arc(-.04,1.23,.04,0,TAU);x.fill();
      /* cab */
      x.fillStyle='#b71c1c';rr(-.46,1.85,.92,.95,.08);x.fill();x.stroke();x.fillStyle='#e53935';rr(-.38,1.93,.76,.79,.06);x.fill();x.fillStyle='#ffb300';x.fillRect(-.38,2.3,.76,.05)};
    const drawCar=(i,t)=>{x.lineWidth=.025;x.strokeStyle='#0b0d0f';x.fillStyle='#111';x.fillRect(-.06,-.12,.12,.2);
      if(i===0){x.fillStyle='#263238';rr(-.44,.05,.88,2.1,.07);x.fill();x.stroke();x.fillStyle='#0d0d0d';rr(-.36,.14,.72,1.92,.05);x.fill();for(let k=0;k<26;k++){x.fillStyle=k%3?'#212121':'#424242';x.beginPath();x.arc(((k*37)%66)/100-.33,.22+((k*53)%176)/100,.07,0,TAU);x.fill()}}
      else{const c=['#1b5e20','#0d47a1','#4a148c','#1b5e20'][i-1],l=['#43a047','#1e88e5','#8e24aa','#43a047'][i-1];const g=x.createLinearGradient(-.45,0,.45,0);g.addColorStop(0,c);g.addColorStop(.5,l);g.addColorStop(1,c);x.fillStyle=g;rr(-.45,.05,.9,2.15,.1);x.fill();x.stroke();x.fillStyle='#ffe082';x.fillRect(-.4,.14,.8,.04);x.fillRect(-.4,2.06,.8,.04);x.fillStyle='rgba(255,255,255,.18)';x.fillRect(-.06,.2,.12,1.85);for(const y of[.5,1.1,1.7]){x.fillStyle='#37474f';rr(-.16,y-.09,.32,.18,.04);x.fill();x.stroke()}
        x.fillStyle='#ffe9a8';for(const q of[-1,1])for(let k=0;k<5;k++)x.fillRect(q*.445-.025,.3+k*.36,.05,.2)}};
    let TB=null;
    const bake=()=>{const u=s*dpr,px=Math.ceil(u*1.5),py=Math.ceil(u*(LEN+.9));const one=t=>{const c=document.createElement('canvas');c.width=px;c.height=py;const x0=x;x=c.getContext('2d');x.setTransform(u,0,0,u,px/2,u*.35);x.shadowColor='rgba(0,0,0,.5)';x.shadowBlur=u*.14;
        for(let i=N-1;i>=0;i--){x.save();x.translate(0,LOCO+i*CAR);drawCar(i,t);x.restore()}drawLoco(t);x=x0;return c};TB=[one(0),one(.0413)]};
    const drawTrain=(front,t)=>{if(!TB)bake();x.save();x.translate(X0+Math.sin(t*60)*s*.012,front);if(up>0)x.rotate(Math.PI);const c=TB[Math.floor(t*24)%2],k2=s/(s*dpr);x.drawImage(c,-c.width*k2/2,-s*.35,c.width*k2,c.height*k2);x.restore()};
    if(!go){
      /* ---- the rails are laid ---- */
      const D=4.4,far=up<0?[innerHeight+s,-s]:[-s,innerHeight+s];
      const all=[];for(let y=far[0];up<0?y>far[1]:y<far[1];y+=up*s*.25)all.push(y);const offs=ys[0];
      /* aligned with the ones on the board */
      const al=[];for(let i=-80;i<120;i++){const y=offs+up*i*s*.25;if(y>-s&&y<innerHeight+s)al.push(y)}
      H.SFX.rumble&&H.SFX.rumble(2.5);
      E={dur:D,frame(t,dt){const fade=1-seg(t,D-.5,D);x.save();x.globalAlpha=fade;
        al.forEach((y,i)=>{const t0=.2+i/al.length*1.7,q=seg(t,t0,t0+.22);if(q<=0)return;sleeper(y,lerp(2.1,1,easeI(q)),q);if(q>=1)once('sl'+i,()=>{if(i%3===0){smp('shield'+(1+i%4),.16,1.2);for(let j=0;j<3;j++)add({kind:'soft',x:X0+rand(-.35,.35)*s,y,vx:rand(-30,30),vy:rand(-25,5),size:s*.12,grow:1.6,max:.6,col:'rgba(150,128,100,.4)'})}})});
        const rq=easeI(seg(t,1.3,2.3));if(rq>0){const y1=lerp(al[0],al[al.length-1],rq);rails(al[0],y1);if(rq<1)for(let j=0;j<3;j++)add({kind:'dot',x:X0+(j%2?1:-1)*s*.2,y:y1,vx:rand(-160,160),vy:rand(-200,60),g:500,size:rand(1,2.5),max:.4,col:'#ffe082',add:true});else once('clang',()=>{smp('kill',.5,1.2);shake(s*.05,200)})}
        /* pieces stand on the rails, not under them */
        for(const o of col)if(o.img)drawPiece(x,o.img,o.c.x,o.c.y,s);
        x.restore();
        /* the signal */
        const sg=easeO(seg(t,2.2,2.6))*fade;if(sg>0){const px=X0+(X0>b0.left+b0.width/2?-1:1)*s*1.05,py=b0.top+b0.height/2,on=Math.floor(t*5)%2;x.save();x.translate(px,py);x.scale(sg,sg);x.fillStyle='#212121';x.strokeStyle='#fff';x.lineWidth=s*.03;rr(-s*.42,-s*.2,s*.84,s*.4,s*.12);x.fill();x.stroke();for(const q of[-1,1]){const l=(q>0)===!!on;x.fillStyle=l?'#ff1744':'#4a0d17';if(l){x.shadowColor='#ff1744';x.shadowBlur=s*.4}x.beginPath();x.arc(q*s*.2,0,s*.13,0,TAU);x.fill();x.shadowBlur=0}x.restore()}
        for(let i=0;i<6;i++)if(t>2.4+i*.28)once('bell'+i,()=>H.tone(i%2?1180:1480,.22,{type:'triangle',g:.06}));
        if(t>3)once('horn',()=>horn());
        if(t>D-.55)doCommit();stepP(dt);drawP()}};
      for(const o of col){const p=X.board.g.get(o.sq);if(p){o.img=await loadImg(PIC(p.color,p.type));hide(o.sq)}}
    }else{
      /* ---- here it comes ---- */
      const D=7,IN=1.9,from=up<0?innerHeight+s*1.5:-s*1.5,dist=innerHeight+s*3+LEN*s,SPD=dist/2.6,front=t=>from+up*(t-IN)*SPD;
      const hitT=y=>IN+Math.abs(y-from)/SPD,passT=LEN*s/SPD;
      const dead=kills.map(c=>({c,p:C(c.sq),img:im(c.p),vx:rand(3,6.5)*(Math.random()<.5?-1:1),vy:up*rand(1.5,5),sp:rand(-13,13)}));dead.forEach(d=>{d.t=hitT(d.p.y);hide(d.c.sq)});
      const ks=moves.map(c=>({a:C(c.from),b:C(c.to),img:im(c.p),sq:c.from}));ks.forEach(o=>{o.t=hitT(o.a.y);hide(o.sq)});
      const jp=[];for(const j of res.jump||[]){const i2=await loadImg(PIC(j.p.color,j.p.type));const p=C(j.sq);jp.push({p,img:i2,t:hitT(p.y)});hide(j.sq)}
      H.SFX.rumble&&H.SFX.rumble(6);
      E={dur:D,frame(t,dt){
        const near=seg(t,0,IN),gone=seg(t,IN+2.4,IN+3);if(t<IN+2.6&&Math.random()<dt*(6+near*14))shake(s*(.015+.06*near)*(1-gone),120);
        if(t>.6)once('h1',()=>horn());if(t>1.35)once('h2',()=>{horn();horn(.75)});
        const fy=front(t),tail=fy-up*LEN*s;
        /* darkness and the headlight running along the rails */
        const dk=.5*ease(near)*(1-gone);if(dk>0){x.fillStyle=`rgba(5,6,14,${dk})`;x.fillRect(b0.left-s*2,0,b0.width+s*4,innerHeight)}
        if(t<IN+2.6){const ly=t<IN?from:fy+up*s*.2,len=s*(3+6*near),a=.75*ease(near)*(1-gone);const g=x.createLinearGradient(0,ly,0,ly+up*len);g.addColorStop(0,`rgba(255,244,190,${a})`);g.addColorStop(1,'rgba(255,244,190,0)');x.fillStyle=g;x.beginPath();x.moveTo(X0-s*.2,ly);x.lineTo(X0+s*.2,ly);x.lineTo(X0+s*1.7,ly+up*len);x.lineTo(X0-s*1.7,ly+up*len);x.closePath();x.fill()}
        if(t<IN+.4&&Math.random()<dt*30)add({kind:'dot',x:X0+(Math.random()<.5?-1:1)*s*.2,y:rand(bt,bb),vx:rand(-60,60),vy:rand(-140,-30),g:400,size:rand(1,2.2),max:.4,col:'#ffcc80',add:true});
        for(const d of dead)if(t<d.t)drawPiece(x,d.img,d.p.x+rand(-1,1)*s*.02*near,d.p.y,s);
        for(const o of ks)if(t<o.t-.12)drawPiece(x,o.img,o.a.x+rand(-1,1)*s*.02*near,o.a.y,s);
        for(const o of jp)if(t<o.t-.1)drawPiece(x,o.img,o.p.x,o.p.y,s);
        if(t>=IN&&t<IN+2.65){
          drawTrain(fy,t);
          /* chimney smoke, sparks from the wheels, wind */
          const cy=fy-up*s*.83;if(Math.random()<dt*60)smoke(X0,cy,2);
          for(let i=0;i<Q(4);i++){const q=Math.random()<.5?-1:1;add({kind:'streak',x:X0+q*s*.45,y:lerp(fy,tail,Math.random()),vx:q*rand(40,260),vy:-up*rand(60,320),size:rand(1,2.2),max:rand(.2,.4),col:Math.random()<.5?'#ffd54f':'#ff8a65',add:true})}
          x.save();x.strokeStyle='rgba(255,255,255,.35)';x.lineWidth=2;for(let i=0;i<8;i++){const px=X0+(i%2?1:-1)*s*(.6+((i*.37)%1)*1.3),py=((t*SPD*1.2*up+i*271)%(innerHeight+200)+innerHeight+200)%(innerHeight+200)-100;x.globalAlpha=.5;x.beginPath();x.moveTo(px,py);x.lineTo(px,py-up*s*1.6);x.stroke()}x.restore();
          const ch=Math.floor((t-IN)/.11);once('ch'+ch,()=>H.noise(.09,{type:'bandpass',f:ch%2?420:640,q:1,g:.22,att:.01}))}
        for(const d of dead)if(t>=d.t){once('hit'+d.c.sq,()=>{smp('break',.8,rand(.85,1.1));smp('kill',.35,rand(.9,1.1));shake(s*.2,220);for(let i=0;i<Q(26);i++){const a=rand(0,TAU),v=rand(80,520);add({kind:i%3?'dot':'rock',x:d.p.x,y:d.p.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v+up*160,g:500,size:rand(1.5,5),max:rand(.4,.9),vr:rand(-10,10),col:['#fff','#ffd54f','#ff8a65','#8d6e63'][i%4]})}smoke(d.p.x,d.p.y,5,1.6)});
          const q=t-d.t;if(q<1.5)drawPiece(x,d.img,d.p.x+d.vx*q*s,d.p.y+d.vy*q*s+q*q*s*1.2,s*(1+Math.sin(Math.min(1,q*1.4)*Math.PI)*.9),{rot:d.sp*q,a:1-seg(q,.8,1.5)})}
        for(const o of ks)if(t>=o.t-.12){once('k'+o.sq,()=>smp('swing1',.5));const q=seg(t,o.t-.12,o.t+.4);if(!committed)drawPiece(x,o.img,lerp(o.a.x,o.b.x,easeO(q)),lerp(o.a.y,o.b.y,q)-Math.sin(q*Math.PI)*s*.9,s,{rot:(o.b.x>o.a.x?1:-1)*q*TAU})}
        for(const o of jp)if(t>=o.t-.1&&!committed){const q=seg(t,o.t-.1,o.t+passT+.1),h=Math.sin(q*Math.PI);drawPiece(x,o.img,o.p.x,o.p.y-h*s*.8,s*(1+h*.45),{rot:h*Math.sin(t*9)*.25})}
        if(t>IN+2.75){once('crumble',()=>{for(const y of ys)for(let i=0;i<Q(3);i++)add({kind:'rock',x:X0+rand(-.35,.35)*s,y,vx:rand(-120,120),vy:rand(-220,-40),g:700,size:rand(2,5),max:rand(.5,1),vr:rand(-9,9),col:['#5d4037','#b0bec5','#37474f'][i%3]});smp('break',.4,.8)});doCommit()}
        stepP(dt);drawP()}}}}

  else if(k==='portal'){
    const D=3.4,s=sz0,COLS=[['#29b6f6','#01377d'],['#ff9100','#7a2c00']];const ps=[];(res.portals||[]).forEach((pr,i)=>pr.forEach((sq,j)=>ps.push({c:C(sq),col:COLS[i],t:.5+i*.35+j*.15,i})));
    H.noise(3,{type:'bandpass',f:260,f2:900,q:2,g:.16,att:1.2});
    E={dur:D,frame(t,dt){const env=clamp(t/.5)*(1-seg(t,D-.5,D));x.fillStyle=`rgba(8,5,25,${.4*env})`;x.fillRect(b0.left,b0.top,b0.width,b0.height);
      /* pairs are tied by lightning */
      (res.portals||[]).forEach((pr,i)=>{const a=C(pr[0]),b=C(pr[1]),q=seg(t,1.3+i*.2,2.4+i*.2);if(q>0&&q<1&&Math.random()<.75){const bo=[];const n=14;for(let j=0;j<=n;j++){const u=j/n;bo.push([lerp(a.x,b.x,u)+rand(-.25,.25)*s*Math.sin(u*Math.PI),lerp(a.y,b.y,u)+rand(-.25,.25)*s*Math.sin(u*Math.PI)])}x.globalAlpha=Math.sin(q*Math.PI);strokePath(x,bo,s*.05,COLS[i][0],s*.3,COLS[i][0]);strokePath(x,bo,s*.02,'#fff',0);x.globalAlpha=1}});
      for(const p of ps){const q=seg(t,p.t,p.t+.75);if(q<=0)continue;once('o'+p.c.x+p.c.y,()=>{H.tone(p.i?220:330,.9,{type:'sine',f2:p.i?880:1100,g:.07});for(let i=0;i<Q(30);i++){const a=rand(0,TAU),v=rand(60,260);add({kind:'dot',x:p.c.x,y:p.c.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,drag:.06,size:rand(1,3),max:rand(.5,1),col:p.col[0],add:true})}});
        const z=q<1?1+2.2*Math.pow(q-1,3)+1.2*Math.pow(q-1,2):1,R=s*.45*Math.max(0,z);
        if(t<D-.45){x.save();x.translate(p.c.x,p.c.y);x.rotate(t*2.4);let g;if(x.createConicGradient){g=x.createConicGradient(0,0,0);[[0,p.col[0]],[.08,'#fff'],[.22,p.col[0]],[.4,p.col[1]],[.52,p.col[0]],[.6,'#fff'],[.74,p.col[0]],[.9,p.col[1]],[1,p.col[0]]].forEach(v=>g.addColorStop(v[0],v[1]))}else g=p.col[0];
          x.shadowColor=p.col[0];x.shadowBlur=s*.25;x.fillStyle=g;x.beginPath();x.arc(0,0,R,0,TAU);x.fill();x.shadowBlur=0;const c=x.createRadialGradient(0,0,R*.4,0,0,R);c.addColorStop(0,'#05030c');c.addColorStop(.55,'rgba(5,3,12,0)');x.fillStyle=c;x.beginPath();x.arc(0,0,R,0,TAU);x.fill();x.restore()}
        if(Math.random()<dt*30*env){const a=rand(0,TAU);add({kind:'dot',x:p.c.x+Math.cos(a)*s*.8,y:p.c.y+Math.sin(a)*s*.8,vx:-Math.cos(a)*s*1.4,vy:-Math.sin(a)*s*1.4,size:rand(1,2.4),max:.5,col:p.col[0],add:true})}}
      if(t>D-.5)doCommit();stepP(dt);drawP()}}}

  else if(k==='tele'){
    const D=1.15,s=sz0,mv=moves[0],a=C(mv.from),b=C(mv.to),img=im(mv.p),col=res.col?'#ff9100':'#29b6f6';hide(mv.from);
    H.tone(300,.5,{type:'sine',f2:1400,g:.08});H.noise(.5,{type:'bandpass',f:500,f2:3500,q:2,g:.2,att:.2});H.tone(1300,.45,{type:'sine',f2:420,g:.07,delay:.5});
    E={dur:D,frame(t,dt){
      if(t<.5){const q=easeI(seg(t,0,.46));drawPiece(x,img,a.x+Math.cos(q*9)*q*(1-q)*s*.5,a.y+Math.sin(q*9)*q*(1-q)*s*.5,s*(1-q*.97),{rot:q*q*9,glow:col});if(Math.random()<dt*90){const g=rand(0,TAU);add({kind:'dot',x:a.x+Math.cos(g)*s*.6,y:a.y+Math.sin(g)*s*.6,vx:-Math.cos(g)*s*2,vy:-Math.sin(g)*s*2,size:rand(1,2.6),max:.28,col,add:true})}}
      else{once('out',()=>{for(let i=0;i<Q(36);i++){const g=rand(0,TAU),v=rand(60,330);add({kind:'dot',x:b.x,y:b.y,vx:Math.cos(g)*v,vy:Math.sin(g)*v,drag:.07,size:rand(1,3),max:rand(.3,.6),col,add:true})}});
        const q=seg(t,.5,.9),z=q<1?1+2.4*Math.pow(q-1,3)+1.4*Math.pow(q-1,2):1;if(!committed)drawPiece(x,img,b.x,b.y,s*Math.max(.03,z),{rot:(1-easeO(q))*-6,glow:q<1?col:null});
        const r=seg(t,.5,1.05);x.save();x.globalAlpha=1-r;x.strokeStyle=col;x.lineWidth=s*.08*(1-r);x.beginPath();x.arc(b.x,b.y,s*(.2+r*.9),0,TAU);x.stroke();x.restore()}
      if(t>1.02)doCommit();stepP(dt);drawP()}}}

  else if(k==='dep'&&res.depSq){
    /* the machine drops onto its square */
    const D=2.4,s=sz0,c=C(res.depSq),ico=await loadImg('data:image/svg+xml,'+encodeURIComponent((window.STORM_DEP_SVG||'').replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" ')));
    [523,659,784,1047].forEach((q,i)=>H.tone(q,.25,{type:'triangle',g:.06,delay:1+i*.09}));
    E={dur:D,frame(t,dt){const q=seg(t,0,.75),fall=easeI(q),b=t>.75?Math.abs(Math.cos((t-.75)*9))*Math.exp(-(t-.75)*5)*s*.5*(t>.75?1:0):0;const y=lerp(-s,c.y,fall)-(t>.75?b*(t>.83?1:0):0),sq=Math.sin(seg(t,.75,.95)*Math.PI)*.22;
      if(t<.75){x.fillStyle=`rgba(0,0,0,${.4*q})`;x.beginPath();x.ellipse(c.x,c.y+s*.4,s*.45*q,s*.14*q,0,0,TAU);x.fill()}
      x.save();x.translate(c.x,y+s*.5);x.scale(lerp(1.8,1,fall)*(1+sq),lerp(1.8,1,fall)*(1-sq));if(ico)x.drawImage(ico,-s/2,-s,s,s);x.restore();
      if(t>.75)once('hit',()=>{shakeB(s*.08,260);try{H.ac&&window.STORM_MATE&&STORM_MATE.sample(H.ac,'shield4',.8,.8)}catch(e){}for(let i=0;i<Q(40);i++){const a=rand(0,TAU),v=rand(60,340);add({kind:i%2?'leaf':'dot',x:c.x,y:c.y+s*.3,vx:Math.cos(a)*v,vy:Math.sin(a)*v-180,g:600,size:rand(2,6),max:rand(.5,1.1),rot:rand(0,6),vr:rand(-12,12),col:i%3?'#e2c15a':'#f6eedb'})}});
      if(t>.8&&t<2&&Math.random()<dt*30)add({kind:'dot',x:c.x+rand(-.6,.6)*s,y:c.y+rand(-.6,.6)*s,vy:-30,size:rand(1,3),max:.6,col:'#fff59d',add:true});
      if(t>2.1)doCommit();stepP(dt);drawP()}}}

  else if(k==='depSpin'&&(res.dep||[]).length){
    const L=res.dep,SP=4.6,IN=.75,D=IN+L.length*SP+.75,s=sz0,cx0=b0.left+b0.width/2,cy0=b0.top+b0.height*.46,W=s*4.6,Hh=s*4.7;
    const smp=(n,v,r)=>{try{H.ac&&window.STORM_MATE&&STORM_MATE.sample(H.ac,n,v,r)}catch(e){}};
    const pics={};for(const c of['w','b'])for(const p of['p','n','b','r','q','k'])pics[c+p]=await loadImg(PIC(c,p));
    L.forEach((o,i)=>{o.t=IN+i*SP;o.a=C(o.sq);o.b=o.sq2?C(o.sq2):null;o.img=pics[o.p.color+o.p.type];o.nimg=o.np?pics[o.np.color+o.np.type]:null;hide(o.sq);
      const S_=['skull','x2',o.p.color+'p',o.p.color+'n',o.p.color+'b',o.p.color+'r',o.p.color+'q'];const fin=o.out==='lose'?'skull':o.out==='two'?'x2':o.out==='up'?o.np.color+o.np.type:'back';
      o.reels=[0,1,2].map(r=>{const a=[];for(let j=0;j<26+r*8;j++)a.push(S_[Math.floor(rand(0,S_.length))]);a.push(fin);a.push(S_[Math.floor(rand(0,S_.length))]);return a})});
    const rr=(a,b,w,h,r)=>{x.beginPath();x.moveTo(a+r,b);x.arcTo(a+w,b,a+w,b+h,r);x.arcTo(a+w,b+h,a,b+h,r);x.arcTo(a,b+h,a,b,r);x.arcTo(a,b,a+w,b,r);x.closePath()};
    const sym=(k2,px,py,z)=>{x.save();x.translate(px,py);
      if(k2==='skull'&&pics[L[0].p.color+'k']){const ki=pics[L[0].p.color+'k'];x.rotate(Math.PI/2.2);x.filter='grayscale(1) brightness(.75)';x.drawImage(ki,-z*.4,-z*.4,z*.8,z*.8);x.filter='none';x.rotate(-Math.PI/2.2);x.strokeStyle='#b71c1c';x.lineWidth=z*.06;x.lineCap='round';x.beginPath();x.moveTo(-z*.3,-z*.3);x.lineTo(z*.3,z*.3);x.moveTo(z*.3,-z*.3);x.lineTo(-z*.3,z*.3);x.stroke()}
      else if(k2==='skull'){x.fillStyle='#eceff1';x.strokeStyle='#263238';x.lineWidth=z*.05;x.beginPath();x.arc(0,-z*.06,z*.3,0,TAU);x.fill();x.stroke();rr(-z*.17,z*.12,z*.34,z*.24,z*.06);x.fill();x.stroke();x.fillStyle='#263238';for(const q of[-1,1]){x.beginPath();x.arc(q*z*.12,-z*.04,z*.085,0,TAU);x.fill()}x.beginPath();x.moveTo(0,z*.06);x.lineTo(z*.05,z*.14);x.lineTo(-z*.05,z*.14);x.fill();x.fillRect(-z*.07,z*.22,z*.025,z*.12);x.fillRect(z*.045,z*.22,z*.025,z*.12)}
      else if(k2==='x2'||k2==='back'){x.font=`700 ${z*.55}px Georgia,'Times New Roman',serif`;x.textAlign='center';x.textBaseline='middle';x.lineWidth=z*.07;x.strokeStyle='#5d4012';x.fillStyle=k2==='x2'?'#e2b93b':'#6d8fb0';const tx=k2==='x2'?'×2':'↩';x.strokeText(tx,0,z*.03);x.fillText(tx,0,z*.03)}
      else if(pics[k2])x.drawImage(pics[k2],-z*.42,-z*.42,z*.84,z*.84);x.restore()};
    const coin=(px,py,n)=>{for(let i=0;i<Q(n);i++)add({kind:'leaf',x:px,y:py,vx:rand(-3.4,3.4)*s,vy:rand(-7,-2.5)*s,g:11*s,size:s*rand(.07,.12),max:rand(.9,1.5),rot:rand(0,6),vr:rand(-14,14),col:i%3?'#ffd54f':'#ffb300'})};
    let shk=0;
    E={dur:D,frame(t,dt){const inn=seg(t,0,IN-.1),outq=easeI(seg(t,D-.6,D-.05));shk=Math.max(0,shk-dt*1.6);
      const env=clamp(t/.4)*(1-seg(t,D-.6,D-.1));x.fillStyle=`rgba(20,11,4,${.64*env})`;x.fillRect(b0.left,b0.top,b0.width,b0.height);
      const home=L[0].a,gr=inn<1?Math.max(.001,1+2.7*Math.pow(inn-1,3)+1.7*Math.pow(inn-1,2)):1,zz=Math.max(.12,gr*(1-outq*.88)),kk=clamp(ease(inn)*(1-outq));
      const mx=lerp(home.x,cx0,kk)+rand(-1,1)*shk*s*.12,my=lerp(home.y,cy0,kk);
      if(inn>.5)once('land',()=>{smp('shield4',.7,.8)});
      let cur=null;for(const o of L)if(t>=o.t)cur=o;const lt=cur?t-cur.t:-1;
      const win=cur&&lt>3.1&&cur.out!=='lose'&&cur.out!=='back',bad=cur&&lt>3.1&&cur.out==='lose';
      /* body: a walnut chess cabinet - checkered inlay, gold trim, a crown on top, ivory reels */
      x.save();x.globalAlpha=1-seg(t,D-.2,D-.05);x.translate(mx,my);x.scale(zz,zz);
      const top=-Hh/2+s*.5,bh=Hh-s*.5;
      if(win||bad){x.save();x.globalCompositeOperation='lighter';softBlob(x,0,0,W*.95,bad?'rgba(255,40,40,A)':'rgba(255,205,90,A)',.45+.15*Math.sin(t*10));x.restore()}
      x.shadowColor='rgba(0,0,0,.7)';x.shadowBlur=s*.4;x.shadowOffsetY=s*.12;
      const wood=x.createLinearGradient(-W/2,top,W/2,top+bh);wood.addColorStop(0,'#6b4426');wood.addColorStop(.45,'#43291a');wood.addColorStop(1,'#26160b');
      x.fillStyle=wood;rr(-W/2,top,W,bh,s*.24);x.fill();x.shadowBlur=0;x.shadowOffsetY=0;
      x.save();rr(-W/2,top,W,bh,s*.24);x.clip();x.globalAlpha=.16;x.strokeStyle='#a1785a';x.lineWidth=s*.022;
        for(let i=0;i<16;i++){const yy=top+bh*(i+.5)/16;x.beginPath();x.moveTo(-W/2,yy);x.bezierCurveTo(-W/6,yy+s*.1*Math.sin(i*1.7),W/6,yy-s*.1*Math.cos(i*1.3),W/2,yy+s*.04);x.stroke()}
        x.globalAlpha=.25;const sh2=x.createLinearGradient(-W/2,0,W/2,0);sh2.addColorStop(0,'rgba(255,230,190,.5)');sh2.addColorStop(.25,'rgba(255,230,190,0)');sh2.addColorStop(1,'rgba(0,0,0,.4)');x.fillStyle=sh2;x.fillRect(-W/2,top,W,bh);x.restore();
      /* checkered inlay band: exact squares, light/dark like the board */
      {const n=12,cs=(W-s*.5)/n,m=Math.round((bh-s*.5)/cs),fx=-cs*n/2,fy=top+(bh-cs*m)/2;
        for(let i=0;i<n;i++)for(let j=0;j<m;j++){if(j>0&&j<m-1&&i>0&&i<n-1)continue;x.fillStyle=(i+j)%2?'#2b1a0d':'#efe3c8';x.fillRect(fx+i*cs,fy+j*cs,cs+.5,cs+.5)}
        x.strokeStyle='#c9a227';x.lineWidth=s*.025;x.strokeRect(fx+cs,fy+cs,cs*(n-2),cs*(m-2));x.strokeRect(fx,fy,cs*n,cs*m);
        /* brass studs on the band: they chase round when it wins or loses */
        const pts=[];for(let i=1;i<n;i++)pts.push([fx+i*cs,fy+cs*.5]);for(let j=1;j<m;j++)pts.push([fx+cs*(n-.5),fy+j*cs]);for(let i=n-1;i>0;i--)pts.push([fx+i*cs,fy+cs*(m-.5)]);for(let j=m-1;j>0;j--)pts.push([fx+cs*.5,fy+j*cs]);
        pts.forEach(([px,py],i)=>{const on=(Math.floor(t*(win||bad?16:5))+i)%4===0;x.fillStyle=on?(bad?'#ff5252':'#fff3b0'):'#8a6a12';if(on&&!LOWF){x.shadowColor=bad?'#ff1744':'#ffd54f';x.shadowBlur=s*.15}x.beginPath();x.arc(px,py,s*.05,0,TAU);x.fill();x.shadowBlur=0})}
      const gold=x.createLinearGradient(0,top,0,top+bh);gold.addColorStop(0,'#fff1a8');gold.addColorStop(.3,'#d4af37');gold.addColorStop(.7,'#8a6a12');gold.addColorStop(1,'#e8c860');
      x.strokeStyle=gold;x.lineWidth=s*.08;rr(-W/2,top,W,bh,s*.24);x.stroke();
      /* crown + plaque */
      {const cy=-Hh/2-s*.05,cw=W*.5;x.fillStyle=gold;x.strokeStyle='#6d5210';x.lineWidth=s*.04;x.lineJoin='round';
        x.beginPath();x.moveTo(-cw/2,cy+s*.55);x.lineTo(-cw/2-s*.1,cy-s*.35);x.lineTo(-cw*.25,cy+s*.05);x.lineTo(0,cy-s*.6);x.lineTo(cw*.25,cy+s*.05);x.lineTo(cw/2+s*.1,cy-s*.35);x.lineTo(cw/2,cy+s*.55);x.closePath();x.fill();x.stroke();
        for(const[px,py]of[[-cw/2-s*.1,cy-s*.35],[0,cy-s*.6],[cw/2+s*.1,cy-s*.35]]){x.fillStyle='#fff1a8';x.beginPath();x.arc(px,py,s*.1,0,TAU);x.fill();x.stroke()}
        for(const[px,c2]of[[-cw*.22,'#c62828'],[0,'#1565c0'],[cw*.22,'#2e7d32']]){x.fillStyle=c2;x.beginPath();x.arc(px,cy+s*.3,s*.07,0,TAU);x.fill()}
        x.fillStyle='#1b120b';rr(-W*.3,cy+s*.5,W*.6,s*.62,s*.12);x.fill();x.strokeStyle=gold;x.lineWidth=s*.04;x.stroke();
        x.font=`700 ${s*.44}px Georgia,'Times New Roman',serif`;x.textAlign='center';x.textBaseline='middle';x.fillStyle=gold;x.shadowColor='rgba(255,200,80,.8)';x.shadowBlur=s*.15;x.fillText('Д Е П',0,cy+s*.83);x.shadowBlur=0}
      /* the slot for the piece */
      x.fillStyle='#0d0804';rr(-s*.62,-Hh/2+s*1.36,s*1.24,s*.18,s*.09);x.fill();x.strokeStyle='#d4af37';x.lineWidth=s*.035;x.stroke();
      /* reels: ivory plaques in gold frames */
      const cell=s*1.12,ry=s*.12;for(let r=0;r<3;r++){const rx0=(r-1)*s*1.3;x.save();rr(rx0-s*.56,ry-s*.74,s*1.12,s*1.48,s*.12);
        const iv=x.createLinearGradient(rx0-s*.56,0,rx0+s*.56,0);iv.addColorStop(0,'#e4d6b8');iv.addColorStop(.5,'#fbf5e6');iv.addColorStop(1,'#e0d0ae');x.fillStyle=iv;x.fill();x.clip();
        if(cur){const a=cur.reels[r],stop=2.0+r*.5,q=seg(lt,.95,stop),n=a.length-2,p=(1-Math.pow(1-q,2.2))*n+(q>=1&&lt<stop+.18?Math.sin(seg(lt,stop,stop+.18)*Math.PI)*.12:0);if(lt>.95&&lt<stop)once('tk'+cur.t+r+Math.floor(p),()=>H.tone(700+r*120,.03,{type:'square',g:.012}));if(lt>=stop)once('st'+cur.t+r,()=>{smp('shield'+(1+r),.5,1.2);shk=Math.max(shk,.35)});
          for(let j=Math.floor(p)-1;j<=Math.ceil(p)+1;j++)if(a[j])sym(a[j],rx0,ry+(p-j)*cell,cell);}
        else for(let j=-1;j<=1;j++)sym(['x2','skull','wq','bq','x2'][(r+j+2)%5],rx0,ry+j*cell,cell);
        const sh=x.createLinearGradient(0,ry-s*.75,0,ry+s*.75);sh.addColorStop(0,'rgba(40,25,10,.65)');sh.addColorStop(.3,'rgba(40,25,10,0)');sh.addColorStop(.7,'rgba(40,25,10,0)');sh.addColorStop(1,'rgba(40,25,10,.65)');x.fillStyle=sh;x.fillRect(rx0-s*.6,ry-s*.8,s*1.2,s*1.6);x.restore();
        x.strokeStyle=gold;x.lineWidth=s*.06;rr(rx0-s*.56,ry-s*.74,s*1.12,s*1.48,s*.12);x.stroke()}
      /* pay line with little diamonds */
      {const c2=bad?'#ff1744':win?'#ffe066':'rgba(183,28,28,.8)';x.strokeStyle=c2;x.lineWidth=s*.035;x.beginPath();x.moveTo(-W*.43,ry);x.lineTo(W*.43,ry);x.stroke();x.fillStyle=c2;for(const q of[-1,1]){x.save();x.translate(q*W*.45,ry);x.rotate(Math.PI/4);x.fillRect(-s*.07,-s*.07,s*.14,s*.14);x.restore()}}
      /* tray: green felt like a club chess table */
      x.fillStyle='#1b120b';rr(-W*.34,Hh/2-s*.98,W*.68,s*.66,s*.14);x.fill();x.strokeStyle=gold;x.lineWidth=s*.045;x.stroke();
      {const fe=x.createLinearGradient(0,Hh/2-s*.9,0,Hh/2-s*.4);fe.addColorStop(0,'#0e3b1a');fe.addColorStop(1,'#1f6b35');x.fillStyle=fe;rr(-W*.31,Hh/2-s*.9,W*.62,s*.5,s*.1);x.fill()}
      /* lever: a brass rod with an ivory pawn for a knob */
      {const pl=cur?Math.sin(seg(lt,.62,1.1)*Math.PI):0;x.save();x.translate(W/2+s*.12,s*.2);x.fillStyle='#3e2a17';rr(-s*.16,-s*.22,s*.32,s*.54,s*.08);x.fill();x.strokeStyle=gold;x.lineWidth=s*.03;x.stroke();x.rotate(.15+pl*1.9);
        const rod=x.createLinearGradient(-s*.06,0,s*.06,0);rod.addColorStop(0,'#8a6a12');rod.addColorStop(.5,'#fff1a8');rod.addColorStop(1,'#8a6a12');x.strokeStyle=rod;x.lineWidth=s*.1;x.lineCap='round';x.beginPath();x.moveTo(0,0);x.lineTo(0,-s*1.3);x.stroke();
        if(pics.wp)x.drawImage(pics.wp,-s*.3,-s*1.78,s*.6,s*.6);x.restore();if(cur&&lt>.66)once('lv'+cur.t,()=>{smp('draw',.4);H.noise(.15,{f:400,g:.3})})}
      x.restore();
      /* the thrown pieces and what comes out */
      const slotY=my-Hh/2+s*1.08,trayY=my+Hh/2-s*.65;
      for(const o of L){const q=t-o.t;
        if(q<0){drawPiece(x,o.img,o.a.x,o.a.y,s);continue}
        if(q<.6){const k2=ease(q/.6);drawPiece(x,o.img,lerp(o.a.x,mx,k2),lerp(o.a.y,slotY,k2)-Math.sin(k2*Math.PI)*s*1.4,s*(1-.55*easeI(q/.6)),{rot:k2*TAU*1.5,glow:'#ffd54f'});once('fly'+o.t,()=>smp('swing2',.4))}
        else if(q<3.15)once('in'+o.t,()=>{H.tone(1500,.12,{type:'triangle',g:.08});H.tone(2000,.25,{type:'triangle',g:.07,delay:.1})});
        else{const e=q-3.15;
          if(o.out==='lose'){once('L'+o.t,()=>{shk=1;smp('break',.9,.8);smp('kill',.5,.7);[300,240,180,120].forEach((f,i)=>H.tone(f,.3,{type:'sawtooth',g:.05,delay:i*.14}));
              for(let i=0;i<Q(50);i++)add({kind:i%2?'rock':'soft',x:mx+rand(-.8,.8)*s,y:trayY,vx:rand(-3,3)*s,vy:rand(-4,-.5)*s,g:8*s,size:i%2?rand(.04,.1)*s:s*.25,max:rand(.6,1.3),vr:rand(-9,9),col:i%2?(o.p.color==='w'?'#eee':'#333'):'rgba(60,50,50,.45)'})});
            if(e<.5){x.save();x.globalAlpha=.4*(1-e/.5);x.fillStyle='#ff1744';x.fillRect(b0.left,b0.top,b0.width,b0.height);x.restore()}}
          else{once('W'+o.t,()=>{if(o.out!=='back'){coin(mx,trayY,60);[523,659,784,1047,1319,1568].forEach((f,i)=>H.tone(f,.28,{type:'triangle',g:.08,delay:i*.08}))}else H.tone(440,.3,{type:'triangle',g:.06})});
            if(o.out!=='back'&&e<1.1&&Math.random()<dt*25)coin(mx,trayY,2);
            const fly=(img,to,d)=>{const k2=ease(seg(e,d,d+.7));if(committed)return;if(e<d)return;drawPiece(x,img,lerp(mx,to.x,k2),lerp(trayY,to.y,k2)-Math.sin(k2*Math.PI)*s*1.6,s*lerp(.5,1,k2)*(1+Math.sin(k2*Math.PI)*.5),{rot:(1-k2)*-TAU,glow:k2<1?'#ffd54f':null});if(k2>=1)once('ld'+to.x+to.y+o.t,()=>{smp('shield2',.5);for(let i=0;i<Q(16);i++){const a=rand(0,TAU);add({kind:'dot',x:to.x,y:to.y,vx:Math.cos(a)*150,vy:Math.sin(a)*150,size:rand(1,3),max:.5,col:'#ffd54f',add:true})}})};
            if(o.out==='two'){fly(o.img,o.a,.05);fly(o.img,o.b,.3)}else fly(o.out==='up'?o.nimg:o.img,o.a,.1)}}}
      if(t>D-.62)doCommit();
      stepP(dt);drawP()}}}

  else if(k==='sun'&&res.sun){
    /* the clouds part and two shafts of sunlight pick out one piece of each side */
    const D=2.9,s=sz0,tg=['w','b'].map(c=>res.sun[c]).filter(Boolean).map(sq=>({sq,c:C(sq),p:X.board.g.get(sq)}));
    for(const o of tg)if(o.p){o.img=await loadImg(PIC(o.p.color,o.p.type));o.kimg=await loadImg(PIC(o.p.color,'k'))}
    setTimeout(()=>{rec('ev_sun',.8);rec('ev_sun2',.5)},450);
    const clouds=[];for(let i=0;i<10;i++)clouds.push({x:b0.left+b0.width*(i/9),y:b0.top-s*.2+rand(-.4,.4)*s,r:s*rand(1.1,1.8),d:i<5?-1:1});
    E={dur:D,frame(t,dt){const env=clamp(t/.4)*(1-seg(t,D-.5,D)),open=easeO(seg(t,.2,1.3));
      x.fillStyle=`rgba(255,190,70,${.13*env})`;x.fillRect(b0.left,b0.top,b0.width,b0.height);
      for(const o of tg){const k=easeO(seg(t,.5,1.2)),top=b0.top-s*1.6,w0=s*.55,w1=s*1.05;const g=x.createLinearGradient(0,top,0,o.c.y);g.addColorStop(0,`rgba(255,248,210,0)`);g.addColorStop(.5,`rgba(255,240,170,${.5*k*env})`);g.addColorStop(1,`rgba(255,226,120,${.75*k*env})`);
        x.fillStyle=g;x.beginPath();x.moveTo(o.c.x-w0,top);x.lineTo(o.c.x+w0,top);x.lineTo(o.c.x+w1/2,o.c.y+s*.4);x.lineTo(o.c.x-w1/2,o.c.y+s*.4);x.closePath();x.fill();
        x.save();x.globalCompositeOperation='lighter';x.globalAlpha=k*env;softBlob(x,o.c.x,o.c.y,s*(1.1+.08*Math.sin(t*6)),'rgba(255,210,90,A)',.75);
        x.translate(o.c.x,o.c.y);x.rotate(t*.6);for(let i=0;i<8;i++){x.rotate(Math.PI/4);const L=s*(.75+.15*Math.sin(t*5+i));const gr=x.createLinearGradient(0,0,L,0);gr.addColorStop(0,'rgba(255,250,220,.75)');gr.addColorStop(1,'rgba(255,250,220,0)');x.fillStyle=gr;x.beginPath();x.moveTo(0,-s*.04);x.lineTo(L,0);x.lineTo(0,s*.04);x.fill()}x.restore();
        if(k>.2&&Math.random()<dt*25*env)add({kind:'dot',x:o.c.x+rand(-.5,.5)*s,y:rand(top,o.c.y),vy:rand(5,25),vx:rand(-6,6),size:rand(1,2.2),max:1.2,col:'#fff5c4',add:true});
        /* the piece turns into a golden king for a moment: next move it may step like one */
        const km=Math.sin(seg(t,1.15,2.35)*Math.PI),yy=o.c.y-Math.sin(k*Math.PI)*s*.08;
        if(o.img&&k>0)drawPiece(x,o.img,o.c.x,yy,s,{glow:'#ffd54f',a:k*env*(1-km)});
        if(o.kimg&&km>0){x.save();x.filter='sepia(.7) saturate(2.4) brightness(1.2)';drawPiece(x,o.kimg,o.c.x,yy-km*s*.05,s*(1+km*.08),{glow:'#ffd54f',a:km*env});x.restore()}}
      for(const c of clouds){x.save();x.globalAlpha=.75*env*(1-open*.6);softBlob(x,c.x+c.d*open*s*3.5,c.y-open*s*.6,c.r,'rgba(235,238,245,A)',.9);x.restore()}
      if(t>.5)once('shine',()=>{});if(t>D-.55)doCommit();stepP(dt);drawP()}}}

  else if(k==='lane'&&res.lane){
    /* a rainbow is painted from one edge of the board to the other */
    const D=2.8,s=sz0,L=res.lane,sq=[0,1,2,3,4,5,6,7].map(j=>L.axis==='r'?sqN8(j,L.idx):sqN8(L.idx,j)).map(C).sort((a,b)=>L.axis==='r'?a.x-b.x:a.y-b.y);
    const A0=sq[0],A1=sq[7],dir=Math.random()<.5;const P0=dir?A0:A1,P1=dir?A1:A0,hor=L.axis==='r'?Math.abs(A1.x-A0.x)>1:Math.abs(A1.x-A0.x)>1;
    const COLS=['#ff3b30','#ff9500','#ffcc00','#34c759','#30b0ff','#5856d6','#af52de'];
    setTimeout(()=>rec('ev_lane',.8),200);
    E={dur:D,frame(t,dt){const k=ease(seg(t,.2,1.5)),fade=1-seg(t,D-.6,D-.1);
      const hx=lerp(P0.x,P1.x,k),hy=lerp(P0.y,P1.y,k),vx=P1.x-P0.x,vy=P1.y-P0.y,len=Math.hypot(vx,vy)||1,nx=-vy/len,ny=vx/len,ext=s*.5;
      const sx=P0.x-vx/len*ext,sy=P0.y-vy/len*ext,ex=hx+(k>=1?vx/len*ext:0),ey=hy+(k>=1?vy/len*ext:0);
      x.save();x.globalAlpha=(.55+.35*(1-seg(t,1.5,D-.6)))*fade;for(let i=0;i<7;i++){const o=(i-3)*s/7;x.strokeStyle=COLS[i];x.lineWidth=s/7+1;x.lineCap='butt';x.beginPath();x.moveTo(sx+nx*o,sy+ny*o);x.lineTo(ex+nx*o,ey+ny*o);x.stroke()}x.restore();
      x.save();x.globalCompositeOperation='lighter';x.globalAlpha=.35*fade;x.strokeStyle='#fff';x.lineWidth=s*.12;x.beginPath();x.moveTo(sx,sy);x.lineTo(ex,ey);x.stroke();x.restore();
      if(k<1){x.save();x.globalCompositeOperation='lighter';softBlob(x,hx,hy,s*.8,'rgba(255,255,255,A)',.9);x.restore();for(let i=0;i<3;i++){const c=COLS[Math.floor(Math.random()*7)];add({kind:'dot',x:hx+rand(-.4,.4)*s,y:hy+rand(-.4,.4)*s,vx:rand(-90,90),vy:rand(-120,30),g:120,size:rand(1.5,3.2),max:rand(.5,1),col:c,add:true})}}
      if(t>D-.6)doCommit();stepP(dt);drawP()}}}

  else if(k==='bubble'&&res.bub){
    /* soap bubbles rise from below; the big ones settle around the chosen pieces */
    const D=2.9,s=sz0,tg=res.bub.map(sq=>({sq,c:C(sq),x0:rand(b0.left,b0.right),t0:rand(.15,.6)}));
    const small=[];for(let i=0;i<Q(40);i++)small.push({x:rand(b0.left,b0.right),y:b0.bottom+rand(0,s*2),r:rand(.08,.22)*s,v:rand(70,170),ph:rand(0,6)});
    const bub=(cx,cy,r,a)=>{x.save();x.globalAlpha=a;const g=x.createRadialGradient(cx,cy,r*.55,cx,cy,r);g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(.6,'rgba(160,220,255,.25)');g.addColorStop(.82,'rgba(255,170,240,.45)');g.addColorStop(.94,'rgba(255,255,255,.8)');g.addColorStop(1,'rgba(255,255,255,0)');
      x.fillStyle=g;x.beginPath();x.arc(cx,cy,r,0,TAU);x.fill();x.fillStyle='rgba(255,255,255,.9)';x.beginPath();x.ellipse(cx-r*.38,cy-r*.42,r*.16,r*.09,-.6,0,TAU);x.fill();x.restore()};
    /* soap bubbles: own sound, made right here (quick sine blips that glide upwards) */
    const blip=(d,f)=>{H.tone(f,.14,{type:'sine',f2:f*1.9,g:.05,att:.004,delay:d});H.tone(f*2.02,.08,{type:'sine',f2:f*3.4,g:.015,att:.004,delay:d+.01})};
    for(let i=0;i<14;i++)blip(.1+i*.13+rand(0,.08),rand(380,900));
    E={dur:D,frame(t,dt){const fade=1-seg(t,D-.5,D);
      for(const b of small){b.y-=b.v*dt;bub(b.x+Math.sin(t*2+b.ph)*s*.15,b.y,b.r,.8*fade)}
      for(const o of tg){const q=ease(seg(t,o.t0,o.t0+1.4)),y=lerp(b0.bottom+s,o.c.y,q),xx=lerp(o.x0,o.c.x,q)+Math.sin(t*3+o.t0*9)*s*.15*(1-q),r=s*.48*(1+.04*Math.sin(t*7))*(q<1?1:1+Math.sin(seg(t,o.t0+1.4,o.t0+1.7)*Math.PI)*.08);
        if(q>=1)once('b'+o.sq,()=>{H.tone(rand(500,650),.22,{type:'sine',f2:rand(1000,1300),g:.07,att:.004});H.tone(260,.18,{type:'triangle',f2:180,g:.03,delay:.04})});bub(xx,y,r,fade)}
      if(t>D-.5)doCommit();stepP(dt);drawP()}}}

  else if(k==='pop'){
    /* the bubble bursts and the attacker bounces back to where it came from */
    const D=1.05,s=sz0,mvp=moves[0],a=C(mvp.from),b=C(mvp.to),img=im(mvp.p),at=C(res.at),vimg=await loadImg(PIC(res.victim.color,res.victim.type));hide(mvp.from);
    /* the pop: a tiny burst and a falling blip */
    H.noise(.06,{type:'bandpass',f:2600,q:1.2,g:.5,att:.001});H.tone(1700,.12,{type:'sine',f2:380,g:.09,att:.002});H.tone(900,.25,{type:'triangle',f2:1400,g:.03,delay:.05});
    E={dur:D,frame(t,dt){once('burst',()=>{for(let i=0;i<Q(28);i++){const g2=rand(0,TAU),v=rand(80,300);add({kind:'dot',x:at.x+Math.cos(g2)*s*.45,y:at.y+Math.sin(g2)*s*.45,vx:Math.cos(g2)*v,vy:Math.sin(g2)*v,g:300,size:rand(1,2.5),max:rand(.3,.6),col:i%2?'#bfe9ff':'#ffd1f3'})}});
      const r=seg(t,0,.35);if(r<1){x.save();x.globalAlpha=1-r;x.strokeStyle='#e1f5fe';x.lineWidth=s*.05*(1-r);x.beginPath();x.arc(at.x,at.y,s*(.45+r*.5),0,TAU);x.stroke();x.restore()}
      if(!committed){drawPiece(x,vimg,at.x,at.y,s,{a:seg(t,0,.2)});const q=seg(t,.05,.75);drawPiece(x,img,lerp(a.x,b.x,easeO(q)),lerp(a.y,b.y,easeO(q))-Math.sin(q*Math.PI)*s*.7,s,{rot:Math.sin(q*Math.PI)*.6})}
      if(t>.8)doCommit();stepP(dt);drawP()}}}

  else if(k==='coron'&&adds.length){
    /* bells ring, a golden crown floats down from the sky onto the pawn, a flash, and a queen stands there */
    const D=3.2,s=sz0,L=adds.map(c=>({c,at:C(c.sq),pawn:im(kills.find(q=>q.sq===c.sq).p),queen:im(c.p),d:rand(0,.25)}));L.forEach(o=>hide(o.c.sq));
    rec('ev_sun2',.75);setTimeout(()=>rec('ev_sun2',.5,1.26),700);setTimeout(()=>{rec('ev_sun',.7);rec('ev_lane',.35,1.2)},1450);
    const crown=(cx,cy,w,a,r)=>{x.save();x.globalAlpha=a;x.translate(cx,cy);x.rotate(r);x.lineJoin='round';
      const g=x.createLinearGradient(0,-w*.45,0,w*.35);g.addColorStop(0,'#fff6c2');g.addColorStop(.45,'#f2c94c');g.addColorStop(1,'#a8770f');x.fillStyle=g;x.strokeStyle='#6b4b06';x.lineWidth=w*.05;x.shadowColor='#ffd54f';x.shadowBlur=w*.45;
      x.beginPath();x.moveTo(-w/2,w*.3);x.lineTo(-w*.56,-w*.28);x.lineTo(-w*.27,-w*.02);x.lineTo(0,-w*.45);x.lineTo(w*.27,-w*.02);x.lineTo(w*.56,-w*.28);x.lineTo(w/2,w*.3);x.closePath();x.fill();x.shadowBlur=0;x.stroke();
      x.fillStyle='#f2c94c';x.fillRect(-w/2,w*.22,w,w*.14);x.strokeRect(-w/2,w*.22,w,w*.14);
      for(const[px,py]of[[-w*.56,-w*.28],[0,-w*.45],[w*.56,-w*.28]]){x.fillStyle='#fffbe0';x.beginPath();x.arc(px,py,w*.07,0,TAU);x.fill();x.stroke()}
      for(const[px,c2]of[[-w*.24,'#d32f2f'],[0,'#1e88e5'],[w*.24,'#43a047']]){x.fillStyle=c2;x.beginPath();x.arc(px,w*.29,w*.05,0,TAU);x.fill()}
      x.restore()};
    E={dur:D,frame(t,dt){const env=clamp(t/.4)*(1-seg(t,D-.6,D));
      x.fillStyle=`rgba(30,18,0,${.45*env})`;x.fillRect(b0.left,b0.top,b0.width,b0.height);
      for(const o of L){const q=seg(t,.3+o.d,1.45+o.d),y=lerp(-s*1.5,o.at.y-s*.62,easeO(q)),sway=Math.sin(t*3+o.d*9)*s*.25*(1-q),on=seg(t,1.45+o.d,1.75+o.d),morph=seg(t,1.55+o.d,1.95+o.d);
        /* a shaft of light */
        {const k=clamp(t/.5)*(1-seg(t,2.2,2.8));const g=x.createLinearGradient(0,b0.top-s*3,0,o.at.y+s*.5);g.addColorStop(0,'rgba(255,240,180,0)');g.addColorStop(1,`rgba(255,215,90,${.55*k})`);x.fillStyle=g;x.beginPath();x.moveTo(o.at.x-s*.3,b0.top-s*3);x.lineTo(o.at.x+s*.3,b0.top-s*3);x.lineTo(o.at.x+s*.65,o.at.y+s*.5);x.lineTo(o.at.x-s*.65,o.at.y+s*.5);x.closePath();x.fill()}
        if(q>0&&q<1&&Math.random()<dt*40)add({kind:'dot',x:o.at.x+sway+rand(-.3,.3)*s,y:y+rand(-.1,.3)*s,vx:rand(-15,15),vy:rand(10,50),size:rand(1.3,2.8),max:rand(.5,1),col:'#ffe082',add:true});
        if(on>0)once('land'+o.c.sq,()=>{shakeB(2,180);for(let i=0;i<Q(50);i++){const a=rand(0,TAU),v=rand(80,320);add({kind:'dot',x:o.at.x,y:o.at.y-s*.2,vx:Math.cos(a)*v,vy:Math.sin(a)*v-60,g:120,size:rand(1.5,3.5),max:rand(.5,1.1),col:i%3?'#ffd54f':'#fff',add:true})}});
        {const f=seg(t,1.5+o.d,1.9+o.d);if(f>0&&f<1){x.save();x.globalCompositeOperation='lighter';softBlob(x,o.at.x,o.at.y,s*(.6+f*1.6),'rgba(255,240,190,A)',.85*(1-f));x.restore()}}
        if(!committed){if(morph<1)drawPiece(x,o.pawn,o.at.x,o.at.y-Math.sin(on*Math.PI)*s*.08,s,{a:1-morph,glow:t>1?'#ffd54f':null});if(morph>0)drawPiece(x,o.queen,o.at.x,o.at.y,s*(1+Math.sin(morph*Math.PI)*.12),{a:morph,glow:'#ffd54f'})}
        if(q>0)crown(o.at.x+sway,y,s*.62*(1-on*.35),(1-seg(t,1.7+o.d,2.1+o.d))*Math.min(1,q*4),Math.sin(t*2+o.d)*.15*(1-q))}
      if(t>2.1)doCommit();stepP(dt);drawP()}}}

  else if(k==='hint'){
    /* a warm light bulb lights up over the board: it flickers on, glows, sends rays, and an owl-shaped whisper of light goes to the side that gets the hint */
    const D=2.6,s=sz0,cx=b0.left+b0.width/2,cy=b0.top+b0.height*.45,side=res.hint&&res.hint.c,toY=(side==='w')!==!!X.board.flip?b0.bottom:b0.top;
    rec('ev_sun2',.55,1.35);setTimeout(()=>rec('ev_lane',.4,1.5),650);
    const bulb=(a,on,sc)=>{const w=s*1.3*sc;x.save();x.globalAlpha=a;x.translate(cx,cy);
      if(on>0){x.save();x.globalCompositeOperation='lighter';softBlob(x,0,-w*.15,w*(1.4+on*.6),'rgba(255,225,120,A)',.55*on);x.restore()}
      const g=x.createRadialGradient(-w*.12,-w*.3,w*.05,0,-w*.15,w*.55);g.addColorStop(0,on>0?'#fffbe6':'#f4f1e6');g.addColorStop(.6,on>0?`rgba(255,${200+on*40|0},90,1)`:'#d8d2bf');g.addColorStop(1,on>0?'#e0a020':'#9e977f');
      x.fillStyle=g;x.strokeStyle='#5d4a1f';x.lineWidth=w*.035;x.beginPath();x.arc(0,-w*.18,w*.42,Math.PI*.78,Math.PI*2.22);x.quadraticCurveTo(w*.22,w*.18,w*.18,w*.33);x.lineTo(-w*.18,w*.33);x.quadraticCurveTo(-w*.22,w*.18,-w*.3,w*.1);x.closePath();x.fill();x.stroke();
      x.strokeStyle=on>0?'#fff3c0':'#8a7a50';x.lineWidth=w*.03;x.beginPath();x.moveTo(-w*.1,w*.3);x.lineTo(-w*.07,-w*.1);x.quadraticCurveTo(0,-w*.25,w*.07,-w*.1);x.lineTo(w*.1,w*.3);x.stroke();
      const m=x.createLinearGradient(-w*.2,0,w*.2,0);m.addColorStop(0,'#7a6a48');m.addColorStop(.5,'#d9cfb0');m.addColorStop(1,'#6b5b3a');x.fillStyle=m;x.strokeStyle='#3e3220';x.lineWidth=w*.025;
      for(let i=0;i<3;i++){x.beginPath();x.roundRect?x.roundRect(-w*.19+i*w*.015,w*.34+i*w*.085,w*.38-i*w*.03,w*.075,w*.03):x.rect(-w*.19,w*.34+i*w*.085,w*.38,w*.075);x.fill();x.stroke()}
      x.fillStyle='#3e3220';x.beginPath();x.arc(0,w*.62,w*.07,0,Math.PI);x.fill();x.restore()};
    E={dur:D,frame(t,dt){const env=clamp(t/.3)*(1-seg(t,D-.5,D));
      x.fillStyle=`rgba(10,8,2,${.5*env*(1-seg(t,.9,1.6)*.5)})`;x.fillRect(b0.left,b0.top,b0.width,b0.height);
      const fl=t<.55?0:t<.95?(Math.sin(t*90)>.2?1:.15):1,on=fl*clamp((t-.55)/.5)*(1-seg(t,D-.6,D)),sc=easeO(clamp(t/.45))*(1+Math.sin(seg(t,.95,1.3)*Math.PI)*.12);
      if(t>=.95)once('ding',()=>{for(let i=0;i<Q(40);i++){const a=rand(0,TAU),v=rand(90,260);add({kind:'dot',x:cx,y:cy-s*.2,vx:Math.cos(a)*v,vy:Math.sin(a)*v,size:rand(1.5,3),max:rand(.5,1),col:i%2?'#ffe082':'#fff',add:true})}});
      if(on>.5){x.save();x.globalCompositeOperation='lighter';x.translate(cx,cy-s*.25);x.rotate(t*.6);for(let i=0;i<12;i++){x.rotate(TAU/12);const g=x.createLinearGradient(0,0,0,-s*3.2);g.addColorStop(0,`rgba(255,220,110,${.35*on})`);g.addColorStop(1,'rgba(255,220,110,0)');x.fillStyle=g;x.beginPath();x.moveTo(-s*.08,-s*.6);x.lineTo(s*.08,-s*.6);x.lineTo(s*.25,-s*3.2);x.lineTo(-s*.25,-s*3.2);x.closePath();x.fill()}x.restore()}
      /* the idea flies to the player who stands worse */
      const fq=seg(t,1.6,2.25);if(fq>0&&fq<1&&side){const yy=lerp(cy,toY,easeI(fq));x.save();x.globalCompositeOperation='lighter';softBlob(x,cx,yy,s*.5,'rgba(255,230,140,A)',.9*(1-fq*.4));x.restore();if(Math.random()<dt*60)add({kind:'dot',x:cx+rand(-.2,.2)*s,y:yy,vx:rand(-20,20),vy:rand(-20,20),size:rand(1.4,2.6),max:.6,col:'#ffe082',add:true})}
      bulb(env*(1-seg(t,1.5,2.1)*.85),on,sc*(1-seg(t,1.6,2.2)*.4));
      if(t>1)doCommit()}}}
  /* anything else: pieces slide to their new places */
  if(!E){const D=1.4;const mv2=moves.map(c=>({c,a:C(c.from),b:C(c.to),img:im(c.p)}));mv2.forEach(h=>hide(h.c.from));
    E={dur:D,frame(t,dt){for(const h of mv2)arcPiece(h.img,h.a,h.b,t,.2,.9,S()*.4,0);if(t>.95)doCommit()}}}
  /* run (a hidden tab gets no animation frames, so fall back to a timer there) */
  const next=cb=>document.hidden?setTimeout(()=>cb(performance.now()),40):requestAnimationFrame(cb);
  await new Promise(res2=>{let t0=null,last=0;const f=now=>{if(t0===null){t0=now;last=now}const sp=(X.speed||1)*(window.FX_SPEED||1);const t=(now-t0)/1000*sp+(window.FX_SEEK||0),dt=Math.min(.05,(now-last)/1000)*sp;last=now;
      x.clearRect(0,0,innerWidth,innerHeight);try{E.frame(t,dt)}catch(e){console.warn('fx',e);doCommit();return res2()}
      if(t>=E.dur){doCommit();return res2()}next(f)};next(f)});
  removeEventListener('resize',fit);removeEventListener('touchmove',noScroll);removeEventListener('wheel',noScroll);cv.remove();hidden.forEach(e=>e.style.visibility='');doCommit();
}
window.STORM_FX={play};
})();
