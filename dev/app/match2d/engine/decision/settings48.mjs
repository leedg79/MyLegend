// Decision channel of the tactical settings (flag `set`). Scales action values by the per-player setting values (core/settings.mjs).
// Neutral sliders -> s=0 for every key -> returns before touching any action (checksum unchanged).
import {P} from '../config.mjs';
import {sOf} from '../core/settings.mjs';
import {local} from '../core/common35.mjs';
const KEYS=['shot','carry','takeOn','cross','crossHeight','crossTiming','passLength','forward','passRisk','spacePass','switch','side','halfspace','behind'];
export function applySettings(m,p,t,actions,loss,es,all){
 const rm=m.f48?.roles?P.settings.roleMul[p.attackRole??p.role]:null;const s={};let any=!!rm;for(const k of KEYS){const v=sOf(m,p,k);s[k]=v;if(v)any=true;}if(!any)return;
 const G=P.settings.gain,Q=P.settings.q,me=local(p,t);let lineX=null;
 for(const a of actions){const s0=a.success;if(!(s0>1e-6)||!a.q)continue;let w=1,lm=1;const u=local(a.q,t);
  if(a.type==='shot'){w*=1+G.shot*s.shot;if(rm?.shot)w*=rm.shot;}
  else if(a.type==='carry'){w*=1+G.carry*s.carry;if(rm?.carry)w*=rm.carry;if(s.takeOn&&es.some(e=>Math.hypot(e.x-p.x,e.y-p.y)<Q.takeOnDist))w*=1+G.takeOn*s.takeOn;}
  else if(a.type==='pass'&&a.r){
   const isCross=me.x>75&&Math.abs(me.y-34)>16&&u.x>88.5&&Math.abs(u.y-34)<20.16;
   if(rm){if(isCross&&rm.cross)w*=rm.cross;const fwU=(u.x-me.x)*120/105;if(fwU>5&&rm.fwd)w*=rm.fwd;else if(fwU<-5&&rm.back)w*=rm.back;if(a.length*120/105>=28&&rm.long)w*=rm.long;}
   if(isCross){w*=1+G.cross*s.cross;w*=1+(a.loft?1:-1)*G.crossHeight*s.crossHeight;w*=1+(me.x<Q.earlyX?1:-1)*G.crossTiming*s.crossTiming;}
   if(a.length>=Q.longLen)w*=1+G.passLength*s.passLength;else if(a.length<Q.shortLen)w*=1-G.passLength*s.passLength;
   if(u.x>me.x+3)w*=1+G.forward*s.forward;else if(u.x<me.x-3)w*=1-G.forward*s.forward;
   lm=1-G.passRisk*s.passRisk;
   if((a.lead??0)>Q.spaceLead)w*=1+G.spacePass*s.spacePass;
   if(Math.abs(u.y-me.y)>Q.switchDy)w*=1+G.switch*s.switch;
   const dy=Math.abs(u.y-34);if(dy>Q.laneWide&&u.x>50)w*=1+G.side*s.side;else if(dy>Q.laneHalf&&dy<=Q.laneWide&&u.x>50)w*=1+G.halfspace*s.halfspace;
   if(s.behind){if(lineX==null)lineX=Math.max(0,...all.filter(e=>e.role!=='GK').map(e=>local(e,t).x));if(u.x>=lineX-1&&u.x>me.x+4)w*=1+G.behind*s.behind;}}
  else continue;
  if(w===1&&lm===1)continue;
  const l=loss(a.q,t),c0=a.cost0??0,V=(a.value+(1-s0)*l+c0)/s0;a.value=s0*(V>=0?V*w:V/w)-(1-s0)*l*lm-c0;}}
