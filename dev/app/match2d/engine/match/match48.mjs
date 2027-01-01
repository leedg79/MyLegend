// Match48: Match47 + fixes for the conflicts found in the 2026-12-22 audit, each behind a flag in this.f48
// env F48 = 'all' (default) | 'none' (= Match47 behaviour) | comma list of:
//  bnd  : intercept() treats the 0.5 m strip inside the lines as reachable (ball in play = 0..105 x 0..68; the target is clamped to where a player can stand)
//  offr : a team-mate who was in an offside position at the kick is not assigned to pick up the loose ball
//  rel  : one chaser per side. Others are released back to the team plan; the intended receiver is not re-tasked while a team-mate already chases the ball
//  fat  : fatigue no longer lowers judgment (decisions). skill is unchanged (execution)
//  trk  : the mark tracker (every tick) respects the back-line floor set by the plan (F47 floor)
//  fwd  : attacking ST/W/AM look for space (wider candidate set, gaps in the opposing back line, weak anchor leash, sprint cap grows with distance)
//  free : with fwd, forwards' anchor/leash is removed: candidates cover the whole zone behind-line..offside line x all lanes, small hysteresis
//  lane : pass success estimate (lane42) uses 3 m sampling along the line and the decelerating ball (groundTime) instead of 4 points at constant speed (measured: mean predicted .84 vs actual .68 -> .67 vs .68)
//  nomove: (opt-in) attacking CB/FB candidates are not charged the move-distance cost (.00045 per m), so a lagging back player is not drawn to targets near himself
//  norisk: (opt-in) no 3 m line drop when the owner is pressed
//  bkx  : attacking centre-backs may not choose a target more than 1 m below the line (the value function was pulling them 1.2-1.6 m below it; no lower bound existed)
//  run  : (part of 'all' since 2026-12-22 15:xx) attacking-team players whose 'support' target is ahead of them get a speed cap that grows with the gap (2.5+.5*gap, up to 7.2) instead of the distance rule's 4.6 ceiling
import {applyTactEnv} from '../core/settings.mjs';
import {Match47} from './match47.mjs';
import {Tactical48,applyGkUp} from '../tactics/tactical48.mjs';
import {Decision48} from '../decision/decision48.mjs';
import {Decision51} from '../decision/decision51.mjs';
import {ndOverlay} from '../tactics/nd51.mjs';
import {calState} from '../core/attr.mjs';
import {physique43} from './match43.mjs';
import {defAttr,leadAttr} from '../tactics/defattr.mjs';
import {DT} from '../physics/physics-engine.mjs';
import {launch,pose,G} from '../physics/air.mjs';
import {advance,predict as trajectory} from '../physics/physics.mjs';
import {local} from '../core/common35.mjs';
import {resolveFlags,P} from '../config.mjs';
export const flags48=s=>resolveFlags(s??process.env.F48??'all');
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export class Match48 extends Match47{
 // ---- gkk: a keeper's goal kick that would land on an opponent (opponent within 5.5 m of the landing point for long kicks, 3.5 m of the receiver for short ones, or one on the pass line) goes to the safest open team-mate instead, else long and wide
 kick(p,q,speed,type,receiver,loft=false){
  if(this.f48?.gkk&&p.role==='GK'&&type!=='shot'&&Math.hypot(this.ball.x-(p.team?99.5:5.5),this.ball.y-34)<1.5&&Math.hypot(this.ball.vx||0,this.ball.vy||0)<.5){const C=P.gkk,T=p.team,opp=this.p.filter(z=>z.team!==T&&z.role!=='GK'||z.team!==T&&false),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
   const near=pt=>Math.min(...opp.map(o=>dist(o,pt)),99),seg=(a,b,c)=>{const dx=b.x-a.x,dy=b.y-a.y,l2=dx*dx+dy*dy||1,u=clamp(((c.x-a.x)*dx+(c.y-a.y)*dy)/l2,0,1);return Math.hypot(a.x+u*dx-c.x,a.y+u*dy-c.y);};
   const lineMin=(b)=>Math.min(...opp.map(o=>seg(p,b,o)),99),len=dist(p,q),thr=len>28?C.landR:C.recvR,pt=receiver??q;
   if(Math.min(near(q),receiver?near(receiver):99)<thr||lineMin(q)<C.lineR){
    let best=null,bs=-1e9;for(const z of this.p){if(z.team!==T||z===p||z.role==='GK'||z.air||z.slideState)continue;const L=dist(p,z);if(L<C.minLen||L>C.maxLen)continue;const n=near(z),lm=lineMin(z);if(n<C.recvR+1||lm<C.lineR)continue;const sc=Math.min(n,12)+Math.min(lm,6)-.08*L;if(sc>bs){bs=sc;best=z;}}
    this.gkkN=(this.gkkN||0)+1;this.log('gkRedirect',{by:p.id,to:best?.id??null});
    if(best){const L=dist(p,best);return super.kick(p,{x:best.x,y:best.y},clamp(speed*L/Math.max(len,1),C.vMin,C.vMax),type,best,L>28);}
    const side=Math.abs(p.y-34)<1?(this.random()<.5?-1:1):Math.sign(p.y-34),gx=T?105:0,fwd=T?-1:1;return super.kick(p,{x:gx+fwd*C.wideX,y:side>0?C.wideY:68-C.wideY},C.vMax,type,null,true);}
  }
  return super.kick(p,q,speed,type,receiver,loft);}
 constructor(...a){super(...a);const t=new Tactical48();const dec=new Decision48(),d51=new Decision51();this.decisionEngine={decide:p=>(this.f48?.nd||(this.f48?.ndg&&p.role==='GK'))?d51.decide(this,p):dec.decide(this,p)};this.tacticalEngine={shape:()=>{const r=t.plan(this);if(this.f48.run)this.run48();if(this.f48.nd)this.nd51();if(this.f48.ndm||this.f48.ndr||this.f48.ndl||this.f48.ndg||this.f48.ndz||this.f48.sblock||this.f48.boxdef||this.f48.ndk||this.f48.lanes||this.f48.fbret||this.f48.dmcap)ndOverlay(this);if(this.f48.dpress||this.f48.dmark||this.f48.dpos)defAttr(this);if(this.f48.lead)leadAttr(this);applyGkUp(this);return r;}};this.v48=true;this.f48=flags48();calState.on=!!this.f48.cal;calState.dabs=!!this.f48.dabs;calState.acc=!!this.f48.acc;if(calState.acc)for(const q of this.p)physique43(q);applyTactEnv(this);}
 // ---- pre: while a pass is in flight the receiver looks around: if an opponent will reach the arrival point soon after the ball he checks towards the ball (meets it earlier),
 //      and he turns his body towards the best next option (open team-mate, away from the nearest opponent) so that the first touch needs less turning
 pre48(){const i=this.intent;if(this.owner||this.restart||!i||i.type!=='pass'||!i.receiver||Math.round(this.t/DT)%4)return;
  const r=this.p.find(z=>z.id===i.receiver),b=this.ball,last=this.p.find(z=>z.id===b.last);if(!r||r.role==='GK'||r.air||r.slideState||!last||last.team!==r.team||r===last)return;
  const C=P.pre,ta=(i.arrival??1)-(this.t-i.started);if(ta>2.5||ta<.05)return;const q=i.q,opp=this.p.filter(e=>e.team!==r.team&&e.role!=='GK'&&!e.air);
  let pm=99,ne=null;for(const e of opp){const te=this.eta(e,q,.9);if(te<pm){pm=te;ne=e;}}
  const press=pm-ta;
  if(press<C.thr&&r.target?.task==='receive'){const q2=this.intercept(r,C.reach,this.observe(r));if(q2&&q2.margin===undefined&&q2.t<ta-.08){r.target={x:q2.x,y:q2.y,task:'receive',deadline:this.t+q2.t,speedCap:7.2};this.preN=(this.preN||0)+1;}}
  if(ta<C.minTa)return;
  const t=r.team,dirNe=ne?Math.atan2(ne.y-q.y,ne.x-q.x):null,ad=(a,c)=>{let x=Math.abs(a-c)%(2*Math.PI);return x>Math.PI?2*Math.PI-x:x;};
  let bs=-1e9,bf=null;for(const z of this.p){if(z.team!==t||z===r||z.role==='GK'||z.air||d(z,q)<4||d(z,q)>40)continue;const open=Math.min(C.open,...opp.map(e=>d(e,z))),fw=local(z,t).x-local(q,t).x,ang=Math.atan2(z.y-q.y,z.x-q.x);
   const sc=open+C.fw*fw+(dirNe==null?0:C.away*ad(dirNe,ang)/Math.PI);if(sc>bs){bs=sc;bf=ang;}}
  if(bf==null)return;const cur=r.face??(t?Math.PI:0);let df=bf-cur;while(df>Math.PI)df-=2*Math.PI;while(df<-Math.PI)df+=2*Math.PI;
  r.pre48={face:cur+Math.max(-C.turnRate*.2,Math.min(C.turnRate*.2,df)),until:this.t+.45};r.face=r.pre48.face;}
 // ---- nd: the passer runs into open space for a short time after the pass (set by Decision51)
 nd51(){for(const p of this.p){const r=p.run51;if(!r)continue;if(this.t>r.until||p.air||p.slideState||this.owner===p){p.run51=null;continue;}p.target={x:r.q.x,y:r.q.y,task:'support',speedCap:7.2};}}
 // ---- run: attackers behind their support target may sprint to it (plan speed ceiling 4.6 nominal = 64% of top speed otherwise)
 run48(){const team=this.owner?.team??this.p.find(z=>z.id===this.ball.last)?.team;if(team==null)return;
  for(const p of this.p){if(p.team!==team||p.role==='GK'||p.air||p.slideState)continue;const g=p.target;if(!g||g.task!=='support')continue;const ahead=local(g,team).x-local(p,team).x;if(ahead>2)g.speedCap=Math.min(7.2,Math.max(g.speedCap??0,2.5+.5*ahead));}}
 // ---- bnd: same search as PhysicsEngine.intercept, but the ball is "gone" only outside the real lines and the interceptor aims at a reachable point
 intercept(p,reach=.55,observed=this.ball){
  if(!this.f48?.bnd)return super.intercept(p,reach,observed);
  let q={...observed},best=null;
  for(let i=0;i<=160;i++){
   const t=i*DT;
   if(q.x<0||q.x>105||q.y<0||q.y>68)break;
   const c={...q,x:clamp(q.x,.5,104.5),y:clamp(q.y,.5,67.5)};
   const eta=this.eta(p,c,reach);
   if(q.z<=.45){const margin=eta-t;if(!best||margin<best.margin)best={...c,t,margin};if(eta<=t)return {...c,t};}
   if(q.z>.45){for(const mode of ['stand','run','dive']){const a=launch(p,q,mode,0);for(let j=.05;j<=Math.min(t,2*a.vz/G);j+=.05){const h=pose(a,j),r=a.reach+h.travel+(mode==='dive'?1.05:0);if(Math.abs(q.z-h.top)<.3&&this.eta(p,c,r)<=t-j)return {...c,t};}}}
   advance(q);
  }
  return best??{x:clamp(q.x,.5,104.5),y:clamp(q.y,.5,67.5),t:8+this.eta(p,q,reach)};
 }
 // ---- offr + rel: build28.updateReceiver with an offside exclusion and a release of the chasers that were not chosen
 updateReceiver(){
  const F=this.f48;if(!F||(!F.offr&&!F.rel))return super.updateReceiver();
  if(this.t<(this.receiveAt??0))return;this.receiveAt=this.t+.15;
  if(this.owner||this.restart)return;
  const i=this.intent,b=this.ball,last=this.p.find(p=>p.id===b.last);if(!last)return;
  const off=this.offside;
  const eligible=this.p.filter(p=>!p.air&&!p.slideState&&this.t>=(p.recoverUntil??0)&&!(p.sw41?.on&&p.sw41.k===this.kickedAt)&&!(p===last&&this.t-(this.kickedAt??0)<.25)&&!(F.offr&&off&&off.team===p.team&&off.ids.has(p.id)));
  const rows=eligible.map(p=>({p,q:this.intercept(p,.45,this.observe(p))})).filter(({p,q})=>q.margin===undefined&&q.t<5&&(p.role!=='GK'||((p.team?105-q.x:q.x)<=16.5&&Math.abs(q.y-34)<=20.16)));
  for(const side of [0,1]){
   const a=rows.filter(z=>z.p.team===side).sort((u,v)=>u.q.t-v.q.t);if(!a.length)continue;
   const intended=a.find(z=>z.p.id===i?.receiver),valid=i?.type==='pass'&&this.t-i.started<(i.arrival??0)+.35&&d(b,i.q)>.5&&((i.q.x-b.x)*b.vx+(i.q.y-b.y)*b.vy)>0;
   const z=valid&&intended&&intended.q.t<=a[0].q.t+.25?intended:a[0];
   z.p.target={...z.q,task:z===intended&&valid?'receive':'looseRecover',deadline:this.t+z.q.t,speedCap:7.2};
   if(F.rel){let released=false;for(const e of this.p)if(e.team===side&&e!==z.p&&['receive','looseRecover'].includes(e.target?.task)){e.target={...e.target,task:'released'};released=true;}if(released)this.planAt=0;}
  }
 }
 receiver41(){
  if(this.f48?.rel){const i=this.intent;if(this.owner||!i||i.type!=='pass'||!i.receiver)return;const r=this.p.find(p=>p.id===i.receiver);
   if(r&&this.p.some(e=>e.team===r.team&&e!==r&&['receive','looseRecover'].includes(e.target?.task)))return;}
  const rv=super.receiver41();if(this.f48?.pre)this.pre48();return rv;
 }
 // ---- fat
 prepare(r){super.prepare(r);if(this.f48?.fkwall&&r.kind==='freeKick')this.fkWall(r);if(this.f48?.fkform&&r.kind==='freeKick')this.fkForm(r);if(!this.f48?.setp||r.kind==='penalty'||(r.kind!=='freeKick'&&r.kind!=='corner'))return;const S=P.setp,set=(p,lx,ly,T)=>{const g=T?{x:105-lx,y:68-ly}:{x:lx,y:ly},q={x:clamp(g.x,.5,104.5),y:clamp(g.y,.5,67.5),task:'restart'};r.layout.set(p.id,q);p.target=q;};
  for(const T of [0,1]){const bl=local(r,T),mine=this.p.filter(p=>p.team===T&&p.role!=='GK'&&p.id!==r.taker);
   if(r.team===T){ // kicker side: cover holders
    if(bl.x<S.attackThird)continue;const cbh=this.p.filter(p=>p.team===T&&p.role==='CB').map(p=>local(p.home,T).x),cb=cbh.length?cbh.reduce((a,b)=>a+b)/cbh.length:30;
    const line=cb>=S.highCB?S.half:cb>=S.midLine-3?S.midLine:cb;
    const roles=r.kind==='corner'?['CB','DLP','DM','FB']:['CB','DLP','DM'];const hold=mine.filter(p=>roles.includes(p.role)).sort((a,b)=>roles.indexOf(a.role)-roles.indexOf(b.role)).slice(0,r.kind==='corner'?S.holders+1:S.holders);
    hold.forEach((p,i)=>set(p,Math.min(line,local(p,T).x>line?line:local(p,T).x+0),34+(i-(hold.length-1)/2)*14*(p.role==='FB'?1.6:1),T));}
   else if(r.kind==='freeKick'&&bl.x<S.half){ // defending side
    const wall=new Set(mine.filter(p=>Math.hypot(p.x-r.x,p.y-r.y)<10.8).map(p=>p.id)),rest=mine.filter(p=>!wall.has(p.id));
    if(bl.x>=S.deep){for(const p of rest.filter(p=>['CB','FB','DM','DLP'].includes(p.role))){const lp=local(p,T);if(lp.x>S.boxLine)set(p,S.boxLine,lp.y,T);}}
    else{const att=this.p.filter(p=>p.team!==T&&p.role!=='GK'&&p.id!==r.taker).sort((a,b)=>local(a,T).x-local(b,T).x),free=new Set(rest.map(p=>p.id));
     for(const a of att){const la=local(a,T);if(la.x>bl.x+28)continue;let best=null,bd=1e9;for(const p of rest){if(!free.has(p.id))continue;const dd=Math.hypot(p.x-a.x,p.y-a.y);if(dd<bd){bd=dd;best=p;}}if(best){free.delete(best.id);set(best,Math.max(1,la.x-S.markGap),la.y+(34-la.y)*.1,T);}}}}}}
 // fkform: a free kick far enough from goal can be played long -> positions for a 30-50 m delivery; players are not frozen on the spot (+-jit m)
 pickThrower(r,own){if(!this.f48?.thrtk)return null;const sg=Math.sign(r.y-34)||1,fbs=own.filter(p=>p.role==='FB'&&Math.sign((p.home?.y??p.y)-34)===sg);if(!fbs.length)return null;const fb=fbs.sort((a,b)=>Math.hypot(a.x-r.x,a.y-r.y)-Math.hypot(b.x-r.x,b.y-r.y))[0];return Math.hypot(fb.x-r.x,fb.y-r.y)<=P.thrtk.maxD?fb:null;}
 afterThrowPlan(r){if(this.f48?.thrfm)this.throwForm(r);if(this.f48?.thrmk)this.throwMark(r);}
 throwForm(r){const T=1-r.team,bl=local(r,T),own=this.p.filter(p=>p.team===T&&p.role!=='GK'&&p.target),lt=p=>local(p.target,T),grp=g=>own.filter(p=>g.includes(p.role)),bk=grp(['CB','FB']),md=grp(['DM','DLP','CM','AM']);if(!bk.length||!md.length)return;
  const m1=bk.reduce((a,p)=>a+lt(p).x,0)/bk.length,m2=md.reduce((a,p)=>a+lt(p).x,0)/md.length,sh=clamp(bl.x-(m1+m2)/2,-P.thrfm.max,P.thrfm.max);if(Math.abs(sh)<1)return;
  const top=Math.max(...own.map(p=>lt(p).x)),sh2=Math.min(sh,P.thrfm.maxX-top);
  for(const p of own){const l=lt(p),lx=clamp(l.x+sh2,['CB','FB'].includes(p.role)?P.thrfm.minBack:P.thrfm.minMid,P.thrfm.maxX),g=T?{x:105-lx,y:68-l.y}:{x:lx,y:l.y};p.target={...p.target,x:clamp(g.x,.5,104.5),y:clamp(g.y,.5,67.5)};}this.thrN=(this.thrN||0)+1;}
 // thrmk: after the lines are placed, every attacker that is level with / behind the ball (from the defenders' view) is man-marked goal-side, most advanced attacker first; this also covers attackers who are deeper than our back line
 throwMark(r){const M=P.thrmk,T=1-r.team,bl=local(r,T),toAbs=(lx,ly)=>T?{x:105-lx,y:68-ly}:{x:lx,y:ly};
  const def=this.p.filter(p=>p.team===T&&p.role!=='GK'&&p.target),att=this.p.filter(p=>p.team===r.team&&p.role!=='GK'&&p.id!==r.taker);
  const at=a=>local(a.target?{x:a.target.x,y:a.target.y}:a,T),free=new Set(def.map(p=>p.id));
  const threats=att.map(a=>({a,l:at(a)})).filter(o=>o.l.x<=bl.x+M.ahead).sort((u,v)=>u.l.x-v.l.x);
  for(const o of threats){const gap=Math.hypot(o.l.x-bl.x,o.l.y-bl.y)<=M.near?M.gap:M.gapFar,q={x:Math.max(1.5,o.l.x-gap),y:o.l.y+(34-o.l.y)*.06};let best=null,bc=1e9;
   for(const p of def){if(!free.has(p.id))continue;const lp=local(p.target,T),d=Math.hypot(lp.x-q.x,lp.y-q.y),c=d+(['CB','FB'].includes(p.role)?0:o.l.x<bl.x-4?M.deepPenalty:0);if(c<bc){bc=c;best=p;}}
   if(!best||bc>M.maxCost)continue;free.delete(best.id);const g=toAbs(q.x,q.y);best.target={...best.target,x:clamp(g.x,.5,104.5),y:clamp(g.y,.5,67.5)};this.thrMk=(this.thrMk||0)+1;}}
 // fkwall: free kick inside P.fkwall.maxD m of the goal: defenders build a wall (<=25 m: 5, <=30 m: 3) 9.2 m from the ball on the ball-goal line; the others are laid out as at a corner (fastest ST/W stays up, FBs at the posts, the rest mark the attackers in the box); the kicking team's ST/W/AM/CM run into the box like at a corner
 fkWall(r){const F=P.fkwall,K=r.team,D=1-K,gx=K?0:105,gd=Math.hypot(gx-r.x,34-r.y);if(gd>F.maxD||local(r,D).x>=52.5)return;
  const toAbs=(T,lx,ly)=>T?{x:105-lx,y:68-ly}:{x:lx,y:ly},put=(p,T,lx,ly)=>{const g=toAbs(T,lx,ly),q={x:clamp(g.x,.5,104.5),y:clamp(g.y,.5,67.5),task:'restart'};r.layout.set(p.id,q);p.target=q;};
  const att=this.p.filter(p=>p.team===K&&p.role!=='GK'&&p.id!==r.taker),pl=new Map();let h=0;
  for(const p of att){if(['ST','W','AM','CM'].includes(p.role)){const lx=105-F.boxX-(h%4);put(p,K,lx,clamp(34+(local(p.home,K).y-34)*.45+(h%2?2:-2),8,60));h++;}}
  const def=this.p.filter(p=>p.team===D&&p.role!=='GK'),n=gd<=F.d5?5:3,u={x:(gx-r.x)/(gd||1),y:(34-r.y)/(gd||1)},used=new Set();
  const wall=def.slice().sort((a,b)=>Math.hypot(a.x-r.x,a.y-r.y)-Math.hypot(b.x-r.x,b.y-r.y)).slice(0,n);
  wall.forEach((p,i)=>{const o=(i-(n-1)/2)*F.gapW,q={x:clamp(r.x+u.x*F.wallD-u.y*o,.5,104.5),y:clamp(r.y+u.y*F.wallD+u.x*o,.5,67.5),task:'restart'};r.layout.set(p.id,q);p.target=q;used.add(p.id);});
  const rest=def.filter(p=>!used.has(p.id)),sg=Math.sign(r.y-34)||1,spd=q=>q.vmaxBase43??7,cnt=rest.filter(q=>q.role==='ST'||q.role==='W').sort((a,b)=>spd(b)-spd(a))[0];
  if(cnt){put(cnt,D,40,34+(cnt.home.y>=34?4:-4));used.add(cnt.id);}
  const fbs=rest.filter(q=>q.role==='FB'&&!used.has(q.id)).sort((a,b)=>(b.home.y-34)*sg-(a.home.y-34)*sg);if(fbs[0]){put(fbs[0],D,1,34+sg*2.8);used.add(fbs[0].id);}if(fbs[1]){put(fbs[1],D,1.5,34-sg*2.8);used.add(fbs[1].id);}
  const free=rest.filter(q=>!used.has(q.id)),targets=att.filter(a=>a.target&&a.target.task==='restart'&&['ST','W','AM','CM'].includes(a.role)).sort((a,b)=>local(a.target,D).x-local(b.target,D).x);
  for(const a of targets){let best=null,bd=1e9;for(const p of free){const dd=Math.hypot(p.x-a.target.x,p.y-a.target.y);if(dd<bd){bd=dd;best=p;}}if(!best)break;free.splice(free.indexOf(best),1);const la=local(a.target,D);put(best,D,Math.max(1,la.x-F.markGap),la.y+(34-la.y)*.1);}
  for(const p of free){const lp=local(p,D);put(p,D,Math.min(lp.x,F.boxLine),lp.y);}this.fkwN=(this.fkwN||0)+1;}
 fkForm(r){const F=P.fkform,K=r.team,jt=()=>(this.random()*2-1)*F.jit,toAbs=(T,lx,ly)=>T?{x:105-lx,y:68-ly}:{x:lx,y:ly},put=(p,T,lx,ly)=>{const g=toAbs(T,lx,ly),q={x:clamp(g.x,.5,104.5),y:clamp(g.y,.5,67.5),task:'restart'};r.layout.set(p.id,q);p.target=q;};
  const gd=Math.hypot((K?0:105)-r.x,34-r.y);if(gd<F.minGoalD)return;
  for(const T of [0,1]){const bl=local(r,T);
   if(T===K){for(const p of this.p){if(p.team!==T||p.role==='GK'||p.id===r.taker)continue;const lp=local(p,T);if(['ST','W','AM'].includes(p.role)){const lx=Math.min(F.fwdMax,Math.max(lp.x,bl.x+F.fwd)+jt());put(p,T,lx,clamp(lp.y+jt()*2,6,62));}else if(p.role==='CM'){const lx=Math.max(lp.x,bl.x+12)+jt();put(p,T,lx,clamp(lp.y+jt(),6,62));}}}
   else{for(const p of this.p){if(p.team!==T||p.role==='GK')continue;if(Math.hypot(p.x-r.x,p.y-r.y)<10.8)continue;const k=F.back[p.role];if(k==null)continue;const lx=clamp(bl.x-k,F.backMin[p.role],F.backMax[p.role])+jt(),lp=local(p,T);put(p,T,Math.min(lp.x,lx),clamp(lp.y+jt(),6,62));}}}}
 step(){super.step();if(this.f48?.fat)for(const p of this.p)if(p.judgBase43!=null)p.judgment=p.judgBase43;if(this.f48?.tfoul)this.tfoul48();}

 // ---- gk3: the keeper follows the predicted path of any ball coming into his box: runs to the first point of the path he can reach in time (claim), otherwise to the nearest reachable point for fast shots
 keeperTrack41(){
  if(!this.f48?.gk3)return super.keeperTrack41();
  const b=this.ball,sp=Math.hypot(b.vx,b.vy);if(sp<1.5&&(b.z??0)<.5)return;
  for(const g of this.p.filter(p=>p.role==='GK')){
   const D=g.team,last=this.p.find(e=>e.id===b.last);if(last&&last.team===D&&b.deliberate)continue;
   if(g.air||this.t<(g.recoverUntil??0))continue;
   if(g.sw41?.on&&g.sw41.k===this.kickedAt)continue;
   if(sp<P.gk3.minSpeed&&(b.z??0)<1)continue;
   let best=null,contested=false;const opp=this.f48?.gk6?this.p.filter(e=>e.team!==D&&e.role!=='GK'):[];
   for(let t=.1;t<=P.gk3.horizon;t+=.1){const s=trajectory(b,t);if(!s)break;const u=local(s,D);if(u.x<-1||s.y<-1||s.y>69)break;if(u.x>P.gk3.depth||Math.abs(u.y-34)>P.gk3.half)continue;if((s.z??0)>P.gk3.maxZ)continue;
    if(!contested&&opp.length&&(s.z??0)<P.gk6.zMax&&opp.some(e=>this.eta(e,s,P.gk6.reach)<=t+P.gk6.safe))contested=true;
    const margin=t-P.gk3.react-this.eta(g,s,.3);
    if(margin>=0){best={s,margin,ok:true};break;}
    if(!best||margin>best.margin)best={s,margin,ok:false};}
   if(!best||(!best.ok&&sp<P.gk3.lungeSpeed))continue;
   if(contested&&Math.hypot(best.s.x-g.x,best.s.y-g.y)>P.gk6.near&&Math.abs(best.s.y-34)>3.7)continue;
   if(this.f48?.gk5&&best.ok&&(best.margin<P.gk5.safeMargin||Math.hypot(best.s.x-g.x,best.s.y-g.y)>P.gk5.maxOut)&&Math.abs(best.s.y-34)>3.7)continue;
   g.target={x:best.s.x,y:best.s.y,task:'claim',speedCap:9,until:this.t+.3};}
 }
 // ---- tfoul: professional foul to stop a counter when outnumbered (never inside the own box)
 tfoul48(){const TF=P.tfoul,o=this.owner;if(!o||this.restart||this.t<(this.tfoulAt??0))return;
  if(!this.counter||this.phaseTeam!==o.team||this.t-(this.phaseStart??-99)>TF.window)return;
  const T=1-o.team,lo=local(o,T);if(lo.x>TF.maxX)return;
  
  if(Math.hypot(o.vx,o.vy)<TF.vmin||(T===0?o.vx:-o.vx)>-1)return;
  const df=this.p.filter(e=>e.team===T&&e.role!=='GK'),e=df.filter(z=>Math.hypot(z.x-o.x,z.y-o.y)<TF.range).sort((u,v)=>Math.hypot(u.x-o.x,u.y-o.y)-Math.hypot(v.x-o.x,v.y-o.y))[0];
  if(!e)return;const eb=local(e,T);if(eb.x<16.5&&Math.abs(eb.y-34)<20.16)return;
  const goalSide=df.filter(z=>local(z,T).x<lo.x-1).length,mates=this.p.filter(z=>z.team===o.team&&z!==o&&z.role!=='GK'&&local(z,T).x<lo.x+TF.mateAhead).length+1;
  const p=(mates>goalSide?TF.pOut:mates===goalSide?TF.pEq:0)*(this.f48?.fcalm?P.fcalm.t:1)*(this.f48?.fref?P.fref.t:1);this.tfoulAt=this.t+TF.cool;
  if(this.tfoulKey!==this.phaseStart){this.tfoulKey=this.phaseStart;this.tfoulOk=null;}
  if(p>0&&this.tfoulOk===null)this.tfoulOk=this.random()<p;
  if(p>0&&this.tfoulOk){this.log('tfoul',{by:e.id,on:o.id,att:mates,def:goalSide});this.foul45(e,o);}}

 // ---- trk
 track41(){
  super.track41();
  if(!this.f48?.trk)return;
  for(const p of this.p){const f=p.floor48;if(f==null||p.target?.task!=='mark')continue;const u=local(p.target,p.team);if(u.x<f){const q=local({x:f,y:u.y},p.team);p.target={...p.target,x:q.x,y:q.y};}}
 }
}
