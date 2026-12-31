import {DAY,newMemory,remember,recall} from './memory.mjs?v=30';
export const edgeKey=(a,b)=>a+'>'+b;
export const clamp=(n,min=0,max=100)=>Math.max(min,Math.min(max,n));
const rounded=n=>Math.round(n*1000)/1000;
const track=(values,at)=>({...values,at});
const personalBase={joy:35,sadness:8,anger:5,anxiety:12};
const immediateBase={warmth:0,hurt:0,irritation:0,hope:0};
const deepBase={attachment:0,love:0,resentment:0,jealousy:0,longing:0};
function decay(x,base,t,half){const f=2**(-Math.max(0,t-x.at)/half);return Object.fromEntries(Object.entries(base).map(([k,v])=>[k,rounded(v+((x[k]??v)-v)*f)]));}
function add(x,d){for(const [k,v] of Object.entries(d))if(k in x)x[k]=rounded(clamp(x[k]+v));}
export function makePsychology(t){return {schema:1,createdAt:t,edges:{},personal:{},pairs:{},serial:0};}
export function ensurePsychology(s,ids,relations){
 let q=s.social.psyche;
 if(!q||q.schema!==1||!q.edges||!q.personal||!q.pairs){q=makePsychology(s.minute);s.social.psyche=q;}
 for(const a of ids){
  q.personal[a]??=track(personalBase,s.minute);
  for(const b of ids)if(a!==b){
   const k=edgeKey(a,b),r=relations[k],family=['parent','child','spouse'].includes(r.type);
   if(!q.edges[k]){q.edges[k]={moment:track(immediateBase,s.minute),accumulated:track({...deepBase,attachment:family?60:0},s.minute),memory:newMemory(),observed:{days:0,lastDay:-1,meetings:0,positive:0,negative:0},route:{stage:family?'established':r.type==='close_friend'?'close_friend':'acquaintance',enteredAt:s.minute,blockedUntil:0,signals:{},history:[],wish:family?'family':r.type==='close_friend'?'friend':'undecided'}};
   for(const m of r.memories||[])remember(q.edges[k].memory,{...m,id:++q.serial,importance:Math.abs(m.valence||0)});}
  }
 }
 return q;
}
export function setPersonal(q,id,t,changes){const p=track(decay(q.personal[id],personalBase,t,18*60),t);add(p,changes);q.personal[id]=p;}
export function applyPsychology(q,observer,other,t,event,profile){
 const e=q.edges[edgeKey(observer,other)],v=event.valence||0;
 // Personal mood is separate from person-specific feelings. No inferred player mind.
 if(observer!=='player'){
  const m=track(decay(e.moment,immediateBase,t,2*DAY),t);
  const d=track(decay(e.accumulated,deepBase,t,120*DAY),t);
  const sensitivity=1+(50-profile.stability)/150;
  add(m,{warmth:Math.max(0,v)*4,hurt:Math.max(0,-v)*4*sensitivity,irritation:Math.max(0,-v)*3,hope:event.outcome==='romantic_interest'?4:0});
  add(d,{attachment:Math.max(0,v)*.5,resentment:Math.max(0,-v)*1.1*sensitivity-(event.outcome==='apology'?1.5:0),love:event.romanticContext?Math.max(0,v)*.6-Math.max(0,-v)*.25:0,longing:event.outcome==='romantic_interest'?1:0,jealousy:event.outcome==='jealousy'?Math.abs(v)*3:event.outcome==='reassure'?-Math.max(0,v)*2:0});
  e.moment=m;e.accumulated=d;
 }
 const o=e.observed,day=Math.floor(t/DAY);if(event.outcome!=='declined'&&event.outcome!=='proposal_declined'){
  if(o.lastDay!==day){o.days++;o.lastDay=day;}o.meetings++;o.positive+=Math.max(0,v);o.negative+=Math.max(0,-v);
 }
 remember(e.memory,{...event,at:t,id:++q.serial});
 return e;
}
export function coordinates(q,a,b,t,relation,profile,includeMemories=true){
 const e=q.edges[edgeKey(a,b)];
 return {personal:a==='player'?null:decay(q.personal[a],personalBase,t,18*60),moment:a==='player'?null:decay(e.moment,immediateBase,t,2*DAY),accumulated:a==='player'?null:decay(e.accumulated,deepBase,t,120*DAY),perception:{affinity:relation.affinity,trust:relation.trust,respect:relation.respect,attraction:relation.interest,conflict:relation.conflict},temperament:profile,stage:e.route.stage,wish:e.route.wish,memories:includeMemories?recall(e.memory,t):[]};
}

