// Information provenance is separate from world truth and relationship coordinates.
// A belief can be wrong; transferable reports retain original source and evidence identity.
import {stableHash,disclosure} from './response.mjs?v=30';
const clamp=(n,a=0,b=100)=>Math.max(a,Math.min(b,n));
import {ALL_IDS as ids} from './beta-roster.mjs?v=30';
const safeKey=k=>typeof k==='string'&&/^[a-zA-Z0-9_.:-]{1,100}$/.test(k)&&!['__proto__','prototype','constructor'].includes(k);
const valueOK=v=>typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)||typeof v==='string'&&v.length<=500;
const MAX=128, DAY=1440;
export function knowledge(s){
 const k=s.social.knowledge??={schema:1,people:{},sharing:{},serial:0};for(const id of ids)k.people[id]??={};return k;
}
function prune(book){
 const keys=Object.keys(book);if(keys.length>MAX){
  keys.sort((a,b)=>book[a].importance-book[b].importance||book[a].updated-book[b].updated);delete book[keys[0]];
 }
}
export function credibility(coord,{method='testimony',expertise=50,access=50,verified=false,priorAccuracy=50}={}){
 const r=coord?.perception||{},trust=r.trust??50,respect=r.respect??50,conflict=r.conflict??0;
 // Verified evidence supports only its explicitly recorded proposition. Authority is not proof.
 if(verified&&(method==='direct'||method==='document'))return 99;
 return clamp(12+trust*.43+respect*.2+expertise*.10+access*.10+priorAccuracy*.12-conflict*.15+(method==='direct'?12:method==='inference'?-20:0));
}
function recompute(item,at){
 const support=new Map();
 // Reports from the same original source do not corroborate one another.
 for(const r of item.reports){
  // Old testimony grows less relevant, verified observations remain evidence of their time.
  const w=r.weight*(r.verified?1:Math.max(.25,2**(-Math.max(0,at-r.at)/(730*DAY))));
  const k=JSON.stringify(r.value);
  const p=support.get(k)||{value:r.value,score:0,options:new Map()};
  p.options.set(r.origin,Math.max(p.options.get(r.origin)||0,w));support.set(k,p);
 }
 for(const x of support.values()){
  const weights=[...x.options.values()].sort((a,b)=>b-a);
  x.score=clamp((weights[0]||0)+(weights[1]||0)*.2+(weights[2]||0)*.08);
 }
 const rank=[...support.values()].sort((a,b)=>b.score-a.score||JSON.stringify(a.value).localeCompare(JSON.stringify(b.value)));
 const first=rank[0],second=rank[1];item.value=first?.value??null;item.confidence=Math.round(clamp((first?.score||0)-(second?.score||0)*.35)*10)/10;
 item.status=!first?'unknown':second&&first.score-second.score<12?'uncertain':first.score>=90?'strong':'believed';
 return item;
}
export function receive(s,listener,report,coord,context={}){
 if(!ids.includes(listener)||!safeKey(report?.key)||!valueOK(report.value)||!ids.includes(report.source)&&report.source!=='public')return null;
 const k=knowledge(s),book=k.people[listener],t=s.minute;
 const origin=String(report.origin||report.source).slice(0,100),evidenceId=String(report.evidenceId||origin+':'+report.key+':'+JSON.stringify(report.value)).slice(0,200);
 const item=book[report.key]??={reports:[],importance:0,updated:t,subject:report.subject||null};
 if(item.reports.some(x=>x.evidenceId===evidenceId))return null;
 const method=['direct','document','testimony','inference'].includes(report.method)?report.method:'testimony';
 const verified=!!report.verified&&(method==='direct'||method==='document');
 const weight=credibility(coord,{method,verified,expertise:context.expertise,access:context.access,priorAccuracy:context.priorAccuracy});
 // Explicit confidentiality is one signal, not an absolute prohibition.
 const sensitivity=clamp((report.sensitivity??30)*.45+(report.secret?30:0)+(coord?.temperament?.empathy??50)*.2+(coord?.perception?.trust??50)*.12);
 item.reports.push({value:report.value,source:report.source,origin,evidenceId,method,verified,at:t,weight,sensitivity:Math.round(sensitivity),secret:!!report.secret});
 if(item.reports.length>16)item.reports.shift();
 item.importance=Math.max(item.importance,clamp(report.importance??50));item.updated=t;
 recompute(item,t);prune(book);return {value:item.value,confidence:item.confidence,status:item.status};
}
export function belief(s,id,key){const item=knowledge(s).people[id]?.[key];if(!item)return null;return structuredClone(recompute(structuredClone(item),s.minute));}
export function shareDecision(s,speaker,listener,key,coord){
 const item=belief(s,speaker,key);if(!item||speaker==='player'||item.status==='uncertain')return null;
 const best=item.reports.filter(r=>r.value===item.value).sort((a,b)=>b.weight-a.weight)[0];if(!best)return null;
 const r=coord.perception||{},p=coord.temperament||{},d=coord.accumulated||{};
 const sensitivity=best.sensitivity,loyalty=(p.empathy??50)*.35+(r.trust??50)*.25;
 const drive=(p.initiative??50)*.38+item.importance*.15+(r.affinity??0)*.3+(d.resentment??0)*.1;
 const score=clamp(27+drive-sensitivity*.67-loyalty*.28);
 if(disclosure(coord,{sensitivity,privacy:sensitivity}).maxDepth<2||score<25)return null;
 if(stableHash(speaker+'|'+listener+'|'+key+'|'+Math.floor(s.minute/DAY))%100>=score)return null;
 // Transmission is always testimony, not a new direct observation; provenance remains intact.
 return {key,value:item.value,subject:item.subject,source:speaker,origin:best.origin,evidenceId:best.evidenceId,method:'testimony',sensitivity,secret:best.secret,importance:item.importance};
}
export function exchange(s,a,b,coordFor,contextFor=()=>({})){
 const k=knowledge(s);let count=0;
 for(const [from,to] of [[a,b],[b,a]]){
  if(from==='player'||to==='player')continue;
  const day=Math.floor(s.minute/DAY),stamp=from+'>'+to;if(k.sharing[stamp]===day)continue;
  k.sharing[stamp]=day;
  const pending=Object.keys(k.people[from]).filter(key=>{
   const x=k.people[from][key];return x.updated>=s.minute-90*DAY&&x.reports.some(r=>!k.people[to][key]?.reports.some(z=>z.evidenceId===r.evidenceId));
  }).sort((x,y)=>k.people[from][y].importance-k.people[from][x].importance||k.people[from][y].updated-k.people[from][x].updated);
  for(const key of pending.slice(0,3)){
   const report=shareDecision(s,from,to,key,coordFor(from,to));if(report&&receive(s,to,report,coordFor(to,from),contextFor(to,from,report))){count++;break;}
  }
 }
 return count;
}

