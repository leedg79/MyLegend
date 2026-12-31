// Private, directed memories. Routine detail is bounded; milestone facts and aggregates survive.
export const DAY=1440;
const limit=(v,min,max)=>Math.max(min,Math.min(max,v));
export function newMemory(){return {recent:[],milestones:[],facts:{},counts:{},total:0,positive:0,negative:0};}
export function remember(bank,event){
 const e={...Object.fromEntries(Object.entries(event).filter(([,v])=>v!==undefined)),importance:limit(event.importance??Math.abs(event.valence??0),0,10)};
 bank.total++;bank.counts[e.outcome]=(bank.counts[e.outcome]||0)+1;
 bank.positive+=Math.max(0,e.valence||0);bank.negative+=Math.max(0,-(e.valence||0));
 bank.recent.push(e);if(bank.recent.length>48)bank.recent.shift();
 if(e.importance>=2.5||e.fact||e.outcome.startsWith('route:')){
  bank.milestones.push(e);
  if(bank.milestones.length>128){
   // Prefer retaining more significant events, then recent ones.
   let i=0;for(let j=1;j<bank.milestones.length;j++)if(bank.milestones[j].importance<bank.milestones[i].importance)i=j;
   bank.milestones.splice(i,1);
  }
 }
 if(e.fact&&typeof e.fact.key==='string'&&/^[a-zA-Z0-9_.:-]{1,80}$/.test(e.fact.key)&&!['__proto__','constructor','prototype'].includes(e.fact.key)){
  const value=e.fact.value;
  if(typeof value==='string'||typeof value==='boolean'||(typeof value==='number'&&Number.isFinite(value))){
   bank.facts[e.fact.key]={value:typeof value==='string'?value.slice(0,500):value,at:e.at,source:e.source};
   const keys=Object.keys(bank.facts);if(keys.length>128)delete bank.facts[keys.sort((a,b)=>bank.facts[a].at-bank.facts[b].at)[0]];
  }
 }
 return e;
}
export function recall(bank,now,{topic,outcome,limit:count=5}={}){
 const unique=new Map();
 for(const e of [...bank.milestones,...bank.recent]){
  if(e.retentionDays&&now-e.at>e.retentionDays*DAY&&!e.fact)continue;
  if(topic&&e.topic!==topic&&e.fact?.key!==topic)continue;
  if(outcome&&e.outcome!==outcome)continue;
  unique.set(e.id,e);
 }
 return [...unique.values()].map(e=>({...e,relevance:e.importance*(.35+.65*2**(-Math.max(0,now-e.at)/((e.retentionDays?Math.max(30,e.retentionDays/4):180)*DAY)))}))
  .sort((a,b)=>b.relevance-a.relevance||b.at-a.at).slice(0,count);
}

