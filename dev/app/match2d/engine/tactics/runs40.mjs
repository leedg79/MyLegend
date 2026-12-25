import {local,point,d,eta,clamp,lane,state} from '../core/common35.mjs';
export function runs40(m,o,own,es,off){
 const t=o.team,b=local(o,t),line=Math.max(52.5,b.x,off);
 for(const p of own)if(p.run40&&(p.run40.until<m.t||p.run40.team!==t))p.run40=null;
 if(o.role==='GK')return;
 let candidates=[];
 for(const p of own){if(p===o||p.air||p.slideState||m.t<(p.recoverUntil??0))continue;const u=local(p,t);
 if(u.x>line+.05)continue;
 const overlap=p.role==='FB'&&['W','CM','AM'].includes(o.role)&&Math.abs(b.y-34)>17&&Math.abs(u.y-b.y)<14&&u.x<=b.x+3&&u.x>b.x-22&&b.x<86;
 const front=['ST','W'].includes(p.role)&&u.x>b.x-4&&u.x>line-19&&line<96&&b.x<line-3;
 if(!overlap&&!front)continue;
 for(const dy of overlap?[0]:[-5,0,5]){
 const dest=point(overlap?Math.min(100,b.x+12):Math.min(102,line+7),overlap?clamp(u.y,3,65):u.y+dy,t);
 const travel=eta(p,dest,.5),len=d(o,dest);if(travel>4.2||len<12||len>55)continue;
 const rival=Math.min(...es.map(e=>eta(e,dest)));if(rival<travel-.3)continue;
 const value=state(dest,t,es)*Math.max(.1,lane(o,dest,es,18))+.004*Math.min(2,rival-travel);
 candidates.push({p,dest,kind:overlap?'overlap':'penetrate',value,travel});
 }}
 candidates.sort((a,b)=>b.value-a.value);const best=candidates[0];if(!best)return;
 const {p,dest,kind}=best,u=local(p,t),v=local(dest,t);
 const q=point(Math.min(v.x,line-.35),v.y,t);
 if(d(p,q)<.6&&kind!=='overlap')return;
 const prior=p.run40;m.runSerial40??=0;p.run40={id:prior?.kind===kind?prior.id:++m.runSerial40,kind,team:t,dest,until:m.t+1.1};
 p.target={...q,task:kind,speedCap:7.2};
}
