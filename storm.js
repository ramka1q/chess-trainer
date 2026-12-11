/* ================= ШАХИ-БУРЯ =================
   Normal chess (vs bot or a friend on one device), but every few moves the weather strikes.
   Between events you play on the usual 2D board. When an event starts, the 2D board is swapped
   for a Three.js scene that looks pixel-identical (same colours, same piece pictures lying flat,
   camera straight above). Then the camera lifts, the pieces stand up as cardboard figures, the room
   appears and the camera turns to the window. Afterwards everything flies back and the 2D board returns. */
(function(){
'use strict';
const FILES='abcdefgh';
const sqN=(f,r)=>FILES[f]+(r+1);                 /* f,r: 0..7 */
const fr=sq=>[sq.charCodeAt(0)-97,+sq[1]-1];
const shuffleA=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const PNAME={p:'пішак',n:'кінь',b:'слон',r:'тура',q:'ферзь',k:'король'};
const PACC={p:'пішака',n:'коня',b:'слона',r:'туру',q:'ферзя',k:'короля'};
const PGEN={p:'пішака',n:'коня',b:'слона',r:'тури',q:'ферзя',k:'короля'};
/* «білого коня» / «білу туру» (whom), «білого коня» / «білої тури» (whose) */
const GCOL=p=>p.type==='r'?(p.color==='w'?'білу':'чорну'):(p.color==='w'?'білого':'чорного');
const GGEN=p=>`${p.type==='r'?(p.color==='w'?'білої':'чорної'):(p.color==='w'?'білого':'чорного')} ${PGEN[p.type]}`;

/* ---------- position helpers ---------- */
function mapOf(g){const m={};const B=g.board();for(let r=0;r<8;r++)for(let f=0;f<8;f++){const p=B[r][f];if(p)m[FILES[f]+(8-r)]={type:p.type,color:p.color}}return m}
function fenOf(m,turn,oldFen){
  const rows=[];for(let r=7;r>=0;r--){let s='',e=0;for(let f=0;f<8;f++){const p=m[sqN(f,r)];if(!p){e++;continue}if(e){s+=e;e=0}s+=p.color==='w'?p.type.toUpperCase():p.type}if(e)s+=e;rows.push(s)}
  const parts=oldFen.split(' '),old=parts[2];let cr='';
  const has=(sq,t,c)=>m[sq]&&m[sq].type===t&&m[sq].color===c;
  if(old.includes('K')&&has('e1','k','w')&&has('h1','r','w'))cr+='K';
  if(old.includes('Q')&&has('e1','k','w')&&has('a1','r','w'))cr+='Q';
  if(old.includes('k')&&has('e8','k','b')&&has('h8','r','b'))cr+='k';
  if(old.includes('q')&&has('e8','k','b')&&has('a8','r','b'))cr+='q';
  return `${rows.join('/')} ${turn} ${cr||'-'} - 0 ${parts[5]||1}`;
}
/* returns a legal FEN for the new placement, or null (two kings, no pawns on rank 1/8,
   and the side that just moved must not be left in check) */
/* Stockfish refuses a position where a side has more than 8 pawns, or more pieces than 8 pawns could ever promote into
   ("Unsupported position"); the full multi-core engine then goes silent, so the weather must never build one */
function engineOk(m){for(const c of['w','b']){const n={p:0,n:0,b:0,r:0,q:0};for(const p of Object.values(m))if(p.color===c&&n[p.type]!==undefined)n[p.type]++;
  if(n.p>8||n.p+Math.max(0,n.q-1)+Math.max(0,n.r-2)+Math.max(0,n.b-2)+Math.max(0,n.n-2)>8)return false}return true}
function valid(m,turn,oldFen){
  if(!engineOk(m))return null;
  let kw=0,kb=0;
  for(const[sq,p]of Object.entries(m)){if(p.type==='k'){if(p.color==='w')kw++;else kb++}if(p.type==='p'&&(sq[1]==='1'||sq[1]==='8'))return null}
  if(kw!==1||kb!==1)return null;
  const fen=fenOf(m,turn,oldFen);const t=new Chess();if(!t.load(fen))return null;
  const sp=fen.split(' ');sp[1]=turn==='w'?'b':'w';const t2=new Chess();if(!t2.load(sp.join(' ')))return null;
  if(t2.in_check())return null;
  return fen;
}
/* does the piece on 'from' attack 'to' (map m, blockers count) */
function hits(m,from,to){const p=m[from];if(!p)return false;const[f,r]=fr(from),[tf,tr]=fr(to),df=tf-f,dr=tr-r,ad=Math.abs(df),ar=Math.abs(dr);if(!ad&&!ar)return false;
  if(p.type==='p')return ad===1&&dr===(p.color==='w'?1:-1);
  if(p.type==='n')return(ad===1&&ar===2)||(ad===2&&ar===1);
  if(p.type==='k')return Math.max(ad,ar)===1;
  const line=!df||!dr,diag=ad===ar;if(!(p.type==='q'?line||diag:p.type==='r'?line:diag))return false;
  const sf=Math.sign(df),sr=Math.sign(dr);for(let i=1;i<Math.max(ad,ar);i++)if(m[sqN(f+sf*i,r+sr*i)])return false;return true}
const nonKings=(m,c)=>Object.keys(m).filter(s=>m[s].type!=='k'&&(!c||m[s].color===c));
const chebD=(a,b)=>{const[f1,r1]=fr(a),[f2,r2]=fr(b);return Math.max(Math.abs(f1-f2),Math.abs(r1-r2))};
const empties=(m,rmin,rmax)=>{const a=[];for(let r=rmin;r<=rmax;r++)for(let f=0;f<8;f++){const s=sqN(f,r);if(!m[s])a.push(s)}return a};

/* the machine decides: 65% destroyed, 17.5% better, 17.5% two of them */
function depResolve(m0,X,sq){
  const p=m0[sq];if(!p||p.type==='k')return null;
  const UP={p:['n','b'],n:['r'],b:['r'],r:['q']},r=Math.random(),who=p.color==='w'?'Білі':'Чорні',ok=t=>valid(t,X.turn,X.fen);let ch=[],o=null,m=m0;
  const lose=()=>{const t={...m0};delete t[sq];if(!ok(t))return null;m=t;ch=[{t:'kill',sq,p}];return{sq,p,out:'lose',txt:`${who} програли ${PACC[p.type]} на ${sq}.`}};
  const up=()=>{for(const ty of shuffleA(UP[p.type]||[])){const np={type:ty,color:p.color},t={...m0,[sq]:np};if(!ok(t))continue;m=t;ch=[{t:'kill',sq,p},{t:'add',sq,p:np}];return{sq,p,np,out:'up',txt:`${who} виграли: ${PNAME[p.type]} ${p.type==='r'?'перетворилася':'перетворився'} на ${PACC[ty]}!`}}return null};
  const two=()=>{const[f,rk]=fr(sq),d=q=>{const[x,y]=fr(q);return Math.max(Math.abs(x-f),Math.abs(y-rk))};
    for(const q of empties(m0,p.type==='p'?1:0,p.type==='p'?6:7).sort((a,b)=>d(a)-d(b)).slice(0,24)){const t={...m0,[q]:{...p}};if(!ok(t))continue;m=t;ch=[{t:'add',sq:q,p:{...p}}];return{sq,p,sq2:q,out:'two',txt:`${who} виграли: ${p.type==='r'?'ще одна':'ще один'} ${PNAME[p.type]} на ${q}!`}}return null};
  o=r<.65?lose():r<.825?up()||two():two()||up();
  if(!o)o={sq,p,out:'back',txt:`${who}: автомат завис і повернув фігуру.`};
  return{fen:valid(m,X.turn,X.fen)||X.fen,ch,dep:[o],note:'Деп. '+o.txt}}

/* ---------- the events ---------- */
const RING=(()=>{const a=[];for(let f=0;f<8;f++)a.push(sqN(f,7));for(let r=6;r>=0;r--)a.push(sqN(7,r));for(let f=6;f>=0;f--)a.push(sqN(f,0));for(let r=1;r<7;r++)a.push(sqN(0,r));return a})();
/* the second ring, b2..g7 */
const RING2=(()=>{const a=[];for(let f=1;f<7;f++)a.push(sqN(f,6));for(let r=5;r>=1;r--)a.push(sqN(6,r));for(let f=5;f>=1;f--)a.push(sqN(f,1));for(let r=2;r<6;r++)a.push(sqN(1,r));return a})();
/* the tornado starts mythic and becomes epic after about 20 moves of the game */
const TORNADO={epic:false};
const GHOST_SVG='<svg viewBox="0 0 20 22"><path d="M2 21V9a8 8 0 0 1 16 0v12l-3-2.4-2.5 2.4L10 18.6 7.5 21 5 18.6z"/><circle cx="7" cy="9" r="1.8" class="e"/><circle cx="13" cy="9" r="1.8" class="e"/></svg>';
const RAR={c:{n:'звичайна',w:3,col:'#8b8987'},r:{n:'рідкісна',w:1.5,col:'#749BBF'},e:{n:'епічна',w:.7,col:'#B388FF'},m:{n:'міфічна',w:.12,col:'#FF4081'},l:{n:'легендарна',w:.3,col:'#F7C631'}};

const EVENTS={
  tornado:{i:'🌪',n:'Торнадо',get rar(){return TORNADO.epic?'e':'m'},omen:'🍃 Вітер завиває, фіранки здуваються…',
    d:'Край дошки прокручується на 2 клітинки, а друге коло всередині на 1 клітинку в інший бік. Пішаків, яких занесло на перший чи останній ряд, здуває. Королі стоять.',
    apply(m0,X){
      const spin=(m,ring,n,ch)=>{const slots=ring.filter(q=>!(m0[q]&&m0[q].type==='k')),pcs=slots.map(q=>m0[q]||null);slots.forEach(q=>delete m[q]);
        slots.forEach((q,i)=>{const p=pcs[i];if(!p)return;const to=slots[(i+n+slots.length*2)%slots.length];
          if(p.type==='p'&&(to[1]==='1'||to[1]==='8')){ch.push({t:'kill',sq:q,p,how:'fly'});return}
          m[to]=p;if(to!==q)ch.push({t:'move',from:q,to,p})})};
      /* the strongest spin that leaves a legal position */
      const tries=[];for(const[a,b]of[[2,1],[2,0],[1,1],[1,0],[0,1]])for(const d of shuffleA([1,-1]))tries.push([a*d,-b*d]);
      for(const[a,b]of tries){const m={...m0},ch=[];if(a)spin(m,RING,a,ch);if(b)spin(m,RING2,b,ch);const fen=ch.length&&valid(m,X.turn,X.fen);
        if(fen){const k=ch.filter(c=>c.t==='kill').length;return{fen,ch,spin:{a,b},note:`Торнадо розкрутило дошку: ${[a?`край на ${Math.abs(a)}`:'',b?`друге коло на ${Math.abs(b)}${a?' в інший бік':''}`:''].filter(Boolean).join(', ')}${k?`. Здуло пішаків: ${k}`:''}.`}}}
      return null}},
  lightning:{i:'⚡',n:'Блискавка',rar:'r',omen:'⚡ Десь далеко гримить…',
    d:'Б’є двічі: спалює по одній однаковій фігурі в кожного.',
    apply(m0,X){
      const W={p:6,n:2,b:2,r:1,q:.35};
      for(let tr=0;tr<30;tr++){
        const types=Object.keys(W).filter(t=>nonKings(m0,'w').some(s=>m0[s].type===t)&&nonKings(m0,'b').some(s=>m0[s].type===t));
        if(!types.length)return null;
        let tot=types.reduce((a,t)=>a+W[t],0),x=Math.random()*tot,ty=types[0];for(const t of types){x-=W[t];if(x<=0){ty=t;break}}
        const a=rnd(nonKings(m0,'w').filter(s=>m0[s].type===ty)),b=rnd(nonKings(m0,'b').filter(s=>m0[s].type===ty));
        const m={...m0};delete m[a];delete m[b];const fen=valid(m,X.turn,X.fen);
        if(fen)return{fen,ch:[{t:'kill',sq:a,p:m0[a],how:'burn'},{t:'kill',sq:b,p:m0[b],how:'burn'}],note:`Блискавка спалила ${PACC[ty]} на ${a} і ${PACC[ty]} на ${b}.`};
      }
      return null}},
  crow:{i:'🐦‍⬛',n:'Ворона',rar:'c',omen:'🐦 На підвіконня сіла ворона й дивиться на фігури…',
    d:'Хапає пішака, коня чи слона в того, в кого їх більше, і відлітає з ним. Через 2 ходи повертається й кидає фігуру на випадкову клітинку посередині дошки.',
    apply(m0,X){
      const W={p:6,n:2,b:2};const pw=c=>Object.keys(m0).filter(s=>W[m0[s].type]&&m0[s].color===c);
      const nw=pw('w').length,nb=pw('b').length;if(!nw&&!nb)return null;
      const c=nw===nb?rnd(['w','b']):nw>nb?'w':'b';
      for(let tr=0;tr<30;tr++){
        const a=pw(c);let x=Math.random()*a.reduce((t,q)=>t+W[m0[q].type],0),from=a[0];for(const q of a){x-=W[m0[q].type];if(x<=0){from=q;break}}
        const m={...m0};delete m[from];const fen=valid(m,X.turn,X.fen);const p=m0[from];
        if(fen)return{fen,ch:[{t:'kill',sq:from,p,how:'crow'}],crow:{p:{type:p.type,color:p.color}},note:`Ворона схопила ${GCOL(p)} ${PACC[p.type]} з ${from} і полетіла. Поверне через 2 ходи.`};
      }
      return null}},
  crowBack:{i:'🐦‍⬛',n:'Ворона повертається',rar:'c',hidden:true,omen:'',d:'',
    apply(m0,X){
      const p=X.crowP||{type:'p',color:'w'};
      for(const to of shuffleA(empties(m0,2,5))){const m={...m0,[to]:p},fen=valid(m,X.turn,X.fen);
        if(fen)return{fen,ch:[{t:'add',sq:to,p,how:'crow'}],note:`Ворона повернулася й кинула ${GCOL(p)} ${PACC[p.type]} на ${to}.`}}
      return null}},
  ghost:{i:'👻',n:'Привид',rar:'e',omen:'🌫 Над дошкою стелиться холодний туман…',
    d:'Одна з побитих фігур повертається привидом на 5 ходів: ходить і бʼє, як звичайна фігура свого кольору. Привид прозорий, над ним видно, чий він і скільки ходів йому лишилось. Потім розтає.',
    apply(m0,X){
      const W={p:4,n:3,b:3,r:2,q:.6};let gy=(X.grave||[]).filter(p=>W[p.type]);if(!gy.length){if(!X.test)return null;gy=[{type:'p',color:rnd(['w','b'])}]}
      let x=Math.random()*gy.reduce((t,p)=>t+W[p.type],0),p=gy[0];for(const q of gy){x-=W[q.type];if(x<=0){p=q;break}}
      p={type:p.type,color:p.color};
      const es=shuffleA(empties(m0,2,5));let best=null;
      for(const sq of es){const m={...m0,[sq]:p},fen=valid(m,X.turn,X.fen);if(!fen)continue;if(!new Chess(fen).in_check()){best={sq,fen};break}if(!best)best={sq,fen}}
      if(!best)return null;
      return{fen:best.fen,ch:[{t:'add',sq:best.sq,p,how:'ghost'}],ghost:{sq:best.sq,p},note:`Повернувся привид ${GGEN(p)} на ${best.sq}. 5 ходів він ходить і бʼє, потім розтане.`}}},
  ghostGone:{i:'👻',n:'Привид розтає',rar:'e',hidden:true,omen:'',d:'',
    apply(m0,X){const G=X.ghost;if(!G||!m0[G.sq])return null;const m={...m0};const p=m[G.sq];delete m[G.sq];const fen=valid(m,X.turn,X.fen);
      return fen?{fen,ch:[{t:'kill',sq:G.sq,p,how:'ghost'}],note:`Привид ${GGEN(p)} на ${G.sq} розтанув.`}:null}},
  reverse:{i:'🔄',n:'Перевертання',rar:'r',omen:'🔁 Фігури підозріло переглядаються…',
    d:'Наступним ходом кожен може побити СВОЮ фігуру (крім короля), так, як ця фігура зазвичай бʼє. Так можна пожертвувати своїм, щоб відкрити лінію.',
    apply(m0,X){return{fen:X.fen,ch:[],rev:true,note:'Усе перевернулося: наступним ходом кожен може бити свої фігури.'}}},
  coron:{i:'👑',n:'Коронація',rar:'m',omen:'🔔 Десь далеко бʼють дзвони…',
    d:'Найдальший пішак кожного, якщо він дійшов хоча б до 5-ї горизонталі (рахуючи від свого боку), одразу коронується й стає ферзем. Буває лише тоді, коли такий пішак справді є.',
    apply(m0,X){
      const m={...m0},ch=[],done=[];
      for(const c of['w','b']){const adv=q=>c==='w'?+q[1]:9-q[1];
        const ps=Object.keys(m).filter(q=>m[q].type==='p'&&m[q].color===c&&adv(q)>=5&&!(X.ghost&&X.ghost.sq===q)).sort((a,b)=>adv(b)-adv(a)||Math.random()-.5);
        for(const q of ps){const t={...m,[q]:{type:'q',color:c}};if(!valid(t,X.turn,X.fen))continue;m[q]={type:'q',color:c};ch.push({t:'kill',sq:q,p:{type:'p',color:c},how:'crown'},{t:'add',sq:q,p:{type:'q',color:c},how:'crown'});done.push(`${c==='w'?'білий':'чорний'} пішак на ${q}`);break}}
      if(!done.length)return null;const fen=valid(m,X.turn,X.fen);if(!fen)return null;
      return{fen,ch,note:`Коронація! ${done.join(' і ')} ${done.length>1?'стали ферзями':'став ферзем'}.`}}},
  kswap:{i:'🔀',n:'Королі міняються',rar:'m',omen:'👑 Корони на королях тихо дзвенять…',
    d:'Білий і чорний королі злітають і міняються місцями. Ударна хвиля від приземлення відкидає фігури, що били б короля на новому місці; кому нема куди відлетіти, той злітає з дошки. Рокіровок після цього вже не буде.',
    apply(m0,X){
      const wk=Object.keys(m0).find(q=>m0[q].type==='k'&&m0[q].color==='w'),bk=Object.keys(m0).find(q=>m0[q].type==='k'&&m0[q].color==='b');if(!wk||!bk)return null;
      const m={...m0,[wk]:m0[bk],[bk]:m0[wk]},ch=[{t:'move',from:wk,to:bk,p:m0[wk]},{t:'move',from:bk,to:wk,p:m0[bk]}];
      const cheb=(a,b)=>{const[f1,r1]=fr(a),[f2,r2]=fr(b);return Math.max(Math.abs(f1-f2),Math.abs(r1-r2))};
      /* the landing wave: whoever attacks a king on his new square is thrown to the nearest square from where he no longer does */
      let pushed=0,killed=0;
      for(let pass=0;pass<4;pass++){let any=false;
        for(const c of['w','b']){const ks=Object.keys(m).find(q=>m[q].type==='k'&&m[q].color===c);
          for(const q of Object.keys(m)){const p=m[q];if(p.color===c||p.type==='k'||!hits(m,q,ks))continue;any=true;delete m[q];
            const to=empties(m,p.type==='p'?1:0,p.type==='p'?6:7).filter(e=>cheb(e,ks)>=cheb(q,ks)&&!hits({...m,[e]:p},e,ks)).sort((a,b)=>cheb(a,q)-cheb(b,q)||Math.random()-.5)[0];
            if(to){m[to]=p;ch.push({t:'move',from:q,to,p,how:'push'});pushed++}else{ch.push({t:'kill',sq:q,p,how:'fly'});killed++}}}
        if(!any)break}
      /* a piece pushed twice: keep only its first start and its last square */
      const fen=valid(m,X.turn,X.fen);if(!fen||new Chess(fen).in_check())return null;
      const out=[];for(const c of ch){if(c.t==='move'&&c.how==='push'){const prev=out.find(o=>o.t==='move'&&o.how==='push'&&o.to===c.from);if(prev){prev.to=c.to;continue}}if(c.t==='kill'){const prev=out.find(o=>o.t==='move'&&o.how==='push'&&o.to===c.sq);if(prev){out.splice(out.indexOf(prev),1);out.push({...c,sq:prev.from});continue}}out.push(c)}
      return{fen,ch:out,kswap:{w:wk,b:bk},note:`Королі помінялися місцями: білий тепер на ${bk}, чорний на ${wk}.${pushed?` Хвиля відкинула фігур: ${pushed}.`:''}${killed?` Злетіли з дошки: ${killed}.`:''}`}}},
  quake:{i:'🌋',n:'Землетрус',rar:'r',omen:'☕ Чай у чашці тремтить…',
    d:'Одна горизонталь тріскається і зсувається вбік на 1 клітинку.',
    apply(m0,X){
      for(const r of X.at?[fr(X.at)[1],...shuffleA([2,3,4,5])]:shuffleA([2,3,4,5]))for(const dir of shuffleA([1,-1])){
        const m={...m0},ch=[];const order=dir>0?[7,6,5,4,3,2,1,0]:[0,1,2,3,4,5,6,7];
        for(const f of order){const s=sqN(f,r),p=m[s];if(!p||p.type==='k')continue;const nf=f+dir;if(nf<0||nf>7)continue;const t=sqN(nf,r);if(m[t])continue;delete m[s];m[t]=p;ch.push({t:'move',from:s,to:t,p,how:'hop'})}
        if(!ch.length)continue;const fen=valid(m,X.turn,X.fen);
        if(fen)return{fen,ch,rank:r,note:`Землетрус зсунув ${r+1}-у горизонталь ${dir>0?'праворуч':'ліворуч'} (з боку білих).`};
      }
      return null}},
  frost:{i:'❄',n:'Мороз',rar:'r',omen:'❄ Шибка вкривається інеєм…',
    d:'По одній фігурі кожного замерзає на 2 ходи: ними не можна ходити (але їх можна збити).',
    apply(m0,X){
      const a=rnd(nonKings(m0,'w')),b=rnd(nonKings(m0,'b'));if(!a||!b)return null;
      return{fen:X.fen,ch:[],freeze:[a,b],note:`Замерзли: ${PNAME[m0[a].type]} на ${a} і ${PNAME[m0[b].type]} на ${b}.`}}},
  ufo:{i:'🛸',n:'НЛО',rar:'l',omen:'📻 Радіо шипить дивними звуками…',
    d:'Забирає фігуру. Через 2 ходи повертає її в інше місце… але вже іншого кольору.',
    apply(m0,X){
      for(let tr=0;tr<30;tr++){
        const s=rnd(Object.keys(m0).filter(x=>m0[x].type!=='k'&&m0[x].type!=='q'));if(!s)return null;
        const m={...m0};delete m[s];const fen=valid(m,X.turn,X.fen);
        if(fen)return{fen,ch:[{t:'kill',sq:s,p:m0[s],how:'zap'}],ufo:{p:{type:m0[s].type,color:m0[s].color==='w'?'b':'w'}},note:`НЛО забрало ${m0[s].color==='w'?'білого':'чорного'} ${PACC[m0[s].type].replace('пішака','пішака')} з ${s}. Повернеться через 2 ходи…`};
      }
      return null}},
  ufoBack:{i:'🛸',n:'НЛО повертається',rar:'l',hidden:true,omen:'',
    d:'',
    apply(m0,X){
      const p=X.ufoP;
      for(let tr=0;tr<40;tr++){const to=rnd(empties(m0,2,5));if(!to)return null;const m={...m0};m[to]=p;const fen=valid(m,X.turn,X.fen);
        if(fen)return{fen,ch:[{t:'add',sq:to,p,how:'beam'}],note:`НЛО повернуло ${PACC[p.type]} на ${to}, але тепер ${p.color==='w'?'білого':'чорного'}!`}}
      return null}},
  train:{i:'🚂',n:'Поїзд',rar:'e',omen:'🛤 Рейки тихо дзвенять…',
    d:'Через одну вертикаль прокладають рейки. Через 3 ходи нею пролетить поїзд і збʼє всіх, хто там лишився. Королів тільки відкидає вбік.',
    apply(m0,X){
      const V={p:1,n:3,b:3,r:5,q:9};let best=null;
      for(let f=0;f<8;f++){let w=0,b=0;for(let r=0;r<8;r++){const p=m0[sqN(f,r)];if(p&&p.type!=='k'){if(p.color==='w')w+=V[p.type];else b+=V[p.type]}}
        if(!w&&!b)continue;const sc=Math.abs(w-b)-.15*(w+b)+Math.random()*1.5;if(!best||sc<best.sc)best={f,sc}}
      if(X.at)best={f:fr(X.at)[0]};if(!best)return null;
      return{fen:X.fen,ch:[],train:{f:best.f,dir:Math.random()<.5?1:-1},note:`Через вертикаль ${FILES[best.f]} проклали рейки. Поїзд промчить через 3 ходи: забирай звідти фігури!`}}},
  trainGo:{i:'🚂',n:'Поїзд їде',rar:'e',hidden:true,omen:'',d:'',
    apply(m0,X){
      const T=X.train||{f:3,dir:1},sqs=[];for(let r=0;r<8;r++)if(m0[sqN(T.f,r)])sqs.push(sqN(T.f,r));
      const kings=sqs.filter(q=>m0[q].type==='k'),men=sqs.filter(q=>m0[q].type!=='k');
      const opts=kings.map(k=>{const[f,r]=fr(k);return shuffleA([f-1,f+1].filter(x=>x>=0&&x<8).map(x=>sqN(x,r)).filter(q=>!m0[q])).concat([k])});
      let combos=[[]];for(const o of opts)combos=combos.flatMap(a=>o.map(x=>[...a,x]));
      let m=null,kt=null,killed=men;
      for(const cb of combos){const t={...m0};sqs.forEach(q=>delete t[q]);kings.forEach((k,i)=>t[cb[i]]=m0[k]);if(Object.keys(t).length&&valid(t,X.turn,X.fen)){m=t;kt=cb;break}}
      if(!m){ /* somebody's king would be left in check: those pieces manage to jump up */
        m={...m0};killed=[];kt=kings;for(const q of shuffleA(men)){const t={...m};delete t[q];if(valid(t,X.turn,X.fen)){m=t;killed.push(q)}}}
      const ch=killed.map(q=>({t:'kill',sq:q,p:m0[q],how:'fly'}));kings.forEach((k,i)=>{if(kt[i]!==k)ch.push({t:'move',from:k,to:kt[i],p:m0[k]})});
      const jump=[...men.filter(q=>!killed.includes(q)),...kings.filter((k,i)=>kt[i]===k)].map(q=>({sq:q,p:m0[q]}));
      const W=killed.map(q=>`${m0[q].color==='w'?'білий':'чорний'} ${PNAME[m0[q].type]}`).join(', ').replace(/(біл|чорн)ий тура/g,'$1а тура');
      return{fen:valid(m,X.turn,X.fen)||X.fen,ch,jump,trainGo:T,note:killed.length?`Поїзд промчав вертикаллю ${FILES[T.f]} і збив: ${W}.`:`Поїзд промчав вертикаллю ${FILES[T.f]}, але нікого не збив.`}}},
  portal:{i:'🌀',n:'Портали',rar:'r',omen:'🌀 Повітря над дошкою дивно тремтить…',
    d:'На 8 ходів відкриваються дві пари порталів: сині й оранжеві. Фігура, що стала в портал, виходить з другого того самого кольору (якщо там вільно). Король крізь портал не ходить.',
    apply(m0,X){
      const free=empties(m0,2,3);let best=null;
      for(const a of shuffleA(free)){const[f,r]=fr(a),b=sqN(7-f,7-r);if(!m0[b]){best=best||[];if(best.length<2&&!best.some(x=>Math.abs(fr(x[0])[0]-f)<2))best.push([a,b])}}
      if(!best||best.length<2)return null;
      return{fen:X.fen,ch:[],portals:best,note:`Портали: сині ${best[0].join(' ↔ ')}, оранжеві ${best[1].join(' ↔ ')}. Працюють 8 ходів.`}}},
  dep:{i:'🎰',n:'Деп',rar:'e',omen:'🪙 Десь дзвенять монети…',
    d:'На 8 ходів одна клітинка стає автоматом. Фігура, що стане на неї, крутить барабани: 65% її знищено, 35% вона стає кращою або їх стає дві. Після одного спіну автомат зникає. Король не грає.',
    apply(m0,X){
      const a=shuffleA(empties(m0,3,4));let sq=a.find(q=>'cdef'.includes(q[0]))||a[0];if(X.at){const e=empties(m0,1,6).sort((p,q)=>chebD(p,X.at)-chebD(q,X.at))[0];if(e)sq=e}if(!sq)return null;
      return{fen:X.fen,ch:[],depSq:sq,note:`Автомат стоїть на ${sq}. Хто стане на цю клітинку, той крутить! Один спін на всіх, інакше зникне через 8 ходів.`}}},
  depSpin:{i:'🎰',n:'Деп',rar:'e',hidden:true,omen:'',d:'',apply(m0,X){return depResolve(m0,X,X.depSq)}},
  meteor:{i:'☄',n:'Метеорит',rar:'l',omen:'🔴 Небо червоніє…',
    d:'Падає в центр дошки: знищує все в квадраті 2×2, крім королів. Ударна хвиля відкидає сусідні фігури на клітинку, а два уламки спалюють по однаковій фігурі в кожного.',
    apply(m0,X){
      const blocks=[...(X.at?[[Math.min(6,fr(X.at)[0]),Math.min(6,fr(X.at)[1])]]:[]),[3,3],...shuffleA([[2,2],[2,3],[2,4],[3,2],[3,4],[4,2],[4,3],[4,4]])];
      for(const[f0,r0]of blocks){
        const sq=[sqN(f0,r0),sqN(f0+1,r0),sqN(f0,r0+1),sqN(f0+1,r0+1)];const hit=sq.filter(q=>m0[q]&&m0[q].type!=='k');
        let m={...m0};hit.forEach(q=>delete m[q]);if(!valid(m,X.turn,X.fen))continue;
        const ch=hit.map(q=>({t:'kill',sq:q,p:m0[q],how:'smash'}));
        /* two fragments: the same kind of piece on both sides */
        const W={p:6,n:2,b:2,r:1,q:.3};let frag=[];
        for(let tr=0;tr<25&&!frag.length;tr++){
          const ty=Object.keys(W).filter(t=>['w','b'].every(c=>nonKings(m,c).some(q=>m[q].type===t)));if(!ty.length)break;
          let x=Math.random()*ty.reduce((a,t)=>a+W[t],0),t=ty[0];for(const k of ty){x-=W[k];if(x<=0){t=k;break}}
          const a=['w','b'].map(c=>rnd(nonKings(m,c).filter(q=>m[q].type===t))),n={...m};a.forEach(q=>delete n[q]);
          if(valid(n,X.turn,X.fen)){frag=a;m=n}}
        frag.forEach(q=>ch.push({t:'kill',sq:q,p:m0[q],how:'burn',frag:true}));
        /* the shock wave pushes the ring around the crater outwards */
        const cf=f0+.5,cr=r0+.5;let pushed=0;
        const mv=[];for(let f=f0-1;f<=f0+2;f++)for(let r=r0-1;r<=r0+2;r++){if(f<0||f>7||r<0||r>7)continue;const q=sqN(f,r);if(sq.includes(q)||!m[q]||m[q].type==='k')continue;
          const inF=f>=f0&&f<=f0+1,inR=r>=r0&&r<=r0+1,tf=f+(inF?0:Math.sign(f-cf)),tr=r+(inR?0:Math.sign(r-cr));if(tf<0||tf>7||tr<0||tr>7)continue;const to=sqN(tf,tr);
          if(m[to]||frag.includes(to)||mv.some(x=>x[1]===to)||(m[q].type==='p'&&(to[1]==='1'||to[1]==='8')))continue;mv.push([q,to])}
        const push=list=>{const n={...m};list.forEach(([a,b])=>{n[b]=n[a];delete n[a]});return valid(n,X.turn,X.fen)?n:null};
        const all=mv.length?push(mv):null;if(all){mv.forEach(([a,b])=>ch.push({t:'move',from:a,to:b,p:m[a]}));m=all;pushed=mv.length}
        else for(const x of shuffleA(mv)){const n=push([x]);if(n){ch.push({t:'move',from:x[0],to:x[1],p:m[x[0]]});m=n;pushed++}}
        if(!ch.length&&!(X.at&&f0===blocks[0][0]&&r0===blocks[0][1]))continue;const fen=valid(m,X.turn,X.fen);if(!fen)continue;
        const parts=[hit.length?`знищив ${hit.map(q=>PACC[m0[q].type]).join(', ')}`:'',frag.length?`уламки спалили ${PACC[m0[frag[0]].type]} на ${frag.join(' і ')}`:'',pushed?`хвиля відкинула фігур: ${pushed}`:''].filter(Boolean);
        return{fen,ch,block:sq,note:`Метеорит упав на ${sq[0]}–${sq[3]}: ${parts.length?parts.join('; '):'нікого не зачепив'}.`};
      }
      return null}},
  sun:{i:'☀',n:'Сонячний промінь',rar:'c',omen:'☀ Хмари розходяться…',
    d:'Промінь сонця падає на одну фігуру кожного. Наступним своїм ходом вона може піти ще й як король: на 1 клітинку в будь-який бік (пішак навіть назад).',
    apply(m0,X){
      /* never the king or the queen */
      const one=c=>{const a=nonKings(m0,c).filter(q=>m0[q].type!=='q').filter(q=>{const[f,r]=fr(q);for(let df=-1;df<=1;df++)for(let dr=-1;dr<=1;dr++){if(!df&&!dr)continue;const ff=f+df,rr=r+dr;if(ff<0||ff>7||rr<0||rr>7)continue;const t=m0[sqN(ff,rr)];if(!t||(t.color!==c&&t.type!=='k'))return true}return false});return a.length?rnd(a):null};
      const w=one('w'),b=one('b');if(!w&&!b)return null;
      return{fen:X.fen,ch:[],sun:{w,b},note:`Сонце освітило ${[w?`${PACC[m0[w].type]} білих на ${w}`:'',b?`${PACC[m0[b].type]} чорних на ${b}`:''].filter(Boolean).join(' і ')}: наступним ходом ${w&&b?'вони можуть':'вона може'} піти ще й як король.`}}},
  lane:{i:'🌈',n:'Райдужна доріжка',rar:'r',omen:'🌦 Після дощу визирає сонце…',
    d:'Від краю до краю лягає райдуга на 3 ходи. Фігура, що стоїть на ній, може за хід проїхати вздовж неї на будь-яку відстань, як тура. Король нею не ходить.',
    apply(m0,X){
      const opts=[];for(const axis of['r','f'])for(let i=2;i<=5;i++){const sq=[0,1,2,3,4,5,6,7].map(j=>axis==='r'?sqN(j,i):sqN(i,j));const w=sq.filter(q=>m0[q]&&m0[q].type!=='k'&&m0[q].color==='w').length,b=sq.filter(q=>m0[q]&&m0[q].type!=='k'&&m0[q].color==='b').length;opts.push({axis,idx:i,sc:Math.min(w,b)*2+Math.min(1,w+b)+Math.random()*1.5})}
      opts.sort((a,b)=>b.sc-a.sc);const L=opts[0];
      return{fen:X.fen,ch:[],lane:{axis:L.axis,idx:L.idx},note:`Райдуга лягла ${L.axis==='r'?`уздовж ${L.idx+1}-ї горизонталі`:`уздовж вертикалі ${FILES[L.idx]}`} на 3 ходи: по ній можна їхати, як тура.`}}},
  bubble:{i:'🫧',n:'Бульбашка',rar:'l',omen:'🫧 Пахне милом…',
    d:'Одна фігура кожного опиняється в бульбашці на 10 ходів. Її не може взяти ніхто, навіть король: бульбашка лусне, а нападник відскочить назад, і хід перейде далі.',
    apply(m0,X){
      const pick=c=>shuffleA(nonKings(m0,c)).slice(0,1);const all=[...pick('w'),...pick('b')];if(!all.length)return null;
      return{fen:X.fen,ch:[],bub:all,note:`Бульбашки обгорнули ${all.length>1?'фігури на '+all.join(' і '):'фігуру на '+all[0]}. Перший удар по ${all.length>1?'них':'ній'} не рахується.`}}},
  hint:{i:'💡',n:'Підказка',rar:'r',omen:'💡 Хтось тихо шепоче з-за спини…',
    d:'Тому, у кого зараз гірша позиція, погода підказує: перед його ходом зʼявляється зелена стрілка з найкращим ходом. Один раз.',
    apply(m0,X){return{fen:X.fen,ch:[],hint:{c:X.turn},note:'Підказка дісталася тому, хто ходить.'}}},
  drop:{i:'🪂',n:'Пішак з неба',rar:'c',omen:'🪂 Високо в небі зʼявилася цятка…',
    d:'На випадкову вільну клітинку спускається пішак випадкового кольору. Майже ніколи не приземляється за крок до перетворення.',
    apply(m0,X){
      if(X.at){const c=X.lord||(Math.random()<.5?'w':'b');for(const to of empties(m0,1,6).sort((p,q)=>chebD(p,X.at)-chebD(q,X.at))){const p={type:'p',color:c},fen=valid({...m0,[to]:p},X.turn,X.fen);
        if(fen)return{fen,ch:[{t:'add',sq:to,p}],note:`З неба спустився ${c==='w'?'білий':'чорний'} пішак на ${to}.`}}}
      const W=[0,4,5,5,3,.7,.06];   /* by rows from its own side: 2nd … 7th */
      for(let tr=0;tr<40;tr++){const c=Math.random()<.5?'w':'b';const es=empties(m0,1,6).map(q=>({q,w:W[c==='w'?+q[1]-1:8-q[1]]}));if(!es.length)return null;
        let x=Math.random()*es.reduce((a,e)=>a+e.w,0),to=es[0].q;for(const e of es){x-=e.w;if(x<=0){to=e.q;break}}
        const p={type:'p',color:c},m={...m0,[to]:p},fen=valid(m,X.turn,X.fen);
        if(fen)return{fen,ch:[{t:'add',sq:to,p}],note:`З неба спустився ${c==='w'?'білий':'чорний'} пішак на ${to}.`}}
      return null}},
};
/* live events (real time, ~10 s, while you keep playing) come from storm-live.js */
if(window.STORM_LIVE_DEF)try{Object.assign(EVENTS,window.STORM_LIVE_DEF({sqN,fr,FILES,PNAME,PACC,noise,tone,ac}))}catch(e){console.warn('live events',e)}
const POOL=Object.keys(EVENTS).filter(k=>!EVENTS[k].hidden);
function wpick(keys){const tot=keys.reduce((a,k)=>a+RAR[EVENTS[k].rar].w,0);let x=Math.random()*tot;for(const k of keys){x-=RAR[EVENTS[k].rar].w;if(x<=0)return k}return keys[keys.length-1]}
/* old = the previous forecast, which a new one avoids */
function makeForecast(noLive,old=[]){const out=[];const all=POOL.filter(k=>!(noLive&&EVENTS[k].live));if(all.length-old.length<6)old=shuffleA(old).slice(0,2); /* (online there are few events: at least two of them change) */
  let left=all.filter(k=>!old.includes(k));while(out.length<4&&left.length){const k=wpick(left);out.push(k);left=left.filter(x=>x!==k)}return out}

/* ---------- tiny synth for weather sounds ---------- */
let AC=null;
function ac(){if(typeof S!=='undefined'&&S.sound===false)return null;try{AC=AC||new (window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();return AC}catch(e){return null}}
function noise(dur,o={}){const a=ac();if(!a)return;const{f=800,f2=null,q=.7,g=.4,type='lowpass',att=.02,delay=0}=o;const t0=a.currentTime+delay;
  const n=Math.floor(a.sampleRate*dur),b=a.createBuffer(1,n,a.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=Math.random()*2-1;
  const s=a.createBufferSource();s.buffer=b;const fl=a.createBiquadFilter();fl.type=type;fl.frequency.setValueAtTime(f,t0);fl.Q.value=q;if(f2)fl.frequency.linearRampToValueAtTime(f2,t0+dur);
  const gn=a.createGain();gn.gain.setValueAtTime(.0001,t0);gn.gain.linearRampToValueAtTime(g,t0+att);gn.gain.exponentialRampToValueAtTime(.0001,t0+dur);s.connect(fl).connect(gn).connect(a.destination);s.start(t0);s.stop(t0+dur+.05)}
function tone(f,dur,o={}){const a=ac();if(!a)return;const{type='sine',g=.15,f2=null,delay=0,att=.01}=o;const t0=a.currentTime+delay;const os=a.createOscillator();os.type=type;os.frequency.setValueAtTime(f,t0);if(f2)os.frequency.exponentialRampToValueAtTime(f2,t0+dur);
  const gn=a.createGain();gn.gain.setValueAtTime(.0001,t0);gn.gain.linearRampToValueAtTime(g,t0+att);gn.gain.exponentialRampToValueAtTime(.0001,t0+dur);os.connect(gn).connect(a.destination);os.start(t0);os.stop(t0+dur+.05)}
/* ---- original music stingers, synthesised on the fly (drums, risers, choir pads, chimes) ---- */
const MUS={
  drum(delay=0,g=.9){tone(110,.45,{f2:38,g,delay});noise(.25,{f:180,g:g*.6,att:.002,delay})},
  hit(delay=0){this.drum(delay,1);noise(.9,{type:'highpass',f:3500,g:.25,att:.005,delay})},
  riser(dur=1.2,delay=0){noise(dur,{type:'bandpass',f:300,f2:5000,q:3,g:.35,att:dur*.9,delay});tone(120,dur,{type:'sawtooth',f2:600,g:.05,att:dur*.8,delay})},
  /* a dark minor chord from detuned saws = "choir" */
  choir(notes,dur=2.5,delay=0,g=.04){notes.forEach(f=>{[-4,0,4].forEach(dt=>tone(f*(1+dt/1200),dur,{type:'sawtooth',g,att:dur*.35,delay}))})},
  arp(notes,step=.09,delay=0,type='triangle',g=.08){notes.forEach((f,i)=>tone(f,.5,{type,g,delay:delay+i*step}))},
  taiko(n=4,gap=.18,delay=0){for(let i=0;i<n;i++)this.drum(delay+i*gap,.6+i*.1)},
  boomFall(delay=0){tone(220,1.6,{type:'sine',f2:30,g:.5,delay});noise(1.6,{f:200,f2:40,g:.9,att:.01,delay})},
};
const SFX={
  thunder(d=0){noise(.25,{f:4000,type:'highpass',g:.35,delay:d});noise(3.2,{f:260,f2:90,g:.9,att:.03,delay:d+.05})},
  wind(dur=3){noise(dur,{type:'bandpass',f:300,f2:900,q:1.2,g:.45,att:dur*.4})},
  glass(){noise(.6,{type:'highpass',f:2500,g:.5});for(let i=0;i<6;i++)tone(2500+Math.random()*3000,.15,{type:'triangle',g:.05,delay:.05+i*.06})},
  caw(){[0,.35].forEach(d=>{tone(720,.28,{type:'sawtooth',f2:420,g:.08,delay:d});noise(.28,{type:'bandpass',f:1100,q:3,g:.15,delay:d})})},
  ufo(){tone(220,2.2,{type:'sine',f2:880,g:.12});tone(330,2.2,{type:'triangle',f2:110,g:.06,delay:.3})},
  boom(){noise(2.5,{f:180,f2:40,g:1,att:.01})},
  rumble(dur=2.5){noise(dur,{f:90,g:.9,att:.3})},
  chime(){[523,659,784,1047].forEach((f,i)=>tone(f,.9,{g:.08,delay:i*.12}))},
  freeze(){for(let i=0;i<8;i++)tone(1800+i*250,.25,{type:'triangle',g:.04,delay:i*.07})},
  flick(){noise(.08,{type:'highpass',f:3000,g:.2})},
};

/* ================= 3D SCENE ================= */
/* phones and weak computers get a lighter version of every animation */
const LOW=(window.matchMedia&&matchMedia('(pointer:coarse)').matches)||innerWidth<760||(navigator.hardwareConcurrency||8)<=4||(navigator.deviceMemory||8)<=3;
const PQ=n=>Math.max(1,Math.round(n*(LOW?.35:1)));   /* particle / object counts */
let THREE_P=null;
window.loadThree=function(){return loadThree()};
function loadThree(){return THREE_P||(THREE_P=new Promise((res,rej)=>{if(window.THREE)return res(window.THREE);const s=document.createElement('script');s.src='https://unpkg.com/three@0.149.0/build/three.min.js';s.crossOrigin='anonymous';s.onload=()=>res(window.THREE);s.onerror=()=>{THREE_P=null;rej(new Error('three'))};document.head.appendChild(s)}))}

const W3={ready:false};
const easeIO=k=>k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2;
const easeO=k=>1-Math.pow(1-k,3);
const lerp=(a,b,k)=>a+(b-a)*k;

function makeTex(cv){const T=W3.T;const t=new T.CanvasTexture(cv);t.anisotropy=4;return t}
function gradTex(stops,w=8,h=256){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');const g=x.createLinearGradient(0,0,0,h);stops.forEach(([o,col])=>g.addColorStop(o,col));x.fillStyle=g;x.fillRect(0,0,w,h);return makeTex(c)}
function blobTex(col='255,255,255'){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');const g=x.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,`rgba(${col},1)`);g.addColorStop(.5,`rgba(${col},.45)`);g.addColorStop(1,`rgba(${col},0)`);x.fillStyle=g;x.fillRect(0,0,128,128);return makeTex(c)}

async function init3D(){
  if(W3.ready)return W3;
  const T=await loadThree();W3.T=T;
  const cv=document.createElement('canvas');cv.id='stormCv';document.body.appendChild(cv);
  const R=new T.WebGLRenderer({canvas:cv,antialias:!LOW,alpha:true,powerPreference:'high-performance'});
  R.setPixelRatio(LOW?Math.min(window.devicePixelRatio||1,1):Math.min(window.devicePixelRatio||1,1.5));R.setClearColor(0x000000,0);
  const scene=new T.Scene();const cam=new T.PerspectiveCamera(35,1,.05,500);
  Object.assign(W3,{R,scene,cam,cv,upd:new Set(),fade:[],room:new T.Group(),out:new T.Group(),pcs:{},lvl:1,flash:0,shake:0,speed:1,roomA:0,stand:0});
  scene.add(W3.room);W3.room.add(W3.out);
  /* lights (affect only the room: board and pieces are unlit so that the top view matches the 2D board exactly) */
  W3.amb=new T.AmbientLight(0x8a90a8,.55);scene.add(W3.amb);
  W3.lamp=new T.PointLight(0xffc98a,1.3,40,1.4);W3.lamp.position.set(-6,7,3);scene.add(W3.lamp);
  W3.moon=new T.DirectionalLight(0x9fb4ff,.45);W3.moon.position.set(4,10,-30);scene.add(W3.moon);

  const box=(w,h,d,col,x,y,z,parent=W3.room,o={})=>{const m=new T.MeshLambertMaterial({color:col,transparent:true,opacity:0,...o});m.userData.base=o.opacity??1;W3.fade.push(m);const me=new T.Mesh(new T.BoxGeometry(w,h,d),m);me.position.set(x,y,z);parent.add(me);return me};
  const basic=(geo,o,parent=W3.room)=>{const m=new T.MeshBasicMaterial({transparent:true,opacity:0,...o});m.userData.base=o.opacity??1;W3.fade.push(m);const me=new T.Mesh(geo,m);parent.add(me);return me};
  W3.box=box;W3.basic=basic;

  /* board body under the flat top, and the table */
  box(8.06,.32,8.06,0x5a3d26,0,-.165,0);
  box(18,.4,12,0x6b4a30,0,-.53,0);
  box(18,.06,12,0x7a5536,0,-.33,0);
  /* tea cup */
  W3.cup=new T.Group();W3.room.add(W3.cup);W3.cup.position.set(6,-.3,2.2);
  {const c=box(.01,.01,.01,0xffffff,0,0,0,W3.cup);c.visible=false;
   const cm=new T.MeshLambertMaterial({color:0xf2efe8,transparent:true,opacity:0});cm.userData.base=1;W3.fade.push(cm);
   const cup=new T.Mesh(new T.CylinderGeometry(.55,.42,.9,20),cm);cup.position.y=.45;W3.cup.add(cup);
   const tea=new T.Mesh(new T.CircleGeometry(.5,20),new T.MeshLambertMaterial({color:0x6b3410,transparent:true,opacity:0}));tea.material.userData.base=1;W3.fade.push(tea.material);tea.rotation.x=-Math.PI/2;tea.position.y=.85;W3.cup.add(tea);
   const pl=new T.Mesh(new T.CylinderGeometry(.9,.8,.08,24),cm);pl.position.y=.04;W3.cup.add(pl);}
  /* room: floor, back wall with a window, side walls, ceiling */
  box(60,.2,60,0x3a2a20,0,-8,0);
  const WALL=0x463631;const wz=-9;
  box(40,22,.4,WALL,-25,2,wz);box(40,22,.4,WALL,25,2,wz);   /* left / right of window (window x -5..5) */
  box(10,10,.4,WALL,0,-4,wz);box(10,5,.4,WALL,0,10.5,wz);       /* below (top y=1) / above (bottom y=8) */
  const FR=0xd9cfbf;box(10.6,.35,.6,FR,0,.95,wz+.1);box(10.6,.35,.6,FR,0,8.05,wz+.1);box(.35,7.4,.6,FR,-5.15,4.5,wz+.1);box(.35,7.4,.6,FR,5.15,4.5,wz+.1);
  box(11.6,.25,1.4,0xcfc5b4,0,.8,wz+.6); /* sill */
  box(.4,22,60,0x3f302b,-14,2,0);box(.4,22,60,0x3f302b,14,2,0);
  /* ceiling: a plane facing down, so the camera above the room (top view) never sees it */
  {const m=new T.MeshLambertMaterial({color:0x2e2420,transparent:true,opacity:0});m.userData.base=1;W3.fade.push(m);const c=new T.Mesh(new T.PlaneGeometry(60,60),m);c.rotation.x=Math.PI/2;c.position.y=13;W3.room.add(c)}
  /* curtains */
  W3.curt=[box(2.2,8.5,.15,0x7b2f2f,-6.6,4.4,wz+.6),box(2.2,8.5,.15,0x7b2f2f,6.6,4.4,wz+.6)];
  /* glass */
  W3.glass=basic(new T.PlaneGeometry(10,7),{color:0xa9c8ff,opacity:.1,depthWrite:false});W3.glass.position.set(0,4.5,wz);
  W3.frost=basic(new T.PlaneGeometry(10,7),{map:frostTex(),opacity:0,depthWrite:false});W3.frost.position.set(0,4.5,wz+.02);W3.frost.material.userData.base=0;
  /* outside: sky, ground, houses, trees, clouds, rain */
  W3.sky=basic(new T.PlaneGeometry(420,160),{map:gradTex([[0,'#0b1022'],[.55,'#26304d'],[1,'#5a5468']]),depthWrite:false},W3.out);W3.sky.position.set(0,40,-150);
  basic(new T.PlaneGeometry(400,200),{color:0x1d2a1c},W3.out).rotation.x=-Math.PI/2;W3.out.children[W3.out.children.length-1].position.set(0,-5,-110);
  const houses=new T.Group();W3.out.add(houses);W3.houses=houses;
  for(let i=0;i<PQ(14);i++){const x=-70+i*(LOW?28:10)+Math.random()*4,z=-60-Math.random()*30,h=6+Math.random()*16,w=5+Math.random()*4;
    box(w,h,5,0x171a24,x,-5+h/2,z,houses);
    for(let k=0;k<4;k++)if(Math.random()<.55){const lw=basic(new T.PlaneGeometry(.9,1.2),{color:0xffd27a},houses);lw.position.set(x-w/2+1+Math.random()*(w-2),-3+Math.random()*(h-3),z+2.55)}}
  for(let i=0;i<PQ(16);i++){const tm=new T.MeshLambertMaterial({color:0x14301c,transparent:true,opacity:0});tm.userData.base=1;W3.fade.push(tm);const t=new T.Mesh(new T.ConeGeometry(1.6+Math.random(),5+Math.random()*4,7),tm);t.position.set(-40+Math.random()*80,-2,-25-Math.random()*25);W3.out.add(t)}
  W3.clouds=[];const ctex=blobTex('120,125,140');
  for(let i=0;i<PQ(10);i++){const c=basic(new T.PlaneGeometry(60,22),{map:ctex,opacity:.75,depthWrite:false},W3.out);c.position.set(-120+i*26,30+Math.random()*15,-130+Math.random()*10);W3.clouds.push(c)}
  /* rain as line segments */
  {const N=PQ(900),pos=new Float32Array(N*6);for(let i=0;i<N;i++){const x=-35+Math.random()*70,y=-5+Math.random()*30,z=-11-Math.random()*40;pos.set([x,y,z,x-.15,y-1.1,z],i*6)}
   const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));const m=new T.LineBasicMaterial({color:0x9fb3d6,transparent:true,opacity:0});m.userData.base=.55;W3.fade.push(m);W3.rain=new T.LineSegments(g,m);W3.out.add(W3.rain);W3.rainSpeed=38;W3.rainLen=1.1}
  /* board top + piece textures */
  W3.bcv=document.createElement('canvas');W3.bcv.width=W3.bcv.height=1024;W3.btex=makeTex(W3.bcv);
  W3.top=new T.Mesh(new T.PlaneGeometry(8,8),new T.MeshBasicMaterial({map:W3.btex}));W3.top.rotation.x=-Math.PI/2;W3.top.position.y=.001;scene.add(W3.top);
  W3.ptex={};await Promise.all(['w','b'].flatMap(c=>['p','n','b','r','q','k'].map(t=>new Promise(res=>{const im=new Image();im.onload=()=>{const c2=document.createElement('canvas');c2.width=c2.height=256;c2.getContext('2d').drawImage(im,0,0,256,256);W3.ptex[c+t]=makeTex(c2);res()};im.onerror=res;im.src=PIC(c,t)}))));
  W3.pgeo=new T.PlaneGeometry(1,1);
  /* main loop */
  let last=performance.now();
  let lastStep=0;
  const step=(now,maxDt)=>{lastStep=performance.now();if(!W3.on){last=now;return}const dt=Math.min(maxDt,(now-last)/1000)*W3.speed;last=now;for(const u of [...W3.upd])u(now,dt);frame(dt);R.render(scene,cam)};
  const loop=now=>{requestAnimationFrame(loop);step(now,W3.base>1?.2:.05)}; /* mini events keep real time even on slow devices */
  requestAnimationFrame(loop);
  /* background tab: browsers pause requestAnimationFrame, so a timer finishes the cutscene (fast) */
  setInterval(()=>{if(W3.on&&performance.now()-lastStep>250){const n=performance.now();step(n,document.hidden?1:.25)}},100);
  W3.ready=true;return W3;
}
function frostTex(){const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');
  const g=x.createRadialGradient(256,256,80,256,256,360);g.addColorStop(0,'rgba(230,245,255,.15)');g.addColorStop(1,'rgba(240,250,255,.95)');x.fillStyle=g;x.fillRect(0,0,512,512);
  x.strokeStyle='rgba(255,255,255,.7)';for(let i=0;i<160;i++){let px=Math.random()*512,py=Math.random()*512,a=Math.random()*6.3;x.lineWidth=Math.random()*1.5+.3;x.beginPath();x.moveTo(px,py);for(let k=0;k<6;k++){a+=(Math.random()-.5)*1.2;px+=Math.cos(a)*14;py+=Math.sin(a)*14;x.lineTo(px,py)}x.stroke()}
  return new W3.T.CanvasTexture(c)}

/* time helpers (W3.speed > 1 when the player presses "skip") */
function tween(ms,f,ease=easeIO){return new Promise(res=>{let t=0;const u=(now,dt)=>{t+=dt*1000;const k=Math.min(1,t/ms);f(ease(k),k);if(k>=1){W3.upd.delete(u);res()}};W3.upd.add(u)})}
function wait(ms){return tween(ms,()=>{})}
function every(f){W3.upd.add(f);return()=>W3.upd.delete(f)}

function setRoomAlpha(a){W3.roomA=a;for(const m of W3.fade){const op=a*m.userData.base;m.opacity=op;const tr=op<.999;if(m.transparent!==tr&&m.userData.base>=1){m.transparent=tr;m.needsUpdate=true}}}

/* square → world (board centred at origin, screen-up = -z, so it matches the 2D board in both orientations) */
function sqW(sq){const[f,r]=fr(sq);return W3.flip?{x:3.5-f,z:r-3.5}:{x:f-3.5,z:3.5-r}}

/* same rule as Board.render in index.html */
const isLight=sq=>((sq.charCodeAt(0)-97)+(+sq[1]))%2===0;
function drawBoard(info){
  const c=W3.bcv,x=c.getContext('2d'),S=c.width,q=S/8;const cs=getComputedStyle(document.documentElement);const V=n=>cs.getPropertyValue(n).trim();
  const L=V('--light')||'#EBECD0',D=V('--dark')||'#739552',HL=V('--hl-l')||'#F5F682',HD=V('--hl-d')||'#B9CA43';
  const wood=document.body.classList.contains('wood')&&window.WOOD&&WOOD.l;
  for(let r=0;r<8;r++)for(let f=0;f<8;f++){const sq=W3.flip?sqN(7-f,r):sqN(f,7-r);const light=isLight(sq);const hl=info.last&&info.last.includes(sq);
    if(wood){/* same piece of the wood picture as the 2D square (background 300%, position --wo) */
      const tile=light?WOOD.l:WOOD.d,tw=tile.width,k=tw/(3*q);const pp=WOOD_POS(r*8+f).match(/[\d.]+/g).map(Number);
      x.drawImage(tile,2*q*pp[0]/100*k,2*q*pp[1]/100*k,q*k,q*k,f*q,r*q,q,q);
      if(hl){x.fillStyle=light?'rgba(190,205,60,.5)':'rgba(170,190,40,.5)';x.fillRect(f*q,r*q,q,q)}}
    else{x.fillStyle=light?(hl?HL:L):(hl?HD:D);x.fillRect(f*q,r*q,q,q)}}
  x.font=`700 ${S/46}px "Segoe UI",system-ui,Arial,sans-serif`;
  for(let i=0;i<8;i++){
    const rk=W3.flip?i+1:8-i;const sqL=W3.flip?sqN(7,i):sqN(0,7-i);const lt=isLight(sqL);x.fillStyle=lt?D:L;x.textAlign='left';x.textBaseline='top';x.fillText(String(rk),q*.04,i*q+q*.03);
    const fl=W3.flip?FILES[7-i]:FILES[i];const sqB=W3.flip?sqN(7-i,7):sqN(i,0);const lb=isLight(sqB);x.fillStyle=lb?D:L;x.textAlign='right';x.textBaseline='bottom';x.fillText(fl,i*q+q*.95,S-q*.02);
  }
  W3.btex.needsUpdate=true;
}

/* a piece is just its 2D picture: lies flat (identical to the 2D board from above) and stands up when s→1 */
function makePiece(sq,p){
  const T=W3.T;const grp=new T.Group();grp.rotation.order='YXZ';
  const mat=new T.MeshBasicMaterial({map:W3.ptex[p.color+p.type],transparent:true,alphaTest:.02,side:T.DoubleSide});
  const pl=new T.Mesh(W3.pgeo,mat);grp.add(pl);
  W3.scene.add(grp);
  const o={sq,p,grp,pl,mat,x:0,z:0,lift:0,spin:0,fall:0,alpha:1,tint:1,own:false,scale:1};const w=sqW(sq);o.x=w.x;o.z=w.z;return o;
}
function disposePiece(o){W3.scene.remove(o.grp);o.mat.dispose()}

/* per-frame: camera, pieces, weather */
function frame(dt){
  const T=W3.T,C=W3.C,cam=W3.cam;
  W3.flash=Math.max(0,W3.flash-dt*2.2);
  const lv=(1-.13*W3.roomA)*W3.lvl+W3.flash*.9;
  W3.top.material.color.setScalar(Math.min(1.6,lv));
  W3.amb.intensity=.55*W3.lvl+W3.flash*2.5;W3.lamp.intensity=1.3*W3.lamp.userData.on;
  W3.sky.material.color.setScalar(1+W3.flash*3).multiply(W3.skyTint);
  for(const k in W3.pcs){const o=W3.pcs[k];updPiece(o,lv)}
  for(const o of W3.extra)updPiece(o,lv);
  for(const c of W3.clouds){c.position.x+=dt*3;if(c.position.x>150)c.position.x=-150}
  /* rain */
  const pa=W3.rain.geometry.attributes.position,a=pa.array;const sp=W3.rainSpeed*dt;
  for(let i=0;i<a.length;i+=6){a[i+1]-=sp;a[i+4]-=sp;a[i]-=sp*.12;a[i+3]-=sp*.12;if(a[i+1]<-5){const x=-35+Math.random()*70,y=24+Math.random()*6,z=a[i+2];a[i]=x;a[i+1]=y;a[i+3]=x-.15;a[i+4]=y-W3.rainLen}}
  pa.needsUpdate=true;
  /* camera */
  const sh=W3.shake;const jx=(Math.random()-.5)*sh,jy=(Math.random()-.5)*sh;
  cam.position.set(C.p.x+jx,C.p.y+jy,C.p.z);cam.up.copy(C.u).normalize();cam.lookAt(C.t.x+jx*.5,C.t.y+jy*.5,C.t.z);
  const Wd=W3.W,Hd=W3.H;if(C.k>.0005)cam.setViewOffset(Wd,Hd,(Wd/2-W3.cx)*C.k,(Hd/2-W3.cy)*C.k,Wd,Hd);else cam.clearViewOffset();
  cam.updateProjectionMatrix();
}
function updPiece(o,lv){
  const s=o.own?o.s??W3.stand:W3.stand;
  const flat=Math.max(1-s,o.fall);
  o.grp.position.set(o.x,.012+o.lift,o.z+.5*(1-s)*o.scale);
  o.grp.rotation.y=o.spin;o.grp.rotation.x=-Math.PI/2*flat;
  o.grp.scale.setScalar(o.scale);
  o.pl.position.y=(.5-.1*s);
  o.mat.color.setScalar(Math.min(1.6,lv*o.tint));o.mat.opacity=o.alpha;
}

/* camera shots */
function shot(n){const V=(x,y,z)=>new W3.T.Vector3(x,y,z);
  if(n==='top')return{p:V(0,W3.d,0),t:V(0,0,0),u:V(0,0,-1),k:1};
  if(n==='board')return{p:V(0,7.2,10.2),t:V(0,-.3,.3),u:V(0,1,0),k:0};
  if(n==='window')return{p:V(0,3.6,7),t:V(0,4.6,-9),u:V(0,1,0),k:0};
  if(n==='out')return{p:V(0,4.6,-6.5),t:V(0,6.5,-40),u:V(0,1,0),k:0};
  if(n==='low')return{p:V(-5.5,2.6,6),t:V(0,.2,-.5),u:V(0,1,0),k:0};
}
function cloneShot(s){return{p:s.p.clone(),t:s.t.clone(),u:s.u.clone(),k:s.k}}
function camTo(n,ms,ease=easeIO){const a=cloneShot(W3.C),b=typeof n==='string'?shot(n):n;return tween(ms,e=>{W3.C.p.lerpVectors(a.p,b.p,e);W3.C.t.lerpVectors(a.t,b.t,e);W3.C.u.lerpVectors(a.u,b.u,e);W3.C.k=lerp(a.k,b.k,e)},ease)}

/* overlay: letterbox bars, caption, skip */
function ui3(){
  if(W3.ui)return W3.ui;
  const d=document.createElement('div');d.id='stormUi';d.innerHTML=`<div class="lb t"></div><div class="lb b"></div><div class="cap"><div class="ci"></div><div class="cn"></div><div class="cd"></div></div><button class="skip">Пропустити ⏭</button><div class="bo"></div>`;
  document.body.appendChild(d);d.querySelector('.skip').onclick=()=>{W3.speed=5};W3.ui=d;return d;
}
function caption(ev){const u=ui3();u.querySelector('.ci').textContent=ev.i;u.querySelector('.cn').textContent=ev.n.toUpperCase();u.querySelector('.cd').textContent=ev.d||'';u.classList.add('capOn')}

/* ---------- generic board consequences ---------- */
function liftArc(o,to,ms,h=1.3,spins=1){const w=sqW(to),x0=o.x,z0=o.z,s0=o.spin;return tween(ms,e=>{o.x=lerp(x0,w.x,e);o.z=lerp(z0,w.z,e);o.lift=Math.sin(e*Math.PI)*h;o.spin=s0+e*Math.PI*2*spins},easeIO)}
async function applyChanges(res,how0){
  const jobs=[];const P2={...W3.pcs};
  for(const c of res.ch){if(c.t==='move')delete P2[c.from];if(c.t==='kill')delete P2[c.sq]}
  for(const c of res.ch)if(c.t==='move'&&W3.pcs[c.from]){P2[c.to]=W3.pcs[c.from];W3.pcs[c.from].sq=c.to}
  res.ch.forEach((c,i)=>{
    const how=c.how||how0;
    if(c.t==='move'){const o=W3.pcs[c.from];if(!o)return;
      jobs.push((async()=>{await wait(i*60);if(how==='hop')await liftArc(o,c.to,520,.6,0);else await liftArc(o,c.to,900,1.6,1)})())}
    if(c.t==='kill'){const o=W3.pcs[c.sq];if(!o)return;
      jobs.push((async()=>{await wait(i*80);
        if(how==='burn'){await tween(400,e=>{o.tint=lerp(1,.12,e)});await tween(600,e=>{o.fall=e;o.alpha=1-e*.9})}
        else if(how==='zap'){const s0=o.spin;await tween(1300,e=>{o.lift=e*7;o.spin=s0+e*9;o.alpha=1-Math.max(0,e-.6)/.4;o.tint=1+e*.6},easeIO)}
        else if(how==='smash'){const ang=Math.atan2(o.z,o.x)+(Math.random()-.5);const x0=o.x,z0=o.z;await tween(900,e=>{o.x=x0+Math.cos(ang)*e*7;o.z=z0+Math.sin(ang)*e*7;o.lift=Math.sin(e*Math.PI)*3;o.spin=e*14;o.alpha=1-e;o.tint=lerp(1,.25,e)},easeO)}
        else{const x0=o.x,z0=o.z;await tween(1200,e=>{o.x=lerp(x0,(Math.random()-.5)+x0*.3,e);o.z=lerp(z0,-14,e);o.lift=e*7;o.spin=e*16;o.alpha=1-Math.max(0,e-.5)*2},easeIO)}
        disposePiece(o)})())}
  });
  W3.pcs=P2;
  await Promise.all(jobs);
}
function addPieceDrop(sq,p,from='sky'){const o=makePiece(sq,p);o.own=true;o.s=1;o.alpha=0;W3.pcs[sq]=o;return o}

/* ---------- weather effects (outside the window + on the board) ---------- */
function particles(n,col,size,opa=.9){const T=W3.T;const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(n*3),3));const m=new T.PointsMaterial({color:col,size,transparent:true,opacity:opa,depthWrite:false,map:W3.dot||(W3.dot=blobTex()),blending:T.NormalBlending});const p=new T.Points(g,m);W3.scene.add(p);return p}
function breakGlass(){
  if(!W3.glass.visible)return;W3.glass.visible=false;SFX.glass();const T=W3.T;const sh=[];
  for(let i=0;i<26;i++){const m=new T.Mesh(new T.CircleGeometry(.25+Math.random()*.35,3),new T.MeshBasicMaterial({color:0xcfe3ff,transparent:true,opacity:.55,side:T.DoubleSide,depthWrite:false}));m.position.set(-4.5+Math.random()*9,1.5+Math.random()*6,-9);W3.scene.add(m);sh.push({m,v:new T.Vector3((Math.random()-.5)*4,Math.random()*3,4+Math.random()*7),r:new T.Vector3(Math.random()*9,Math.random()*9,0)})}
  const stop=every((n,dt)=>{for(const s of sh){s.v.y-=12*dt;s.m.position.addScaledVector(s.v,dt);s.m.rotation.x+=s.r.x*dt;s.m.rotation.y+=s.r.y*dt;if(s.m.position.y<-.3&&s.m.position.z>-6&&s.m.position.z<6&&Math.abs(s.m.position.x)<9){s.m.position.y=-.3;s.v.set(0,0,0);s.r.set(0,0,0)}}});
  W3.cleanup.push(()=>{stop();sh.forEach(s=>{W3.scene.remove(s.m);s.m.geometry.dispose();s.m.material.dispose()})});
}
function boltMesh(a,b,w=.12,col=0xeef3ff){const T=W3.T;const pts=[];const n=12;for(let i=0;i<=n;i++){const k=i/n;const p=new T.Vector3().lerpVectors(a,b,k);if(i&&i<n){p.x+=(Math.random()-.5)*1.6*Math.min(1,a.distanceTo(b)/10);p.z+=(Math.random()-.5)*.8}pts.push(p)}
  const m=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts,false,'catmullrom',0),40,w,5),new T.MeshBasicMaterial({color:col,transparent:true,opacity:1}));W3.scene.add(m);return m}
async function zap(a,b,w){const m=boltMesh(a,b,w);W3.flash=1;SFX.thunder();await tween(380,e=>{m.material.opacity=1-e;m.visible=Math.random()>.25||e>.6});W3.scene.remove(m);m.geometry.dispose()}

function makeBird(){const T=W3.T;const g=new T.Group();const mat=new T.MeshLambertMaterial({color:0x111114});
  const body=new T.Mesh(new T.SphereGeometry(.45,10,8),mat);body.scale.set(1,.7,1.8);g.add(body);
  const head=new T.Mesh(new T.SphereGeometry(.3,10,8),mat);head.position.set(0,.25,-.85);g.add(head);
  const beak=new T.Mesh(new T.ConeGeometry(.1,.4,6),new T.MeshLambertMaterial({color:0x444036}));beak.rotation.x=-Math.PI/2;beak.position.set(0,.2,-1.25);g.add(beak);
  const eye=new T.Mesh(new T.SphereGeometry(.05,6,6),new T.MeshBasicMaterial({color:0xffe08a}));eye.position.set(.18,.32,-1);g.add(eye);const eye2=eye.clone();eye2.position.x=-.18;g.add(eye2);
  const wg=new T.BufferGeometry();wg.setAttribute('position',new T.Float32BufferAttribute([0,0,-.5,0,0,.6,1.9,0,.25],3));wg.computeVertexNormals();
  const wm=new T.MeshLambertMaterial({color:0x18181c,side:T.DoubleSide});const wl=new T.Mesh(wg,wm),wr=new T.Mesh(wg,wm);wr.scale.x=-1;g.add(wl);g.add(wr);
  const tail=new T.Mesh(new T.ConeGeometry(.3,.9,4),mat);tail.rotation.x=Math.PI/2;tail.position.z=.95;tail.scale.y=1;g.add(tail);
  g.userData.flap=every((n)=>{const a=Math.sin(n/70)*.9;wl.rotation.z=a;wr.rotation.z=-a});W3.scene.add(g);return g}
function birdFly(b,to,ms,lookAhead=true){const a=b.position.clone();return tween(ms,e=>{b.position.lerpVectors(a,to,e);b.position.y+=Math.sin(e*Math.PI)*1.2;if(lookAhead){const d=new W3.T.Vector3().subVectors(to,a);b.rotation.y=Math.atan2(-d.x,-d.z)}})}

function makeUfo(){const T=W3.T;const g=new T.Group();
  const hull=new T.Mesh(new T.SphereGeometry(2.4,28,12),new T.MeshLambertMaterial({color:0x9aa3ad,emissive:0x1a2230}));hull.scale.y=.28;g.add(hull);
  const dome=new T.Mesh(new T.SphereGeometry(1,20,10,0,Math.PI*2,0,Math.PI/2),new T.MeshBasicMaterial({color:0x8ff6d0,transparent:true,opacity:.75}));dome.position.y=.4;g.add(dome);
  const lights=[];for(let i=0;i<10;i++){const l=new T.Mesh(new T.SphereGeometry(.13,6,6),new T.MeshBasicMaterial({color:0xffee66}));const a=i/10*Math.PI*2;l.position.set(Math.cos(a)*2.2,-.05,Math.sin(a)*2.2);g.add(l);lights.push(l)}
  g.userData.spin=every(n=>{g.rotation.y=n/600;lights.forEach((l,i)=>l.material.color.setHex((Math.floor(n/150)+i)%3?0xffee66:0xff4477))});W3.scene.add(g);return g}
function beamTo(from,to,col=0x8ff6d0){const T=W3.T;const len=from.distanceTo(to);const geo=new T.CylinderGeometry(.35,1.1,len,20,1,true);geo.translate(0,-len/2,0);
  const m=new T.Mesh(geo,new T.MeshBasicMaterial({color:col,transparent:true,opacity:0,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending}));m.position.copy(from);
  const dir=new T.Vector3().subVectors(to,from).normalize();m.quaternion.setFromUnitVectors(new T.Vector3(0,-1,0),dir);W3.scene.add(m);return m}

const FX={
  async tornado(X){
    const T=W3.T;SFX.wind(5);W3.rainSpeed=60;
    const N=PQ(1600);const P=particles(N,0xa9a49a,LOW?3.6:2.6,.6);const seed=[];for(let i=0;i<N;i++)seed.push({h:Math.random(),a:Math.random()*6.28,s:.8+Math.random()*1.5,j:Math.random()});
    const debris=[];for(let i=0;i<14;i++){const m=new T.Mesh(new T.BoxGeometry(.6,.3,.9),new T.MeshLambertMaterial({color:[0x5b4a3a,0x7d6a55,0x3c3f44][i%3]}));W3.scene.add(m);debris.push({m,a:Math.random()*6.28,h:Math.random(),s:1+Math.random()})}
    const pos=new T.Vector3(-16,-5,-46);let t=0;
    const stop=every((n,dt)=>{t+=dt;const a=P.geometry.attributes.position.array;
      for(let i=0;i<N;i++){const s=seed[i];s.a+=dt*s.s*(3+(1-s.h)*3);const y=s.h*26;const r=.6+Math.pow(s.h,1.6)*9+s.j*.8;a[i*3]=pos.x+Math.cos(s.a)*r+Math.sin(t*2+s.h*5)*1.2*s.h;a[i*3+1]=pos.y+y;a[i*3+2]=pos.z+Math.sin(s.a)*r}
      P.geometry.attributes.position.needsUpdate=true;
      for(const d of debris){d.a+=dt*d.s*4;const r=3+d.h*7;d.m.position.set(pos.x+Math.cos(d.a)*r,pos.y+2+d.h*18,pos.z+Math.sin(d.a)*r);d.m.rotation.x+=dt*5;d.m.rotation.z+=dt*3}
      W3.curt.forEach((c,i)=>{c.rotation.y=Math.sin(n/120+i)*.25*W3.wind;c.position.z=-8.4+W3.wind*.8})});
    W3.wind=.3;W3.cleanup.push(()=>{stop();W3.scene.remove(P);P.geometry.dispose();debris.forEach(d=>W3.scene.remove(d.m));W3.wind=0});
    await camTo('out',900);
    await tween(2600,e=>{pos.set(lerp(-16,4,e),-5,lerp(-46,-24,e));W3.shake=e*.12;W3.wind=.3+e*.7},easeIO);
    breakGlass();W3.shake=.25;await camTo('board',900);
  },
  async lightning(X){
    await camTo('out',800);const V=(x,y,z)=>new W3.T.Vector3(x,y,z);
    await zap(V(-20,45,-90),V(-14,-5,-70),.5);await wait(350);await zap(V(15,45,-80),V(9,-5,-50),.45);await wait(300);
    await camTo('board',900);
    const k=X.res.ch;for(const c of k){const w=sqW(c.sq);await zap(V(w.x*.4,16,-7),V(w.x,.1,w.z),.09);}
  },
  async crow(X){
    SFX.caw();const b=makeBird();b.position.set(-30,12,-60);W3.cleanup.push(()=>{W3.upd.delete(b.userData.flap);W3.scene.remove(b)});
    await camTo('window',800);await birdFly(b,new W3.T.Vector3(0,4.2,-8.6),1800);SFX.caw();await wait(500);
    const c=X.res.ch[0];const o=W3.pcs[c.from];if(!o)return;const wf=sqW(c.from),wt=sqW(c.to);
    camTo('board',1100);await birdFly(b,new W3.T.Vector3(wf.x,1.3,wf.z),1200);
    o.own=true;o.s=1;const grab=every(()=>{o.x=b.position.x;o.z=b.position.z;o.lift=Math.max(0,b.position.y-1.4);o.spin+=.05});
    await birdFly(b,new W3.T.Vector3(wf.x*.3+wt.x*.7,4,(wf.z+wt.z)/2-1),900);await birdFly(b,new W3.T.Vector3(wt.x,2.6,wt.z),700);
    grab();SFX.caw();const l0=o.lift;await tween(380,e=>{o.x=wt.x;o.z=wt.z;o.lift=l0*(1-e)},k=>k*k);o.lift=0;o.own=false;
    delete W3.pcs[c.from];W3.pcs[c.to]=o;o.sq=c.to;
    birdFly(b,new W3.T.Vector3(0,6,-30),1600);await wait(600);
  },
  async quake(X){
    await camTo('low',900);SFX.rumble(3.4);
    const cup=W3.cup;await tween(1300,e=>{W3.shake=e*.35;cup.rotation.z=e>.7?(e-.7)/.3*1.45:Math.sin(e*60)*.05;cup.position.x=6+(e>.7?(e-.7)/.3*.6:0)});
    await camTo('board',700);W3.shake=.22;
    await applyChanges(X.res,'hop');await tween(600,e=>{W3.shake=.22*(1-e)});
  },
  async frost(X){
    W3.rainSpeed=5;W3.rainLen=.15;W3.rain.material.color.setHex(0xffffff);
    await camTo('window',900);SFX.freeze();W3.frost.material.userData.base=.9;await tween(1600,e=>{W3.frost.material.opacity=e*.9});
    await camTo('board',900);const T=W3.T;
    for(const sq of X.res.freeze){const w=sqW(sq);const m=new T.Mesh(new T.BoxGeometry(.95,1.1,.95),new T.MeshLambertMaterial({color:0xbfe8ff,transparent:true,opacity:.55,emissive:0x2a5a7a}));m.position.set(w.x,.55,w.z);m.scale.setScalar(.01);W3.scene.add(m);W3.cleanup.push(()=>W3.scene.remove(m));W3.ice.push(m);
      const o=W3.pcs[sq];SFX.freeze();await tween(600,e=>{m.scale.setScalar(e);if(o)o.tint=lerp(1,.75,e)},easeO)}
    await wait(500);
  },
  async ufo(X){
    const u=makeUfo();u.position.set(30,30,-70);W3.cleanup.push(()=>{W3.upd.delete(u.userData.spin);W3.scene.remove(u)});SFX.ufo();
    await camTo('window',900);await tween(2200,e=>{u.position.set(lerp(30,0,e),lerp(30,7.5,e),lerp(-70,-14,e))},easeO);
    await camTo('board',900);const c=X.res.ch[0];const w=sqW(c.sq);const bm=beamTo(u.position.clone().add(new W3.T.Vector3(0,-.4,0)),new W3.T.Vector3(w.x,0,w.z));W3.cleanup.push(()=>W3.scene.remove(bm));
    SFX.ufo();await tween(500,e=>{bm.material.opacity=e*.45});await applyChanges(X.res);await tween(400,e=>{bm.material.opacity=.45*(1-e)});
    tween(1400,e=>{u.position.y=7.5+e*30},k=>k*k);await wait(400);
  },
  async ufoBack(X){
    const u=makeUfo();u.position.set(0,40,-20);W3.cleanup.push(()=>{W3.upd.delete(u.userData.spin);W3.scene.remove(u)});SFX.ufo();
    await camTo('window',800);await tween(1500,e=>{u.position.set(0,lerp(40,7.5,e),lerp(-20,-14,e))},easeO);
    await camTo('board',900);const c=X.res.ch[0];const w=sqW(c.sq);const bm=beamTo(u.position.clone(),new W3.T.Vector3(w.x,0,w.z));W3.cleanup.push(()=>W3.scene.remove(bm));
    await tween(500,e=>{bm.material.opacity=e*.45});
    const o=addPieceDrop(c.sq,c.p);o.lift=6;SFX.ufo();await tween(1400,e=>{o.lift=6*(1-e);o.alpha=Math.min(1,e*2);o.spin=(1-e)*10},easeO);o.own=false;
    await tween(400,e=>{bm.material.opacity=.45*(1-e)});tween(1400,e=>{u.position.y=7.5+e*30},k=>k*k);await wait(400);
  },
  async meteor(X){
    const T=W3.T;await camTo('window',900);
    await tween(1200,e=>W3.skyTint.setRGB(lerp(1,2.4,e),lerp(1,.8,e),lerp(1,.7,e)));
    const rock=new T.Mesh(new T.IcosahedronGeometry(.9,1),new T.MeshBasicMaterial({color:0xffb347}));W3.scene.add(rock);
    const tail=particles(300,0xff7b2e,1.2,.9);const tr=[];W3.cleanup.push(()=>{W3.scene.remove(rock);W3.scene.remove(tail)});
    const blk=X.res.block.map(sqW);const cx=blk.reduce((a,b)=>a+b.x,0)/4,cz=blk.reduce((a,b)=>a+b.z,0)/4;
    const A=new T.Vector3(-60,60,-140),B=new T.Vector3(0,5,-9),Cc=new T.Vector3(cx,.2,cz);
    noise(3,{type:'bandpass',f:200,f2:1400,g:.5,att:2.5});
    const stepTail=()=>{tr.unshift(rock.position.clone());tr.length=Math.min(tr.length,300);const a=tail.geometry.attributes.position.array;for(let i=0;i<300;i++){const p=tr[Math.min(i,tr.length-1)];a[i*3]=p.x+(Math.random()-.5)*.6;a[i*3+1]=p.y+(Math.random()-.5)*.6;a[i*3+2]=p.z+(Math.random()-.5)*.6}tail.geometry.attributes.position.needsUpdate=true};
    const stT=every(stepTail);W3.cleanup.push(stT);
    await tween(2200,e=>{rock.position.lerpVectors(A,B,e);rock.rotation.x+=.1},k=>k*k);
    breakGlass();camTo('board',500);await tween(500,e=>{rock.position.lerpVectors(B,Cc,e)},k=>k*k);
    rock.visible=false;SFX.boom();W3.flash=1.3;W3.shake=.6;
    const EN=PQ(500);const ex=particles(EN,0xffa040,.6,1);const v=[];for(let i=0;i<EN;i++)v.push(new T.Vector3((Math.random()-.5)*14,Math.random()*12,(Math.random()-.5)*14));const ea=ex.geometry.attributes.position.array;for(let i=0;i<EN;i++){ea[i*3]=cx;ea[i*3+1]=.3;ea[i*3+2]=cz}
    const stE=every((n,dt)=>{for(let i=0;i<EN;i++){v[i].y-=14*dt;ea[i*3]+=v[i].x*dt;ea[i*3+1]=Math.max(.05,ea[i*3+1]+v[i].y*dt);ea[i*3+2]+=v[i].z*dt}ex.geometry.attributes.position.needsUpdate=true;ex.material.opacity=Math.max(0,ex.material.opacity-dt*.5)});W3.cleanup.push(()=>{stE();W3.scene.remove(ex)});
    const cr=new T.Mesh(new T.CircleGeometry(1.5,24),new T.MeshBasicMaterial({color:0x1a0f08,transparent:true,opacity:.85,depthWrite:false}));cr.rotation.x=-Math.PI/2;cr.position.set(cx,.008,cz);W3.scene.add(cr);W3.crater=cr;W3.cleanup.push(()=>W3.scene.remove(cr));
    await applyChanges(X.res,'smash');await tween(700,e=>{W3.shake=.6*(1-e)});
  },
};

/* the whole cutscene. Returns after the 3D board is back exactly where the 2D board is. */
async function play3D(evk,X){
  await init3D();const T=W3.T;
  const rc=$('#board').getBoundingClientRect();
  if(!innerWidth||!innerHeight||rc.width<40)throw new Error('board not visible');W3.W=innerWidth;W3.H=innerHeight;W3.cx=rc.left+rc.width/2;W3.cy=rc.top+rc.height/2;
  W3.R.setSize(W3.W,W3.H,false);W3.cv.style.width=W3.W+'px';W3.cv.style.height=W3.H+'px';W3.cam.aspect=W3.W/W3.H;W3.cam.fov=35;W3.cam.updateProjectionMatrix();
  W3.d=8*W3.H/(rc.width*2*Math.tan(35*Math.PI/360));
  W3.flip=X.flip;W3.base=X.speed||1;W3.speed=W3.base;W3.cleanup=[];W3.onReturn=[];W3.extra=[];W3.ice=[];W3.flash=0;W3.shake=0;W3.lvl=1;W3.wind=0;W3.lamp.userData.on=1;W3.skyTint=new T.Color(1,1,1);
  W3.rainSpeed=38;W3.rainLen=1.1;W3.rain.material.color.setHex(0x9fb3d6);W3.rain.visible=true;W3.glass.visible=true;W3.frost.material.userData.base=0;W3.frost.material.opacity=0;
  W3.cup.rotation.set(0,0,0);W3.cup.position.set(6,-.3,2.2);W3.curt.forEach(c=>{c.rotation.set(0,0,0);c.position.z=-8.4});
  for(const k in W3.pcs)disposePiece(W3.pcs[k]);W3.pcs={};
  for(const[sq,p]of Object.entries(X.map0))W3.pcs[sq]=makePiece(sq,p);
  drawBoard({last:X.last});W3.C=cloneShot(shot('top'));W3.stand=0;setRoomAlpha(0);
  const u=ui3();u.classList.remove('capOn');u.querySelector('.bo').style.opacity=0;u.classList.toggle('mini',W3.base>1);
  W3.on=true;W3.cv.style.display='block';u.style.display='block';
  /* one frame identical to the 2D board, then hide the DOM board under it */
  await wait(30);X.hide2D(true);
  u.classList.add('on');
  /* lift off */
  W3.speed=W3.base;
  await Promise.all([camTo('board',1500),tween(900,e=>setRoomAlpha(e)),(async()=>{await wait(350);await tween(900,e=>W3.stand=e,easeO)})()]);
  caption(X.cap||EVENTS[evk]);
  const needCh=['crow','ufo','ufoBack','meteor'];
  const generic=async()=>{await camTo('window',900);if(evk==='lightning'||evk==='meteor')SFX.thunder();else if(evk==='crow')SFX.caw();else if(evk.startsWith('ufo'))SFX.ufo();else SFX.wind(2.5);await wait(1400);await camTo('board',900)};
  await ((X.res.miss&&needCh.includes(evk))||!FX[evk]?generic:FX[evk])(X);
  /* generic consequences for events whose FX did not move the pieces themselves */
  if(X.res&&!['crow','quake','ufo','ufoBack','meteor'].includes(evk))await applyChanges(X.res,evk==='tornado'?'fly':null);
  if(evk==='tornado'){await tween(700,e=>{W3.shake=.25*(1-e)})}
  if(X.res&&X.res.miss){await wait(400)}
  await wait(700);
  u.classList.remove('capOn');
  /* sync the 3D pieces with the final position (safety) and go back */
  const fin=mapOf(new Chess(X.res?X.res.fen:X.fen));
  for(const k in W3.pcs){const o=W3.pcs[k];const p=fin[k];if(!p||p.type!==o.p.type||p.color!==o.p.color){disposePiece(o);delete W3.pcs[k]}}
  for(const[sq,p]of Object.entries(fin))if(!W3.pcs[sq])W3.pcs[sq]=makePiece(sq,p);
  for(const k in W3.pcs){const o=W3.pcs[k];const w=sqW(k);o.own=false;o.lift=0;o.fall=0;o.alpha=1;o.x=w.x;o.z=w.z}
  const spins=Object.values(W3.pcs).map(o=>[o,o.spin%(Math.PI*2),o.tint]);
  drawBoard({last:null});W3.scene.fog=null;
  W3.speed=Math.min(W3.speed,Math.max(2,W3.base));
  const crater=W3.crater;W3.crater=null;
  await Promise.all([
    camTo('top',1500),
    tween(1300,e=>{W3.stand=1-e;W3.onReturn.forEach(f=>f(e));spins.forEach(([o,s,t])=>{o.spin=s*(1-e);o.tint=lerp(t,1,e)});W3.ice.forEach(m=>m.material.opacity=.55*(1-e));if(crater)crater.material.opacity=.85*(1-e);W3.shake*=.9},easeIO),
    (async()=>{await wait(700);await tween(800,e=>setRoomAlpha(1-e))})()
  ]);
  W3.shake=0;W3.flash=0;
  await wait(40);
  if(X.before2D)X.before2D();
  X.hide2D(false);await wait(30);
  W3.on=false;W3.cv.style.display='none';u.classList.remove('on');u.style.display='none';
  W3.cleanup.forEach(f=>{try{f()}catch(e){}});W3.cleanup=[];W3.upd.clear();
  for(const k in W3.pcs)disposePiece(W3.pcs[k]);W3.pcs={};
}
/* fallback when WebGL / three.js is unavailable */
async function play2D(evk,X){
  const u=ui3();u.style.display='block';u.classList.add('on');caption(X.cap||EVENTS[evk]);
  const b=document.querySelector('#board');b.classList.add('wxShake');
  if(evk==='lightning'||evk==='meteor')SFX.thunder();else if(evk==='tornado')SFX.wind(3);else if(evk==='crow')SFX.caw();else if(evk.startsWith('ufo'))SFX.ufo();else if(evk==='quake')SFX.rumble();else if(evk==='frost')SFX.freeze();
  await sleep(X.speed>1?900:2200);b.classList.remove('wxShake');u.classList.remove('capOn','on');u.style.display='none';
}

/* ================= MINI WEATHER (2D, about one second, right on the normal board) ================= */
async function playMini(k,X){
  const B=$('#board'),br=B.getBoundingClientRect(),sz=br.width/8;const ev=EVENTS[k];const res=X.res||{ch:[]};
  const lay=document.createElement('div');lay.className='wxMini';B.appendChild(lay);
  const sqEl=sq=>{for(let i=0;i<64;i++)if(board.idxToSq(i)===sq)return board.sqs[i];return null};
  const pos=sq=>{const r=sqEl(sq).getBoundingClientRect();return{x:r.left-br.left,y:r.top-br.top}};
  /* everything is drawn 2.6× slower than the first version (1 s was too fast to understand) */
  const MT=2.4;
  const done=[];const A=(e,kf,o)=>{const a=e.animate(kf,{fill:'both',easing:'ease-in-out',...o,duration:(o&&o.duration||0)*MT,delay:(o&&o.delay||0)*MT});done.push(a.finished.catch(()=>{}));return a};
  const el=(cls,html,css)=>{const d=document.createElement('div');d.className=cls;if(html!=null)d.innerHTML=html;if(css)d.style.cssText=css;lay.appendChild(d);return d};
  const emo=(ch,size,x,y)=>el('wxFx',ch,`left:${x}px;top:${y}px;font-size:${size}px;line-height:1;transform-origin:center`);
  /* a copy of the piece that can fly around; the real one is hidden until the new position is drawn */
  const clone=(sq,p)=>{const s=sqEl(sq);let src=null;if(s){const im=s.querySelector('img.pc');if(im){im.style.visibility='hidden';src=im.src}}
    if(p)src=PIC(p.color,p.type);if(!src)return null;const c=document.createElement('img');c.src=src;c.className='wxMp';const q=pos(sq);c.style.cssText=`left:${q.x}px;top:${q.y}px;width:${sz}px;height:${sz}px`;lay.appendChild(c);return c};
  /* name + what is happening, readable for the whole animation */
  /* no words on the board: the coach panel explains what happened right after */
  /* cinematic intro: dark edges, a slanted title band, and particles that set the mood */
  {const K={lay,A,el,sz,W:br.width,B};const EVC={tornado:'#90A4AE',lightning:'#FFD54F',crow:'#546E7A',quake:'#A1887F',frost:'#81D4FA',ufo:'#69F0AE',ufoBack:'#69F0AE',meteor:'#FF7043'};
   const AMB={tornado:'leaves',lightning:'rain',crow:'feathers',quake:'dust',frost:'snow',ufo:'stars',ufoBack:'stars',meteor:'embers'};
   fxVignette(K,1700,.75);
   fxBanner(K,{icon:ev.i,title:'',col:EVC[k]||'#90A4AE',dur:460});MUS.riser(.9);MUS.drum(.95,.7);
   if(AMB[k])fxAmbient(K,AMB[k],1500,100);
   }
  await sleep(420*MT);
  const flash=(col,op,d,delay=0)=>{const f=el('wxFx','',`inset:0;background:${col}`);A(f,[{opacity:0},{opacity:op,offset:.15},{opacity:0}],{duration:d,delay})};
  const shake=(amp,d,delay=0)=>A(B,[0,1,2,3,4,5,6,7,8].map(i=>({transform:i===8?'none':`translate(${(Math.random()-.5)*amp}px,${(Math.random()-.5)*amp}px) rotate(${(Math.random()-.5)*amp*.15}deg)`})),{duration:d,delay,easing:'linear',fill:'none'});
  /* how the pieces change (second half of the second) */
  const pieces=(delay=450,dur=550)=>{for(const c of res.ch){
    if(c.t==='move'&&c.how!=='crow'&&c.how!=='blink'){const m=clone(c.from);if(!m)continue;const a=pos(c.from),b=pos(c.to);const dx=b.x-a.x,dy=b.y-a.y;const h=c.how==='hop'?sz*.35:sz*.9;
      A(m,[{transform:'translate(0,0) scale(1) rotate(0)'},{transform:`translate(${dx*.5}px,${dy*.5-h}px) scale(1.25) rotate(${c.how==='hop'?0:200}deg)`},{transform:`translate(${dx}px,${dy}px) scale(1) rotate(${c.how==='hop'?0:360}deg)`}],{duration:dur,delay})}
    if(c.t==='kill'){const m=clone(c.sq);if(!m)continue;
      if(c.how==='burn')A(m,[{filter:'brightness(1)',transform:'scale(1)',opacity:1},{filter:'brightness(0)',transform:'scale(1.1)',opacity:1,offset:.4},{filter:'brightness(0)',transform:'scale(.2) rotate(40deg)',opacity:0}],{duration:dur,delay});
      else if(c.how==='zap')A(m,[{transform:'translateY(0) rotate(0)',opacity:1},{transform:`translateY(${-sz*3}px) rotate(540deg)`,opacity:0}],{duration:dur,delay,easing:'ease-in'});
      else if(c.how==='smash'){const ang=Math.random()*Math.PI*2;A(m,[{transform:'translate(0,0) rotate(0)',opacity:1},{transform:`translate(${Math.cos(ang)*sz*3}px,${Math.sin(ang)*sz*3}px) rotate(${(Math.random()-.5)*900}deg) scale(.4)`,opacity:0}],{duration:dur,delay,easing:'ease-out'})}
      else A(m,[{transform:'translate(0,0) rotate(0)',opacity:1},{transform:`translate(${sz*4}px,${-sz*5}px) rotate(720deg) scale(.5)`,opacity:0}],{duration:dur,delay,easing:'ease-in'})}
    if(c.t==='add'){const m=clone(c.sq,c.p);if(!m)continue;m.style.opacity=0;A(m,[{transform:`translateY(${-sz*3}px) rotate(-360deg)`,opacity:0},{transform:'translateY(0) rotate(0)',opacity:1}],{duration:dur,delay,easing:'cubic-bezier(.3,1.4,.5,1)'})}
  }};
  const W=br.width,mid=W/2;
  if(k==='tornado'){SFX.wind(3.2);const t=emo('🌪',sz*2.6,-sz*3,mid-sz*1.3);A(t,[{transform:'translateX(0) rotate(0)'},{transform:`translateX(${W+sz*4}px) rotate(1080deg)`}],{duration:1050,easing:'ease-in-out'});
    A(B,[{transform:'rotate(0)'},{transform:'rotate(-2.5deg)',offset:.35},{transform:'rotate(2deg)',offset:.65},{transform:'rotate(0)'}],{duration:1000,fill:'none'});pieces(300,650)}
  else if(k==='lightning'){SFX.thunder();flash('#fff',.85,350);
    res.ch.forEach((c,i)=>{const q=pos(c.sq);const bolt=el('wxFx',`<svg viewBox="0 0 40 160" width="${sz*.7}" height="${q.y+sz}"><polyline points="22,0 12,60 26,62 8,160 30,78 16,76 28,0" fill="#fff9c4" stroke="#ffd54a" stroke-width="3"/></svg>`,`left:${q.x+sz*.15}px;top:0;filter:drop-shadow(0 0 8px #fff)`);
      A(bolt,[{opacity:0},{opacity:1,offset:.1},{opacity:1,offset:.3},{opacity:0}],{duration:600,delay:i*150})});pieces(250,600)}
  else if(k==='crow'){SFX.caw();const c=res.ch[0];
    if(c){const a=pos(c.from),b=pos(c.to);const bird=emo('🐦‍⬛',sz*.9,-sz,-sz);const m=clone(c.from);
      A(bird,[{transform:'translate(0,0)'},{transform:`translate(${a.x+sz*1.05}px,${a.y+sz*.6}px)`,offset:.35},{transform:`translate(${b.x+sz*1.05}px,${b.y+sz*.6}px)`,offset:.75},{transform:`translate(${W+sz*2}px,${-sz*2}px)`}],{duration:1100,easing:'linear'});
      if(m)A(m,[{transform:'translate(0,0)'},{transform:'translate(0,0)',offset:.35},{transform:`translate(${(b.x-a.x)*.5}px,${(b.y-a.y)*.5-sz*.8}px) rotate(-20deg)`,offset:.55},{transform:`translate(${b.x-a.x}px,${b.y-a.y}px)`,offset:.75},{transform:`translate(${b.x-a.x}px,${b.y-a.y}px)`}],{duration:1100,easing:'linear'})}
    else{const bird=emo('🐦‍⬛',sz*.9,-sz,mid);A(bird,[{transform:'translate(0,0)'},{transform:`translate(${W+sz*2}px,${-sz*3}px)`}],{duration:1000})}}
  else if(k==='quake'){SFX.rumble(3);shake(sz*.35,900);
    if(res.rank!=null){const y=pos(sqN(0,res.rank)).y;const crack=el('wxFx','',`left:0;right:0;top:${y+sz/2-2}px;height:4px;background:#3a2a1a;box-shadow:0 0 6px #000`);A(crack,[{transform:'scaleX(0)'},{transform:'scaleX(1)',offset:.4},{transform:'scaleX(1)',opacity:1,offset:.85},{opacity:0}],{duration:1000})}
    pieces(350,550)}
  else if(k==='frost'){SFX.freeze();const f=el('wxFx','',`inset:0;box-shadow:inset 0 0 ${sz*1.5}px ${sz*.4}px rgba(200,240,255,.95)`);A(f,[{opacity:0},{opacity:1,offset:.4},{opacity:0}],{duration:1050});
    (res.freeze||[]).forEach((sq,i)=>{const q=pos(sq);for(let j=0;j<(LOW?3:6);j++){const sn=emo('❄',sz*.35,q.x+sz*.35,q.y+sz*.3);const a=Math.random()*6.28;A(sn,[{transform:'translate(0,0) scale(.3)',opacity:1},{transform:`translate(${Math.cos(a)*sz*.7}px,${Math.sin(a)*sz*.7}px) scale(1)`,opacity:0}],{duration:800,delay:200+i*120+j*30})}
      const ice=el('wxFx','',`left:${q.x+sz*.05}px;top:${q.y+sz*.05}px;width:${sz*.9}px;height:${sz*.9}px;border-radius:12%;background:linear-gradient(135deg,rgba(215,245,255,.7),rgba(120,190,235,.4))`);A(ice,[{transform:'scale(0)'},{transform:'scale(1.1)',offset:.7},{transform:'scale(1)'}],{duration:500,delay:300+i*120})})}
  else if(k==='ufo'||k==='ufoBack'){SFX.ufo();const c=res.ch[0];const sq=c?(c.sq):'e5';const q=pos(sq);
    const ufo=emo('🛸',sz*1.1,q.x-sz*.05,-sz*1.5);A(ufo,[{transform:'translateY(0)'},{transform:`translateY(${q.y-sz*.2+sz*1.5}px)`,offset:.35},{transform:`translateY(${q.y-sz*.2+sz*1.5}px)`,offset:.75},{transform:`translateY(${-sz}px)`}],{duration:1150});
    const beam=el('wxFx','',`left:${q.x+sz*.1}px;top:${sz*.0}px;width:${sz*.8}px;height:${q.y+sz}px;background:linear-gradient(180deg,rgba(143,246,208,0),rgba(143,246,208,.55));clip-path:polygon(35% 0,65% 0,100% 100%,0 100%)`);
    A(beam,[{opacity:0},{opacity:0,offset:.3},{opacity:1,offset:.4},{opacity:1,offset:.75},{opacity:0}],{duration:1150});pieces(420,520)}
  else if(k==='meteor'){const blk=(res.block||['d4','e4','d5','e5']).map(pos);const cx=blk.reduce((a,b)=>a+b.x,0)/4+sz/2,cy=blk.reduce((a,b)=>a+b.y,0)/4+sz/2;
    noise(.6,{type:'bandpass',f:300,f2:1500,g:.4,att:.4});const m=emo('☄️',sz*1.4,-sz*2,-sz*2);A(m,[{transform:'translate(0,0) rotate(0)'},{transform:`translate(${cx+sz*1.3}px,${cy+sz*1.3}px) rotate(20deg)`}],{duration:420,easing:'ease-in'});
    setTimeout(()=>{SFX.boom();m.style.display='none'},420*MT);flash('#ffb347',.9,450,420);shake(sz*.5,500,420);
    const ring=el('wxFx','',`left:${cx-sz*2}px;top:${cy-sz*2}px;width:${sz*4}px;height:${sz*4}px;border-radius:50%;border:${sz*.15}px solid rgba(255,220,140,.9)`);A(ring,[{transform:'scale(.1)',opacity:1},{transform:'scale(1.4)',opacity:0}],{duration:600,delay:420,easing:'ease-out'});
    pieces(440,600)}
  else pieces(200,600);
  await Promise.all(done);await sleep(30);lay.remove();
}


/* ================= ANIME FX (weather intros) =================
   All drawn with DOM + Web Animations on top of the normal 2D board, so it runs on phones too. */
function fxLayer(scale=1){
  const B=$('#board'),br=B.getBoundingClientRect(),sz=br.width/8,W=br.width;
  const lay=document.createElement('div');lay.className='wxMini';B.appendChild(lay);
  const done=[];
  const A=(e,kf,o={})=>{const a=e.animate(kf,{fill:'both',easing:'ease-in-out',...o,duration:(o.duration||0)*scale,delay:(o.delay||0)*scale});done.push(a.finished.catch(()=>{}));return a};
  const el=(cls,html,css)=>{const d=document.createElement('div');d.className=cls;if(html!=null)d.innerHTML=html;if(css)d.style.cssText=css;lay.appendChild(d);return d};
  const sqEl=sq=>{for(let i=0;i<64;i++)if(board.idxToSq(i)===sq)return board.sqs[i];return null};
  const pos=sq=>{const r=sqEl(sq).getBoundingClientRect();return{x:r.left-br.left,y:r.top-br.top}};
  const center=sq=>{const p=pos(sq);return{x:p.x+sz/2,y:p.y+sz/2}};
  return{B,br,lay,A,el,sz,W,done,sqEl,pos,center,scale,finish:async()=>{await Promise.all(done);await sleep(30);lay.remove()}};
}
function fxVignette(K,dur,op=.8,delay=0,col='0,0,0'){const v=K.el('wxFx','',`inset:0;background:radial-gradient(circle,transparent 35%,rgba(${col},${op}) 100%)`);K.A(v,[{opacity:0},{opacity:1,offset:.12},{opacity:1,offset:.88},{opacity:0}],{duration:dur,delay});return v}
function fxBanner(K,{icon='',img='',title,sub='',col='#ff4d6d',dur=1000,delay=0,top=36}){
  const b=K.el('wxBan',`${img?`<img src="${img}" class="bimg">`:icon?`<span class="bi">${icon}</span>`:''}<div class="bt">${esc(title)}${sub?`<small>${esc(sub)}</small>`:''}</div>`,`top:${top}%;--bc:${col}`);
  K.A(b,[{transform:'translateX(-130%) skewY(-7deg)',opacity:0},{transform:'translateX(0) skewY(-7deg)',opacity:1,offset:.22},{transform:'translateX(4%) skewY(-7deg)',opacity:1,offset:.78},{transform:'translateX(130%) skewY(-7deg)',opacity:0}],{duration:dur,delay,easing:'cubic-bezier(.2,.8,.2,1)'});
  return b}
function fxAmbient(K,kind,dur,delay=0){
  const W=K.W,N=LOW?14:30;
  for(let i=0;i<N;i++){
    let html='',css='',kf;const x=Math.random()*W,y=Math.random()*W,d=dur*(.5+Math.random()*.5),dl=delay+Math.random()*dur*.4;
    if(kind==='rain'){css=`left:${x}px;top:${-W*.2}px;width:2px;height:${K.sz*.6}px;background:linear-gradient(#cfe3ff00,#cfe3ff);border-radius:2px`;kf=[{transform:'translate(0,0) rotate(15deg)',opacity:0},{opacity:.9,offset:.1},{transform:`translate(${-W*.25}px,${W*1.3}px) rotate(15deg)`,opacity:.6}]}
    else if(kind==='snow'){html='❄';css=`left:${x}px;top:${-K.sz}px;font-size:${K.sz*(.18+Math.random()*.25)}px;color:#e3f6ff`;kf=[{transform:'translate(0,0) rotate(0)',opacity:0},{opacity:1,offset:.1},{transform:`translate(${(Math.random()-.5)*K.sz*2}px,${W*1.15}px) rotate(360deg)`,opacity:.7}]}
    else if(kind==='embers'){css=`left:${x}px;top:${W}px;width:${3+Math.random()*4}px;height:${3+Math.random()*4}px;border-radius:50%;background:#ffb347;box-shadow:0 0 8px #ff7043`;kf=[{transform:'translate(0,0)',opacity:0},{opacity:1,offset:.1},{transform:`translate(${(Math.random()-.5)*K.sz*2}px,${-W*1.1}px)`,opacity:0}]}
    else if(kind==='leaves'){html='🍃';css=`left:${-K.sz}px;top:${y}px;font-size:${K.sz*(.25+Math.random()*.2)}px`;kf=[{transform:'translate(0,0) rotate(0)',opacity:0},{opacity:1,offset:.1},{transform:`translate(${W*1.3}px,${(Math.random()-.5)*W*.5}px) rotate(${720+Math.random()*720}deg)`,opacity:.8}]}
    else if(kind==='sparkle'){html='✨';css=`left:${x}px;top:${y}px;font-size:${K.sz*(.2+Math.random()*.2)}px`;kf=[{transform:'scale(0) rotate(0)',opacity:0},{transform:'scale(1.2) rotate(90deg)',opacity:1,offset:.5},{transform:'scale(0) rotate(180deg)',opacity:0}]}
    else if(kind==='stars'){css=`left:${x}px;top:${y}px;width:3px;height:3px;border-radius:50%;background:#b2ff59;box-shadow:0 0 8px #b2ff59`;kf=[{opacity:0},{opacity:1,offset:.5},{opacity:0}]}
    else if(kind==='feathers'){css=`left:${x}px;top:${-K.sz}px;width:${K.sz*.12}px;height:${K.sz*.35}px;border-radius:50%;background:#263238`;kf=[{transform:'translate(0,0) rotate(0)',opacity:0},{opacity:.9,offset:.1},{transform:`translate(${(Math.random()-.5)*K.sz*3}px,${W*1.1}px) rotate(${(Math.random()-.5)*720}deg)`,opacity:.6}]}
    else if(kind==='dust'){css=`left:${x}px;top:${W}px;width:${4+Math.random()*8}px;height:${4+Math.random()*8}px;border-radius:50%;background:#a1887f`;kf=[{transform:'translate(0,0)',opacity:0},{opacity:.8,offset:.15},{transform:`translate(${(Math.random()-.5)*K.sz}px,${-K.sz*(1+Math.random()*2)}px)`,opacity:0}]}
    else if(kind==='mist'){css=`left:${x-K.sz}px;top:${y-K.sz*.5}px;width:${K.sz*3}px;height:${K.sz*1.4}px;border-radius:50%;background:radial-gradient(rgba(230,235,240,.7),rgba(230,235,240,0) 70%)`;kf=[{transform:'translateX(-30%)',opacity:0},{opacity:1,offset:.3},{transform:'translateX(30%)',opacity:0}]}
    else continue;
    const p=K.el('wxFx',html,css);K.A(p,kf,{duration:d,delay:dl,easing:'linear'});
  }
}

/* castling: magic circles under king and rook, both rise and swap with light trails */
/* ================= GAME RUN ================= */
const CSS=`
#stormCv{position:fixed;inset:0;z-index:900;display:none;touch-action:none}
#stormUi{position:fixed;inset:0;z-index:901;display:none;pointer-events:none}
#stormUi .lb{position:absolute;left:0;right:0;height:0;background:#000;transition:height .7s ease}
#stormUi .lb.t{top:0} #stormUi .lb.b{bottom:0}
#stormUi.on .lb{height:9vh}
#stormUi .cap{position:absolute;left:0;right:0;top:12vh;text-align:center;color:#fff;opacity:0;transform:translateY(-12px);transition:opacity .6s,transform .6s;text-shadow:0 2px 12px #000,0 0 3px #000}
#stormUi.capOn .cap{opacity:1;transform:none}
#stormUi .ci{font-size:54px;line-height:1} #stormUi .cn{font-size:34px;font-weight:900;letter-spacing:.12em;margin-top:6px} #stormUi .cd{font-size:15px;max-width:560px;margin:8px auto 0;opacity:.9;padding:0 16px}
#stormUi.mini .skip,#stormUi.mini .cd{display:none}
#stormUi .skip{position:absolute;right:16px;bottom:calc(9vh + 14px);pointer-events:auto;background:rgba(0,0,0,.55);color:#fff;border:1px solid rgba(255,255,255,.35);border-radius:6px;padding:7px 12px;font-weight:700;cursor:pointer}
#stormUi .bo{position:absolute;inset:0;background:#000;opacity:0;transition:opacity .15s}
.sq .wxRail{position:absolute;inset:0;z-index:1;pointer-events:none}.sq .wxRail svg{width:100%;height:100%;display:block}
.sq .wxRail.hot{animation:wxRailHot .5s ease-in-out infinite alternate}@keyframes wxRailHot{from{background:rgba(255,23,68,.12)}to{background:rgba(255,23,68,.5)}}
.sq .wxPort{position:absolute;inset:5%;z-index:1;border-radius:50%;pointer-events:none;animation:wxPortS 2.6s linear infinite;box-shadow:0 0 12px 3px var(--pc),inset 0 0 14px #000;background:radial-gradient(circle,#05030c 22%,transparent 48%),conic-gradient(from 0deg,var(--pc),#fff 8%,var(--pc) 22%,var(--pd) 40%,var(--pc) 52%,#fff 60%,var(--pc) 74%,var(--pd) 90%,var(--pc))}
.sq .wxPort.p0{--pc:#29b6f6;--pd:#01377d}.sq .wxPort.p1{--pc:#ff9100;--pd:#7a2c00}@keyframes wxPortS{to{transform:rotate(360deg)}}
.sq .wxDep{position:absolute;inset:0;z-index:1;pointer-events:none;animation:wxDepP 1.4s ease-in-out infinite alternate}.sq .wxDep svg{width:100%;height:100%;display:block;filter:drop-shadow(0 2px 2px rgba(0,0,0,.45))}@keyframes wxDepP{from{box-shadow:inset 0 0 6px rgba(212,175,55,.55)}to{box-shadow:inset 0 0 18px 3px rgba(240,200,80,.95)}}
.sq .wxSun{position:absolute;inset:-6%;z-index:2;pointer-events:none;border-radius:50%;background:radial-gradient(circle,rgba(255,236,150,.85) 0,rgba(255,200,60,.45) 38%,rgba(255,180,0,0) 68%);animation:wxSunP 1.2s ease-in-out infinite alternate}@keyframes wxSunP{from{opacity:.65;transform:scale(.92)}to{opacity:1;transform:scale(1.06)}}
.sq .wxSunK{position:absolute;left:0;top:0;width:100%;height:100%;z-index:4;pointer-events:none;opacity:0;filter:sepia(.7) saturate(2.4) brightness(1.2) drop-shadow(0 0 5px #ffd54f);animation:wxSunK 2.6s ease-in-out infinite}
@keyframes wxSunK{0%,42%,100%{opacity:0;transform:scale(.86)}60%,80%{opacity:1;transform:scale(1.05)}}
.sq img.pc.wxSunPc{animation:wxSunPc 2.6s ease-in-out infinite}@keyframes wxSunPc{0%,42%,100%{opacity:1}60%,80%{opacity:0}}
.sq .wxLane{position:absolute;inset:0;z-index:1;pointer-events:none;opacity:.55;background-size:100% 100%}.sq .wxLane.r{background:linear-gradient(180deg,#ff3b30 0 14%,#ff9500 14% 28%,#ffcc00 28% 43%,#34c759 43% 57%,#30b0ff 57% 71%,#5856d6 71% 85%,#af52de 85%)}.sq .wxLane.f{background:linear-gradient(90deg,#ff3b30 0 14%,#ff9500 14% 28%,#ffcc00 28% 43%,#34c759 43% 57%,#30b0ff 57% 71%,#5856d6 71% 85%,#af52de 85%)}
.sq .wxBubW{position:absolute;inset:0;z-index:8;pointer-events:none}.sq .wxBub{position:absolute;inset:3%;z-index:4;pointer-events:none;border-radius:50%;background:radial-gradient(circle at 32% 28%,rgba(255,255,255,.95) 0 7%,rgba(255,255,255,0) 14%),radial-gradient(circle at 50% 50%,rgba(255,255,255,0) 58%,rgba(160,220,255,.35) 70%,rgba(255,170,240,.5) 82%,rgba(255,255,255,.75) 92%,rgba(255,255,255,0) 100%);box-shadow:inset 0 0 8px rgba(140,210,255,.55);animation:wxBubW 3s ease-in-out infinite}@keyframes wxBubW{0%,100%{transform:scale(1,1)}50%{transform:scale(1.04,.97)}}
.sq img.pc.wxGhostPc{opacity:.62;animation:wxGhF 3.2s ease-in-out infinite;filter:grayscale(.55) brightness(1.15) drop-shadow(0 0 6px #b3e5fc) drop-shadow(0 0 2px #e1f5fe)}
.sq img.pc.wxGhostPc.b{filter:grayscale(.5) brightness(.95) drop-shadow(0 0 6px #9575cd) drop-shadow(0 0 2px #d1c4e9)}
@keyframes wxGhF{0%,100%{transform:translateY(2%);opacity:.55}50%{transform:translateY(-6%);opacity:.72}}
.sq .wxGhostM{position:absolute;left:12%;right:12%;bottom:2%;height:34%;z-index:1;pointer-events:none;border-radius:50%;background:radial-gradient(ellipse at 50% 60%,rgba(200,235,255,.55),rgba(160,200,255,.18) 55%,rgba(160,200,255,0) 72%);animation:wxGhM 3.2s ease-in-out infinite;filter:blur(1px)}
@keyframes wxGhM{0%,100%{transform:scaleX(1);opacity:.85}50%{transform:scaleX(.8);opacity:.5}}
.sq .wxGhostT{position:absolute;right:2%;top:2%;z-index:9;pointer-events:none;display:flex;align-items:center;gap:1px;padding:1px 4px 1px 2px;border-radius:9px;font:800 clamp(9px,1.6vw,13px)/1.15 system-ui,sans-serif;box-shadow:0 1px 3px rgba(0,0,0,.5)}
.sq .wxGhostT svg{width:1.05em;height:1.15em;display:block}
.sq .wxGhostT.w{background:#f4f7fb;color:#1b2330;border:1px solid #90a4ae}.sq .wxGhostT.w svg path{fill:#fff;stroke:#37474f;stroke-width:1.6}.sq .wxGhostT.w svg .e{fill:#263238}
.sq .wxGhostT.b{background:#1d1f27;color:#eceff1;border:1px solid #7e57c2}.sq .wxGhostT.b svg path{fill:#2b2d36;stroke:#d1c4e9;stroke-width:1.6}.sq .wxGhostT.b svg .e{fill:#ede7f6}
.sq .wxRev{position:absolute;inset:6%;z-index:1;pointer-events:none;border-radius:50%;border:2px dashed rgba(229,57,53,.75);animation:wxRevS 4s linear infinite}@keyframes wxRevS{to{transform:rotate(-360deg)}}
.sq .wxIce{position:absolute;inset:5%;z-index:4;border-radius:12%;background:linear-gradient(135deg,rgba(215,245,255,.62),rgba(120,190,235,.32));box-shadow:inset 0 0 0 2px rgba(255,255,255,.75),0 0 10px rgba(160,220,255,.6);pointer-events:none}
.sq .wxUfo{position:absolute;inset:0;z-index:4;pointer-events:none;background:radial-gradient(circle,rgba(143,246,208,.0) 30%,rgba(143,246,208,.35) 70%)}
#board.wxShake{animation:wxSh .12s linear 14}
@keyframes wxSh{0%{transform:translate(0,0)}25%{transform:translate(4px,-3px)}50%{transform:translate(-4px,2px)}75%{transform:translate(3px,3px)}100%{transform:translate(0,0)}}
.wxRadio{background:linear-gradient(160deg,#2b3247,#1d2233);border:1px solid #3d4766}
.wxEv{display:flex;gap:8px;align-items:center;margin:5px 0}
.wxEv .i{font-size:22px;width:30px;text-align:center}
.wxLog{max-height:190px;overflow:auto;font-size:13px;line-height:1.55}
.wxNav{display:flex;align-items:center;gap:6px;margin:2px 0 8px}.wxNav .btn{min-width:38px;padding:4px 8px}.wxNavT{flex:1;text-align:center;font-size:13px;opacity:.8}
.wxPast{background:rgba(255,213,79,.12);border:1px solid rgba(255,213,79,.5);border-radius:6px;padding:6px 8px;margin-bottom:8px;font-size:13px}
.hdBoardBack{position:absolute;left:50%;bottom:4%;transform:translateX(-50%);z-index:40;padding:10px 18px;border:0;border-radius:22px;background:rgba(20,20,20,.88);color:#fff;font:700 clamp(13px,calc(var(--bs)/28),17px) system-ui,sans-serif;white-space:nowrap;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.55),0 0 0 2px rgba(255,255,255,.85);animation:hdIn .3s ease-out}
.hdBoardBack:hover{background:#81B64C}
@keyframes hdIn{from{opacity:0;transform:translate(-50%,10px)}to{opacity:1;transform:translateX(-50%)}}
.wxLog .hintAll{width:22px;height:22px;border-radius:5px;border:1px solid #749BBF;background:#1f2a35;color:#cfe3f7;font-size:12px;line-height:20px;padding:0;cursor:pointer;vertical-align:middle;margin-left:4px}.wxLog .hintAll.on{background:#749BBF;color:#111}
@media (pointer:coarse){.wxLog .hintAll{width:30px;height:30px;line-height:28px;font-size:15px}}
.wxLog .hintAllL{margin-top:6px;display:flex;flex-direction:column;gap:5px;max-height:340px;overflow:auto}
.wxLog .hintAllL .r{padding:6px 8px;border-radius:5px;background:rgba(0,0,0,.25);cursor:pointer;font-size:12px;line-height:1.4}.wxLog .hintAllL .r.top{box-shadow:inset 3px 0 0 #81B64C}.wxLog .hintAllL .r.sel{outline:2px solid #4da3ff}
.wxLog .hintAllL .h{display:flex;gap:8px;align-items:baseline}.wxLog .hintAllL .sc{font-weight:700;color:#cfe3f7}.wxLog .hintAllL .tg{display:flex;flex-wrap:wrap;gap:4px;margin:3px 0}.wxLog .hintAllL .tg span{background:rgba(116,155,191,.3);border-radius:8px;padding:0 6px;font-size:11px}
.galArr{margin-left:auto;width:30px;height:28px;border-radius:6px;border:1px solid #749BBF;background:#1f2a35;color:#cfe3f7;font-size:14px;cursor:pointer;flex:none}
.wxLog .e{background:rgba(116,155,191,.16);border-left:3px solid #749BBF;padding:3px 7px;margin:4px 0;border-radius:3px}
.wxLog .hintQ{width:20px;height:20px;border-radius:50%;border:0;background:#81B64C;color:#fff;font-weight:800;font-size:12px;line-height:20px;padding:0;cursor:pointer;vertical-align:middle;margin-left:4px}.wxLog .hintQ:hover{background:#95c95e}
@media (pointer:coarse){.wxLog .hintQ{width:28px;height:28px;line-height:28px;font-size:15px}}
.wxLog .hintWhy{margin-top:5px;padding:6px 8px;background:rgba(0,0,0,.22);border-radius:4px;line-height:1.45;font-size:12.5px}.wxLog .hintWhy>div{margin:2px 0}
.wxMini{position:absolute;inset:0;z-index:30;pointer-events:none;overflow:hidden}
.wxMini .wxMp{position:absolute;pointer-events:none;will-change:transform,opacity}
.wxMini .wxFx{position:absolute;pointer-events:none;will-change:transform,opacity}
@media (pointer:coarse),(max-width:760px){.wxMini .wxFx{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}}
.wxMini .wxLab{position:absolute;left:50%;top:6px;background:rgba(0,0,0,.78);color:#fff;font-weight:800;padding:6px 14px;border-radius:14px;font-size:calc(var(--bs)/28);z-index:5;transform:translateX(-50%);text-align:center;width:max-content;max-width:88%}
.wxMini .wxBan{position:absolute;left:-6%;right:-6%;height:22%;display:flex;align-items:center;justify-content:center;gap:4%;background:linear-gradient(90deg,transparent,var(--bc) 12%,rgba(0,0,0,.85) 50%,var(--bc) 88%,transparent);color:#fff;font-weight:900;font-size:calc(var(--bs)/13);letter-spacing:.04em;text-shadow:0 0 14px var(--bc),2px 2px 0 #000;z-index:6;border-top:2px solid #fff;border-bottom:2px solid #fff;box-shadow:0 0 30px var(--bc)}
.wxMini .wxBan .bimg{height:150%;filter:drop-shadow(0 0 12px var(--bc)) drop-shadow(0 0 3px #fff)}
.wxMini .wxBan .bi{font-size:2.2em;filter:drop-shadow(0 0 10px var(--bc))}
.wxMini .wxBan small{display:block;font-size:.4em;letter-spacing:.35em;opacity:.95;color:var(--bc);text-shadow:0 0 8px #000}
.wxMini .wxLabD{font-weight:500;font-size:calc(var(--bs)/42);opacity:.9;margin-top:3px;line-height:1.3}
.wxOmen{background:rgba(247,198,49,.12);border:1px dashed var(--gold);border-radius:6px;padding:8px 10px;font-size:14px;margin-bottom:8px}
`;
/* the slot machine on its square: a walnut chess cabinet with a checkered inlay, gold trim, ivory reels and a pawn on the lever */
const DEP_SVG=(()=>{let ch='';for(let i=0;i<9;i++){const x=10+i*8;ch+=`<rect x="${x}" y="27" width="8" height="5" fill="${i%2?'#2a1a0e':'#efe3c8'}"/><rect x="${x}" y="84" width="8" height="5" fill="${i%2?'#efe3c8':'#2a1a0e'}"/>`}
  return`<svg viewBox="0 0 100 100"><rect x="7" y="24" width="78" height="68" rx="7" fill="#4a2e19" stroke="#d4af37" stroke-width="3"/>${ch}<path d="M27 24l-3-14 9 7 13-12 13 12 9-7-3 14z" fill="#e2c15a" stroke="#8a6a12" stroke-width="2" stroke-linejoin="round"/><circle cx="46" cy="5.5" r="3" fill="#e2c15a" stroke="#8a6a12" stroke-width="1.5"/>`+
  `<g stroke="#d4af37" stroke-width="2"><rect x="14" y="40" width="21" height="36" rx="3" fill="#f6eedb"/><rect x="36.5" y="40" width="21" height="36" rx="3" fill="#f6eedb"/><rect x="59" y="40" width="21" height="36" rx="3" fill="#f6eedb"/></g>`+
  `<g font-family="'Segoe UI Symbol','DejaVu Sans',serif" font-size="22" text-anchor="middle" fill="#2a1a0e"><text x="24.5" y="66">♞</text><text x="47" y="66">♛</text><text x="69.5" y="66">♜</text></g><path d="M12 58h70" stroke="#b71c1c" stroke-width="1.5" opacity=".7"/>`+
  `<path d="M86 62h6V30" fill="none" stroke="#c9a227" stroke-width="3.5" stroke-linecap="round"/><path d="M88 28a4 4 0 1 1 8 0q0 2-2 3l1.5 4h-7l1.5-4q-2-1-2-3z" fill="#f6eedb" stroke="#2a1a0e" stroke-width="1.3"/></svg>`})();
const RAIL_SVG='<svg viewBox="0 0 100 100" preserveAspectRatio="none">'+[12.5,37.5,62.5,87.5].map(y=>`<rect x="16" y="${y-5}" width="68" height="10" rx="1.5" fill="#5d4037" stroke="#2e1c14" stroke-width="1"/>`).join('')+'<rect x="27" y="0" width="6" height="100" fill="#b0bec5" stroke="#37474f"/><rect x="67" y="0" width="6" height="100" fill="#b0bec5" stroke="#37474f"/></svg>';
const LETTER_CSS=`.wxLetter{position:fixed;z-index:965;pointer-events:auto;cursor:pointer;width:min(80vw,380px);filter:drop-shadow(0 10px 16px rgba(0,0,0,.55));animation:wxUnroll .9s cubic-bezier(.2,.8,.2,1) both}
.wxLetter.out{animation:wxRollUp .6s ease-in both}
@keyframes wxUnroll{0%{clip-path:inset(-10px -40px calc(100% - 22px) -40px);transform:translateY(-10px) rotate(-1.5deg)}70%{transform:translateY(0) rotate(.6deg)}100%{clip-path:inset(-10px -40px -40px -40px);transform:none}}
@keyframes wxRollUp{0%{clip-path:inset(-10px -40px -40px -40px);opacity:1}100%{clip-path:inset(-10px -40px calc(100% - 22px) -40px);opacity:0;transform:translateY(-14px)}}
.wxLetter .rod{height:14px;margin:0 -10px;border-radius:7px;background:linear-gradient(180deg,#a0703e,#6b4423 55%,#3e2612);box-shadow:inset 0 2px 1px rgba(255,220,170,.45);position:relative}
.wxLetter .rod:before,.wxLetter .rod:after{content:'';position:absolute;top:-3px;width:14px;height:20px;border-radius:5px;background:radial-gradient(circle at 35% 30%,#fff3b0,#d4a017 45%,#7a5200)}
.wxLetter .rod:before{left:-10px}.wxLetter .rod:after{right:-10px}
.wxLetter .paper{position:relative;padding:16px 34px 20px 24px;min-height:62px;color:#3b2612;font:600 17px/1.45 Georgia,'Times New Roman',serif;
  background:radial-gradient(ellipse at 20% 15%,rgba(255,255,255,.35),transparent 55%),radial-gradient(ellipse at 85% 90%,rgba(120,70,20,.22),transparent 60%),repeating-linear-gradient(0deg,rgba(120,80,30,.05) 0 2px,transparent 2px 5px),linear-gradient(90deg,#d9bb83,#f4e4bf 12%,#f7ead0 50%,#f1dfb6 88%,#d6b67b);
  box-shadow:inset 0 0 18px rgba(110,70,20,.45)}
.wxLetter .paper:before{content:'';position:absolute;inset:6px 8px;border:1.5px solid rgba(120,80,30,.35);border-radius:3px;pointer-events:none}
.wxLetter .from{font:italic 700 12px Georgia,serif;letter-spacing:.08em;color:#7a4b1c;margin-bottom:4px;text-transform:uppercase}
.wxLetter .txt{word-wrap:break-word;white-space:pre-wrap}
.wxLetter .txt:first-letter{font-size:1.9em;float:left;line-height:.9;margin:2px 6px 0 0;color:#8b1a1a;font-family:Georgia,serif}
.wxLetter .chk{position:absolute;right:8px;top:6px;width:44px;height:22px;opacity:.18;background:conic-gradient(#3b2612 25%,transparent 0 50%,#3b2612 0 75%,transparent 0) 0 0/11px 11px}
.wxLetter .seal{position:absolute;right:-14px;bottom:4px;width:46px;height:46px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:26px;
  background:radial-gradient(circle at 35% 30%,#e57373,#b71c1c 55%,#6d0d0d);box-shadow:0 3px 6px rgba(0,0,0,.45),inset 0 -3px 6px rgba(0,0,0,.35);animation:wxSeal .45s .75s cubic-bezier(.3,1.6,.5,1) both}
.wxLetter .seal:before{content:'';position:absolute;inset:-4px;border-radius:50%;background:radial-gradient(circle,transparent 62%,#b71c1c 63% 70%,transparent 71%);transform:rotate(12deg)}
.wxLetter .seal.w{color:#fff8e1;text-shadow:0 1px 0 #5d0b0b}.wxLetter .seal.b{color:#1a0606;text-shadow:0 1px 0 rgba(255,200,200,.5)}
@keyframes wxSeal{0%{transform:scale(2.6) rotate(-40deg);opacity:0}100%{transform:scale(1) rotate(-8deg);opacity:1}}
.wxQuill{position:fixed;z-index:966;width:min(94vw,420px);padding:0;color:#3b2612;filter:drop-shadow(0 22px 34px rgba(0,0,0,.7));animation:wxQIn .75s cubic-bezier(.2,.85,.25,1) both}
@keyframes wxQIn{0%{clip-path:inset(-20px -30px calc(100% - 26px) -30px);transform:translateY(-14px)}100%{clip-path:inset(-20px -30px -40px -30px);transform:none}}
.wxQuill.out{animation:wxQOut .45s ease-in both}@keyframes wxQOut{to{clip-path:inset(-20px -30px calc(100% - 26px) -30px);opacity:0;transform:translateY(-10px)}}
.wxQuill .rod{position:relative;height:18px;margin:0 -14px;border-radius:9px;z-index:2;background:linear-gradient(180deg,#b98049 0,#7a4a22 45%,#4a2a10 80%,#2e1a08);box-shadow:inset 0 3px 2px rgba(255,225,180,.5),0 3px 6px rgba(0,0,0,.45)}
.wxQuill .rod:before,.wxQuill .rod:after{content:'';position:absolute;top:-5px;width:20px;height:28px;border-radius:7px;background:radial-gradient(circle at 35% 28%,#fff6c4,#e0b42a 40%,#8a5d00 85%);box-shadow:0 2px 4px rgba(0,0,0,.5)}
.wxQuill .rod:before{left:-12px}.wxQuill .rod:after{right:-12px}
.wxQuill .sheet{position:relative;padding:44px 26px 22px;
  background:radial-gradient(ellipse at 18% 12%,rgba(255,255,255,.45),transparent 50%),radial-gradient(ellipse at 90% 95%,rgba(130,80,25,.28),transparent 55%),radial-gradient(ellipse at 10% 90%,rgba(130,80,25,.18),transparent 45%),
    repeating-linear-gradient(0deg,rgba(120,80,30,.045) 0 2px,transparent 2px 6px),linear-gradient(90deg,#d2ae6f,#f3e2b9 10%,#f9eed6 50%,#f2e0b4 90%,#cfa967);
  box-shadow:inset 0 0 26px rgba(110,65,15,.5)}
.wxQuill .sheet:before{content:'';position:absolute;inset:9px 11px;border:2px solid rgba(150,105,35,.55);outline:1px solid rgba(150,105,35,.35);outline-offset:3px;border-radius:4px;pointer-events:none}
.wxQuill .wm{position:absolute;inset:0;pointer-events:none;opacity:.07;background:conic-gradient(#3b2612 25%,transparent 0 50%,#3b2612 0 75%,transparent 0) 0 0/34px 34px;-webkit-mask:radial-gradient(circle at 50% 58%,#000 0 38%,transparent 62%);mask:radial-gradient(circle at 50% 58%,#000 0 38%,transparent 62%)}
.wxQuill .orn{position:absolute;width:38px;height:38px;pointer-events:none;color:#a0712a;opacity:.85}
.wxQuill .orn svg{width:100%;height:100%}
.wxQuill .orn.tl{left:6px;top:6px}.wxQuill .orn.tr{right:6px;top:6px;transform:scaleX(-1)}.wxQuill .orn.bl{left:6px;bottom:6px;transform:scaleY(-1)}.wxQuill .orn.br{right:6px;bottom:6px;transform:scale(-1,-1)}
.wxQuill .ribbon{position:absolute;left:50%;top:-6px;transform:translateX(-50%);z-index:3;padding:7px 34px 9px;white-space:nowrap;color:#ffe9b0;font:italic 700 15px Georgia,serif;letter-spacing:.12em;text-shadow:0 1px 0 #4a0505,0 0 8px rgba(255,200,120,.35);
  background:linear-gradient(180deg,#c0262d,#8b1218 60%,#650b10);clip-path:polygon(0 0,100% 0,96% 50%,100% 100%,0 100%,4% 50%);box-shadow:inset 0 2px 0 rgba(255,200,180,.35)}
.wxQuill .ribbon b{color:#ffd54f;font-style:normal;margin-right:6px}
.wxQuill .line{position:relative;display:flex;align-items:flex-end;gap:10px;margin:14px 4px 0}
.wxQuill .quill{font-size:28px;line-height:1;transform:rotate(-12deg);filter:drop-shadow(0 2px 1px rgba(0,0,0,.3))}
.wxQuill input{flex:1;min-width:0;padding:8px 2px 6px;border:0;border-bottom:2px dashed rgba(90,55,20,.55);background:transparent;color:#2a1708;font:italic 600 19px Georgia,'Times New Roman',serif;outline:none;caret-color:#8b1218}
.wxQuill input::placeholder{color:rgba(90,55,20,.45)}
.wxQuill input:focus{border-bottom-color:#8b1218}
.wxQuill .cnt{position:absolute;right:76px;bottom:-16px;font:11px Georgia,serif;color:rgba(90,55,20,.6)}
.wxQuill .seal{flex:0 0 auto;position:relative;width:62px;height:62px;border:0;border-radius:50%;cursor:pointer;margin-bottom:-8px;color:#ffe9c4;font:700 10px Georgia,serif;letter-spacing:.05em;
  background:radial-gradient(circle at 35% 28%,#ef6b6b,#b3121b 50%,#6a070c);box-shadow:0 5px 10px rgba(0,0,0,.45),inset 0 -4px 7px rgba(0,0,0,.4),inset 0 3px 4px rgba(255,180,180,.35);transition:transform .15s}
.wxQuill .seal:before{content:'';position:absolute;inset:-5px;border-radius:47% 53% 50% 50%;background:radial-gradient(circle,transparent 60%,#a5111a 61% 68%,transparent 69%);transform:rotate(18deg)}
.wxQuill .seal i{display:block;font:normal 30px/1 serif;text-shadow:0 1px 0 #4a0505}.wxQuill .seal:after{content:'надіслати';position:absolute;left:50%;bottom:-17px;transform:translateX(-50%);font:italic 700 11px Georgia,serif;color:#8b1218;letter-spacing:.04em;white-space:nowrap}
.wxQuill .seal:hover{transform:scale(1.07) rotate(-6deg)}.wxQuill .seal:active{transform:scale(.9)}
.wxQuill .sub{margin:28px 0 8px;text-align:center;font:italic 700 12px Georgia,serif;letter-spacing:.2em;color:#8a5a1e;display:flex;align-items:center;gap:10px}
.wxQuill .sub:before,.wxQuill .sub:after{content:'';flex:1;height:1px;background:linear-gradient(90deg,transparent,#a0712a,transparent)}
.wxQuill .qk{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.wxQuill .qk button{position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 4px 7px;border:0;border-radius:12px;cursor:pointer;color:#3b2612;font:700 12px Georgia,serif;
  background:linear-gradient(180deg,rgba(255,250,236,.85),rgba(236,214,170,.85));box-shadow:0 2px 0 #a0712a,0 4px 8px rgba(80,45,10,.25),inset 0 1px 0 #fff;transition:transform .15s,box-shadow .15s}
.wxQuill .qk button:hover{transform:translateY(-3px);box-shadow:0 2px 0 #c9962f,0 8px 16px rgba(120,70,10,.35),0 0 0 2px rgba(224,180,42,.55),inset 0 1px 0 #fff}
.wxQuill .qk button:active{transform:translateY(0) scale(.96)}
.wxQuill .qk .md{width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:28px/1 serif;color:#2a1708;
  background:radial-gradient(circle at 35% 30%,#fffaf0,#e9d3a4 55%,#b88a45);box-shadow:inset 0 -3px 5px rgba(90,55,20,.35),0 0 0 2px #c9962f,0 0 0 4px rgba(255,240,200,.7)}
.wxQuill .x{position:absolute;right:18px;top:16px;width:24px!important;height:24px!important;z-index:4;width:28px;height:28px;border:0;border-radius:50%;cursor:pointer;color:#5a3a10;font:700 17px/1 Georgia,serif;
  background:radial-gradient(circle at 35% 30%,#fff2b8,#d9a92c 55%,#8a5d00);box-shadow:0 2px 4px rgba(0,0,0,.35)}
.wxQuill .x:hover{filter:brightness(1.1)}
@media (max-width:420px){.wxQuill .qk{grid-template-columns:repeat(2,1fr)}.wxQuill .sheet{padding:44px 16px 18px}}`;
let cssDone=false;function css(){if(cssDone)return;cssDone=true;const s=document.createElement('style');s.textContent=CSS+LETTER_CSS;document.head.appendChild(s)}

const TW_EVERY=30;       /* a weather surprise every 15 moves; it changes only the next event */
const TWISTS={vote:{i:'✋',n:'Голосування',rar:'r',s:'Наступну подію обираєте ви: 3 картки, 3 секунди на голос. Голоси розійшлись — монетка.'},
  pick:{i:'⭐',n:'Замовлення погоди',rar:'l',s:'Один гравець сам обирає наступну подію з усіх, які зараз можуть статися. 8 секунд. Суперник бачить, що він розглядає.'},
  lord:{i:'👑',n:'Владика погоди',rar:'m',s:'Один гравець побачить наступну подію й сам тицне клітинку, куди вона впаде. 5 секунд.'}};
const FC_EVERY=60;       /* the forecast changes every 30 moves (60 half-moves) */
const FREQ={rare:['Рідко',[16,22]],normal:['Нормально',[10,16]],often:['Часто',[6,10]],chaos:['Хаос',[3,5]],every30:['Кожні 30 ходів',[60,60]]};
const MINI=7;            /* weather cutscenes play this many times faster (about a second) */
let GAL_FULL=false;      /* gallery switch: watch the slow full version */

/* ================= ONLINE (PeerJS, browser-to-browser) =================
   The host decides all randomness (weather) and sends it to the guest, so both see the same thing. */
const PFX='chstorm-';
const NET={peer:null,conn:null,handler:null,onClose:null,isHost:false};
let PEER_P=null;
function loadPeer(){return PEER_P||(PEER_P=new Promise((res,rej)=>{if(window.Peer)return res();const s=document.createElement('script');s.src='https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';s.crossOrigin='anonymous';s.onload=()=>res();s.onerror=()=>{PEER_P=null;rej(new Error('peerjs'))};document.head.appendChild(s)}))}
function netClose(){const c=NET.conn,p=NET.peer,rl=NET.relays||[];NET.conn=NET.peer=null;NET.relays=[];NET.handler=null;NET.onClose=null;try{c&&c.close()}catch(e){}try{p&&p.destroy()}catch(e){}rl.forEach(r=>{try{r.close()}catch(e){}})}
/* ---- relay channel: when a direct browser-to-browser link can't be made (mobile networks, strict routers),
   the game messages go through a public MQTT broker over WebSocket. Topics carry only the random invite code. ---- */
const BROKERS=['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt'];
let MQTT_P=null;
function loadMqtt(){return MQTT_P||(MQTT_P=new Promise((res,rej)=>{if(window.mqtt)return res();const s=document.createElement('script');s.src='https://unpkg.com/mqtt@5.10.1/dist/mqtt.min.js';s.crossOrigin='anonymous';s.onload=()=>res();s.onerror=()=>{MQTT_P=null;rej(new Error('mqtt'))};document.head.appendChild(s)}))}
/* one relay endpoint. role 'h' (host) waits for a hello, role 'g' (guest) says hello until the host answers */
function relay(url,code,role,onOpen){
  const H={},Qd=[],R={open:false,kind:'relay',url,on(ev,f){H[ev]=f;if(ev==='data'){Qd.splice(0).forEach(d=>f(d))}},send(d){if(!R.cli)return;R.seq=(R.seq||0)+1;try{R.cli.publish(`chstorm/${code}/${role==='h'?'g':'h'}`,JSON.stringify({s:R.seq,d}),{qos:1})}catch(e){}},
    close(){if(R.closed)return;R.closed=true;try{if(R.open)R.cli.publish(`chstorm/${code}/${role==='h'?'g':'h'}`,JSON.stringify({bye:1}),{qos:0})}catch(e){}clearInterval(R.hi);setTimeout(()=>{try{R.cli&&R.cli.end(true)}catch(e){}},200)}};
  let last=0;
  try{R.cli=window.mqtt.connect(url,{clientId:'chs_'+role+'_'+Math.random().toString(36).slice(2,10),keepalive:25,reconnectPeriod:2000,connectTimeout:8000,clean:false})}catch(e){return R}
  const mine=`chstorm/${code}/${role}`,theirs=`chstorm/${code}/${role==='h'?'g':'h'}`;
  R.cli.on('connect',()=>{if(R.closed)return;R.cli.subscribe(mine,{qos:1});if(role==='g'&&!R.open){const hi=()=>{try{R.cli.publish(theirs,JSON.stringify({hello:1}),{qos:0})}catch(e){}};hi();clearInterval(R.hi);R.hi=setInterval(()=>{if(R.open||R.closed)return clearInterval(R.hi);hi()},1200)}});
  R.cli.on('message',(t,buf)=>{if(R.closed)return;let m;try{m=JSON.parse(buf.toString())}catch(e){return}
    if(m.hello&&role==='h'){if(R.open){try{R.cli.publish(theirs,JSON.stringify({ack:1}),{qos:1})}catch(e){}return}if(NET.conn&&NET.conn.open&&NET.conn!==R)return;try{R.cli.publish(theirs,JSON.stringify({ack:1}),{qos:1})}catch(e){}R.open=true;if(onOpen(R)===false)R.open=false;return}
    if(m.ack&&role==='g'){if(!R.open){R.open=true;clearInterval(R.hi);onOpen(R)}return}
    if(m.bye){if(R.open){R.open=false;H.close&&H.close()}return}
    if(m.s!=null){if(m.s<=last)return;last=m.s;if(H.data)H.data(m.d);else Qd.push(m.d)}});
  R.cli.on('error',()=>{});
  return R}
function netSend(d){/* (debug: localStorage.wxDropNext='mv' loses the next message of that type, to test the resend) */if(localStorage.wxDropNext&&d&&d.t===localStorage.wxDropNext){delete localStorage.wxDropNext;return}try{if(NET.conn&&NET.conn.open)NET.conn.send(d)}catch(e){}}
function bindConn(c){NET.conn=c;c.on('data',d=>{if(!d||typeof d!=='object')return;if(d.t==='start'&&!NET.isHost){guestStart(d);return}NET.handler&&NET.handler(d)});c.on('close',()=>{if(NET.conn===c){NET.onClose&&NET.onClose()}});c.on('error',()=>{})}
const netErr=e=>{const t=e&&e.type;return t==='peer-unavailable'?'Запрошення не знайдено. Можливо, друг закрив сторінку або посилання старе.':t==='network'||t==='server-error'||t==='socket-error'||t==='socket-closed'?'Немає зв’язку з сервером з’єднання. Перевір інтернет і спробуй ще раз.':t==='browser-incompatible'?'Цей браузер не підтримує гру по мережі.':'Не вдалося з’єднатися ('+(t||e&&e.message||'помилка')+').'};
async function netHost(onReady,onConn,onErr){
  await loadPeer();netClose();NET.isHost=true;
  const code=Array.from({length:6},()=>'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(Math.random()*31)]).join('');
  const peer=new window.Peer(PFX+code);NET.peer=peer;
  let first=true;peer.on('open',()=>{NET.hostSt&&NET.hostSt(true);if(first){first=false;onReady(code)}});
  const vis=()=>{if(document.hidden||NET.peer!==peer||peer.destroyed){if(NET.peer!==peer)document.removeEventListener('visibilitychange',vis);return}if(peer.disconnected){NET.hostSt&&NET.hostSt(false);try{peer.reconnect()}catch(e){}}};
  document.addEventListener('visibilitychange',vis);
  /* phones drop the signalling connection when the screen sleeps: reconnect with the same code */
  peer.on('disconnected',()=>{NET.hostSt&&NET.hostSt(false);if(NET.peer===peer&&!peer.destroyed)setTimeout(()=>{try{if(NET.peer===peer&&!peer.destroyed)peer.reconnect()}catch(e){}},1000)});
  peer.on('connection',c=>{if(NET.conn&&NET.conn.open){c.on('open',()=>c.close());return}c.on('open',()=>{if(NET.conn&&NET.conn.open){c.close();return}bindConn(c);onConn()})});
  /* relay endpoints for guests whose network blocks the direct link */
  loadMqtt().then(()=>{if(NET.peer!==peer)return;NET.relays=BROKERS.map(u=>relay(u,code,'h',r=>{if(NET.conn&&NET.conn.open&&NET.conn!==r)return false;bindConn(r);onConn();return true}))}).catch(()=>{});
  peer.on('error',e=>{if(NET.peer!==peer)return;if(e.type==='unavailable-id'){netHost(onReady,onConn,onErr);return}if(e.type==='peer-unavailable')return;onErr(e)});
}
async function netJoin(code,onOk,onErr){
  await loadPeer();netClose();NET.isHost=false;
  const peer=new window.Peer();NET.peer=peer;
  let tmo=null,done=false,errs=0;
  const win=c=>{if(done||NET.peer!==peer){try{c.close()}catch(e){}return}done=true;clearTimeout(tmo);(NET.relays||[]).forEach(r=>{if(r!==c)try{r.close()}catch(e){}});bindConn(c);onOk()};
  const fail=e=>{if(done||NET.peer!==peer)return;done=true;clearTimeout(tmo);onErr(e)};
  tmo=setTimeout(()=>fail({type:'peer-unavailable'}),20000);
  peer.on('open',()=>{if(localStorage.wxForceRelay)return;/* (debug: test the relay alone) */const c=peer.connect(PFX+code,{reliable:true});c.on('open',()=>win(c))});
  peer.on('error',e=>{if(NET.peer!==peer)return;if(e&&e.type==='peer-unavailable'){errs++;return}/* the relay may still work */});
  setTimeout(()=>{if(done||NET.peer!==peer)return;loadMqtt().then(()=>{if(done||NET.peer!==peer)return;NET.relays=BROKERS.map(u=>relay(u,code,'g',r=>win(r)))}).catch(()=>{})},2500);
}
function guestStart(d){
  if(CUR&&CUR.stop)CUR.stop(true);CUR=null;closeModal();showMain();setNav('storm');
  CUR=StormRun({mode:'net',host:false,color:d.color,freq:d.freq,forecast:d.forecast,nextAt:d.nextAt,showQ:d.showQ!==false});
}

function StormRun(opt){
  css();loadThree().catch(()=>{});window.STORM_MATE&&STORM_MATE.preload().then(()=>STORM_MATE.decode(ac)).catch(()=>{});window.STORM_MOVES&&STORM_MOVES.preload().catch(()=>{});
  S.storm=S.storm||{games:0,seen:{}};
  const me={alive:true,stop};
  const NETM=opt.mode==='net',HOST=NETM&&opt.host;
  const human=opt.mode==='bot'||NETM?(opt.color==='r'?(Math.random()<.5?'w':'b'):opt.color):null;
  let waitHost=false,q=Promise.resolve(),lastOut=null,hbT=null,peerV=null,lastIn=Date.now(),netT0=Date.now(),oldWarned=false,resends=0,outAt=0;
  const L=LEVELS[opt.level]||LEVELS[1];
  let g=opt.fen?new Chess(opt.fen):new Chess(),busy=false,over=false,ply=0;
  const gapR=FREQ[opt.freq][1];const gap=()=>gapR[0]+Math.floor(Math.random()*(gapR[1]-gapR[0]+1));
  let nextAt=opt.nextAt||Math.max(6,gap()),upcoming=null;
  const tornadoAt=36+Math.floor(Math.random()*9);TORNADO.epic=false;
  const st={frozen:{},ufo:null,dead:null,hide:null,train:null,portals:null,dep:null,lastTo:null,sun:null,lane:null,bub:null,crow:null,ghost:null,rev:null,grave:[]};
  let VW=null,liveLast=null;   /* VW = index in the history while looking at the past (null = the live game) */
  const showQ=opt.showQ!==false&&!opt.gallery;
  const H=[];            /* every move (fen before/after) and every weather event, for the review */
  let RV=null;           /* review state while the post-game review is open */
  $('#evalbar').style.visibility=showQ?'':'hidden';
  const log=[];const okFc=a=>a.filter(k=>EVENTS[k]);
  let forecast=okFc(opt.forecast||[]);if(!forecast.length)forecast=makeForecast(false);
  function setForecast(a){a=okFc(a);if(!a.length||a.join()===forecast.join())return;forecast=a;log.push({e:'📻 Прогноз погоди змінився: '+a.map(k=>EVENTS[k].n).join(', ')});toast('📻 Прогноз погоди змінився!',2600);snd&&snd('click')}
  board.clear();board.flip=human==='b';board.set(g);board.showDots=true;
  /* board hooks: frozen pieces cannot move, ice / ufo marks drawn after every render */
  board.targets=function(from){if(st.frozen[from])return[];const a=Board.prototype.targets.call(this,from);if(this.g!==g)return a;return(st.sun||st.lane||st.rev?a.concat(specialTargets(from)):a).filter(m=>!bubBlocked(m.from,m.to))};
  let liveBadge=null;
  /* the hint "?" (like in the lessons): a pulsing circle on the hinted square, only while that exact position is on the board */
  let HQ=null;
  /* the "?" shows WHY on the board, like the lessons' "what happens on this square": the threat first (red),
     then the move (green) and how the game goes on, one step at a time with a short caption */
  let DEMO=0,DMSG=null;
  board.onQm=sq=>{if(!me.alive||DEMO||!HQ||sq!==HQ.sq||g.fen()!==HQ.fen)return false;snd&&snd('click');hintDemo(HQ);return true};
  function demoEnd(){document.querySelectorAll('.hdBoardBack').forEach(e=>e.remove());if(!DEMO)return;DEMO=0;DMSG=null;board.g=g;board.marks={};board.arrows=HQ&&g.fen()===HQ.fen?[{from:HQ.from,to:HQ.to,c:HQ.k==='storm'?'t':'g'}]:[];board.last=liveLast0;board.sel=null;board.skipAnim=true;board.render();render()}
  let liveLast0=null;
  async function hintDemo(Q){
    const my=++DEMO,b=Q.b,m=b.m,fen=Q.fen,c=m.color,op=c==='w'?'b':'w',t0=new Chess(fen),cap=w=>w[0].toUpperCase()+w.slice(1);
    const alive=()=>{const ok=DEMO===my&&me.alive&&g.fen()===fen;if(!ok&&DEMO===my)demoEnd();return ok};
    liveLast0=board.last;const lines=[];
    /* the way back sits on the board itself, where the eyes already are */
    {document.querySelectorAll('.hdBoardBack').forEach(e=>e.remove());const bk=document.createElement('button');bk.className='hdBoardBack';bk.textContent='↩ Повернутись до гри';
      bk.addEventListener('pointerdown',e=>{e.stopPropagation();e.preventDefault();demoEnd()});const be=$('#board');if(be)be.appendChild(bk)}
    const say=fin=>{DMSG={k:'good',h:`<div class="t">💡 Чому ${esc(Q.from)}→${esc(Q.to)}?</div>${lines.map(x=>`<div style="margin:3px 0">${x}</div>`).join('')}${fin||''}<div style="margin-top:8px"><button class="chip" id="hdBack" style="background:#eee;color:#222">↩ Повернутись до гри</button></div>`};render(DMSG);const cb=$('#coachBox');if(cb&&cb.getBoundingClientRect().top<0)cb.scrollIntoView({block:'nearest'})};
    const show=(t,last,arrows,marks)=>{board.g=t;board.last=last;board.arrows=arrows||[];board.marks=marks||{};board.badge=null;board.sel=null;board.render(last||undefined)};
    show(new Chess(fen),null,[],{[m.to]:'pick'});say('<div class="mut small">Дивись на дошку…</div>');
    await sleep(700);if(!alive())return;
    /* 1. what is wrong right now (red) */
    const W=b.wx||{};let pre=null;
    let depDone=false;
    if((b.depBlock&&b.depBlock.dm)||(b.depGuard&&b.depGuard.dm)){const D=(b.depBlock&&b.depBlock.dm)||b.depGuard.dm,ON=op==='w'?'білі':'чорні',INS={p:'пішаком',n:'конем',b:'слоном',r:'турою',q:'ферзем'}[D.p]||'фігурою';
      /* a "what if": the opponent's piece walks onto the machine, then everything goes back and our move shows why it cannot */
      show(new Chess(fen),null,[{from:D.from,to:D.to,c:'r'}],{[D.to]:'pick'});lines.push(`🎰 Що було б після звичайного ходу: ${ON} стали б ${INS} на автомат (червона стрілка).`);say('');await sleep(1700);if(!alive())return;
      {const mp=mapOf(t0);mp[D.to]=mp[D.from];delete mp[D.from];const fv=valid(mp,c,fen);if(fv){show(new Chess(fv),[D.from,D.to],[],{[D.to]:'pick'});snd&&snd('move');lines.push(`…і крутили б автомат: ${b.wNow>.25?`${ON} програють, тож ризик їм вигідний: 35%, що фігура покращиться або подвоїться`:'для них це вигідний ризик'}.`);say('');await sleep(1800);if(!alive())return}}
      const tt=new Chess(fen);tt.move({from:m.from,to:m.to,promotion:m.promotion||'q'});
      const how=tt.in_check()?`шах, і ${ON} мусять рятувати короля, а не йти на автомат`:attackersOf(tt,D.to,c).length>attackersOf(t0,D.to,c).length?`автомат тепер під ударом: якщо фігура стане туди й уціліє, ти її забереш`:`після нього ставати на автомат ${ON==='білі'?'білим':'чорним'} уже невигідно`;
      show(new Chess(fen),null,[],{[m.to]:'pick'});lines.push(`Тому граємо інакше: ${how}.`);say('');await sleep(1500);if(!alive())return;depDone=true}
    if(depDone){}
    else if(b.why&&/заморож/.test(b.why)&&(()=>{const q=Object.keys(st.frozen).find(x=>{const pc=t0.get(x);return pc&&pc.type!=='k'});return q})()){const q=Object.keys(st.frozen).find(x=>{const pc=t0.get(x);return pc&&pc.type!=='k'}),pc=t0.get(q);pre=[[],`❄ ${cap(NAME[pc.type])} на <b>${q}</b> замерз${pc.type==='r'?'ла':''}: ${pc.color===c?'тікати не може, тож його треба берегти':'втекти не може, тож на нього можна напасти'}.`,{[q]:'pick'}]}
    else if(b.gamble){pre=[[],`🎰 Автомат на <b>${b.depSq}</b>: 65% фігура зникне, 35% покращиться або подвоїться. ${b.wNow<-.25?'Ти програєш, тож ризик вигідний.':'Тут ризик вигідний.'}`,{[b.depSq]:'pick'}]}
    else if(b.railLost&&b.railLost.length&&!(W.train&&m.from[0]===b.RF)){const L=b.railLost[0];pre=[[{from:b.RF+'8',to:b.RF+'1',c:'r'}],`🚂 Поїзд проїде по лінії <b>${b.RF}</b> ${b.TL<=1?'одразу після твого ходу':'після ходу суперника'}: ${NAME[L.t]} на ${L.sq} ${L.run?'загине, якщо не тікати. Але є дещо краще…':'однаково не встигне втекти.'}`,{[L.sq]:'pick'}]}
    else if(W.train&&!m.special&&m.from[0]==='abcdefgh'[W.train.f]){const F=m.from[0];pre=[[{from:F+'8',to:F+'1',c:'r'}],`🚂 Поїзд от-от проїде по лінії <b>${F}</b>, а ${NAME[m.piece]} стоїть на рейках.`]}
    else if((()=>{const q=bubSafe(t0,c,m.from);return q})()){const q=bubSafe(t0,c,m.from),pc=t0.get(q),a=attackersOf(t0,q,op)[0];pre=[[{from:a.sq,to:q,c:'r'}],`🫧 ${cap(NAME[pc.type])} на <b>${q}</b> під ударом, але ${pc.type==='r'?'вона':'він'} у бульбашці: суперник може тільки лопнути її. Тож ${pc.type==='r'?'її':'його'} можна не рятувати.`,{[q]:'pick'}]}
    else if(ghostMelt(op)){const G=st.ghost;pre=[[],`👻 ${cap(NAME[G.type])}-привид на <b>${G.sq}</b> розтане ще до ходу суперника, тож ${G.type==='r'?'вона':'він'} нічого не захищає.`,{[G.sq]:'pick'}]}
    else if(b.TL<=1&&b.RF&&(()=>{for(let r=1;r<=8;r++){const pc=t0.get(b.RF+r);if(pc&&pc.color===op&&pc.type!=='k')return true}return false})()){let q=null;for(let r=1;r<=8;r++){const pc=t0.get(b.RF+r);if(pc&&pc.color===op&&pc.type!=='k'){q=b.RF+r;break}}const pc=t0.get(q);pre=[[{from:b.RF+'8',to:b.RF+'1',c:'r'}],`🚂 Поїзд проїде по лінії <b>${b.RF}</b> одразу після твого ходу й сам зіб'є ${ACC[pc.type]} на ${q}. Бити ${pc.type==='r'?'її':'його'} не треба: краще забрати щось інше.`,{[q]:'pick'}]}
    else if(W.pop)pre=[[],`🫧 ${cap(ACC[W.pop.p])} на ${W.pop.sq} у бульбашці: забрати ${W.pop.p==='r'?'її':'його'} зараз не вийде.`,{[W.pop.sq]:'pick'}];
    else if(m.piece!=='k'&&hangW(t0,m.from)){const a=attackersOf(t0,m.from,op)[0];if(a)pre=[[{from:a.sq,to:m.from,c:'r'}],`Зараз суперник може забрати ${ACC[m.piece]} на <b>${m.from}</b> (червона стрілка).`]}
    if(!pre&&!depDone){const B0=t0.board();for(let r=0;r<8&&!pre;r++)for(let f=0;f<8;f++){const q=B0[r][f];if(!q||q.color!==c||q.type==='k'||VAL[q.type]<3)continue;const sq=String.fromCharCode(97+f)+(8-r);
      if(sq!==m.from&&hangW(t0,sq)){const a=attackersOf(t0,sq,op)[0];if(a){pre=[[{from:a.sq,to:sq,c:'r'}],`Зараз під ударом ${ACC[q.type]} на <b>${sq}</b> (червона стрілка).`];break}}}}
    if(pre){show(new Chess(fen),null,pre[0],pre[2]||{[m.to]:'pick'});lines.push(pre[1]);say('');await sleep(1900);if(!alive())return}
    /* 2. the move itself */
    let t,mv=null;
    if(m.special||W.portal||W.pop){
      const fa=m.special?specialFen(m.from,m.to):W.pop?fen:(()=>{const x=new Chess(fen);x.move({from:m.from,to:m.to,promotion:m.promotion||'q'});return portalFen(x.fen(),m.to,W.portal)||x.fen()})();
      t=new Chess(fa||fen);
      if(W.pop){show(new Chess(fen),[m.from,m.to],[{from:m.from,to:m.to,c:'g'}],{[W.pop.sq]:'pick'});snd&&snd('move');lines.push(`1. ${cap(NAME[m.piece])} б'є по бульбашці…`);say('');await sleep(1500);if(!alive())return;
        show(t,null,[{from:m.to,to:m.from,c:'t'}],{});snd&&snd('move');lines.push(`…вона лопає, ${NAME[m.piece]} відскакує назад. Тепер ${ACC[W.pop.p]} знову можна брати.`)}
      else{show(t,[m.from,W.portal||m.to],[{from:m.from,to:m.to,c:'t'}].concat(W.portal?[{from:m.to,to:W.portal,c:'t'}]:[]),{});snd&&snd(m.captured?'capture':'move');
        lines.push(`1. ${m.special?`🌦 ${cap(NAME[m.piece])} ходить так, як дозволяє тільки погода`:`🌀 ${cap(NAME[m.piece])} стрибає в портал і виходить на <b>${W.portal}</b>`}${m.captured?` і забирає ${ACC[m.captured]}`:''}${t.in_checkmate()?' — <b>мат</b>':t.in_check()?' — шах':''}.`)}
      say('');await sleep(1700);if(!alive())return}
    else{
      t=new Chess(fen);mv=t.move({from:m.from,to:m.to,promotion:m.promotion||'q'});
      show(t,[m.from,m.to],[{from:m.from,to:m.to,c:b.storm?'t':'g'}],{});moveSound(mv,t);
      const bits=[];if(mv.captured)bits.push(`забираєш ${ACC[mv.captured]}`);if(t.in_checkmate())bits.push('<b>мат!</b>');else if(t.in_check())bits.push('шах');
      if(W.train&&m.from[0]==='abcdefgh'[W.train.f])bits.push('тікаєш з рейок');
      else if(m.piece!=='k'&&hangW(t0,m.from)&&!isHangingAt(t,m.to))bits.push(`${NAME[m.piece]} тікає з-під удару`);
      lines.push(`1. <b>${esc(mv.san)}</b>${bits.length?' — '+bits.join(', '):''}`);say('');await sleep(1600);if(!alive())return;
      /* 3. how it goes on (Stockfish's line): yours green, the opponent's red */
      if(b.pv&&b.pv.length>1&&!b.after&&!t.game_over()){
        for(const u of keyLine(t.fen(),b.pv.slice(1))){const x=t.move(uciObj(u));if(!x)break;const mine=x.color===c;
          show(t,[x.from,x.to],[{from:x.from,to:x.to,c:mine?'g':'r'}],{});moveSound(x,t);
          const bb=[];if(x.captured)bb.push(`${mine?'забираєш':'суперник забирає'} ${ACC[x.captured]}`);if(t.in_checkmate())bb.push('<b>мат!</b>');else if(t.in_check())bb.push('шах');
          lines.push(`${lines.filter(l=>/^\d/.test(l)).length+1}. <b>${esc(x.san)}</b> <span class="dim">${mine?'ти':'суперник'}</span>${bb.length?' — '+bb.join(', '):''}`);say('');
          await sleep(1400);if(!alive())return;if(t.game_over())break}}
    }
    /* the point in one line */
    const keyAll=(Q.why||[]).filter(x=>!/^Оцінка|^Як може|^Майже|^Інші ходи|^Наступний/.test(x)),mateL=keyAll.find(x=>/Це мат/.test(x));
    const key=(mateL?[mateL,...keyAll.filter(x=>x!==mateL)]:keyAll).slice(0,3);
    const gap=(Q.why||[]).find(x=>/єдиний/.test(x));
    say(`<div style="margin-top:6px"><b>Висновок:</b> ${(key.length?key:[(Q.why||[])[0]||'']).join(' ')}${gap&&!key.includes(gap)?' '+gap:''}</div>`);
  }
  board.render=function(a){this.qmarks=HQ&&!DEMO&&!RV&&VW==null&&this.g&&this.g.fen()===HQ.fen?{[HQ.sq]:HQ.k}:{};if(liveBadge&&!board.badge&&!RV&&VW==null&&this.g===g&&badgeOk(liveBadge.h))board.badge={sq:bsq(liveBadge.h),cls:liveBadge.cls};Board.prototype.render.call(this,a);decorate()};
  function decorate(){
    if(RV||VW!=null)return;
    for(let i=0;i<64;i++){const sq=board.idxToSq(i),d=board.sqs[i];
      /* the mated king stays lying on his square */
      if(st.dead===sq){const im=d.querySelector('img.pc');if(im){im.style.rotate='90deg';im.style.filter='grayscale(.9) brightness(.7)'}}
      if(st.frozen[sq])d.insertAdjacentHTML('beforeend','<span class="wxIce"></span>');
      if(st.train&&sq[0]===FILES[st.train.f])d.insertAdjacentHTML('beforeend',`<span class="wxRail${st.train.at-ply<=2?' hot':''}">${RAIL_SVG}</span>`);
      if(st.portals)st.portals.list.forEach((pr,k)=>{if(pr.includes(sq))d.insertAdjacentHTML('beforeend',`<span class="wxPort p${k}" style="animation-delay:-${Math.round(performance.now()%2600)}ms"></span>`)});
      {const sc=sunAt('w')===sq?'w':sunAt('b')===sq?'b':null;if(sc){const dl=`animation-delay:-${Math.round(performance.now()%2600)}ms`;d.insertAdjacentHTML('beforeend',`<span class="wxSun"></span><img class="wxSunK" src="${PIC(sc,'k')}" draggable="false" style="${dl}">`);const im=d.querySelector('img.pc');if(im){im.classList.add('wxSunPc');im.style.animationDelay=`-${Math.round(performance.now()%2600)}ms`}}}
      if(st.lane&&onLane(sq))d.insertAdjacentHTML('afterbegin',`<span class="wxLane ${st.lane.axis}"></span>`);
      if(st.bub&&st.bub[sq]){d.insertAdjacentHTML('beforeend',`<span class="wxBubW"><span class="wxBub" style="animation-delay:-${Math.round(performance.now()%3000)}ms"></span></span>`);
        /* a sliding piece takes its bubble along */
        const im=d.querySelector('img.pc'),bw=d.lastElementChild;if(im&&im.style.transition&&im.style.transition!=='none'){bw.style.transform=getComputedStyle(im).transform;bw.style.transition='none';bw.getBoundingClientRect();bw.style.transition=im.style.transition;bw.style.transform='none'}}
      if(st.dep&&st.dep.sq===sq)d.insertAdjacentHTML('beforeend',`<span class="wxDep">${DEP_SVG}</span>`);
      if(st.ghost&&st.ghost.sq===sq&&g.get(sq)){const n=Math.max(1,Math.ceil((st.ghost.until-ply)/2)),c=st.ghost.color,im=d.querySelector('img.pc'),dl=`animation-delay:-${Math.round(performance.now()%3200)}ms`;
        if(im){im.classList.add('wxGhostPc',c);im.style.animationDelay=`-${Math.round(performance.now()%3200)}ms`}
        d.title=`Привид ${GGEN(st.ghost)}: ще ${n} ${plural(n,'хід','ходи','ходів')}`;
        d.insertAdjacentHTML('beforeend',`<span class="wxGhostM" style="${dl}"></span><span class="wxGhostT ${c}">${GHOST_SVG}<b>${n}</b></span>`)}
      if(st.rev&&st.rev[g.turn()]){const p=g.get(sq);if(p&&p.color===g.turn()&&p.type!=='k')d.insertAdjacentHTML('beforeend','<span class="wxRev"></span>')}
      /* pieces that castle or promote are drawn by moves.js meanwhile */
      if((st.hide&&st.hide.includes(sq))||(st.liveHide&&st.liveHide.includes(sq))){const im=d.querySelector('img.pc');if(im)im.style.visibility='hidden'}}
  }
  const names=()=>{
    if(opt.mode==='friend'){const top=board.flip?'w':'b',bot=board.flip?'b':'w';players(plHtml(top==='w'?'Білі':'Чорні','друг',top),plHtml(bot==='w'?'Білі':'Чорні','друг',bot))}
    else if(NETM)players(plHtml('Друг','🌐 по мережі',other(human)),plHtml('Ти','',human));
    else players(plHtml('Бот: '+L.n,'~'+L.elo,other(human)),plHtml('Ти','',human));
  };
  names();
  board.canMove=()=>VW==null&&!DEMO&&!busy&&!over&&me.alive&&!waitHost&&(opt.mode==='friend'||g.turn()===human);
  board.onMove=(m,noAnim)=>{if(!board.canMove())return;const mv=playMove(m);if(!mv)return;
    if(NETM){const o={t:'mv',u:mUci(mv),p:ply};lastOut=o;resends=0;outAt=Date.now();netSend(o);if(!HOST)waitHost=true}
    afterMove(mv,noAnim)};
  /* online: messages are processed strictly one after another */
  if(NETM){
    NET.handler=d=>{lastIn=Date.now();if(d.t==='hb'){onHb(d);return}if(d.t==='chat'){showLetter(String(d.m||'').slice(0,140),false);return}if(twNet(d))return;if(d.t==='rate'){if(d.R&&typeof d.i==='number'){RCACHE[d.i]=d.R;if(RWAIT[d.i])RWAIT[d.i](d.R)}return}if(HOST&&d.t==='lvc'){st.live&&st.live._poke.forEach(f=>f());return}if(!HOST&&['live','lvx','lvs','lve'].includes(d.t)){liveRemote(d);return}q=q.then(()=>onNet(d)).catch(e=>console.warn('net',e))};
    NET.onClose=()=>{if(!me.alive)return;if(!over){over=true;busy=false;render({h:'🔌 Друг відключився. Партію зупинено.',k:'bad'})}else foot()};
    /* heartbeat every 2.5 s: each side says how many moves it has. If the friend is one move behind and that move
       was mine, it got lost on the way (phone asleep, connection switched): send it again. */
    const hb=()=>{if(!me.alive){clearInterval(hbT);document.removeEventListener('visibilitychange',hbVis);return}if(document.hidden)return;/* (debug: sessionStorage.wxOld acts like an old version without heartbeat) */if(sessionStorage.wxOld)return;netSend({t:'hb',ply,busy:!!busy,v:MYV(),es:engScore()});oldPeer()};
    const hbVis=()=>{if(!document.hidden)hb()};
    hbT=setInterval(hb,2500);document.addEventListener('visibilitychange',hbVis);
  }
  /* a friend on an old version sends no heartbeat: warn once, and keep the game going without its help */
  const MYV=()=>typeof APP_VERSION==='string'?APP_VERSION:'';
  const verLess=(a,b)=>{const x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<3;i++){if((x[i]||0)!==(y[i]||0))return(x[i]||0)<(y[i]||0)}return false};
  function oldPeer(){
    if(!me.alive||over||peerV)return;const now=Date.now();
    if(!oldWarned&&now-netT0>9000){oldWarned=true;toast('⚠️ У друга стара версія тренера, тому ходи можуть губитися. Хай закриє сайт і відкриє його знову (або натисне Ctrl+F5).',9000)}
    if(busy)return;const peersTurn=g.turn()!==human;
    /* my move may have got lost: send it again a few times (an old version just answers with a sync) */
    if(lastOut&&peersTurn&&ply===lastOut.p+1&&resends<3&&now-outAt>[5000,10000,20000][resends]){resends++;netSend(lastOut)}
    /* guest waiting for the host's move for a long time: ask the host for the position */
    if(!HOST&&peersTurn&&now-lastIn>6000){lastIn=now;netSend({t:'sync?'})}
  }
  let peerEs=null;
  function onHb(d){
    if(typeof d.es==='number')peerEs=d.es;
    if(typeof d.v==='string'&&d.v){if(!peerV&&d.v!==(MYV())){const mine=MYV();toast(`⚠️ У вас різні версії тренера (у тебе ${mine}, у друга ${d.v}). ${verLess(d.v,mine)?'Хай друг':'Ти'} закриє сайт і відкриє знову, щоб ходи не губилися.`,9000)}peerV=d.v}
    if(!me.alive||over||busy||typeof d.ply!=='number')return;
    if(lastOut&&d.ply===lastOut.p&&ply===lastOut.p+1){netSend(lastOut);return}
    if(!HOST&&waitHost&&d.ply===ply&&!d.busy)netSend({t:'sync?'});
  }
  async function onNet(d){
    if(!me.alive)return;
    if(d.t==='mv'){if(over)return;if(typeof d.p==='number'&&d.p!==ply){if(d.p<ply)return;if(!HOST)netSend({t:'sync?'});else sendReady();return}const mv=playMove(uciObj(d.u));if(!mv){if(!HOST)netSend({t:'sync?'});else sendReady();return}if(!HOST)waitHost=true;await afterMove(mv)}
    else if(d.t==='ev'&&!HOST){await showEvent(d.k,d.res)}
    else if(d.t==='ready'&&!HOST){/* the host's move itself got lost: play it from here, so the board and history stay right */if(d.lm&&d.ply===ply+1&&!over){const mv=playMove(uciObj(d.lm));if(mv){await afterMove(mv);if(!me.alive)return}}if(d.fen&&d.fen!==g.fen()){g=new Chess(d.fen);board.set(g)}if(typeof d.ply==='number')ply=d.ply;nextAt=d.nextAt;upcoming=EVENTS[d.upcoming]?d.upcoming:null;if('twist' in d)st.twist=TWISTS[d.twist]?d.twist:null;if(Array.isArray(d.forecast))setForecast(d.forecast);waitHost=false;busy=false;if(!over){if(!checkOver())render()}}
    else if(d.t==='sync?'&&HOST){sendReady()}
    else if(d.t==='resign'){finish(human,'Друг здався. Ти переміг!')}
    else if(d.t==='bye'){if(!over){over=true;busy=false;render({h:'Друг вийшов з партії.',k:'bad'})}}
  }
  /* online guest: the host runs the live event, this side only draws it */
  function liveRemote(d){
    if(!me.alive||RV)return;
    if(d.t==='live'){const ev=EVENTS[d.k];if(!ev||!ev.live||!ev.view)return;if(st.live)try{st.live.cleanup()}catch(e){}
      const A=liveApi(d.k);st.live=A;A.v=ev.view(A);S.storm.seen[d.k]=(S.storm.seen[d.k]||0)+1;save();
      log.push({e:`${ev.i} ${esc(ev.n)}`,h:H.length});H.push({ev:d.k,i:ev.i,note:ev.n,fen:g.fen()});render({h:`${ev.i} <b>${ev.n}</b><br>${esc(ev.d)}`,k:'warn'});return}
    const A=st.live;if(!A)return;
    if(d.t==='lvx'){const a=d.a||[];
      if(d.c==='@say')return A.sayL(...a);if(d.c==='@log')return A.logL(a[0]);if(d.c==='@flash')return A.flashL(...a);if(d.c==='@banner'){A.bannerL(...a);return}
      const f=A.v&&A.v[d.c];if(!f)return;if(f.now){try{f(...a)}catch(e){console.warn(e)}return}A.q=A.q.then(()=>f(...a)).catch(e=>console.warn('live view',e))}
    else if(d.t==='lvs'){if(VW!=null)exitView();if(d.fen!==g.fen()){g=new Chess(d.fen);board.last=null;board.arrows=[];board.badge=null;board.skipAnim=!d.slide;board.animDur=d.slide||null;board.set(g);board.animDur=null}if(d.note)A.logL(d.note);if(!checkOver()){if(g.in_check())snd&&snd('check');if(!busy)render()}}
    else if(d.t==='lve'){A.q.then(()=>{A.cleanup();if(st.live===A)st.live=null;if(me.alive&&!over){board.render();if(!busy)render()}})}
  }
  /* ---- letters: the chat of an online game, delivered as sealed scrolls ---- */
  const QUICK=[['♞','Хитро!'],['♛','Сильний хід!'],['♟','Ой…'],['♜','Тримайся!'],['♝','Гарна гра!'],['♚','Обережно, король!']];
  const recS=(n,v)=>{try{window.STORM_MATE&&STORM_MATE.sample(ac,n,v)}catch(e){}};
  let letters={mine:null,them:null};
  function showLetter(text,mine){
    if(!me.alive)return;const side=mine?'mine':'them';if(letters[side])letters[side].remove();
    const col=mine?human:other(human),br=$('#board').getBoundingClientRect();
    const el=document.createElement('div');el.className='wxLetter';
    el.innerHTML=`<div class="rod"></div><div class="paper"><span class="chk"></span><div class="from">${mine?'Твій лист':'Лист від друга'}</div><div class="txt">${esc(text)}</div><div class="seal ${col}">${col==='w'?'♔':'♚'}</div></div><div class="rod"></div>`;
    document.body.appendChild(el);const w=el.offsetWidth,h=el.offsetHeight;
    el.style.left=Math.max(6,Math.min(innerWidth-w-6,br.left+br.width/2-w/2+(mine?br.width*.08:-br.width*.08)))+'px';
    el.style.top=Math.max(6,Math.min(innerHeight-h-6,mine?br.bottom-h-br.height*.06:br.top+br.height*.06))+'px';
    letters[side]=el;recS('chat_scroll',.75);setTimeout(()=>recS('chat_seal',.9),780);
    const close=()=>{if(!el.isConnected)return;el.classList.add('out');setTimeout(()=>{el.remove();if(letters[side]===el)letters[side]=null},620)};
    el.onclick=close;setTimeout(close,6500+Math.min(6000,text.length*70));
    log.push({e:`✉ ${mine?'Ти':'Друг'}: ${esc(text)}`});if(!busy&&!RV)render()}
  function sendLetter(text){text=String(text||'').replace(/\s+/g,' ').trim().slice(0,140);if(!text||!NETM)return;netSend({t:'chat',m:text});showLetter(text,true)}
  function openQuill(){
    if($('.wxQuill:not(.out)'))return;const br=$('#board').getBoundingClientRect(),q=document.createElement('div');q.className='wxQuill';
    const ORN='<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 36V10a6 6 0 0 1 6-6h26"/><path d="M9 31V14a5 5 0 0 1 5-5h17"/><path d="M4 18c6 0 8 3 8 8M18 4c0 6 3 8 8 8"/><circle cx="16" cy="16" r="2.6" fill="currentColor"/></svg>';
    q.innerHTML=`<div class="rod"></div><div class="sheet"><div class="wm"></div>${['tl','tr','bl','br'].map(c=>`<span class="orn ${c}">${ORN}</span>`).join('')}<div class="ribbon"><b>♔</b>Королівська депеша</div><button class="x" title="Закрити">×</button>
      <div class="line"><span class="quill"><svg viewBox="0 0 32 32" width="30" height="30"><path d="M28 3C17 5 9 13 6 24l2 2C19 23 27 15 28 3z" fill="#f7f1e3" stroke="#8a5a1e" stroke-width="1.2"/><path d="M27 4L9 22" stroke="#b89055" stroke-width="1.1" fill="none"/><path d="M12 16l4 1M15 12l4 1.2M18 9l3.5 1" stroke="#c9a46a" stroke-width=".9" fill="none"/><path d="M7.5 24.5L3 30l5.5-4z" fill="#2a1708"/></svg></span><input maxlength="140" placeholder="Напиши кілька слів…"><span class="cnt">0/140</span><button class="seal send" title="Надіслати"><i>${human==='b'?'♚':'♔'}</i></button></div>
      <div class="sub">або швидкий хід словом</div>
      <div class="qk">${QUICK.map(([g2,t],i)=>`<button data-q="${i}"><span class="md">${g2}</span>${t}</button>`).join('')}</div></div><div class="rod"></div>`;
    document.body.appendChild(q);const w=q.offsetWidth,h=q.offsetHeight;q.style.left=Math.max(6,Math.min(innerWidth-w-6,br.left+br.width/2-w/2))+'px';q.style.top=Math.max(6,Math.min(innerHeight-h-6,br.top+br.height/2-h/2))+'px';
    const inp=q.querySelector('input'),cnt=q.querySelector('.cnt');let gone=false;const done=()=>{if(gone)return;gone=true;document.removeEventListener('keydown',kd,true);q.classList.add('out');setTimeout(()=>q.remove(),450)};
    inp.oninput=()=>{cnt.textContent=inp.value.length+'/140'};recS('chat_scroll',.6);
    const send=t=>{sendLetter(t);done()};
    const kd=e=>{if(e.key==='Escape'){e.stopPropagation();done()}};document.addEventListener('keydown',kd,true);
    inp.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter')send(inp.value)};
    q.querySelector('.send').onclick=()=>send(inp.value);q.querySelector('.x').onclick=done;
    q.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{const[g2,t]=QUICK[+b.dataset.q];send(g2+' '+t)});
    me.closeQuill=done;setTimeout(()=>inp.focus(),300)}
  function sendReady(){if(HOST)netSend({t:'ready',ply,fen:g.fen(),nextAt,upcoming,forecast,twist:st.twist||null,lm:lastOut&&lastOut.p===ply-1?lastOut.u:null})}

  /* ---- looking back through the game: every move and every weather event is a step ---- */
  function timeline(){
    const tl=[];const first=H.find(x=>x.mv);tl.push({fen:first?first.fenB:(H[0]&&H[0].fen)||g.fen(),last:null,label:'Початок партії',h:-1});
    H.forEach((x,i)=>{if(x.mv){const n=+x.fenB.split(' ')[5];tl.push({fen:x.fenA,last:[x.mv.from,x.mv.to],label:`${x.mv.color==='w'?n+'.':n+'…'} ${x.mv.san}`,h:i})}
      else if(x.fen)tl.push({fen:x.fen,last:null,label:`${x.i} ${x.note}`,h:i,ev:true})});
    return tl}
  function viewAt(i){
    if(RV)return;if(DEMO)demoEnd();const tl=timeline();if(i==null||i>=tl.length-1){exitView();return}i=Math.max(0,i);
    if(VW==null)liveLast=board.last;VW=i;const e=tl[i];
    board.g=new Chess(e.fen);board.sel=null;board.last=e.last;board.arrows=[];board.badge=null;board.skipAnim=true;Board.prototype.render.call(board);
    render();
  }
  function exitView(){if(VW==null)return;VW=null;board.g=g;board.sel=null;board.last=liveLast;board.skipAnim=true;board.render();if(!RV)render()}
  function histStep(d){const tl=timeline();const cur=VW==null?tl.length-1:VW;viewAt(cur+d)}
  const histKey=e=>{if(RV||!me.alive)return;if(DEMO){if(e.key==='Escape')demoEnd();return}const t=e.target;if(t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.isContentEditable))return;
    if(e.key==='ArrowLeft'){histStep(-1);e.preventDefault()}else if(e.key==='ArrowRight'){histStep(1);e.preventDefault()}else if(e.key==='Escape'&&VW!=null)exitView()};
  document.addEventListener('keydown',histKey);
  function render(msg){
    if(RV)return;if(!msg&&DEMO&&DMSG)msg=DMSG;
    const turnTxt=over?'':opt.mode==='friend'?`Хід ${g.turn()==='w'?'білих':'чорних'}`:g.turn()===human?(waitHost?'Синхронізація…':'Твій хід'):NETM?'Хід друга…':'Бот думає…';
    const eff=[];if(st.hint)eff.push(`💡 підказка чекає на ${st.hint.c==='w'?'білих':'чорних'}`);const fz=Object.keys(st.frozen);if(fz.length)eff.push(`❄ замерзли: ${fz.join(', ')}`);if(st.sun){const a=[sunAt('w')?`білі ${sunAt('w')}`:'',sunAt('b')?`чорні ${sunAt('b')}`:''].filter(Boolean);if(a.length)eff.push(`☀ сонце: ${a.join(', ')} (наступний хід ще й як король)`)}if(st.lane){const n=Math.max(1,Math.ceil((st.lane.until-ply)/2));eff.push(`🌈 доріжка: ${st.lane.axis==='r'?st.lane.idx+1+'-а горизонталь':'вертикаль '+FILES[st.lane.idx]}, ще ${n} ${plural(n,'хід','ходи','ходів')}`)}if(st.bub&&Object.keys(st.bub).length)eff.push(`🫧 бульбашки: ${Object.keys(st.bub).join(', ')}`);if(st.train){const n=Math.max(1,Math.ceil((st.train.at-ply)/2));eff.push(`🚂 поїзд на вертикалі <b>${FILES[st.train.f]}</b> через ${n} ${plural(n,'хід','ходи','ходів')}`)}if(st.dep){const n=Math.max(1,Math.ceil((st.dep.until-ply)/2));eff.push(`🎰 деп на <b>${st.dep.sq}</b>: ще ${n} ${plural(n,'хід','ходи','ходів')}`)}if(st.portals){const n=Math.max(1,Math.ceil((st.portals.until-ply)/2));eff.push(`🌀 портали: ще ${n} ${plural(n,'хід','ходи','ходів')}`)}if(st.ufo)eff.push(`🛸 НЛО повернеться через ${Math.max(1,Math.ceil((st.ufo.at-ply)/2))} хід`);if(st.crow){const n=Math.max(1,Math.ceil((st.crow.at-ply)/2));eff.push(`🐦 ворона несе ${GCOL(st.crow.p)} ${PACC[st.crow.p.type]}, поверне через ${n} ${plural(n,'хід','ходи','ходів')}`)}if(st.ghost){const n=Math.max(1,Math.ceil((st.ghost.until-ply)/2));eff.push(`👻 привид ${GGEN(st.ghost)} на <b>${st.ghost.sq}</b>: ще ${n} ${plural(n,'хід','ходи','ходів')}`)}if(st.rev){const a=[st.rev.w?'білі':'',st.rev.b?'чорні':''].filter(Boolean).join(' і ');eff.push(`🔄 перевертання: ${a} наступним ходом можуть бити свої фігури`)}
    const left=Math.max(0,nextAt-ply);
    $('#pb').innerHTML=`${msg?`<div id="coachBox"></div>`:''}
      ${upcoming&&!over?`<div class="wxOmen">${EVENTS[upcoming].omen}<div class="small mut" style="margin-top:3px">Щось насувається…</div></div>`:''}
      <div class="card wxRadio"><h4>📻 Прогноз погоди</h4>${forecast.map(k=>`<div class="wxEv"><span class="i">${EVENTS[k].i}</span><div style="flex:1"><b>${EVENTS[k].n}</b> <span class="tag" style="background:${RAR[EVENTS[k].rar].col};color:#111">${RAR[EVENTS[k].rar].n}</span><div class="small mut">${EVENTS[k].d}</div></div></div>`).join('')}
        <div class="small" style="margin-top:6px;opacity:.8">${over?'':left<=1?'⚠ Погода зміниться після наступного ходу!':`Наступна зміна погоди приблизно через ${Math.ceil(left/2)} ${plural(Math.ceil(left/2),'хід','ходи','ходів')}.`}${over||opt.gallery?'':(n=>`<br>📻 Новий прогноз через ${n} ${plural(n,'хід','ходи','ходів')}.`)(Math.ceil((FC_EVERY-ply%FC_EVERY)/2))}${over||opt.gallery||st.twist?'':(n=>`<br>🎴 Сюрприз погоди через ${n} ${plural(n,'хід','ходи','ходів')}.`)(Math.ceil((TW_EVERY-ply%TW_EVERY)/2))}</div></div>
      ${st.twist&&!over?`<div class="wxOmen wxTwOmen" style="--rc:${RAR[TWISTS[st.twist].rar].col}">${TWISTS[st.twist].i} <b>${TWISTS[st.twist].n}</b> <span class="tag" style="background:${RAR[TWISTS[st.twist].rar].col};color:#111">${RAR[TWISTS[st.twist].rar].n}</span><div class="small mut" style="margin-top:3px">${TWISTS[st.twist].s}</div></div>`:''}
      ${eff.length?`<div class="card small">${eff.join('<br>')}</div>`:''}
      <div class="card"><h4>${turnTxt||'Партія'}</h4>${(()=>{const tl=timeline();if(tl.length<2)return'';const cur=VW==null?tl.length-1:VW;const e=tl[cur];
          return`<div class="wxNav"><button class="btn g sm" data-nv="0" title="На початок">⏮</button><button class="btn g sm" data-nv="-1" title="Назад (←)">◀</button><span class="wxNavT">${VW==null?'Зараз':`${cur} / ${tl.length-1}`}</span><button class="btn g sm" data-nv="1" title="Вперед (→)">▶</button><button class="btn sm" data-nv="end" title="До гри">⏭</button></div>
          ${VW!=null?`<div class="wxPast">${e.ev?'Подія':'Хід'}: <b>${esc(e.label)}</b><div class="small mut">Ти дивишся минуле. Натисни ⏭, щоб повернутися до гри.</div></div>`:''}`})()}
        <div class="wxLog" id="wxLog">${log.map(x=>{const on=VW!=null&&x.h!=null&&timeline()[VW]&&timeline()[VW].h===x.h;const a=x.h!=null?` data-h="${x.h}" style="cursor:pointer${on?';outline:2px solid #ffd54f;border-radius:3px':''}"`:'';return x.e?`<div class="e"${a}>${x.e}${x.adm?` <button class="hintAll${x.openA?' on':''}" data-a="${log.indexOf(x)}" title="Адмінка: усі ходи, які порахувала підказка">${x.openA?'▴':'▾'}</button>${x.openA?`<div class="hintAllL">${x.adm.map((r,i)=>`<div class="r${i?'':' top'}" data-mv="${r.from}${r.to}"><div class="h"><b>${i+1}. ${esc(r.san)}</b><span class="sc">${r.cp>=0?'+':''}${(r.cp/100).toFixed(2)}</span><span class="dim">оцінка ${r.sc}</span></div>${r.tags.length?`<div class="tg">${r.tags.map(t=>`<span>${esc(t)}</span>`).join('')}</div>`:''}<div class="w">${r.why.map(w=>`<div>• ${w}</div>`).join('')}</div></div>`).join('')}</div>`:''}`:''}</div>`:`<span${a}>${x.s} </span>`}).join('')||'<span class="dim">Ходів ще немає</span>'}</div></div>`;
    if(msg)coachSay(msg.h,msg.k||'');{const hb=$('#hdBack');if(hb)hb.onclick=()=>demoEnd()}
    const lg=$('#wxLog');if(lg){const on=VW!=null&&lg.querySelector('[style*="outline"]');if(on)on.scrollIntoView({block:'nearest'});else lg.scrollTop=lg.scrollHeight}
    document.querySelectorAll('[data-nv]').forEach(b=>b.onclick=()=>{const v=b.dataset.nv;if(v==='end')exitView();else if(v==='0')viewAt(0);else histStep(+v)});
    document.querySelectorAll('#wxLog .hintAll').forEach(el=>el.onclick=ev=>{ev.stopPropagation();const x=log[+el.dataset.a];if(x){x.openA=!x.openA;render()}});
    document.querySelectorAll('#wxLog .hintAllL [data-mv]').forEach(el=>el.onclick=ev=>{ev.stopPropagation();if(DEMO||VW!=null)return;const u=el.dataset.mv;board.setArrows([{from:u.slice(0,2),to:u.slice(2,4),c:'b'}]);el.parentElement.querySelectorAll('.r').forEach(r=>r.classList.toggle('sel',r===el))});
    document.querySelectorAll('#wxLog [data-h]').forEach(el=>el.onclick=()=>{const h=+el.dataset.h;const tl=timeline();const i=tl.findIndex(e=>e.h===h);if(i>=0)viewAt(i)});
    foot();
  }
  function foot(){
    if(RV)return;
    if(over&&NETM){
      const alive=!!(NET.conn&&NET.conn.open);
      $('#pf').innerHTML=`<button class="btn" id="wxRev">📈 Розбір</button>`+(alive?`<button class="btn g sm" id="wxChat">✒ Лист</button>`:'')+(HOST&&alive?`<button class="btn" id="wxAgain">↻ Реванш (кольори міняються)</button>`:alive?`<div class="small mut" style="flex:1;align-self:center">Чекаємо, поки друг почне реванш…</div>`:'')+`<button class="btn g" id="wxMenu">Вийти</button>`;$('#pf').style.display='flex';
      if($('#wxAgain'))$('#wxAgain').onclick=()=>{const fc=makeForecast(false),na=Math.max(6,gap());netSend({t:'start',color:human,freq:opt.freq,forecast:fc,nextAt:na,showQ:opt.showQ});stop(true);CUR=StormRun({...opt,color:other(human),forecast:fc,nextAt:na})};
      if($('#wxChat'))$('#wxChat').onclick=openQuill;$('#wxMenu').onclick=()=>showView('storm');$('#wxRev').onclick=openReview;return}
    if(over&&!opt.gallery){$('#pf').innerHTML=`<button class="btn" id="wxRev">📈 Розбір партії</button><button class="btn g" id="wxAgain">↻ Ще раз</button><button class="btn g" id="wxMenu">Налаштування</button>`;$('#pf').style.display='flex';$('#wxAgain').onclick=()=>{stopCur();CUR=StormRun(opt)};$('#wxMenu').onclick=()=>showView('storm');$('#wxRev').onclick=openReview;return}
    if(opt.gallery){$('#pf').innerHTML=`<button class="btn" id="wxGal">🎬 Обрати анімацію</button><button class="btn g sm" id="wxGalX">Вийти</button>`;$('#pf').style.display='flex';$('#wxGal').onclick=()=>galleryPick();$('#wxGalX').onclick=()=>showView('storm');return}
    $('#pf').innerHTML=`${NETM?'<button class="btn sm" id="wxChat">✒ Лист</button>':''}${opt.mode==='friend'?'<button class="btn g sm" id="wxFlip">⇅ Перевернути</button>':''}<button class="btn g sm" id="wxResign">🏳 ${opt.mode==='friend'?'Закінчити':'Здатися'}</button>`;
    $('#pf').style.display='flex';
    if($('#wxChat'))$('#wxChat').onclick=openQuill;
    if($('#wxFlip'))$('#wxFlip').onclick=()=>{board.flip=!board.flip;board.render();names()};
    $('#wxResign').onclick=()=>{if(busy)return;if(NETM)netSend({t:'resign'});finish(opt.mode==='friend'?null:other(human),opt.mode==='friend'?'Партію закінчено.':'Ти здався.')};
  }
  function checkOver(){
    if(!allMoves().length){if(g.in_check()){const w=other(g.turn());finish(w,`Мат! ${w==='w'?'Білі':'Чорні'} перемогли.`)}else finish(null,'Пат. Нічия.');return true}
    if(g.insufficient_material()){finish(null,'Недостатньо матеріалу. Нічия.');return true}
    if(g.in_threefold_repetition()||g.in_draw()){finish(null,'Нічия.');return true}
    return false;
  }
  function finish(winner,txt){
    if(over)return;over=true;busy=false;
    S.storm.games++;save();
    const ev=log.filter(x=>x.e).length;
    let h=`<b>${txt}</b><div class="small mut" style="margin-top:4px">Подій погоди за партію: ${ev}. Натисни «📈 Розбір», щоб побачити, як ти зіграв.</div>`;
    if(opt.mode==='bot'||NETM){if(winner===human){h='🏆 '+h;confetti&&confetti();addXP&&addXP(30,'Перемога в бурі')}else if(winner)h='😵 '+h}
    snd&&snd(winner?'win':'move');
    render({h,k:winner===human||!winner?'good':'bad'});
  }
  async function afterMove(mv,noAnim){
    if(VW!=null)exitView();busy=true;
    {const fenA=g.fen();let fenB=mv.fenB;if(!mv.special){g.undo();fenB=g.fen();g.move({from:mv.from,to:mv.to,promotion:mv.promotion})}const pt=portalExit(mv),bubB=st.bub?Object.keys(st.bub):[];const h={fenB,fenA,mv,wx:{p:ply,train:st.train?{f:st.train.f,at:st.train.at}:null,frozen:{...st.frozen},bubB,bubA:bubB.filter(q=>q!==mv.to).map(q=>q===mv.from?mv.to:q),dep:st.dep?st.dep.sq:null,portal:pt||null,ghost:st.ghost?{...st.ghost}:null}};H.push(h);if(showQ&&!pt)h.rp=liveRate(h)}
    {const n=+g.fen().split(' ')[5];log.push({s:(mv.color==='w'?n+'.':(n-1)+'…')+' '+mv.san,h:H.length-1})}
    if(st.frozen[mv.to])delete st.frozen[mv.to];
    ply++;
    if(st.sun&&st.sun[mv.color]!==undefined){st.sun[mv.color]=null;if(!st.sun.w&&!st.sun.b)st.sun=null}
    if(st.hint&&st.hint.c===mv.color&&(st.hint.shown||((opt.mode==='bot'||NETM)&&mv.color!==human)))st.hint=null;
    if(st.rev&&st.rev[mv.color]){st.rev[mv.color]=false;if(!st.rev.w&&!st.rev.b)st.rev=null}
    if(st.lane&&ply>=st.lane.until){st.lane=null;log.push({e:'🌈 Райдуга розтанула.'})}
    if(st.bub&&ply>=st.bubUntil){st.bub=null;log.push({e:'🫧 Бульбашки полопались самі.'})}
    if(!TORNADO.epic&&ply>=tornadoAt){TORNADO.epic=true;log.push({e:'🌪 Торнадо стало епічним: тепер воно випадає частіше.'})}
    for(const k of Object.keys(st.frozen)){st.frozen[k]--;if(st.frozen[k]<=0)delete st.frozen[k]}
    board.last=[mv.from,mv.to];board.arrows=[];board.badge=null;liveBadge=null;
    /* castling and promotion have their own animation: no sliding, the real pieces stay hidden until it ends */
    if(window.STORM_MOVES&&STORM_MOVES.ready()){const r=mv.from[1];if(mv.flags.includes('k'))st.hide=['g'+r,'f'+r];else if(mv.flags.includes('q'))st.hide=['c'+r,'d'+r];else if(mv.flags.includes('p'))st.hide=[mv.to];if(st.hide)board.skipAnim=true}
    /* the bubble moves with its piece in the same render (unless this move hits a bubble) */
    const capB=(mv.flags||'').includes('e')?mv.to[0]+mv.from[1]:mv.to,bubHit=!!(st.bub&&mv.captured&&st.bub[capB]);
    if(!bubHit){moveBubble(mv);followMove(mv)}
    board.render(noAnim?undefined:[mv.from,mv.to]);moveSound(mv,g);
    /* the bubble will bounce the attacker home (same test as bubbleHit): the rating must know before it starts */
    if(bubHit){const hh=H[H.length-1];if(hh&&hh.mv===mv&&valid(mapOf(new Chess(hh.fenB)),other(mv.color),hh.fenB))hh.wx.pop={sq:capB,p:mv.captured}}
    if(bubHit){if(await bubbleHit(mv,H[H.length-1].fenB,noAnim)){if(!me.alive)return;render();sendReady();busy=false;if(opt.mode==='bot'&&g.turn()!==human)botMove();return}moveBubble(mv);followMove(mv);board.skipAnim=true;board.render()}
    if(st.live)st.live.moveFns.forEach(f=>{try{f(mv)}catch(e){console.warn(e)}});
    st.lastTo=mv.piece==='k'?null:mv.to;await teleport(mv,noAnim);if(!me.alive)return;
    {const hh=H[H.length-1];if(showQ&&hh&&hh.mv===mv&&hh.wx&&hh.wx.portal&&!hh.rp){hh.fenA=g.fen();hh.rp=liveRate(hh)}}
    if(st.portals&&ply>=st.portals.until){st.portals=null;log.push({e:'🌀 Портали закрилися.'});board.skipAnim=true;board.render()}
    if(st.dep&&ply>=st.dep.until&&st.lastTo!==st.dep.sq){st.dep=null;log.push({e:'🎰 Автомат зник.'});board.skipAnim=true;board.render()}
    await specialFx(mv,noAnim);
    if(checkOver()){sendReady();return}
    render();
    await weather();
    if(!me.alive||over){sendReady();return}
    unstick();
    busy=false;render();sendReady();showHint();
    if(opt.mode==='bot'&&g.turn()!==human)botMove();
    else if(opt.mode==='friend'&&opt.autoFlip){board.flip=g.turn()==='b';board.render();names()}
  }
  /* ---- moves that only the weather allows: one king step for a sunlit piece, rook rides along the rainbow ---- */
  function onLane(q){if(!st.lane)return false;const[f,r]=fr(q);return st.lane.axis==='r'?r===st.lane.idx:f===st.lane.idx}
  function specialFen(from,to){const m=mapOf(g),p=m[from];if(!p)return null;m[to]=p.type==='p'&&(to[1]==='1'||to[1]==='8')?{type:'q',color:p.color}:p;delete m[from];const f=valid(m,other(g.turn()),g.fen());if(!f||g.turn()!=='b')return f;const sp=f.split(' ');sp[5]=String((+sp[5]||1)+1);return sp.join(' ')}
  function specialTargets(from){
    const p=g.get(from);if(!p||p.color!==g.turn()||p.type==='k')return[];const out=new Set();
    const ok=to=>{const q=g.get(to);if(q&&(q.color===p.color||q.type==='k'))return false;if(p.type==='p'&&to[1]===(p.color==='w'?'1':'8'))return false;return true};
    if(sunAt(p.color)===from){const[f,r]=fr(from);for(let df=-1;df<=1;df++)for(let dr=-1;dr<=1;dr++){if(!df&&!dr)continue;const ff=f+df,rr=r+dr;if(ff<0||ff>7||rr<0||rr>7)continue;const to=sqN(ff,rr);if(ok(to))out.add(to)}}
    if(st.lane&&onLane(from)){const[f,r]=fr(from),dirs=st.lane.axis==='r'?[[1,0],[-1,0]]:[[0,1],[0,-1]];
      for(const[a,b]of dirs){let ff=f+a,rr=r+b;while(ff>=0&&ff<8&&rr>=0&&rr<8){const to=sqN(ff,rr),q=g.get(to);if(q){if(ok(to))out.add(to);break}if(ok(to))out.add(to);ff+=a;rr+=b}}}
    if(st.rev&&st.rev[p.color])ownHits(from,p).forEach(to=>out.add(to));
    const normal=new Set(g.moves({square:from,verbose:true}).map(m=>m.to));
    return[...out].filter(to=>!normal.has(to)&&specialFen(from,to)).map(to=>{const q=g.get(to);return{from,to,color:p.color,piece:p.type,captured:q?q.type:undefined,capColor:q?q.color:undefined,flags:q?'c':'n',san:'',special:true,promotion:p.type==='p'&&(to[1]==='1'||to[1]==='8')?'q':undefined}})}
  /* reverse: the squares of own pieces (not the king, not in a bubble) this piece attacks the way it captures */
  function ownHits(from,p){const[f,r]=fr(from),out=[];const own=(ff,rr)=>{if(ff<0||ff>7||rr<0||rr>7)return null;const q=sqN(ff,rr),x=g.get(q);return{q,x}};
    const take=o=>{if(o&&o.x&&o.x.color===p.color&&o.x.type!=='k'&&!(st.bub&&st.bub[o.q]))out.push(o.q)};
    if(p.type==='p'){const d=p.color==='w'?1:-1;take(own(f-1,r+d));take(own(f+1,r+d))}
    else if(p.type==='n')[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]].forEach(([a,b])=>take(own(f+a,r+b)));
    else{const dirs=[];if(p.type!=='b')dirs.push([1,0],[-1,0],[0,1],[0,-1]);if(p.type!=='r')dirs.push([1,1],[1,-1],[-1,1],[-1,-1]);
      for(const[a,b]of dirs){let ff=f+a,rr=r+b;while(ff>=0&&ff<8&&rr>=0&&rr<8){const o=own(ff,rr);if(o.x){take(o);break}ff+=a;rr+=b}}}
    return out}
  /* plays a normal move, or one of the weather moves; returns the move or null */
  function playMove(o){
    if(bubBlocked(o.from,o.to))return null;
    const mv=g.move(o);if(mv)return mv;
    const sp=specialTargets(o.from).find(m=>m.to===o.to);if(!sp)return null;
    const fenB=g.fen(),fen=specialFen(sp.from,sp.to);if(!fen)return null;
    const how=sp.capColor===sp.color?'🔄':sunAt(sp.color)===sp.from&&Math.max(Math.abs(fr(sp.from)[0]-fr(sp.to)[0]),Math.abs(fr(sp.from)[1]-fr(sp.to)[1]))===1?'☀':'🌈';
    g=new Chess(fen);board.g=g;return{...sp,fenB,san:(sp.piece==='p'?'':sp.piece.toUpperCase())+(sp.captured?'x':'')+sp.to+how}}

  /* bubbles follow their pieces */
  /* the sunlit piece of a colour, or null: the glow and the king step both ask this, so they can never disagree */
  function sunAt(c){const s=st.sun&&st.sun[c];if(!s)return null;const p=g.get(s);if(!p||p.color!==c||p.type==='k'||p.type==='q'||(st.sunT&&st.sunT[c]&&st.sunT[c]!==p.type))return null;return s}
  /* a move: what it captured goes to the graveyard (a ghost just vanishes), and the ghost follows its own moves */
  function followMove(mv){
    if(mv.captured){const cs=(mv.flags||'').includes('e')?mv.to[0]+mv.from[1]:mv.to;
      if(st.ghost&&st.ghost.sq===cs)st.ghost=null;else st.grave.push({type:mv.captured,color:mv.capColor||other(mv.color)})}
    if(st.ghost&&st.ghost.sq===mv.from){st.ghost.sq=mv.to;if(mv.promotion)st.ghost.type=mv.promotion}}
  function followCh(ch){
    for(const c of ch)if(c.t==='kill'){if(st.ghost&&st.ghost.sq===c.sq)st.ghost=null;else if(c.p&&c.p.type!=='k'&&c.how!=='crow'&&c.how!=='zap'&&c.how!=='ghost'&&c.how!=='crown')st.grave.push({type:c.p.type,color:c.p.color})}
    if(st.ghost){const m=ch.find(c=>c.t==='move'&&c.from===st.ghost.sq);if(m)st.ghost.sq=m.to}
if(st.sun)for(const c of['w','b']){const s=st.sun[c];if(!s)continue;if(ch.some(x=>x.t==='kill'&&x.sq===s)){st.sun[c]=null;continue}const m=ch.find(x=>x.t==='move'&&x.from===s);if(m)st.sun[c]=m.to}
    if(!st.bub)return;const nb={};for(const k of Object.keys(st.bub)){if(ch.some(c=>c.t==='kill'&&c.sq===k&&c.how!=='crown'))continue;const m=ch.find(c=>c.t==='move'&&c.from===k);nb[m?m.to:k]=1}st.bub=nb}
  function moveBubble(mv){if(!st.bub)return;if(st.bub[mv.from]){delete st.bub[mv.from];st.bub[mv.to]=1}
    if((mv.flags||'').match(/[kq]/)&&mv.piece==='k'){const r=mv.from[1],a=mv.flags.includes('k')?['h'+r,'f'+r]:['a'+r,'d'+r];if(st.bub[a[0]]){delete st.bub[a[0]];st.bub[a[1]]=1}}}
  /* the square a move would capture on (en passant included), or null */
  function capSq(from,to){const p=g.get(from);if(!p)return null;if(g.get(to))return to;if(p.type==='p'&&to===g.fen().split(' ')[3])return to[0]+from[1];return null}
  /* a bubbled piece can never be taken: if the attacker could not bounce back (its king would stay in check), the move is simply not allowed */
  function bubBlocked(from,to){if(!st.bub)return false;const c=capSq(from,to);if(!c||!st.bub[c])return false;const p=g.get(from),q=g.get(c);if(!p||!q||q.color===p.color)return false;return!valid(mapOf(g),other(p.color),g.fen())}
  /* every move the side to move really has: normal ones and weather ones, minus the forbidden bubble captures */
  function allMoves(){const a=g.moves({verbose:true}).filter(m=>!bubBlocked(m.from,m.to));if(st.sun||st.lane||st.rev){const c=g.turn();for(const sq of Object.keys(mapOf(g)))if(g.get(sq).color===c)a.push(...specialTargets(sq).filter(m=>!bubBlocked(m.from,m.to)))}return a}
  /* a capture on a bubble: it pops, the attacker bounces back and the turn passes */
  async function bubbleHit(mv,fenB,noAnim){
    if(!st.bub||!mv.captured)return false;const cap=(mv.flags||'').includes('e')?mv.to[0]+mv.from[1]:mv.to;if(!st.bub[cap])return false;
    delete st.bub[cap];const back=valid(mapOf(new Chess(fenB)),other(mv.color),fenB);
    if(!back){log.push({e:`🫧 Бульбашка на ${cap} лопнула, але відскочити не можна: удар рахується.`});return false}
    if(!noAnim)await sleep(250);if(!me.alive)return true;
    const commit=()=>{if(g.fen()===back)return;g=new Chess(back);board.last=[mv.to,mv.from];board.skipAnim=true;board.set(g)};
    if(window.STORM_FX)try{await STORM_FX.play('pop',{res:{ch:[{t:'move',from:mv.to,to:mv.from,p:{type:mv.piece,color:mv.color}}],at:cap,victim:{type:mv.captured,color:other(mv.color)}},board,H:{noise,tone,SFX,ac},speed:1},commit)}catch(e){console.warn('fx',e)}
    commit();const note=`Бульбашка на ${cap} лопнула: удар не рахується, ${PNAME[mv.piece]} відскочив назад.`;log.push({e:'🫧 '+note,h:H.length});H.push({ev:'bubble',i:'🫧',note,fen:g.fen()});return true}

  /* the free twin of the portal a move lands on (kings never pass) */
  function portalExit(mv){
    if(!st.portals||mv.piece==='k'||(mv.flags||'').includes('p'))return null;
    for(const[a,b]of st.portals.list){const to=mv.to===a?b:mv.to===b?a:null;if(to)return g.get(to)?null:to}return null}
  /* the position after a move and the jump through the portal, or null if it would be illegal */
  function portalFen(fen,from,to){const t=new Chess(fen),m=mapOf(t);if(!m[from]||m[to])return null;m[to]=m[from];delete m[from];return valid(m,t.turn(),fen)}
  async function teleport(mv,noAnim){
    const to=portalExit(mv);if(!to)return;const fen=portalFen(g.fen(),mv.to,to);
    if(!fen){log.push({e:'🌀 Портал не спрацював.'});return}
    if(!noAnim)await sleep(330);if(!me.alive)return;
    const p={type:mv.promotion||mv.piece,color:mv.color},col=st.portals.list[0].includes(to)?0:1;
    const commit=()=>{if(g.fen()===fen||!me.alive)return;g=new Chess(fen);board.last=[mv.from,to];board.skipAnim=true;board.set(g);if(st.frozen[mv.to]){st.frozen[to]=st.frozen[mv.to];delete st.frozen[mv.to]}};
    if(window.STORM_FX)try{await STORM_FX.play('tele',{res:{ch:[{t:'move',from:mv.to,to,p}],col},board,H:{noise,tone,SFX,ac},speed:1},commit)}catch(e){console.warn('fx',e)}
    if(st.bub&&st.bub[mv.to]){delete st.bub[mv.to];st.bub[to]=1}
    if(st.ghost&&st.ghost.sq===mv.to)st.ghost.sq=to;
    commit();st.lastTo=to;const note=`${PNAME[p.type][0].toUpperCase()+PNAME[p.type].slice(1)}: портал ${mv.to} → ${to}`;
    log.push({e:'🌀 '+note,h:H.length});H.push({ev:'portal',i:'🌀',note,fen:g.fen()});if(g.in_check()&&!g.in_checkmate())snd&&snd('check')}

  /* a side whose only legal moves belong to frozen pieces gets them unfrozen */
  function unstick(){const ms=g.moves({verbose:true});if(ms.length&&ms.every(m=>st.frozen[m.from])){st.frozen={};board.render()}}

  /* can this event do something right now? */
  function okEv(k){return !(k==='train'&&st.train)&&!(k==='portal'&&st.portals)&&!(k==='dep'&&st.dep)&&!(k==='crow'&&st.crow)&&!(k==='ghost'&&(st.ghost||!st.grave.length))&&!(k==='kswap'&&!EVENTS.kswap.apply(mapOf(g),{turn:g.turn(),fen:g.fen()}))&&!(k==='coron'&&!EVENTS.coron.apply(mapOf(g),{turn:g.turn(),fen:g.fen(),ghost:st.ghost}))}
  async function weather(){
    if(NETM&&!HOST)return; /* the host decides the weather */
    if(!opt.gallery&&ply%FC_EVERY===0)setForecast(makeForecast(false,forecast));
    /* a piece stepped on the machine */
    if(st.dep&&st.lastTo===st.dep.sq&&g.get(st.dep.sq)){await runEvent('depSpin',{depSq:st.dep.sq});if(over||!me.alive)return}
    /* UFO brings its passenger back */
    if(st.ufo&&ply>=st.ufo.at){const p=st.ufo.p;st.ufo=null;await runEvent('ufoBack',{ufoP:p});if(over||!me.alive)return}
    if(st.crow&&ply>=st.crow.at){const r=EVENTS.crowBack.apply(mapOf(g),{turn:g.turn(),fen:g.fen(),crowP:st.crow.p});if(r){await runEvent('crowBack',{res:r});if(over||!me.alive)return}}
    if(st.ghost&&ply>=st.ghost.until){if(!g.get(st.ghost.sq))st.ghost=null;else{const r=EVENTS.ghostGone.apply(mapOf(g),{turn:g.turn(),fen:g.fen(),ghost:st.ghost});if(r){await runEvent('ghostGone',{res:r});if(over||!me.alive)return}}}
    if(st.train&&ply>=st.train.at){const t=st.train;await runEvent('trainGo',{train:t});if(over||!me.alive)return}
    /* rarity already decided what got into the forecast: from the forecast every event is equally likely */
    const pickEv=()=>{const a=forecast.filter(okEv);return rnd(a.length?a:forecast)};
    if(!opt.gallery&&ply>0&&ply%TW_EVERY===0&&!st.twist){st.twist=twPick();log.push({e:`${TWISTS[st.twist].i} ${TWISTS[st.twist].n}: ${TWISTS[st.twist].s}`});netSend&&NETM&&netSend({t:'tw',k:st.twist});snd&&snd('good');await twAnnounce(st.twist);if(!me.alive)return;render()}
    if(ply===nextAt-1&&!upcoming&&!st.twist){upcoming=pickEv();snd&&snd('click');render()}
    if(opt.gallery)return;
    if(st.live){if(ply>=nextAt)nextAt=ply+2;return}
    if(ply>=nextAt){let k=upcoming||pickEv(),extra={};upcoming=null;nextAt=ply+gap();
      /* a weather surprise changes only this one event */
      if(st.twist){const tw=st.twist;st.twist=null;busy=true;
        if(tw==='vote'){const r=await runVote(voteCards(k));if(!me.alive)return;if(r)k=r}
        else if(tw==='pick'){const r=await runPick();if(!me.alive)return;if(r)k=r}
        else{const r=await runLord();if(!me.alive)return;if(r){k=r.k;if(r.sq)extra={at:r.sq,lord:r.c}}}}
      await runEvent(k,extra)}
  }
  async function runEvent(k,extra){
    if(!me.alive)return;busy=true;const ev=EVENTS[k];
    if(ev.live){if(st.live)return;return startLive(k)}
    const fen=g.fen();const map0=mapOf(g);const turn=g.turn();
    const X={turn,fen,human:NETM?null:human,ufoP:extra.ufoP,train:extra.train||st.train,depSq:extra.depSq,crowP:extra.crowP,ghost:extra.ghost||st.ghost,grave:st.grave,test:extra.test,at:extra.at,lord:extra.lord};
    let res;
    /* the hint goes to whoever stands worse: the engine decides */
    /* it starts only on that side's turn, so the arrow shows at once: if the other side is to move, the event waits one move */
    if(k==='hint'&&!extra.res){let c=st.hintWait||null;st.hintWait=null;
      if(!c){try{const a=await Promise.race([evalFen(fen),sleep(2500).then(()=>null)]);if(a&&a.cp!=null)c=a.cp<0?turn:(turn==='w'?'b':'w')}catch(e){}if(!me.alive)return;if(!c)c=turn;
        if(c!==turn){st.hintWait=c;upcoming='hint';nextAt=ply+1;render();return}}
      c=turn;
      extra={...extra,res:{fen,ch:[],hint:{c},note:`Підказка дісталася ${c==='w'?'білим':'чорним'}: у них зараз гірша позиція. Зелена стрілка показує найкращий хід.`}}}
    res=extra.res||ev.apply(map0,X);
    if(!res)res={fen,ch:[],miss:true,note:`${ev.n} пройшов${k==='crow'?'ла':''} повз: на дошці нічого не змінилося.`};
    if(NETM)netSend({t:'ev',k,res});
    await showEvent(k,res);
  }
  /* ---- weather surprises: every 15 moves, they change how the NEXT event arrives ---- */
  function twPick(){const ks=Object.keys(TWISTS);const tot=ks.reduce((a,k)=>a+RAR[TWISTS[k].rar].w,0);let x=Math.random()*tot;for(const k of ks){x-=RAR[TWISTS[k].rar].w;if(x<=0)return k}return ks[0]}
  const oppC=c=>c==='w'?'b':'w',CN={w:'Білі',b:'Чорні'},CK={w:'♔',b:'♚'};
  const VAL={p:1,n:3,b:3,r:5,q:9,k:0};
  function matFor(fen,c){let v=0;for(const row of new Chess(fen).board())for(const p of row)if(p)v+=p.color===c?VAL[p.type]:-VAL[p.type];return v}
  /* how good an event result is for colour c (material only, a little noise) */
  function scoreRes(k,c,at,lord){const ev=EVENTS[k];if(!ev||ev.live)return Math.random()*.3;const fen=g.fen(),m=mapOf(g);let t=0;
    for(let i=0;i<3;i++){let r=null;try{r=ev.apply(m,{turn:g.turn(),fen,human:null,ghost:st.ghost,grave:st.grave,train:st.train,at,lord})}catch(e){}if(r)t+=matFor(r.fen,c)-matFor(fen,c)+(k==='hint'&&r.hint&&r.hint.c===c?.6:0)}
    return t/3+Math.random()*.25}
  function voteCards(k0){const ok=k=>EVENTS[k]&&!EVENTS[k].live&&!EVENTS[k].hidden&&okEv(k);const out=[];const add=k=>{if(out.length<3&&!out.includes(k)&&ok(k))out.push(k)};
    add(k0);shuffleA(forecast).forEach(add);let left=POOL.filter(k=>ok(k)&&!out.includes(k));while(out.length<3&&left.length){const k=wpick(left);out.push(k);left=left.filter(x=>x!==k)}return out}
  function twCss(){if(document.getElementById('wxTwCss'))return;const t=document.createElement('style');t.id='wxTwCss';t.textContent=`
  .wxTw{position:fixed;z-index:60;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;border-radius:6px;overflow:hidden;
    background:radial-gradient(ellipse at 50% 40%,rgba(30,22,12,.72),rgba(8,6,4,.9));animation:wxTwIn .35s ease-out;font-family:inherit}
  .wxTw.lord{background:none;justify-content:flex-start;pointer-events:none;animation:none}
  @keyframes wxTwIn{from{opacity:0}to{opacity:1}}
  .wxTwHead{color:#f3e3bd;font:700 clamp(15px,2.6vw,22px)/1.2 Georgia,serif;text-align:center;letter-spacing:.5px;text-shadow:0 2px 6px #000;padding:0 8px}
  .wxTwHead small{display:block;font:400 clamp(11px,1.6vw,13px)/1.3 inherit;font-family:system-ui,sans-serif;color:#cdbb95;letter-spacing:0;margin-top:3px}
  .wxTwCards{display:flex;gap:2.2%;width:94%;justify-content:center}
  .wxTwCard{position:relative;flex:1;max-width:32%;min-height:52%;padding:10px 7px 8px;border-radius:9px;cursor:pointer;text-align:center;color:#f5ead2;
    background:linear-gradient(160deg,#5a3c22,#3a2513 55%,#2a1a0d);border:2px solid var(--rc);box-shadow:0 0 0 2px #1a0f06,0 8px 20px rgba(0,0,0,.6),inset 0 0 18px rgba(0,0,0,.5);
    transform:translateY(30px) rotate(var(--rt,0deg));opacity:0;animation:wxTwDeal .45s cubic-bezier(.2,1.3,.4,1) forwards;transition:transform .2s,box-shadow .2s,opacity .3s,filter .3s}
  .wxTwCard::before{content:'';position:absolute;inset:4px;border-radius:6px;pointer-events:none;
    background:repeating-conic-gradient(rgba(255,255,255,.035) 0 25%,transparent 0 50%) 0 0/14px 14px;border:1px solid rgba(247,198,49,.25)}
  @keyframes wxTwDeal{to{transform:translateY(0) rotate(var(--rt,0deg));opacity:1}}
  .wxTwCard:hover{box-shadow:0 0 0 2px #1a0f06,0 0 18px var(--rc),inset 0 0 18px rgba(0,0,0,.5)}
  .wxTwCard .i{font-size:clamp(22px,4.4vw,38px);line-height:1.1;filter:drop-shadow(0 3px 4px #000)}
  .wxTwCard b{display:block;font:700 clamp(11px,1.8vw,15px)/1.2 Georgia,serif;margin:5px 0 4px;color:#ffe9b0}
  .wxTwCard .tag{font-size:10px;padding:1px 6px;border-radius:8px;color:#111;background:var(--rc)}
  .wxTwCard .d{font-size:clamp(9px,1.25vw,11.5px);line-height:1.3;color:#d9c9a6;margin-top:6px;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
  .wxTwVb{display:flex;gap:4px;justify-content:center;margin-top:7px}
  .wxTwVb button{position:relative;z-index:1;flex:1;font:600 11px system-ui;padding:4px 2px;border-radius:5px;border:1px solid #8a6a3a;background:#1d130a;color:#f3e3bd;cursor:pointer}
  .wxTwVb button.on{background:#f7c631;color:#111;border-color:#f7c631}
  .wxTwChips{position:absolute;top:-11px;right:-6px;display:flex;gap:3px}
  .wxTwChips span{width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-size:15px;background:#f7c631;color:#111;box-shadow:0 2px 6px #000;animation:wxTwPop .3s cubic-bezier(.2,1.6,.4,1)}
  .wxTwChips span.b{background:#2b2b2b;color:#fff;border:1px solid #f7c631}
  @keyframes wxTwPop{from{transform:scale(0)}to{transform:scale(1)}}
  .wxTwCard.peek{outline:3px dashed #9ad0ff;outline-offset:3px}
  .wxTwCard.peek::after{content:attr(data-pk);position:absolute;top:-12px;left:-6px;width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-size:14px;background:#9ad0ff;color:#111;box-shadow:0 2px 6px #000}
  .wxTwCard.hl{box-shadow:0 0 0 3px #fff,0 0 26px #f7c631;transform:translateY(-6px) scale(1.04)}
  .wxTwCard.win{box-shadow:0 0 0 3px #f7c631,0 0 40px #f7c631,0 0 80px rgba(247,198,49,.5);transform:translateY(-8px) scale(1.1);z-index:2}
  .wxTwCard.lose{opacity:.25;filter:grayscale(1);transform:translateY(14px) scale(.92)}
  .wxTwBar{width:70%;height:7px;border-radius:4px;background:rgba(255,255,255,.12);overflow:hidden;box-shadow:inset 0 1px 3px #000}
  .wxTwBar i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#ff5252,#f7c631 40%,#9ccc65);transform-origin:left}
  .wxTwMsg{color:#ffe9b0;font:600 clamp(12px,1.8vw,15px) system-ui;text-shadow:0 1px 4px #000;min-height:1.3em;text-align:center}
  .wxTwTop{pointer-events:none;margin-top:6px;padding:7px 14px;border-radius:9px;background:linear-gradient(160deg,rgba(70,20,40,.94),rgba(30,8,18,.94));border:2px solid #FF4081;
    box-shadow:0 0 24px rgba(255,64,129,.55);color:#ffe3ee;text-align:center;font:600 clamp(11px,1.7vw,14px)/1.3 system-ui;max-width:92%}
  .wxTwTop b{font:700 clamp(13px,2.2vw,18px) Georgia,serif;color:#fff}
  .wxTwGrid{position:absolute;inset:0;pointer-events:auto;cursor:crosshair}
  .wxTwGrid.wait{pointer-events:none}
  .wxTwCell{position:absolute;box-sizing:border-box;transition:background .12s}
  .wxTwCell.hv{background:rgba(255,64,129,.45);box-shadow:inset 0 0 0 2px #FF4081}
  .wxTwCell.no{background:rgba(60,60,60,.55);box-shadow:inset 0 0 0 2px #888;cursor:not-allowed}
  .wxTwCell.bad{background:rgba(229,57,53,.75);box-shadow:inset 0 0 0 3px #ff1744;animation:wxTwShake .35s}
  @keyframes wxTwShake{25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}
  .wxTwTop .no{display:block;color:#ff8a80;font-weight:700;margin-top:3px}
  .wxTwCell.pick{background:rgba(247,198,49,.6);box-shadow:inset 0 0 0 3px #fff;animation:wxTwPulse .35s ease-in-out 3 alternate}
  @keyframes wxTwPulse{to{background:rgba(255,64,129,.75)}}
  .wxTwAnn{position:fixed;z-index:61;display:grid;place-items:center;pointer-events:none}
  .wxTwAnn>div{padding:16px 24px;border-radius:12px;text-align:center;color:#fff;background:linear-gradient(160deg,#3d2816,#1c1209);border:3px solid var(--rc);
    box-shadow:0 0 40px var(--rc),0 10px 30px #000;animation:wxTwAnn 2s ease-in-out forwards;max-width:80%}
  .wxTwAnn .i{font-size:44px}.wxTwAnn b{display:block;font:700 22px Georgia,serif;margin:4px 0;color:#ffe9b0}.wxTwAnn small{font-size:13px;color:#e0cfa8}
  .wxTwAnn .tag{font-size:11px;padding:1px 7px;border-radius:8px;color:#111;background:var(--rc)}
  @keyframes wxTwAnn{0%{transform:scale(.3) rotateY(90deg);opacity:0}18%{transform:scale(1.08) rotateY(0);opacity:1}28%{transform:scale(1)}85%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(.9) translateY(-20px)}}
  .wxTwOmen{border-left:3px solid var(--rc)!important}
  .wxPkGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(clamp(74px,13%,110px),1fr));gap:5px;width:94%;max-height:58%;overflow:auto;padding:4px}
  .wxPk{position:relative;padding:6px 3px 5px;border-radius:7px;text-align:center;cursor:pointer;color:#f5ead2;background:linear-gradient(160deg,#5a3c22,#2a1a0d);border:2px solid var(--rc);
    box-shadow:0 3px 8px rgba(0,0,0,.6);transition:transform .15s,box-shadow .15s,opacity .3s,filter .3s;animation:wxTwPop .3s cubic-bezier(.2,1.4,.4,1) backwards}
  .wxPk.wait{cursor:default}
  .wxPkD .tap2{color:#f7c631;font-weight:700;margin-bottom:2px}
  /* phones: the board is ~360px, so all 16 tiles must fit without scrolling */
  @media (max-width:600px){.wxTw{gap:5px}.wxPkGrid{grid-template-columns:repeat(4,1fr);gap:3px;max-height:66%;padding:2px;width:97%}
    .wxPk{padding:3px 1px 2px;border-width:1.5px}.wxPk .i{font-size:15px}.wxPk b{font-size:8.5px;margin-top:1px}
    .wxTwCard{padding:8px 4px 6px}.wxTwVb button{padding:7px 2px}}
  @media (max-width:430px){.wxPkGrid{grid-template-columns:repeat(5,1fr)}.wxPk b{font-size:7.8px;letter-spacing:-.25px}}
  .wxPk .i{display:block;font-size:clamp(17px,3vw,26px);line-height:1.15}
  .wxPk b{display:block;font:700 clamp(9px,1.3vw,11.5px)/1.15 Georgia,serif;color:#ffe9b0;margin-top:2px}
  .wxPk.hv{transform:translateY(-3px) scale(1.06);box-shadow:0 0 0 2px #fff,0 0 18px var(--rc);z-index:1}
  .wxPk.win{transform:scale(1.15);box-shadow:0 0 0 3px #f7c631,0 0 30px #f7c631;z-index:2}
  .wxPk.lose{opacity:.2;filter:grayscale(1)}
  .wxPkD{width:90%;min-height:3.6em;color:#e6d6b2;font-size:clamp(10px,1.4vw,12.5px);line-height:1.35;text-align:center;text-shadow:0 1px 3px #000}
  .wxPkD b{color:#ffe9b0;font-family:Georgia,serif}.wxPkD .tag{font-size:10px;padding:1px 6px;border-radius:8px}`;document.head.appendChild(t)}
  function twBox(cls){twCss();const b=$('#board').getBoundingClientRect(),d=document.createElement('div');d.className=cls;Object.assign(d.style,{left:b.left+'px',top:b.top+'px',width:b.width+'px',height:b.height+'px'});document.body.appendChild(d);
    const pos=()=>{const r=$('#board').getBoundingClientRect();Object.assign(d.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'})};addEventListener('scroll',pos,true);addEventListener('resize',pos);
    d.kill=()=>{removeEventListener('scroll',pos,true);removeEventListener('resize',pos);d.remove()};return d}
  async function twAnnounce(k){const T=TWISTS[k];{const r0=$('#board').getBoundingClientRect();if(r0.top<0||r0.bottom>innerHeight){$('#board').scrollIntoView({block:'center'});await sleep(250)}}
    const d=twBox('wxTwAnn');d.innerHTML=`<div style="--rc:${RAR[T.rar].col}"><div class="i">${T.i}</div><b>${T.n}</b><span class="tag">${RAR[T.rar].n}</span><br><small>${T.s}</small></div>`;await sleep(2000);d.kill()}
  /* the live voting / lord screen, shared by host, guest, friend and bot games */
  let TWU=null;
  function voteUI(cards){
    if(TWU)TWU.close();const d=twBox('wxTw');const loc=opt.mode==='friend'?['w','b']:[human];const votes={w:null,b:null};
    d.innerHTML=`<div class="wxTwHead">✋ Голосування<small>${loc.length>1?'Кожен тисне свою кнопку на картці':'Тисни картку, яку хочеш'} · 3 секунди</small></div>
      <div class="wxTwCards">${cards.map((k,i)=>{const e=EVENTS[k];return`<div class="wxTwCard" data-k="${k}" style="--rc:${RAR[e.rar].col};--rt:${(i-1)*2.5}deg;animation-delay:${i*.12}s"><div class="wxTwChips"></div><div class="i">${e.i}</div><b>${e.n}</b><span class="tag">${RAR[e.rar].n}</span><div class="d">${e.d}</div>${loc.length>1?`<div class="wxTwVb">${loc.map(c=>`<button data-c="${c}">${CK[c]} ${CN[c]}</button>`).join('')}</div>`:''}</div>`}).join('')}</div>
      <div class="wxTwBar"><i></i></div><div class="wxTwMsg"></div>`;
    const card=k=>d.querySelector(`.wxTwCard[data-k="${k}"]`);let onVote=null,locked=false;
    const draw=()=>{d.querySelectorAll('.wxTwCard').forEach(el=>{const k=el.dataset.k;el.querySelector('.wxTwChips').innerHTML=['w','b'].filter(c=>votes[c]===k).map(c=>`<span class="${c}">${CK[c]}</span>`).join('');el.querySelectorAll('.wxTwVb button').forEach(b=>b.classList.toggle('on',votes[b.dataset.c]===k))})};
    const set=(c,k)=>{if(locked||!cards.includes(k))return;votes[c]=k;draw();snd&&snd('click');onVote&&onVote(c,k)};
    d.addEventListener('pointerdown',e=>{const el=e.target.closest('.wxTwCard');if(!el)return;e.preventDefault();const b=e.target.closest('button');let c=b?b.dataset.c:null;
      /* two players on one device: the left half of a card is White's vote, the right half Black's */
      if(!c){if(loc.length===1)c=loc[0];else{const r=el.getBoundingClientRect();c=e.clientX<r.left+r.width/2?'w':'b'}}if(loc.includes(c))set(c,el.dataset.k)});
    const bar=d.querySelector('.wxTwBar i');let onHv=null,lastHv=null;
    d.addEventListener('pointerover',e=>{const el=e.target.closest('.wxTwCard');const k=el?el.dataset.k:null;if(k!==lastHv&&loc.length===1){lastHv=k;onHv&&onHv(k)}});
    const peek=(c,k)=>{d.querySelectorAll('.wxTwCard').forEach(el=>{const on=el.dataset.k===k;el.classList.toggle('peek',on);if(on)el.dataset.pk=CK[c]})};
    const u=TWU={kind:'vote',votes,set,peek,hv(f){onHv=f},on(f){onVote=f},
      timer(ms){bar.style.transition='none';bar.style.transform='scaleX(1)';void bar.offsetWidth;bar.style.transition=`transform ${ms}ms linear`;bar.style.transform='scaleX(0)'},
      msg(t){d.querySelector('.wxTwMsg').innerHTML=t},
      async result(win,cand){locked=true;bar.style.transition='none';
        if(cand&&cand.length>1){u.msg(cand.length===3?'Ніхто не обрав: вирішує доля…':'Голоси розійшлись: кидаємо монетку…');const L=cand.length,N=12-(11%L)+cand.indexOf(win);
          for(let s=0;s<N;s++){d.querySelectorAll('.wxTwCard').forEach(el=>el.classList.toggle('hl',el.dataset.k===cand[s%cand.length]));snd&&snd('click');await sleep(70+s*s*2.2);if(!me.alive)return}
          d.querySelectorAll('.wxTwCard').forEach(el=>el.classList.remove('hl'))}
        d.querySelectorAll('.wxTwCard').forEach(el=>el.classList.add(el.dataset.k===win?'win':'lose'));u.msg(`Обрано: ${EVENTS[win].i} <b>${EVENTS[win].n}</b>`);snd&&snd('good');await sleep(1100)},
      close(){if(TWU===u)TWU=null;d.kill()}};
    return u}
  /* who wins: same card → it; two different → coin between them; one → coin with a random other; none → fate among all three */
  function voteWinner(cards,v){const a=[v.w,v.b].filter(Boolean);if(a.length===2&&a[0]===a[1])return{k:a[0],cand:null};
    let cand=a.length===2?a:a.length===1?[a[0],rnd(cards.filter(k=>k!==a[0]))]:cards.slice();cand=cards.filter(k=>cand.includes(k));return{k:rnd(cand),cand}}
  async function runVote(cards){
    if(!cards||cards.length<2)return cards&&cards[0];
    {const r0=$('#board').getBoundingClientRect();if(r0.top<0||r0.bottom>innerHeight){$('#board').scrollIntoView({block:'center'});await sleep(250)}}
    if(NETM)netSend({t:'vote',cards});const u=voteUI(cards);
    let done=null;const allIn=new Promise(r=>done=r);
    u.on((c,k)=>{if(NETM)netSend({t:'vt',c,k});if(u.votes.w&&u.votes.b)done()});if(NETM)u.hv(k=>netSend({t:'vhv',c:human,k}));
    await sleep(800);if(!me.alive){u.close();return null}u.timer(3000);
    if(opt.mode==='bot'){const bc=oppC(human);const best=cards.map(k=>({k,s:scoreRes(k,bc)})).sort((a,b)=>b.s-a.s)[0].k;(async()=>{for(const k of[...shuffleA(cards).slice(0,2),best]){await sleep(350+Math.random()*250);if(TWU!==u)return;u.peek(bc,k)}await sleep(250);if(TWU===u){u.peek(bc,null);u.set(bc,best)}})()}
    await Promise.race([allIn.then(()=>sleep(450)),sleep(3000)]);if(!me.alive){u.close();return null}
    const r=voteWinner(cards,u.votes);if(NETM)netSend({t:'vres',k:r.k,cand:r.cand});
    await u.result(r.k,r.cand);u.close();
    log.push({e:`✋ Голосування: ${['w','b'].map(c=>`${CN[c]} — ${u.votes[c]?EVENTS[u.votes[c]].n:'не встигли'}`).join(', ')}. Обрано ${EVENTS[r.k].n}${r.cand?' (монетка)':''}.`});
    return r.k}
  /* Lord of the weather: one player sees the event and points at the square where it lands */
  const LORD_EV=['meteor','dep','drop','train','quake'];
  function lordArea(k,sq){const[f,r]=fr(sq);if(k==='meteor'){const f0=Math.min(6,f),r0=Math.min(6,r);return[sqN(f0,r0),sqN(f0+1,r0),sqN(f0,r0+1),sqN(f0+1,r0+1)]}
    if(k==='train')return[0,1,2,3,4,5,6,7].map(i=>sqN(f,i));if(k==='quake')return[0,1,2,3,4,5,6,7].map(i=>sqN(i,r));return[sq]}
  /* why a square can't be chosen (null = fine) */
  function lordBad(k,q){if(k==='dep'&&g.get(q))return'На фігуру автомат ставити не можна: обери вільну клітинку';
    if(k==='drop'){if(g.get(q))return'Тут уже стоїть фігура: пішак падає лише на вільну клітинку';if(q[1]==='1'||q[1]==='8')return'На крайній ряд пішак падати не може'}return null}
  const LORD_TIP={meteor:'куди впаде метеорит (квадрат 2×2)',dep:'де стане автомат',drop:'куди спуститься твій пішак',train:'якою вертикаллю промчить поїзд',quake:'яка горизонталь трісне'};
  function lordUI(k,c,mine){
    if(TWU)TWU.close();const d=twBox('wxTw lord');const e=EVENTS[k];
    d.innerHTML=`<div class="wxTwGrid${mine?'':' wait'}"></div><div class="wxTwTop">👑 <b>Владика погоди: ${CN[c]}</b><br>${e.i} ${e.n} — ${mine?'тицни, ':'суперник обирає, '}${LORD_TIP[k]} · <span class="tl">5</span></div>`;
    const grid=d.querySelector('.wxTwGrid');const cells={};
    for(let f=0;f<8;f++)for(let r=0;r<8;r++){const q=sqN(f,r),p=board.sqToXY(q),el=document.createElement('div');el.className='wxTwCell';Object.assign(el.style,{left:p.x*12.5+'%',top:p.y*12.5+'%',width:'12.5%',height:'12.5%'});el.dataset.q=q;grid.appendChild(el);cells[q]=el}
    let onPick=null,onHv=null,locked=false,lastQ=null,noT=null;
    const hover=q=>{Object.values(cells).forEach(el=>el.classList.remove('hv','no'));if(q){if(lordBad(k,q))cells[q].classList.add('no');else lordArea(k,q).forEach(x=>cells[x]&&cells[x].classList.add('hv'))}};
    const no=(q,t)=>{const el=cells[q];el.classList.remove('bad');void el.offsetWidth;el.classList.add('bad');setTimeout(()=>el.classList.remove('bad'),400);snd&&snd('bad');
      let n=d.querySelector('.wxTwTop .no');if(!n){n=document.createElement('span');n.className='no';d.querySelector('.wxTwTop').appendChild(n)}n.textContent='✕ '+t;clearTimeout(noT);noT=setTimeout(()=>n.remove(),1800)};
    grid.addEventListener('pointermove',ev=>{const el=ev.target.closest('.wxTwCell');if(el&&!locked&&el.dataset.q!==lastQ){lastQ=el.dataset.q;hover(lastQ);onHv&&onHv(lastQ)}});
    grid.addEventListener('pointerleave',()=>{if(!locked){lastQ=null;hover(null);onHv&&onHv(null)}});
    grid.addEventListener('pointerdown',ev=>{const el=ev.target.closest('.wxTwCell');if(!el||!mine||locked)return;ev.preventDefault();const q=el.dataset.q,why=lordBad(k,q);if(why){no(q,why);return}onPick&&onPick(q)});
    const u=TWU={kind:'lord',hover,no,hv(f){onHv=f},on(f){onPick=f},tick(n){const t=d.querySelector('.tl');if(t)t.textContent=n},
      async pick(q){locked=true;hover(null);d.querySelector('.wxTwTop').innerHTML=q?`👑 ${CN[c]} обрали ${lordArea(k,q).length>1?(k==='train'?'вертикаль '+q[0]:k==='quake'?q[1]+'-у горизонталь':lordArea(k,q)[0]+'–'+lordArea(k,q)[3]):q}`:'⌛ Час вийшов: клітинку обрала погода';
        if(q){snd&&snd('good');lordArea(k,q).forEach(x=>cells[x]&&cells[x].classList.add('pick'))}await sleep(q?1000:900)},
      close(){if(TWU===u)TWU=null;d.kill()}};
    return u}
  async function runLord(){
    const ks=LORD_EV.filter(k=>EVENTS[k]&&okEv(k));if(!ks.length)return null;const k=rnd(ks),c=Math.random()<.5?'w':'b';
    {const r0=$('#board').getBoundingClientRect();if(r0.top<0||r0.bottom>innerHeight){$('#board').scrollIntoView({block:'center'});await sleep(250)}}
    const mine=opt.mode==='friend'||c===human,isBot=opt.mode==='bot'&&c!==human;
    if(NETM)netSend({t:'lord',k,c});const u=lordUI(k,c,mine);
    let got=null;const picked=new Promise(r=>got=r);u.on(q=>got(q));if(NETM){TWU.remote=q=>got(q);u.hv(q=>netSend({t:'lhv',q}))}
    if(isBot){(async()=>{const all=[];for(let f=0;f<8;f++)for(let r=1;r<7;r++){const q=sqN(f,r);if(!lordBad(k,q))all.push(q)}if(!all.length){got(null);return}const best=shuffleA(all).slice(0,k==='meteor'||k==='drop'||k==='dep'?48:all.length).map(q=>({q,s:scoreRes(k,c,q,c)+(k==='drop'?(c==='w'?+q[1]:9-q[1])*.15:0)})).sort((a,b)=>b.s-a.s)[0].q;
      for(const q of[...shuffleA(all).slice(0,3),best]){await sleep(420);if(TWU!==u)return;u.hover(q)}await sleep(350);got(best)})()}
    let left=5;const tk=setInterval(()=>{left--;u.tick(Math.max(0,left))},1000);
    const q=await Promise.race([picked,sleep(isBot?6000:5000).then(()=>null)]);clearInterval(tk);if(!me.alive){u.close();return null}
    if(NETM)netSend({t:'lres',q});await u.pick(q);u.close();
    log.push({e:`👑 Владика погоди — ${CN[c]}: ${EVENTS[k].n}${q?' на '+q:' (час вийшов)'}.`});
    return{k,sq:q,c}}
  /* Ordering the weather: one player chooses ANY event that can happen now; the other one watches the choice */
  function pickList(){return POOL.filter(k=>!EVENTS[k].live&&okEv(k)).sort((a,b)=>'clrem'.indexOf(EVENTS[b].rar)-'clrem'.indexOf(EVENTS[a].rar)||EVENTS[a].n.localeCompare(EVENTS[b].n))}
  function pickUI(list,c,mine){
    if(TWU)TWU.close();const d=twBox('wxTw');twCss();
    d.innerHTML=`<div class="wxTwHead">⭐ Замовлення погоди: ${CN[c]}<small>${mine?'Обери будь-яку наступну подію':'Суперник обирає подію — дивись, що він розглядає'} · <span class="tl">8</span></small></div>
      <div class="wxPkGrid">${list.map(k=>{const e=EVENTS[k];return`<div class="wxPk${mine?'':' wait'}" data-k="${k}" style="--rc:${RAR[e.rar].col}"><span class="i">${e.i}</span><b>${e.n}</b></div>`}).join('')}</div>
      <div class="wxPkD"></div>`;
    const desc=d.querySelector('.wxPkD');let onPick=null,onHv=null,locked=false,last=null;
    const hover=k=>{d.querySelectorAll('.wxPk').forEach(el=>el.classList.toggle('hv',el.dataset.k===k));const e=EVENTS[k];desc.innerHTML=e?`${e.i} <b>${e.n}</b> <span class="tag" style="background:${RAR[e.rar].col};color:#111">${RAR[e.rar].n}</span><br>${e.d}`:''};
    d.addEventListener('pointerover',e=>{const el=e.target.closest('.wxPk');const k=el?el.dataset.k:null;if(k&&k!==last&&!locked&&mine){last=k;hover(k);onHv&&onHv(k)}});
    /* phone: no hover, so the first tap only shows the event (and the opponent sees it), the second tap orders it */
    let sel=null;
    d.addEventListener('pointerdown',e=>{const el=e.target.closest('.wxPk');if(!el||!mine||locked)return;e.preventDefault();const k=el.dataset.k;
      if(e.pointerType!=='mouse'&&sel!==k){sel=k;last=k;hover(k);desc.insertAdjacentHTML('afterbegin','<div class="tap2">Тицни ще раз, щоб замовити</div>');onHv&&onHv(k);return}
      hover(k);onPick&&onPick(k)});
    const u=TWU={kind:'pick',hover,hv(f){onHv=f},on(f){onPick=f},tick(n){const t=d.querySelector('.tl');if(t)t.textContent=n},
      async pick(k,auto){locked=true;d.querySelectorAll('.wxPk').forEach(el=>el.classList.add(el.dataset.k===k?'win':'lose'));hover(k);
        d.querySelector('.wxTwHead').firstChild.textContent=auto?'⌛ Час вийшов: погода обрала сама':`⭐ ${CN[c]} замовили погоду`;snd&&snd('good');await sleep(1300)},
      close(){if(TWU===u)TWU=null;d.kill()}};
    return u}
  async function runPick(){
    const list=pickList();if(!list.length)return null;const c=Math.random()<.5?'w':'b';
    {const r0=$('#board').getBoundingClientRect();if(r0.top<0||r0.bottom>innerHeight){$('#board').scrollIntoView({block:'center'});await sleep(250)}}
    const mine=opt.mode==='friend'||c===human,isBot=opt.mode==='bot'&&c!==human;
    if(NETM)netSend({t:'pick',c,list});const u=pickUI(list,c,mine);
    let got=null;const picked=new Promise(r=>got=r);u.on(k=>got(k));if(NETM){u.remote=k=>got(k);u.hv(k=>netSend({t:'phv',k}))}
    if(isBot){(async()=>{const best=list.map(k=>({k,s:scoreRes(k,c)})).sort((a,b)=>b.s-a.s)[0].k;for(const k of[...shuffleA(list).slice(0,4),best]){await sleep(500+Math.random()*300);if(TWU!==u)return;u.hover(k)}await sleep(500);got(best)})()}
    let left=8;const tk=setInterval(()=>{left--;u.tick(Math.max(0,left))},1000);
    let k=await Promise.race([picked,sleep(isBot?9000:8000).then(()=>null)]);clearInterval(tk);if(!me.alive){u.close();return null}
    const auto=!k;if(!k)k=rnd(list);if(NETM)netSend({t:'pres',k,auto});await u.pick(k,auto);u.close();
    log.push({e:`⭐ Замовлення погоди — ${CN[c]}: ${EVENTS[k].n}${auto?' (час вийшов)':''}.`});
    return k}
  /* online: surprise messages are UI only and must not wait in the move queue */
  function twNet(d){
    if(d.t==='tw'&&!HOST){st.twist=TWISTS[d.k]?d.k:null;if(st.twist){twAnnounce(st.twist);render()}return true}
    if(d.t==='vote'&&!HOST){st.twist=null;const u=voteUI(d.cards);u.on((c,k)=>netSend({t:'vt',c,k}));u.hv(k=>netSend({t:'vhv',c:human,k}));setTimeout(()=>{if(TWU===u)u.timer(3000)},800);return true}
    if(d.t==='vt'){if(TWU&&TWU.kind==='vote'&&d.c!==human){TWU.votes[d.c]=d.k;TWU.set(d.c,d.k)}return true}
    if(d.t==='vres'&&!HOST){const u=TWU;if(u&&u.kind==='vote')u.result(d.k,d.cand).then(()=>u.close());return true}
    if(d.t==='lord'&&!HOST){st.twist=null;const u=lordUI(d.k,d.c,d.c===human);u.on(q=>netSend({t:'lsq',q}));if(d.c===human)u.hv(q=>netSend({t:'lhv',q}));let left=5;u.iv=setInterval(()=>{left--;u.tick(Math.max(0,left));if(left<=0)clearInterval(u.iv)},1000);return true}
    if(d.t==='vhv'){if(TWU&&TWU.kind==='vote'&&d.c!==human)TWU.peek(d.c,d.k);return true}
    if(d.t==='lhv'){if(TWU&&TWU.kind==='lord')TWU.hover(d.q);return true}
    if(d.t==='phv'){if(TWU&&TWU.kind==='pick')TWU.hover(d.k);return true}
    if(d.t==='pick'&&!HOST){st.twist=null;const mine=d.c===human;const u=pickUI(d.list.filter(k=>EVENTS[k]),d.c,mine);u.on(k=>netSend({t:'psel',k}));if(mine)u.hv(k=>netSend({t:'phv',k}));let left=8;u.iv=setInterval(()=>{left--;u.tick(Math.max(0,left));if(left<=0)clearInterval(u.iv)},1000);return true}
    if(d.t==='psel'&&HOST){TWU&&TWU.kind==='pick'&&TWU.remote&&TWU.remote(d.k);return true}
    if(d.t==='pres'&&!HOST){const u=TWU;if(u&&u.kind==='pick'){clearInterval(u.iv);u.pick(d.k,d.auto).then(()=>u.close())}return true}
    if(d.t==='lsq'&&HOST){TWU&&TWU.remote&&TWU.remote(d.q);return true}
    if(d.t==='lres'&&!HOST){const u=TWU;if(u&&u.kind==='lord'){clearInterval(u.iv);u.pick(d.q).then(()=>u.close())}return true}
    return false}
  /* ---- the best move once the weather is counted (for the hint) ----
     Stockfish gives its 5 best moves; to them come the moves only the weather allows (sun, rainbow, reverse),
     moves into portals, "captures" of bubbles and every move of a piece standing on the rails. Each one is
     scored by the position it really leads to, then judged by the same weather judge as the move badges. */
  const spHow=sp=>sp.capColor===sp.color?'🔄':sunAt(sp.color)===sp.from&&chebD(sp.from,sp.to)===1?'☀':'🌈';
  function curWx(mv){const pt=st.portals&&!mv.special?portalExit(mv):null,bubB=st.bub?Object.keys(st.bub):[];
    return{p:ply,train:st.train?{f:st.train.f,at:st.train.at}:null,frozen:{...st.frozen},bubB,bubA:bubB.filter(q=>q!==mv.to).map(q=>q===mv.from?mv.to:q),dep:st.dep?st.dep.sq:null,portal:pt||null,ghost:st.ghost?{...st.ghost}:null}}
  /* ---- weather-aware search for the hint ----
     Every candidate is played out by the storm's own rules up to the opponent's reply: portals, bubble pops, the dep spin
     (all three outcomes), the train, the ghost melting. Then the OPPONENT answers by the rules too: frozen pieces stay put,
     a "capture" of a bubbled piece only pops it, and stepping on the dep is a gamble judged by win chance. Win chance (not
     centipawns) is what makes the dep right: a winning side loses by gambling, a losing side gains; so when you are ahead
     the hint shuts the dep for the opponent instead of spinning it yourself. */
  const RVC={};
  const wcInv=w=>{w=Math.max(-.9995,Math.min(.9995,w));return -Math.log(2/(w+1)-1)/0.00368208};
  const DEP_UP={p:3,n:5,b:5,r:9};
  function evalR(fen,sm){if(!sm)return evalFen(fen);const k=fen+'|'+sm;if(RVC[k])return RVC[k];
    const t=new Chess(fen);if(t.game_over())return evalFen(fen);
    return RVC[k]=coachE.analyse(fen,{depth:11,time:300,searchmoves:sm}).then(a=>({cp:a.cp,best:a.best})).catch(()=>{delete RVC[k];return evalFen(fen)})}
  async function weatherBest(){
    const fen=g.fen(),turn=g.turn(),op=turn==='w'?'b':'w',V={p:1,n:3,b:3,r:5,q:9,k:0};let calls=0;const BUDGET=48;
    const t0=new Chess(fen),all0=t0.moves({verbose:true}),legal=all0.filter(m=>!st.frozen[m.from]);
    const bubCap=m=>st.bub&&m.captured&&st.bub[capSq(m.from,m.to)];
    /* our root moves: no frozen pieces; bubble "captures" are judged apart */
    const rootOk=legal.filter(m=>!bubCap(m)),smRoot=rootOk.length&&rootOk.length<all0.length?rootOk.map(mUci).join(' '):null;
    let base;try{base=await coachE.analyse(fen,{depth:12,time:500,multipv:5,searchmoves:smRoot})}catch(e){return null}
    if(!me.alive||g.fen()!==fen)return null;const cb=base.cp;
    const cands=[],seen=new Set();
    const add=(m,cp,pv)=>{const k=m.from+m.to;if(seen.has(k))return;seen.add(k);cands.push({m,cp,pv})};
    for(const L of base.lines){const u=L.pv&&L.pv[0];if(!u)continue;const m=legal.find(x=>x.from===u.slice(0,2)&&x.to===u.slice(2,4));if(m)add(m,L.cp,L.pv)}
    const sfTop=cands[0]&&cands[0].m;
    const F=st.train&&st.train.at-ply<=4?'abcdefgh'[st.train.f]:null;
    const DS=st.dep&&ply+1<st.dep.until?st.dep.sq:null;
    /* weather moves first, then the dep: step on it, or take away / watch the pieces that could step on it */
    for(const m of legal)if((st.portals&&portalExit(m))||bubCap(m)||(F&&m.from[0]===F&&m.piece!=='k'))add(m,null);
    if(st.sun||st.lane||st.rev)for(const q of Object.keys(mapOf(g))){const pc=g.get(q);if(pc&&pc.color===turn&&!st.frozen[q])for(const sp of specialTargets(q))add({...sp,san:spHow(sp)},null)}
    if(DS){const n0=attackersOf(t0,DS,turn).length;for(const m of legal){if(m.to===DS&&m.piece!=='k'){add(m,null);continue}
      const t=new Chess(fen);t.move({from:m.from,to:m.to,promotion:m.promotion||'q'});if(attackersOf(t,DS,turn).length>n0)add(m,null)}}
    /* frozen pieces cannot run: moves that hit an enemy one, or guard our own, are always looked at */
    {const fzs=Object.keys(st.frozen).filter(q=>t0.get(q)&&t0.get(q).type!=='k');if(fzs.length)for(const m of legal){const t=new Chess(fen);t.move({from:m.from,to:m.to,promotion:m.promotion||'q'});
      for(const q of fzs){const pc=t0.get(q);if(attackersOf(t,q,turn).length>attackersOf(t0,q,turn).length&&st.frozen[q]>1){add(m,null);break}}}}
    /* captures always: in a dead-drawn position Stockfish rates everything 0 and may leave a free piece out of its top 5 */
    for(const m of legal)if(m.captured)add(m,null);
    /* the train: TL = plies left. 1 = it passes right after this move (everyone on the rails is gone),
       2 = after the opponent's reply (ours still on the rails are gone; theirs get one move to run), 3+ = nothing yet */
    const TL=st.train?st.train.at-ply:99,RF=st.train?'abcdefgh'[st.train.f]:null;
    const railCut=fa=>{if(TL>2)return{fen:fa,lost:[]};const t=new Chess(fa),mp=mapOf(t),lost=[];
      for(let r=1;r<=8;r++){const q=RF+r,pc=mp[q];if(!pc||pc.type==='k')continue;if(TL<=1||pc.color===turn){if(pc.color===turn)lost.push({sq:q,t:pc.type,run:!st.frozen[q]&&t0.moves({square:q,verbose:true}).some(x=>x.to[0]!==RF)});delete mp[q]}}
      if(!Object.keys(mp).length)return{fen:fa,lost:[]};const v=valid(mp,t.turn(),fa);return v?{fen:v,lost}:{fen:fa,lost:[]}};
    /* the ghost melts: gone before the reply = gone; ours melting right after the reply defends nothing any more */
    const ghostCut=(fa,m)=>{const G=st.ghost;if(!G)return fa;const sq=m.from===G.sq&&!m.special?m.to:G.sq,t=new Chess(fa),pc=t.get(sq);
      if(!pc||pc.color!==G.color||pc.type!==G.type)return fa;if(!(ply+1>=G.until||(G.color===turn&&ply+2>=G.until)))return fa;
      const mp=mapOf(t);delete mp[sq];return valid(mp,t.turn(),fa)||fa};
    /* our position after the move, the opponent to move: what is it worth to us, with the opponent playing by the rules */
    async function reply(fenE,ctx){
      const tE=new Chess(fenE);if(tE.game_over()){const a=await evalFen(fenE);return{w:wc(-a.cp),thr:0}}
      const mv=tE.moves({verbose:true}),ok=[],dep=[];
      for(const x of mv){if(ctx.frozen[x.from])continue;
        if(ctx.bub&&x.captured){const cs=x.flags.includes('e')?x.to[0]+x.from[1]:x.to;if(ctx.bub.includes(cs))continue}
        if(ctx.dep&&x.to===ctx.dep&&x.piece!=='k'){dep.push(x);continue}ok.push(x)}
      const sm=ok.length&&(ok.length<mv.length)?ok.map(mUci).join(' '):null;
      if(++calls>BUDGET)return null;const a0=await evalR(fenE,ok.length?sm:null);if(!a0)return null;let w0=wc(-a0.cp);
      /* a bubble that still holds on our next turn: Stockfish's line would take that piece next move, which the rules do not allow.
         Play the opponent's best reply and look at our next move without those "captures" (and without our still-frozen pieces) */
      if(ctx.bub2&&ctx.bub2.length&&a0.best&&calls<BUDGET){const t3=new Chess(fenE),u=a0.best,x3=t3.move(uciObj(u));
        if(x3&&!t3.game_over()){const bs=ctx.bub2.map(q=>q===x3.from?x3.to:q),all3=t3.moves({verbose:true}),ok3=all3.filter(y=>{if(ctx.fz2&&ctx.fz2[y.from])return false;
            if(y.captured){const cs=y.flags.includes('e')?y.to[0]+y.from[1]:y.to;if(bs.includes(cs))return false}return true});
          if(calls<BUDGET){calls++;let a3=null;const sm3=ok3.length&&ok3.length<all3.length?ok3.map(mUci).join(' '):null;
            try{a3=await coachE.analyse(t3.fen(),{depth:11,time:300,...(sm3?{searchmoves:sm3}:{})})}catch(e){}
            if(a3&&a3.cp!=null){let pen=0;const pv=(a3.lines&&a3.lines[0]&&a3.lines[0].pv)||[],t4=new Chess(t3.fen());let bb=bs.slice();
              /* walk the line: our "capture" of a piece whose bubble still holds then gives back that piece's worth */
              for(let i=0;i<Math.min(pv.length,9);i++){const x4=t4.move(uciObj(pv[i]));if(!x4)break;const cs=x4.captured?(x4.flags.includes('e')?x4.to[0]+x4.from[1]:x4.to):null;
                if(cs&&bb.includes(cs)){if(x4.color===turn&&ply+2+i<st.bubUntil){pen=100*(VAL[x4.captured]||0);break}bb=bb.filter(q=>q!==cs)}
                bb=bb.map(q=>q===x4.from?x4.to:q)}
              w0=wc(a3.cp-pen)}}}}
      if(!dep.length||calls+2>BUDGET)return{w:w0,thr:0};
      /* the opponent's best spin, judged by all three outcomes */
      calls++;const ad=await evalR(fenE,dep.map(mUci).join(' '));if(!ad||!ad.best)return{w:w0,thr:0};
      const dm=dep.find(x=>mUci(x)===ad.best)||dep[0],t2=new Chess(fenE);t2.move({from:dm.from,to:dm.to,promotion:dm.promotion||'q'});
      const mp=mapOf(t2);delete mp[dm.to];const fl=valid(mp,turn,t2.fen());let wl=null;
      if(fl){calls++;const al=await evalFen(fl);if(al)wl=wc(al.cp)}
      const v=V[dm.promotion||dm.piece],up=DEP_UP[dm.promotion||dm.piece],cD=-ad.cp;
      if(wl==null)wl=wc(cD+100*v);
      const wu=up?wc(cD-100*(up-v)):wc(cD-100*v),wt=wc(cD-100*v),ev=.65*wl+.175*wu+.175*wt;
      return ev<w0?{w:ev,thr:w0-ev,dm:{from:dm.from,to:dm.to,p:dm.piece}}:{w:w0,thr:0}}
    let best=null;const scored=[];
    for(const c of cands){if(calls>=BUDGET)break;const m=c.m;let fenA=null,pop=null;
      if(m.special)fenA=specialFen(m.from,m.to);
      else if(bubCap(m)){fenA=valid(mapOf(t0),op,fen);pop={sq:capSq(m.from,m.to),p:m.captured}}
      else{const t=new Chess(fen);t.move({from:m.from,to:m.to,promotion:m.promotion||'q'});fenA=t.fen();const ex=st.portals&&portalExit(m);if(ex){const pf=portalFen(fenA,m.to,ex);if(pf)fenA=pf}}
      if(!fenA)continue;
      const cut=railCut(fenA),fenE=ghostCut(cut.fen,m);
      /* the rules the opponent answers by: frozen pieces after this move, bubbles that still hold, the dep if still there */
      const fz={};for(const k in st.frozen){if(k===m.to&&!m.special)continue;if(st.frozen[k]-1>0)fz[k]=1}
      const wx=curWx(m);if(pop)wx.pop=pop;
      const bub=st.bub&&ply+1<st.bubUntil?(pop?wx.bubB.filter(q=>q!==pop.sq):wx.bubA):null;
      const landDep=st.dep&&!m.special&&!pop&&m.piece!=='k'&&(wx.portal||m.to)===st.dep.sq;
      const fz2={};for(const k in st.frozen)if(st.frozen[k]-2>0)fz2[k]=1;
      const bub2=bub&&ply+2<st.bubUntil?bub.filter(q=>{const t=new Chess(fenE).get(q);return t&&t.color===op}):null;
      const ctx={frozen:fz,bub,bub2,fz2,dep:DS&&!landDep?DS:null};
      let r=null,gamble=null;
      if(landDep){/* we spin: lose 65%, better piece 17.5%, a second one 17.5% */
        const q=wx.portal||m.to,tE=new Chess(fenE),mp=mapOf(tE),pc=mp[q];
        if(pc){const outs=[];const m1={...mp};delete m1[q];outs.push([.65,valid(m1,op,fenE)]);
          const ut={p:'n',n:'r',b:'r',r:'q'}[pc.type];const m2={...mp,[q]:{type:ut||pc.type,color:pc.color}};
          const[f0,r0]=fr(q),d=x=>{const[a,b]=fr(x);return Math.max(Math.abs(a-f0),Math.abs(b-r0))};let f3=null;
          for(const e of empties(mp,pc.type==='p'?1:0,pc.type==='p'?6:7).sort((a,b)=>d(a)-d(b)).slice(0,24)){const v=valid({...mp,[e]:{...pc}},op,fenE);if(v){f3=v;break}}
          outs.push([.175,ut?valid(m2,op,fenE):f3]);outs.push([.175,f3]);
          let w=0,ok=true;for(const[pp,f]of outs){const rr=await reply(f||fenE,{...ctx,dep:null});if(!rr){ok=false;break}w+=pp*rr.w}
          if(ok){r={w,thr:0};gamble=true}}}
      if(!r)r=await reply(fenE,ctx);
      if(!me.alive||g.fen()!==fen)return null;if(!r)continue;
      const cp=Math.round(wcInv(r.w));
      const loss=wc(cb)-r.w,cl=loss<.02?'best':loss<.1?'good':loss<.2?'inaccuracy':loss<.3?'mistake':'blunder';
      const v=wxVerdict({fenB:fen,fenA,mv:m,wx},cl,loss,null,null);
      /* what the rules above already counted gets no bonus or penalty a second time */
      const modeled=v&&(v.c==='gamble'||/поїзд|рейк/.test(v.why||'')&&TL<=2||/бульбашк/.test(v.why||'')||m.special||wx.portal);
      const sc=cp+(!v||modeled?(v&&v.c==='storm'?1:0):v.c==='storm'?40:({inaccuracy:-80,mistake:-250,blunder:-600,good:0}[v.c]||0));
      /* equal scores: the move that leaves you more material (6 cp per point in a level position, where engine noise is bigger than the gain; 2 otherwise) */
      /* when the engine calls it level (a dead draw, or noise of a few cp) the material on the board decides: a free piece is taken */
      const sc2=sc+(Math.abs(cp)<80?15:10)*matFor(fenE,turn);
      const rec={sc:sc2,m,v,wx,cp,pv:c.pv&&!gamble&&fenE===fenA?c.pv:null,after:!c.pv||gamble||fenE!==fenA,lost:cut.lost,thr:r.thr,dm:r.dm,gamble};
      scored.push(rec);if(!best||sc2>best.sc)best=rec}
    if(!best)return null;
    const top=sfTop&&scored.find(x=>x.m===sfTop);
    const W=best.m.special||best.wx.portal||(best.v&&best.v.c==='storm')||best.gamble||(top&&top!==best&&top.thr>.04&&best.thr<top.thr-.03);
    const next=scored.filter(x=>x!==best).sort((a,b)=>b.sc-a.sc)[0];
    /* Stockfish's line goes on only while it stays inside plain chess: it stops before a step on the dep or a portal,
       a move of a frozen piece or a hit on a bubble, which it does not know about */
    let pv=best.pv;if(pv){const P=st.portals?st.portals.list.flat():[];const k=pv.findIndex((u,i)=>i>0&&((st.dep&&u.slice(2,4)===st.dep.sq)||P.includes(u.slice(2,4))||st.frozen[u.slice(0,2)]||(st.bub&&st.bub[u.slice(2,4)])));if(k>0)pv=pv.slice(0,k)}
    return{from:best.m.from,to:best.m.to,storm:!!(W||best.lost.length&&best.m.captured),railLost:best.lost,TL,RF,fen,m:best.m,cp:best.cp,pv,after:best.after,wx:best.wx,
      gap:next?best.sc-next.sc:null,next:next&&next.m,wNow:wc(cb),all:scored.slice().sort((a,b)=>b.sc-a.sc),gamble:best.gamble,depSq:st.dep?st.dep.sq:null,
      depBlock:top&&top!==best&&top.thr>.04&&best.thr<top.thr-.03?{san:top.m.san,dm:top.dm}:null,
      depSkip:sfTop&&st.dep&&sfTop.to===st.dep.sq&&!best.gamble?sfTop.san:null,
      depGuard:(()=>{if(best.thr>.01)return null;const o=scored.filter(x=>x.thr>.04&&x.dm).sort((a,b)=>b.thr-a.thr)[0];return o?{dm:o.dm,n:scored.filter(x=>x.thr>.04).length}:null})(),
      why:best.v&&best.v.c==='storm'?best.v.why:best.wx.portal?`через портал фігура вийде на ${best.wx.portal}`:best.m.special?{'☀':'сонячний крок','🌈':'проїзд райдугою','🔄':'взяття своєї фігури'}[best.m.san]||null:null}}
  /* "why is this the best move": the weather first, then what the move does on the board,
     then how much better it is than the next move and what Stockfish expects next */
  /* the part of Stockfish's line worth showing: captures, checks, promotions and new attacks on a piece;
     it stops at the first quiet move, so a plain move shows no line at all and a trade shows just the trade */
  /* hanging, by the storm's rules: a piece in a bubble that still holds for the reply cannot be taken */
  /* our attacked piece that a bubble keeps safe for the reply (not the one we move) */
  function bubSafe(t,c,skip){if(!st.bub||!(ply+1<st.bubUntil))return null;for(const q of Object.keys(st.bub)){if(q===skip)continue;const pc=t.get(q);if(pc&&pc.color===c&&pc.type!=='k'&&VAL[pc.type]>=3&&isHangingAt(t,q))return q}return null}
  /* the opponent's ghost melts before the reply */
  function ghostMelt(op){const G=st.ghost;return G&&G.color===op&&ply+1>=G.until&&g.get(G.sq)?true:false}
  function hangW(t,sq){return !(st.bub&&st.bub[sq]&&ply+1<st.bubUntil)&&isHangingAt(t,sq)}
  function keyLine(fen0,pv){const tt=new Chess(fen0),out=[];if(!pv)return out;
    for(const u of pv.slice(0,7)){const x=tt.move(uciObj(u));if(!x)break;
      let hit=false;if(!x.captured&&!tt.in_check()){const B=tt.board();for(let r=0;r<8&&!hit;r++)for(let f=0;f<8;f++){const q=B[r][f];if(!q||q.color===x.color||q.type==='k'||VAL[q.type]<3)continue;const sq=String.fromCharCode(97+f)+(8-r);if(attackersOf(tt,sq,x.color).some(a=>a.sq===x.to)&&isHangingAt(tt,sq)){hit=true;break}}}
      if(!(x.captured||tt.in_check()||x.promotion||hit))break;out.push(u);if(tt.game_over())break}
    return out}
  function hintWhy(b){
    const m=b.m,fen=b.fen,c=m.color,op=c==='w'?'b':'w',out=[],nm=NAME[m.piece],t0=new Chess(fen),fem=m.piece==='r',cap=w=>w[0].toUpperCase()+w.slice(1);
    if(b.storm&&b.why)out.push(`🌦 <b>Погода:</b> ${b.why}.`);
    {const c0=new Chess(b.fen).turn(),q=bubSafe(new Chess(b.fen),c0,b.m.from);if(q){const pc=new Chess(b.fen).get(q);out.push(`🫧 ${cap(NAME[pc.type])} на ${q} у бульбашці: суперник може тільки лопнути її, тож рятувати не треба.`)}
     if(ghostMelt(c0==='w'?'b':'w')&&!/привид/.test(b.why||''))out.push(`👻 Привид суперника на ${st.ghost.sq} розтане до його ходу: він нічого не захищає.`)}
    if(m.special)out.push(`Цей хід дає тільки погода (${{'☀':'сонце: фігура ходить як король','🌈':'райдуга: по ній фігура їде як тура','🔄':'перевертання: можна бити свої фігури'}[m.san]||'особливий хід'}). Звичайний Stockfish його не бачить.`);
    if(b.railLost&&b.railLost.length){const L=b.railLost.sort((x,y)=>VAL[y.t]-VAL[x.t])[0];
      const when=b.TL<=1?'одразу після цього ходу':'після ходу суперника',it=L.t==='r'?'її':'його';
      out.push(L.run?`🚂 ${cap(ACC[L.t])} на ${L.sq} поїзд зіб'є (${when}), але це не страшно: ${m.captured?`забрати ${ACC[m.captured]} вигідніше, ніж рятувати ${it}`:`цей хід важливіший, ніж рятувати ${it}`}.`
        :`🚂 ${cap(NAME[L.t])} на ${L.sq} однаково пропаде: втекти ${L.t==='r'?'вона':'він'} не може, а поїзд проїде ${when}${m.captured?`. Тому краще забрати ${ACC[m.captured]}`:''}.`)}
    if(b.gamble)out.push(b.wNow<-.25?`🎰 Ти програєш, тож варто ризикнути на автоматі: 35%, що ${nm} покращиться або таких фігур стане дві.`:`🎰 Ризик на автоматі тут вигідний: навіть якщо ${nm} зникне, позиція тримається.`);
    if(b.depBlock)out.push(`🎰 Звичайний найкращий хід (${esc(b.depBlock.san)}) пустив би суперника на автомат${b.depBlock.dm?` (${b.depBlock.dm.from}→${b.depBlock.dm.to})`:''}: ${b.wNow>.25?'суперник програє, тож йому вигідно ризикнути':'для нього це вигідний ризик'}. Цей хід закриває йому автомат.`);
    if(b.depGuard&&!b.depBlock)out.push(`🎰 Цей хід ще й не пускає суперника на автомат: після ${b.depGuard.n>1?'багатьох інших ходів':'іншого ходу'} він міг би ризикнути (${b.depGuard.dm.from}→${b.depGuard.dm.to})${b.wNow>.25?': суперник програє, тож ризик йому вигідний':''}.`);
    if(b.depSkip&&!b.depBlock)out.push(`🎰 Stockfish не знає про автомат і радив би ${esc(b.depSkip)}, тобто стати на нього. ${b.wNow>.25?'Але ти виграєш: 65%, що фігура зникне, тож ризикувати не варто.':'Але ризик там не вартий того.'}`);
    if(b.wx&&b.wx.portal)out.push(`Фігура стрибне в портал і вийде на <b>${b.wx.portal}</b>.`);
    if(b.wx&&b.wx.pop)out.push(`${cap(ACC[b.wx.pop.p])} на ${b.wx.pop.sq} у бульбашці: забрати не вийде, ${nm} відскочить назад, але бульбашка лопне.`);
    let t=null;if(!m.special&&!(b.wx&&b.wx.pop)){t=new Chess(fen);if(!t.move({from:m.from,to:m.to,promotion:m.promotion||'q'}))t=null;else if(b.wx&&b.wx.portal){const pf=portalFen(t.fen(),m.to,b.wx.portal);if(pf)t=new Chess(pf)}}
    if(m.special){const sf=specialFen(m.from,m.to);if(sf){const ts=new Chess(sf);if(ts.in_checkmate())out.push('<b>Це мат!</b>');else if(ts.in_check())out.push('Дає <b>шах</b>.')}}
    const dest=(b.wx&&b.wx.portal)||m.to;
    /* what the weather takes away before the reply: the train passing right now, a melting ghost */
    let fenX=fen;{const mp=mapOf(t0),gone=[];if(b.TL<=1&&b.RF)for(let r=1;r<=8;r++){const q=b.RF+r,pc=mp[q];if(pc&&pc.color===op&&pc.type!=='k'){gone.push(q);delete mp[q]}}
      if(ghostMelt(op))delete mp[st.ghost.sq];
      if(gone.length){const pc=t0.get(gone[0]);out.push(`🚂 Поїзд проїде одразу після твого ходу й зіб'є ${ACC[pc.type]} на ${gone[0]}${gone.length>1?` (і ще ${gone.length-1})`:''}: бити ${pc.type==='r'?'її':'його'} не треба.`)}
      const v=valid(mp,c,fen);if(v)fenX=v}
    const tX=new Chess(fenX);
    if(t){
      if(t.in_checkmate())out.push('<b>Це мат!</b>');
      else{
        if(m.captured){const gain=see(fenX,m.to,c).gain,def=attackersOf(tX,m.to,op).length;
          if(gain>0&&!def)out.push(`Забирає <b>безкоштовн${m.captured==='r'?'у':'ого'} ${ACC[m.captured]}</b>: ${m.captured==='r'?'її':'його'} ніхто не захищав.`);
          else if(gain>0)out.push(`Забирає ${ACC[m.captured]}, і після всіх розмінів матеріал на твоєму боці.`);
          else out.push(`Забирає ${ACC[m.captured]} (розмін).`)}
        if(m.piece!=='k'&&m.piece!=='p'&&hangW(t0,m.from)&&!isHangingAt(t,m.to))out.push(`Рятує ${ACC[m.piece]}: на ${m.from} ${fem?'її':'його'} могли забрати.`);
        if(m.promotion)out.push('Пішак стає ферзем.');
        if(t.in_check())out.push('Дає <b>шах</b>.');
        const fk=forkTargets(t,dest,op);if(fk>=2)out.push(`<b>Вилка:</b> ${nm} нападає одразу на ${fk} цілі.`);
        else if(!m.captured){const B=t.board();let tg=null;for(let r=0;r<8&&!tg;r++)for(let f=0;f<8;f++){const q=B[r][f];if(!q||q.color!==op||q.type==='k'||VAL[q.type]<3)continue;const sq=String.fromCharCode(97+f)+(8-r);
            if(attackersOf(t,sq,c).some(a=>a.sq===dest)&&see(t.fen().replace(/ [wb] /,` ${c} `),sq,c).gain>0){tg={sq,type:q.type};break}}
          if(tg)out.push(`Нападає на ${ACC[tg.type]} на ${tg.sq}: ${tg.type==='r'?'її':'його'} не захищено як слід.`)}
        const B0=t0.board();let sv=null;for(let r=0;r<8&&!sv;r++)for(let f=0;f<8;f++){const q=B0[r][f];if(!q||q.color!==c||q.type==='k'||VAL[q.type]<3)continue;const sq=String.fromCharCode(97+f)+(8-r);
          if(sq!==m.from&&hangW(t0,sq)&&t.get(sq)&&!isHangingAt(t,sq)){sv={sq,type:q.type};break}}
        if(sv)out.push(`Захищає ${ACC[sv.type]} на ${sv.sq}, ${sv.type==='r'?'яка висіла':'який висів'}.`);
        const idea=moveIdea(fen,m);if(idea&&!m.captured)out.push(idea);
        if(!out.length&&b.alt)out.push('Тихий хід: прямого удару тут немає.');
        if(!out.length)out.push(m.piece==='k'?'Тихий хід королем: прямого удару тут немає, король просто стає активнішим або безпечнішим. Stockfish порахував варіанти глибше й бачить, що це найкраще.':`Тихий хід: прямого удару тут немає, ${nm} просто стає на краще поле. Stockfish порахував варіанти глибше й бачить, що це найкраще.`);
      }
    }
    if(Math.abs(b.cp)>=9000){const n=Math.max(1,Math.round((10000-Math.abs(b.cp))/10));out.push(b.cp>0?`Веде до <b>мату</b> за ${n} ${plural(n,'хід','ходи','ходів')}.`:'Від мату не врятуватись, але цей хід протримається найдовше.')}
    else out.push(`Оцінка після ходу: <b>${Math.abs(b.cp)<5?'':b.cp>0?'+':'−'}${(Math.abs(b.cp)/100).toFixed(1)}</b> ${b.cp>=30?'на твою користь':b.cp<=-30?'на користь суперника':'(рівно)'}.`);
    if(b.next&&b.gap!=null){let ns=b.next.from+'→'+b.next.to;if(!b.next.special){const x=new Chess(fen).move({from:b.next.from,to:b.next.to,promotion:b.next.promotion||'q'});if(x)ns=x.san}ns=esc(ns);
      if(b.gap>=150)out.push(`Це <b>єдиний</b> сильний хід: наступний найкращий (${ns}) гірший на ${(b.gap/100).toFixed(1)}.`);
      else if(b.gap>=40)out.push(`Наступний найкращий хід (${ns}) гірший на ${(b.gap/100).toFixed(1)}.`);
      else if(Math.abs(b.cp)<50&&m.captured)out.push(`Інші ходи (наприклад ${ns}) теж ведуть до рівної позиції, але краще забрати матеріал.`);
      else out.push(`Майже так само добре було ${ns}: різниця невелика.`)}
    if(t&&b.pv&&b.pv.length>1&&!b.after){const tt=new Chess(fen),sans=[];for(const u of [b.pv[0],...keyLine(t.fen(),b.pv.slice(1))]){const x=tt.move(uciObj(u));if(!x)break;sans.push(x.san)}
      if(sans.length>1)out.push(`Як може піти далі: <b>${esc(sans.join(' '))}</b>.`)}
    return[...new Set(out.map(x=>x.replace(/<[^>]+>/g,'').toLowerCase()===x?x:x))].filter((x,i,a)=>a.findIndex(y=>y.replace(/<[^>]+>/g,'').toLowerCase()===x.replace(/<[^>]+>/g,'').toLowerCase())===i)}
  /* the hint arrow: only for the side that got it, only on its own move */
  function showHint(){if(!st.hint||over||!me.alive)return;const c=st.hint.c;if(g.turn()!==c)return;if((opt.mode==='bot'||NETM)&&c!==human)return;const fen=g.fen();
    weatherBest().then(b=>{if(!b||!me.alive||g.fen()!==fen||!st.hint)return;const arr=[{from:b.from,to:b.to,c:b.storm?'t':'g'}];board.setArrows(arr);
      if(!st.hint.shown){st.hint.shown=1;let q=null;try{q=hintWhy(b)}catch(e){console.warn('hintWhy',e)}if(q&&q.length){HQ={fen,sq:b.to,k:'good',from:b.from,to:b.to,why:q,b};board.render()}let adm=null;if(window.STORM_ADMIN&&b.all){adm=b.all.map((r,i)=>{let why=[];try{why=hintWhy({...b,m:r.m,from:r.m.from,to:r.m.to,cp:r.cp,wx:r.wx,railLost:r.lost,gamble:r.gamble,
          storm:!!(r.v&&r.v.c==='storm'),why:r.v&&r.v.c==='storm'?r.v.why:null,depBlock:null,depSkip:null,depGuard:null,next:null,gap:null,pv:i===0?b.pv:null,alt:i>0})}catch(e){}
          if(r.thr>.005)why.unshift(`🎰 Після цього суперник зможе стати на автомат${r.dm?` (${r.dm.from}→${r.dm.to})`:''}: це забирає в тебе ${Math.round(r.thr*100)}% шансу на перемогу.`);
          let san=`${r.m.from}→${r.m.to}`;if(r.wx&&r.wx.pop)san=`${r.m.from}→${r.m.to} (б'є бульбашку)`;else if(!r.m.special){const x=new Chess(b.fen).move({from:r.m.from,to:r.m.to,promotion:r.m.promotion||'q'});if(x)san=x.san}
          const tags=[];if(r.gamble)tags.push('🎰 спін');if(r.thr>.005)tags.push(`🎰 пускає на деп −${Math.round(r.thr*100)}%`);if(r.lost&&r.lost.length)tags.push('🚂 втрата на рейках');if(r.m.special)tags.push('🌦 погодний');if(r.wx&&r.wx.portal)tags.push('🌀 портал');if(r.wx&&r.wx.pop)tags.push('🫧 бульбашка');if(r.v&&r.v.c)tags.push(r.v.c);
          return{san,from:r.m.from,to:r.m.to,sc:r.sc,cp:r.cp,tags,why}})}
        log.push({e:`💡 Підказка: найкращий хід ${b.from}→${b.to}${b.storm?' (з урахуванням погоди)':''}${q?'. Натисни <b>?</b> на дошці, щоб побачити, чому':''}`,adm});snd&&snd('good');render();board.setArrows(arr)}}).catch(e=>console.warn('hint',e))}
  async function showEvent(k,res){
    if(!me.alive)return;if(VW!=null)exitView();busy=true;const ev=EVENTS[k]||{i:'🌫',n:'Погода'}; /* (a friend with an older version may send a removed event) */
    const fen=g.fen();const map0=mapOf(g);const turn=g.turn();
    const X={turn,fen,human};
    if(k==='ufoBack')st.ufo=null;if(k==='crowBack')st.crow=null;if(k==='ghostGone')st.ghost=null;
    {const r0=$('#board').getBoundingClientRect();if(r0.top<0||r0.bottom>innerHeight){$('#board').scrollIntoView({block:'center'});await sleep(250)}}
    const rect=$('#board').getBoundingClientRect();
    const ctx={...X,res,map0,flip:board.flip,last:board.last,rect,speed:opt.gallery&&GAL_FULL?1:MINI,hide2D:h=>{$('#board').style.visibility=h?'hidden':''}};
    board.sel=null;board.render();
    let applied=false;
    const apply=()=>{if(applied||!me.alive)return;applied=true;
      if(res.fen!==g.fen()){g=new Chess(res.fen);board.set(g)}
      board.last=null;board.arrows=[];board.badge=null;
      if(res.freeze)res.freeze.forEach(s=>st.frozen[s]=4);
      if(res.ufo)st.ufo={p:res.ufo.p,at:ply+4};
      if(res.crow)st.crow={p:res.crow.p,at:ply+4};if(res.ghost)st.ghost={sq:res.ghost.sq,type:res.ghost.p.type,color:res.ghost.p.color,until:ply+10};if(res.rev)st.rev={w:true,b:true};if(res.hint)st.hint={c:res.hint.c};
      if(res.train)st.train={...res.train,at:ply+6};if(res.trainGo)st.train=null;
      if(k==='depSpin')st.dep=null; /* one spin only */
      if(res.depSq)st.dep={sq:res.depSq,until:ply+16};
      if(res.sun){st.sun={...res.sun};st.sunT={w:res.sun.w&&g.get(res.sun.w)?g.get(res.sun.w).type:null,b:res.sun.b&&g.get(res.sun.b)?g.get(res.sun.b).type:null}}if(res.lane)st.lane={...res.lane,until:ply+6};if(res.bub){st.bub=st.bub||{};res.bub.forEach(q=>st.bub[q]=1);st.bubUntil=ply+20}
      if(res.portals)st.portals={list:res.portals,until:ply+16};
      for(const c of res.ch)if(c.t==='move'&&st.frozen[c.from]){st.frozen[c.to]=st.frozen[c.from];delete st.frozen[c.from]}
      for(const c of res.ch)if(c.t==='kill')delete st.frozen[c.sq];
      followCh(res.ch);
      board.skipAnim=true;board.render()};
    if(!(opt.gallery&&GAL_FULL)){board.sel=null;if(window.STORM_FX){try{await window.STORM_FX.play(k,{res,board,H:{noise,tone,SFX,ac},speed:1},apply)}catch(e){console.warn('fx',e)}}else await playMini(k,ctx)}
    else try{await play3D(k,ctx)}catch(e){console.warn('storm 3D failed',e);$('#board').style.visibility='';try{W3.on=false;W3.cv&&(W3.cv.style.display='none');W3.ui&&(W3.ui.style.display='none')}catch(_){}await play2D(k,ctx)}
    if(!me.alive){$('#board').style.visibility='';return}
    apply();
    board.render();
    if(!ev.hidden){S.storm.seen[k]=(S.storm.seen[k]||0)+1;save()}
    log.push({e:`${ev.i} ${esc(res.note)}`,h:H.length});H.push({ev:k,i:ev.i,note:res.note,fen:g.fen()});
    render({h:`${ev.i} <b>${ev.n}</b><br>${esc(res.note)}`,k:res.miss?'':'warn'});
    if(checkOver())return;
    if(g.in_check())snd&&snd('check');
    showHint();
  }
  /* epic moments on the normal board: castling, promotion, checkmate, stalemate (no text) */
  async function specialFx(mv,noAnim){
    if(!me.alive)return;
    try{
      if(st.hide){const base={color:mv.color,drag:!!noAnim,board,ac,alive:()=>me.alive,done(){if(!st.hide)return;st.hide=null;if(me.alive){board.skipAnim=true;board.render()}}};
        if(mv.flags.includes('p'))await STORM_MOVES.promo({...base,from:mv.from,to:mv.to,promo:mv.promotion,captured:mv.captured,fen:g.fen()});
        else{const r=mv.from[1],ks=mv.flags.includes('k');await STORM_MOVES.castle({...base,kFrom:mv.from,kTo:mv.to,rFrom:(ks?'h':'a')+r,rTo:(ks?'f':'d')+r})}
        if(!me.alive)return}
      /* checkmate and stalemate end with the fight; an ordinary check plays nothing */
      if(!allMoves().length&&window.STORM_MATE){const king=board.kingSq(g.turn());
        await window.STORM_MATE.play({fen:g.fen(),kingSq:king,color:mv.color,checkers:attackersOf(g,king,mv.color).map(c=>c.sq),pat:!g.in_check(),bub:st.bub?Object.keys(st.bub):[],board,H:{ac},alive:()=>me.alive,
          onDead(){if(st.dead)return;st.dead=king;board.skipAnim=true;board.render()}})}
    }catch(e){console.warn('fx',e);if(st.hide){st.hide=null;board.skipAnim=true;board.render()}}
  }
  /* test hook: set a position and weather state, read moves */
  me._hintDemo=async d=>{if(busy||over)return'busy';g=new Chess(d.fen);board.g=g;board.set(g);board.arrows=[];HQ=null;
    Object.assign(st,{frozen:{},train:null,bub:null,dep:null,sun:null,lane:null,portals:null,ghost:null,rev:null});if(d.st)d.st(st,ply);
    st.hint={c:g.turn()};board.render();render();showHint();
    for(let i=0;i<80&&!(HQ&&HQ.fen===g.fen());i++){await sleep(250);if(!me.alive)return'gone'}
    if(!HQ)return'none';await sleep(900);if(me.alive&&HQ)hintDemo(HQ);return'ok'};
  me._setup=(fen,patch)=>{g=new Chess(fen);board.g=g;board.set(g);Object.assign(st,patch||{});board.render();return{targets:sq=>board.targets(sq).map(m=>m.to),over:()=>over,fen:()=>g.fen(),ply:()=>ply,H:()=>H,st}};
  me._mv=(from,to,pr)=>{if(busy||over)return'busy';const mv=playMove({from,to,promotion:pr||'q'});if(!mv)return'illegal';afterMove(mv);return'ok'};
  /* ---- engine helpers shared by the live badges and the review ---- */
  const EVC={};
  function evalFen(fen){
    if(EVC[fen])return EVC[fen];
    const t=new Chess(fen);
    if(t.in_checkmate())return EVC[fen]=Promise.resolve({cp:-10000,best:null,second:null});
    if(t.game_over())return EVC[fen]=Promise.resolve({cp:0,best:null,second:null});
    /* one retry: if the engine stalled it has been restarted by now */
    const run=()=>coachE.analyse(fen,{depth:12,time:350,multipv:2}).then(a=>({cp:a.cp,best:a.best,second:a.lines[1]?a.lines[1].cp:null}));
    return EVC[fen]=run().catch(()=>run()).catch(()=>{delete EVC[fen];return null});
  }
  async function rateMove(h){
    if(h.R!==undefined)return h.R;
    const[b,a]=await Promise.all([evalFen(h.fenB),evalFen(h.fenA)]);
    if(!b||!a)return h.R=null;
    const cb=b.cp;let ca=mUci(h.mv)===b.best?cb:-a.cp;
    const drop=cb-ca;const caN=drop>45?ca+45:cb;
    /* opening theory: the first moves of the game, still level and sound, count as book (same rule as the game review) */
    const ms=H.filter(x=>x.mv),i=ms.indexOf(h),prev=i>0&&i<10?await rateMove(ms[i-1]):null;
    const book=i>=0&&i<10&&!h.mv.special&&(i===0||(prev&&prev.c==='book'))&&drop<70&&Math.abs(cb)<120&&(!h.mv.captured||h.mv.captured==='p');
    let c;try{c=book?'book':classifyMove(h.fenB,h.mv,cb,mUci(h.mv)===b.best?cb:caN,b.best,b.second)}catch(e){c=null}
    const w=wxVerdict(h,c,wc(cb)-wc(ca),b,a);const sF=w&&w.fair?Math.max(ca,cb):ca;
    /* only the usual chess.com badges: the weather's "best" is shown as ★ best, a dep step keeps the engine's own badge */
    const wc2=!w?c:w.c==='storm'?(c==='brilliant'||c==='great'?c:'best'):w.c==='gamble'?c:w.c;
    return h.R={cb,s:sF,e:h.mv.color==='w'?sF:-sF,b:b.best,sc:b.second,c:wc2,why:w?w.why:null,wxv:!!w,wxk:w?w.c:null};
  }
  /* Stockfish does not know the weather. A move that answers it (runs from the rails, guards a frozen piece) gets
     its own badge, ϟ "Погодний хід"; walking into the train is a mistake whatever the engine thinks */
  /* Stockfish does not know the weather. wxVerdict looks at what the weather did around the move and either
     keeps the engine's verdict (null) or replaces it: ϟ storm = the best move once the weather is counted,
     $ gamble = a spin on the slot machine, or a real mistake the engine could not see.  loss = engine's win-chance loss */
  function wxVerdict(h,c,loss,b,a){const W=h.wx,mv=h.mv;if(!W||!mv)return null;const V={p:1,n:3,b:3,r:5,q:9,k:0},val=t=>V[t]||0,me2=mv.color,op=me2==='w'?'b':'w';
    const bad=c==='blunder'||c==='mistake';
    /* a capture of a bubbled piece: the bubble pops, the attacker bounces home, the piece stays */
    if(W.pop){const v=val(W.pop.p);return v>=3?{c:'storm',why:`лопнув бульбашку на ${W.pop.sq}: тепер ${PACC[W.pop.p]} знову можна взяти`,fair:1}:{c:'inaccuracy',why:`хід витрачено на бульбашку пішака`,fair:1}}
    /* weather moves the engine cannot play: the sun's king step, the rainbow ride, taking your own piece in reverse */
    if(mv.special){const how=(mv.san||'').slice(-2).includes('☀')?'sun':(mv.san||'').includes('🌈')?'lane':'rev';
      const nm={sun:'сонячний крок королем',lane:'проїзд райдугою',rev:'взяття своєї фігури під час перевертання'}[how];
      if(loss==null)return null;
      if(loss<.04)return{c:'storm',why:`${nm}: найкраще, що дала погода`,fair:1};return{c:loss<.1?'good':loss<.2?'inaccuracy':loss<.3?'mistake':'blunder',why:null}}
    /* through a portal */
    if(W.portal){if(loss==null)return null;if(loss<.04)return{c:'storm',why:`портал перекинув ${PACC[mv.piece]} на ${W.portal}: вигідний стрибок`,fair:1};return null}
    /* the slot machine: whatever the engine says, it is a bet (65% to lose the piece) */
    if(W.dep&&mv.to===W.dep&&mv.piece!=='k')return{c:'gamble',why:`${PNAME[mv.piece]} ${mv.piece==='r'?'стала':'став'} на автомат: 65% зникне, 35% покращиться або подвоїться`,fair:1};
    /* the train */
    if(W.train){const F='abcdefgh'[W.train.f],left=W.train.at-W.p,fromOn=mv.from[0]===F,toOn=mv.to[0]===F;
      if(mv.piece!=='k'&&fromOn&&!toOn&&left<=4&&c!=='blunder')return{c:'storm',why:`${PNAME[mv.piece]} вчасно втік${mv.piece==='r'?'ла':''} з рейок: поїзд уже близько`,fair:1};
      if(mv.piece!=='k'&&!fromOn&&toOn&&left<=2)return{c:val(mv.promotion||mv.piece)>=3?'blunder':'mistake',why:`${PNAME[mv.piece]} ${mv.piece==='r'?'стала':'став'} під поїзд`};
      /* left a piece on the rails although the train comes before your next move */
      if(left<=2){const A=new Chess(h.fenA),B0=new Chess(h.fenB);let worst=null;
        /* only a piece that COULD have run counts: a frozen or boxed-in one was lost anyway */
        const couldRun=q=>!(W.frozen&&W.frozen[q])&&B0.moves({square:q,verbose:true}).some(x=>x.to[0]!==F);
        for(let r=1;r<=8;r++){const q=F+r,pc=A.get(q);if(pc&&pc.color===me2&&pc.type!=='k'&&val(pc.type)>=3&&couldRun(q)&&(!worst||val(pc.type)>val(worst.t)))worst={q,t:pc.type}}
        if(worst&&mv.captured&&val(mv.captured)>val(worst.t)&&c!=='blunder'&&c!=='mistake')return{c:'storm',why:`віддав поїзду ${ACC[worst.t]}, зате забрав ${ACC[mv.captured]}`,fair:1};
        if(worst&&mv.captured&&val(mv.captured)>=val(worst.t))worst=null;
        if(worst)return{c:val(worst.t)>=5?'blunder':'mistake',why:`${PNAME[worst.t]} на ${worst.q} ${worst.t==='r'?'лишилась':'лишився'} на рейках, а поїзд от-от проїде`}}}
    /* frozen pieces cannot run */
    const fz=Object.keys(W.frozen||{});
    if(fz.length&&!bad){const B=new Chess(h.fenB),A=new Chess(h.fenA);
      for(const q of fz){if(q===mv.from)continue;const pc=B.get(q);if(!pc||pc.type==='k')continue;
        if(pc.color===me2&&attackersOf(B,q,op).length&&!attackersOf(B,q,me2).length&&A.get(q)&&attackersOf(A,q,me2).length)return{c:'storm',why:`захистив замороженого ${PACC[pc.type]} на ${q}: він не може втекти`,fair:1};
        /* still frozen on its owner's next turn, and now hit for the first time */
        if(pc.color===op&&(W.frozen[q]||0)>=2&&val(pc.type)>=3&&A.get(q)&&!attackersOf(B,q,me2).length&&attackersOf(A,q,me2).length&&!attackersOf(A,q,op).length)return{c:'storm',why:`напав на замороженого ${PACC[pc.type]} на ${q}: він не втече`,fair:1}}}
    /* the engine thinks bubbled pieces can be taken: its alarms about them are false */
    if(bad||c==='inaccuracy'){const tgt=x=>x&&x.slice(2,4);
      if(a&&a.best&&W.bubA.includes(tgt(a.best)))return{c:'good',why:`Stockfish хотів забрати фігуру в бульбашці, але це неможливо`,fair:1};
      if(b&&b.best&&W.bubB.includes(tgt(b.best)))return{c:'good',why:null,fair:1}}
    /* a ghost leaves soon by itself: taking it is worth little */
    if(W.ghost&&mv.captured&&mv.to===W.ghost.sq&&W.ghost.color===op&&W.ghost.until-W.p<=2&&(c==='best'||c==='great'||c==='brilliant'))return{c:'good',why:`привид і так зник би за хід`,fair:1};
    return null}
  /* online: the side with the stronger engine rates every move and sends the verdicts, so both see the same badges */
  const RCACHE={},RWAIT={};
  function engScore(){const e=coachE;return e.native?4:e.multi?3:e.full?2:1}
  async function liveRate(h){
    const i=H.filter(x=>x.mv).indexOf(h);let R=null;
    if(NETM&&peerEs!=null&&peerEs>engScore()){R=RCACHE[i]||await Promise.race([new Promise(r=>{RWAIT[i]=r}),sleep(8000).then(()=>null)]);delete RWAIT[i];if(R&&h.R===undefined)h.R=R}
    if(!R)R=await rateMove(h);
    if(NETM&&R&&!(peerEs!=null&&peerEs>engScore()))netSend({t:'rate',i,R});
    if(!R||!R.c||!me.alive||RV)return;
    if(R.wxv&&R.why&&!h.wxLogged){h.wxLogged=1;log.push({e:`${R.wxk==='storm'?'🌦 Найкраще з урахуванням погоди':R.wxk==='gamble'?'🎰 Ризик на автоматі':'⚠ Погода'}: ${R.why}.`});render()}
    /* the badge belongs to the latest move while its piece still stands where it went (weather events do not wipe it) */
    /* remember it even if the piece is still on its way (bubble bounce, portal): board.render shows it once it stands there */
    {const ms=H.filter(x=>x.mv);if(ms[ms.length-1]!==h)return}liveBadge={h,cls:R.c};if(!badgeOk(h))return;if(VW==null&&board.g===g){board.badge={sq:bsq(h),cls:R.c};board.skipAnim=true;board.render()}
  }
  /* where the moved piece really stands: home again after popping a bubble, at the exit after a portal */
  function bsq(h){const W=h.wx||{};return W.pop?h.mv.from:W.portal||h.mv.to}
  function badgeOk(h){const ms=H.filter(x=>x.mv);if(ms[ms.length-1]!==h)return false;const p=g.get(bsq(h));return!!p&&p.color===h.mv.color
  }

  /* ---- post-game review: how well each side played, move by move ---- */
  async function openReview(){
    if(RV)return;RV={idx:-1,tok:0};const myRV=RV;
    const moves=H.filter(x=>x.mv);
    const back=()=>{RV=null;document.removeEventListener('keydown',RVkey);board.badge=null;board.arrows=[];g&&board.set(g);render()};
    const RVkey=e=>{if(!RV||!RV.ready)return;if(e.key==='ArrowLeft'){step(-1);e.preventDefault()}if(e.key==='ArrowRight'){step(1);e.preventDefault()}};
    myRV.back=back;
    $('#pf').innerHTML=`<button class="btn g" id="rvBack">← Назад</button>`;$('#pf').style.display='flex';$('#rvBack').onclick=back;
    for(let i=0;i<moves.length;i++){
      if(RV!==myRV||!me.alive)return;
      $('#pb').innerHTML=`<div class="card"><h4>📈 Розбір партії</h4><div class="small mut">Тренер аналізує хід ${i+1} з ${moves.length}…</div><div class="tbar" style="margin-top:8px"><i style="width:${Math.round(i/moves.length*100)}%;background:var(--green)"></i></div></div>`;
      await rateMove(moves[i]);
    }
    if(RV!==myRV||!me.alive)return;
    const mvs=moves.map(m=>m.mv),rev=moves.map(m=>m.R);
    let CC=[];try{CC=ccClassify(mvs,rev)}catch(e){CC=rev.map(()=>'')}
    RV.CL=moves.map((m,i)=>{const R=rev[i];if(!R)return null;if(R.wxv)return R.c;const c=CC[i];if(c)return c;if(['mistake','blunder','miss'].includes(R.c))return'inaccuracy';return R.c==='book'?'best':R.c});
    RV.moves=moves;RV.ready=true;
    const acc=col=>{const a=[];moves.forEach(m=>{if(m.mv.color!==col||!m.R)return;const x=50+50*wc(m.R.cb),y=50+50*wc(m.R.s);a.push(Math.max(0,Math.min(100,103.1668*Math.exp(-0.04354*Math.max(0,x-y))-3.1669)))});return a.length?Math.round(a.reduce((p,q)=>p+q,0)/a.length):null};
    RV.acc={w:acc('w'),b:acc('b')};
    document.addEventListener('keydown',RVkey);
    S.storm.lastAcc=human?RV.acc[human]:null;save();
    showRV();
  }
  function step(d){if(!RV||!RV.ready)return;RV.idx=Math.max(-1,Math.min(RV.moves.length-1,RV.idx+d));showRV()}
  function showRV(){
    const moves=RV.moves,CL=RV.CL,i=RV.idx;
    const keys=['brilliant','great','best','excellent','good','book','inaccuracy','mistake','miss','blunder'];
    const cnt=(col,k)=>CL.filter((c,j)=>c===k&&moves[j].mv.color===col).length;
    const nameOf=col=>opt.mode==='friend'?(col==='w'?'Білі':'Чорні'):col===human?'Ти':(NETM?'Друг':'Бот');
    /* board */
    if(i<0){board.set(new Chess(moves[0]?moves[0].fenB:undefined));board.last=null;board.badge=null;board.arrows=[];board.render()}
    else{const m=moves[i],c=CL[i];const t=new Chess(m.fenA);board.g=t;board.sel=null;board.last=[m.mv.from,m.mv.to];board.badge=c&&CLS[c]?{sq:m.mv.to,cls:c}:null;board.arrows=[];
      if(m.R&&m.R.b&&m.R.b!==mUci(m.mv)&&['inaccuracy','mistake','blunder','miss','good'].includes(c))board.arrows.push({from:m.R.b.slice(0,2),to:m.R.b.slice(2,4),c:'g'});
      board.skipAnim=true;board.render()}
    /* move list with weather events between the moves */
    let html='',k=0;
    for(const x of H){
      if(x.ev){html+=`<div class="e">${x.i} ${esc(x.note)}</div>`;continue}
      const j=k++;const c=CL[j];const B=c&&CLS[c];const n=+x.fenB.split(' ')[5];
      html+=`<span class="rvm ${j===i?'on':''}" data-j="${j}" style="cursor:pointer;padding:1px 4px;border-radius:4px;white-space:nowrap;${j===i?'background:#4b4847':''}">${x.mv.color==='w'?n+'.':''}${B?`<b style="color:${B.c}">${B.s}</b> `:''}${esc(x.mv.san)}</span> `;
    }
    const m=i>=0?moves[i]:null,c=m?CL[i]:null;
    let note='Натисни на хід або гортай стрілками ← →.';
    if(m&&c&&CLS[c]){const bestSan=m.R&&m.R.b&&m.R.b!==mUci(m.mv)?sanOf(m.fenB,m.R.b):null;
      note=`<b style="color:${CLS[c].c}">${CLS[c].s} ${esc(m.mv.san)}: ${CLS[c].n}</b>${bestSan&&['inaccuracy','mistake','blunder','miss','good'].includes(c)?`<br>Найкраще було <b>${esc(bestSan)}</b> (зелена стрілка).`:''}`}
    $('#pb').innerHTML=`<div class="card"><h4>📈 Розбір партії</h4>
      <div class="row" style="gap:10px">${['w','b'].map(col=>`<div style="flex:1;text-align:center;background:var(--panel2);border-radius:8px;padding:8px"><div class="small mut">${nameOf(col)} (${col==='w'?'білі':'чорні'})</div><div class="big">${RV.acc[col]==null?'—':RV.acc[col]+'%'}</div><div class="small dim">точність</div></div>`).join('')}</div>
      <div style="margin-top:8px">${keys.filter(k=>cnt('w',k)||cnt('b',k)).map(k=>`<div class="small row" style="justify-content:space-between;margin:2px 0"><span style="width:28px;text-align:center">${cnt('w',k)}</span><span><b style="color:${CLS[k].c}">${CLS[k].s}</b> ${CLS[k].n}</span><span style="width:28px;text-align:center">${cnt('b',k)}</span></div>`).join('')}</div></div>
      <div class="card small">${note}</div>
      <div class="card"><div class="wxLog" style="max-height:220px">${html}</div></div>`;
    document.querySelectorAll('.rvm').forEach(e=>e.onclick=()=>{RV.idx=+e.dataset.j;showRV()});
    const on=document.querySelector('.rvm.on');if(on)on.scrollIntoView({block:'nearest'});
    $('#pf').innerHTML=`<button class="btn g sm" id="rvBack">← Назад</button><button class="btn g sm" id="rvS">⏮</button><button class="btn g sm" id="rvP">◀</button><button class="btn sm" id="rvN">▶</button><button class="btn g sm" id="rvE">⏭</button>`;$('#pf').style.display='flex';
    $('#rvBack').onclick=RV.back;$('#rvS').onclick=()=>{RV.idx=-1;showRV()};$('#rvP').onclick=()=>step(-1);$('#rvN').onclick=()=>step(1);$('#rvE').onclick=()=>{RV.idx=RV.moves.length-1;showRV()};
  }

  /* ---- live events: they start, then run on their own for ~10 s while the game goes on ---- */
  async function startLive(k){
    if(VW!=null)exitView();const ev=EVENTS[k];busy=true;
    {const r0=$('#board').getBoundingClientRect();if(r0.top<0||r0.bottom>innerHeight){$('#board').scrollIntoView({block:'center'});await sleep(250)}}
    S.storm.seen[k]=(S.storm.seen[k]||0)+1;save();
    log.push({e:`${ev.i} ${esc(ev.n)}`,h:H.length});H.push({ev:k,i:ev.i,note:ev.n,fen:g.fen()});
    render({h:`${ev.i} <b>${ev.n}</b><br>${esc(ev.d)}`,k:'warn'});
    const A=liveApi(k);st.live=A;A.v=ev.view?ev.view(A):{};if(NETM)netSend({t:'live',k});
    ev.run(A).catch(e=>console.warn('live',e)).finally(()=>{if(NETM)netSend({t:'lve'});A.cleanup();if(st.live===A)st.live=null;if(me.alive&&!over){board.render();if(!busy)render()}});
    await sleep(1500);   /* let the intro play before the turn continues */
  }
  function liveApi(k){
    const ev=EVENTS[k];const B=$('#board');
    const lay=document.createElement('div');lay.className='wxMini';lay.style.zIndex='31';B.appendChild(lay);
    const page=document.createElement('div');page.style.cssText='position:fixed;inset:0;z-index:940;pointer-events:none;overflow:hidden';document.body.appendChild(page);
    const sqEl=sq=>{for(let i=0;i<64;i++)if(board.idxToSq(i)===sq)return board.sqs[i];return null};
    const NH=NETM&&HOST,tell=(c,a)=>{if(NH)netSend({t:'lvx',c,a})};
    const A={k,lay,page,human,mode:opt.mode,moveFns:[],_clean:[],_poke:[],ended:false,q:Promise.resolve(),
      alive:()=>me.alive&&!over&&!RV&&!A.ended,
      g:()=>g,map:()=>mapOf(g),busy:()=>busy,
      rect:()=>B.getBoundingClientRect(),sz:()=>B.getBoundingClientRect().width/8,
      center(sq){const br=B.getBoundingClientRect(),r=sqEl(sq).getBoundingClientRect();return{x:r.left-br.left+r.width/2,y:r.top-br.top+r.height/2}},
      pageCenter(sq){const r=sqEl(sq).getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}},
      onMove(f){A.moveFns.push(f)},onClean(f){A._clean.push(f)},
      threat(list){st.threat=list&&list.length?list:null},
      /* pieces a live event draws itself (kept apart from st.hide, which belongs to castling / promotion) */
      hide(list){st.liveHide=list&&list.length?list:null;A.hid=!!st.liveHide;board.skipAnim=true;board.render()},
      stopProp(el){['pointerdown','mousedown','touchstart','click'].forEach(t=>el.addEventListener(t,e=>e.stopPropagation()))},
      fx(c,...a){tell(c,a);const f=A.v&&A.v[c];try{return f?f(...a):undefined}catch(e){console.warn('live fx',e)}},
      poke(){if(NETM&&!HOST)netSend({t:'lvc'});else A._poke.forEach(f=>f())},onPoke(f){A._poke.push(f)},
      say(h){tell('@say',[h]);A.sayL(h)},sayL(h){if(me.alive&&!over&&!RV)render({h:`${ev.i} <b>${ev.n}</b><br>${h}`,k:'warn'})},
      log(note){tell('@log',[note]);A.logL(note)},
      logL(note){if(!note)return;if(VW!=null)exitView();log.push({e:`${ev.i} ${esc(note)}`,h:H.length});H.push({ev:k,i:ev.i,note,fen:g.fen()})},
      banner(title,sub){tell('@banner',[title,sub]);return A.bannerL(title,sub)},
      bannerL(title,sub){if(!A.alive())return Promise.resolve();const K=fxLayer();fxBanner(K,{icon:ev.i,title,sub,col:'#ff4d6d',dur:1300});return K.finish()},
      flash(sq,col){tell('@flash',[sq,col]);A.flashL(sq,col)},
      flashL(sq,col){const e=sqEl(sq);if(!e)return;const d=document.createElement('div');d.style.cssText=`position:absolute;inset:0;background:${col};pointer-events:none;z-index:5`;e.appendChild(d);d.animate([{opacity:.85},{opacity:0}],{duration:700,fill:'forwards'});setTimeout(()=>d.remove(),720)},
      shake(px){B.animate([{transform:'translate(0,0)'},{transform:`translate(${px}px,${-px/2}px)`},{transform:`translate(${-px}px,${px/2}px)`},{transform:'translate(0,0)'}],{duration:180})},
      set(m,ch,note,o){
        if(!A.alive())return false;const fen=valid(m,g.turn(),g.fen());if(!fen)return false;if(VW!=null)exitView();
        g=new Chess(fen);
        followCh(ch);for(const c of ch){if(c.t==='kill')delete st.frozen[c.sq];
          if(c.t==='move'&&st.frozen[c.from]){st.frozen[c.to]=st.frozen[c.from];delete st.frozen[c.from]}}
        board.last=null;board.arrows=[];board.badge=null;const sl=o&&o.slide;board.skipAnim=!sl;board.animDur=sl||null;board.set(g);board.animDur=null;
        A.logL(note);if(NH)netSend({t:'lvs',fen,note:note||null,slide:sl||0});if(note&&!busy&&!RV)render();
        if(checkOver()){A.ended=true;return true}
        unstick();if(g.in_check())snd&&snd('check');
        if(opt.mode==='bot'&&g.turn()!==human&&!busy)botMove();
        return true},
      kill(sq,note){const m=mapOf(g);const p=m[sq];if(!p||p.type==='k')return false;delete m[sq];return A.set(m,[{t:'kill',sq,p}],note)},
      move(from,to,note,o){const m=mapOf(g);const p=m[from];if(!p||m[to]||p.type==='k')return false;if(p.type==='p'&&(to[1]==='1'||to[1]==='8'))return false;delete m[from];m[to]=p;return A.set(m,[{t:'move',from,to}],note,o)},
      add(sq,p,note){const m=mapOf(g);if(m[sq])return false;m[sq]=p;return A.set(m,[{t:'add',sq}],note)},
      randomMove(){if(over||!me.alive||busy)return;const ms=g.moves({verbose:true}).filter(m=>!st.frozen[m.from]);if(!ms.length)return;const mv=g.move(rnd(ms));if(mv)afterMove(mv)},
      cleanup(){if(A.done)return;A.done=true;A.ended=true;st.threat=null;if(A.hid){st.liveHide=null;A.hid=false}lay.remove();page.remove();try{A.v&&A.v.cleanup&&A.v.cleanup()}catch(e){}A._clean.forEach(f=>{try{f()}catch(e){}})}};
    return A;
  }
  async function botMove(){
    if(over||!me.alive)return;busy=true;if(st.hint&&st.hint.c===g.turn())st.hint.shown=1;render();
    {const lh=H.filter(x=>x.mv).pop();if(lh&&lh.rp)await Promise.race([lh.rp,sleep(1500)]);if(over||!me.alive)return}
    const t0=Date.now();let uci=null;
    const ms=g.moves({verbose:true}).filter(m=>!st.frozen[m.from]&&!bubBlocked(m.from,m.to));
    if(!ms.length){const sp=allMoves().filter(m=>m.special&&!st.frozen[m.from]);if(sp.length){await sleep(700);if(!me.alive||over)return;const mv=playMove(rnd(sp));if(mv){afterMove(mv);return}}busy=false;return}
    /* the bot sees the rails and the portals */
    const rail=st.train?FILES[st.train.f]:null,left=st.train?st.train.at-ply:99;
    let calm=ms.filter(m=>!portalExit(m)&&!(rail&&left<=2&&m.to[0]===rail&&m.piece!=='k')&&!(st.dep&&m.to===st.dep.sq&&m.piece!=='p'&&m.piece!=='k')&&!(st.bub&&m.captured&&st.bub[m.flags.includes('e')?m.to[0]+m.from[1]:m.to]));if(!calm.length)calm=ms;
    const flee=rail&&left<=4?calm.filter(m=>m.from[0]===rail&&m.to[0]!==rail&&m.piece!=='k'):[];
    if(flee.length&&Math.random()<(left<=2?.8:.35))calm=flee;
    const sm=calm.length<g.moves().length?calm.map(mUci).join(' '):null;
    const fenThink=g.fen();
    const dodge=st.threat&&st.threat.length?ms.filter(m=>st.threat.includes(m.from)):[];
    if(dodge.length&&Math.random()<.65)uci=mUci(rnd(dodge));
    else if(Math.random()<L.rnd){const caps=calm.filter(m=>m.captured);uci=mUci(Math.random()<.5&&caps.length?rnd(caps):rnd(calm))}
    else{try{const a=await (opt.level>=5?botStrongE:botE).analyse(g.fen(),{depth:L.depth,time:L.time,skill:L.skill,searchmoves:sm});uci=a.best;
      /* is a jump through a portal better? */
      if(st.portals&&calm!==flee){let top=a.cp+40;for(const m of ms.filter(portalExit).slice(0,6)){const t=new Chess(g.fen());t.move(m);const f=portalFen(t.fen(),m.to,portalExit(m));if(!f)continue;const tt=new Chess(f);let v;if(tt.in_checkmate())v=10000;else if(tt.game_over())v=0;else{const b=await botE.analyse(f,{depth:Math.min(9,L.depth||9),time:120});v=-b.cp}if(v>top){top=v;uci=mUci(m)}}}}catch(e){}}
    if(!uci||!ms.some(m=>mUci(m)===uci||mUci(m)===uci.slice(0,4)))uci=mUci(rnd(ms));
    const wt=550+Math.random()*450-(Date.now()-t0);if(wt>0)await sleep(wt);
    if(!me.alive||over)return;
    /* a live event may have changed the board while the bot was thinking */
    if(g.fen()!==fenThink||g.turn()===human){busy=false;if(g.turn()!==human&&!over)setTimeout(botMove,60);return}
    const mv=g.move(uciObj(uci));if(!mv){busy=false;if(g.turn()!==human&&!over)setTimeout(botMove,60);return}
    afterMove(mv);
  }
  me._tw=k=>{st.twist=k;nextAt=ply+1;render();return'ok'};
  /* gallery: the whole surprise at once — the card, then the vote or the lord, then the event */
  me._twDemo=k=>{if(busy||over)return'busy';busy=true;(async()=>{await twAnnounce(k);if(!me.alive)return;let ev=null,extra={};
      if(k==='vote')ev=await runVote(voteCards(rnd(forecast.filter(okEv).length?forecast.filter(okEv):forecast)));else if(k==='pick')ev=await runPick();else{const r=await runLord();if(r){ev=r.k;if(r.sq)extra={at:r.sq,lord:r.c}}}
      if(!me.alive)return;if(ev)await runEvent(ev,extra)})().finally(()=>{busy=false;render()});return'ok'};
  me._ev=(k,p)=>{if(busy||over||(NETM&&!HOST))return'busy';runEvent(k,{test:true,crowP:p||{type:'p',color:'w'},ufoP:p||{type:'n',color:'w'},depSq:k==='depSpin'?rnd(nonKings(mapOf(g))):null}).then(()=>{busy=false;render();sendReady();if(opt.mode==='bot'&&g.turn()!==human&&!over)botMove()});return'ok'};
  function stop(keepNet){me.alive=false;try{TWU&&TWU.close()}catch(e){}document.querySelectorAll('.wxTw,.wxTwAnn,.hdBoardBack').forEach(e=>e.remove());try{me.closeQuill&&me.closeQuill()}catch(e){}document.querySelectorAll('.wxLetter').forEach(e=>e.remove());document.removeEventListener('keydown',histKey);if(st.live){try{st.live.cleanup()}catch(e){}st.live=null}$('#evalbar').style.visibility='';if(RV&&RV.back){const b=RV.back;RV=null;try{b()}catch(e){}}delete board.targets;delete board.render;$('#board').style.visibility='';board.arrows=[];
    if(W3.on){W3.speed=20}
    if(NETM&&!keepNet){netSend({t:'bye'});netClose()}}

  me.busy=()=>busy||(W3.on===true);
  if(opt.gallery){render({h:'🎬 <b>Галерея анімацій.</b> Обери будь-яку анімацію. Між анімаціями можна ходити фігурами.'});if(!opt.noPick)setTimeout(galleryPick,300);return me}
  render({h:NETM?`🌐 Ви з’єднані! Ти граєш <b>${human==='w'?'білими':'чорними'}</b>. Погода однакова для обох, і ви бачите її одночасно.`:opt.mode==='friend'?'Грайте по черзі на одному пристрої. Слідкуйте за прогнозом: погода б’є по обох однаково, але виграє той, хто краще нею скористається.':'Звичайні шахи… поки не зміниться погода. Стеж за прикметами: за хід до події з’являється попередження.'});
  if(opt.mode==='bot'&&g.turn()!==human)botMove();
  return me;
}

/* ================= SETUP VIEW ================= */
window.viewStorm=function(){
  css();loadThree().catch(()=>{});
  board.clear();board.flip=false;board.set(new Chess());board.canMove=()=>false;
  S.storm=S.storm||{games:0,seen:{}};
  if(!S.storm.found){S.storm.found=true;save();window.updSecret&&updSecret();toast('🌪 Ти знайшов секретний режим: Шахи-Буря!',3200)}
  let mode=S.stormMode||'bot',lvl=S.playLevel??1,col='w',freq=S.stormFreq||'normal',autoFlip=!!S.stormFlip,showQ=S.stormQ!==false;
  players(plHtml(mode==='bot'?'Бот':'Друг','','b'),plHtml('Ти','','w'));
  function ui(){
    const seen=S.storm.seen||{};
    panel('🌪 Шахи-Буря',`<div id="coachBox"></div>
      <div class="card"><h4>З ким граєш</h4><div class="chips">${[['bot','🤖 З ботом'],['friend','👥 З другом (на одному пристрої)'],['net','🌐 З другом по мережі']].map(([k,n])=>`<button class="chip ${mode===k?'on':''}" data-m="${k}">${n}</button>`).join('')}</div>
        ${mode==='friend'?`<label class="small" style="display:flex;gap:6px;margin-top:8px;cursor:pointer"><input type="checkbox" id="wxAF" ${autoFlip?'checked':''}> Перевертати дошку після кожного ходу</label>`:''}</div>
      ${mode==='bot'?`<div class="card"><h4>Суперник</h4><div class="list">${LEVELS.map((l,i)=>`<div class="it" data-lv="${i}" style="${i===lvl?'outline:2px solid var(--green)':''}"><img src="${PIC('b',['p','p','n','b','r','q','q','k','k'][i])}" width="28"><span class="nm">${l.n}</span><span class="dim small">~${l.elo}</span></div>`).join('')}</div>
        <h4 style="margin-top:12px">Колір</h4><div class="chips">${[['w','Білі'],['b','Чорні'],['r','Випадково']].map(([k,n])=>`<button class="chip ${col===k?'on':''}" data-c="${k}">${n}</button>`).join('')}</div></div>`:''}
      ${mode==='net'?`<div class="card"><h4>Твій колір</h4><div class="chips">${[['w','Білі'],['b','Чорні'],['r','Випадково']].map(([k,n])=>`<button class="chip ${col===k?'on':''}" data-c="${k}">${n}</button>`).join('')}</div>
        <div class="small mut" style="margin-top:8px">Натисни «Створити запрошення», надішли посилання другу (Telegram, Discord…). Коли він його відкриє, партія почнеться сама. Не закривай цю сторінку, поки чекаєш.</div></div>`:''}
      <div class="card"><h4>Як часто змінюється погода</h4><div class="chips">${Object.entries(FREQ).map(([k,[n,r]])=>`<button class="chip ${freq===k?'on':''}" data-f="${k}">${n}</button>`).join('')}</div>
        <div class="small mut" style="margin-top:6px">${FREQ[freq][1][0]===FREQ[freq][1][1]?`Рівно кожні ${FREQ[freq][1][0]/2} ходів.`:`Приблизно кожні ${Math.round(FREQ[freq][1][0]/2)}–${Math.round(FREQ[freq][1][1]/2)} ходів.`}</div></div>
      <div class="card"><label style="display:flex;gap:8px;align-items:flex-start;cursor:pointer"><input type="checkbox" id="wxQ" ${showQ?'checked':''} style="margin-top:3px"><span><b>📊 Показувати оцінку ходів під час гри</b><div class="small mut">Значки (!!, ★, ?, ??) на кожному ході й смужка переваги збоку.${mode==='net'?' Обираєш ти як господар: у друга буде так само.':''} Розбір партії після гри доступний завжди.</div></span></label></div>
      <div class="card"><h4>📖 Можлива погода</h4>${POOL.map(k=>`<div class="wxEv" style="${seen[k]?'':'opacity:.75'}"><span class="i">${EVENTS[k].i}</span><div style="flex:1"><b>${EVENTS[k].n}</b> <span class="tag" style="background:${RAR[EVENTS[k].rar].col};color:#111">${RAR[EVENTS[k].rar].n}</span>${seen[k]?` <span class="small dim">бачив ×${seen[k]}</span>`:''}<div class="small mut">${EVENTS[k].d}</div></div></div>`).join('')}</div>`,
      mode==='net'?`<button class="btn" id="wxInvite">🔗 Створити запрошення</button>`:`<button class="btn" id="wxStart">🌪 Грати</button>`);
    coachSay('Звичайні шахи на звичайній дошці. Але раз на кілька ходів камера відривається від дошки, фігури встають, і за вікном щось починається. По радіо дають прогноз: 4 види погоди, які можуть трапитися. Кожні 30 ходів прогноз змінюється.');
    document.querySelectorAll('[data-m]').forEach(e=>e.onclick=()=>{mode=e.dataset.m;S.stormMode=mode;save();players(plHtml(mode==='bot'?'Бот':'Друг','','b'),plHtml('Ти','','w'));ui()});
    document.querySelectorAll('[data-lv]').forEach(e=>e.onclick=()=>{lvl=+e.dataset.lv;ui()});
    document.querySelectorAll('[data-c]').forEach(e=>e.onclick=()=>{col=e.dataset.c;ui()});
    document.querySelectorAll('[data-f]').forEach(e=>e.onclick=()=>{freq=e.dataset.f;S.stormFreq=freq;save();ui()});
    $('#wxQ').onchange=e=>{showQ=e.target.checked;S.stormQ=showQ;save()};
    if($('#wxAF'))$('#wxAF').onchange=e=>{autoFlip=e.target.checked;S.stormFlip=autoFlip;save()};
    if($('#wxStart'))$('#wxStart').onclick=()=>{panel('🌪 Шахи-Буря','','');CUR=StormRun({mode,level:lvl,color:col,freq,autoFlip,showQ})};
    if($('#wxInvite'))$('#wxInvite').onclick=()=>hostWait(col,freq,showQ);
  }
  ui();
};

/* host: create an invite link and wait for the friend */
function hostWait(col,freq,showQ){
  const myC=col==='r'?(Math.random()<.5?'w':'b'):col;
  const show=(html,foot)=>panel('🌐 Запрошення',`<div id="coachBox"></div>${html}`,foot||`<button class="btn g" id="wxCancel">Скасувати</button>`);
  const bindCancel=()=>{if($('#wxCancel'))$('#wxCancel').onclick=()=>{netClose();showView('storm')}};
  show(`<div class="card"><div class="small mut">Створюю запрошення…</div></div>`);bindCancel();
  coachSay('Секунду, готую посилання для друга.');
  CUR={stop(keep){if(!keep)netClose()}};
  netHost(code=>{
    const link=location.origin+location.pathname+'?storm='+code;
    show(`<div class="card"><h4>🔗 Посилання для друга</h4>
      <input id="wxLink" readonly value="${esc(link)}" style="width:100%;padding:9px;border-radius:6px;border:1px solid #3c3a37;background:#1f1e1b;color:#fff;font-size:14px" onclick="this.select()">
      <div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap"><button class="btn sm" id="wxCopy">📋 Копіювати</button>${navigator.share?'<button class="btn g sm" id="wxShare">📤 Поділитися</button>':''}</div>
      <div class="small mut" style="margin-top:10px">Код запрошення: <b style="font-size:18px;letter-spacing:.15em;color:#fff">${code}</b></div></div>
      <div class="card small"><div id="wxHostSt" style="font-weight:700;margin-bottom:4px">🟢 Запрошення активне</div>⏳ Чекаємо друга… Ти граєш <b>${myC==='w'?'білими':'чорними'}</b>, погода: <b>${FREQ[freq][0].toLowerCase()}</b>.
        <div style="margin-top:6px;color:var(--gold)">⚠ Після того як надішлеш посилання, одразу повернись на цю сторінку і не блокуй телефон. Поки ти в іншому застосунку, браузер може вимкнути запрошення, і друг тебе не знайде.</div></div>`);
    bindCancel();
    NET.hostSt=on=>{const e=$('#wxHostSt');if(e)e.innerHTML=on?'🟢 Запрошення активне':'🔴 Звʼязок втрачено, відновлюю…'};
    coachSay('Надішли це посилання другу. Щойно він його відкриє, партія почнеться в обох.');
    $('#wxCopy').onclick=()=>{const t=$('#wxLink');t.select();(navigator.clipboard?navigator.clipboard.writeText(link):Promise.reject()).then(()=>toast('Посилання скопійовано')).catch(()=>{document.execCommand('copy');toast('Посилання скопійовано')})};
    if($('#wxShare'))$('#wxShare').onclick=()=>navigator.share({title:'Шахи-Буря',text:'Зіграймо в Шахи-Бурю! 🌪',url:link}).catch(()=>{});
  },()=>{
    const fc=makeForecast(false),na=Math.max(6,FREQ[freq][1][0]+Math.floor(Math.random()*(FREQ[freq][1][1]-FREQ[freq][1][0]+1)));
    netSend({t:'start',color:other(myC),freq,forecast:fc,nextAt:na,showQ});
    snd&&snd('good');
    if(CUR&&CUR.stop)CUR.stop(true);CUR=null;panel('🌪 Шахи-Буря','','');
    CUR=StormRun({mode:'net',host:true,color:myC,freq,forecast:fc,nextAt:na,showQ});
  },e=>{show(`<div class="card" style="border:2px solid var(--red)">${esc(netErr(e))}</div>`,`<button class="btn" id="wxRetry">Спробувати ще раз</button><button class="btn g" id="wxCancel">Назад</button>`);bindCancel();$('#wxRetry').onclick=()=>hostWait(col,freq,showQ)}).catch(()=>{show(`<div class="card" style="border:2px solid var(--red)">Не вдалося завантажити модуль гри по мережі. Перевір інтернет.</div>`);bindCancel()});
}

/* ================= SECRET ANIMATION GALLERY =================
   Type 20118 anywhere (not in a text field) → password window → 8888 → watch any event. */
try{if(sessionStorage.getItem('stormAdmin')==='1')window.STORM_ADMIN=true}catch(e){}
const GAL_FEN='r1bqk2r/pp1n1ppp/2pbpn2/3p4/2PP4/2N1PN2/PPQ1BPPP/R1B1K2R w KQkq - 0 8';
/* demo positions */
const CHKDEMO=[
  {n:'Мат: бій з королем',fen:'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',m:['h5','f7'],img:'k'},
  {n:'Мат: бій у кутку, мало фігур',fen:'6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1',m:['a1','a8'],img:'r'},
  {n:'Мат ферзем у бульбашці',fen:'7k/8/8/8/8/8/6Q1/K7 w - - 0 1',m:['g2','g7'],bub:['g2'],img:'q'},
  {n:'Пат: король відбивається',fen:'7k/8/5K2/8/8/8/8/6Q1 w - - 0 1',m:['g1','g6'],img:'k'},
  {n:'Рокіровка коротка',fen:'r3k2r/pppqbppp/2npbn2/4p3/4P3/2NPBN2/PPPQBPPP/R3K2R w KQkq - 0 8',m:['e1','g1'],img:'r'},
  {n:'Рокіровка довга (чорні)',fen:'r3k2r/pppqbppp/2npbn2/4p3/4P3/2NPBN2/PPPQBPPP/R4RK1 b kq - 0 8',m:['e8','c8'],img:'r'},
  {n:'Перетворення в ферзя',fen:'8/1P4kp/6p1/8/8/5N2/5PPP/6K1 w - - 0 1',m:['b7','b8'],img:'q'},
  {n:'Перетворення в туру (зі взяттям)',fen:'2r5/1P4kp/6p1/8/8/5N2/5PPP/6K1 w - - 0 1',m:['b7','c8','r'],img:'r'},
  {n:'Перетворення у слона (зі взяттям)',fen:'2r5/1P4kp/6p1/8/8/5N2/5PPP/6K1 w - - 0 1',m:['b7','c8','b'],img:'b'},
  {n:'Перетворення в коня (зі взяттям)',fen:'2r5/1P4kp/6p1/8/8/5N2/5PPP/6K1 w - - 0 1',m:['b7','c8','n'],img:'n'},
];
/* the hint's "?" demos for the admin gallery: one scene per idea the hint knows */
const HINT_DEMOS=[
  {n:'Рятувати фігуру з-під удару',fen:'4k3/p7/8/3p4/4N3/8/8/4K3 w - - 0 1'},
  {n:'Забрати безкоштовну фігуру',fen:'4k3/p4p2/8/8/8/8/1n3PP1/2B1K3 w - - 0 1'},
  {n:'Поїзд: втекти з рейок',fen:'4k3/p7/8/8/3N4/8/8/4K3 w - - 0 1',st:(s,p)=>{s.train={f:3,dir:1,at:p+1}}},
  {n:'Поїзд: віддати коня, забрати ферзя',fen:'4k3/p7/8/7q/3N4/8/4B3/4K3 w - - 0 1',st:(s,p)=>{s.train={f:3,dir:1,at:p+2}}},
  {n:'Поїзд: замерзлого коня не врятувати',fen:'4k3/p7/7p/8/3N4/8/8/2B1K3 w - - 0 1',st:(s,p)=>{s.frozen={d4:5};s.train={f:3,dir:1,at:p+2}}},
  {n:'Мороз: зловити замерзлого коня',fen:'4k3/p7/8/4n3/8/8/P2P4/4K3 w - - 0 1',st:s=>{s.frozen={e5:5}}},
  {n:'Бульбашка береже ферзя',fen:'r3k3/p4p1p/7r/2p5/3Q4/8/5PPP/2B3K1 w - - 0 1',st:(s,p)=>{s.bub={d4:1};s.bubUntil=p+20}},
  {n:'Бульбашка: лопнути, коли фігурі нікуди тікати',fen:'n5k1/2p2ppp/1p6/8/8/8/5PPP/R5K1 w - - 0 1',st:(s,p)=>{s.bub={a8:1};s.bubUntil=p+20}},
  {n:'Деп: програєш, тож ризикнути',fen:'r2q1rk1/p5pp/8/8/8/2Q5/6PP/6K1 w - - 0 1',st:(s,p)=>{s.dep={sq:'e5',until:p+20}}},
  {n:'Деп: виграєш, тож закрити автомат',fen:'r2q2k1/p5pp/8/8/8/2Q4P/6P1/6K1 b - - 0 1',st:(s,p)=>{s.dep={sq:'e5',until:p+20}}},
  {n:'Мат в 1 хід',fen:'6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1'},
  {n:'Вилка конем',fen:'r3k3/pp6/8/3N4/8/8/PP6/4K3 w - - 0 1'},
  {n:'Перетворення пішака',fen:'8/1P2k3/8/8/8/8/6K1/8 w - - 0 1'},
  {n:'Віддати пішака за ферзя',fen:'4k3/2p5/3q4/4P3/8/8/8/4K3 w - - 0 1'},
  {n:'Мороз: захистити свою замерзлу фігуру',fen:'4r1k1/5ppp/8/8/4N3/8/3P1PPP/6K1 w - - 0 1',st:s=>{s.frozen={e4:5}}},
  {n:'Поїзд: його фігуру забере поїзд, бери іншу',fen:'4k3/8/8/2B5/1n1r4/8/8/4K3 w - - 0 1',st:(s,p)=>{s.train={f:3,dir:1,at:p+1}}},
  {n:'Портал: мат через портал',fen:'6k1/5ppp/1p6/8/8/8/5PPP/1R4K1 w - - 0 1',st:(s,p)=>{s.portals={list:[['b4','d8']],until:p+16}}},
  {n:'Привид тане: захисника вже немає',fen:'3r2k1/5ppp/8/3n4/8/7P/r4PP1/3R2K1 w - - 0 1',st:(s,p)=>{s.ghost={sq:'d8',type:'r',color:'b',until:p+1}}},
  {n:'Перевертання: побити свою фігуру й поставити мат',fen:'B5k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',st:s=>{s.rev={w:true,b:true}}},
  {n:'Райдуга: кінь їде доріжкою й забирає ферзя',fen:'4k3/p7/8/8/N6q/8/5PPP/6K1 w - - 0 1',st:(s,p)=>{s.lane={axis:'r',idx:3,until:p+6}}},
  {n:'Сонце: сонячний крок',fen:'4k3/p7/8/8/8/8/2r5/2B1K3 w - - 0 1',st:s=>{s.sun={w:'c1',b:null};s.sunT={w:'b',b:null}}},
];
function galleryPick(){
  const list=[...POOL,'ufoBack','crowBack','ghostGone','trainGo','depSpin'];
  modal(`<h2>🎬 Галерея анімацій</h2><div style="text-align:left;max-height:62vh;overflow:auto">
    <h4 style="margin:12px 0 6px">⚔️ Мат, рокіровка, перетворення</h4><div class="list">${CHKDEMO.map((d,i)=>`<div class="it" data-gx="${i}"><img src="${PIC('w',d.img)}" width="28"><span class="nm">${d.n}</span></div>`).join('')}</div>
    <h4 style="margin:12px 0 6px">🎴 Сюрпризи погоди</h4><div class="list">${Object.keys(TWISTS).map(k=>`<div class="it" data-gt="${k}"><span style="font-size:22px;width:30px;text-align:center">${TWISTS[k].i}</span><span class="nm">${TWISTS[k].n}</span><span class="tag" style="background:${RAR[TWISTS[k].rar].col};color:#111">${RAR[TWISTS[k].rar].n}</span></div>`).join('')}</div>
    <h4 style="margin:12px 0 6px">🌪 Погода</h4><div class="list">${list.map(k=>`<div class="it" data-gk="${k}"><span style="font-size:22px;width:30px;text-align:center">${EVENTS[k].i}</span><span class="nm">${EVENTS[k].n}${k==='depSpin'?' (крутить)':''}</span><span class="tag" style="background:${RAR[EVENTS[k].rar].col};color:#111">${RAR[EVENTS[k].rar].n}</span>${k==='hint'?'<button class="galArr" data-hx title="Усі покази підказки">▾</button>':''}</div>${k==='hint'?`<div id="galHintSub" style="display:none;margin:2px 0 6px 30px">${HINT_DEMOS.map((d,i)=>`<div class="it" data-hd="${i}"><span style="width:22px;text-align:center">?</span><span class="nm">${d.n}</span></div>`).join('')}</div>`:''}`).join('')}</div></div>
    <label class="small" style="display:flex;gap:6px;margin-top:10px;cursor:pointer;text-align:left"><input type="checkbox" id="galFull" ${GAL_FULL?'checked':''}> 🐢 Погода: повна повільна версія (у грі вона коротка, ~1 сек)</label>
    <button class="btn g" style="width:100%;margin-top:10px" onclick="closeModal()">Закрити</button>`);
  $('#galFull').onchange=e=>{GAL_FULL=e.target.checked};
  {const ax=document.querySelector('[data-hx]');if(ax)ax.onclick=ev=>{ev.stopPropagation();const sb=$('#galHintSub');const on=sb.style.display==='none';sb.style.display=on?'':'none';ax.textContent=on?'▴':'▾'}}
  document.querySelectorAll('[data-hd]').forEach(e=>e.onclick=ev=>{ev.stopPropagation();closeModal();const d=HINT_DEMOS[+e.dataset.hd];galleryRun(d.fen,r=>r._hintDemo(d))});
  document.querySelectorAll('[data-gk]').forEach(e=>e.onclick=()=>{closeModal();galleryRun(GAL_FEN,r=>r._ev(e.dataset.gk,{type:'b',color:'b'}))});
  document.querySelectorAll('[data-gt]').forEach(e=>e.onclick=()=>{closeModal();galleryRun(GAL_FEN,r=>r._twDemo(e.dataset.gt))});
  document.querySelectorAll('[data-gx]').forEach(e=>e.onclick=ev=>{ev.stopPropagation();closeModal();const d=CHKDEMO[+e.dataset.gx];galleryRun(d.fen,r=>{if(d.bub)r._setup(d.fen,{bub:Object.fromEntries(d.bub.map(q=>[q,1])),bubUntil:999});r._mv(...d.m)})});
}
function galleryRun(fen,act){
  if(CUR&&CUR.busy&&CUR.busy()){toast('Зачекай, поки закінчиться поточна анімація');return}
  if(CUR&&CUR.stop)CUR.stop();
  CUR=StormRun({mode:'friend',freq:'rare',gallery:true,noPick:true,fen});
  const run=CUR;setTimeout(()=>{if(CUR===run)act(run)},700);
}
function openGallery(){closeModal();showView('storm');panel('🌪 Шахи-Буря','','');CUR=StormRun({mode:'friend',freq:'rare',gallery:true,fen:GAL_FEN})}
function askGalleryPassword(){
  modal(`<h2>🔒 Секретний вхід</h2><p class="small mut">Введи пароль</p>
    <input id="galPw" type="password" inputmode="numeric" autocomplete="off" style="width:100%;padding:10px;border-radius:6px;border:1px solid #3c3a37;background:#1f1e1b;color:#fff;font-size:20px;text-align:center;letter-spacing:.3em">
    <div id="galErr" class="small" style="color:var(--red);min-height:18px;margin-top:6px"></div>
    <div class="row" style="gap:8px;margin-top:6px"><button class="btn" id="galOk" style="flex:1">Увійти</button><button class="btn g" style="flex:1" onclick="closeModal()">Скасувати</button></div>`);
  const inp=$('#galPw');setTimeout(()=>inp.focus(),50);
  const ok=()=>{if(inp.value.trim()==='8888'){snd&&snd('good');window.STORM_ADMIN=true;try{sessionStorage.setItem('stormAdmin','1')}catch(e){}openGallery()}else{$('#galErr').textContent='Неправильний пароль';inp.value='';inp.focus();snd&&snd('bad')}};
  $('#galOk').onclick=ok;inp.onkeydown=e=>{if(e.key==='Enter')ok()};
}
{
  let buf='';
  document.addEventListener('keydown',e=>{
    const t=e.target;if(t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.isContentEditable))return;
    if(e.key&&e.key.length===1&&e.key>='0'&&e.key<='9'){buf=(buf+e.key).slice(-5);if(buf==='20118'){buf='';askGalleryPassword()}}
  });
}

/* guest: opened an invite link. If the friend's page is not reachable yet (closed, phone asleep, still loading),
   keep trying for two minutes instead of giving up after one attempt. */
function joinInvite(code,tries=0){
  window.STORM_INVITE=true;window.updSecret&&updSecret();
  if(!tries)showView('storm');
  const show=(html,foot)=>panel('🌐 Гра по мережі',`<div id="coachBox"></div>${html}`,foot||`<button class="btn g" id="wxCancel">Скасувати</button>`);
  let cancelled=false;
  const bindCancel=()=>{if($('#wxCancel'))$('#wxCancel').onclick=()=>{cancelled=true;clearTimeout(window.__joinT);netClose();showView('storm')}};
  show(`<div class="card">⏳ Підключаюся до друга (код <b>${esc(code)}</b>)…${tries?`<div class="small mut" style="margin-top:6px">Спроба ${tries+1}. Друг має тримати відкритою сторінку з запрошенням (не закривати й не блокувати телефон).</div>`:''}</div>`);bindCancel();
  if(!tries)coachSay('Тебе запросили в Шахи-Бурю! Звичайні шахи, але погода за вікном змінює партію.');
  CUR={stop(keep){cancelled=true;clearTimeout(window.__joinT);if(!keep)netClose()}};
  netJoin(code,()=>{show(`<div class="card">✅ З’єднано! Чекаю на початок партії…</div>`);bindCancel()},
    e=>{if(cancelled)return;const lost=e&&(e.type==='peer-unavailable'||e.type==='network'||e.type==='server-error'||e.type==='socket-error'||e.type==='socket-closed'||e.type==='disconnected');
      if(lost&&tries<75){show(`<div class="card">⏳ Друга поки не видно (код <b>${esc(code)}</b>).<div class="small mut" style="margin-top:6px">Пробую знову… Попроси друга не закривати сторінку з запрошенням. Якщо він її закрив, хай створить нове запрошення й надішле нове посилання.</div><div class="small dim" style="margin-top:4px">спроба ${tries+1} · ${esc((e&&e.type)||'?')}</div></div>`);bindCancel();
        clearTimeout(window.__joinT);window.__joinT=setTimeout(()=>{if(!cancelled)joinInvite(code,tries+1)},4000);return}
      show(`<div class="card" style="border:2px solid var(--red)">${esc(netErr(e))}<div class="small mut" style="margin-top:6px">Попроси друга створити нове запрошення.</div></div>`,`<button class="btn" id="wxRetry">Спробувати ще раз</button><button class="btn g" id="wxCancel">Назад</button>`);bindCancel();$('#wxRetry').onclick=()=>joinInvite(code)}).catch(()=>{show(`<div class="card" style="border:2px solid var(--red)">Не вдалося завантажити модуль гри по мережі. Перевір інтернет.</div>`);bindCancel()});
}
{
  const inv=new URLSearchParams(location.search).get('storm');
  if(inv&&/^[a-z0-9]{4,12}$/.test(inv)){
    history.replaceState(null,'',location.pathname);
    const go=()=>setTimeout(()=>{closeModal();joinInvite(inv)},700);
    if(document.readyState==='complete')go();else window.addEventListener('load',go);
  }
}
window.STORM_DEP_SVG=DEP_SVG;window.STORM_RINGS={r1:RING,r2:RING2};window.STORM_EVENTS=EVENTS; /* for debugging */
window.stormDebug={run:(k,p)=>CUR&&CUR._ev&&CUR._ev(k,p),W3,start:o=>{if(CUR&&CUR.stop)CUR.stop(true);showView('storm');CUR=StormRun(o);return CUR},cur:()=>CUR};
})();
