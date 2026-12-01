/* ================= ШАХИ-БУРЯ: LIVE EVENTS =================
   Six real-time events (~10 seconds each). They run WHILE you keep playing: you can react to them
   (move the hunted piece away, leave the fire…). Two of them break the fourth wall
   and leave the board for the rest of the website. Loaded before storm.js, which merges them into EVENTS.
   Each event: {i,n,rar,omen,d,live:true, run(A)} — A is the live API built by StormRun (see liveApi in storm.js). */
(function(){
'use strict';
window.STORM_LIVE_DEF=function(H){
const {sqN,fr,PNAME,PACC,noise,tone}=H;
const fem=p=>p.type==='r',cap=p=>PNAME[p.type][0].toUpperCase()+PNAME[p.type].slice(1);
const rnd=a=>a[Math.floor(Math.random()*a.length)];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const now=()=>performance.now();
const cheb=(a,b)=>{const[x,y]=fr(a),[u,v]=fr(b);return Math.max(Math.abs(x-u),Math.abs(y-v))};
const manh=(a,b)=>{const[x,y]=fr(a),[u,v]=fr(b);return Math.abs(x-u)+Math.abs(y-v)};
const inB=(f,r)=>f>=0&&f<8&&r>=0&&r<8;
const ALL=(()=>{const a=[];for(let r=0;r<8;r++)for(let f=0;f<8;f++)a.push(sqN(f,r));return a})();
const near=(sq,d=1)=>{const[f,r]=fr(sq),o=[];for(let df=-d;df<=d;df++)for(let dr=-d;dr<=d;dr++){if(!df&&!dr)continue;if(inB(f+df,r+dr))o.push(sqN(f+df,r+dr))}return o};
const colName=c=>c==='w'?'білого':'чорного';
const mk=(parent,css,html='')=>{const d=document.createElement('div');d.style.cssText='position:absolute;'+css;d.innerHTML=html;parent.appendChild(d);return d};
const pic=p=>typeof PIC==='function'?PIC(p.color,p.type):'';
/* one-time styles */
if(!document.getElementById('wxLiveCss')){const s=document.createElement('style');s.id='wxLiveCss';s.textContent=`
@keyframes wxSpin{to{transform:rotate(360deg)}}
@keyframes wxPulse{0%,100%{opacity:.35}50%{opacity:.9}}
@keyframes wxBob{0%,100%{margin-top:0}50%{margin-top:-6%}}
@keyframes wxRain{to{transform:translateY(120%)}}
.wxDanger{position:absolute;border:3px solid #ff1744;border-radius:6px;box-shadow:inset 0 0 14px #ff1744,0 0 10px #ff1744;animation:wxPulse .5s infinite;pointer-events:none;transition:left .25s,top .25s}
`;document.head.appendChild(s)}
/* ---------- drawings ---------- */
const DINO='<svg viewBox="0 0 100 80" width="100%" height="100%"><path d="M6 50Q18 38 37 41L50 30Q54 17 69 15L88 17Q97 19 96 28L86 30L93 34Q91 41 80 38L72 40Q66 50 58 54L61 72L52 72L50 59L41 61L43 74L34 74L32 58Q19 58 6 50Z" fill="#5d8a3a" stroke="#28401a" stroke-width="2.2" stroke-linejoin="round"/><path d="M80 31l2 4 2-4 2 4 2-4" fill="none" stroke="#fff" stroke-width="1.6"/><circle cx="80" cy="23" r="3.6" fill="#fff"/><circle cx="81" cy="23" r="1.8" fill="#111"/><path d="M60 44l7 4-2 3" fill="none" stroke="#28401a" stroke-width="2.4" stroke-linecap="round"/><path d="M40 44q6-5 14-4" fill="none" stroke="#8fbf5a" stroke-width="2"/></svg>';
const CHICK='<svg viewBox="0 0 60 60" width="100%" height="100%"><path d="M22 50l-2 8M36 50l2 8" stroke="#ff9800" stroke-width="3"/><ellipse cx="30" cy="36" rx="18" ry="15" fill="#fafafa" stroke="#bbb"/><circle cx="40" cy="20" r="9" fill="#fafafa" stroke="#bbb"/><path d="M36 11q3-7 6 0q3-6 5 2" fill="#e53935"/><path d="M48 20l7 2-7 3z" fill="#ffb300"/><circle cx="42" cy="18" r="1.8" fill="#111"/><path d="M41 28q2 4 0 6" fill="none" stroke="#e53935" stroke-width="3"/><path d="M14 34q6 6 14 2" fill="none" stroke="#ccc" stroke-width="2"/></svg>';
const EGG='<svg viewBox="0 0 40 50" width="100%" height="100%"><ellipse cx="20" cy="27" rx="14" ry="18" fill="#fff3d6" stroke="#d7c39a" stroke-width="1.5"/><ellipse cx="15" cy="19" rx="4" ry="6" fill="#fff" opacity=".8"/></svg>';
const CURSOR='<svg viewBox="0 0 24 24" width="100%" height="100%"><path d="M3 2l15 11-6.5.8 3.8 7.4-3 1.5-3.7-7.5L3 20z" fill="#fff" stroke="#000" stroke-width="1.4"/></svg>';
const GRAB='<svg viewBox="0 0 24 24" width="100%" height="100%"><path d="M7 11V7a1.5 1.5 0 013 0v3-5a1.5 1.5 0 013 0v5-4a1.5 1.5 0 013 0v5-2a1.5 1.5 0 013 0v6c0 4-3 7-7 7h-1c-3 0-5-2-6-4l-2-4a1.5 1.5 0 012.5-1.5z" fill="#fff" stroke="#000" stroke-width="1.2"/></svg>';
/* ---------- sounds ---------- */
const snd={
  thud:(g=.25)=>{tone(70,.25,{f2:40,g});noise(.15,{f:200,g:g*.8})},
  roar:()=>{noise(1.2,{f:500,f2:150,g:.35,att:.1});tone(110,1.1,{type:'sawtooth',f2:60,g:.08})},
  chomp:()=>{noise(.08,{type:'bandpass',f:900,g:.5});setTimeout(()=>noise(.1,{type:'bandpass',f:600,g:.5}),110)},
  squeak:()=>tone(1500+Math.random()*600,.12,{type:'square',f2:2400,g:.03}),
  tick:(f=1400)=>tone(f,.05,{type:'square',g:.04}),
  boom:()=>{noise(1.4,{f:700,f2:60,g:.6,att:.005});tone(70,1,{f2:30,g:.2})},
  burn:()=>noise(.6,{type:'highpass',f:2500,g:.18}),
  pop:()=>tone(600,.12,{f2:1200,g:.06}),
  win:()=>[523,659,784,1047].forEach((f,i)=>setTimeout(()=>tone(f,.15,{type:'triangle',g:.06}),i*80)),
  sad:()=>[392,330,262].forEach((f,i)=>setTimeout(()=>tone(f,.25,{type:'triangle',g:.05}),i*150)),
  whoosh:()=>noise(.35,{type:'bandpass',f:600,f2:3500,g:.25}),
  knock:()=>{[0,180,360].forEach(d=>setTimeout(()=>{tone(170,.12,{f2:90,g:.3});noise(.04,{type:'bandpass',f:900,g:.3})},d))},
  click:()=>noise(.03,{type:'bandpass',f:3000,g:.35}),
  cluck:()=>{tone(700,.08,{type:'square',f2:500,g:.03});setTimeout(()=>tone(800,.08,{type:'square',f2:550,g:.03}),120)},
  chirp:()=>{for(let i=0;i<3;i++)setTimeout(()=>tone(2600,.06,{f2:3300,g:.03}),i*90)},
  hum:()=>tone(55,2,{type:'sawtooth',g:.03}),
  creep:()=>{tone(220,1.6,{g:.03});tone(233,1.6,{g:.03})},
};
/* smooth move of a positioned element (board or page coordinates); cancel by setting tok.stop */
function glide(el,x0,y0,x1,y1,ms,{hop=0,tok={}}={}){return new Promise(res=>{const t0=now();const f=()=>{if(tok.stop)return res(false);const k=Math.min(1,(now()-t0)/ms);const e=k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2;
  el.style.left=(x0+(x1-x0)*e)+'px';el.style.top=(y0+(y1-y0)*e-Math.sin(k*Math.PI)*hop)+'px';if(k<1)requestAnimationFrame(f);else res(true)};f()})}
const place=(el,c,w,h)=>{el.style.left=(c.x-w/2)+'px';el.style.top=(c.y-h/2)+'px'};
/* a non-king piece of the player (bot game) or of anybody */
function victimSquare(A,m){const own=Object.keys(m).filter(s=>m[s].type!=='k'&&(!A.human||m[s].color===A.human));const any=Object.keys(m).filter(s=>m[s].type!=='k');return rnd(own.length?own:any)}
/* put a piece back near where it was */
function putBack(A,from,p){const m=A.map();const order=[from,...ALL.filter(s=>s!==from).sort((a,b)=>manh(a,from)-manh(b,from))];for(const s of order){if(m[s])continue;if(p.type==='p'&&(s[1]==='1'||s[1]==='8'))continue;if(A.add(s,p,null))return s}return null}

return{
/* 1 ─ the dinosaur hunts the nearest piece */
dino:{i:'🦖',n:'Динозавр',rar:'e',live:true,omen:'🌿 Земля здригається від важких кроків…',
  d:'Динозавр зʼявляється якнайдалі від усіх фігур, цілу хвилину дуже повільно ходить по клітинках і йде до найближчої фігури. Не встиг відвести її — зʼїсть. Встиг — він піде до іншої. Короля не чіпає.',
  async run(A){
    const s0=A.sz();const W=()=>A.sz()*1.3;const d=mk(A.lay,`width:${W()}px;height:${W()*.8}px;z-index:6;filter:drop-shadow(0 5px 4px rgba(0,0,0,.55));transition:transform .2s`,DINO);
    const mark=mk(A.lay,'opacity:0');mark.className='wxDanger';
    /* it appears on the empty square that is the farthest from every piece, and walks in from the nearer side */
    const m0=A.map(),men=Object.keys(m0);const far=ALL.filter(s=>!m0[s]).map(s=>({s,d:Math.min(...men.map(p=>cheb(p,s))),e:Math.min(...men.map(p=>manh(p,s))),r:Math.random()})).sort((a,b)=>b.d-a.d||b.e-a.e||b.r-a.r);
    let pos=far.length?far[0].s:'d4';let c=A.center(pos);const left=c.x<A.sz()*4;const off={x:left?-W():A.sz()*8+W(),y:c.y};d.querySelector('svg').style.transform=left?'':'scaleX(-1)';
    place(d,off,W(),W()*.8);snd.roar();await A.banner('Динозавр!','Ціла хвилина: відводь фігури, до яких він іде');
    await glide(d,off.x-W()/2,off.y-W()*.4,c.x-W()/2,c.y-W()*.55,2200,{hop:s0*.15});snd.thud(.35);await sleep(900);
    const T0=now();let eaten=0;
    while(A.alive()&&now()-T0<60000){
      const m=A.map();const tg=Object.keys(m).filter(s=>m[s].type!=='k');if(!tg.length)break;
      tg.sort((a,b)=>cheb(a,pos)-cheb(b,pos)||manh(a,pos)-manh(b,pos)||Math.random()-.5);const t=tg[0];A.threat([t]);
      const tc=A.center(t),sz=A.sz();Object.assign(mark.style,{left:(tc.x-sz/2)+'px',top:(tc.y-sz/2)+'px',width:sz+'px',height:sz+'px',opacity:1});
      if(t===pos){d.style.transform='scale(1.25) rotate(-8deg)';snd.chomp();const p=m[t];
        const ok=A.kill(t,`Динозавр зʼїв ${colName(p.color)} ${PACC[p.type]} на ${t}.`);await sleep(250);d.style.transform='';
        if(ok){eaten++;A.flash(t,'#ff1744')}else{snd.squeak();const n=near(pos).filter(s=>!m[s]);if(n.length)pos=rnd(n)}
        await sleep(2700);c=A.center(pos);await glide(d,parseFloat(d.style.left),parseFloat(d.style.top),c.x-W()/2,c.y-W()*.55,2700,{hop:sz*.1});continue}
      const[pf,pr]=fr(pos),[tf,tr]=fr(t);const nx=sqN(pf+Math.sign(tf-pf),pr+Math.sign(tr-pr));
      const a=A.center(pos),b=A.center(nx);d.querySelector('svg').style.transform=b.x<a.x-1?'scaleX(-1)':b.x>a.x+1?'':d.querySelector('svg').style.transform;
      pos=nx;await glide(d,a.x-W()/2,a.y-W()*.55,b.x-W()/2,b.y-W()*.55,3720,{hop:sz*.12});snd.thud();A.shake(2);await sleep(780)}
    A.threat(null);mark.remove();snd.roar();
    if(A.alive()){const a=A.center(pos),sz=A.sz();const ex=a.x<sz*4?-W()*1.5:sz*8+W()*.5;await glide(d,a.x-W()/2,a.y-W()*.55,ex,a.y-W()*.55,1200,{hop:sz*.2})}
    if(!eaten)A.say('Ти встиг відвести всі фігури. Динозавр пішов голодним!')}},
/* 2 ─ fire spreads from square to square: particle flames, embers, smoke, charred squares, then rain.
   Slow: 30 s, a new square about every 4 s. A piece's 6 seconds run only on its owner's turn (so waiting
   never hurts the opponent): then the flames roar orange, otherwise they freeze into small blue ones */
fire:{i:'🔥',n:'Пожежа',rar:'l',live:true,omen:'🚬 Пахне димом…',
  d:'Одна клітинка спалахує, і вогонь 30 секунд повільно розповзається. Час фігури у вогні (6 секунд) іде тільки на ході її власника: тоді полумʼя оранжеве. На чужому ході воно застигає синім, і час стоїть. Потім іде дощ.',
  async run(A){
    const LEN=30000,SPREAD=3900,BURN=6000,RAIN=4200;
    const LOWL=(window.matchMedia&&matchMedia('(pointer:coarse)').matches)||innerWidth<760||(navigator.hardwareConcurrency||8)<=4,QF=LOWL?.5:1;
    const R=(a,b)=>a+Math.random()*(b-a),cl=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
    const m0=A.map();const pcs=Object.keys(m0).filter(s=>m0[s].type!=='k'&&+s[1]>=3&&+s[1]<=6);const start=pcs.length?rnd(pcs):rnd(['d4','e4','d5','e5']);
    const burn=new Map(),hot=new Map(),jumps=[];let raining=0;
    /* two layers: charred ground (multiplied into the board) and the fire itself */
    const layer=css=>{const c=document.createElement('canvas');c.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;'+css;A.lay.appendChild(c);return c};
    const gc=layer('mix-blend-mode:multiply'),fc=layer('z-index:2'),gx=gc.getContext('2d'),fx=fc.getContext('2d');
    const dpr=Math.min(devicePixelRatio||1,LOWL?1.4:1.5);
    const spr=(stops)=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),g=x.createRadialGradient(32,32,0,32,32,32);stops.forEach(([o,k])=>g.addColorStop(o,k));x.fillStyle=g;x.fillRect(0,0,64,64);return c};
    const S_={core:spr([[0,'rgba(255,250,210,.95)'],[.35,'rgba(255,214,90,.7)'],[1,'rgba(255,160,0,0)']]),mid:spr([[0,'rgba(255,190,60,.85)'],[.45,'rgba(255,120,10,.55)'],[1,'rgba(255,70,0,0)']]),
      red:spr([[0,'rgba(255,95,20,.7)'],[.5,'rgba(215,40,5,.4)'],[1,'rgba(150,15,0,0)']]),cold:spr([[0,'rgba(215,240,255,.85)'],[.4,'rgba(90,170,255,.55)'],[1,'rgba(30,90,230,0)']]),coldGlow:spr([[0,'rgba(70,150,255,.5)'],[1,'rgba(40,100,255,0)']]),smoke:spr([[0,'rgba(45,40,38,.5)'],[.6,'rgba(55,50,48,.22)'],[1,'rgba(60,55,50,0)']]),steam:spr([[0,'rgba(235,240,245,.5)'],[1,'rgba(235,240,245,0)']]),glow:spr([[0,'rgba(255,140,30,.55)'],[1,'rgba(255,90,0,0)']])};
    const C_=[[1,'rgba(25,70,190,.75)','rgba(50,120,255,.5)'],[.7,'rgba(60,150,255,.85)','rgba(110,195,255,.65)'],[.42,'rgba(235,250,255,.95)','rgba(170,225,255,.8)']];
    const T_=[[1,'rgba(230,40,0,.8)','rgba(255,85,0,.6)'],[.7,'rgba(255,130,0,.9)','rgba(255,165,20,.75)'],[.42,'rgba(255,245,190,.95)','rgba(255,220,90,.85)']];
    const P=[];const add=o=>{if(P.length<(LOWL?450:1100))P.push(Object.assign({vx:0,vy:0,life:0,max:1,size:.2,ph:R(0,6)},o))};
    const at=sq=>{const c=A.center(sq),s=A.sz();return{x:c.x/s,y:c.y/s}};
    const pos=()=>{burn.forEach((o,sq)=>{const c=at(sq);o.x=c.x;o.y=c.y})};
    const ignite=sq=>{if(burn.has(sq))return;const c=at(sq);burn.set(sq,{h:1,x:c.x,y:c.y,t:now(),seed:R(0,99),acc:0,spots:Array.from({length:9},()=>[R(-.42,.42),R(-.42,.42),R(.12,.3)])});
      for(let i=0;i<14*QF;i++)add({k:'ember',x:c.x+R(-.3,.3),y:c.y+R(-.2,.3),vx:R(-1.2,1.2),vy:R(-2.4,-.8),max:R(.6,1.3),size:R(.015,.035)})};
    const spread=(from,to)=>{const a=at(from),b=at(to);jumps.push({a,b,to,t:now()})};
    const grow=()=>{const from=rnd([...burn.keys()]);const[f,r]=fr(from);const o=[[1,0],[-1,0],[0,1],[0,-1]].map(([a,b])=>[f+a,r+b]).filter(([a,b])=>inB(a,b)).map(([a,b])=>sqN(a,b)).filter(s=>!burn.has(s)&&!jumps.some(j=>j.to===s));if(o.length)spread(from,rnd(o))};
    /* a burnt piece crumbles to ash */
    const ash=(sq,key)=>{const c=at(sq),im=new Image();im.src=PIC(key[0],key[1]);const N=6;for(let r=0;r<N;r++)for(let q=0;q<N;q++)add({k:'ash',im,q,r,N,x:c.x-.5+(q+.5)/N,y:c.y-.5+(r+.5)/N,vx:R(-.35,.35),vy:R(-1.1,-.15),max:R(.9,2),size:1/N,rot:0,vr:R(-4,4),wait:(N-1-r)*.03+R(0,.25)});
      for(let i=0;i<30*QF;i++)add({k:'ember',x:c.x+R(-.35,.35),y:c.y+R(-.4,.4),vx:R(-1,1),vy:R(-2.8,-.6),max:R(.7,1.6),size:R(.015,.04)})};
    let last=now(),run=true;A.onClean(()=>{run=false});
    const power=o=>{const t=now();return cl((t-o.t)/2200)*(raining?1-cl((t-raining-o.seed*9)/2600):1)};
    const frame=()=>{if(!run)return;requestAnimationFrame(frame);const t=now();if(LOWL&&t-last<23)return;const dt=Math.min(.05,(t-last)/1000);last=t;if(document.hidden)return;
      const s=A.sz(),w=Math.round(s*8*dpr);if(fc.width!==w){fc.width=fc.height=gc.width=gc.height=w}const u=w/8;
      /* ground */
      gx.setTransform(1,0,0,1,0,0);gx.clearRect(0,0,w,w);gx.setTransform(u,0,0,u,0,0);
      burn.forEach(o=>{const k=cl((t-o.t)/7000)*(raining?1-cl((t-raining-2600)/1400):1);if(k<=0)return;for(const[a,b,r]of o.spots){const rr=r*(.5+k),g=gx.createRadialGradient(o.x+a,o.y+b,0,o.x+a,o.y+b,rr);g.addColorStop(0,`rgba(40,22,12,${.75*k})`);g.addColorStop(1,'rgba(40,22,12,0)');gx.fillStyle=g;gx.save();gx.beginPath();gx.rect(o.x-.5,o.y-.5,1,1);gx.clip();gx.fillRect(o.x-.6,o.y-.6,1.2,1.2);gx.restore()}});
      /* fire */
      const x=fx;x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.globalCompositeOperation='source-over';x.clearRect(0,0,w,w);x.setTransform(u,0,0,u,0,0);
      const blob=(im,px,py,r,a)=>{x.globalAlpha=a;x.drawImage(im,px-r,py-r,r*2,r*2)};
      const bm=A.map(),bt=A.g().turn();
      burn.forEach((o,sq)=>{let p=power(o);if(p<=.01)return;
        /* frozen: a piece stands here and it is not its owner's turn */
        const bp=bm[sq],cold=!raining&&bp&&bp.type!=='k'&&bp.color!==bt,h0=o.h;o.h=cold?Math.max(0,o.h-dt*3.2):Math.min(1,o.h+dt*4.5);
        if(bp&&bp.type!=='k'){if(h0<.15&&o.h>=.15){o.fl=t;for(let i=0;i<16*QF;i++)add({k:'ember',x:o.x+R(-.35,.35),y:o.y+R(0,.4),vx:R(-.9,.9),vy:R(-2.6,-1),max:R(.5,1.1),size:R(.015,.035)});snd.burn()}
          if(h0>.85&&o.h<=.85){o.fz=t;for(let i=0;i<14*QF;i++)add({k:'frost',x:o.x+R(-.45,.45),y:o.y+R(-.4,.4),vx:R(-.25,.25),vy:R(-.5,.1),max:R(.6,1.3),size:R(.03,.07)});tone(1900,.18,{type:'triangle',f2:2600,g:.025})}}
        const flare=o.fl?1-cl((t-o.fl)/450):0,heat=o.h;p*=(.42+.58*heat)*(1+.45*flare);
        blob(S_.glow,o.x,o.y+.1,1.05+.08*Math.sin(t/130+o.seed),.55*Math.min(1,p)*heat);if(heat<1)blob(S_.coldGlow,o.x,o.y+.1,.85,.7*(1-heat));
        if(o.fz&&t-o.fz<600){const q=(t-o.fz)/600;x.globalAlpha=1-q;x.strokeStyle='#bfe3ff';x.lineWidth=.05*(1-q);x.beginPath();x.arc(o.x,o.y,.2+q*.5,0,7);x.stroke()}
        if(flare>0){x.globalAlpha=flare;x.strokeStyle='#ffd54f';x.lineWidth=.06*flare;x.beginPath();x.arc(o.x,o.y,.25+(1-flare)*.55,0,7);x.stroke()}
        /* glowing cracks in the ground */
        x.save();x.globalCompositeOperation='lighter';x.globalAlpha=p*(.5+.3*Math.sin(t/260+o.seed));x.strokeStyle=heat>.5?'#ff6a00':'#3f8cff';x.lineWidth=.025;x.beginPath();for(let i=0;i<4;i++){const a=o.seed+i*1.7;x.moveTo(o.x+Math.cos(a)*.08,o.y+.25+Math.sin(a)*.05);x.lineTo(o.x+Math.cos(a+.3)*.26,o.y+.25+Math.sin(a+.3)*.14);x.lineTo(o.x+Math.cos(a)*.44,o.y+.22+Math.sin(a)*.2)}x.stroke();x.restore();
        /* tongues of flame: tall at the sides, lower in front of the piece, three colours each */
        for(let i=0,nt=LOWL?4:6;i<nt;i++){const q=i/(nt-1)*2-1,sd=o.seed*3+i*2.4,n=Math.sin(t/170+sd)*.5*heat+Math.sin(t/83+sd*1.7)*.3*heat+Math.sin(t/47+sd)*.2*heat,bx=o.x+q*.38,by=o.y+.47-Math.abs(q)*.06,hh=(.38+.42*Math.abs(q)+.17*n)*p,bw=((LOWL?.2:.15)+.02*n)*(.5+.5*p),sway=.1*Math.sin(t/(heat<.5?700:210)+sd)+.06*heat*Math.sin(t/90+sd*2);
          for(const[set,al]of[[C_,1-heat],[T_,heat]])if(al>.02)for(const[z,c0,c1]of set){const H=hh*z,w=bw*(.35+.65*z),g=x.createLinearGradient(0,by,0,by-H*1.1);g.addColorStop(0,c0);g.addColorStop(.45,c1);g.addColorStop(1,c1.replace(/[\d.]+\)$/,'0)'));x.globalAlpha=.85*Math.min(1,p*1.8)*al;x.fillStyle=g;x.beginPath();x.moveTo(bx-w,by);x.bezierCurveTo(bx-w*1.35,by-H*.38,bx-w*.25+sway*.4,by-H*.55,bx+sway*z,by-H);x.bezierCurveTo(bx+w*.45+sway*.5,by-H*.6,bx+w*1.35,by-H*.35,bx+w,by);x.quadraticCurveTo(bx,by+.05,bx-w,by);x.fill()}}
        /* emit: flames from the back, the sides and (lower) in front of the piece */
        o.acc+=dt*26*QF*p*(.3+.7*heat);while(o.acc>1){o.acc--;const z=Math.random(),front=z>.62,side=Math.random()<.45;const ex=side?(Math.random()<.5?-1:1)*R(.22,.42):R(-.36,.36),ey=front?R(.3,.46):R(-.05,.3);
          add({k:'fire',cold:heat<.5,x:o.x+ex,y:o.y+ey,vx:R(-.12,.12)-ex*.35,vy:-(front?R(.5,.9):R(.9,1.7))*(.6+.4*p),max:(front?R(.35,.55):R(.5,.95))*(.6+.4*p),size:(front?R(.12,.19):R(.16,.27))*(.5+.5*p)})}
        if(Math.random()<dt*2.6*p*heat*QF)add({k:'ember',x:o.x+R(-.35,.35),y:o.y+R(-.1,.3),vx:R(-.4,.4),vy:R(-1.9,-.7),max:R(1,2.2),size:R(.012,.03)});
        if(Math.random()<dt*1.8*p*heat*QF)add({k:'smoke',x:o.x+R(-.25,.25),y:o.y-.4,vx:R(-.1,.25),vy:R(-.75,-.35),max:R(1.6,2.8),size:R(.18,.3)});
        if(raining&&Math.random()<dt*5*QF)add({k:'steam',x:o.x+R(-.35,.35),y:o.y+R(-.1,.3),vx:R(-.1,.1),vy:R(-.7,-.3),max:R(.9,1.6),size:R(.15,.28)})});
      /* smoke below, then flames, then sparks */
      for(let i=P.length-1;i>=0;i--){const p=P[i];if(p.wait>0){p.wait-=dt;continue}p.life+=dt;if(p.life>=p.max){P.splice(i,1);continue}
        if(p.k==='ember'){p.vx+=Math.sin(t/180+p.ph)*dt*2.2;p.vy*=1-dt*.5}else if(p.k==='fire')p.vx+=Math.sin(t/120+p.ph)*dt*1.1;else if(p.k==='ash'){p.vx+=Math.sin(t/300+p.ph)*dt*.8;p.rot+=p.vr*dt}
        p.x+=p.vx*dt;p.y+=p.vy*dt}
      for(const p of P)if(p.k==='smoke'||p.k==='steam'){const k=p.life/p.max;blob(S_[p.k],p.x,p.y,p.size*(1+k*2.2),Math.sin(Math.min(1,k*1.2)*Math.PI)*.8)}
      for(const p of P)if(p.k==='ash'){const k=p.wait>0?0:p.life/p.max;x.save();x.globalAlpha=1-k;x.translate(p.x,p.y);x.rotate(p.rot);const im=p.im;if(im.complete&&im.naturalWidth){const z=im.naturalWidth/p.N;x.drawImage(im,p.q*z,p.r*z,z,z,-p.size/2,-p.size/2,p.size,p.size);}x.restore()}
      x.globalCompositeOperation='lighter';
      for(const p of P)if(p.k==='fire'){const k=p.life/p.max,r=p.size*(k<.2?.6+k*2:1-(k-.2)*.75),a=k<.12?k/.12:1-(k-.12)/.88;x.globalAlpha=a*.6;x.drawImage(p.cold?S_.cold:k<.22?S_.core:k<.6?S_.mid:S_.red,p.x-r*.8,p.y-r*1.5,r*1.6,r*3)}
      for(const j of jumps){const k=cl((t-j.t)/900),px=j.a.x+(j.b.x-j.a.x)*k,py=j.a.y+(j.b.y-j.a.y)*k-Math.sin(k*Math.PI)*.55;blob(S_.core,px,py,.16,1);blob(S_.mid,px,py,.3,.8);add({k:'fire',x:px,y:py,vx:R(-.1,.1),vy:R(-.3,.1),max:.45,size:.13})}
      for(let i=jumps.length-1;i>=0;i--)if(t-jumps[i].t>900){ignite(jumps[i].to);snd.burn();jumps.splice(i,1)}
      for(const p of P)if(p.k==='ember'){const k=p.life/p.max;x.globalAlpha=(1-k)*(.6+.4*Math.sin(t/60+p.ph));x.fillStyle=k<.5?'#ffe082':'#ff7a1a';x.beginPath();x.arc(p.x,p.y,p.size,0,7);x.fill()}
      x.globalCompositeOperation='source-over';
      for(const p of P)if(p.k==='frost'){x.globalAlpha=1-p.life/p.max;x.strokeStyle='#e3f3ff';x.lineWidth=.014;x.beginPath();for(let j=0;j<3;j++){const a=p.ph+j*Math.PI/3;x.moveTo(p.x-Math.cos(a)*p.size,p.y-Math.sin(a)*p.size);x.lineTo(p.x+Math.cos(a)*p.size,p.y+Math.sin(a)*p.size)}x.stroke()}
      /* how long the piece can still stand in the fire */
      hot.forEach((h,sq)=>{const o=burn.get(sq);if(!o||raining)return;const k=cl(h.used/BURN),paused=h.key[0]!==A.g().turn();const cxr=o.x+.31,cyr=o.y-.31,rr=.15*(paused?1:1+.06*Math.sin(t/(k>.66?60:150)));x.globalAlpha=.95;x.fillStyle='rgba(15,12,10,.78)';x.beginPath();x.arc(cxr,cyr,rr+.035,0,7);x.fill();
        x.lineCap='round';x.strokeStyle=paused?'#64b5f6':k>.66?'#ff1744':k>.33?'#ff9100':'#ffeb3b';x.lineWidth=.05;x.beginPath();x.arc(cxr,cyr,rr,-Math.PI/2,-Math.PI/2+(1-k)*Math.PI*2);x.stroke();
        if(paused){x.fillStyle='#bbdefb';x.fillRect(cxr-.06,cyr-.065,.04,.13);x.fillRect(cxr+.02,cyr-.065,.04,.13)}
        else{x.fillStyle='#fff';x.font='bold .17px Arial';x.textAlign='center';x.textBaseline='middle';x.fillText(Math.max(1,Math.ceil((BURN-h.used)/1000)),cxr,cyr+.01)}});
      /* rain */
      if(raining){const k=cl((t-raining)/500)*(1-cl((t-raining-RAIN+700)/700));x.globalAlpha=k*.28;x.fillStyle='#24384f';x.fillRect(0,0,8,8);x.globalAlpha=k*.75;x.strokeStyle='#cfe4ff';x.lineWidth=.018;x.beginPath();const n=LOWL?60:130;for(let i=0;i<n;i++){const v=9+i%5,px=((i*1.618)%1*9+8.9-(t/1000*1.6)%9+i*.37)%9-.5,py=((i*.7321)%1*9+t/1000*v)%9-.5;x.moveTo(px,py);x.lineTo(px-.06,py+.36)}x.stroke();
        x.lineWidth=.014;for(let i=0;i<(LOWL?8:18);i++){const q=((t/420+i*.137)%1),id=Math.floor(t/420+i*.137)+i*31,px=((id*.6180339)%1)*8,py=((id*.4142135)%1)*8;x.globalAlpha=k*(1-q)*.8;x.beginPath();x.ellipse(px,py,q*.16,q*.07,0,0,7);x.stroke()}}
      x.globalAlpha=1};
    snd.burn();await A.banner('Пожежа!','Виводь фігури з вогню');if(!A.alive())return;ignite(start);requestAnimationFrame(frame);
    /* the bot answers at once, so every move it makes costs its burning pieces extra time */
    A.onMove(mv=>{if(A.mode==='bot'&&mv.color!==A.human)hot.forEach((h,sq)=>{const p=A.map()[sq];if(p&&p.color+p.type===h.key&&p.color===mv.color)h.used+=2400})});
    let tick=now();
    const T0=now();let lastSpread=now(),lastCr=0,burned=0;
    while(A.alive()&&now()-T0<LEN){
      await sleep(200);pos();
      if(now()-lastCr>R(350,900)){lastCr=now();noise(.05,{type:'highpass',f:2200,g:.06,att:.002})}
      if(now()-lastSpread>SPREAD&&burn.size+jumps.length<14){lastSpread=now();grow();if(Math.random()<.5&&burn.size+jumps.length<13)grow()}
      const dtm=Math.min(1000,now()-tick);tick=now();const turn=A.g().turn();
      const m=A.map();A.threat([...burn.keys()].filter(s=>m[s]&&m[s].type!=='k'));
      for(const sq of burn.keys()){const p=m[sq];if(!p||p.type==='k'){hot.delete(sq);continue}const key=p.color+p.type;const h=hot.get(sq);
        if(!h||h.key!==key){hot.set(sq,{key,used:0});continue}
        if(p.color===turn)h.used+=dtm;
        if(h.used>BURN){hot.delete(sq);if(A.kill(sq,`Вогонь спалив ${PACC[p.type]} на ${sq} (${p.color==='w'?'білі':'чорні'}).`)){burned++;ash(sq,key);snd.burn();A.flash(sq,'#ff9100')}}}}
    A.threat(null);if(!A.alive())return;
    /* rain puts it out */
    hot.clear();jumps.length=0;raining=now();noise(RAIN/1000,{type:'highpass',f:1500,g:.12,att:.5});noise(2.6,{type:'bandpass',f:5200,q:.8,g:.1,att:.3});
    await sleep(RAIN);
    if(!burned&&A.alive())A.say('Жодна фігура не згоріла. Чудова реакція!')}},
/* 3 ─ a black hole pulls everything in */
hole:{i:'🕳',n:'Чорна діра',rar:'l',live:true,omen:'🌀 Стрілки годинника крутяться назад…',
  d:'Посеред дошки відкривається чорна діра. 10 секунд вона щодві секунди підтягує фігури поруч на одну клітинку до себе. Хто потрапить у центр — зникає. Королі занадто важкі.',
  async run(A){
    const m=A.map();const cand=['d4','e4','d5','e5','c4','f4','c5','f5'].filter(s=>!m[s]||m[s].type!=='k');const at=rnd(cand.length?cand:['d4']);
    const sz0=A.sz();const h=mk(A.lay,`z-index:4;border-radius:50%;background:radial-gradient(circle,#000 0 34%,#1a0033 46%,rgba(120,60,255,.55) 58%,rgba(120,60,255,0) 72%)`);
    const ring=mk(h,'inset:8%;border-radius:50%;background:conic-gradient(from 0deg,transparent,rgba(190,150,255,.9),transparent 40%,rgba(255,150,255,.8),transparent 75%);animation:wxSpin 1.1s linear infinite;mix-blend-mode:screen');
    const posH=s=>{const sz=A.sz(),c=A.center(at);Object.assign(h.style,{left:(c.x-sz*s/2)+'px',top:(c.y-sz*s/2)+'px',width:sz*s+'px',height:sz*s+'px'})};
    posH(.1);snd.hum();await A.banner('Чорна діра!','Тримай фігури подалі від неї');
    for(let i=0;i<=10;i++){posH(.1+i*.17);await sleep(30)}
    let eaten=0;const T0=now();let pulls=0;
    while(A.alive()&&pulls<5){
      const mm=A.map();A.threat(near(at).filter(s=>mm[s]&&mm[s].type!=='k'));
      await sleep(Math.max(0,T0+2000*(pulls+1)-now()));if(!A.alive())break;pulls++;posH(1.9);noise(.7,{type:'bandpass',f:200,f2:800,g:.3});A.shake(3);
      const mp=A.map();const list=Object.keys(mp).filter(s=>mp[s].type!=='k'&&s!==at&&cheb(s,at)<=3).sort((a,b)=>cheb(a,at)-cheb(b,at));
      for(const s of list){const p=A.map()[s];if(!p)continue;const[f,r]=fr(s),[af,ar]=fr(at);const to=sqN(f+Math.sign(af-f),r+Math.sign(ar-r));
        if(to===at){if(A.kill(s,`Чорна діра поглинула ${colName(p.color)} ${PACC[p.type]}.`)){eaten++;A.flash(s,'#b388ff')}}
        else if(!A.map()[to])A.move(s,to,null)}
      await sleep(150);posH(1.7)}
    A.threat(null);for(let i=10;i>=0;i--){posH(.1+i*.17);await sleep(30)}h.remove();
    A.log(eaten?`Чорна діра закрилась. Поглинула фігур: ${eaten}.`:'Чорна діра закрилась, нікого не поглинувши.')}},
/* 4 ─ FOURTH WALL: a piece jumps out of the board and runs around the website */
escape:{i:'🏃',n:'Втеча з дошки',rar:'c',live:true,omen:'🚪 Хтось смикає ручку вікна браузера…',
  d:'Фігура вистрибує з дошки й 10 секунд бігає по всьому сайту: скаче по клітинках і заважає, визирає з-за краю екрана, стукає в скло. Потім сама повертається на місце.',
  async run(A){
    const m=A.map();const from=victimSquare(A,m);const p=from&&m[from];if(!p)return;
    const sz=Math.max(48,A.sz()*1.1);const st=A.pageCenter(from);
    const el=mk(A.page,`width:${sz}px;height:${sz}px;pointer-events:none;z-index:2;filter:drop-shadow(0 6px 6px rgba(0,0,0,.6))`,`<img src="${pic(p)}" style="width:100%;height:100%;display:block">`);
    place(el,st,sz,sz);
    if(!A.kill(from,`${cap(p)} з ${from} ${fem(p)?'вистрибнула':'вистрибнув'} з дошки й тікає по сайту!`)){el.remove();return}
    const tok={};snd.whoosh();A.say('Фігура втекла з дошки погуляти! Скоро повернеться сама.');
    const W=innerWidth,Hh=innerHeight;let x=st.x-sz/2,y=st.y-sz/2;
    const spots=[[.03,.2],[.04,.75],[.5,.02],[.94,.08],[.93,.6],[.7,.93],[.25,.93],[.5,.5],[.97,.95],[.15,.45]];
    const T0=now();let knocked=false;
    let hops=0;
    while(A.alive()&&now()-T0<9500){
      /* every second jump lands on the board, right in the way */
      let s=rnd(spots),nx=s[0]*W-sz/2,ny=s[1]*Hh-sz/2;if(hops++%2){const c=A.pageCenter(rnd(ALL));nx=c.x-sz/2;ny=c.y-sz/2;s=[.5,.5]}el.style.transform=nx<x?'scaleX(-1)':'';
      if(!await glide(el,x,y,nx,ny,750+Math.random()*300,{hop:sz*.8,tok}))break;x=nx;y=ny;snd.squeak();
      /* peek from behind the edge of the screen */
      if(s[0]>.9||s[0]<.06){const ex=s[0]>.5?W-sz*.35:-sz*.65;if(!await glide(el,x,y,ex,y,300,{tok}))break;await sleep(500);if(tok.stop)break;if(!await glide(el,ex,y,x,y,300,{tok}))break}
      /* knock on the glass once */
      if(!knocked&&now()-T0>4000&&!tok.stop){knocked=true;const a=el.animate([{transform:'scale(1)',filter:'blur(0)'},{transform:'scale(3.2)',filter:'blur(1px)',offset:.35},{transform:'scale(3.2)',filter:'blur(1px)',offset:.8},{transform:'scale(1)',filter:'blur(0)'}],{duration:1600});setTimeout(snd.knock,500);await a.finished.catch(()=>{})}}
    if(!A.alive())return;
    /* it comes home by itself: to its own square, or to the nearest free one */
    el.style.transform='';
    for(let tr=0;tr<12&&A.alive();tr++){
      const m2=A.map();const free=[from,...ALL.filter(s=>s!==from).sort((a,b)=>manh(a,from)-manh(b,from))].find(s=>!m2[s]&&!(p.type==='p'&&(s[1]==='1'||s[1]==='8')));
      const back=A.pageCenter(free||from);await glide(el,x,y,back.x-sz/2,back.y-sz/2,tr?250:700,{hop:tr?sz*.3:sz});x=back.x-sz/2;y=back.y-sz/2;if(!A.alive())return;
      const at=putBack(A,from,p);if(at){el.remove();snd.thud();A.log(`${cap(p)} ${fem(p)?'нагулялась і повернулась':'нагулявся і повернувся'} на ${at}.`);A.say(`Утікач повернувся на ${at}.`);return}
      await sleep(600)}}},
/* 5 ─ FOURTH WALL: somebody else's mouse */
cursor:{i:'🖱',n:'Чужа мишка',rar:'c',live:true,omen:'🖐 Мишка сама трохи посунулась…',
  d:'На екрані зʼявляється чужий курсор. Він клацає по сайту, а потім хапає фігуру і пересуває її на сусідню клітинку. Встигни натиснути на курсор, і він злякається.',
  async run(A){
    const W=innerWidth,Hh=innerHeight,cs=30;const cur=mk(A.page,`width:${cs}px;height:${cs}px;pointer-events:auto;cursor:pointer;z-index:3;filter:drop-shadow(1px 2px 2px rgba(0,0,0,.5))`,CURSOR);
    const tok={};let scared=false;cur.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();if(!scared){scared=true;tok.stop=true}});
    let x=W+20,y=Hh*.6;place(cur,{x,y},0,0);
    const ripple=()=>{const r=mk(A.page,`left:${x-12}px;top:${y-12}px;width:24px;height:24px;border:2px solid #fff;border-radius:50%`);r.animate([{transform:'scale(.3)',opacity:1},{transform:'scale(2)',opacity:0}],{duration:400,fill:'forwards'});setTimeout(()=>r.remove(),420);snd.click()};
    const go=async(nx,ny,ms)=>{const ok=await glide(cur,x,y,nx,ny,ms,{tok});if(ok){x=nx;y=ny}return ok};
    A.say('Хтось інший рухає мишкою! Натисни на чужий курсор.');
    const navs=[...document.querySelectorAll('#nav a,#nav .it,#nav button,#side button,.btn')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.top>0&&r.bottom<Hh});
    let ok=true;
    for(let i=0;i<2&&ok;i++){const t=navs.length?rnd(navs).getBoundingClientRect():{left:W*Math.random(),top:Hh*Math.random(),width:0,height:0};ok=await go(t.left+t.width/2,t.top+t.height/2,900);if(ok){ripple();await sleep(350)}}
    /* then it grabs a piece */
    const m=A.map();let mvF=null,mvT=null;for(const s of Object.keys(m).sort(()=>Math.random()-.5)){if(m[s].type==='k')continue;const opts=near(s).filter(t=>!m[t]&&!(m[s].type==='p'&&(t[1]==='1'||t[1]==='8')));if(opts.length){mvF=s;mvT=rnd(opts);break}}
    if(ok&&mvF&&A.alive()){const a=A.pageCenter(mvF);ok=await go(a.x,a.y,800);
      if(ok){ripple();cur.innerHTML=GRAB;await sleep(300);const p=A.map()[mvF];
        if(p&&!scared){const sz=A.sz();const ghost=mk(A.page,`width:${sz}px;height:${sz}px;z-index:2;opacity:.9`,`<img src="${pic(p)}" style="width:100%;height:100%">`);place(ghost,a,sz,sz);
          const b=A.pageCenter(mvT);const t0=now();await new Promise(res=>{const f=()=>{const k=Math.min(1,(now()-t0)/700);const xx=a.x+(b.x-a.x)*k,yy=a.y+(b.y-a.y)*k;cur.style.left=xx+'px';cur.style.top=yy+'px';ghost.style.left=(xx-sz/2)+'px';ghost.style.top=(yy-sz/2)+'px';if(k<1&&!tok.stop)requestAnimationFrame(f);else res()};f()});
          ghost.remove();x=parseFloat(cur.style.left);y=parseFloat(cur.style.top);
          if(!scared){if(A.move(mvF,mvT,`Чужа мишка пересунула ${colName(p.color)} ${PACC[p.type]} з ${mvF} на ${mvT}.`)){snd.pop();A.flash(mvT,'#80deea');A.say('Чужа мишка пересунула фігуру!')}}}
        cur.innerHTML=CURSOR}}
    if(scared){snd.squeak();A.log('Ти налякав чужу мишку, і вона втекла.');A.say('Курсор злякався й утік!');tok.stop=false;cur.animate([{transform:'rotate(0)'},{transform:'rotate(25deg)'},{transform:'rotate(-25deg)'},{transform:'rotate(0)'}],{duration:300});await glide(cur,x,y,W+60,y-80,450)}
    else{cur.animate([{transform:'translateX(0)'},{transform:'translateX(-8px)'},{transform:'translateX(8px)'},{transform:'translateX(0)'}],{duration:200,iterations:3});await sleep(650);await glide(cur,x,y,W+60,Hh*.3,800)}}},
/* 6 ─ a chicken lays eggs that hatch into pawns */
chicken:{i:'🐔',n:'Курка',rar:'r',live:true,omen:'🐣 Десь кудкудакає…',
  d:'Курка бігає по дошці й несе 3 яйця. Через 3 секунди з яйця вилуплюється пішак: на половині білих — білий, на половині чорних — чорний. Стань фігурою на яйце, і воно розібʼється.',
  async run(A){
    const sz0=A.sz();const ch=mk(A.lay,`width:${sz0*.95}px;height:${sz0*.95}px;z-index:7;filter:drop-shadow(0 3px 3px rgba(0,0,0,.5))`,CHICK);
    const empt=()=>{const m=A.map();return ALL.filter(s=>!m[s]&&+s[1]>=2&&+s[1]<=7)};let pos=rnd(empt())||'d4';const c=A.center(pos);
    place(ch,{x:-sz0,y:c.y},sz0*.95,sz0*.95);await glide(ch,-sz0,c.y-sz0*.5,c.x-sz0*.48,c.y-sz0*.5,700,{hop:sz0*.3});snd.cluck();
    const eggs=[];const T0=now();let laid=0;
    const tickEggs=()=>{const m=A.map();for(const e of eggs){if(e.done)continue;const cc=A.center(e.sq),sz=A.sz();Object.assign(e.el.style,{left:(cc.x-sz*.22)+'px',top:(cc.y-sz*.28)+'px',width:sz*.44+'px',height:sz*.56+'px'});
        if(m[e.sq]){e.done=true;e.el.innerHTML='<svg viewBox="0 0 40 40" width="100%" height="100%"><circle cx="20" cy="24" r="12" fill="#fff8e1"/><circle cx="20" cy="24" r="6" fill="#ffb300"/></svg>';e.el.animate([{opacity:1},{opacity:0}],{duration:900,delay:500,fill:'forwards'});snd.chomp();continue}
        if(now()-e.t>3000){e.done=true;const col=+e.sq[1]<=4?'w':'b';const ok=A.add(e.sq,{type:'p',color:col},`З яйця на ${e.sq} вилупився ${col==='w'?'білий':'чорний'} пішак!`);
          e.el.animate([{transform:'scale(1)'},{transform:'scale(1.3) rotate(10deg)'},{transform:'scale(0)'}],{duration:400,fill:'forwards'});if(ok){snd.chirp();A.flash(e.sq,'#ffeb3b')}else snd.pop()}}};
    while(A.alive()&&now()-T0<10000){const opts=near(pos).filter(s=>{const m=A.map();return!m[s]});const nx=opts.length?rnd(opts):pos;const a=A.center(pos),b=A.center(nx),sz=A.sz();ch.querySelector('svg').style.transform=b.x<a.x?'scaleX(-1)':'';pos=nx;
      await glide(ch,a.x-sz*.48,a.y-sz*.5,b.x-sz*.48,b.y-sz*.5,500,{hop:sz*.15});tickEggs();
      if(laid<3&&now()-T0>2200+laid*2600&&+pos[1]>=2&&+pos[1]<=7&&!A.map()[pos]&&!eggs.some(e=>e.sq===pos)){laid++;snd.cluck();const el=mk(A.lay,'z-index:5',EGG);eggs.push({sq:pos,el,t:now()});tickEggs()}}
    {const a=A.center(pos),sz=A.sz();glide(ch,a.x-sz*.48,a.y-sz*.5,sz*9,a.y-sz*.5,900,{hop:sz*.2})}
    const T1=now();while(A.alive()&&eggs.some(e=>!e.done)&&now()-T1<5000){await sleep(150);tickEggs()}}},
};};
})();
