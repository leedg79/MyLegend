// Directional progression is separate from a mutually agreed status.
// Numeric gates are tuning defaults, not a quiz or automatic consent.
import {DAY,remember} from './memory.mjs?v=30';
import {edgeKey} from './psychology.mjs?v=30';
export const ROUTE_RULES={friend:{days:3,affinity:30,trust:30},close_friend:{days:12,affinity:65,trust:60},interest:{days:3,affinity:35,trust:30,attraction:8},explore:{days:5,affinity:45,trust:40,attraction:12},flirt:{days:8,affinity:50,trust:45,attraction:20},confirm:{days:12,affinity:60,trust:50,attraction:30}};
const order=['acquaintance','friend','close_friend'];
const romance=['interest','explore','flirt','confirm'];
const pairKey=(a,b)=>[a,b].sort().join('|');
export function pairState(q,a,b,rel){
 const k=pairKey(a,b);const family=['parent','child'].includes(rel.type),spouse=rel.type==='spouse';
 return q.pairs[k]??={status:spouse?'married':family?'family':rel.type==='close_friend'?'close_friend':'acquaintance',since:q.createdAt,history:[],proposal:null};
}
function transition(q,e,next,t,reason){
 if(e.route.stage===next)return;
 const x={from:e.route.stage,to:next,at:t,reason};e.route.history.push(x);if(e.route.history.length>128)e.route.history.shift();
 e.route.stage=next;e.route.enteredAt=t;
 remember(e.memory,{id:++q.serial,at:t,outcome:'route:'+next,source:'relationship',valence:0,importance:4,reason});
}
function status(p,next,t,reason){
 if(p.status===next)return;
 p.history.push({from:p.status,to:next,at:t,reason});if(p.history.length>128)p.history.shift();p.status=next;p.since=t;p.proposal=null;
}
const qualifies=(e,r,rule)=>e.observed.days>=rule.days&&r.affinity>=rule.affinity&&r.trust>=rule.trust&&(r.interest>= (rule.attraction??0));
export function progress(q,a,b,t,r,back,eligible){
 const e=q.edges[edgeKey(a,b)],other=q.edges[edgeKey(b,a)],p=pairState(q,a,b,r);
 if(p.proposal&&t-p.proposal.at>14*DAY)p.proposal=null;
 if(['family','married'].includes(p.status)&&!p.history.length)return p;
 if(['dating','partner','married','engaged'].includes(p.status))return p;
 const route=e.route;
 const base=(r.type==='close_friend'&&r.affinity>=50&&r.trust>=45)||qualifies(e,r,ROUTE_RULES.close_friend)?'close_friend':qualifies(e,r,ROUTE_RULES.friend)?'friend':'acquaintance';
 if(e.route.stage==='established')return p;
 if(r.conflict>=30||r.trust<15){
  if(romance.includes(route.stage)){route.blockedUntil=Math.max(route.blockedUntil,t+14*DAY);route.signals={};transition(q,e,base,t,'trust-setback');}
  else if(order.indexOf(route.stage)>order.indexOf(base))transition(q,e,base,t,'distance');
 }else if(eligible&&t>=route.blockedUntil&&route.signals.interest&&qualifies(e,r,ROUTE_RULES.interest)){
  if(!romance.includes(route.stage))transition(q,e,'interest',t,'interest');
  else if(t-route.enteredAt>=7*DAY){
   const next=romance[romance.indexOf(route.stage)+1];
   if(next&&route.signals[next]&&qualifies(e,r,ROUTE_RULES[next]))transition(q,e,next,t,'mutual-signal');
  }
 }else if(!romance.includes(route.stage)&&route.stage!==base)transition(q,e,base,t,'shared-experience');
 if(a!=='player'&&!route.explicitWish)route.wish=eligible&&r.interest>=30&&r.trust>=40?'dating':base==='acquaintance'?'acquaintance':'friend';
 const f=x=>['friend','close_friend',...romance].includes(x.route.stage);
 if(['acquaintance','friend','close_friend','former'].includes(p.status)){
  const next=e.route.stage==='close_friend'&&other.route.stage==='close_friend'?'close_friend':f(e)&&f(other)?'friend':'acquaintance';
  if(p.status!=='former'||next!=='acquaintance')status(p,next,t,'observed-relationship');
 }
 return p;
}
export function signal(q,a,b,t,kind,accepted){
 const e=q.edges[edgeKey(a,b)];
 if(!['interest','explore','flirt','confirm'].includes(kind))return false;
 if(accepted){e.route.signals[kind]=t+1;}
 else{e.route.blockedUntil=t+14*DAY;e.route.signals={};transition(q,e,e.observed.days>=3?'friend':'acquaintance',t,'declined:'+kind);}
 remember(e.memory,{id:++q.serial,at:t,outcome:'signal:'+kind,source:'relationship',valence:accepted?1:-1,importance:3});
 return true;
}
// Explicit decisions only. Rejection/withdrawal never implies a different agreement.
export function agreement(q,a,b,t,r,eligible,kind,accept){
 const p=pairState(q,a,b,r);
 if(['family'].includes(p.status))return false;
 if(kind==='end'){
  if(!['dating','partner','engaged','married'].includes(p.status)||!accept)return false;
  status(p,'former',t,'withdrawal:'+a);for(const x of [edgeKey(a,b),edgeKey(b,a)]){const e=q.edges[x];e.route.signals={};e.route.blockedUntil=t+30*DAY;transition(q,e,'friend',t,'withdrawal');}return true;
 }
 if(!eligible||!['dating','partner','engaged','married'].includes(kind))return false;
 if(p.status===kind)return false;
 if(kind==='engaged'&&p.status!=='dating'||kind==='married'&&p.status!=='engaged')return false;
 if(!accept){if(p.proposal?.kind===kind)p.proposal=null;signal(q,a,b,t,'confirm',false);return true;}
 if(['dating','partner'].includes(kind)&&!['confirm','established'].includes(q.edges[edgeKey(a,b)].route.stage))return false;
 if(t<q.edges[edgeKey(a,b)].route.blockedUntil)return false;
 if(!p.proposal||p.proposal.kind!==kind||t-p.proposal.at>14*DAY)p.proposal={kind,at:t,consents:[]};
 if(!p.proposal.consents.includes(a))p.proposal.consents.push(a);
 if(p.proposal.consents.includes(a)&&p.proposal.consents.includes(b)){
  status(p,kind,t,'mutual-consent');for(const x of [edgeKey(a,b),edgeKey(b,a)])transition(q,q.edges[x],'established',t,'mutual-consent');
 }
 return true;
}
export function describe(p,coord,other){
 const r=coord.perception,d=coord.accumulated||{},labels=[];
 if(p.status==='family')labels.push('family');
 else if(p.status==='married'||p.status==='dating'||p.status==='engaged'){labels.push(r.conflict>=35?'conflicted':r.trust>=65?'stable':'uncertain');if((d.attachment??0)>=50)labels.push('attached');if(r.interest<15&&r.trust<35)labels.push('emotionally_distant');}
 else if(p.status==='partner')labels.push(coord.wish==='dating'?'wishes_for_romance':r.trust<35?'distrustful':'independent');
 else labels.push(r.affinity>=65&&r.trust>=65?'deep_friendship':r.conflict>=30?'strained':'ordinary');
 return {actual:p.status,category:['dating','married','engaged'].includes(p.status)?'C':p.status==='partner'?'D':['friend','close_friend'].includes(p.status)?'B':p.status==='family'?'family':'A',traits:labels,desired:coord.wish,stage:coord.stage,otherStage:other.stage};
}

