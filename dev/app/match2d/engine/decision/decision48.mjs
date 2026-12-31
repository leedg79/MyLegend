import __KNOW from '../data/knowledge34.mjs';
import {sk} from '../core/attr.mjs';
// Decision43: decision35 + body orientation (turn time), clearance rule, real receiver ability,
// consistent prediction horizon for every option, tempo setting with a fixed scale.
import {applySettings} from './settings48.mjs';
import {P,finAcc,execErr} from '../config.mjs';
import {clamp,d,local,point,eta,state,loss,predict,sig,zone} from '../core/common35.mjs';
// pass-lane model with the same 1.15 m ball reach the physics uses (common35.lane assumes 0.85 m)
function lane42(a,b,es,speed=15){let m=3;const len=d(a,b);for(const f of [.25,.5,.75,1]){const q={x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f};for(const e of es)m=Math.min(m,eta(e,q,1.15)-len*f/speed);}return sig((m+.22)*4);}
import {reception} from '../physics/control-model.mjs';
import {groundPlan,groundV0ForTime,loftLaunch,groundTime} from '../core/kin43.mjs';
import {kickSigma} from '../execution/exec43.mjs';
import {finPlan,behindRun} from './final-third.mjs';
import {shotValue} from './decision-engine.mjs';
// ppath: preferred pass targets by passer role, in order of preference (rank k adds cost k*step; not listed: off). FB -> W only on the same side. DLP counts as DM, AM as CM.
const PPATH={GK:['CB','FB','ST'],CB:['FB','DM','GK','CM'],FB:['CB','W','CM','GK'],DM:['CM','CB','FB','W','GK','ST'],CM:['CM','DM','W','ST'],W:['FB','CM','ST'],ST:['CM','W']};
const pRole=r=>r==='DLP'?'DM':r==='AM'?'CM':r;
function pathCost(p,r){const a=PPATH[pRole(p.role)];if(!a)return 0;const t=pRole(r.role),k=a.indexOf(t);if(k<0)return P.ppath.off;if(p.role==='FB'&&t==='W'&&Math.sign((p.home?.y??p.y)-34)!==Math.sign((r.home?.y??r.y)-34))return P.ppath.off;return k*P.ppath.step;}

export const tempoOf=(m,t)=>{const v=m.tactics[t]?.tempo??.5;return clamp(v,0,1);};
const angDiff=(a,b)=>{let x=Math.abs(a-b)%(2*Math.PI);return x>Math.PI?2*Math.PI-x:x;};
// seconds needed to turn the body from its facing to the direction of q
export function turnTime(p,q){if(p.face==null)return 0;const a=angDiff(p.face,Math.atan2(q.y-p.y,q.x-p.x));return P.execution.turn.base*Math.pow(a/Math.PI,P.execution.turn.exp)*P.execution.turn.refAgility/(p.agility??75);}
// shot value = xG x SHOT_GAIN + second-ball value (rebound/corner) in the box; calibrated against PL shot volume/location
// expected completion of a long lofted ball, calibrated to the engine's own measured outcome (predicted 0.63 -> actual 0.28)
export const LOFT_CAL=P.decision.LOFT_CAL,CROSS_CAL=P.decision.CROSS_CAL;
export const SHOT_GAIN=P.decision.SHOT_GAIN,SECOND_BALL=P.decision.SECOND_BALL;
// freeAhead: nobody (keeper excluded) in the corridor towards goal and nobody who can reach the end of it; used by the sprint rule (decision and post-control scan)
export function freeAhead(m,p){const SP=P.sprint,t=p.team,g={x:t?0:105,y:34},gx=g.x-p.x,gy=g.y-p.y,gl=Math.hypot(gx,gy)||1,L=Math.min(SP.len,gl-SP.stop);if(L<=5)return false;const ux=gx/gl,uy=gy/gl,q={x:p.x+ux*L,y:p.y+uy*L},vt=p.vmax43??7.2;
 for(const e of m.p){if(e.team===t||e.role==='GK')continue;const rx=e.x-p.x,ry=e.y-p.y,pr=rx*ux+ry*uy,pp=Math.abs(-rx*uy+ry*ux);if(pr>-2&&pr<L+SP.margin&&pp<SP.half)return false;if(eta(e,q)<L/(vt*.9)*SP.etaK+SP.etaPlus)return false;}return true;}
// gkaim: distance of the keeper from the shot line (how far he must reach), not from the point where the line meets the goal line
const perpK=(p,k,q)=>{const dx=q.x-p.x,dy=q.y-p.y,L2=dx*dx+dy*dy||1,tt=((k.x-p.x)*dx+(k.y-p.y)*dy)/L2;return tt<=0||tt>=1?Math.hypot(k.x-q.x,k.y-q.y):Math.abs((k.x-p.x)*dy-(k.y-p.y)*dx)/Math.sqrt(L2);};
const bestShot=A=>A.filter(a=>a.type==='shot').sort((x,y)=>y.value-x.value)[0];
// aimsafe: share of shots aimed at lateral point y that stay between the posts, from the kick error model (sd of the angle error = .12+.008*gd+.06*max(0,2-nearest opponent), scaled by long-shot skill)
const Phi=z=>.5*(1+Math.tanh(.7978845608*(z+.044715*z*z*z)));
const isOO=(p,g,all,m)=>{if(!m.f48?.gk1v1)return false;const gxx=g.x-p.x,gyy=34-p.y,gll=Math.hypot(gxx,gyy)||1;return gll<=P.gk1v1.maxD&&!all.some(e=>{if(e.role==='GK')return false;const rx=e.x-p.x,ry=e.y-p.y,pr=(rx*gxx+ry*gyy)/gll,pp=Math.abs((-rx*gyy+ry*gxx)/gll);return pr>-1&&pr<gll&&pp<P.gk1v1.half;});};
const pOnTarget=(p,gd,y,es,fm=1)=>{const near=Math.min(5,...es.filter(e=>e.role!=='GK').map(e=>Math.hypot(e.x-p.x,e.y-p.y))),long=Math.max(0,Math.min(1,(p.longShots??75)/100)),sd=Math.max(.5,gd*(.12+.008*gd+.06*Math.max(0,2-near))*(1+(.75-long)*1.6)*P.aimsafe.k*fm);return Phi((37.66-y)/sd)-Phi((30.34-y)/sd);};
export const dribbleSpeed=p=>(p.vmax43??7.2)*(.62+.2*(p.dribbling??75)/100);
// instep shot speed from ability (mean instep kick about 23 m/s); close placed finishes a little softer
export const shotSpeed43=(p,gd)=>(15+.107*((gd>18?(p.longShots??75):sk(p,'shoot'))*.6+(p.strength??75)*.4))*(gd<10?.9:1);
const inOwnBox=(q,t)=>{const u=local(q,t);return u.x<16.5&&Math.abs(u.y-34)<20.16;};
// lane48: pass-lane success from the real ball motion: opponents are tested every ~3 m along the line against the time the decelerating ball (groundTime from the kick speed) needs to get there
function lane48(a,b,es,v0,cr=0){let m=3;const len=d(a,b),n=Math.max(4,Math.ceil(len/3));for(let i=1;i<=n;i++){const f=i/n,q={x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f},tb=groundTime(len*f,v0),tt=Number.isFinite(tb)?tb:99;for(const e of es){if(cr&&d(e,b)<cr)continue;m=Math.min(m,eta(e,q,1.15)-tt);}}return sig((m+.22)*4);}
// xcon48: first-touch contest at the landing point of a cross. Every player who can be at the point before the ball (plus .2 s) contests it with equal odds,
// so the chance a teammate gets it is nA/(nA+nD); an aerial ball must also be met cleanly with the head (physics headerQuality at the arrival speed)
function xcon48(m,p,a,t){const T=a.loft?loftLaunch(a.length).T:(()=>{const g=groundTime(a.length,a.speed);return Number.isFinite(g)?g:a.length/Math.max(1,a.speed);})();
 let nA=0,nD=0;for(const e of m.p){if(e===p)continue;if(eta(e,a.q,1)>T+.2)continue;if(e.team===t)nA++;else nD++;}
 nA=Math.max(nA,1);const win=nA/(nA+nD);
 if(!a.loft)return win;const hs=loftLaunch(a.length).hs;const r=a.r??{};return win*clamp(.92-.018*hs+.004*((r.heading??75)-75),.08,.96);}
// route48: real pass-route table (origin zone -> destination zone: attempts, completed, future xG per attempt). Value of a completed pass on that route,
// inverted so that at the route's real completion rate the attempt is worth exactly the measured future xG: V=(A+(1-c)*loss)/c
const ROUTES48=(()=>{const db=__KNOW,mp=new Map();for(const r of db.tables['LEGEND-tactical-knowledge-v1/transition.csv'])if(r.action==='Pass')mp.set(r.from+':'+r.to,r);return mp;})();
// DEST48: attempt-weighted mean future xG per pass attempt arriving in each zone (denominator of the relative route factor)
const DEST48=(()=>{const mp=new Map();for(const r of ROUTES48.values()){const a=mp.get(r.to)??[0,0];a[0]+=r.attempts;a[1]+=r.future_xg_sum;mp.set(r.to,a);}return mp;})();
// combo: pass via a team-mate B (wall / give-and-go / third man). The plan (via, runner, final spot) is shared through m.combo48 so that B plays the next ball at one touch and the runner moves into the final spot.
function comboPlan(m,p,t,actions,best,es,mates,g,dir){const C=P.decision.combo;if(p.role==='GK'||(m.combo48&&m.t<m.combo48.until))return null;
 const off=Math.max(52.5,local(m.ball,t).x,es.filter(e=>e.role!=='GK').map(e=>local(e,t).x).sort((a,b)=>b-a)[1]??105);let bc=null;
 for(const a of actions){if(a.type!=='pass'||!a.r||a.heel||a.loft||a.r.role==='GK')continue;if(a.success<C.s1Min||a.length<C.minLen||a.length>C.maxLen)continue;
  const B=a.r,T1=a.length/Math.max(8,(a.speed||12)*.7)+(a.tau??0),finals=[];
  for(const dy of [-6,0,6]){const F=point(p.x+dir*C.gagoAhead,clamp(p.y+dy,3,65));if(local(F,t).x<=off-.5)finals.push({F,runner:p,kind:'gago'});}
  for(const A of mates){if(A===B||A.role==='GK')continue;if(local(A,t).x<local(B,t).x-2)continue;const F=point(A.x+dir*C.thirdAhead,A.y);if(local(F,t).x<=off-.5)finals.push({F,runner:A,kind:'third'});}
  for(const fz of finals){const T2=d(a.q,fz.F)/(16*.7)+.1;if(d(a.q,fz.F)<C.minLen||d(a.q,fz.F)>C.maxLen+8)continue;const re=eta(fz.runner,fz.F,.5);if(re>T1+T2+C.slack)continue;
   const esT=es.map(e=>predict(e,Math.min(3,T1+T2)));if(Math.min(...esT.map(e=>eta(e,fz.F)))<re-.2)continue;
   const s2=lane48(a.q,fz.F,esT,16)*C.oneTouch,VF=state(fz.F,t,esT,mates.filter(e=>e!==fz.runner));
   const V=a.success*(s2*VF-(1-s2)*loss(fz.F,t))-(1-a.success)*loss(a.q,t)-(a.cost0??0)-C.cost;
   if(!bc||V>bc.V)bc={V,a,fz,T:T1+T2};}}
 if(bc&&bc.V>best.value+C.margin)return {...bc.a,combo:{via:bc.a.r.id,runner:bc.fz.runner.id,F:bc.fz.F,kind:bc.fz.kind,T:bc.T}};
 return null;}
// pat: preset pass patterns, started when their conditions hold (with chance P.pat.prob): 'wall' = 2:1 (pressed passer plays to B and runs into the space, B returns at one touch), 'nja' (ㄴ) = forward pass along the side line, B turns it inside to a team-mate beside him, 'gja' (ㄱ) = pass to the side, B plays it forward to a team-mate ahead of him. Shares the plan through m.combo48 like combo (pat:true makes B play the planned ball whenever it is still >= P.pat.force successful)
function patPlan(m,p,t,actions,best,es,mates,dir){const C=P.pat;if(p.role==='GK'||p.role==='CB'||(m.combo48&&m.t<m.combo48.until)||m.random()>C.prob)return null;const lp=local(p,t);if(lp.x<C.xMin)return null;
 const off=Math.max(52.5,local(m.ball,t).x,es.filter(e=>e.role!=='GK').map(e=>local(e,t).x).sort((a,b)=>b-a)[1]??105),near=es.length?Math.min(...es.map(e=>d(p,e))):99,nearE=es.length?es.reduce((u,e)=>d(p,e)<d(p,u)?e:u):null;let bc=null;
 for(const a of actions){if(a.type!=='pass'||!a.r||a.heel||a.loft||a.r.role==='GK'||a.r.role==='CB')continue;if(a.success<C.s1Min||a.length<C.minLen||a.length>C.maxLen)continue;
  const B=a.r,lb=local(B,t),fw=(lb.x-lp.x)/a.length,T1=a.length/Math.max(8,(a.speed||12)*.7)+(a.tau??0),finals=[],wideP=Math.abs(p.y-34)>C.wideY,wideB=Math.abs(B.y-34)>C.wideY;
  if(near<C.pressR&&fw>=-.2){for(const dy of [-6,0,6]){const dyy=nearE&&Math.sign(dy)===Math.sign(nearE.y-p.y)&&dy!==0?-dy:dy,F=point(p.x+dir*C.wallAhead,clamp(p.y+dyy,3,65));if(local(F,t).x<=off-.5)finals.push({F,runner:p,kind:'wall'});}
   if(nearE&&local(nearE,t).x>lp.x-1&&d(p,nearE)<8)for(const s of [-1,1]){const F=point(nearE.x+dir*4,clamp(nearE.y+s*3.5,3,65));if(local(F,t).x<=off-.5&&Math.abs(B.y-F.y)>3)finals.push({F,runner:p,kind:'behind'});}}
  if(wideP&&fw>=C.fwdMin)for(const A of mates){if(A===B||A.role==='GK'||A.role==='CB')continue;const la=local(A,t);if(Math.abs(la.x-lb.x)>C.alongX||Math.abs(A.y-B.y)<C.sideMin||Math.abs(A.y-B.y)>C.sideMax||Math.abs(A.y-34)>=Math.abs(B.y-34))continue;const F=point(A.x+dir*C.nAhead,A.y);if(local(F,t).x<=off-.5)finals.push({F,runner:A,kind:'nja'});}
  if(!wideP&&wideB&&Math.abs(fw)<=C.latMax&&Math.abs(B.y-34)>Math.abs(p.y-34)+C.sideMin)for(const A of mates){if(A===B||A.role==='GK'||A.role==='CB')continue;const la=local(A,t);if(la.x-lb.x<C.gAhead||Math.abs(A.y-B.y)>C.sideMax)continue;const F=point(A.x+dir*C.gAdd,A.y);if(local(F,t).x<=off-.5)finals.push({F,runner:A,kind:'gja'});}
  for(const fz of finals){const L2=d(a.q,fz.F);if(L2<C.minLen2||L2>C.maxLen)continue;const T2=L2/(16*.7)+.1,re=eta(fz.runner,fz.F,.5);if(re>T1+T2+C.slack)continue;
   const esT=es.map(e=>predict(e,Math.min(3,T1+T2)));if(esT.length&&Math.min(...esT.map(e=>eta(e,fz.F)))<re-.2)continue;
   const s2=lane48(a.q,fz.F,esT,16)*C.oneTouch;if(s2<C.s2Min)continue;const sc=a.success*s2;if(!bc||sc>bc.sc)bc={sc,a,fz,T:T1+T2};}}
 if(bc)return {...bc.a,combo:{via:bc.a.r.id,runner:bc.fz.runner.id,F:bc.fz.F,kind:bc.fz.kind,T:bc.T,pat:true}};
 return null;}
export class Decision48{
 decide(m,p){
  if(m.combo48&&m.t>m.combo48.until)m.combo48=null;
  if(p.turn41&&m.t>=p.turn41.until-1e-9){p.face=p.turn41.face;p.turn41=null;p.turned41=true;}
  const t=p.team,b=m.ball,vis=18+.48*(p.vision??75);
  // dview: directional view. mates: range x1 in front (<a0), x side at 90deg, x back at 180deg; opponents within `sense` m are always known, farther ones only if not behind
  const DV=!!m.f48?.dview&&p.role!=='GK',DP=P.dview,fc=Math.hypot(p.vx,p.vy)>1.5?Math.atan2(p.vy,p.vx):(p.face??(t?Math.PI:0));
  const vf=a=>a<=DP.a0?1:a<=Math.PI/2?1-(1-DP.side)*(a-DP.a0)/(Math.PI/2-DP.a0):DP.side-(DP.side-DP.back)*(a-Math.PI/2)/(Math.PI/2);
  const seeM=e=>{if(!DV)return true;const dd=d(p,e);return dd<DP.near||dd<vis*vf(angDiff(fc,Math.atan2(e.y-p.y,e.x-p.x)));};
  const seeE=e=>{if(!DV)return true;return d(p,e)<=DP.sense||angDiff(fc,Math.atan2(e.y-p.y,e.x-p.x))<=DP.behind;};
  if(DV&&p.turnCtl!==p.controlAt){p.turnCtl=p.controlAt;p.turnN=0;}
  const hid=DV?m.p.filter(e=>e.team===t&&e!==p&&e.role!=='GK'&&d(p,e)<vis&&!seeM(e)):[];
  const es=m.p.filter(e=>e.team!==t&&d(p,e)<vis&&seeE(e)),mates=m.p.filter(e=>e.team===t&&e!==p&&d(p,e)<vis&&seeM(e)),all=m.p.filter(e=>e.team!==t),dir=t?-1:1,actions=[];
  let prk=0;const add=(a,s,v,c)=>{if(prk&&a.type==='pass')c+=prk;if(m.f48?.plong&&a.type==='pass'&&!a.loft&&a.length>=P.plong.from&&a.length<=P.plong.to)c+=P.plong.cost;const ls=loss(a.q,t)*(m.f48?.psafe&&a.type==='pass'?P.psafe.k:1);actions.push({...a,success:s,value:s*v-(1-s)*ls-c,cost0:c,sv:v,ls});};
  const KD=!!m.f48?.kdir;
  const CR=m.f48?.contact?P.decision.contact.radius:0;
  const pressure=Math.min(4,...es.map(e=>eta(e,p))),g={x:t?0:105,y:34},me=local(p,t),box=inOwnBox(p,t),ownThird=me.x<35,tempo=tempoOf(m,t);
  for(const r of mates){if(r.role==='GK'&&p.role==='GK')continue;prk=m.f48?.ppath?pathCost(p,r):0;const off=Math.max(52.5,local(b,t).x,all.map(e=>local(e,t).x).sort((a,b)=>b-a)[1]??105);
   if(local(r,t).x>off+.05)continue;
   const candidates=[0,.7,1.4,2.2].map(h=>predict(r,h));
   if(r.role!=='GK'){for(const h of [4,8,12])for(const dy of [-4,0,4])candidates.push(point(r.x+dir*h,r.y+dy));if(r.target)for(const h of [.5,1])candidates.push(point(r.x+(r.target.x-r.x)*h,r.y+(r.target.y-r.y)*h));}
   if(r.run40?.until>=m.t)candidates.push(r.run40.dest);
   for(const q of candidates)for(const hv of (KD&&p.face!=null&&d(b,q)<=P.execution.kdir.heelMaxLen&&angDiff(p.face,Math.atan2(q.y-p.y,q.x-p.x))>P.execution.kdir.heelAngle?[0,1]:[0])){const len=d(b,q);if(len<P.decision.passLen.min||len>P.decision.passLen.max)continue;const tau=hv?0:turnTime(p,q);
    const th=(KD&&p.face!=null)?angDiff(p.face,Math.atan2(q.y-p.y,q.x-p.x)):0,direct=KD&&!hv&&tau<=P.execution.turn.free,uq=local(q,t),crossish=me.x>75&&Math.abs(me.y-34)>16&&uq.x>88.5&&Math.abs(uq.y-34)<20.16;
    if(direct&&len>(th<=P.execution.kdir.frontAngle?P.execution.kdir.maxLen:P.execution.kdir.maxLen-(P.execution.kdir.maxLen-P.execution.kdir.sideMaxLen)*(Math.min(th,P.execution.kdir.sideAngle)-P.execution.kdir.frontAngle)/(P.execution.kdir.sideAngle-P.execution.kdir.frontAngle)))continue;
    const kLoftOK=!(direct&&th>P.execution.kdir.loftMaxAngle&&!crossish)&&!hv;
    if(m.f47?.oa?.[t]&&r.role!=='GK'){const kr=local(predict(r,tau),t).x,offp=Math.max(52.5,local(b,t).x,all.map(e=>local(predict(e,tau),t).x).sort((x,y)=>y-x)[1]??105);if(kr>offp+(m.f47.oaMargin??.2))continue;}
    const intoBox=r.role!=='GK'&&inOwnBox(q,t)?.004:0;
    const arrival=r.role==='GK'||local(q,t).x<12?3:len>18?10:7;const gp=groundPlan(len,arrival),speed=Math.min(26,gp.v0),travel=gp.t+tau;
    if(kLoftOK&&m.counter&&['ST','W'].includes(r.role)&&len>=20&&local(q,t).x>off+2&&local(q,t).x-local(b,t).x>=15&&d(r,q)>=4){
     const LL=loftLaunch(len),airSpeed=LL.hs,airTime=LL.T,land=q,onT=Math.exp(-.5*(kickSigma(m,p,len,true,b)*len/2.2)**2);
     const re=eta(r,land,.5),de=Math.min(...es.map(e=>eta(e,land)))+0;
     if(re<=airTime+tau+.25&&de>re+.1){const prob=sig((de-re)*3)*onT;add({type:'pass',q,r,speed:airSpeed,loft:true,lead:d(r,q),length:len,tau,heel:!!hv,th:direct?th:0},prob,state(land,t,es.map(e=>predict(e,airTime+tau)),mates.filter(e=>e!==r)),.002+airTime*.0006+.0008*tau);}
    }
    if(kLoftOK&&len>=25&&r.role!=='GK'&&!(m.counter&&['ST','W'].includes(r.role))){
     const LL=loftLaunch(len),airSpeed=LL.hs,airTime=LL.T,land=q,onT=Math.exp(-.5*(kickSigma(m,p,len,true,b)*len/2.2)**2);
     const re=eta(r,land,.5),de=Math.min(...es.map(e=>eta(e,land)));
     if(re<=airTime+tau+.25){const prob=sig((de-re)*3)*onT;add({type:'pass',q,r,speed:airSpeed,loft:true,lead:d(r,q),length:len,tau,heel:!!hv,th:direct?th:0},prob,state(land,t,es.map(e=>predict(e,airTime+tau)),mates.filter(e=>e!==r)),.002+airTime*.0006+.0008*tau+intoBox);}
    }
    if(r.run40?.until>=m.t&&d(q,r.run40.dest)<.2&&len>=15){
     const rt=eta(r,q,.5)+.12,slowSpeed=groundV0ForTime(len,rt),finish=3;
     if(rt<4&&slowSpeed<=26){const margin=Math.min(...es.map(e=>eta(e,q)))-rt-tau;
      const prob=(m.f48?.lane?lane48:lane42)(b,q,es.map(e=>predict(e,tau)),slowSpeed,CR)*sig((margin+.15)*3)*.88;
      add({type:'pass',q,r,speed:slowSpeed,lead:d(r,q),length:len,tau,heel:!!hv,th:direct?th:0},prob,state(q,t,es.map(e=>predict(e,Math.min(2,rt+tau))),mates.filter(e=>e!==r)),.001+rt*.0006+.0008*tau+intoBox);}
    }
    if(eta(r,q,.5)>travel+.2)continue;
    // receiver's own ability and current body disturbance (was fixed at skill 75 / no disturbance)
    const s=(m.f48?.lane?lane48:lane42)(b,q,es.map(e=>predict(e,tau)),speed,CR)*reception({...r,disturbance:r.disturbance??0},.5,arrival,0)*(.94+.05*(p.skill??75)/100)*(CR?1-P.decision.contact.loss*clamp((P.decision.contact.range-Math.min(P.decision.contact.range,...es.map(e=>d(predict(e,Math.min(1.5,travel)),q))))/P.decision.contact.range,0,1):1);
    add({type:'pass',q,r,speed,lead:d(r,q),length:len,tau,heel:!!hv,th:direct?th:0},s,state(q,t,es.map(e=>predict(e,Math.min(1.5,travel))),mates.filter(e=>e!==r)),.0007+travel*.0006+(!m.counter?.004*(1-s):0)+.0008*tau+intoBox);}}
  // the longer the ball is kept, the more keeping it costs (a real player does not dribble on indefinitely)
  const urgency=.002*Math.max(0,m.t-(p.controlAt??m.t)-3);
  // fastT: in the opponent third / box dribbling and holding cost more (quicker decisions, earlier shots)
  const FT=m.f48?.fastT?((me.x>=88.5&&Math.abs(me.y-34)<=20.16)?P.fastT.box:(me.x>70?P.fastT.third:0)):0;
  if(p.role!=='GK'){
   const vc=dribbleSpeed(p);
   // cinr: a carry that turns away from the current running direction costs time and gives the defenders time (inertia)
   const vv=Math.hypot(p.vx,p.vy),CI=P.decision.carryInertia,ine=(m.f48?.cinr&&vv>1.5)?(ang=>{let phi=Math.abs(Math.atan2(p.vy,p.vx)-Math.atan2(Math.sin(ang),dir*Math.cos(ang)));if(phi>Math.PI)phi=2*Math.PI-phi;return CI.k*(phi/Math.PI)**2*Math.min(1,vv/CI.v);}):(()=>0);
   for(const a of [0,.8,-.8,1.6,-1.6,3.14])for(const len of [3,7]){const q=point(p.x+dir*len*Math.cos(a),p.y+len*Math.sin(a)),dur=len/vc+.1,tau=turnTime(p,q)*.6;
    const s=sig((Math.min(4,...es.map(e=>eta(e,q)))-.25-.7*(dur+tau))*4);
    const edge=Math.min(q.y,68-q.y,q.x,105-q.x)<2.5?.004:0;add({type:'carry',q,duration:dur+tau},s,state(q,t,es.map(e=>predict(e,dur+tau)),mates.map(e=>predict(e,dur+tau))),.0015+FT+(box?.006:0)+(ownThird&&pressure<1.2?.003:0)+edge+urgency+ine(a));}
   const gd=d(p,g),angle=Math.abs(Math.atan2(37.66-p.y,Math.max(.1,Math.abs(g.x-p.x)))-Math.atan2(30.34-p.y,Math.max(.1,Math.abs(g.x-p.x))));
   const CN=m.f48?.corner?P.corner:null,cAims=CN?(()=>{const near=Math.min(5,...all.map(e=>Math.hypot(e.x-p.x,e.y-p.y))),long=Math.max(0,Math.min(1,(p.longShots??75)/100)),sk=(1+(.75-long)*1.6),sdL=Math.max(.3,gd*(CN.sd0+CN.sdG*gd+CN.sdP*Math.max(0,2-near))*sk),sdH=CN.hsd0+CN.hsdG*gd+CN.hsdP*Math.max(0,2-near),mg=Math.max(CN.mMin,Math.min(CN.mMax,CN.mMin+CN.mK*sdL)),yL=30.34+mg,yR=37.66-mg;return {sdL,sdH,list:[[yL,CN.low],[yR,CN.low],[yL,CN.high],[yR,CN.high],[34,CN.mid]]};})():null;
   const SDmp=m.f48?.mrange&&gd>14?Math.exp(-Math.log(1/P.mrange.val)*Math.min(1,(gd-14)/11))*((p.role==='W'||p.role==='CM')?P.mrange.wcm:1):1;
   if(gd<35)for(const aim of (cAims?cAims.list:[30.7,32.3,34,35.7,37.3].map(y=>[y,null]))){const y=aim[0],q=aim[1]==null?{x:g.x,y}:{x:g.x,y,h:aim[1]},k=all.find(e=>e.role==='GK'),tau=turnTime(p,q),s=shotValue(p,gd,angle,Math.log(Math.max(.001,lane42(b,q,es.filter(e=>e!==k).map(e=>predict(e,tau)),23)))/4,k?(m.f48?.gkaim?perpK(p,k,q):d(k,q)):5,pressure-tau)*(tau>.3?.8:1)*(m.f48?.aimsafe?pOnTarget(p,gd,y,es,(m.f48?.fin75?finAcc(p,gd):1)*(m.f48?.dacc?execErr(p,gd,isOO(p,g,all,m),es):1)):1)*SDmp*(cAims?(Phi((37.66-y)/cAims.sdL)-Phi((30.34-y)/cAims.sdL))*Phi((2.44-aim[1])/cAims.sdH)*(aim[1]>1.4?CN.hiBonus:1):1);const boxShot=gd<25&&Math.abs(p.y-34)<20.16;add({type:'shot',q,speed:shotSpeed43(p,gd),tau,xg:s},s,SHOT_GAIN+(boxShot?SECOND_BALL:0)/Math.max(s,.01),.002);}
   if(m.f48?.gkaim&&gd<P.gkaim.maxGd){const K=P.gkaim,k=all.find(e=>e.role==='GK');
    if(k){const gx=Math.abs(g.x-p.x),kx=Math.abs(k.x-p.x),kOut=Math.abs(g.x-k.x),inFront=kx>1.5&&kx<gx-.5&&(g.x-p.x)*(k.x-p.x)>0,rat=gx/Math.max(.1,kx);
     const addAim=(kd,y,h,sp,fac,eff,flat)=>{if(y<30.8||y>37.2)return;const q={x:g.x,y,h,kd},tau=turnTime(p,q),s=shotValue(p,gd,angle,flat?0:Math.log(Math.max(.001,lane42(b,q,es.filter(e=>e!==k).map(e=>predict(e,tau)),23)))/4,eff,pressure-tau)*(tau>.3?.8:1)*pOnTarget(p,gd,y,es,(m.f48?.fin75?finAcc(p,gd):1)*(kd==='leg'?K.legAcc:1)*(m.f48?.dacc?execErr(p,gd,isOO(p,g,all,m),es):1))*SDmp*fac;const boxShot=gd<25&&Math.abs(p.y-34)<20.16;add({type:'shot',q,speed:sp,tau,xg:s},s,SHOT_GAIN+(boxShot?SECOND_BALL:0)/Math.max(s,.01),.002);};
     if(inFront){const gxx=g.x-p.x,gyy=34-p.y,gll=Math.hypot(gxx,gyy)||1,oo1=m.f48?.gk1v1&&gll<=P.gk1v1.maxD&&!all.some(e=>{if(e.role==='GK')return false;const rx=e.x-p.x,ry=e.y-p.y,pr=(rx*gxx+ry*gyy)/gll,pp=Math.abs((-rx*gyy+ry*gxx)/gll);return pr>-1&&pr<gll&&pp<P.gk1v1.half;});const sp=shotSpeed43(p,gd),yk=(yy)=>p.y+(yy-p.y)*rat;
      if(oo1)addAim('leg',yk(k.y),K.legH,Math.min(sp,K.legSp),K.legF,K.eff);
      for(const sg of [-1,1]){addAim('flank',yk(k.y+sg*K.flOff),Math.min(2.2,K.flZ*rat),sp,1,K.eff);}
      const hf=K.faceZ*rat;if(hf<=2.3)addAim('face',yk(k.y),hf,sp,1,K.eff);
      if(kOut>=K.chipOut&&gd<=K.chipGd&&kx>=5){const hg=K.chipH,den=K.chipZ-hg*kx/gx;if(den>.3){const s2=Math.max(7,Math.min(20,Math.sqrt(4.905*kx*(gx-kx)/den)));addAim('chip',34,hg,s2,K.chipF,K.effChip,true);}}}}}
   if(ownThird&&(!m.f48?.clr3||P.clr3.roles.includes(p.role)))for(const yy of (m.f48?.clr3?[me.y<34?P.clr3.wide.L:P.clr3.wide.R]:[me.y<34?12:56,34])){const q=point(me.x+(m.f48?.clr3?P.clr3.dist:42),yy,t),tau=turnTime(p,q)*.5;add({type:'clear',q,speed:28,loft:true,tau},.9,state(q,t,es)*.5,.0008+.0008*tau);}
  }
  const hold=.5;add({type:'hold',q:{x:p.x,y:p.y},duration:hold},sig((pressure-hold)*5),state(p,t,es.map(e=>predict(e,hold)),mates),.001+FT+tempo*.0025+(p.holdTime??0)*.003+urgency);
  // crosses (wide final third -> box): real crosses connect far less often than an open-lane estimate says; re-score with CROSS_CAL
  if(me.x>75&&Math.abs(me.y-34)>16)for(const a of actions){if(a.type!=='pass'||!a.r)continue;const u=local(a.q,t);if(u.x>88.5&&Math.abs(u.y-34)<20.16){const s0=a.success,s1=s0*CROSS_CAL*(m.f48?.xcon?xcon48(m,p,a,t):1),v=(a.value+(1-s0)*loss(a.q,t))/Math.max(s0,1e-6);a.success=s1;a.value=s1*v-(1-s1)*loss(a.q,t);a.cross=true;}}
  if(KD)for(const a of actions){if(a.type!=='pass'||!a.heel)continue;const s0=a.success,s1=s0*Math.exp(-.5*(P.execution.heelSigma*a.length/2.2)**2),v=(a.value+(1-s0)*loss(a.q,t))/Math.max(s0,1e-6);a.success=s1;a.value=s1*v-(1-s1)*loss(a.q,t);}
  // xbox: first-touch contest for every pass that enters the box; route: value from the real origin->destination route table
  if(m.f48?.xbox||m.f48?.x3||m.f48?.xin||m.f48?.route||m.f48?.rrel)for(const a of actions){if(a.type!=='pass'||!a.r)continue;const u=local(a.q,t),ub=local(b,t);
   const inB=u.x>88.5&&Math.abs(u.y-34)<20.16,fromB=ub.x>88.5&&Math.abs(ub.y-34)<20.16;
   if(m.f48.x3&&!a.cross&&!inB&&u.x>70&&u.x>=ub.x+3){const s0=a.success,s1=s0*xcon48(m,p,a,t),v=(a.value+(1-s0)*loss(a.q,t))/Math.max(s0,1e-6);a.success=s1;a.value=s1*v-(1-s1)*loss(a.q,t);}
   if(m.f48.xbox&&!a.cross&&inB&&(!fromB||m.f48.xin)){const s0=a.success,s1=s0*xcon48(m,p,a,t),v=(a.value+(1-s0)*loss(a.q,t))/Math.max(s0,1e-6);a.success=s1;a.value=s1*v-(1-s1)*loss(a.q,t);}
   if(m.f48.rrel&&u.x>=70&&a.success>1e-6){const rt=ROUTES48.get(zone(b,t)+':'+zone(a.q,t)),dz=DEST48.get(zone(a.q,t));if(rt&&dz&&rt.attempts>=200){const f=(rt.future_xg_sum/rt.attempts)/(dz[1]/dz[0]),L=loss(a.q,t),c0=a.cost0??0,sv=a.success,v=(a.value+(1-sv)*L+c0)/sv;a.value=sv*v*f-(1-sv)*L-c0;}}
   if(m.f48.route&&u.x>=70){const rt=ROUTES48.get(zone(b,t)+':'+zone(a.q,t));if(rt&&rt.attempts>=200&&rt.completed>=50){const cr=rt.completed/rt.attempts,L=loss(a.q,t),Vr=(rt.future_xg_sum/rt.attempts+(1-cr)*L)/cr;a.value=a.success*Vr-(1-a.success)*L-(a.cost0??0);}}}
  if(m.shotN&&p.role!=='GK'){const n=m.shotN[p.id]??0,T=m.shotT[p.team]??0,ex=n-2-P.shotShare.k0*T;if(ex>0){const f=1/(1+P.shotShare.k*ex);for(const a of actions)if(a.type==='shot'&&a.value>0)a.value*=f;}}
  if(m.f48?.safe2&&p.role!=='GK'){const S=P.safe2,off2=all.filter(e=>e.role!=='GK').map(e=>local(e,t).x).sort((x,y)=>y-x)[1]??105,ub=local(b,t),pmR=S.pmRoles.includes(p.role);for(const a of actions){if(a.type!=='pass'||!a.q||!a.r||a.r.role==='GK')continue;const u=local(a.q,t),thru=a.lead>=4&&u.x-ub.x>=S.thruMin&&u.x>=off2-3&&u.x>=52.5,s0=a.success;let dv=s0>=S.thr?S.bonus*(s0-S.thr)/(1-S.thr):-S.pen*(S.thr-s0)/S.thr;
   if(!a.loft&&!thru&&!((p.role==='CB'||p.role==='FB')&&u.x<ub.x-3&&['CB','DLP','DM'].includes(a.r.role))){if(a.length>=S.mid[0]&&a.length<=S.mid[1])dv+=S.midBonus;else if(a.length>S.l2[0]&&a.length<=S.l2[1])dv-=S.l2Cost;else if(a.length>S.l2[1])dv-=S.l3Cost;}
   if(a.loft&&!thru&&!a.cross&&!(a.length>=S.loftMin&&Math.abs(a.q.y-p.y)>=S.switchDy)&&!(a.lead<4&&a.length<S.loftMin&&false))dv-=S.loftCost;
   if(thru&&!(pmR&&s0>=S.thruSure*.8))dv-=S.thruCost;a.value+=dv;}}
  if(m.f48?.edgepass){const EM=P.edgepass.m;for(const a of actions){if(a.type!=='pass'||!a.q||a.cross)continue;if(a.q.y<EM||a.q.y>68-EM)a.q={...a.q,y:Math.max(EM,Math.min(68-EM,a.q.y))};}}
  if(m.f48?.escape&&p.role!=='GK'){const E=P.escape,ub=local(b,t);let s=p.esc51;if(!s||s.last<m.t-2.5)s=p.esc51={t0:m.t,last:m.t,turns:0,ang:null,px:p.x,py:p.y,n:0};s.last=m.t;s.n++;
   {const dx=p.x-s.px,dy=p.y-s.py;if(Math.hypot(dx,dy)>.4){const an=Math.atan2(dy,dx);if(s.ang!=null){let dd=Math.abs(an-s.ang);if(dd>Math.PI)dd=2*Math.PI-dd;if(dd>E.turnAng)s.turns++;}s.ang=an;s.px=p.x;s.py=p.y;}}
   if((s.turns>=E.turns||m.t-s.t0>=E.dur&&s.turns>=1)&&ub.x<E.xMax){m.escN=(m.escN||0)+1;const grp=p.role==='CB'||p.role==='FB'?['GK','CB','DM','DLP']:['DM','DLP','CB','CM'].includes(p.role)?['DM','DLP','CB','GK']:['DM','DLP','CM','FB'];
    for(const a of actions){if(a.type==='carry'||a.type==='takeOn')a.value-=E.carryPen;else if(a.type==='pass'&&a.r){const u=local(a.q,t),ok=a.success>=E.safeS&&ub.x-u.x>=(a.r.role==='GK'?0:E.backMin)&&!(a.loft&&a.r.role!=='GK')&&all.every(e=>Math.hypot(e.x-a.q.x,e.y-a.q.y)>=E.free);if(ok){const ri=grp.indexOf(a.r.role);a.value+=E.bonus+(ri>=0?E.roleBonus*(4-ri)/4:0);}}}}}
  if(m.f48?.drib2&&p.role!=='GK'){const DR=P.drib2[p.attackRole==='WB'?'WB':p.role];if(DR!=null&&DR!==1)for(const a of actions)if(a.type==='carry')a.value=a.value>=0?a.value*DR:a.value/DR;}
  if(m.f48?.swr&&p.role!=='GK'&&!p.pm){const me=local(p,t),S=P.swr;for(const a of actions){if(a.type!=='pass'||!a.q)continue;const u=local(a.q,t);if(Math.abs(u.y-me.y)>S.dy&&!(u.x>88.5&&Math.abs(u.y-34)<20.16)&&a.success<S.sure)a.value=-9;}}
  if(m.f48?.shw){const W=P.decision.shotWeight[p.role]??1;if(W!==1)for(const a of actions)if(a.type==='shot'&&a.value>0)a.value*=W;}
  if(m.f48?.sc){const C0=P.decision.scC0,GKp=all.find(e=>e.role==='GK'&&e.team!==t);for(const a of actions){if(a.type!=='pass'||!a.q)continue;const u=local(a.q,t);if(u.x<75)continue;const gd=Math.hypot(g.x-a.q.x,g.y-a.q.y);if(gd>30)continue;
   const T=Math.min(1.5,a.length/Math.max(8,a.speed||12)+(a.tau??0)),pe=es.filter(e=>e!==GKp).map(e=>predict(e,T)),L=lane42(a.q,g,pe,23),s0=a.success,l=loss(a.q,t),V=(a.value+(1-s0)*l)/Math.max(s0,1e-6),V1=V*(C0+(1-C0)*Math.sqrt(Math.max(0,Math.min(1,L))));a.value=s0*V1-(1-s0)*l;}}
  if(m.f48?.fwv&&me.x<70){const V0=state(p,t,es,mates),K=P.decision.fwvK;for(const a of actions){if(a.type!=='pass')continue;const u=local(a.q,t);if(u.x<me.x+3)continue;const s0=a.success,l=loss(a.q,t),V=(a.value+(1-s0)*l)/Math.max(s0,1e-6);if(V<=V0)continue;const V1=V0+K*(V-V0);a.value=s0*V1-(1-s0)*l;}}
  // crea: creativity: risky passes (estimated success < thr) are tagged; the physical outcome (reception/intercept quality) gets +(creativity-75)/div via m.riskB48. Pass choice is NOT affected
  if(m.f48?.crea&&p.role!=='GK'){const CR2=P.crea,b=((p.creativity??P.attrBase)-P.attrBase)/CR2.div;if(b)for(const a of actions)if(a.type==='pass'&&a.success<CR2.thr)a.riskB=b;}
  // patn: patience (>base) penalises risky passes/carries under pressure (prefers safe options); low patience favours them
  if(m.f48?.patn&&p.role!=='GK'&&p.patience!=null){const PN=P.patn,w=(p.patience-P.attrBase)/50;if(w)for(const a of actions)if((a.type==='pass'||a.type==='carry')&&a.success<PN.thr)a.value-=w*PN.k*(PN.thr-a.success);}
  // gkb: a defender pressed by an opponent in the own half gets a bonus for the safe pass back to the keeper
  if(m.f48?.gkb&&['CB','FB','DLP','DM'].includes(p.role)&&me.x<P.decision.gkBack.maxX&&pressure<P.decision.gkBack.pressure){const GB=P.decision.gkBack,w=Math.max(0,Math.min(1,(GB.pressure-pressure)/GB.pressure));for(const a of actions)if(a.type==='pass'&&a.r?.role==='GK')a.value+=GB.bonus*w;}
  // rpref: preference for passing to a role (value of the pass scaled by the role weight; costs and losses are kept)
  if(m.f48?.rpref){for(const a of actions){if(a.type!=='pass'||!a.r)continue;const w=P.decision.recvWeight[a.r.role]??1;if(w===1)continue;const s0=a.success;if(s0<1e-6)continue;const l=loss(a.q,t),c0=a.cost0??0,V=(a.value+(1-s0)*l+c0)/s0;a.value=s0*V*w-(1-s0)*l-c0;}}
  if(m.f48?.set)applySettings(m,p,t,actions,loss,es,all);
  // nav: what the receiver can do after the reception ranks above whether the ball can be delivered.
  // pass value is scaled by readiness = f(time before the nearest opponent arrives - time to turn towards goal), heading = running direction (or towards the passer when standing)
  if(m.f48?.nav){const N=P.decision.nav;for(const a of actions){if(a.type!=='pass'||!a.r||!a.q)continue;const r=a.r,s0=a.success;if(s0<1e-6)continue;
   const trav=Math.min(2.5,a.length/Math.max(8,(a.speed||12)*.7)+(a.tau??0)),pe=es.map(e=>predict(e,trav)),pt=Math.min(4,...pe.map(e=>eta(e,a.q,.9)));
   const hd=d(r,a.q)>1.5?Math.atan2(a.q.y-r.y,a.q.x-r.x):Math.atan2(b.y-r.y,b.x-r.x),th=angDiff(hd,Math.atan2(g.y-a.q.y,g.x-a.q.x)),tg=P.execution.turn.base*Math.pow(th/Math.PI,P.execution.turn.exp)*P.execution.turn.refAgility/(r.agility||75);
   const f=N.floor+(1-N.floor)*sig((pt-tg-N.shift)*N.k),l=loss(a.q,t),c0=a.cost0??0,V=(a.value+(1-s0)*l+c0)/s0,V1=V*(1-N.weight+N.weight*f);a.value=s0*V1-(1-s0)*l-c0;}}
  if((m.f48?.combo||m.f48?.pat)&&m.combo48&&m.combo48.via===p.id&&m.combo48.team===t&&m.t<m.combo48.until)for(const a of actions)if(a.type==='pass'&&a.r&&a.r.id===m.combo48.runner){{const pt=m.combo48.pat;a.value+=P.decision.combo.bonus+(pt&&a.success>=P.pat.force?1:0);if(!pt)a.tau=0;}}
  // gpf: no pass whose target is the goal mouth (the ball would roll into a net), no pass to a keeper standing on his goal line (back pass slipping in)
  if(m.f48?.gpf){for(let i=actions.length-1;i>=0;i--){const a=actions[i];if(a.type!=='pass'||!a.q)continue;if((Math.abs(a.q.y-34)<4.7&&(a.q.x<2.5||a.q.x>102.5))||(a.r?.role==='GK'&&local(a.q,t).x<4.5))actions.splice(i,1);}}
  if(DV&&(p.turnN??0)>0)for(const a of actions){if(a.type!=='pass'||!(a.success>1e-6))continue;const w=1+DP.pref*p.turnN,s0=a.success,l=loss(a.q,t),c0=a.cost0??0,V=(a.value+(1-s0)*l+c0)/s0;a.value=s0*(V>=0?V*w:V/w)-(1-s0)*l-c0;}
  // tmlane: a team-mate standing on the pass line (not the receiver) takes the ball first -> success drops
  if(m.f48?.tmlane)for(const a of actions){if(a.type!=='pass'||!a.q||a.loft||!(a.sv!==undefined))continue;const vx=a.q.x-b.x,vy=a.q.y-b.y,L2=vx*vx+vy*vy||1;let f=1;
   for(const e of m.p){if(e.team!==t||e===p||e===a.r||e.role==='GK'||e.air)continue;const u=((e.x-b.x)*vx+(e.y-b.y)*vy)/L2;if(u<.1||u>1)continue;const dd=Math.hypot(e.x-(b.x+u*vx),e.y-(b.y+u*vy));if(dd<P.tml.r)f=Math.min(f,P.tml.f+(1-P.tml.f)*dd/P.tml.r);}
   if(f<1){a.success*=f;a.value=a.success*a.sv-(1-a.success)*a.ls-a.cost0;}}
  actions.sort((a,b)=>b.value-a.value);if(m.debug41)m.lastActions41=actions;let best=actions.filter(a=>a.type!=='clear')[0];if(!best)return;
  // dview: nothing playable in view and teammates out of view -> turn the body towards the most open one (each turn raises the pass preference)
  if(DV&&hid.length&&(p.turnN??0)<DP.maxTurn&&pressure>DP.minPressure&&!actions.some(a=>(a.type==='pass'||a.type==='shot')&&a.success>=DP.okSucc&&a.value>0)){
   const tg=hid.map(e=>({e,o:Math.min(9,...es.map(z=>d(z,e)))})).sort((x,y)=>y.o-x.o)[0].e,tt=turnTime(p,tg)*(m.f48?.reflex?P.reflex.turn:1)+.05;
   p.turn41={until:m.t+tt,face:Math.atan2(tg.y-p.y,tg.x-p.x)};p.turned41=false;p.target={x:p.x,y:p.y,task:'turn'};m.next=m.t+tt;p.turnN=(p.turnN??0)+1;
   m.audit35.push({t:m.t,id:p.id,type:'turn',value:0,success:1,for:'look',tau:tt});return;}
  // sprint: with nobody in front (keeper excluded) the ball holder runs at top speed towards goal, unless a shot is the best action
  if(m.f48?.sprint&&p.role!=='GK'&&best.type!=='shot'&&best.type!=='clear'&&!(m.f48?.drib2&&['CB','FB'].includes(p.role)&&me.x<P.drib2.sprintFrom)){const SP=P.sprint,gx=g.x-p.x,gy=g.y-p.y,gl=Math.hypot(gx,gy)||1,G1=!!m.f48?.gk1,L=Math.min(SP.len,gl-(G1?P.gk1.stop:SP.stop));
   const chased=G1&&gl<P.gk1.pressD&&es.some(e=>e.role!=='GK'&&Math.hypot(e.x-p.x,e.y-p.y)<P.gk1.chase&&((e.x-p.x)*gx+(e.y-p.y)*gy)/gl<P.gk1.chase);
   if(G1&&((L<=P.gk1.minL&&gl<P.gk1.stop+P.gk1.minL+1&&gl>P.gk1.stop-3)||chased)){const sh=m.f48?.gkaim?(s=>s&&s.value>0?s:undefined)(bestShot(actions)):actions.find(a=>a.type==='shot'&&a.value>0);if(sh&&!es.some(e=>{if(e.role==='GK')return false;const rx=e.x-p.x,ry=e.y-p.y,pr=rx*gx/gl+ry*gy/gl,pp=Math.abs(-rx*gy/gl+ry*gx/gl);return pr>-1&&pr<gl&&pp<P.gk1.half;})){best=sh;m.gk1Stat=(m.gk1Stat??0)+1;}}
   else if(L>(G1?P.gk1.minL:5)){const ux=gx/gl,uy=gy/gl,q=point(p.x+ux*L,p.y+uy*L),vt=p.vmax43??7.2;let free=true;for(const e of es){if(e.role==='GK')continue;const rx=e.x-p.x,ry=e.y-p.y,pr=rx*ux+ry*uy,pp=Math.abs(-rx*uy+ry*ux);if(pr>-2&&pr<L+SP.margin&&pp<SP.half){free=false;break;}if(eta(e,q)<L/(vt*.9)*SP.etaK+SP.etaPlus){free=false;break;}}
    if(free)best={type:'carry',q,duration:L/(vt*.9),success:1,value:best.value,sprint:true};}}
  // run: free ground in front -> carry at full speed; an opponent closing in -> pass or shoot instead of slowing the carry
  if(m.f48?.drive&&p.role!=='GK'&&(best.type==='carry'||best.type==='hold')&&!best.sprint){const RN=P.drive,gx=g.x-p.x,gy=g.y-p.y,gl=Math.hypot(gx,gy)||1,ux=gx/gl,uy=gy/gl,L=Math.min(RN.len,gl-RN.stop),vt=p.vmax43??7.2;
   if(L>4){const q=point(p.x+ux*L,p.y+uy*L);let free=true,close=false;for(const e of es){if(e.role==='GK')continue;const rx=e.x-p.x,ry=e.y-p.y,pr=rx*ux+ry*uy,pp=Math.abs(-rx*uy+ry*ux);if(pr>-1&&pr<L+RN.margin&&pp<RN.half){free=false;}if(eta(e,q)<L/(vt*.9)*RN.etaK){free=false;}if(Math.hypot(rx,ry)<RN.near)close=true;}
    if(free)best={type:'carry',q,duration:L/(vt*.9),success:1,value:best.value,sprint:true};
    else if(close){const ps=actions.filter(a=>a.type==='pass'&&a.success>=RN.passMin).sort((a,b)=>b.value-a.value)[0],sh=m.f48?.gkaim?bestShot(actions):actions.find(a=>a.type==='shot');if(sh&&sh.value>0&&(!ps||sh.value>ps.value))best=sh;else if(ps)best=ps;}}}
  if(m.f48?.pat&&!(m.combo48&&m.combo48.via===p.id)){const cp=patPlan(m,p,t,actions,best,es,mates,dir);if(cp)best=cp;}else if(m.f48?.combo){const cp=comboPlan(m,p,t,actions,best,es,mates,g,dir);if(cp)best=cp;}
  if(m.f48?.fpl&&p.role!=='GK'){const fo=finPlan(m,p,t,actions,best,es,turnTime);if(fo)best=fo;}
  // plan: a run in the opponent final third carries its next play with it (cross / cut-back / shot); creativity, vision and judgment raise the chance to choose otherwise
  if(m.f48?.plan&&best&&p.role!=='GK'&&['W','ST','AM'].includes(p.role)&&!['ap','treq','dw','wp'].includes(p.roleId)){const PL=P.plan,pl=p.plan51,valid=pl&&pl.ctl===p.controlAt&&m.t<pl.until&&m.t>pl.t0+.05;
   if(valid&&best.type!=='shot'){let ch=null;const ab=(((p.creativity??75)-75)+((p.vision??75)-75)+((p.judgment??75)-75));
    if(pl.kind==='shot'){const gd=d(p,g);if(gd<=PL.shotD&&gd>=6&&Math.abs(p.y-34)<=PL.shotY){const fy=p.y>34?30.9:37.1,q={x:g.x,y:fy,...(m.f48?.corner?{h:P.corner.low}:{})};ch={type:'shot',q,speed:shotSpeed43(p,gd)*.95,tau:turnTime(p,q),xg:.05,success:.05,value:1,plan:1};}}
    else{const cs=actions.filter(a=>a.type==='pass'&&a.r&&a.r.role!=='GK'&&a.success>=PL.minS);
     const pool=pl.kind==='cross'?cs.filter(a=>a.cross||(()=>{const u=local(a.q,t);return u.x>88.5&&Math.abs(u.y-34)<12;})()):cs.filter(a=>{const u=local(a.q,t);return u.x>=80&&u.x<me.x-1&&Math.abs(u.y-34)<14;});
     ch=pool.sort((a,x)=>x.success-a.success)[0]??null;if(ch)ch={...ch,plan:1};}
    // the plan has been read (no playable cross/cut-back, or a defender is on him): a good player cancels it; a macro player carries on
    const read=!ch||(ch.type==='shot'?pressure<.5:ch.success<PL.readS);
    if(ch&&m.random()<clamp(PL.alt+PL.altK*ab+(read?PL.readK*Math.max(0,ab)/50:0),0,PL.altMax))ch=null;
    p.plan51=null;if(ch){best=ch;m.planN=(m.planN??0)+1;}}
   else if(best.type==='carry'&&!best.touchMove&&me.x>=PL.xMin&&!valid){const wide=Math.abs(me.y-34)>PL.wideY;let kind='shot';
    if(p.role==='W'&&wide&&!['iw','ifwd'].includes(p.roleId)){const cbN=all.filter(e=>e.role==='CB').length,cbIn=all.filter(e=>e.role==='CB'&&local(e,t).x>88.5&&Math.abs(local(e,t).y-34)<20.16).length;kind=cbIn>=Math.max(1,cbN)?'cutback':'cross';}
    p.plan51={kind,ctl:p.controlAt,t0:m.t,until:m.t+PL.dur};m.planSet=(m.planSet??0)+1;}}

  // defensive safety rule: in the own box, or the own third under pressure, clear when there is no safe pass
  if(p.role!=='GK'&&(box&&pressure<1.6||(ownThird&&pressure<.8))){
   const safe=actions.some(a=>a.type==='pass'&&a.success>=(m.f48?.clr?(box?P.decision.clearThreshold.box:P.decision.clearThreshold.third):(box?P.decision.clearThreshold.boxOld:P.decision.clearThreshold.thirdOld))&&(a.r?.role==='GK'||local(a.q,t).x>=me.x-6)&&!(a.r?.role!=='GK'&&inOwnBox(a.q,t)));
   const calm=pressure>=(box?2.6:1.8);
   if(!safe&&!calm&&best.type!=='shot'){best=actions.find(a=>a.type==='clear')??best;}
  }
  if(m.f48?.clr2&&p.role!=='GK'&&(box||ownThird)&&best.type!=='shot'){const C2=P.clr2,pr=box?C2.box:C2.third,thr=box?P.decision.clearThreshold.box:P.decision.clearThreshold.third;
   const safeP=actions.filter(a=>a.type==='pass'&&a.success>=thr&&(a.r?.role==='GK'||local(a.q,t).x>=me.x-6)&&!(a.r?.role!=='GK'&&inOwnBox(a.q,t))).sort((x,y)=>y.value-x.value)[0];
   const clr=actions.find(a=>a.type==='clear');
   if(pressure<pr&&best.type==='hold')best=safeP??clr??best;
   else if(best.type==='pass'&&best.r?.role!=='GK'&&(box?(pressure<C2.hiPress&&best.success<C2.hiThr):(['CB','FB'].includes(p.role)&&pressure<C2.hiPress3&&best.success<C2.hiThr3)))best=(safeP&&safeP.success>=(box?C2.hiThr:C2.hiThr3)?safeP:clr)??best;
   if(best.type==='clear'&&pressure<C2.touchPress&&['CB','FB'].includes(p.role))best={...best,q:point(Math.min(me.x+C2.touchX,58),me.y<34?2.5:65.5,t)};}
  if(m.f48?.safe3&&p.role!=='GK'&&ownThird&&best.type!=='shot'&&best.type!=='clear'){const S3=P.safe3,risky=(best.type==='pass'&&best.success<S3.thr)||((best.type==='carry'||best.type==='hold')&&pressure<S3.carryPress);
   if(risky){const sp=actions.filter(a=>a.type==='pass'&&a.success>=S3.thr&&(a.r?.role==='GK'||local(a.q,t).x>=me.x-6)&&!(a.r?.role!=='GK'&&inOwnBox(a.q,t))).sort((x,y)=>y.value-x.value)[0];
    const clr=actions.find(a=>a.type==='clear');if(sp)best=sp;else if(clr&&pressure<S3.pass)best=clr;}}
  if(m.f48?.lane0&&p.role!=='GK'&&best.type==='pass'&&!best.loft){const L0=P.lane0,segD=(a2,b2,o)=>{const dx=b2.x-a2.x,dy=b2.y-a2.y,L2=dx*dx+dy*dy||1,u=Math.max(0,Math.min(1,((o.x-a2.x)*dx+(o.y-a2.y)*dy)/L2));return Math.hypot(a2.x+dx*u-o.x,a2.y+dy*u-o.y);};
   const bad=a=>{if(a.type!=='pass'||a.loft||!a.q)return false;let mn=99;for(const e of es)mn=Math.min(mn,segD(p,a.q,e));if(mn>=L0.R)return false;return me.x<L0.defX?true:a.success<L0.attSucc;};
   if(bad(best)){const ok=actions.filter(a=>!bad(a)&&a.type!=='hold'&&(a.type!=='pass'||a.r?.role==='GK'||inOwnBox(a.q,t)===false)).sort((x,y)=>y.value-x.value)[0],clr=actions.find(a=>a.type==='clear');
    if(me.x<L0.defX&&(!ok||ok.type==='carry'&&pressure<1.2)&&clr&&ownThird)best=clr;else if(ok)best=ok;else if(clr)best=clr;}}
  if(m.f48?.dbgc&&p.role!=='GK'&&ownThird){const R=(m.dbgClr??={});const k=(box?'box':'third')+(pressure<.8?'_p<.8':pressure<1.6?'_p<1.6':'_calm')+':'+best.type+(best.type==='pass'?(best.loft?'(loft)':local(best.q,t).x>me.x+8?'(fwd)':'(short)'):'');R[k]=(R[k]||0)+1;}
  // otp: one-touch decision right after a pass is received. The closer the opponents, the likelier a first-time pass to a free team-mate (or a through ball to a runner when facing forward); no good option -> control the ball and decide as usual
  if(m.f48?.otp&&p.otTry===p.controlAt&&p.controlAt!=null){p.otTry=null;const O=P.otp,fc2=p.face??(t?Math.PI:0),cb=m.combo48&&m.combo48.via===p.id&&m.combo48.team===t&&m.t<m.combo48.until,cmr=a=>cb&&a.r.id===m.combo48.runner;
   const ok=actions.filter(a=>a.type==='pass'&&a.r&&a.r.role!=='GK'&&!a.loft&&a.q&&a.success>1e-6).map(a=>{const th=angDiff(fc2,Math.atan2(a.q.y-p.y,a.q.x-p.x)),fwd=local(a.q,t).x-me.x,run=Math.hypot(a.r.vx||0,a.r.vy||0)>2.5,thr=fwd>O.fwd&&run&&th<=O.faceA;
    const s=a.success*(thr?1:Math.max(.5,1-.25*th/Math.PI));return {a,s,thr,th};}).filter(o=>cmr(o.a)?o.a.success>=P.pat.force:o.thr?o.a.success>=O.sThr:o.a.success>=O.sSafe&&o.th<=O.maxA&&(local(o.a.q,t).x-me.x>=O.backMax||pressure<O.backP)).sort((x,y)=>(y.a.value+(cmr(y.a)?1:0)+(y.thr?O.thrBonus:0)+(y.s-y.a.success)*.02)-(x.a.value+(cmr(x.a)?1:0)+(x.thr?O.thrBonus:0)+(x.s-x.a.success)*.02));
   if(ok.length){best={...ok[0].a,tau:0};m.otStat??={n:0,thr:0};m.otStat.n++;if(ok[0].thr)m.otStat.thr++;if(cb){const S=m.comboStat48??={plan:0,gago:0,third:0,done:0,via:0};S.via++;if(best.r?.id===m.combo48.runner){S.done++;S['pat_'+m.combo48.kind]=(S['pat_'+m.combo48.kind]||0)+1;}m.combo48=null;}p.otNow=true;p.turned41=false;p.holdTime=0;p.face=Math.atan2(best.q.y-p.y,best.q.x-p.x);m.audit35.push({t:m.t,id:p.id,type:'pass',value:best.value,success:best.success,otp:true});m.kick(p,best.q,best.speed,best.type,best.r,false);p.otNow=false;return;}
   m.next=Math.max(m.t+.02,p.controlAt+(p.ctrlWait51??.4));return;}
  // box3: inside the opponent box the holder must shoot or pass within P.box3.limit seconds
  if(m.f48?.box3&&p.role!=='GK'){
   if(me.x>=88.5&&Math.abs(me.y-34)<=20.16){
    if(!p.box3||p.box3.c!==p.controlAt)p.box3={c:p.controlAt,t0:(p.controlAt!=null&&m.t-p.controlAt<1)?p.controlAt:m.t};
    const B3=P.box3,el=m.t-p.box3.t0;
    if((best.type==='carry'||best.type==='hold')&&el+(best.duration??0)>B3.limit){
     const c=actions.filter(a=>a.type==='shot'||(a.type==='pass'&&a.r&&a.r.role!=='GK'&&a.success>=B3.passMin)).sort((x,y)=>y.value-x.value)[0]??actions.filter(a=>a.type==='shot').sort((x,y)=>y.value-x.value)[0];
     if(c){best=c;m.box3Stat=(m.box3Stat??0)+1;}}
   }else p.box3=null;}
  // body orientation: turning takes time before the ball can be played that way
  const tau=(best.tau??0)*(m.f48?.reflex?P.reflex.turn:1);
  if((best.type==='pass'||best.type==='shot'||best.type==='clear')&&tau>P.execution.turn.free&&!p.turned41){
   p.turn41={until:m.t+tau,face:Math.atan2(best.q.y-p.y,best.q.x-p.x)};p.target={x:p.x,y:p.y,task:'turn'};m.next=m.t+tau;
   m.audit35.push({t:m.t,id:p.id,type:'turn',value:best.value,success:best.success,for:best.type,tau});return;}
  p.turned41=false;
  p.holdTime=best.type==='hold'?(p.holdTime??0)+hold:0;
  if(m.f48?.crea)m.riskB48=best.type==='pass'&&best.riskB?{team:p.team,b:best.riskB,t:m.t}:null;
  m.audit35.push({t:m.t,id:p.id,type:best.type,value:best.value,success:best.success,lead:best.lead,length:best.length});
  if(best.duration){p.target={...best.q,task:best.type,...(best.sprint?{speedCap:p.vmax43??7.2}:{})};m.next=m.t+best.duration;}
  else{if(m.f48?.combo||m.f48?.pat){const S=m.comboStat48??={plan:0,gago:0,third:0,done:0,via:0};if(best.combo){const c=best.combo,run=m.p.find(z=>z.id===c.runner);m.combo48={team:t,via:c.via,runner:c.runner,F:c.F,kind:c.kind,pat:c.pat,until:m.t+c.T+(c.pat?P.pat.window:P.decision.combo.window)};S.plan++;S[c.kind]=(S[c.kind]||0)+1;if(c.pat)S['pat_'+c.kind]=(S['pat_'+c.kind]||0);if(run)run.target={...c.F,task:'combo',speedCap:7.2};}
    else if(m.combo48&&m.combo48.via===p.id&&best.type==='pass'){S.via++;if(best.r?.id===m.combo48.runner){S.done++;if(m.combo48.pat)S['pat_'+m.combo48.kind]=(S['pat_'+m.combo48.kind]||0)+1;}m.combo48=null;}}
   if(m.f48?.fpl&&best.fin==='lay'&&best.type==='pass'){const br=behindRun(m,p);if(br){p.fplRun={q:br.q,until:m.t+3};m.finStat.behindRun=(m.finStat.behindRun||0)+1;}}
   if(KD)p.kmode48=best.heel?'heel':(best.th>.5?best.th:null);p.face=Math.atan2(best.q.y-p.y,best.q.x-p.x);m.kick(p,best.q,best.speed,best.type,best.r,!!best.loft);p.kmode48=null;}
 }
}
