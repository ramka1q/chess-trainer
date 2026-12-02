/* ================= ШАХИ-БУРЯ: LIVE EVENTS =================
   Five real-time events. They run WHILE you keep playing: you can react to them
   (move the hunted piece away, leave the fire…). One of them breaks the fourth wall
   and leave the board for the rest of the website. Loaded before storm.js, which merges them into EVENTS.
   Each event: {i,n,rar,omen,d,live:true, run(A)} — A is the live API built by StormRun (see liveApi in storm.js). */
(function(){
'use strict';
window.STORM_LIVE_DEF=function(H){
const {sqN,fr,PNAME,PACC,noise,tone,ac}=H;
/* recorded sounds (snd/*.mp3, loaded by mate.js) */
const rec=(n,v=.8,r=1)=>{try{return window.STORM_MATE&&STORM_MATE.sample(ac,n,v,r)}catch(e){return false}};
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
  el.style.left=(x0+(x1-x0)*e)+'px';el.style.top=(y0+(y1-y0)*e-Math.sin(k*Math.PI)*hop)+'px';if(k<1)(document.hidden?setTimeout(f,40):requestAnimationFrame(f));else res(true)};f()})}
const place=(el,c,w,h)=>{el.style.left=(c.x-w/2)+'px';el.style.top=(c.y-h/2)+'px'};
/* Every live event is split in two halves, so it also works online:
   run(A)  — the logic. It runs only where the game is decided (alone, or on the host of an online game).
             It changes the board through A.kill / A.move / A.add and shows things with A.fx('command', …).
   view(A) — the pictures. A.fx runs the command here and (online) sends it to the friend, whose copy of the
             same view draws exactly the same thing. Commands marked .now skip the friend's queue. */
const R_=(a,b)=>a+Math.random()*(b-a);
return{
/* 1 ─ the dinosaur hunts the nearest piece */
dino:{i:'🦖',n:'Динозавр',rar:'e',live:true,omen:'🌿 Земля здригається від важких кроків…',
  d:'Динозавр зʼявляється якнайдалі від усіх фігур, цілу хвилину дуже повільно ходить по клітинках і йде до найближчої фігури. Не встиг відвести її — зʼїсть. Встиг — він піде до іншої. Короля не чіпає.',
  view(A){let d=null,mark=null,pos=null;const W=()=>A.sz()*1.3;
    const flip=(a,b)=>{const s=d.querySelector('svg');s.style.transform=b.x<a.x-1?'scaleX(-1)':b.x>a.x+1?'':s.style.transform};
    return{
      spawn(p){pos=p;d=mk(A.lay,`width:${W()}px;height:${W()*.8}px;z-index:6;filter:drop-shadow(0 5px 4px rgba(0,0,0,.55));transition:transform .2s`,DINO);mark=mk(A.lay,'opacity:0');mark.className='wxDanger';
        const c=A.center(p),left=c.x<A.sz()*4,off={x:left?-W():A.sz()*8+W(),y:c.y};d.querySelector('svg').style.transform=left?'':'scaleX(-1)';
        place(d,off,W(),W()*.8);snd.roar();return glide(d,off.x-W()/2,off.y-W()*.4,c.x-W()/2,c.y-W()*.55,2200,{hop:A.sz()*.15}).then(()=>snd.thud(.35))},
      mark(sq){if(!mark)return;if(!sq){mark.style.opacity=0;return}const c=A.center(sq),sz=A.sz();Object.assign(mark.style,{left:(c.x-sz/2)+'px',top:(c.y-sz/2)+'px',width:sz+'px',height:sz+'px',opacity:1})},
      step(to,ms){if(!d)return;const a=A.center(pos),b=A.center(to);flip(a,b);pos=to;return glide(d,parseFloat(d.style.left),parseFloat(d.style.top),b.x-W()/2,b.y-W()*.55,ms,{hop:A.sz()*.12}).then(()=>{snd.thud();A.shake(2)})},
      chomp(){if(!d)return;d.style.transform='scale(1.25) rotate(-8deg)';snd.chomp();setTimeout(()=>{if(d)d.style.transform=''},250)},
      leave(){if(!d)return;mark&&mark.remove();snd.roar();const a=A.center(pos),sz=A.sz(),ex=a.x<sz*4?-W()*1.5:sz*8+W()*.5;return glide(d,a.x-W()/2,a.y-W()*.55,ex,a.y-W()*.55,1200,{hop:sz*.2})},
      cleanup(){d&&d.remove();mark&&mark.remove()}}},
  async run(A){
    /* it appears on the empty square that is the farthest from every piece */
    const m0=A.map(),men=Object.keys(m0);const far=ALL.filter(s=>!m0[s]).map(s=>({s,d:Math.min(...men.map(p=>cheb(p,s))),e:Math.min(...men.map(p=>manh(p,s))),r:Math.random()})).sort((a,b)=>b.d-a.d||b.e-a.e||b.r-a.r);
    let pos=far.length?far[0].s:'d4';
    await A.banner('Динозавр!','Ціла хвилина: відводь фігури, до яких він іде');await A.fx('spawn',pos);await sleep(900);
    const T0=now();let eaten=0;
    while(A.alive()&&now()-T0<60000){
      const m=A.map();const tg=Object.keys(m).filter(s=>m[s].type!=='k');if(!tg.length)break;
      tg.sort((a,b)=>cheb(a,pos)-cheb(b,pos)||manh(a,pos)-manh(b,pos)||Math.random()-.5);const t=tg[0];A.threat([t]);A.fx('mark',t);
      if(t===pos){A.fx('chomp');const p=m[t];
        const ok=A.kill(t,`Динозавр зʼїв ${colName(p.color)} ${PACC[p.type]} на ${t}.`);await sleep(250);
        if(ok){eaten++;A.flash(t,'#ff1744')}else{snd.squeak();const n=near(pos).filter(s=>!m[s]);if(n.length)pos=rnd(n)}
        await sleep(1350);await A.fx('step',pos,2700);continue}
      const[pf,pr]=fr(pos),[tf,tr]=fr(t);pos=sqN(pf+Math.sign(tf-pf),pr+Math.sign(tr-pr));
      await A.fx('step',pos,3720);await sleep(780)}
    A.threat(null);A.fx('mark',null);
    if(A.alive())await A.fx('leave');
    if(!eaten)A.say('Ти встиг відвести всі фігури. Динозавр пішов голодним!')}},
/* 2 ─ fire spreads from square to square: particle flames, embers, smoke, charred squares, then rain.
   Slow: 30 s, a new square about every 4 s. A piece's 6 seconds run only on its owner's turn (so waiting
   never hurts the opponent): then the flames roar orange, otherwise they freeze into small blue ones */
fire:{i:'🔥',n:'Пожежа',rar:'l',live:true,omen:'🚬 Пахне димом…',
  d:'Одна клітинка спалахує, і вогонь 30 секунд повільно розповзається. Час фігури у вогні (6 секунд) іде тільки на ході її власника: тоді полумʼя оранжеве. На чужому ході воно застигає синім, і час стоїть. Потім іде дощ.',
  view(A){
    const BURN=6000,RAIN=4200;
    const LOWL=(window.matchMedia&&matchMedia('(pointer:coarse)').matches)||innerWidth<760||(navigator.hardwareConcurrency||8)<=4,QF=LOWL?.5:1;
    const R=R_,cl=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
    let burn=new Map(),hot=new Map();const jumps=[];let raining=0;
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
    let last=now(),run=true,lastCr=0;
    const power=o=>{const t=now();return cl((t-o.t)/2200)*(raining?1-cl((t-raining-o.seed*9)/2600):1)};
    const frame=()=>{if(!run)return;requestAnimationFrame(frame);const t=now();if(LOWL&&t-last<23)return;const dt=Math.min(.05,(t-last)/1000);last=t;if(document.hidden)return;
      if(burn.size&&!raining&&t-lastCr>R(350,900)){lastCr=t;noise(.05,{type:'highpass',f:2200,g:.06,att:.002})}
      burn.forEach((o,sq)=>{const c=at(sq);o.x=c.x;o.y=c.y});
      const s=A.sz(),w=Math.round(s*8*dpr);if(fc.width!==w){fc.width=fc.height=gc.width=gc.height=w}const u=w/8;
      gx.setTransform(1,0,0,1,0,0);gx.clearRect(0,0,w,w);gx.setTransform(u,0,0,u,0,0);
      burn.forEach(o=>{const k=cl((t-o.t)/7000)*(raining?1-cl((t-raining-2600)/1400):1);if(k<=0)return;for(const[a,b,r]of o.spots){const rr=r*(.5+k),g=gx.createRadialGradient(o.x+a,o.y+b,0,o.x+a,o.y+b,rr);g.addColorStop(0,`rgba(40,22,12,${.75*k})`);g.addColorStop(1,'rgba(40,22,12,0)');gx.fillStyle=g;gx.save();gx.beginPath();gx.rect(o.x-.5,o.y-.5,1,1);gx.clip();gx.fillRect(o.x-.6,o.y-.6,1.2,1.2);gx.restore()}});
      const x=fx;x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.globalCompositeOperation='source-over';x.clearRect(0,0,w,w);x.setTransform(u,0,0,u,0,0);
      const blob=(im,px,py,r,a)=>{x.globalAlpha=a;x.drawImage(im,px-r,py-r,r*2,r*2)};
      const bm=A.map(),bt=A.g().turn();
      burn.forEach((o,sq)=>{let p=power(o);if(p<=.01)return;
        const bp=bm[sq],cold=!raining&&bp&&bp.type!=='k'&&bp.color!==bt,h0=o.h;o.h=cold?Math.max(0,o.h-dt*3.2):Math.min(1,o.h+dt*4.5);
        if(bp&&bp.type!=='k'){if(h0<.15&&o.h>=.15){o.fl=t;for(let i=0;i<16*QF;i++)add({k:'ember',x:o.x+R(-.35,.35),y:o.y+R(0,.4),vx:R(-.9,.9),vy:R(-2.6,-1),max:R(.5,1.1),size:R(.015,.035)});snd.burn()}
          if(h0>.85&&o.h<=.85){o.fz=t;for(let i=0;i<14*QF;i++)add({k:'frost',x:o.x+R(-.45,.45),y:o.y+R(-.4,.4),vx:R(-.25,.25),vy:R(-.5,.1),max:R(.6,1.3),size:R(.03,.07)});tone(1900,.18,{type:'triangle',f2:2600,g:.025})}}
        const flare=o.fl?1-cl((t-o.fl)/450):0,heat=o.h;p*=(.42+.58*heat)*(1+.45*flare);
        blob(S_.glow,o.x,o.y+.1,1.05+.08*Math.sin(t/130+o.seed),.55*Math.min(1,p)*heat);if(heat<1)blob(S_.coldGlow,o.x,o.y+.1,.85,.7*(1-heat));
        if(o.fz&&t-o.fz<600){const q=(t-o.fz)/600;x.globalAlpha=1-q;x.strokeStyle='#bfe3ff';x.lineWidth=.05*(1-q);x.beginPath();x.arc(o.x,o.y,.2+q*.5,0,7);x.stroke()}
        if(flare>0){x.globalAlpha=flare;x.strokeStyle='#ffd54f';x.lineWidth=.06*flare;x.beginPath();x.arc(o.x,o.y,.25+(1-flare)*.55,0,7);x.stroke()}
        x.save();x.globalCompositeOperation='lighter';x.globalAlpha=p*(.5+.3*Math.sin(t/260+o.seed));x.strokeStyle=heat>.5?'#ff6a00':'#3f8cff';x.lineWidth=.025;x.beginPath();for(let i=0;i<4;i++){const a=o.seed+i*1.7;x.moveTo(o.x+Math.cos(a)*.08,o.y+.25+Math.sin(a)*.05);x.lineTo(o.x+Math.cos(a+.3)*.26,o.y+.25+Math.sin(a+.3)*.14);x.lineTo(o.x+Math.cos(a)*.44,o.y+.22+Math.sin(a)*.2)}x.stroke();x.restore();
        for(let i=0,nt=LOWL?4:6;i<nt;i++){const q=i/(nt-1)*2-1,sd=o.seed*3+i*2.4,n=Math.sin(t/170+sd)*.5*heat+Math.sin(t/83+sd*1.7)*.3*heat+Math.sin(t/47+sd)*.2*heat,bx=o.x+q*.38,by=o.y+.47-Math.abs(q)*.06,hh=(.38+.42*Math.abs(q)+.17*n)*p,bw=((LOWL?.2:.15)+.02*n)*(.5+.5*p),sway=.1*Math.sin(t/(heat<.5?700:210)+sd)+.06*heat*Math.sin(t/90+sd*2);
          for(const[set,al]of[[C_,1-heat],[T_,heat]])if(al>.02)for(const[z,c0,c1]of set){const H=hh*z,w2=bw*(.35+.65*z),g=x.createLinearGradient(0,by,0,by-H*1.1);g.addColorStop(0,c0);g.addColorStop(.45,c1);g.addColorStop(1,c1.replace(/[\d.]+\)$/,'0)'));x.globalAlpha=.85*Math.min(1,p*1.8)*al;x.fillStyle=g;x.beginPath();x.moveTo(bx-w2,by);x.bezierCurveTo(bx-w2*1.35,by-H*.38,bx-w2*.25+sway*.4,by-H*.55,bx+sway*z,by-H);x.bezierCurveTo(bx+w2*.45+sway*.5,by-H*.6,bx+w2*1.35,by-H*.35,bx+w2,by);x.quadraticCurveTo(bx,by+.05,bx-w2,by);x.fill()}}
        o.acc+=dt*26*QF*p*(.3+.7*heat);while(o.acc>1){o.acc--;const z=Math.random(),front=z>.62,side=Math.random()<.45;const ex=side?(Math.random()<.5?-1:1)*R(.22,.42):R(-.36,.36),ey=front?R(.3,.46):R(-.05,.3);
          add({k:'fire',cold:heat<.5,x:o.x+ex,y:o.y+ey,vx:R(-.12,.12)-ex*.35,vy:-(front?R(.5,.9):R(.9,1.7))*(.6+.4*p),max:(front?R(.35,.55):R(.5,.95))*(.6+.4*p),size:(front?R(.12,.19):R(.16,.27))*(.5+.5*p)})}
        if(Math.random()<dt*2.6*p*heat*QF)add({k:'ember',x:o.x+R(-.35,.35),y:o.y+R(-.1,.3),vx:R(-.4,.4),vy:R(-1.9,-.7),max:R(1,2.2),size:R(.012,.03)});
        if(Math.random()<dt*1.8*p*heat*QF)add({k:'smoke',x:o.x+R(-.25,.25),y:o.y-.4,vx:R(-.1,.25),vy:R(-.75,-.35),max:R(1.6,2.8),size:R(.18,.3)});
        if(raining&&Math.random()<dt*5*QF)add({k:'steam',x:o.x+R(-.35,.35),y:o.y+R(-.1,.3),vx:R(-.1,.1),vy:R(-.7,-.3),max:R(.9,1.6),size:R(.15,.28)})});
      for(let i=P.length-1;i>=0;i--){const p=P[i];if(p.wait>0){p.wait-=dt;continue}p.life+=dt;if(p.life>=p.max){P.splice(i,1);continue}
        if(p.k==='ember'){p.vx+=Math.sin(t/180+p.ph)*dt*2.2;p.vy*=1-dt*.5}else if(p.k==='fire')p.vx+=Math.sin(t/120+p.ph)*dt*1.1;else if(p.k==='ash'){p.vx+=Math.sin(t/300+p.ph)*dt*.8;p.rot+=p.vr*dt}
        p.x+=p.vx*dt;p.y+=p.vy*dt}
      for(const p of P)if(p.k==='smoke'||p.k==='steam'){const k=p.life/p.max;blob(S_[p.k],p.x,p.y,p.size*(1+k*2.2),Math.sin(Math.min(1,k*1.2)*Math.PI)*.8)}
      for(const p of P)if(p.k==='ash'){const k=p.wait>0?0:p.life/p.max;x.save();x.globalAlpha=1-k;x.translate(p.x,p.y);x.rotate(p.rot);const im=p.im;if(im.complete&&im.naturalWidth){const z=im.naturalWidth/p.N;x.drawImage(im,p.q*z,p.r*z,z,z,-p.size/2,-p.size/2,p.size,p.size);}x.restore()}
      x.globalCompositeOperation='lighter';
      for(const p of P)if(p.k==='fire'){const k=p.life/p.max,r=p.size*(k<.2?.6+k*2:1-(k-.2)*.75),a=k<.12?k/.12:1-(k-.12)/.88;x.globalAlpha=a*.6;x.drawImage(p.cold?S_.cold:k<.22?S_.core:k<.6?S_.mid:S_.red,p.x-r*.8,p.y-r*1.5,r*1.6,r*3)}
      for(const j of jumps){const k=cl((t-j.t)/900),a=at(j.from),b=at(j.to),px=a.x+(b.x-a.x)*k,py=a.y+(b.y-a.y)*k-Math.sin(k*Math.PI)*.55;blob(S_.core,px,py,.16,1);blob(S_.mid,px,py,.3,.8);add({k:'fire',x:px,y:py,vx:R(-.1,.1),vy:R(-.3,.1),max:.45,size:.13})}
      for(let i=jumps.length-1;i>=0;i--)if(t-jumps[i].t>950)jumps.splice(i,1);
      for(const p of P)if(p.k==='ember'){const k=p.life/p.max;x.globalAlpha=(1-k)*(.6+.4*Math.sin(t/60+p.ph));x.fillStyle=k<.5?'#ffe082':'#ff7a1a';x.beginPath();x.arc(p.x,p.y,p.size,0,7);x.fill()}
      x.globalCompositeOperation='source-over';
      for(const p of P)if(p.k==='frost'){x.globalAlpha=1-p.life/p.max;x.strokeStyle='#e3f3ff';x.lineWidth=.014;x.beginPath();for(let j=0;j<3;j++){const a=p.ph+j*Math.PI/3;x.moveTo(p.x-Math.cos(a)*p.size,p.y-Math.sin(a)*p.size);x.lineTo(p.x+Math.cos(a)*p.size,p.y+Math.sin(a)*p.size)}x.stroke()}
      hot.forEach((h,sq)=>{const o=burn.get(sq);if(!o||raining)return;const k=cl(h.used/BURN),paused=h.key[0]!==A.g().turn();const cxr=o.x+.31,cyr=o.y-.31,rr=.15*(paused?1:1+.06*Math.sin(t/(k>.66?60:150)));x.globalAlpha=.95;x.fillStyle='rgba(15,12,10,.78)';x.beginPath();x.arc(cxr,cyr,rr+.035,0,7);x.fill();
        x.lineCap='round';x.strokeStyle=paused?'#64b5f6':k>.66?'#ff1744':k>.33?'#ff9100':'#ffeb3b';x.lineWidth=.05;x.beginPath();x.arc(cxr,cyr,rr,-Math.PI/2,-Math.PI/2+(1-k)*Math.PI*2);x.stroke();
        if(paused){x.fillStyle='#bbdefb';x.fillRect(cxr-.06,cyr-.065,.04,.13);x.fillRect(cxr+.02,cyr-.065,.04,.13)}
        else{x.fillStyle='#fff';x.font='bold .17px Arial';x.textAlign='center';x.textBaseline='middle';x.fillText(Math.max(1,Math.ceil((BURN-h.used)/1000)),cxr,cyr+.01)}});
      if(raining){const k=cl((t-raining)/500)*(1-cl((t-raining-RAIN+700)/700));x.globalAlpha=k*.28;x.fillStyle='#24384f';x.fillRect(0,0,8,8);x.globalAlpha=k*.75;x.strokeStyle='#cfe4ff';x.lineWidth=.018;x.beginPath();const n=LOWL?60:130;for(let i=0;i<n;i++){const v=9+i%5,px=((i*1.618)%1*9+8.9-(t/1000*1.6)%9+i*.37)%9-.5,py=((i*.7321)%1*9+t/1000*v)%9-.5;x.moveTo(px,py);x.lineTo(px-.06,py+.36)}x.stroke();
        x.lineWidth=.014;for(let i=0;i<(LOWL?8:18);i++){const q=((t/420+i*.137)%1),id=Math.floor(t/420+i*.137)+i*31,px=((id*.6180339)%1)*8,py=((id*.4142135)%1)*8;x.globalAlpha=k*(1-q)*.8;x.beginPath();x.ellipse(px,py,q*.16,q*.07,0,0,7);x.stroke()}}
      x.globalAlpha=1};
    requestAnimationFrame(frame);
    return{
      ignite(sq){if(burn.has(sq))return;const c=at(sq);snd.burn();burn.set(sq,{h:1,x:c.x,y:c.y,t:now(),seed:R(0,99),acc:0,spots:Array.from({length:9},()=>[R(-.42,.42),R(-.42,.42),R(.12,.3)])});
        for(let i=0;i<14*QF;i++)add({k:'ember',x:c.x+R(-.3,.3),y:c.y+R(-.2,.3),vx:R(-1.2,1.2),vy:R(-2.4,-.8),max:R(.6,1.3),size:R(.015,.035)})},
      jump(from,to){jumps.push({from,to,t:now()})},
      hot(o){hot=new Map(Object.entries(o||{}).map(([k,v])=>[k,{key:v[0],used:v[1]}]))},
      ash(sq,key){const c=at(sq),im=new Image();im.src=PIC(key[0],key[1]);const N=6;for(let r=0;r<N;r++)for(let q=0;q<N;q++)add({k:'ash',im,q,r,N,x:c.x-.5+(q+.5)/N,y:c.y-.5+(r+.5)/N,vx:R(-.35,.35),vy:R(-1.1,-.15),max:R(.9,2),size:1/N,rot:0,vr:R(-4,4),wait:(N-1-r)*.03+R(0,.25)});
        for(let i=0;i<30*QF;i++)add({k:'ember',x:c.x+R(-.35,.35),y:c.y+R(-.4,.4),vx:R(-1,1),vy:R(-2.8,-.6),max:R(.7,1.6),size:R(.015,.04)});snd.burn()},
      rain(){hot.clear();jumps.length=0;raining=now();noise(RAIN/1000,{type:'highpass',f:1500,g:.12,att:.5});noise(2.6,{type:'bandpass',f:5200,q:.8,g:.1,att:.3})},
      cleanup(){run=false}}},
  async run(A){
    const LEN=30000,SPREAD=3900,BURN=6000,RAIN=4200;
    const m0=A.map();const pcs=Object.keys(m0).filter(s=>m0[s].type!=='k'&&+s[1]>=3&&+s[1]<=6);const start=pcs.length?rnd(pcs):rnd(['d4','e4','d5','e5']);
    const burn=new Set(),pend=[],hot=new Map();
    const grow=()=>{const from=rnd([...burn]);const[f,r]=fr(from);const o=[[1,0],[-1,0],[0,1],[0,-1]].map(([a,b])=>[f+a,r+b]).filter(([a,b])=>inB(a,b)).map(([a,b])=>sqN(a,b)).filter(s=>!burn.has(s)&&!pend.some(j=>j.to===s));
      if(o.length){const to=rnd(o);pend.push({to,t:now()});A.fx('jump',from,to)}};
    await A.banner('Пожежа!','Виводь фігури з вогню');if(!A.alive())return;burn.add(start);A.fx('ignite',start);
    /* the bot answers at once, so every move it makes costs its burning pieces extra time */
    A.onMove(mv=>{if(A.mode==='bot'&&mv.color!==A.human)hot.forEach((h,sq)=>{const p=A.map()[sq];if(p&&p.color+p.type===h.key&&p.color===mv.color)h.used+=2400})});
    let tick=now(),sent='';const T0=now();let lastSpread=now(),burned=0;
    while(A.alive()&&now()-T0<LEN){
      await sleep(200);
      if(now()-lastSpread>SPREAD&&burn.size+pend.length<14){lastSpread=now();grow();if(Math.random()<.5&&burn.size+pend.length<13)grow()}
      for(let i=pend.length-1;i>=0;i--)if(now()-pend[i].t>900){burn.add(pend[i].to);A.fx('ignite',pend[i].to);pend.splice(i,1)}
      const dtm=Math.min(1000,now()-tick);tick=now();const turn=A.g().turn();
      const m=A.map();A.threat([...burn].filter(s=>m[s]&&m[s].type!=='k'));
      for(const sq of burn){const p=m[sq];if(!p||p.type==='k'){hot.delete(sq);continue}const key=p.color+p.type;const h=hot.get(sq);
        if(!h||h.key!==key){hot.set(sq,{key,used:0});continue}
        if(p.color===turn)h.used+=dtm;
        if(h.used>BURN){hot.delete(sq);if(A.kill(sq,`Вогонь спалив ${PACC[p.type]} на ${sq} (${p.color==='w'?'білі':'чорні'}).`)){burned++;A.fx('ash',sq,key);A.flash(sq,'#ff9100')}}}
      /* the clocks next to the burning pieces */
      const snap={};hot.forEach((h,sq)=>{snap[sq]=[h.key,Math.round(h.used/100)*100]});const js=JSON.stringify(snap);if(js!==sent){sent=js;A.fx('hot',snap)}}
    A.threat(null);if(!A.alive())return;
    A.fx('rain');await sleep(RAIN);
    if(!burned&&A.alive())A.say('Жодна фігура не згоріла. Чудова реакція!')}},
/* 3 ─ a black hole: an accretion disk, a photon ring, bent space; it pulls pieces in and spaghettifies them */
hole:{i:'🕳',n:'Чорна діра',rar:'m',live:true,omen:'🌀 Стрілки годинника крутяться назад…',
  d:'Посеред дошки відкривається чорна діра на 17 секунд. Фігури, що стоять не далі ніж за 2 клітинки, спершу тремтять, а потім повільно пливуть до неї. Хто долетить до центру — зникає. Королі занадто важкі.',
  view(A){
    const LOWH=(window.matchMedia&&matchMedia('(pointer:coarse)').matches)||innerWidth<760||(navigator.hardwareConcurrency||8)<=4;
    const R=R_,cl=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),TAU=Math.PI*2;
    const cv=document.createElement('canvas');cv.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:6';A.lay.appendChild(cv);const x=cv.getContext('2d');
    const dpr=Math.min(devicePixelRatio||1,LOWH?1.4:1.6);
    let at=null,born=0,closing=0,run=true,last=now(),pulseT=-9;
    const disk=[];for(let i=0;i<(LOWH?320:800);i++){const r=Math.pow(Math.random(),.65);disk.push({r:.78+r*2.1,a:R(0,TAU),s:R(.6,1.3),h:R(-.05,.05),c:Math.random()})}
    const fall=[],eats=[],drags=[],rings=[],flights=[],shakes=new Map();
    /* forget whatever was drawn for the piece now standing on sq (its last flight or its trembling) */
    const drop=sq=>{shakes.delete(sq);for(let i2=flights.length-1;i2>=0;i2--)if(flights[i2].to===sq||flights[i2].from===sq)flights.splice(i2,1)};
    const col=c=>c<.18?'255,250,235':c<.45?'255,196,110':c<.75?'255,120,60':'180,90,255';
    const imgs={};const img=k=>{if(!imgs[k]){const im=new Image();im.src=PIC(k[0],k[1]);imgs[k]=im}return imgs[k]};
    const C=sq=>{const c=A.center(sq),s=A.sz();return{x:c.x/s,y:c.y/s}};
    const frame=()=>{if(!run)return;requestAnimationFrame(frame);const t=now();if(LOWH&&t-last<23)return;const dt=Math.min(.05,(t-last)/1000);last=t;if(document.hidden||!at)return;
      const s=A.sz(),w=Math.round(s*8*dpr);if(cv.width!==w)cv.width=cv.height=w;const u=w/8;x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,w,w);x.setTransform(u,0,0,u,0,0);
      const o=C(at),age=(t-born)/1000,grow=closing?1-cl((t-closing)/900):cl(age/1.1),G=grow<1?grow*grow*(3-2*grow):1,pl=Math.max(0,1-(t-pulseT)/700);
      const core=.56*G*(1+.12*pl),tilt=.3;
      /* space bends: darkening and a twisted grid around the hole */
      {const g=x.createRadialGradient(o.x,o.y,core,o.x,o.y,4.2*G+.01);g.addColorStop(0,`rgba(8,0,20,${.75*G})`);g.addColorStop(.35,`rgba(20,6,40,${.4*G})`);g.addColorStop(1,'rgba(20,6,40,0)');x.fillStyle=g;x.fillRect(0,0,8,8)}
      x.save();x.globalAlpha=.32*G;x.strokeStyle='#b388ff';x.lineWidth=.012;
      for(let k=0;k<12;k++){x.beginPath();for(let j=0;j<=40;j++){const r=4.2-j*.095,a=k/12*TAU+t/2600+(4.2-r)*.55*(1+pl*.6);const px=o.x+Math.cos(a)*r*G,py=o.y+Math.sin(a)*r*G;j?x.lineTo(px,py):x.moveTo(px,py)}x.stroke()}
      for(let k=1;k<=4;k++){const r=(k*.95+((t/900)%1)*-.95+.95)*G;if(r<core)continue;x.globalAlpha=.18*G*(1-r/4.5);x.beginPath();x.ellipse(o.x,o.y,r,r*.92,0,0,TAU);x.stroke()}x.restore();
      /* dust spiralling in from far away */
      if(!closing&&Math.random()<dt*(LOWH?25:60)*G){const a=R(0,TAU),r=R(2.6,4);fall.push({a,r,v:R(.5,1.1),c:Math.random()})}
      x.globalCompositeOperation='lighter';
      for(let i=fall.length-1;i>=0;i--){const p=fall[i];p.a+=dt*(1.6/Math.max(.35,p.r))*1.6;p.r-=dt*p.v*(1+1.5/p.r);if(p.r<=core){fall.splice(i,1);continue}
        const px=o.x+Math.cos(p.a)*p.r,py=o.y+Math.sin(p.a)*p.r*(1-tilt*.6);x.globalAlpha=cl((4-p.r)/1.2)*.8*G;x.fillStyle=`rgb(${col(p.c)})`;x.beginPath();x.arc(px,py,.018+.02*(1-p.r/4),0,TAU);x.fill()}
      /* the back half of the accretion disk */
      const drawDisk=front=>{for(const p of disk){p.a+=dt*p.s*1.9/Math.pow(p.r,1.5)*(closing?3:1);const z=Math.sin(p.a);if((z>0)!==front)continue;const r=p.r*G*(closing?1-cl((t-closing)/900)*.5:1);
          const px=o.x+Math.cos(p.a)*r,py=o.y+z*r*tilt+p.h;const hot=1-cl((p.r-.78)/2.1);const dop=.55+.45*Math.cos(p.a+.6);
          x.globalAlpha=G*(front?1:.6)*(.45+.55*hot)*dop;x.fillStyle=`rgb(${col(p.c*(1-hot*.7))})`;x.beginPath();x.arc(px,py,(.02+.045*hot)*(front?1.25:.95),0,TAU);x.fill()}};
      drawDisk(false);
      /* bent light: a full glowing ring all the way around the hole */
      {const r1=core*1.3,r2=core*2.9;const g=x.createRadialGradient(o.x,o.y,r1,o.x,o.y,r2);g.addColorStop(0,`rgba(255,228,175,${.8*G})`);g.addColorStop(.4,`rgba(255,140,70,${.5*G})`);g.addColorStop(1,'rgba(160,80,255,0)');
        x.globalAlpha=1;x.fillStyle=g;x.beginPath();x.ellipse(o.x,o.y,r2,r2*.86,0,0,TAU);x.moveTo(o.x+r1,o.y);x.ellipse(o.x,o.y,r1,r1*.95,0,0,TAU);x.fill('evenodd')}
      x.globalCompositeOperation='source-over';
      /* the event horizon and its photon ring */
      if(core>.01){x.globalAlpha=1;const g=x.createRadialGradient(o.x,o.y,core*.2,o.x,o.y,core*1.25);g.addColorStop(0,'#000');g.addColorStop(.78,'#000');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.beginPath();x.arc(o.x,o.y,core*1.25,0,TAU);x.fill();
        x.globalCompositeOperation='lighter';x.strokeStyle=`rgba(255,235,200,${.85*G})`;x.lineWidth=.035+.03*pl;x.beginPath();x.ellipse(o.x,o.y,core*1.08,core*1.02,0,0,TAU);x.stroke();
        x.strokeStyle=`rgba(190,130,255,${.5*G})`;x.lineWidth=.02;x.beginPath();x.ellipse(o.x,o.y,core*1.2,core*1.14,0,0,TAU);x.stroke();x.globalCompositeOperation='source-over'}
      x.globalCompositeOperation='lighter';drawDisk(true);x.globalCompositeOperation='source-over';
      /* pieces pulled one square closer: they tremble (longer when farther), then slide in, faster and faster */
      for(let i2=flights.length-1;i2>=0;i2--){const fl=flights[i2],im=img(fl.key);if(t-fl.t>fl.dur*1000+3000){flights.splice(i2,1);continue}if(!im.complete||!im.naturalWidth)continue;
        const a=C(fl.from),b=C(fl.to),k=cl((t-fl.t)/(fl.dur*1000)),q=fl.first?k*k:k,dx=o.x-a.x,dy=o.y-a.y,dl=Math.hypot(dx,dy)||1;
        const px=a.x+(b.x-a.x)*q,py=a.y+(b.y-a.y)*q,ang=Math.atan2(dy,dx)+Math.PI/2,st2=.06+.18*(1-Math.min(1,dl/2.5));
        x.save();x.globalAlpha=.3;x.strokeStyle='#d1b3ff';x.lineWidth=.07;x.lineCap='round';x.beginPath();x.moveTo(px-(b.x-a.x)*.35,py-(b.y-a.y)*.35);x.lineTo(px,py);x.stroke();x.restore();
        x.save();x.globalAlpha=1;x.globalCompositeOperation='source-over';x.translate(px,py);x.rotate(ang);x.scale(1-st2*.5,1+st2);x.rotate(-ang);x.drawImage(im,-.5,-.5,1,1);x.restore()}
      /* pieces held by the pull before they start moving: they tremble and lean towards the hole */
      for(const [sq,m0] of shakes){const im=img(m0.key);if(!im.complete||!im.naturalWidth)continue;const a=C(sq),dx=o.x-a.x,dy=o.y-a.y,dl=Math.hypot(dx,dy)||1,pre=cl((t-m0.t)/(m0.delay*1000+1)),sh=Math.sin(t/22+m0.ph)*.03*(.4+pre),ln=pre*.1;
        x.globalAlpha=1;x.drawImage(im,a.x-.5+dx/dl*(ln+sh),a.y-.5+dy/dl*(ln+sh),1,1)}
      /* pieces dragged one square closer */
      for(let i=drags.length-1;i>=0;i--){const d=drags[i],k=(t-d.t)/450;if(k>=1){drags.splice(i,1);continue}const a=C(d.from),b=C(d.to);x.globalAlpha=(1-k)*.7;x.strokeStyle='#d1b3ff';x.lineCap='round';x.lineWidth=.07*(1-k);
        for(const off of[-.18,0,.18]){x.beginPath();x.moveTo(a.x+off*(b.y-a.y),a.y-off*(b.x-a.x));x.lineTo(lerpN(a.x,b.x,.6+k*.4)+off*(b.y-a.y),lerpN(a.y,b.y,.6+k*.4)-off*(b.x-a.x));x.stroke()}}
      /* pieces that fall in: stretched into a thin streak and spun around the hole */
      for(let i=eats.length-1;i>=0;i--){const e=eats[i],k=(t-e.t-(e.delay||0)*1000)/1500;if(k<0){const im=img(e.key),p0=C(e.sq);if(im.complete&&im.naturalWidth){const sh=Math.sin(t/20+i)*.04;x.drawImage(im,p0.x-.5+sh,p0.y-.5,1,1)}continue}if(k>=1){eats.splice(i,1);continue}const im=img(e.key);if(!im.complete||!im.naturalWidth)continue;
        const p0=C(e.sq),a0=Math.atan2(p0.y-o.y,p0.x-o.x),r0=Math.hypot(p0.x-o.x,p0.y-o.y),q=k*k*(3-2*k),r=r0*(1-q)+core*q*.2,a=a0+q*q*7,px=o.x+Math.cos(a)*r,py=o.y+Math.sin(a)*r*(1-tilt*.4*q);
        x.save();x.translate(px,py);x.rotate(a+Math.PI/2);x.scale(1-q*.85,1+q*2.2);x.globalAlpha=1-cl((k-.7)/.3);if('filter' in x)x.filter=`sepia(${q}) saturate(${1+q*4}) hue-rotate(-${q*40}deg) brightness(${1+q})`;x.drawImage(im,-.5,-.5,1,1);x.restore();
        if(k>.85&&!e.f){e.f=1;rings.push({t,dir:1})}}
      /* shock rings: inward on every pull, outward when something falls in */
      for(let i=rings.length-1;i>=0;i--){const g=rings[i],k=(t-g.t)/650;if(k>=1){rings.splice(i,1);continue}const r=g.dir<0?lerpN(3.4,core,k):lerpN(core,2.6,k);x.globalAlpha=(1-k)*.8;x.strokeStyle=g.dir<0?'#b388ff':'#fff3e0';x.lineWidth=.06*(1-k);x.beginPath();x.ellipse(o.x,o.y,r,r*.9,0,0,TAU);x.stroke()}
      /* opening and closing flashes */
      const fl=Math.max(1-age/.35,closing?Math.sin(cl((t-closing)/1000)*Math.PI)*cl((t-closing-600)/200+1):0);
      if(fl>0){x.globalCompositeOperation='lighter';x.globalAlpha=fl;const g=x.createRadialGradient(o.x,o.y,0,o.x,o.y,1.6);g.addColorStop(0,'#fff');g.addColorStop(.3,'rgba(200,170,255,.7)');g.addColorStop(1,'rgba(120,60,255,0)');x.fillStyle=g;x.fillRect(o.x-1.6,o.y-1.6,3.2,3.2);x.globalCompositeOperation='source-over'}
      x.globalAlpha=1};
    const lerpN=(a,b,k)=>a+(b-a)*k;
    requestAnimationFrame(frame);
    return{
      async open(sq){at=sq;born=now();rec('bh_open',.8);rec('bh_drone',.7);await sleep(1100)},
      pulse(){pulseT=now();rings.push({t:now(),dir:-1});rec('bh_pulse',.9);A.shake(4)},
      drag(from,to){drags.push({from,to,t:now()});rec('bh_drag',.45,R(.9,1.15))},
      eat(sq,key,delay=0){eats.push({sq,key,t:now(),delay});setTimeout(()=>rec('bh_eat',.8,R(.85,1.1)),delay*1000)},
      /* the pull, step by step: a piece trembles, then floats square after square without stopping */
      hold(sq,key,delay){drop(sq);shakes.set(sq,{key,delay,t:now(),ph:R(0,6)})},
      fly(from,to,key,dur,first){drop(from);flights.push({from,to,key,dur,first,t:now()});if(first)rec('bh_drag',.4,R(.85,1.1))},
      free(sq){drop(sq)},
      hidden(list){A.hide(list)},
      async close(){closing=now();rec('bh_close',.85);await sleep(1000);at=null},
      cleanup(){run=false;cv.remove()}}},
  async run(A){
    const m=A.map();const cand=['d4','e4','d5','e5','c4','f4','c5','f5'].filter(s=>!m[s]||m[s].type!=='k');const at=rnd(cand.length?cand:['d4']);
    await A.banner('Чорна діра!','Тримай фігури подалі від неї');await A.fx('open',at);
    /* every piece within two squares is caught: it trembles (longer when farther), then floats towards the hole,
       one square at a time and without stopping, 1.7 s per square, until it falls in or the hole closes */
    let eaten=0;const T0=now(),LEN=17000,STEP=5100;const P=new Map();let lastPulse=0,lastHid='';
    const hide=()=>{const l=[...P.keys()].sort().join(',');if(l!==lastHid){lastHid=l;A.fx('hidden',l?l.split(','):null)}};
    while(A.alive()&&(now()-T0<LEN||[...P.values()].some(p=>p.fly))){
      await sleep(50);if(!A.alive())break;const t=now(),m=A.map(),open=t-T0<LEN;
      if(open&&t-lastPulse>2000){lastPulse=t;A.fx('pulse')}
      /* new pieces in reach */
      if(open)for(const s of Object.keys(m)){if(m[s].type==='k'||s===at||P.has(s)||cheb(s,at)>2)continue;if([...P.values()].some(p=>p.fly&&p.fly.to===s))continue;
        const d=cheb(s,at),delay=.4+(d-1)*.8;P.set(s,{key:m[s].color+m[s].type,start:t+delay*1000,fly:null,steps:0});A.fx('hold',s,m[s].color+m[s].type,delay)}
      A.threat([...P.keys()]);
      for(const[s,p]of[...P]){
        /* the player moved it away in time: it escapes (if it is still close, the hole catches it again) */
        const cur=m[s];if(!cur||cur.color+cur.type!==p.key){P.delete(s);A.fx('free',s);if(p.fly)A.fx('free',p.fly.to);continue}
        let sq=s;
        if(p.fly){if(t<p.fly.end)continue;const to=p.fly.to;P.delete(s);p.fly=null;
          if(!A.move(s,to,null)){A.fx('free',to);A.fx('free',s);continue}sq=to;P.set(to,p)}
        if(t<p.start)continue;if(!open){P.delete(sq);A.fx('free',sq);continue}
        if(sq!==s){/* just landed: go on at once */}
        const mm=sq===s?m:A.map(),[f2,r2]=fr(sq),[af,ar]=fr(at),to=sqN(f2+Math.sign(af-f2),r2+Math.sign(ar-r2)),pc=mm[sq];
        if(to===at){P.delete(sq);A.fx('free',sq);A.fx('eat',sq,p.key);if(A.kill(sq,`Чорна діра поглинула ${colName(pc.color)} ${PACC[pc.type]}.`))eaten++;continue}
        if(mm[to]||[...P.values()].some(q=>q.fly&&q.fly.to===to)){if(sq!==s)A.fx('hold',sq,p.key,.3);continue}   /* blocked: it waits, trembling */
        p.fly={to,end:t+STEP};A.fx('fly',sq,to,p.key,STEP/1000,p.steps===0);p.steps++}
      hide()}
    P.clear();hide();
    A.threat(null);await sleep(900);await A.fx('close');
    A.log(eaten?`Чорна діра закрилась. Поглинула фігур: ${eaten}.`:'Чорна діра закрилась, нікого не поглинувши.')}},
/* 4 ─ FOURTH WALL: somebody else's mouse. Online both players see it, and either of them may scare it */
cursor:{i:'🖱',n:'Чужа мишка',rar:'c',live:true,omen:'🖐 Мишка сама трохи посунулась…',
  d:'На екрані зʼявляється чужий курсор. Він клацає по сайту, а потім хапає фігуру і пересуває її на сусідню клітинку. Встигни натиснути на курсор, і він злякається.',
  view(A){const cs=30;let cur=null,x=0,y=0,ghost=null;const tok={};
    const ripple=()=>{const r=mk(A.page,`left:${x-12}px;top:${y-12}px;width:24px;height:24px;border:2px solid #fff;border-radius:50%`);r.animate([{transform:'scale(.3)',opacity:1},{transform:'scale(2)',opacity:0}],{duration:400,fill:'forwards'});setTimeout(()=>r.remove(),420);snd.click()};
    const go=async(nx,ny,ms)=>{if(!cur||tok.stop)return false;const ok=await glide(cur,x,y,nx,ny,ms,{tok});if(ok){x=nx;y=ny}return ok};
    const v={
      enter(){cur=mk(A.page,`width:${cs}px;height:${cs}px;pointer-events:auto;cursor:pointer;z-index:3;filter:drop-shadow(1px 2px 2px rgba(0,0,0,.5))`,CURSOR);
        cur.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();A.poke()});x=innerWidth+20;y=innerHeight*.6;place(cur,{x,y},0,0)},
      async nav(i){const Hh=innerHeight,navs=[...document.querySelectorAll('#nav a,#nav .it,#nav button,#side button,.btn')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.top>0&&r.bottom<Hh});
        const t=navs.length?navs[i%navs.length].getBoundingClientRect():{left:innerWidth*.3,top:Hh*.3,width:0,height:0};if(await go(t.left+t.width/2,t.top+t.height/2,900)){ripple();await sleep(350)}},
      async sq(s){const a=A.pageCenter(s);if(await go(a.x,a.y,800))ripple()},
      async grab(from,to,p){if(!cur||tok.stop)return;cur.innerHTML=GRAB;await sleep(300);if(tok.stop)return;const sz=A.sz(),a=A.pageCenter(from),b=A.pageCenter(to);
        ghost=mk(A.page,`width:${sz}px;height:${sz}px;z-index:2;opacity:.9`,`<img src="${pic(p)}" style="width:100%;height:100%">`);place(ghost,a,sz,sz);
        const t0=now();await new Promise(res=>{const f=()=>{const k=Math.min(1,(now()-t0)/700);const xx=a.x+(b.x-a.x)*k,yy=a.y+(b.y-a.y)*k;if(cur){cur.style.left=xx+'px';cur.style.top=yy+'px'}if(ghost){ghost.style.left=(xx-sz/2)+'px';ghost.style.top=(yy-sz/2)+'px'}if(k<1&&!tok.stop)(document.hidden?setTimeout(f,40):requestAnimationFrame(f));else res()};f()});
        x=parseFloat(cur.style.left);y=parseFloat(cur.style.top)},
      drop(){ghost&&ghost.remove();ghost=null;if(cur)cur.innerHTML=CURSOR},
      async leave(){if(!cur)return;cur.animate([{transform:'translateX(0)'},{transform:'translateX(-8px)'},{transform:'translateX(8px)'},{transform:'translateX(0)'}],{duration:200,iterations:3});await sleep(650);await glide(cur,x,y,innerWidth+60,innerHeight*.3,800)},
      scared(){if(!cur)return;tok.stop=true;ghost&&ghost.remove();ghost=null;cur.innerHTML=CURSOR;snd.squeak();x=parseFloat(cur.style.left)||x;y=parseFloat(cur.style.top)||y;
        cur.animate([{transform:'rotate(0)'},{transform:'rotate(25deg)'},{transform:'rotate(-25deg)'},{transform:'rotate(0)'}],{duration:300});glide(cur,x,y,innerWidth+60,y-80,450)},
      cleanup(){cur&&cur.remove();ghost&&ghost.remove()}};
    v.scared.now=true;return v},
  async run(A){
    let scared=false;A.onPoke(()=>{if(!scared&&A.alive()){scared=true;A.fx('scared');A.log('Курсор налякали, і він утік.');A.say('Курсор злякався й утік!')}});
    A.fx('enter');A.say('Хтось інший рухає мишкою! Натисни на чужий курсор.');
    for(let i=0;i<2&&!scared&&A.alive();i++)await A.fx('nav',Math.floor(Math.random()*1000));
    const m=A.map();let mvF=null,mvT=null;for(const s of Object.keys(m).sort(()=>Math.random()-.5)){if(m[s].type==='k')continue;const opts=near(s).filter(t=>!m[t]&&!(m[s].type==='p'&&(t[1]==='1'||t[1]==='8')));if(opts.length){mvF=s;mvT=rnd(opts);break}}
    if(!scared&&mvF&&A.alive()){await A.fx('sq',mvF);const p=A.map()[mvF];
      if(p&&!scared){await A.fx('grab',mvF,mvT,p);A.fx('drop');
        if(!scared&&A.move(mvF,mvT,`Чужа мишка пересунула ${colName(p.color)} ${PACC[p.type]} з ${mvF} на ${mvT}.`)){snd.pop();A.flash(mvT,'#80deea');A.say('Чужа мишка пересунула фігуру!')}}}
    if(scared)await sleep(700);else await A.fx('leave')}},
/* 5 ─ a chicken lays eggs that hatch into pawns */
chicken:{i:'🐔',n:'Курка',rar:'r',live:true,omen:'🐣 Десь кудкудакає…',
  d:'Курка бігає по дошці й несе 3 яйця. Через 3 секунди з яйця вилуплюється пішак: на половині білих — білий, на половині чорних — чорний. Стань фігурою на яйце, і воно розібʼється.',
  view(A){let ch=null,pos=null;const eggs={};
    const putEgg=e=>{const cc=A.center(e.sq),sz=A.sz();Object.assign(e.el.style,{left:(cc.x-sz*.22)+'px',top:(cc.y-sz*.28)+'px',width:sz*.44+'px',height:sz*.56+'px'})};
    return{
      async enter(sq){const sz=A.sz();pos=sq;ch=mk(A.lay,`width:${sz*.95}px;height:${sz*.95}px;z-index:7;filter:drop-shadow(0 3px 3px rgba(0,0,0,.5))`,CHICK);const c=A.center(sq);
        place(ch,{x:-sz,y:c.y},sz*.95,sz*.95);await glide(ch,-sz,c.y-sz*.5,c.x-sz*.48,c.y-sz*.5,700,{hop:sz*.3});snd.cluck()},
      async step(to){if(!ch)return;const a=A.center(pos),b=A.center(to),sz=A.sz();ch.querySelector('svg').style.transform=b.x<a.x?'scaleX(-1)':'';pos=to;
        await glide(ch,a.x-sz*.48,a.y-sz*.5,b.x-sz*.48,b.y-sz*.5,500,{hop:sz*.15});Object.values(eggs).forEach(e=>!e.gone&&putEgg(e))},
      egg(i,sq){snd.cluck();const e=eggs[i]={sq,el:mk(A.lay,'z-index:5',EGG)};putEgg(e)},
      eggBreak(i){const e=eggs[i];if(!e)return;e.gone=true;e.el.innerHTML='<svg viewBox="0 0 40 40" width="100%" height="100%"><circle cx="20" cy="24" r="12" fill="#fff8e1"/><circle cx="20" cy="24" r="6" fill="#ffb300"/></svg>';e.el.animate([{opacity:1},{opacity:0}],{duration:900,delay:500,fill:'forwards'});snd.chomp()},
      hatch(i,ok){const e=eggs[i];if(!e)return;e.gone=true;e.el.animate([{transform:'scale(1)'},{transform:'scale(1.3) rotate(10deg)'},{transform:'scale(0)'}],{duration:400,fill:'forwards'});ok?snd.chirp():snd.pop()},
      leave(){if(!ch)return;const a=A.center(pos),sz=A.sz();return glide(ch,a.x-sz*.48,a.y-sz*.5,sz*9,a.y-sz*.5,900,{hop:sz*.2})},
      cleanup(){ch&&ch.remove();Object.values(eggs).forEach(e=>e.el.remove())}}},
  async run(A){
    const empt=()=>{const m=A.map();return ALL.filter(s=>!m[s]&&+s[1]>=2&&+s[1]<=7)};let pos=rnd(empt())||'d4';
    await A.fx('enter',pos);
    const eggs=[];const T0=now();let laid=0;
    const tickEggs=()=>{const m=A.map();eggs.forEach((e,i)=>{if(e.done)return;
        if(m[e.sq]){e.done=true;A.fx('eggBreak',i);return}
        if(now()-e.t>3000){e.done=true;const col=+e.sq[1]<=4?'w':'b';const ok=A.add(e.sq,{type:'p',color:col},`З яйця на ${e.sq} вилупився ${col==='w'?'білий':'чорний'} пішак!`);A.fx('hatch',i,ok);if(ok)A.flash(e.sq,'#ffeb3b')}})};
    while(A.alive()&&now()-T0<10000){const m=A.map(),opts=near(pos).filter(s=>!m[s]);pos=opts.length?rnd(opts):pos;
      await A.fx('step',pos);tickEggs();
      if(laid<3&&now()-T0>2200+laid*2600&&+pos[1]>=2&&+pos[1]<=7&&!A.map()[pos]&&!eggs.some(e=>e.sq===pos)){A.fx('egg',eggs.length,pos);eggs.push({sq:pos,t:now()});laid++}}
    A.fx('leave');
    const T1=now();while(A.alive()&&eggs.some(e=>!e.done)&&now()-T1<5000){await sleep(150);tickEggs()}}},
};};
})();
