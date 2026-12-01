/* ================= ШАХИ-БУРЯ: CASTLING AND PROMOTION =================
   Drawn on one canvas over the 2D board (the real pieces that take part are hidden by storm.js until it ends).
   Castling: the rook charges along the rank, the king somersaults over it and raises his sword.
   Promotion: a golden sword knights the pawn, light breaks it from inside and the new piece steps out,
   showing the squares it can now reach. Both start exactly where the pieces stood and end on the real position. */
(function(){
'use strict';
const LOWV=(window.matchMedia&&matchMedia('(pointer:coarse)').matches)||innerWidth<760||(navigator.hardwareConcurrency||8)<=4;
const Q=n=>Math.max(1,Math.round(n*(LOWV?.5:1)));
const TAU=Math.PI*2,rand=(a,b)=>a+Math.random()*(b-a),clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),lerp=(a,b,k)=>a+(b-a)*k;
const ease=k=>k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2,easeO=k=>1-Math.pow(1-k,3),easeI=k=>k*k*k;
const back=k=>{const c=1.9;return 1+(c+1)*Math.pow(k-1,3)+c*Math.pow(k-1,2)};
const seg=(t,a,b)=>clamp((t-a)/(b-a));
const M=2;                                   /* free space around the board, in squares */
const IMG={};
function preload(){return Promise.all(['w','b'].flatMap(c=>['p','n','b','r','q','k'].map(async p=>{const k=c+p;if(!IMG[k])IMG[k]=await STORM_MATE.sprite(PIC(c,p))})))}

/* shared stage: canvas, particles, sounds, frame loop */
async function run(O,dur,make){
  const B=document.getElementById('board');if(!B)return;
  if(!IMG.wk||!IMG.bk)await preload();
  const alive=O.alive||(()=>true);
  const sqAt={},b0=B.getBoundingClientRect(),z0=b0.width/8;
  for(let i=0;i<64;i++){const r=O.board.sqs[i].getBoundingClientRect();sqAt[O.board.idxToSq(i)]={x:(r.left+r.width/2-b0.left)/z0,y:(r.top+r.height/2-b0.top)/z0}}
  const cv=document.createElement('canvas');cv.id='moveCv';cv.style.cssText='position:fixed;z-index:950;pointer-events:none';document.body.appendChild(cv);
  const x=cv.getContext('2d'),dpr=Math.min(devicePixelRatio||1,LOWV?1.5:2);let u=1;
  const fit=()=>{const r=B.getBoundingClientRect(),z=r.width/8;const w=Math.round(z*(8+2*M)*dpr);if(cv.width!==w)cv.width=cv.height=w;cv.style.left=(r.left-z*M)+'px';cv.style.top=(r.top-z*M)+'px';cv.style.width=cv.style.height=z*(8+2*M)+'px';u=cv.width/(8+2*M)};
  const P=[];const add=o=>{if(P.length<400)P.push(Object.assign({vx:0,vy:0,g:0,life:0,max:.5,size:.04,rot:0,vr:0,kind:'dot',col:'#fff'},o))};
  const fired=new Set();
  const E={x,at:s=>sqAt[s],add,t:0,dt:0,shake:0,
    once(id,f){if(!fired.has(id)){fired.add(id);f()}},
    snd(n,v,r){STORM_MATE.sample(O.ac,n,v,r)},
    any(n,k,v){STORM_MATE.sample(O.ac,n+(1+Math.floor(Math.random()*k)),v,rand(.93,1.07))},
    dust(px,py,n,dir=0,col='rgba(150,140,125,.6)'){for(let i=0;i<Q(n);i++)add({kind:'puff',x:px+rand(-.2,.2),y:py+rand(-.05,.1),vx:dir*rand(.4,1.4)+rand(-.5,.5),vy:rand(-.6,-.05),max:rand(.35,.7),size:rand(.06,.17),col})},
    sparks(px,py,n,col='#ffd54f',v0=4){for(let i=0;i<Q(n);i++){const a=rand(0,TAU),v=rand(.8,v0);add({kind:'spark',x:px,y:py,vx:Math.cos(a)*v,vy:Math.sin(a)*v-.5,g:6,max:rand(.25,.6),size:rand(.02,.045),col:i%3?col:'#fff'})}},
    piece(key,px,py,{sx=1,sy=1,rot=0,a=1,white=0,sh=1,ground=null}={}){const im=IMG[key];if(!im)return;x.save();x.globalAlpha*=a;
      if(sh>0){const gy=ground==null?py:ground,h=clamp((gy-py)/1.5);x.fillStyle=`rgba(0,0,0,${.32*sh*(1-h*.6)})`;x.beginPath();x.ellipse(px,gy+.4,.32*(1-h*.4),.1*(1-h*.4),0,0,TAU);x.fill()}
      x.translate(px,py);
      if(rot)x.rotate(rot);else{x.translate(0,.5)}
      x.scale(sx,sy);if(!rot)x.translate(0,-.5);
      if(white&&'filter' in x)x.filter=`brightness(${1+white*2.5}) drop-shadow(0 0 ${Math.round(u*.12*white)}px #ffd54f)`;
      x.drawImage(im,-.5,-.5,1,1);x.restore()},
    ring(px,py,k,R,col,w=.1){if(k<=0||k>=1)return;x.save();x.globalAlpha*=1-k;x.strokeStyle=col;x.lineWidth=w*(1-k);x.beginPath();x.ellipse(px,py,R*easeO(k),R*easeO(k)*.45,0,0,TAU);x.stroke();x.restore()},
    sword(tx,ty,ang,len,a=1,scale=1){ /* drawn so that the TIP is at tx,ty */
      x.save();x.globalAlpha*=a;x.translate(tx,ty);x.rotate(ang);x.scale(scale,scale);x.translate(-len,0);STORM_MATE.drawSword(x,len,true);x.restore()},
    held(px,py,ang,len,k){if(k<=0)return;x.save();x.globalAlpha*=Math.min(1,k);x.translate(px,py);x.rotate(ang);x.scale(k,k);STORM_MATE.drawSword(x,len,true);x.fillStyle='#ffd9a8';x.strokeStyle='#1b2226';x.lineWidth=.025;x.beginPath();x.arc(0,0,.085,0,TAU);x.fill();x.stroke();x.restore()}};
  const draw=make(E);
  const frame=(t,dt)=>{E.t=t;E.dt=dt;fit();E.shake=Math.max(0,E.shake-dt*1.2);
    x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.clearRect(0,0,cv.width,cv.height);
    x.setTransform(u,0,0,u,(M+rand(-1,1)*E.shake*.2)*u,(M+rand(-1,1)*E.shake*.2)*u);
    draw(t,dt);
    for(let i=P.length-1;i>=0;i--){const p=P[i];p.life+=dt;if(p.life>=p.max){P.splice(i,1);continue}p.vy+=p.g*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.rot+=p.vr*dt;const a=1-p.life/p.max;x.save();x.globalAlpha=a;
      if(p.kind==='spark'){x.strokeStyle=p.col;x.lineWidth=p.size;x.beginPath();x.moveTo(p.x,p.y);x.lineTo(p.x-p.vx*.04,p.y-p.vy*.04);x.stroke()}
      else if(p.kind==='tile'){x.translate(p.x,p.y);x.rotate(p.rot);x.drawImage(p.img,p.sx,p.sy,p.sw,p.sw,-p.size/2,-p.size/2,p.size,p.size)}
      else if(p.kind==='brick'){x.translate(p.x,p.y);x.rotate(p.rot);x.fillStyle=p.col;x.fillRect(-p.size,-p.size*.6,p.size*2,p.size*1.2)}
      else{x.fillStyle=p.col;x.beginPath();x.arc(p.x,p.y,p.size*(p.kind==='puff'?1+p.life*1.8:a),0,TAU);x.fill()}
      x.restore()}};
  const next=cb=>document.hidden?setTimeout(()=>cb(performance.now()),40):requestAnimationFrame(cb);
  try{frame(0,0);   /* drawn at once, so nothing blinks while the real pieces hide */
    await new Promise(res=>{let t0=null,last=0;const f=now=>{if(!alive())return res();if(t0===null){t0=now;last=now}
      const sp=window.FX_SPEED||1,t=window.FX_HOLD!=null?window.FX_HOLD:(now-t0)/1000*sp,dt=Math.min(.05,(now-last)/1000)*sp;last=now;
      try{frame(Math.min(t,dur),dt)}catch(e){console.warn('move fx',e);return res()}
      if(t>=dur)return res();next(f)};next(f)})}
  finally{O.done&&O.done();cv.remove()}
}

/* O = {color,kFrom,kTo,rFrom,rTo,drag,board,ac,alive,done} */
function castle(O){return run(O,1.8,E=>{
  const x=E.x,k1=E.at(O.kTo),k0=O.drag?k1:E.at(O.kFrom),r0=E.at(O.rFrom),r1=E.at(O.rTo);
  const dir=Math.sign(k1.x-E.at(O.kFrom).x)||1,rd=Math.sign(r1.x-r0.x)||-1,K=O.color+'k',R=O.color+'r';
  const T0=.28,T_R=.74,T_K=.92,END=1.8;
  return(t,dt)=>{
    /* the rook: winds up, charges, brakes */
    {const wind=Math.sin(seg(t,0,T0)*Math.PI/2)*.16,go=seg(t,T0,T_R),px=go>0?lerp(r0.x-rd*wind,r1.x,easeI(go)*.55+ease(go)*.45):r0.x-rd*wind;
      const stop=seg(t,T_R,T_R+.25),sq=Math.sin(stop*Math.PI),jit=t<T0&&t>.05?rand(-.02,.02):0,run=go>0&&go<1;
      if(t>=T0)E.once('go',()=>{E.any('swing',4,.4)});
      if(run){if(Math.random()<dt*60)E.dust(px-rd*.35,r0.y+.4,1,-rd);
        x.save();x.strokeStyle='rgba(255,255,255,.55)';x.lineWidth=.035;for(let i=0;i<4;i++){const y=r0.y-.25+i*.18;x.globalAlpha=.6*Math.sin(go*Math.PI);x.beginPath();x.moveTo(px-rd*.5,y);x.lineTo(px-rd*(.8+go*.7+(i%2)*.2),y);x.stroke()}x.restore()}
      if(t>=T_R)E.once('stop',()=>{E.any('shield',4,.8);E.shake=.25;E.dust(r1.x,r1.y+.42,14,rd);E.sparks(r1.x+rd*.3,r1.y+.4,8)});
      E.piece(R,px+jit,r1.y,{sx:1+(run?.16*Math.sin(go*Math.PI):0)-sq*.12,sy:1-(run?.08:0)-(t<T0?.08*seg(t,0,T0):0)+sq*.1,sh:1-seg(t,END-.2,END)})}

    /* the king: crouches, somersaults over the rook, lands */
    {const j=seg(t,T0,T_K),h=Math.sin(j*Math.PI)*1.25,px=lerp(k0.x,k1.x,ease(j)),land=seg(t,T_K,T_K+.28),sq=Math.sin(land*Math.PI)*.22,cr=t<T0?.2*Math.sin(seg(t,0,T0)*Math.PI/2):0;
      if(t>=T_K)E.once('land',()=>{E.any('shield',4,.6);E.shake=.3;E.dust(k1.x,k1.y+.42,18);E.sparks(k1.x,k1.y+.35,16)});
      E.ring(k1.x,k1.y+.42,seg(t,T_K,T_K+.5),1.5,'#ffe082');E.ring(k1.x,k1.y+.42,seg(t,T_K+.08,T_K+.6),1,'#fff',.06);
      const sw=easeO(seg(t,1,1.15))*(1-seg(t,1.5,1.68)),hop=sw>0?Math.abs(Math.sin((t-1)*9))*.08*sw:0;
      if(t>=1)E.once('draw',()=>E.snd('draw',.5));
      E.piece(K,px,k1.y-h-hop,{rot:j>0&&j<1?dir*ease(j)*TAU:0,sx:1+sq+cr*.6,sy:1-sq-cr,ground:k1.y,sh:1-seg(t,END-.2,END)});
      if(sw>0)E.held(k1.x+dir*.3,k1.y-hop+.02,-Math.PI/2+dir*.25+Math.sin(t*6)*.06,.8,sw)}
  }})}

/* O = {color,from,to,promo,captured,drag,fen,board,ac,alive,done} */
function promo(O){return run(O,2.6,E=>{
  const x=E.x,c=E.at(O.to),f=O.drag?c:E.at(O.from),pawn=O.color+'p',nw=O.color+(O.promo||'q');
  const COL={q:'#ffd54f',r:'#4fc3f7',b:'#ce93d8',n:'#81c784'}[O.promo||'q'];
  const TAP1=.66,TAP2=1.0,CR0=1.05,POP=1.5,END=2.6;
  /* the squares the new piece reaches (until something blocks it) */
  const reach=[];{const g=new Chess(O.fen),ff=O.to.charCodeAt(0)-97,rr=+O.to[1]-1,D={q:[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]],r:[[1,0],[-1,0],[0,1],[0,-1]],b:[[1,1],[1,-1],[-1,1],[-1,-1]],n:[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]]}[O.promo||'q'];
    for(const[a,b]of D)for(let i=1;i<(O.promo==='n'?2:8);i++){const u=ff+a*i,v=rr+b*i;if(u<0||u>7||v<0||v>7)break;const s='abcdefgh'[u]+(v+1),p=g.get(s);if(p&&p.color===O.color)break;reach.push({p:E.at(s),d:O.promo==='n'?2:i});if(p)break}}
  /* cracks: crooked lines from the middle of the pawn */
  const cracks=[];for(let i=0;i<8;i++){const a=i/8*TAU+rand(-.25,.25);let px=0,py=.08;const pts=[[px,py]];for(let j=0;j<3;j++){px+=Math.cos(a+rand(-.6,.6))*.13;py+=Math.sin(a+rand(-.6,.6))*.15;pts.push([clamp(px,-.26,.26),clamp(py,-.36,.44)])}cracks.push(pts)}
  /* sword path: [time, tip x, tip y, angle] relative to the square */
  const KF=[[.2,.5,-2.4,2.0],[.5,-.05,-.95,1.9],[TAP1,-.24,-.1,2.1],[.82,.05,-.75,1.75],[TAP2,.24,-.1,1.35],[1.2,.35,-.9,1.5],[1.5,.6,-2.6,1.6]];
  const sw=t=>{for(let i=0;i<KF.length-1;i++)if(t<KF[i+1][0]){const k=ease(seg(t,KF[i][0],KF[i+1][0]));return KF[i].map((v,j)=>lerp(v,KF[i+1][j],k))}return KF[KF.length-1]};
  return(t,dt)=>{
    const dim=ease(seg(t,.1,.45))*(1-ease(seg(t,END-.55,END-.1)));
    if(dim>0){const g=x.createRadialGradient(c.x,c.y,.5,c.x,c.y,4.2);g.addColorStop(0,'rgba(8,6,20,0)');g.addColorStop(.35,`rgba(8,6,20,${.45*dim})`);g.addColorStop(1,`rgba(8,6,20,${.72*dim})`);x.fillStyle=g;x.fillRect(0,0,8,8)}
    /* a captured piece is knocked away */
    if(O.captured&&t<.6){const q=seg(t,.08,.55),dx=c.x>=f.x?1:-1;E.piece((O.color==='w'?'b':'w')+O.captured,c.x+dx*q*1.6,c.y-Math.sin(q*Math.PI)*.8,{rot:q*dx*5,a:1-q,sh:0})}

    /* reachable squares light up one after another */
    if(t>POP+.12)for(const s of reach){const k=seg(t,POP+.12+s.d*.055,POP+.62+s.d*.055),a=Math.sin(k*Math.PI);if(a<=0)continue;x.save();x.globalAlpha=a*.6;x.fillStyle=COL;const z=.46*easeO(clamp(k*3));x.fillRect(s.p.x-z,s.p.y-z,z*2,z*2);x.globalAlpha=a;x.strokeStyle='#fff';x.lineWidth=.03;x.strokeRect(s.p.x-z,s.p.y-z,z*2,z*2);x.restore()}

    /* light from inside: rays turn behind the pawn, then burst */
    const glow=ease(seg(t,TAP2,POP)),after=1-seg(t,POP+.25,POP+.9);
    if(glow>0&&after>0){x.save();x.translate(c.x,c.y);x.globalAlpha=glow*after;x.globalCompositeOperation='lighter';
      const g=x.createRadialGradient(0,0,0,0,0,1.2+glow*.8);g.addColorStop(0,COL);g.addColorStop(1,COL+'00');x.fillStyle=g;x.globalAlpha*=.55;x.beginPath();x.arc(0,0,1.2+glow*.8,0,TAU);x.fill();x.globalAlpha=glow*after*.5;
      x.rotate(t*1.1);for(let i=0;i<10;i++){x.rotate(TAU/10);const L=(i%2?1.5:2.2)*glow,gr=x.createLinearGradient(0,0,L,0);gr.addColorStop(0,'#fff');gr.addColorStop(1,'#ffffff00');x.fillStyle=gr;x.beginPath();x.moveTo(0,0);x.lineTo(L,-.16);x.lineTo(L,.16);x.closePath();x.fill()}
      x.restore()}

    if(t<POP){ /* the pawn: steps up, kneels, is knighted, cracks */
      const st=ease(seg(t,0,.24)),px=lerp(f.x,c.x,st),py=lerp(f.y,c.y,st)-Math.sin(st*Math.PI)*.18*(O.drag?0:1);
      const kneel=.14*ease(seg(t,.28,.5))*(1-seg(t,CR0,CR0+.2)),tap=Math.max(Math.sin(seg(t,TAP1,TAP1+.16)*Math.PI),Math.sin(seg(t,TAP2,TAP2+.16)*Math.PI))*.07;
      const cr=seg(t,CR0,POP),jit=cr*.035,lift=easeI(cr)*.2;
      E.piece(pawn,px+rand(-jit,jit),py+rand(-jit,jit)-lift,{sx:1+kneel*.5+tap+cr*.08,sy:1-kneel-tap+cr*.08,white:cr*.8,ground:py});
      if(cr>0){x.save();x.translate(px,py-lift);x.lineCap='round';for(const[w,col]of[[.07,COL],[.028,'#fff']]){x.strokeStyle=col;x.lineWidth=w;x.globalAlpha=Math.min(1,cr*2);for(let i=0;i<cracks.length;i++){const k=clamp(cr*2.2-i*.12);if(k<=0)continue;x.beginPath();cracks[i].forEach((p,j)=>{if(j/3<=k)j?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1])});x.stroke()}}x.restore();
        if(Math.random()<dt*50){const a=rand(0,TAU);E.add({x:px+Math.cos(a)*1.1,y:py+Math.sin(a)*1.1,vx:-Math.cos(a)*2,vy:-Math.sin(a)*2,max:.5,size:.05,col:COL})}}
    }else{ /* the new piece steps out */
      E.once('pop',()=>{E.snd('break',.8);E.snd('kill',.55);E.shake=.4;E.sparks(c.x,c.y,46,COL,6);
        const im=IMG[pawn],n=5,sz=256/n;for(let r=0;r<n;r++)for(let q=0;q<n;q++){const dx=(q+.5)/n-.5,dy=(r+.5)/n-.5,v=rand(2.5,6);E.add({kind:'tile',img:im,sx:q*sz,sy:r*sz,sw:sz,x:c.x+dx,y:c.y+dy-.2,vx:dx*v*2+rand(-.6,.6),vy:dy*v*1.6-rand(.5,2.4),g:7,max:rand(.6,1),size:1/n,vr:rand(-9,9)})}});
      const k=seg(t,POP,POP+.5),s=lerp(.25,1,k<1?back(k):1),h=Math.sin(seg(t,POP,POP+.55)*Math.PI)*.35;
      if(t>=POP+.55)E.once('land',()=>{E.any('shield',4,.55);E.shake=Math.max(E.shake,.18);E.dust(c.x,c.y+.42,12)});
      E.ring(c.x,c.y+.35,seg(t,POP,POP+.6),2.6,COL,.14);E.ring(c.x,c.y+.42,seg(t,POP+.55,POP+.95),1.3,'#fff',.07);
      const ld=Math.sin(seg(t,POP+.55,POP+.75)*Math.PI)*.12,sk=easeO(seg(t,POP+.35,POP+.5))*(1-seg(t,END-.35,END-.15));
      E.piece(nw,c.x,c.y-h,{sx:s+ld,sy:s-ld,white:(1-seg(t,POP+.1,POP+.5))*.9,ground:c.y,sh:1-seg(t,END-.25,END)});
      if(sk>0){E.once('draw',()=>E.snd('draw',.5));E.held(c.x+.3,c.y-h+.04,-Math.PI/2+.25+(1-easeO(seg(t,POP+.35,POP+.7)))*-5,.75,sk)}
      const fl=1-seg(t,POP,POP+.22);if(fl>0){x.save();x.globalAlpha=fl*.6;x.fillStyle='#fff';x.fillRect(0,0,8,8);x.restore()}
    }
    /* the knighting sword */
    if(t>.2&&t<1.5){const s=sw(t);E.sword(c.x+s[1],c.y+s[2],s[3],1.5,seg(t,.2,.34)*(1-seg(t,1.3,1.5)),1);}
    if(t>=.3)E.once('sw',()=>E.any('swing',4,.4));
    if(t>=TAP1)E.once('t1',()=>{E.snd('clash3',.4,1.15);E.sparks(c.x-.24,c.y-.1,10)});
    if(t>=TAP2)E.once('t2',()=>{E.snd('clash4',.5,1.1);E.sparks(c.x+.24,c.y-.1,14)});
  }})}
window.STORM_MOVES={castle,promo,preload,ready:()=>!!(IMG.wk&&IMG.bk)};
})();
