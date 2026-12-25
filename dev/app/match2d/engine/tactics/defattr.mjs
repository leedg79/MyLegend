// Defensive attributes (all 75-centred; players without the fields are unchanged). Flags: dpress, dmark, dpos (dint lives in physics candidates via core/attr.mjs dq).
import {P} from '../config.mjs';
import {aRef,dg,dgp,dgm,calState} from '../core/attr.mjs';
const cl=(v,a,b)=>Math.max(a,Math.min(b,v));
const SKIP=['press','mark','receive','claim','looseRecover','restart','turn','cover'];
export function leadAttr(m){const F=m.f48;if(!F.lead)return;const L=P.lead,o=m.owner;for(const p of m.p){p.leadB=0;p.leadD=0;}
 for(const q of m.p){if(q.leadership==null||q.role==='GK')continue;const w=(q.leadership-P.attrBase)/50;if(w<=0)continue;for(const p of m.p){if(p===q||p.team!==q.team||p.role==='GK')continue;if(Math.hypot(p.x-q.x,p.y-q.y)<=L.r){p.leadB=Math.max(p.leadB,w*L.fat);if(o&&o.team!==p.team)p.leadD=Math.max(p.leadD,w*L.def);}}}}
export function defAttr(m){
 const F=m.f48;if(m.restart)return;
 const o=m.owner,S=(m.dstat??={press:[0,0],mark:[0,0],pos:[0,0]});
 for(const p of m.p){
  if(p.role==='GK'||p.air||p.slideState||!p.target)continue;
  const t=p.target;
  if(F.dpress&&t.task==='press'&&p.pressing!=null){
   const f=cl(1+dg(p.pressing+(p.leadD??0)-aRef(o,'press'))/P.attrBase*P.dpress.cap,.7,1);if(f<1)t.speedCap=(t.speedCap??7.2)*f;if(p.team===0){S.press[0]++;S.press[1]+=f;}}
  if(F.dmark&&t.task==='mark'&&p.marking!=null){
   let e=null,bd=14;for(const z of m.p){if(z.team===p.team||z===o||z.role==='GK')continue;const dd=Math.hypot(z.x-t.x,z.y-t.y);if(dd<bd){bd=dd;e=z;}}
   if(e){const lag=cl(dgm(aRef(e,'mark')-p.marking-(p.leadD??0))/100*P.dmark.lag*4,-P.dmark.lead,P.dmark.lag);t.x=cl(t.x-e.vx*lag,.5,104.5);t.y=cl(t.y-e.vy*lag,.5,67.5);if(p.team===0){S.mark[0]++;S.mark[1]+=lag;}}}
  if(F.dpos&&o&&o.team!==p.team&&p.positioning!=null&&!SKIP.includes(t.task)){
   const oo=m.p.filter(z=>z.team!==p.team&&z.role!=='GK'&&z.a32),ref=calState.dabs?P.dabs.ref:(oo.length?oo.reduce((a,z)=>a+z.offBall,0)/oo.length:P.attrBase),dev=cl(dgp(p.positioning+(p.leadD??0)-ref)/25,-P.dpos.lowK,2);
   if(dev<0){const a=Math.abs(dev)*P.dpos.amp,ph=(Math.floor(m.t/2)*2.399+(+String(p.id).split('-')[1]||0)*1.7);t.x=cl(t.x+a*Math.cos(ph),.5,104.5);t.y=cl(t.y+a*Math.sin(ph),.5,67.5);}
   else if(dev>0){const gx=p.team?105:0,b=m.ball,k=cl((t.x-b.x)/(gx-b.x||1),0,1),ly=b.y+(34-b.y)*k;t.y=cl(t.y+(ly-t.y)*dev*P.dpos.pull,.5,67.5);}}
 }
}
