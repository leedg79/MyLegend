// nd51: team-level overlay of the new decision engine rules (flags ndm marking/press, ndr transition, ndl back line, ndg keeper position).
// Runs after the tactical plan, writes p.target for the players it takes over; anything it does not touch stays with the tactical engine.
import {P} from '../config.mjs';
import {sOf} from '../core/settings.mjs';
import {clamp,d,local,point,eta,predict} from '../core/common35.mjs';
import {ROLES} from '../../roles.mjs?v=m2d54';
const BUSY=['receive','looseRecover','restart','claim','turn','press','cover'];
const free=p=>!p.air&&!p.slideState&&!BUSY.includes(p.target?.task)&&p.role!=='GK';
const setL=(p,T,lx,ly,task,cap)=>{const q=local({x:lx,y:ly},T);p.target={x:clamp(q.x,.5,104.5),y:clamp(q.y,.5,67.5),task,speedCap:cap};};
export function ndOverlay(m){
 const F=m.f48;if(F.ndk&&m.owner?.role==='GK')for(const z of m.p){if(z.role==='GK'||z.air||z.slideState)continue;z.target={x:z.home.x,y:z.home.y,task:'support',speedCap:z.vmax43??9};}
 const o0=m.owner,l0=m.p.find(z=>z.id===m.ball.last),att0=o0?o0.team:l0?l0.team:null;if(F.boxdef&&att0!=null&&!m.restart)for(const T of [0,1])if(att0!==T)boxDef(m,T,m.p.filter(z=>z.team===T&&z.role!=='GK'&&!z.air&&!z.slideState));if(F.sblock&&att0!=null&&!m.restart)for(const T of [0,1])if(att0!==T)shotBlock(m,T,m.p.filter(z=>z.team===T&&z.role!=='GK'&&!z.air&&!z.slideState));if(F.ndz&&att0!=null&&!m.restart)for(const T of [0,1])zoneHard(m,T,m.p.filter(z=>z.team===T&&z.role!=='GK'&&!z.air&&!z.slideState),T===att0);if(F.dmcap&&att0!=null&&!m.restart)for(const T of [0,1])dmCap(m,T,m.p.filter(z=>z.team===T&&z.role!=='GK'&&!z.air&&!z.slideState));if(F.fbret&&att0!=null&&!m.restart)for(const T of [0,1])if(T!==att0)fbReturn(m,T,m.p.filter(z=>z.team===T&&z.role!=='GK'&&!z.air&&!z.slideState));if(F.lanes&&att0!=null&&!m.restart)for(const T of [0,1])laneShift(m,T,m.p.filter(z=>z.team===T&&z.role!=='GK'&&!z.air&&!z.slideState),T===att0);if(m.t<(m.nd51At??0))return;m.nd51At=m.t+.25;
 const o=m.owner,b=m.ball,last=m.p.find(z=>z.id===b.last),att=o?o.team:last?last.team:null;if(att==null||m.restart)return;
 if(o){if(m.nd51Poss&&m.nd51Poss.team!==o.team)m.nd51Tr={team:m.nd51Poss.team,t0:m.t,lossX:local(m.nd51Poss.pos,m.nd51Poss.team).x};m.nd51Poss={team:o.team,pos:{x:o.x,y:o.y}};}
 for(const T of [0,1]){const own=m.p.filter(z=>z.team===T&&z.role!=='GK'&&!z.air&&!z.slideState);
  if(T===att){if(F.ndl)attackLine(m,T,own,o);if(F.ndg)gkPos(m,T);if(F.ndm&&o)dropToReceive(m,T,own,o);if(F.fpl){if(o)finRuns(m,T,own,o);finLay(m,T,own);}}
  else{if(F.ndm&&o)defend(m,T,own,o);if(F.ndr)transition(m,T,own,o);}
}
}
// ---- ndz: strict lane zones (5 lanes of 13.6 m, own-side view) and line band (own line +-10 m, FB never behind the CBs); exempt: ball owner, ball chasers, receive/claim/restart
const INSIDE=new Set(['InsideForward','InvertedWinger','WingForward','Winger-Inside']);
export function lanesOf(p,x){const L=p.home?local(p.home,p.team).y<34?'L':'R':'L',r=p.role;
 if(r==='ST'||r==='AM')return [2,4];
 if(r==='W')return INSIDE.has(p.attackRole)?(L==='L'?[1,3]:[3,5]):(L==='L'?[1,2]:[4,5]);
 if(r==='CM')return L==='L'?[2,3]:[3,4];
 if(r==='DM'||r==='DLP')return [2,4];
 if(r==='CB')return L==='L'?[2,3]:[3,4];
 if(r==='FB')return x>52.5?(L==='L'?[1,1]:[5,5]):(L==='L'?[1,2]:[4,5]);
 return null;}
// rzone: role activity zone (lane path by x, lateral tolerance, vertical range) from roles.mjs; right side mirrors. Returns local y band and x range.
const roleZone=(p,x)=>{const def=ROLES[p.role]?.[p.roleId]??Object.values(ROLES[p.role]??{})[0];if(!def?.zone)return null;const Zn=def.zone,h=local(p.home,p.team).y,side=Math.abs(h-34)<5?'C':h<34?'L':'R';
 const f=clamp((x-Zn.x[0])/Math.max(1,Zn.x[1]-Zn.x[0]),0,1)*3,i=Math.min(2,Math.floor(f)),w=f-i;let lane=Zn.lane[i]*(1-w)+Zn.lane[i+1]*w;
 if(side==='R')lane=11-lane;else if(side==='C'&&Zn.lane[0]===5)lane=5.5;const W=6.8;return {y0:(lane-.5-Zn.tol)*W,y1:(lane-.5+Zn.tol)*W,x0:Zn.x[0],x1:Zn.x[1]};};
const LINE=r=>r==='ST'||r==='W'||r==='AM'?1:r==='CM'||r==='DM'||r==='DLP'?2:r==='CB'||r==='FB'?3:0;
function zoneHard(m,T,own,att){const Z=P.nd.zoneHard,W=68/5,b=local(m.ball,T),H=0,band0=Z.band,H0=H;
 const chase=new Set(own.slice().sort((a,c)=>Math.hypot(a.x-m.ball.x,a.y-m.ball.y)-Math.hypot(c.x-m.ball.x,c.y-m.ball.y)).slice(0,att?1:2));
 const lines={1:[],2:[],3:[]};for(const p of own){const l=LINE(p.role);if(l&&p.target)lines[l].push(local(p.target,T).x);}
 const mean=a=>a.length?a.reduce((u,v)=>u+v,0)/a.length:null,lm={1:mean(lines[1]),2:mean(lines[2]),3:mean(lines[3])};
 const cbMin=Math.min(...own.filter(z=>z.role==='CB').map(z=>local(z,T).x),999);
 for(const p of own){const t=p.target;const hp=Math.max(-1,Math.min(1,sOf(m,p,'hold'))),band=band0*(1-.5*hp),slack=-hp*3;if(!t||['receive','claim','restart','press','looseRecover'].includes(t.task)||p===m.owner||chase.has(p))continue;
  const lt=local(t,T),ln=lanesOf(p,lt.x);if(!ln)continue;let x=lt.x,y=lt.y;
  if(m.f48?.rzone){const rz=roleZone(p,lt.x);if(rz){const B=P.nd.rzone.buf;y=clamp(y,rz.y0-B*W,rz.y1+B*W);x=clamp(x,rz.x0-P.nd.rzone.bufX,rz.x1+P.nd.rzone.bufX);}}
  else
  y=Math.max((ln[0]-1)*W+.5-Math.max(0,slack),Math.min(ln[1]*W-.5+Math.max(0,slack),y));
  const l=LINE(p.role);if(l&&lm[l]!=null){const base=lm[l];x=Math.max(base-band,Math.min(base+band,x));}
  if(p.role==='FB'&&cbMin<999)x=Math.max(x,cbMin);
  if(p.role==='FB'&&!att){const w=own.find(z=>z.role==='W'&&(local(z.home,T).y<34)===(local(p.home,T).y<34));if(w){const wx=local(w,T).x;if(x>wx)x=wx;}}
  if(x!==lt.x||y!==lt.y){p.target={...t,...point(x,y,T)};m.ndzN=(m.ndzN||0)+1;}}
 if(m.f48?.rzone&&!att){const G=P.nd.rzone.gap,grp={};for(const p of own){if(!p.target||p===m.owner||chase.has(p)||['receive','claim','restart','press','looseRecover'].includes(p.target.task)||!['CB','FB','CM','DM','W'].includes(p.role))continue;(grp[p.role]??=[]).push(p);}
  for(const ps of Object.values(grp)){if(ps.length<2)continue;const cy=p=>{const z=roleZone(p,local(p.target,T).x);return z?(z.y0+z.y1)/2:local(p.home,T).y;};ps.sort((a,c)=>cy(a)-cy(c));
   for(let i=0;i<ps.length-1;i++){const a=ps[i],c=ps[i+1],ay=local(a.target,T).y,cy=local(c.target,T).y;if(ay>cy-G){const mid=(ay+cy)/2;a.target={...a.target,...point(local(a.target,T).x,mid-G/2,T)};c.target={...c.target,...point(local(c.target,T).x,mid+G/2,T)};m.ndzO=(m.ndzO||0)+1;}}}}}


// boxdef: ball carrier within range m of our goal: markers do not glue to the attacker (target 1-2 m goal-side) but stand gap m goal-side of him (stand-off, cut the run); the most advanced unmarked attacker gets the nearest defender at gap m goal-side
function boxDef(m,T,own){const o=m.owner;if(!o||o.team===T||o.role==='GK')return;const C=P.boxdef,g={x:T?105:0,y:34};if(Math.hypot(o.x-g.x,o.y-g.y)>C.range)return;
 const atts=m.p.filter(e=>e.team!==T&&e!==o&&e.role!=='GK'&&Math.hypot(e.x-g.x,e.y-g.y)<C.range+4),taken=new Set(),standOff=e=>{const q=predict(e,.3),u=Math.hypot(g.x-q.x,g.y-q.y)||1,k=Math.min(C.gap,u);return {x:clamp(q.x+(g.x-q.x)/u*k,.5,104.5),y:clamp(q.y+(g.y-q.y)/u*k,.5,67.5)};};
 for(const p of own){if(!p.target||p.target.task!=='mark'||!C.roles.includes(p.role))continue;const id=p.track41?.id??p.target.mark,e=atts.find(z=>z.id===id);if(!e)continue;const q=standOff(e);p.target={...p.target,x:q.x,y:q.y};taken.add(e);}
 const free=own.filter(p=>C.roles.includes(p.role)&&p.target&&!['receive','claim','restart','looseRecover','press'].includes(p.target.task)&&!(p.target.task==='mark'));
 const rest=atts.filter(e=>!taken.has(e)).sort((a,b)=>Math.hypot(a.x-g.x,a.y-g.y)-Math.hypot(b.x-g.x,b.y-g.y));
 for(const e of rest.slice(0,C.n)){if(own.some(p=>Math.hypot(p.x-e.x,p.y-e.y)<C.near&&Math.hypot(p.x-g.x,p.y-g.y)<Math.hypot(e.x-g.x,e.y-g.y)))continue;const q=standOff(e);let best=null,bt=1e9;for(const p of free){const t=eta(p,q);if(t<bt){bt=t;best=p;}}if(!best||bt>C.maxEta)continue;best.target={x:q.x,y:q.y,task:'block',speedCap:best.vmax43??9};free.splice(free.indexOf(best),1);m.bdN=(m.bdN||0)+1;}}

// sblock: when the ball carrier is inside shooting range of our goal, one defender (CB/DM/FB/CM, the one who gets there fastest) stands 2-3 m in front of the ball on the ball-goal line to cut the shooting lane instead of dropping with the line.
function shotBlock(m,T,own){const o=m.owner;if(!o||o.team===T||o.role==='GK')return;const g={x:T?105:0,y:34},gd=Math.hypot(o.x-g.x,o.y-g.y),inBox=m.f48?.boxdef&&gd<P.boxdef.box,S=inBox?{...P.sblock,min:0,maxEta:P.boxdef.eta,gap:P.boxdef.gap}:P.sblock;if(gd>S.range||gd<S.min)return;
 const dx=(g.x-o.x)/gd,dy=(g.y-o.y)/gd,q={x:o.x+dx*S.gap,y:o.y+dy*S.gap};
 const pool=own.filter(z=>S.roles.includes(z.role)&&z.target&&!['receive','claim','restart','looseRecover'].includes(z.target.task));if(!pool.length)return;
 const press=pool.find(z=>z.target.task==='press'&&Math.hypot(z.x-o.x,z.y-o.y)<S.gap+1.5);if(press)return;
 let best=null,bt=1e9;for(const z of pool){const t=eta(z,q);if(t<bt){bt=t;best=z;}}if(!best||bt>S.maxEta)return;
 best.target={x:q.x,y:q.y,task:'block',speedCap:best.vmax43??9};m.sbN=(m.sbN||0)+1;
 if(inBox){const q2={x:o.x+dx*P.boxdef.gap2,y:o.y+dy*P.boxdef.gap2};let b2=null,t2=1e9;for(const z of pool){if(z===best||z.target.task==='press')continue;const t=eta(z,q2);if(t<t2){t2=t;b2=z;}}if(b2&&t2<P.boxdef.eta)b2.target={x:q2.x,y:q2.y,task:'block',speedCap:b2.vmax43??9};}}

// ---- ndl: centre-backs do not go further than halfway + 10 m (back pass: +5 more), 3-man line shares 35 m, 1st-3rd line at most 50 m
function attackLine(m,T,own,o){const C=P.nd.cb,b=m.ball,bl=local(b,T),fwd=own.filter(p=>['ST','W','AM'].includes(p.role)),front=fwd.length?Math.max(...fwd.map(p=>local(p,T).x)):null;
 const backs=own.filter(p=>['CB','FB'].includes(p.role)&&free(p)),rear=backs.length?Math.min(...backs.map(p=>local(p,T).x)):null;
 for(const p of backs){if(!p.target)continue;const lt=local(p.target,T);let x=lt.x;
  if(front!=null&&front-x>50)x=front-50;
  if(p.role==='CB'){const cap=52.5+C.cap+(bl.x<local(p,T).x-2&&(!o||o.team===T)?C.backExtra:0);x=Math.min(x,cap);}
  if(x!==lt.x)setL(p,T,x,lt.y,p.target.task,p.target.speedCap);}
 const line=backs.filter(p=>rear!=null&&local(p,T).x<=rear+10);
 if(line.length===3){const c=34+clamp((b.y-34)/34,-1,1)*10,ysL=[c-11.67,c,c+11.67].map(y=>T?68-y:y).sort((p,q)=>p-q),ord=line.slice().sort((p,q)=>local(p,T).y-local(q,T).y);
  ord.forEach((p,i)=>{const lt=local(p.target,T);setL(p,T,lt.x,ysL[i],p.target.task,p.target.speedCap);});}
}
// ---- ndg: keeper stands 10-15 m behind a high back line (up to 26 m) and leans to the ball side in proportion to his depth
function gkPos(m,T){const g=m.p.find(z=>z.team===T&&z.role==='GK');if(!g||g.air||g.slideState||m.owner===g||g.target?.task==='claim')return;
 const cbs=m.p.filter(z=>z.team===T&&z.role==='CB');if(!cbs.length)return;const cx=cbs.reduce((s,z)=>s+local(z,T).x,0)/cbs.length;if(cx<45)return;
 const x=clamp(cx-12,5.5,26),k=clamp((m.ball.y-34)/34,-1,1),ly=34+10*(x/26)*k;setL(g,T,x,T?68-ly:ly,'block',7);}
// ---- ndm: without a DM the deeper centre-midfielder comes within 15 m of a centre-back who has the ball in own half
function dropToReceive(m,T,own,o){if(o.role!=='CB'||local(o,T).x>=52.5)return;if(own.some(p=>p.role==='DM'))return;
 const cms=own.filter(p=>['CM','DLP'].includes(p.role)&&free(p)&&p.attackRole!=='BallWinner'&&sOf(m,p,'drop')>-.5);if(!cms.length)return;
 const rank=p=>-sOf(m,p,'drop')*3+((p.role==='DLP'||p.attackRole==='Regista'||p.attackRole==='DLP')?0:p.attackRole==='BBM'?1:2),cm=cms.sort((a,b)=>rank(a)-rank(b)||d(a,o)-d(b,o))[0];
 if(d(cm,o)<10)return;const lo=local(o,T),lc=local(cm,T);setL(cm,T,lo.x+8,lo.y+Math.sign(lc.y-lo.y||1)*4,'support',7.2);}
// ---- ndm: man-marking and pressing
function defend(m,T,own,o){const N=P.nd,goal=T?{x:105,y:34}:{x:0,y:34},b=m.ball,side=Math.abs(o.y-34)>=19?Math.sign(o.y-34):0;
 const A=m.p.filter(e=>e.team!==T&&e.role!=='GK'&&e!==o&&local(e,T).x<65&&!(side&&Math.sign(e.y-34)!==side&&Math.abs(e.y-34)>=19));
 const nb=own.filter(p=>!['CB','FB'].includes(p.role)&&free(p)),fbs=own.filter(p=>p.role==='FB'&&free(p));
 const ps=nb.slice().sort((p,q)=>d(p,o)-d(q,o));
 // pressers: first from the inside (towards the own goal and the centre), second blocks the inside pass lane
 const un=(dx,dy)=>{const l=Math.hypot(dx,dy)||1;return {x:dx/l,y:dy/l};},gd=un(goal.x-o.x,goal.y-o.y),ctr=un(0,34-o.y||.01);
 const p1=ps[0],p2=ps[1];
 if(p1&&d(p1,o)<28){const u=un(gd.x+ctr.x*.8,gd.y+ctr.y*.8);p1.target={x:clamp(o.x+u.x*1.8,.5,104.5),y:clamp(o.y+u.y*1.8,.5,67.5),task:'press',speedCap:7.2};}
 if(p2&&d(p2,o)<28){p2.target={x:clamp(o.x+ctr.x*5+gd.x*2,.5,104.5),y:clamp(o.y+ctr.y*5+gd.y*2,.5,67.5),task:'press',speedCap:7.2};}
 const pool=nb.filter(p=>p!==p1&&p!==p2),pairs=[];
 for(const e of A)for(const z of pool.concat(fbs)){const isFB=z.role==='FB';if(isFB&&!(['W'].includes(e.role)&&Math.abs(z.y-e.y)<14))continue;
  const pref=e.role==='ST'?(['DM','DLP'].includes(z.role)?0:z.role==='CM'?1:3):e.role==='W'?(isFB?0:z.role==='W'?1:3):(['DM','DLP','CM','AM'].includes(z.role)?0:2);pairs.push({e,z,c:d(z,e)+6*pref});}
 pairs.sort((x,y)=>x.c-y.c);const usedE=new Set(),usedZ=new Set();
 for(const {e,z} of pairs){if(usedE.has(e)||usedZ.has(z))continue;usedE.add(e);usedZ.add(z);
  const Tb=d(o,e)/18+.25,v=Math.min(7.2,(z.vmax43??8)*.8),dm=clamp(2+v*Tb,2,12),u=un(goal.x-e.x,goal.y-e.y);
  z.target={x:clamp(e.x+u.x*dm,.5,104.5),y:clamp(e.y+u.y*dm,.5,67.5),task:'mark',speedCap:7.2};}
 // far side: the markers released from a far-side opponent drop in towards the ball side (stay in their line)
 for(const z of nb){if(usedZ.has(z)||z===p1||z===p2||!side||!z.target)continue;const lt=local(z.target,T),lb=local(b,T);if(Math.sign(z.y-34)!==side&&Math.abs(z.y-34)>=15)setL(z,T,lt.x,34+(lb.y-34)*.5,'block',z.target.speedCap);}
}
// ---- ndr: after losing the ball the nearest player counter-presses, the rest sprint back; lost in the opposing half: back line 30 m behind the place of the loss
function transition(m,T,own,o){const tr=m.nd51Tr;if(!tr||tr.team!==T||m.t-tr.t0>8||!o||o.team===T)return;
 const near=own.filter(p=>free(p)).sort((a,b)=>d(a,o)-d(b,o))[0];
 for(const p of own){if(p.air||p.slideState||BUSY.includes(p.target?.task)&&p!==near)continue;
  if(p===near){p.target={x:o.x,y:o.y,task:'press',speedCap:p.vmax43??8};continue;}
  if(p.target)p.target={...p.target,speedCap:p.vmax43??8};
  if(['CB','FB'].includes(p.role)&&tr.lossX>52.5&&p.target){const lt=local(p.target,T),x=Math.max(11.5,tr.lossX-30);if(lt.x>x)setL(p,T,x,lt.y,p.target.task,p.vmax43??8);}}}

// ---- lanes: 5 lanes of 13.6 m (1 = left in own view). ST stays mostly in lane 3 (leans toward the ball side), the two CMs shift with the ball (ball lane 1-2: lanes 2+3, lane 3: 2+4, lane 4-5: 3+4), and when the front line leaves lane 1/3/5 a second-line player (CM for lane 3, FB for the wing lanes) fills it and moves up behind the front line
function laneShift(m,T,own,att){const C=P.lanes5,W=68/5,bl=local(m.ball,T),lane=y=>clamp(Math.floor(y/W)+1,1,5),ctr=l=>(l-.5)*W,Lb=lane(bl.y);
 const chase=new Set(own.slice().sort((a,c)=>Math.hypot(a.x-m.ball.x,a.y-m.ball.y)-Math.hypot(c.x-m.ball.x,c.y-m.ball.y)).slice(0,att?1:2));
 const ok=p=>p!==m.owner&&p.target&&!chase.has(p)&&!['receive','claim','restart','press','looseRecover'].includes(p.target.task);
 const put=(p,x,y)=>{const lt=local(p.target,T);if(Math.abs(x-lt.x)<.01&&Math.abs(y-lt.y)<.01)return;p.target={...p.target,...point(x,y,T)};m.lanesN=(m.lanesN||0)+1;};
 const dir=Math.sign(bl.y-34),c=34+dir*C.stShift*Math.min(1,Math.abs(bl.y-34)/34);
 for(const p of own)if(p.role==='ST'&&ok(p)){const lt=local(p.target,T);put(p,lt.x,clamp(lt.y,c-C.stHalf,c+C.stHalf));}
 const cms=own.filter(p=>p.role==='CM'&&ok(p)).sort((a,b)=>local(a,T).y-local(b,T).y);
 const used=new Set();
 if(cms.length===2){const pair=Lb<=2?[2,3]:Lb===3?[2,4]:[3,4];cms.forEach((p,i)=>{const l=pair[i],lt=local(p.target,T);let x=lt.x;if(l===Lb&&bl.x>35)x=Math.min(x,bl.x-C.behind);put(p,x,clamp(lt.y,ctr(l)-W/2+1,ctr(l)+W/2-1));});}
 if(!att||bl.x<C.fillFrom)return;
 const front=own.filter(p=>['ST','W','AM'].includes(p.role)&&p.target);if(!front.length)return;
 const fx=front.reduce((s,p)=>s+local(p.target,T).x,0)/front.length,occ=new Set(front.map(p=>lane(local(p.target,T).y)));
 const fill=(l,cand,xb)=>{if(occ.has(l))return;let best=null,bd=1e9;for(const p of cand){if(used.has(p)||!ok(p))continue;const dd=Math.abs(local(p,T).y-ctr(l));if(dd<bd){bd=dd;best=p;}}if(!best||bd>C.fillMax)return;used.add(best);const lt=local(best.target,T);put(best,Math.max(lt.x,fx-xb),ctr(l));};
 fill(3,own.filter(p=>p.role==='CM'),C.fillBehind);
 fill(1,own.filter(p=>p.role==='FB'&&local(p,T).y<34),C.fbBehind);fill(5,own.filter(p=>p.role==='FB'&&local(p,T).y>=34),C.fbBehind);
}

// ---- fbret: full-backs of the team without the ball drop back to the centre-back line unless the ball is within P.fbret.r m of them and no team-mate is closer to the ball (a pressing full-back is relieved as soon as another player arrives)
function fbReturn(m,T,own){const C=P.fbret,cbs=own.filter(z=>z.role==='CB');if(!cbs.length)return;const cbX=cbs.reduce((s,z)=>s+local(z,T).x,0)/cbs.length,bl=local(m.ball,T);
 for(const p of own){if(p.role!=='FB'||!p.target||['receive','claim','restart','looseRecover'].includes(p.target.task))continue;
  const db=Math.hypot(p.x-m.ball.x,p.y-m.ball.y);if(db<=C.r&&!own.some(z=>z!==p&&z.role!=='FB'&&Math.hypot(z.x-m.ball.x,z.y-m.ball.y)<db-C.closer))continue;
  const lt=local(p.target,T),h=local(p.home,T),x=Math.min(lt.x,cbX+C.ahead),y=h.y+C.k*(bl.y-h.y);
  if(x>=lt.x-.01&&Math.abs(y-lt.y)<.01)continue;
  p.target={...p.target,...point(x,clamp(y,1,67),T),task:'cover',speedCap:p.vmax43??9};m.fbretN=(m.fbretN||0)+1;}}

// ---- dmcap: DM / DLP never go beyond the second line (mean x of the centre-midfielders + P.dmcap.ahead m); not during set pieces (restart); the ball owner and receivers are exempt
function dmCap(m,T,own){const C=P.dmcap,cms=own.filter(z=>z.role==='CM');if(!cms.length)return;const cx=cms.reduce((s,z)=>s+local(z,T).x,0)/cms.length+C.ahead;
 for(const p of own){if(p.role!=='DM'&&p.role!=='DLP'||!p.target||p===m.owner||['receive','claim','restart','looseRecover'].includes(p.target.task))continue;
  const lt=local(p.target,T);if(lt.x<=cx)continue;p.target={...p.target,...point(cx,lt.y,T)};m.dmcapN=(m.dmcapN||0)+1;}}

// ---- fin: the winger reaches the byline -> striker / opposite winger sprint at the near and far post, midfielders take the cut-back positions
function finRuns(m,T,own,o){if(o.role!=='W'||m.owner!==o)return;const F=P.fin,u=local(o,T),ay=Math.abs(u.y-34),sg=Math.sign(u.y-34)||1;
 if(!(ay>=F.runAy&&(u.x>=F.runX2||(o.fin51?.kind==='bye'&&u.x>=F.runX))))return;
 const fr=own.filter(z=>free(z)&&z!==o),sts=fr.filter(z=>z.role==='ST').sort((a,b)=>d(a,o)-d(b,o)),ows=fr.filter(z=>z.role==='W').sort((a,b)=>d(a,o)-d(b,o));
 // the striker takes the spot (near post / central / far post) where the defenders leave the most room; the opposite winger (or second striker) takes the far side
 const spots=[{k:'near',x:F.postX,y:34+sg*F.nearY},{k:'mid',x:F.postX-2,y:34},{k:'far',x:F.postX-1,y:34-sg*F.farY}],defs=m.p.filter(z=>z.team!==T&&z.role!=='GK');
 const room=s=>{const q=point(s.x,s.y,T);return Math.min(99,...defs.map(z=>d(z,q)));};
 const st=sts[0],other=ows[0]??sts[1];
 if(st){const pick=spots.slice().sort((a,b)=>room(b)-room(a))[0];setL(st,T,pick.x,pick.y,'support',9.8);m.finStat??={};m.finStat['st_'+pick.k]=(m.finStat['st_'+pick.k]||0)+1;
  if(other){const rest=spots.filter(s=>s!==pick&&s.k!=='mid').sort((a,b)=>room(b)-room(a))[0]??spots[2];setL(other,T,rest.x,rest.y,'support',9.8);}}
 const mids=fr.filter(z=>['AM','CM','DLP','DM'].includes(z.role)).sort((a,b)=>d(a,{x:0,y:0})*0+Math.abs(local(a,T).x-84)-Math.abs(local(b,T).x-84)).slice(0,2);
 if(mids[0])setL(mids[0],T,F.cbA[0],34+F.cbA[1],'support',9);
 if(mids[1])setL(mids[1],T,F.cbB[0],34-sg*F.cbB[1],'support',9);
 m.finStat??={};m.finStat.runs=(m.finStat.runs||0)+1;}

// fpl: the hold-up striker who laid the ball off sprints into the space behind the back line
function finLay(m,T,own){for(const p of own){const r=p.fplRun;if(!r)continue;if(m.t>r.until||m.owner===p||p.air||p.slideState){p.fplRun=null;continue;}if(!free(p))continue;p.target={x:r.q.x,y:r.q.y,task:'support',speedCap:9.5};}}
