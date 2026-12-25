// Decision51: the new decision engine (flag `nd`, keeper part `ndg`). Rules: docs claude/legend-51-new-decision-rules.md (2026-12-24)
// 1 perception: directional view (front/side/back range and accuracy), 2 value zones (dynamic with the opposing block; low block: touchline band),
// 3 pass: candidates in view, path open first, foot or space destination, distance rules, pressured / free holder, receiver, 4 shot, 5 carry / take-on,
// 6 keeper with the ball, 7 passer run into open space after the pass.
import {sOf} from '../core/settings.mjs';
import {P} from '../config.mjs';
import {clamp,d,local,point,eta,predict,sig,loss} from '../core/common35.mjs';
import {groundPlan,groundTime,loftLaunch} from '../core/kin43.mjs';
import {reception} from '../physics/control-model.mjs';
import {turnTime,shotSpeed43,dribbleSpeed} from './decision48.mjs';
import {shotValue} from './decision-engine.mjs';
import {kickSigma} from '../execution/exec43.mjs';

const ND=()=>P.nd;
const angDiff=(a,b)=>{let x=Math.abs(a-b)%(2*Math.PI);return x>Math.PI?2*Math.PI-x:x;};
const idn=e=>{const s=String(e.id).split('-');return (+s[0])*11+(+s[1]||0);};
const nz=(a,b,k,tq)=>{const x=Math.sin(a*127.1+b*311.7+k*74.7+tq*19.3)*43758.5453;return (x-Math.floor(x))*2-1;};
const inBoxAtt=u=>u.x>ND().shot.boxX&&Math.abs(u.y-34)<ND().shot.boxHalf;
const inOwnBox=(q,t)=>{const u=local(q,t);return u.x<16.5&&Math.abs(u.y-34)<20.16;};

// ---- 1 perception: range and accuracy depend on the angle to the body direction (0 front, 90 side, 180 back); scaled by vision/100
export function perceive51(m,p){
 const V=ND().view,vs=(p.vision??75)/100,fc=p.face??(p.team?Math.PI:0),tq=Math.floor(m.t*4),pn=idn(p),mates=[],opps=[];
 for(const e of m.p){if(e===p)continue;const dx=e.x-p.x,dy=e.y-p.y,dist=Math.hypot(dx,dy),a=angDiff(Math.atan2(dy,dx),fc),k=a<=Math.PI/2?a/(Math.PI/2):1+(a-Math.PI/2)/(Math.PI/2);
  const R=(k<=1?V.front+(V.side-V.front)*k:V.side+(V.back-V.side)*(k-1))*vs;if(dist>R)continue;
  const acc=k<=1?V.accF+(V.accS-V.accF)*k:V.accS+(V.accB-V.accS)*(k-1),en=idn(e),pe=(1-acc)*V.posErr,ve=(1-acc)*V.velErr;
  const o={...e,x:clamp(e.x+nz(pn,en,1,tq)*pe,0,105),y:clamp(e.y+nz(pn,en,2,tq)*pe,0,68),vx:(e.vx??0)+nz(pn,en,3,tq)*ve,vy:(e.vy??0)+nz(pn,en,4,tq)*ve,real:e,acc};
  (e.team===p.team?mates:opps).push(o);}
 return {mates,opps};
}

// ---- 2 value zones
export function blockInfo51(m,t){const os=m.p.filter(e=>e.team!==t&&e.role!=='GK').map(e=>local(e,t)),xs=os.map(u=>u.x).sort((a,b)=>b-a);
 return {line:(xs[0]+xs[1]+xs[2]+xs[3])/4,last:xs[0],cy:os.reduce((s,u)=>s+u.y,0)/os.length};}
// threat: box > half-space > side; fades with depth relative to the opposing back line; the side away from a shifted block is worth more
export function threat51(q,t,B){const Z=ND().zone,u=local(q,t),ay=Math.abs(u.y-34);
 const base=inBoxAtt(u)?Z.box:ay>20.4?Z.side:ay>6.8?Z.half:Z.center,df=1/(1+Math.exp(-(u.x-(B.line-22))/Z.depth)),sh=B.cy-34;
 let w=1;if(Math.abs(sh)>3&&Math.sign(u.y-34)===-Math.sign(sh))w=1+Z.weak*Math.min(1,Math.abs(sh)/12);
 return base*df*w*(u.x>B.line?Z.beyond:1);}
// low block zone (own 35 m): the good area is the touchline band, then the middle lanes, the centre is the worst
export function good51(q,t){const Z=ND().zone,u=local(q,t),ay=Math.abs(u.y-34),s=ay>=34-Z.sideBand?Z.goodSide:ay>=34-Z.centerHalf?Z.goodMid:Z.goodCenter;return s+.3*clamp(u.x/52.5,0,1);}
const valueAt=(q,t,B,low)=>low?good51(q,t):threat51(q,t,B);

// ---- helpers
function laneSig(a,b,es,speed){let m=3;const len=d(a,b),n=Math.max(3,Math.ceil(len/4));for(let i=1;i<=n;i++){const f=i/n,q={x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f},tb=len*f/Math.max(6,speed);for(const e of es)m=Math.min(m,eta(e,q,1.15)-tb);}return {m,p:sig((m+.22)*4)};}
function laneGround(a,b,es,v0){let m=3;const len=d(a,b),n=Math.max(4,Math.ceil(len/3));for(let i=1;i<=n;i++){const f=i/n,q={x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f},tb=groundTime(len*f,v0),tt=Number.isFinite(tb)?tb:99;for(const e of es)m=Math.min(m,eta(e,q,1.15)-tt);}return {m,p:sig((m+.22)*4)};}
const minOppDist=(q,es,T)=>es.length?Math.min(...es.map(e=>d(predict(e,T),q))):99;
function freeLane(p,es,ux,uy,L,half,vt){const q={x:p.x+ux*L,y:p.y+uy*L};for(const e of es){if(e.role==='GK')continue;const rx=e.x-p.x,ry=e.y-p.y,pr=rx*ux+ry*uy,pp=Math.abs(-rx*uy+ry*ux);if(pr>-1&&pr<L+3&&pp<half)return false;if(eta(e,q)<L/(vt*.9)*1.0)return false;}return true;}
const segDist=(a,b,x,y)=>{const vx=b.x-a.x,vy=b.y-a.y,L2=vx*vx+vy*vy||1,t=Math.max(0,Math.min(1,((x-a.x)*vx+(y-a.y)*vy)/L2));return {d:Math.hypot(a.x+t*vx-x,a.y+t*vy-y),t};};
const longRole=p=>ND().longRoles.includes(p.role)||ND().longRoles.includes(p.attackRole);
const teamAvg=(m,t,k)=>{const a=m.p.filter(e=>e.team===t&&e.role!=='GK');return a.reduce((s,e)=>s+(e[k]??75),0)/a.length;};

// ---- 3 pass candidates (destination = foot or space), every check is made on the destination
function candidates(m,p,pc,ctx){const N=ND(),t=p.team,b=m.ball,dir=t?-1:1,out=[],{B,low,all,me}=ctx;
 const offLine=Math.max(52.5,local(b,t).x,all.map(e=>local(e,t).x).sort((x,y)=>y-x)[1]??105),lastX=Math.max(...all.filter(e=>e.role!=='GK').map(e=>local(e,t).x));
 const nearDef=all.filter(e=>e.role!=='GK').sort((x,y)=>local(y,t).x-local(x,t).x)[0];
 for(const r of pc.mates){if(r.role==='GK'&&p.role==='GK')continue;const rr=r.real;if(local(rr,t).x>offLine+.05)continue;
  const qs=[];for(const h of [0,.7,1.4,2.2])qs.push(predict(rr,h));
  if(r.role!=='GK'){for(const h of [4,8,12])for(const dy of [-4,0,4])qs.push(point(rr.x+dir*h,rr.y+dy));if(rr.target)for(const h of [.5,1])qs.push(point(rr.x+(rr.target.x-rr.x)*h,rr.y+(rr.target.y-rr.y)*h));if(rr.run40?.until>=m.t)qs.push(rr.run40.dest);}
  for(const q of qs){const len=d(b,q);if(len<N.pass.min||len>N.pass.longMax)continue;const tau=turnTime(p,q),space=d(q,rr)>1.5,uq=local(q,t);
   const nOpp=minOppDist(q,pc.opps,0),behind=uq.x>=lastX-1&&local(rr,t).x>=lastX-(((rr.vmax43??8)-(nearDef?.vmax43??8))>=N.gk.speedDiff?3:.5);
   if(len>N.pass.base){const sure=nOpp>=N.pass.sureOpp||(space&&behind);if(!(longRole(p)||sure))continue;if(inOwnBox(q,t))continue;}
   const loft=len>=25||(space&&behind&&len>=22);let ok,travel,speed,pOpen,unp,mg=0;
   if(loft){const LL=loftLaunch(len),T=LL.T,re=eta(rr,q,.5),de=Math.min(99,...pc.opps.map(e=>eta(e,q))),onT=Math.exp(-.5*(kickSigma(m,p,len,true,b)*len/2.2)**2);
    if(re>T+tau+.25)continue;pOpen=sig((de-re)*3)*onT;ok=de>re+.1;mg=de-re;travel=T+tau;speed=LL.hs;unp=minOppDist(q,pc.opps,T+tau)>=N.press.free;}
   else{const AR=ND().arrive,arrival=r.role==='GK'||uq.x<12?AR.near:len>18?AR.long:AR.mid,gp=groundPlan(len,arrival);speed=Math.min(26,gp.v0);travel=gp.t+tau;if(eta(rr,q,.5)>travel+.2)continue;
    const L=laneGround(b,q,pc.opps.map(e=>predict(e,tau)),speed);pOpen=L.p*reception({...rr,disturbance:rr.disturbance??0},.5,arrival,0)*(.94+.05*(p.skill??75)/100);ok=L.p>=N.pass.openMin*(1-ND().atk.open*S.passRisk);unp=minOppDist(q,pc.opps,Math.min(2.5,travel))>=N.press.free;
    {const re=eta(rr,q,.5),de=Math.min(99,...pc.opps.map(e=>eta(e,q)));mg=de-re;if(space&&uq.x>local(b,t).x+4&&mg>=ND().spaceMargin)unp=true;}
    {const ML=ND().mateLane;let dm=99;for(const z of pc.mates){if(z===r||z.real===p)continue;const s=segDist(b,q,z.x,z.y);if(s.t>0.05&&s.t<0.95)dm=Math.min(dm,s.d);}if(dm<ML.r1){pOpen*=ML.floor+(1-ML.floor)*clamp((dm-ML.r0)/(ML.r1-ML.r0),0,1);if(dm<ML.r0)ok=false;}}}
   if(uq.x<52.5&&Math.abs(uq.y-34)<N.zone.centerHalf&&!unp)continue; // own half: no pass into a pressed centre
   out.push({type:'pass',q,r:rr,speed,loft,len,length:len,tau,travel,space,behind,mg,success:clamp(pOpen,0,1)*KP,open:ok,unp,minOpp:minOppDist(q,pc.opps,Math.min(2.5,travel)),th:0,val:valueAt(q,t,B,low)});}}
 return out;}

// ---- 4 shot
function shotOption(m,p,pc,ctx){const N=ND().shot,t=p.team,b=m.ball,{all,me}=ctx;const g={x:t?0:105,y:34},gd=d(p,g);if(gd>N.outR*(1+ND().atk.outR*S.shot)+16)return null;
 const u=local(p,t),inB=inBoxAtt(u);if(!inB&&gd>N.outR*(1+ND().atk.outR*S.shot))return null;
 if(!inB&&!(p.role==='ST'||N.outRoles.includes(p.role)||(p.longShots??75)>teamAvg(m,t,'longShots')))return null;
 const k=all.find(e=>e.role==='GK'),ang=Math.abs(Math.atan2(37.66-p.y,Math.max(.1,Math.abs(g.x-p.x)))-Math.atan2(30.34-p.y,Math.max(.1,Math.abs(g.x-p.x))));
 const sp=shotSpeed43(p,gd),pressure=Math.min(4,...pc.opps.map(e=>eta(e,p))),theta=Math.atan2(Math.abs(p.y-34),Math.max(.1,Math.abs(g.x-p.x)))*180/Math.PI,curl=theta>N.instep;
 let best=null,coveredAll=true;const ys=curl?[p.y>34?30.9:37.1,34]:[30.7,32.3,34,35.7,37.3];
 for(const y of ys){const q={x:g.x,y},tau=turnTime(p,q),covered=k&&eta(k,q,2.0)+.15<=gd/sp;if(!covered)coveredAll=false;
  const Lg=Math.log(Math.max(.001,laneSig(b,q,pc.opps.filter(e=>e.role!=='GK').map(e=>predict(e,tau)),23).p))/4,xg=shotValue(p,gd,ang,Lg,k?d(k,q):5,pressure-tau)*(tau>.3?.8:1);
  if(!covered&&(!best||xg>best.xg))best={q,xg,tau};}
 if(!best){const q={x:g.x,y:34},tau=turnTime(p,q);best={q,xg:.01,tau};}
 let blockLikely=false;for(const f of [.25,.5]){const pt={x:p.x+(best.q.x-p.x)*f,y:p.y+(best.q.y-p.y)*f},tb=gd*f/(sp*.9);for(const e of m.p){if(e.team===t||e.role==='GK')continue;if(eta(e,pt,N.blockReach)+N.react<=tb){blockLikely=true;break;}}if(blockLikely)break;}
 const wm=m.f48?.wshot&&p.sk?Math.max(P.wshot.min,1-P.wshot.k*Math.max(0,(75-p.sk.shoot)/50)):1,open=!coveredAll,isST=p.role==='ST',ok=inB?((open&&!blockLikely&&best.xg>=wm*N.minXgBox*(1-ND().atk.shot*S.shot))||(isST&&best.xg>=.02)):(open&&best.xg>=wm*N.minXgOut*(1-ND().atk.shot*S.shot)&&(!blockLikely||isST));
 if(!ok)return null;return {type:'shot',q:best.q,speed:sp*(curl?.95:1),tau:best.tau,xg:best.xg,success:best.xg,value:1,curl};}

// ---- 5 carry / take-on
function carryOption(m,p,pc,ctx){const N=ND(),t=p.team,dir=t?-1:1,vt=p.vmax43??7.2,g={x:t?0:105,y:34};
 const gx=g.x-p.x,gy=g.y-p.y,gl=Math.hypot(gx,gy)||1;
 for(const a of [0,.45,-.45]){const c=Math.cos(a),s=Math.sin(a),ux=(gx/gl)*c-(gy/gl)*s,uy=(gx/gl)*s+(gy/gl)*c,L=Math.min(N.carry.freeLen,gl-6);if(L<4)continue;
  if(freeLane(p,pc.opps,ux,uy,L,N.carry.freeHalf,vt)&&!pc.mates.some(z=>{const rx=z.x-p.x,ry=z.y-p.y,pr=rx*ux+ry*uy;return pr>0&&pr<L&&Math.abs(-rx*uy+ry*ux)<2;})){const q=point(p.x+ux*L,p.y+uy*L);return {type:'carry',q,duration:L/(vt*.9),success:1,value:1,sprint:true,free:true,tau:turnTime(p,q)*.6};}}
 return null;}
function takeOnOption(m,p,pc,ctx){const N=ND().take,t=p.team,dir=t?-1:1,u=local(p,t),vt=p.vmax43??7.2,{B}=ctx;
 let w=(N.weight[p.role]??.2)*Math.max(0,1+ND().atk.take*2*S.takeOn+ND().atk.take*S.carry);if(w<=0)return null;
 const ahead=pc.opps.filter(e=>e.role!=='GK'&&Math.hypot(e.x-p.x,e.y-p.y)<N.ahead&&(e.x-p.x)*dir>-.5).sort((a,b)=>d(a,p)-d(b,p));if(ahead.length!==1)return null;const e=ahead[0];
 const own=u.x<N.ownHalf,central=Math.abs(u.y-34)<15;if(own&&central&&['CB','FB','DM','DLP'].includes(p.role))return null;
 const need=own?N.behind:N.attBehind,gx=(t?0:105)-p.x,gy=34-p.y,gl=Math.hypot(gx,gy)||1,ux=gx/gl,uy=gy/gl;
 const rest=pc.opps.filter(z=>z!==e&&z.role!=='GK');for(const z of rest){const rx=z.x-p.x,ry=z.y-p.y,pr=rx*ux+ry*uy,pp=Math.abs(-rx*uy+ry*ux);if(pr>-1&&pr<need+d(p,e)&&pp<N.restHalf)return null;}
 if(own){const toward=((p.x-e.x)*(e.vx??0)+(p.y-e.y)*(e.vy??0))>0;if(!toward)return null;}
 if(p.role==='AM'&&need>=N.behind)w=.8;
 if(!own){const ay=Math.abs(u.y-34);if(ay>=34-N.side)w*=1+N.sideBonus;else if(central&&u.x<80)w*=N.centralAtt;}
 const s=clamp(.5+.012*((p.dribbling??75)-teamAvg(m,t,'dribbling'))+.02*((p.agility??75)-75)+.12,.35,.88);if(w*s<N.min)return null;
 const L=need+d(p,e),side=Math.sign(p.y-e.y)||1,q=point(p.x+ux*L-uy*2*side,p.y+uy*L+ux*2*side*(t?-1:1));
 return {type:'carry',q,duration:L/(vt*.9),success:s*KP,value:w*s*KP,sprint:true,takeOn:true,tau:turnTime(p,q)*.6};}

// ---- 6 keeper with the ball
function keeperOption(m,p,pc,ctx,C){const G=ND().gk,t=p.team,dir=t?-1:1,{all}=ctx;if(m.gkHold51?.id!==p.id||m.t-m.gkHold51.last>1.5)m.gkHold51={id:p.id,t0:m.t};m.gkHold51.last=m.t;const holdT=m.t-m.gkHold51.t0;
 const SU=ND().gkSure,fb=C.filter(c=>c.r.role==='FB'&&Math.abs(c.q.y-34)>G.fbBand&&c.open&&c.unp&&c.success>=SU&&!inOwnBox(c.q,t)).sort((a,b)=>b.minOpp-a.minOpp)[0];if(fb)return fb;
 const nd=all.filter(e=>e.role!=='GK').sort((x,y)=>local(y,t).x-local(x,t).x)[0],off=Math.max(52.5,all.map(e=>local(e,t).x).sort((x,y)=>y-x)[1]??105);
 let best=null;for(const r of pc.mates){const rr=r.real,u=local(r,t);if(rr.role==='GK'||u.x>G.half+.5)continue;const lastX=Math.max(...all.filter(e=>e.role!=='GK').map(e=>local(e,t).x));
  const edge=(rr.vmax43??8)-(nd?.vmax43??8)>=G.speedDiff,ahead=u.x>=lastX-(edge?3:.5);if(!ahead)continue;
  const land=point(r.x+dir*12,r.y),len=d(p,land),LL=loftLaunch(Math.min(len,70)),re=eta(r,land,.5),de=Math.min(...all.filter(e=>e.team!==t).map(e=>eta(e,land)));
  if(re+1<de&&(!best||de-re>best.m))best={m:de-re,type:'pass',q:land,r:rr,speed:LL.hs,loft:true,len,length:len,tau:turnTime(p,land),success:.5,open:true,unp:true,space:true};}
 if(best)return best;
 {const sure=C.filter(c=>c.open&&c.unp&&c.success>=SU).sort((a,b)=>b.val-a.val)[0];if(sure)return sure;}
 if(pc.opps.some(e=>e.role!=='GK'&&d(e,p)<G.boot)){let tq=null;for(const yy of [p.y,34,p.y<34?50:18]){const q=point(p.x+dir*45,yy);let free=true;for(const e of pc.opps){if(e.role==='GK')continue;if(segDist(p,q,e.x,e.y).d<4.5&&d(e,p)<30){free=false;break;}}if(free){tq=q;break;}}
  if(!tq)tq=point(p.x+dir*14,p.y<34?-1:69);return {type:'clear',q:tq,speed:28,loft:true,tau:turnTime(p,tq)*.5,success:.8,value:0,boot:true};}
 const pressedGk=pc.opps.some(e=>d(e,p)<7);
 if(holdT>=G.hold||pressedGk){const cb=C.filter(c=>['CB','FB'].includes(c.r.role)&&c.open&&c.unp&&c.len<=G.short+8).sort((a,b)=>b.minOpp-a.minOpp)[0];if(cb&&pressedGk)return cb;
  if(holdT>=G.hold){const el=pc.mates.map(z=>z.real).filter(z=>z.role!=='GK'&&local(z,t).x>52.5&&local(z,t).x<=off+.05);if(el.length){const top=Math.max(...el.map(z=>z.heading??75)),pool=el.filter(z=>(z.heading??75)>=top-G.aerialTie),r=pool.sort((a,b)=>local(b,t).x-local(a,t).x)[0],q=predict(r,1.2),len=d(p,q),LL=loftLaunch(Math.min(len,75));
    return {type:'pass',q,r,speed:LL.hs,loft:true,len,length:len,tau:turnTime(p,q),success:.5,open:true,unp:true,aerial:true};}
   return {type:'clear',q:point(local(p,t).x+45,34,t),speed:28,loft:true,tau:turnTime(p,{x:p.x+dir*10,y:p.y}),success:.8,value:0};}}
 return {type:'hold',q:{x:p.x,y:p.y},duration:.5,success:1,value:0,tau:0};}

// ---- 7 the passer's run: a point about equally far from the nearest opponents, from which the receiver can be given the ball back
function passerRun(m,p,r,pc){const N=ND().run,es=m.p.filter(e=>e.team!==p.team&&e.role!=='GK'&&d(e,p)<30);if(!es.length)return null;let best=null;
 for(let i=0;i<N.n;i++){const a=i*2*Math.PI/N.n;for(const rad of [N.r*.6,N.r]){const q=point(p.x+rad*Math.cos(a),p.y+rad*Math.sin(a));const ds=es.map(e=>d(e,q)).sort((x,y)=>x-y).slice(0,3);if(ds[0]<4)continue;
  const mean=ds.reduce((s,v)=>s+v)/ds.length,sd=Math.sqrt(ds.reduce((s,v)=>s+(v-mean)**2,0)/ds.length);if(!r||r.role==='GK'&&false)continue;
  const lr=laneSig(r,q,es,15),score=mean*.5-sd+(lr.p>=.6?3:-4)-.04*d(r,q);if(!best||score>best.score)best={score,q};}}
 return best;}

// ---- the decision
let KP=1;const S={};
export class Decision51{
 decide(m,p){for(const k of ['attack','forward','shot','passRisk','carry','takeOn','behind'])S[k]=sOf(m,p,k);S.af=(S.attack+S.forward)/2;KP=m.f48?.ndp?1-P.nd.penalty:1;
  if(m.combo48&&m.t>m.combo48.until)m.combo48=null;
  if(p.turn41&&m.t>=p.turn41.until-1e-9){p.face=p.turn41.face;p.turn41=null;p.turned41=true;}
  const N=ND(),t=p.team,b=m.ball,dir=t?-1:1,me=local(p,t),pc=perceive51(m,p),all=m.p.filter(e=>e.team!==t),B=blockInfo51(m,t),low=me.x<N.zone.lowX;
  const ctx={B,low,all,me},pressure=Math.min(4,...pc.opps.map(e=>eta(e,p)));
  const pressed=m.p.some(e=>e.team!==t&&(d(e,p)<N.press.r||eta(e,p,.85)<.3));
  const facingBack=p.face!=null&&angDiff(p.face,t?Math.PI:0)>Math.PI/2;
  const C=candidates(m,p,pc,ctx);if(S.behind){const lastX=Math.max(...all.filter(e=>e.role!=='GK').map(e=>local(e,t).x));for(const c of C){if(c.type!=='pass'||c.val==null)continue;const u=local(c.q,t);if(u.x>=lastX-1&&u.x>me.x+4)c.val*=1+ND().atk.take*2*S.behind;}}let best=null;
  if(p.role==='GK'&&m.f48?.ndg)best=keeperOption(m,p,pc,ctx,C);
  else{
   best=shotOption(m,p,pc,ctx);
   if(!best){
    const lp=m.lastPass51,fromId=lp&&lp.to===p.id&&m.t-lp.t<4?lp.from:null,open=C.filter(c=>c.open),here=valueAt(p,t,B,low);
    // receiver: when pressed or facing backwards the first choice is the player who gave the ball
    let first=null;if(fromId&&(pressed||facingBack))first=open.filter(c=>c.r.id===fromId&&c.unp).sort((a,x)=>x.success-a.success)[0]??null;
    const cbDm=p.role==='CB'&&me.x<52.5?open.filter(c=>c.unp&&c.r.role==='DM')[0]??open.filter(c=>c.unp&&c.r.role==='FB'&&Math.abs(c.q.y-34)>N.gk.fbBand)[0]:null;
    const TH=N.through,thr=open.filter(c=>c.type==='pass'&&c.unp&&c.success>=TH.minSuccess&&c.len<=TH.maxLen&&local(c.q,t).x>me.x+TH.minFwd&&(c.space||c.behind)&&c.mg>=TH.margin-.08*S.af&&(c.r.vx??0)*dir>=TH.minV).sort((a,x)=>x.mg-a.mg);
    if(first)best=first;else if(thr.length&&p.role!=='GK')best=thr[0];
    else if(pressed){
     const ok=open.filter(c=>c.tau<=P.execution.turn.free+.25&&(c.unp||c.val>0));
     const bestThreat=(ok.length?ok:open).filter(c=>c.unp||!ok.length).sort((a,x)=>x.val-a.val)[0];
     if(bestThreat)best=bestThreat;
     else{const safe=C.filter(c=>c.success>=N.pass.safeMin*(1-ND().atk.safe*S.passRisk)&&c.unp).sort((a,x)=>x.minOpp-a.minOpp)[0];if(safe)best=safe;}
    }else{
     const to=takeOnOption(m,p,pc,ctx);
     const good=open.filter(c=>c.unp&&c.val>here+N.pass.gain*(1-ND().atk.gain*S.af)).sort((a,x)=>x.success*x.val-a.success*a.val);
     if(cbDm)best=cbDm;
     else if(to&&p.role==='W'&&local(p,t).x>=52.5)best=to;
     else if(good.length)best=good[0];
     else if(to)best=to;
     else{const ca=carryOption(m,p,pc,ctx);
      if(ca)best=ca;else{const safe=open.filter(c=>c.unp).sort((a,x)=>x.minOpp-a.minOpp)[0]??C.filter(c=>c.success>=N.pass.safeMin*(1-ND().atk.safe*S.passRisk)&&c.unp).sort((a,x)=>x.minOpp-a.minOpp)[0];if(safe)best=safe;}}
    }
    if(!best&&me.x<35){const yy=me.y<34?12:56,q=point(me.x+42,yy,t);best={type:'clear',q,speed:28,loft:true,tau:turnTime(p,q)*.5,success:.9,value:0};}
    if(!best)best={type:'hold',q:{x:p.x,y:p.y},duration:.5,success:1,value:0,tau:0};
   }
  }
  if(m.f48?.ndt&&p.role!=='GK'&&p.controlAt!=null&&p.touchDone51!==p.controlAt&&m.t-p.controlAt<.2&&!m.restart){p.touchDone51=p.controlAt;const TC=N.touch,close=pc.opps.filter(e=>e.role!=='GK').sort((a,b)=>d(a,p)-d(b,p))[0];
   const collide=close&&eta(close,p,.85)<TC.collideT,gainOk=best.type==='pass'&&best.val>valueAt(p,t,B,low)+N.pass.gain;
   const oneTouch=(best.type==='pass'||best.type==='shot')&&(best.type==='shot'||(best.success>=TC.oneMinSucc&&best.unp&&(best.tau??0)<=P.execution.turn.free&&(gainOk||collide)));
   if(!oneTouch&&(best.type==='pass'||best.type==='hold'||best.type==='clear')){
    const nearD=close?d(close,p):99;
    if(nearD>=TC.pressR){const fwdFree=!pc.opps.some(e=>e.role!=='GK'&&Math.hypot(e.x-p.x,e.y-p.y)<TC.fwdFree&&(e.x-p.x)*dir>0&&Math.abs(e.y-p.y)<(Math.abs(e.x-p.x)+1)*TC.fwdCone);
     let vx=dir,vy=0;if(close){let ax=p.x-close.x,ay=p.y-close.y;const al=Math.hypot(ax,ay)||1;ax/=al;ay/=al;if(fwdFree){vx=.7*dir+.3*ax;vy=.3*ay;}else{vx=ax;vy=ay;}}
     const vl=Math.hypot(vx,vy)||1,q=point(clamp(p.x+vx/vl*TC.dist,1,104),clamp(p.y+vy/vl*TC.dist,1,67),t);
     best={type:'carry',q,duration:Math.max(.3,Math.min(.8,p.ctrlWait51??.4)),success:1,value:0,tau:0,touchMove:true};}}}
  if(!m.f48?.ndt){const r=m.nd51Recv;if(!r||r.id!==p.id||m.t-r.last>1.2)m.nd51Recv={id:p.id,t0:m.t,last:m.t};else r.last=m.t;const hold=m.t-m.nd51Recv.t0,W=N.wait,wt=pressed?W.pressed:me.x<35?W.own:me.x<52.5?W.mid:W.att;
   if(best&&(best.type==='pass'||best.type==='clear')&&p.role!=='GK'&&hold<wt&&!m.restart){best={type:'hold',q:{x:p.x,y:p.y},duration:Math.min(.25,wt-hold),success:1,value:0,tau:0};}}
  // sprint carries and the take-on respect the carry speed cap
  const tau=(best.tau??0)*(m.f48?.reflex?P.reflex.turn:1);
  if((best.type==='pass'||best.type==='shot'||best.type==='clear')&&tau>P.execution.turn.free&&!p.turned41){
   p.turn41={until:m.t+tau,face:Math.atan2(best.q.y-p.y,best.q.x-p.x)};p.target={x:p.x,y:p.y,task:'turn'};m.next=m.t+tau;
   m.audit35.push({t:m.t,id:p.id,type:'turn',value:best.value??0,success:best.success,for:best.type,tau});return;}
  p.turned41=false;p.holdTime=best.type==='hold'?(p.holdTime??0)+.5:0;
  m.audit35.push({t:m.t,id:p.id,type:best.type,value:best.value??best.val??0,success:best.success,length:best.length,nd:1,takeOn:best.takeOn?1:0});
  if(best.duration){p.target={...best.q,task:best.type,...(best.sprint?{speedCap:p.vmax43??7.2}:{})};m.next=m.t+best.duration;return;}
  p.face=Math.atan2(best.q.y-p.y,best.q.x-p.x);
  if(best.type==='pass'&&best.r&&p.role!=='GK'){m.lastPass51={from:p.id,to:best.r.id,t:m.t};const run=passerRun(m,p,best.r,pc);if(run){p.run51={q:run.q,until:m.t+N.run.dur};}}
  m.kick(p,best.q,best.speed,best.type,best.r,!!best.loft);
 }
}
