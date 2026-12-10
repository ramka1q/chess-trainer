/* ================= ШАХИ-БУРЯ: THE CHECKMATE FIGHT =================
   The only checkmate animation. One quiet second after the move, then every square snaps to red:
   the winner's pieces draw swords and rush the king, he blocks with a shield and strikes back,
   the shield breaks and he falls. Then everybody walks back home, the camera
   returns and the red melts away, so the last frame equals the real board. About 6 seconds, drawn on one canvas exactly over the 2D board.
   Only the pieces that really make the mate fight: the checking ones and those that guard the king's escape squares.
   Stalemate (pat:true): the king beats everybody back and survives.
   Bubble mate (a checker sits in a soap bubble): first the king runs at it and strikes twice, the bubble wobbles,
   then pops, the king is bounced back home and the piece is still there, pleased with itself. Then the usual fight.
   window.STORM_MATE.play({fen, kingSq, color, checkers, pat, board, H, alive}) -> Promise */
(function(){
'use strict';
const LOWM=(window.matchMedia&&matchMedia('(pointer:coarse)').matches)||innerWidth<760||(navigator.hardwareConcurrency||8)<=4;
const Q=n=>Math.max(1,Math.round(n*(LOWM?.5:1)));
const TAU=Math.PI*2,rand=(a,b)=>a+Math.random()*(b-a),clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),lerp=(a,b,k)=>a+(b-a)*k;
const ease=k=>k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2,easeO=k=>1-Math.pow(1-k,3),easeI=k=>k*k*k;
const seg=(t,a,b)=>clamp((t-a)/(b-a));
const angLerp=(a,b,k)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*k;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
/* the piece pictures are SVG: draw each one once into a bitmap, so a frame stays cheap */
function sprite(src){return new Promise(r=>{const im=new Image();im.onload=()=>{const c=document.createElement('canvas');c.width=c.height=256;c.getContext('2d').drawImage(im,0,0,256,256);r(c)};im.onerror=()=>r(null);im.src=src})}

/* ---------- weapons (unit = one square, the hand is at 0,0 and the blade points to +x) ---------- */
function drawSword(x,len,gold){
  x.lineJoin='round';
  const g=x.createLinearGradient(0,-.06,0,.06);g.addColorStop(0,'#ffffff');g.addColorStop(.5,'#cfd8dc');g.addColorStop(.52,'#90a4ae');g.addColorStop(1,'#eceff1');
  x.fillStyle=g;x.strokeStyle='#1b2226';x.lineWidth=.025;
  x.beginPath();x.moveTo(.08,-.055);x.lineTo(len-.12,-.045);x.lineTo(len,0);x.lineTo(len-.12,.045);x.lineTo(.08,.055);x.closePath();x.fill();x.stroke();
  x.fillStyle=gold?'#ffc928':'#8d6e63';x.beginPath();x.rect(.045,-.15,.06,.3);x.fill();x.stroke();
  x.fillStyle='#4e342e';x.beginPath();x.rect(-.1,-.035,.15,.07);x.fill();x.stroke();
  x.fillStyle=gold?'#ffc928':'#8d6e63';x.beginPath();x.arc(-.12,0,.05,0,TAU);x.fill();x.stroke();
}
function shieldPath(x){x.beginPath();x.moveTo(-.27,-.3);x.quadraticCurveTo(0,-.38,.27,-.3);x.quadraticCurveTo(.3,.12,0,.38);x.quadraticCurveTo(-.3,.12,-.27,-.3);x.closePath()}
function drawShield(x,cracks){
  x.lineJoin='round';const g=x.createLinearGradient(-.25,-.3,.25,.3);g.addColorStop(0,'#5c8fd6');g.addColorStop(1,'#1f4b8f');
  shieldPath(x);x.fillStyle=g;x.fill();x.lineWidth=.06;x.strokeStyle='#ffc928';x.stroke();x.lineWidth=.02;x.strokeStyle='#1b2226';x.stroke();
  x.fillStyle='#ffe082';x.fillRect(-.035,-.22,.07,.42);x.fillRect(-.14,-.11,.28,.07);
  x.strokeStyle='#0b1a30';x.lineWidth=.025;
  const C=[[[-.2,-.25],[-.05,-.08],[-.14,.06]],[[.22,-.2],[.06,-.02],[.12,.14]],[[0,.34],[-.04,.16],[.05,.02]]];
  for(let i=0;i<Math.min(cracks,3);i++){x.beginPath();C[i].forEach((p,j)=>j?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1]));x.stroke()}
}

/* ---------- recorded sword and shield sounds (see snd/CREDITS.txt) ---------- */
const FILES_S=['swing1','swing2','swing3','swing4','clash1','clash2','clash3','clash4','shield1','shield2','shield3','shield4','break','kill','draw','bh_drone','bh_open','bh_pulse','bh_drag','bh_eat','bh_close','ev_sun','ev_sun2','ev_lane','chat_scroll','chat_seal'];
const RAW={},BUF={};
function preload(){return Promise.all(FILES_S.map(n=>RAW[n]||(RAW[n]=fetch(`snd/${n}.mp3`).then(r=>r.ok?r.arrayBuffer():null).catch(()=>{delete RAW[n];return null}))))}
async function decode(ac){const a=ac();if(!a)return;await Promise.all(FILES_S.map(async n=>{if(BUF[n])return;const b=await RAW[n];if(b)try{BUF[n]=await a.decodeAudioData(b.slice(0))}catch(e){}}))}
function sample(ac,n,vol=.7,rate=1){const a=ac(),b=BUF[n];if(!a||!b)return false;const s=a.createBufferSource(),g=a.createGain();s.buffer=b;s.playbackRate.value=rate;g.gain.value=vol;s.connect(g).connect(a.destination);s.start();return true}

/* the pieces that make the mate (or the stalemate): checkers + guards of the squares the king could run to */
function crew(fen,kingSq,color,checkers){
  const g=new Chess(fen),s=new Set(checkers);g.remove(kingSq);const f=kingSq.charCodeAt(0)-97,r=+kingSq[1];
  for(let df=-1;df<=1;df++)for(let dr=-1;dr<=1;dr++){if(!df&&!dr)continue;const ff=f+df,rr=r+dr;if(ff<0||ff>7||rr<1||rr>8)continue;
    const sq=String.fromCharCode(97+ff)+rr,p=g.get(sq);if(p&&p.color!==color)continue; /* his own piece blocks this square */
    const at=attackersOf(g,sq,color).map(a=>a.sq);if(!at.some(q=>checkers.includes(q)))at.forEach(q=>s.add(q))}
  return[...s]}

/* ---------- timeline (seconds, the red snap is 0) ---------- */
const PLANS={mate:['block','block','counter','block','counter','hit','block','break','counter','hit'],mate1:['block','counter','block','hit','break','hit'],
  pat:['block','counter','block','block','counter','block','counter','block','counter','counter'],pat1:['block','counter','block','counter','block','counter']};
const T_RUN=.4,T_FIGHT=1.2,T_ALL=3.75,T_KILL=4.1,T_BACK=4.85,T_HOME=5.75,T_FADE=5.6,T_END=6.1;
const R_RING=1.6;

async function play(O){
  const B=document.getElementById('board');if(!B)return;
  const alive=O.alive||(()=>true);
  const PAT=!!O.pat,smp=(n,v,r)=>sample(O.H.ac,n,v,r),pick=(n,k)=>n+(1+Math.floor(Math.random()*k));
  /* one quiet second after the move */
  const ready=preload().then(()=>decode(O.H.ac)).catch(()=>{});await Promise.all([wait(1000),Promise.race([ready,wait(1400)])]);if(!alive())return;
  const r0=B.getBoundingClientRect();if(r0.top<0||r0.bottom>innerHeight){B.scrollIntoView({block:'center'});await wait(200)}
  const g=new Chess(O.fen),sqAt={},b0=B.getBoundingClientRect(),z0=b0.width/8;
  for(let i=0;i<64;i++){const r=O.board.sqs[i].getBoundingClientRect();sqAt[O.board.idxToSq(i)]={x:(r.left+r.width/2-b0.left)/z0,y:(r.top+r.height/2-b0.top)/z0}}
  const all=[];for(const sq in sqAt){const p=g.get(sq);if(p)all.push({sq,type:p.type,color:p.color,x:sqAt[sq].x,y:sqAt[sq].y})}
  const king=all.find(p=>p.sq===O.kingSq);if(!king)return;
  const imgs={};await Promise.all([...new Set(all.map(p=>p.color+p.type))].map(async k=>{imgs[k]=await sprite(PIC(k[0],k[1]))}));
  if(!alive())return;

  /* who fights: only the pieces that make the mate. A blocked-in stalemated king meets the nearest enemy */
  const team=new Set(crew(O.fen,O.kingSq,O.color,O.checkers||[]));
  let foes=all.filter(p=>p.color===O.color&&team.has(p.sq)).slice(0,9);
  if(!foes.length)foes=all.filter(p=>p.color===O.color).sort((a,b)=>Math.hypot(a.x-king.x,a.y-king.y)-Math.hypot(b.x-king.x,b.y-king.y)).slice(0,2);
  if(!foes.length)return;
  const solo=foes.length===1,PLAN=PLANS[(PAT?'pat':'mate')+(solo?'1':'')],STEP=2.5/PLAN.length,LUNGE=solo?.4:.48,KB=solo?.36:.5;
  const F=new Set([king,...foes]),rest=all.filter(p=>!F.has(p));
  /* the fight happens a little inside the board, so a king in the corner has room for everybody */
  const cx=clamp(king.x,2.2,5.8),cy=clamp(king.y,2.2,5.8);
  foes.forEach(f=>{f.a0=Math.atan2(f.y-cy,f.x-cx)});const byA=foes.slice().sort((a,b)=>a.a0-b.a0);const base=byA[0].a0;
  byA.forEach((f,i)=>{f.a=base+i*TAU/byA.length;f.delay=Math.random()*.15;f.len={p:.6,n:.72,b:.72,r:.78,q:.88,k:.8}[f.type]});
  /* attacks in an order that jumps around the ring */
  const order=[];{const n=byA.length,st=n>3?(n%2?2:3):1;let j=0;const idx=[];for(let i=0;i<n;i++){while(idx.includes(j%n))j++;idx.push(j%n);j+=st}for(let i=0;i<PLAN.length;i++)order.push(byA[idx[i%n]])}
  const hits=PLAN.map((kind,i)=>({kind,f:order[i],t:T_FIGHT+i*STEP,at:T_FIGHT+i*STEP+LUNGE*.45}));
  const brk=hits.find(h=>h.kind==='break'),tBreak=brk?brk.at:99;
  /* bubble mate: the bubbled checker */
  const bubSq=PAT?null:(O.bub||[]).find(q=>(O.checkers||[]).includes(q)),bubF=bubSq?byA.find(f=>f.sq===bubSq):null,PRE=bubF?2.8:0;let PRE_ON=false;

  const cv=document.createElement('canvas');cv.id='mateCv';cv.style.cssText='position:fixed;z-index:950;pointer-events:none;border-radius:4px';document.body.appendChild(cv);
  if(!document.getElementById('mateCss')){const s=document.createElement('style');s.id='mateCss';s.textContent='#board.mateOn img.pc{visibility:hidden!important}';document.head.appendChild(s)}
  const x=cv.getContext('2d'),dpr=Math.min(devicePixelRatio||1,LOWM?1.5:2);let Z=z0;
  const fit=()=>{const r=B.getBoundingClientRect();Z=r.width/8;const w=Math.round(r.width*dpr);if(cv.width!==w){cv.width=cv.height=w}cv.style.left=r.left+'px';cv.style.top=r.top+'px';cv.style.width=cv.style.height=r.width+'px'};fit();

  /* ---- particles (board units) ---- */
  const P=[];const add=o=>{if(P.length<500)P.push(Object.assign({vx:0,vy:0,g:0,life:0,max:.5,size:.04,rot:0,vr:0,kind:'dot',col:'#fff'},o))};
  const sparks=(px,py,n,col='#ffe082')=>{for(let i=0;i<Q(n);i++){const a=rand(0,TAU),v=rand(1.5,6);add({kind:'spark',x:px,y:py,vx:Math.cos(a)*v,vy:Math.sin(a)*v-1,g:8,max:rand(.2,.5),size:rand(.02,.045),col:i%3?col:'#fff'})}};
  const dust=(px,py,n)=>{for(let i=0;i<Q(n);i++)add({kind:'puff',x:px+rand(-.15,.15),y:py+rand(0,.1),vx:rand(-.8,.8),vy:rand(-.5,-.05),max:rand(.3,.6),size:rand(.08,.18),col:'rgba(60,0,0,.55)'})};
  const arcs=[];const slash=(px,py,a,r=.75,col='#fff')=>arcs.push({x:px,y:py,a,r,col,t:T});
  let T=0,shake=0,flash=0,flashCol='#fff';
  const fired=new Set(),once=(id,f)=>{if(!fired.has(id)){fired.add(id);f()}};

  /* ---- sounds ---- */
  const clang=(v=1)=>smp(pick('clash',4),.6*v,rand(.93,1.07));
  const thunk=()=>smp(pick('shield',4),.75,rand(.93,1.07));
  const swing=()=>smp(pick('swing',4),.28,rand(.95,1.1));
  const hurt=()=>smp(pick('swing',4),.7,rand(.8,.9));

  /* ---- drawing ---- */
  let sh=1;
  function body(p,px,py,{s=1,rot=0,red=0,grey=0,sy=1,a=1}={}){
    const im=imgs[p.color+p.type];if(!im)return;x.save();x.globalAlpha*=a;
    x.fillStyle=`rgba(0,0,0,${.35*sh})`;x.beginPath();x.ellipse(px,py+s*.4,s*.32,s*.1,0,0,TAU);x.fill();
    x.translate(px,py+s*.42);x.rotate(rot);x.scale(1,sy);
    if('filter' in x&&(red||grey))x.filter=`${grey?`grayscale(${grey}) brightness(${1-grey*.35})`:''} ${red?`sepia(${red}) saturate(${1+red*6}) hue-rotate(-40deg)`:''}`;
    x.drawImage(im,-s/2,-s*.92,s,s);x.restore()}
  function hand(px,py){x.fillStyle='#ffd9a8';x.strokeStyle='#1b2226';x.lineWidth=.025;x.beginPath();x.arc(px,py,.085,0,TAU);x.fill();x.stroke()}
  function sword(px,py,ang,len,gold,k=1){x.save();x.translate(px,py);x.rotate(ang);x.scale(k,k);drawSword(x,len,gold);x.restore();x.save();x.globalAlpha*=Math.min(1,k);hand(px,py);x.restore()}

  let kShield=-Math.PI/2,kSword=0;
  function frame(t,dt){
    T=t;fit();
    const fade=1-ease(seg(t,T_FADE,T_END-.05)),bk=seg(t,T_BACK,T_HOME),back=ease(bk),arm=1-seg(t,T_BACK,T_BACK+.3);sh=1-seg(t,T_HOME-.25,T_HOME);
    /* camera: the fight comes closer, slams in at the killing blow */
    const zoom=1+.5*ease(seg(t,T_RUN,T_RUN+.8))+.22*easeO(seg(t,T_ALL,T_KILL))-.72*ease(seg(t,T_BACK-.1,T_FADE));
    const half=4/zoom,vx=clamp(cx,half,8-half),vy=clamp(cy,half,8-half);
    shake=Math.max(0,shake-dt*1.1);flash=Math.max(0,flash-dt*3.2);
    x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,cv.width,cv.height);
    const u=cv.width/8*zoom;x.setTransform(u,0,0,u,cv.width/2-(vx+rand(-1,1)*shake*.35)*u,cv.height/2-(vy+rand(-1,1)*shake*.35)*u);

    /* every square red */
    once('snap',()=>{shake=.35;flash=.55;flashCol='#ff1744';smp('draw',.5)});
    const pulse=.5+.5*Math.sin(t*9);
    x.globalAlpha=fade;
    for(let r=0;r<8;r++)for(let f=0;f<8;f++){x.fillStyle=(r+f)%2?`rgb(${128+pulse*14},10,16)`:`rgb(${206+pulse*18},36,40)`;x.fillRect(f-.005,r-.005,1.01,1.01)}
    {const gr=x.createRadialGradient(cx,cy,1.2,cx,cy,5);gr.addColorStop(0,'rgba(20,0,0,0)');gr.addColorStop(1,'rgba(20,0,0,.6)');x.fillStyle=gr;x.fillRect(0,0,8,8)}
    x.globalAlpha=1;
    for(const p of rest)body(p,p.x,p.y,{a:lerp(.38-.2*seg(t,T_RUN,T_FIGHT),1,ease(seg(t,T_BACK,T_END-.1)))});

    /* ---- events of the fight ---- */
    for(let i=0;i<hits.length;i++){const h=hits[i];
      if(t>=h.t)once('sw'+i,swing);
      if(t>=h.at)once('hit'+i,()=>{const ax=cx+Math.cos(h.f.a)*.55,ay=cy+Math.sin(h.f.a)*.55;
        if(h.kind==='block'){thunk();sparks(ax,ay,16);shake=Math.max(shake,.12)}
        else if(h.kind==='counter'){clang(.8);slash(cx+Math.cos(h.f.a)*.8,cy+Math.sin(h.f.a)*.8,h.f.a,.8,'#ffe082');sparks(ax,ay,12,'#fff');shake=Math.max(shake,.16)}
        else if(h.kind==='hit'){hurt();slash(cx,cy,h.f.a+1.2,.7,'#ff8a80');sparks(cx,cy,14,'#ff5252');shake=Math.max(shake,.22);flash=Math.max(flash,.18);flashCol='#ff1744'}
        else{smp('break',.9);shake=.32;flash=.3;flashCol='#fff';sparks(ax,ay,24);
          for(let k=0;k<9;k++){const a=h.f.a+rand(-1.3,1.3),v=rand(1.5,4.5);add({kind:'shard',x:ax,y:ay,vx:Math.cos(a)*v,vy:Math.sin(a)*v-2,g:9,max:rand(.5,.9),size:rand(.08,.17),vr:rand(-14,14),col:k%3?'#2f65b3':'#ffc928'})}}})}

    /* ---- attackers ---- */
    const kill=easeI(seg(t,T_ALL,T_KILL)),dead=t>=T_KILL;
    const draw=[];
    for(const f of byA){if(PRE_ON&&f===bubF)continue;
      const k=ease(seg(t,T_RUN+f.delay,T_FIGHT-.1))*(1-back);
      let d=R_RING,swingA=0,rot=0,hop=0;
      if(k<1&&k>0&&!dead){hop=Math.abs(Math.sin(k*Math.PI*4))*.14;if(Math.random()<dt*10)dust(lerp(f.x,cx+Math.cos(f.a)*d,k),lerp(f.y,cy+Math.sin(f.a)*d,k)+.4,1)}
      else if(k>=1&&!dead)hop=Math.abs(Math.sin(t*7+f.a*3))*.04;
      for(const h of hits){if(h.f!==f)continue;const q=(t-h.t)/LUNGE;
        if(q>0&&q<1){
          const inn=q<.25?-.2*easeO(q/.25):q<.45?lerp(-.2,.78,easeI((q-.25)/.2)):.78*(1-ease((q-.45)/.55));d=R_RING-inn;
          swingA=q<.25?-1.5*easeO(q/.25):q<.45?lerp(-1.5,.5,easeI((q-.25)/.2)):.5*(1-(q-.45)/.55)}
        if(h.kind==='counter'&&t>h.at){const kb=(t-h.at)/KB;if(kb<1){const s=Math.sin(kb*Math.PI);d=Math.max(d,R_RING*.75)+s*.5;rot=Math.sin(kb*Math.PI*2)*.5;hop=s*.3}}}
      if(t>T_ALL-.2){const wind=easeO(seg(t,T_ALL-.2,T_ALL+.08));d=lerp(d+wind*.3,.86,kill);swingA=lerp(-1.5*wind,0,kill);if(dead&&!PAT){const out=ease(seg(t,T_KILL+.18,T_KILL+.6));d=lerp(.86,1.5,out);swingA=0}
        /* stalemate: the spinning king throws them all away, they fall down */
        if(dead&&PAT){const q=easeO(seg(t,T_KILL,T_KILL+.55));d=lerp(.86,2.1,q);hop=Math.sin(seg(t,T_KILL,T_KILL+.5)*Math.PI)*.55;rot=(Math.cos(f.a)>=0?1:-1)*q*Math.PI*2.5;swingA=q*2}}
      if(PAT&&dead)rot=lerp(rot,(Math.cos(f.a)>=0?1:-1)*TAU,easeO(seg(t,T_BACK-.2,T_BACK+.2)));
      const bx=lerp(f.x,cx+Math.cos(f.a)*d,k),by=lerp(f.y,cy+Math.sin(f.a)*d,k);
      const aim=Math.atan2(cy-by,cx-bx),cheer=PAT?0:ease(seg(t,T_KILL+.5,T_KILL+.8))*arm;
      if(cheer)hop=Math.abs(Math.sin((t-T_KILL)*9+f.a))*.16*cheer;
      if(bk>0)hop=Math.max(hop*(1-back),Math.abs(Math.sin(bk*Math.PI*4))*.12*(1-bk*.5));
      draw.push({y:by,f(){
        const out=easeO(seg(t,.12,T_RUN))*arm,sa=angLerp(aim+swingA+(1-k)*-.9,-Math.PI/2,cheer);
        body(f,bx,by-hop,{rot:rot+Math.cos(aim)*.1*k,grey:PAT?seg(t,T_KILL+.4,T_KILL+.7)*.6*arm:0});
        if(out>0&&!(PAT&&dead&&t>T_KILL+.15))sword(bx+Math.cos(aim)*.3,by-hop+Math.sin(aim)*.26+.06,sa,f.len,false,out)}})}

    /* ---- the king ---- */
    if(!PRE_ON){const m=easeO(seg(t,T_RUN,T_RUN+.5)),leap=Math.sin(seg(t,T_RUN,T_RUN+.5)*Math.PI)*.3;
      const hx=king.x-(PAT?0:.42),hy=king.y-(PAT?0:.42); /* (a fallen king must end lying in the middle of his square) */
      const kx=lerp(king.x,cx,m),ky=lerp(king.y,cy,m)-leap;
      let next=null;for(const h of hits)if(h.kind!=='counter'&&t<h.at+.08){next=h;break}
      const want=next?next.f.a:byA[0].a;kShield=angLerp(kShield,want,clamp(dt*16));
      let cnt=null;for(const h of hits)if(h.kind==='counter'&&t>h.at-.2&&t<h.at+.28)cnt=h;
      const rest0=kShield+2.2;
      kSword=cnt?cnt.f.a+lerp(-1.6,1,easeO(seg(t,cnt.at-.16,cnt.at+.1))):angLerp(kSword,rest0,clamp(dt*10));
      let red=0,off=0;for(const h of hits)if((h.kind==='hit'||h.kind==='break')&&t>=h.at){const q=1-seg(t,h.at,h.at+.28);red=Math.max(red,q);off=Math.max(off,q)}
      const lastH=hits.filter(h=>t>=h.at&&h.kind!=='counter').pop();const pa=lastH?lastH.f.a:0,pushK=lastH?Math.sin(clamp((t-lastH.at)/.22)*Math.PI)*(lastH.kind==='block'?.07:.16):0;
      const fall=PAT?0:easeI(seg(t,T_KILL+.2,T_KILL+.62));
      const bx=lerp(kx-Math.cos(pa)*pushK-fall*.1,hx,back),by=lerp(ky-Math.sin(pa)*pushK+fall*.12,hy,back);
      const bounce=PAT?0:Math.sin(seg(t,T_KILL+.62,T_KILL+.8)*Math.PI)*-.1;
      const tremble=!PAT&&t>T_KILL&&t<T_KILL+.2?rand(-.04,.04):0,hold=t>tBreak&&!dead?Math.sin(t*26)*.012:0;
      const win=PAT?ease(seg(t,T_KILL+.5,T_KILL+.7)):0,kHop=win*Math.abs(Math.sin((t-T_KILL)*8))*.18*(1-back)+(PAT&&bk>0?Math.abs(Math.sin(bk*Math.PI*3))*.1*(1-bk):0);
      if(PAT&&dead)kSword=win>0?angLerp(kSword,-Math.PI/2,clamp(dt*18)):byA[0].a+easeO(seg(t,T_KILL-.02,T_KILL+.5))*TAU*1.75;
      draw.push({y:by+.001,f(){
        const out=easeO(seg(t,.12,T_RUN))*arm;
        body(king,bx+tremble+hold,by-kHop,{rot:fall*Math.PI/2*lerp(.98,1,back)+bounce+(!dead?-Math.cos(pa)*off*.18:0),red:Math.max(red,dead&&!PAT?.8*(1-seg(t,T_KILL,T_KILL+.5)):0),grey:PAT?0:seg(t,T_KILL+.6,T_KILL+.9)*.9});
        if(!dead||PAT){
          if(out>0)sword(bx+Math.cos(kSword)*.3,by-kHop+Math.sin(kSword)*.26+.06,kSword,.85,true,out);
          if(out>0&&t<tBreak){const bl=lastH&&lastH.kind==='block'?1-seg(t,lastH.at,lastH.at+.15):0;x.save();x.translate(bx+Math.cos(kShield)*(.44-bl*.08),by-kHop+Math.sin(kShield)*.4+.04);x.scale(out*(1+bl*.1),out*(1+bl*.1));x.rotate(Math.cos(kShield)*.18);drawShield(x,hits.filter(h=>h.kind==='block'&&t>=h.at).length);x.restore()}
        }else{ /* the sword flies out of the hand, lands beside him */
          const q=seg(t,T_KILL,T_KILL+.65);x.save();x.globalAlpha*=arm;x.translate(bx+q*.85,by-.1-Math.sin(q*Math.PI)*.8+q*.5);x.rotate(kSword+q*9);drawSword(x,.85,true);x.restore()}
      }})}
    draw.sort((a,b)=>a.y-b.y).forEach(o=>o.f());

    /* the killing blow */
    if(t>=T_ALL)once('rush',swing);
    if(dead){once('kill',()=>{smp('kill',1);shake=.6;
        if(PAT){flash=.6;flashCol='#ffe082';sparks(cx,cy,50,'#ffc928');for(let i=0;i<3;i++)slash(cx,cy,i*2.1,1.3,'#ffe082');clang()}
        else{flash=.95;flashCol='#fff';sparks(cx,cy,60,'#ff5252');for(let i=0;i<5;i++)slash(cx,cy,i*1.26+.3,1.1,i%2?'#ff8a80':'#fff')}});
      const q=seg(t,T_KILL,T_KILL+.5);if(q<1){x.save();x.globalAlpha*=1-q;x.strokeStyle='#fff';x.lineWidth=.12*(1-q);x.beginPath();x.arc(cx,cy,.4+easeO(q)*2.6,0,TAU);x.stroke();x.restore()}
      if(PAT&&t>T_KILL+.55)once('win',()=>{shake=Math.max(shake,.18);for(const f of byA)dust(cx+Math.cos(f.a)*2.1,cy+Math.sin(f.a)*2.1+.3,5)});
      if(!PAT&&t>T_KILL+.62)once('fall',()=>{shake=Math.max(shake,.2);dust(cx,cy+.4,16);})}

    /* slashes and particles */
    for(let i=arcs.length-1;i>=0;i--){const s=arcs[i],q=(t-s.t)/.26;if(q>=1||q<0){arcs.splice(i,1);continue}x.save();x.translate(s.x,s.y);x.rotate(s.a);x.globalAlpha*=1-q;x.fillStyle=s.col;x.beginPath();const l=s.r*(.5+easeO(q)*.8),w=.11*(1-q);x.moveTo(-l,0);x.quadraticCurveTo(0,-w*2.2,l,0);x.quadraticCurveTo(0,w*.4,-l,0);x.fill();x.restore()}
    for(let i=P.length-1;i>=0;i--){const p=P[i];p.life+=dt;if(p.life>=p.max){P.splice(i,1);continue}p.vy+=p.g*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.rot+=p.vr*dt;const a=1-p.life/p.max;x.save();x.globalAlpha*=a;
      if(p.kind==='spark'){x.strokeStyle=p.col;x.lineWidth=p.size;x.beginPath();x.moveTo(p.x,p.y);x.lineTo(p.x-p.vx*.035,p.y-p.vy*.035);x.stroke()}
      else if(p.kind==='shard'){x.translate(p.x,p.y);x.rotate(p.rot);x.fillStyle=p.col;x.beginPath();x.moveTo(-p.size,-p.size*.5);x.lineTo(p.size,-p.size*.2);x.lineTo(-p.size*.2,p.size);x.closePath();x.fill()}
      else{x.fillStyle=p.col;x.beginPath();x.arc(p.x,p.y,p.size*(1+p.life*1.5),0,TAU);x.fill()}
      x.restore()}
    if(flash>0){x.setTransform(1,0,0,1,0,0);x.globalAlpha=Math.min(1,flash)*fade;x.fillStyle=flashCol;x.fillRect(0,0,cv.width,cv.height)}
    if(!PAT&&t>T_KILL+1&&O.onDead)once('dead',O.onDead);
  }

  /* ---- bubble mate prelude: board units, camera not zoomed ---- */
  const AC=O.H&&O.H.ac?O.H.ac():null;
  const tn=(f,f2,d,g,type='sine',delay=0)=>{if(!AC)return;try{const o=AC.createOscillator(),gg=AC.createGain(),t0=AC.currentTime+delay;o.type=type;o.frequency.setValueAtTime(f,t0);o.frequency.exponentialRampToValueAtTime(f2,t0+d);gg.gain.setValueAtTime(0,t0);gg.gain.linearRampToValueAtTime(g,t0+.006);gg.gain.exponentialRampToValueAtTime(.0001,t0+d);o.connect(gg).connect(AC.destination);o.start(t0);o.stop(t0+d+.03)}catch(e){}};
  const fizz=(d,g)=>{if(!AC)return;try{const n=Math.floor(AC.sampleRate*d),b=AC.createBuffer(1,n,AC.sampleRate),a=b.getChannelData(0);for(let i=0;i<n;i++)a[i]=(Math.random()*2-1)*(1-i/n);const sN=AC.createBufferSource(),f=AC.createBiquadFilter(),gg=AC.createGain();f.type='bandpass';f.frequency.value=2600;f.Q.value=1.2;gg.gain.value=g;sN.buffer=b;sN.connect(f).connect(gg).connect(AC.destination);sN.start()}catch(e){}};
  function soap(px,py,r,sx=1,sy=1,a=1){x.save();x.globalAlpha*=a;x.translate(px,py);x.scale(sx,sy);
    const g2=x.createRadialGradient(0,0,r*.55,0,0,r);g2.addColorStop(0,'rgba(255,255,255,0)');g2.addColorStop(.6,'rgba(160,220,255,.22)');g2.addColorStop(.82,'rgba(255,170,240,.45)');g2.addColorStop(.94,'rgba(255,255,255,.85)');g2.addColorStop(1,'rgba(255,255,255,0)');
    x.fillStyle=g2;x.beginPath();x.arc(0,0,r,0,TAU);x.fill();x.fillStyle='rgba(255,255,255,.9)';x.beginPath();x.ellipse(-r*.38,-r*.42,r*.16,r*.09,-.6,0,TAU);x.fill();x.restore()}
  function prelude(t,dt){
    const u=cv.width/8;x.setTransform(u,0,0,u,rand(-1,1)*shake*.3*u,rand(-1,1)*shake*.3*u);
    const KX=king.x,KY=king.y,FX=bubF.x,FY=bubF.y,dd=Math.hypot(FX-KX,FY-KY)||1,ux=(FX-KX)/dd,uy=(FY-KY)/dd,stand=Math.max(0,dd-.82),SX=KX+ux*stand,SY=KY+uy*stand,aim=Math.atan2(uy,ux);
    const H1=1.05,H2=1.6,BACK=2.3;
    /* the king: runs up, strikes twice, gets bounced home spinning, then sways dizzily */
    let kx=KX,ky=KY,hop=0,rot=0,sa=aim+2.2;
    if(t<.4){}
    else if(t<.85){const q=ease(seg(t,.4,.85));kx=lerp(KX,SX,q);ky=lerp(KY,SY,q);hop=Math.abs(Math.sin(q*Math.PI*2))*.14}
    else if(t<H2+.02){kx=SX;ky=SY;const r1=Math.sin(clamp((t-H1)/.3)*Math.PI)*.16*(t>H1?1:0);kx-=ux*r1;ky-=uy*r1}
    else if(t<BACK){const q=seg(t,H2,BACK);kx=lerp(SX,KX,easeO(q));ky=lerp(SY,KY,easeO(q));hop=Math.sin(q*Math.PI)*.75;rot=-q*TAU*(ux>=0?1:-1)}
    else{rot=Math.sin((t-BACK)*11)*.22*Math.exp(-(t-BACK)*2.5)}
    const sw=ts=>t<ts-.38||t>ts+.25?null:t<ts-.1?lerp(0,-1.7,easeO(seg(t,ts-.38,ts-.1))):t<ts?lerp(-1.7,.6,easeI(seg(t,ts-.1,ts))):lerp(.6,0,seg(t,ts,ts+.25));
    const s1=sw(H1),s2=sw(H2);if(s1!=null)sa=aim+s1;else if(s2!=null)sa=aim+s2;else if(t>H2&&t<BACK)sa=aim+t*14;else if(t>=.4&&t<H2)sa=aim;
    /* the bubble: wobbles after the first hit, pops on the second */
    const popped=t>=H2,wob=t>H1?Math.exp(-(t-H1)*5)*Math.sin((t-H1)*32)*.2:0;
    const smug=t>H2+.15&&t<BACK+.5?Math.abs(Math.sin((t-H2-.15)*10))*.13:0;
    if(t>=H1-.38)once('pw1',swing);if(t>=H2-.38)once('pw2',swing);
    if(t>=H1)once('boing',()=>{tn(170,430,.38,.13);tn(340,860,.3,.04,'triangle',.02);tn(260,520,.25,.05,'sine',.12);shake=Math.max(shake,.1);for(let i=0;i<Q(10);i++){const a=aim+Math.PI+rand(-.8,.8),v=rand(1.5,3);add({kind:'spark',x:FX-ux*.45,y:FY-uy*.45,vx:Math.cos(a)*v,vy:Math.sin(a)*v,g:4,max:.35,size:.03,col:i%2?'#bfe9ff':'#ffd1f3'})}});
    if(t>=H2)once('pop',()=>{fizz(.07,.5);tn(1700,380,.12,.1);tn(900,1400,.25,.03,'triangle',.05);shake=Math.max(shake,.25);flash=.25;flashCol='#e1f5fe';
      for(let i=0;i<Q(34);i++){const a=rand(0,TAU),v=rand(1.5,4.5);add({kind:'dot',x:FX+Math.cos(a)*.45,y:FY+Math.sin(a)*.45,vx:Math.cos(a)*v,vy:Math.sin(a)*v,g:5,max:rand(.3,.6),size:rand(.02,.04),col:i%2?'#bfe9ff':'#ffd1f3'})}});
    if(t>=BACK)once('land',()=>{thunk();dust(KX,KY+.35,10);shake=Math.max(shake,.15)});
    if(t>=H2+.3)once('ha',()=>{tn(520,700,.12,.05,'triangle');tn(700,940,.14,.05,'triangle',.13)});
    const dr=[{y:FY,f(){body(bubF,FX,FY-smug,{rot:smug?Math.sin(t*12)*.08:0});if(!popped)soap(FX,FY,.5,1+wob,1-wob);
        else{const q=seg(t,H2,H2+.35);if(q<1){x.save();x.globalAlpha*=1-q;x.strokeStyle='#e1f5fe';x.lineWidth=.05*(1-q);x.beginPath();x.arc(FX,FY,.45+q*.6,0,TAU);x.stroke();x.restore()}}}},
      {y:ky+.001,f(){body(king,kx,ky-hop,{rot});const out=easeO(seg(t,.12,.4));if(out>0)sword(kx+Math.cos(sa)*.3,ky-hop+Math.sin(sa)*.26+.06,sa,.85,true,out)}}];
    dr.sort((a,b)=>a.y-b.y).forEach(o=>o.f());
    /* the king's dizzy stars */
    if(t>BACK&&t<PRE){x.save();x.globalAlpha*=1-seg(t,PRE-.3,PRE);for(let i=0;i<3;i++){const a=t*5+i*TAU/3;x.fillStyle='#ffe082';x.beginPath();x.arc(KX+Math.cos(a)*.3,KY-.62+Math.sin(a)*.08,.05,0,TAU);x.fill()}x.restore()}
  }
  const step=(t,dt)=>{if(t<PRE){PRE_ON=true;frame(0,dt);PRE_ON=false;prelude(t,dt)}else frame(t-PRE,dt)};

  /* run (a hidden tab gets no animation frames, so fall back to a timer there) */
  const next=cb=>document.hidden?setTimeout(()=>cb(performance.now()),40):requestAnimationFrame(cb);
  try{await new Promise(res=>{B.classList.add('mateOn');let t0=null,last=0;const f=now=>{
      if(!alive())return res();if(t0===null){t0=now;last=now}
      const sp=window.FX_SPEED||1,t=window.FX_HOLD!=null?window.FX_HOLD:(now-t0)/1000*sp+(window.FX_SEEK||0),dt=Math.min(.05,(now-last)/1000)*sp;last=now;
      try{step(t,dt)}catch(e){console.warn('mate',e);return res()}
      if(t>=T_END+PRE)return res();next(f)};next(f)})}
  finally{B.classList.remove('mateOn');cv.remove();!PAT&&O.onDead&&alive()&&O.onDead()}
}
window.STORM_MATE={play,preload,crew,decode,sample,sprite,drawSword};
})();
