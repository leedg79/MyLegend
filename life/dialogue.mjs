// Serializable dialogue graph. Legacy scene rewards remain in engine.respond.
// The graph only commits explicit opinion/decision input and never chooses it for the player.
import {NPCS} from './data.mjs?v=27';
import {SUBJECTS,APPRAISALS,PACK_WEIGHTS} from './situations.mjs?v=26';
import {responsePlan,topicPlan,resolveInteraction,recallMemory,knownFact,knownInformation} from './social.mjs?v=26';
const url=new URL('./dialogue-content.json?v=27',import.meta.url);
export const CONTENT=url.protocol==='file:'?JSON.parse(await (await import('node:fs/promises')).readFile(url,'utf8')):await fetch(url).then(r=>{if(!r.ok)throw Error('Dialogue DB '+r.status);return r.json();});
const ids=new Set(NPCS.map(n=>n.id)),week=s=>Math.floor(s.minute/10080);
const byId=new Map(CONTENT.topics.map(t=>[t.id,t]));
const terminal=new Set(['withdraw','confront','explain_boundary','farewell']);
const linesOK=lines=>Array.isArray(lines)&&lines.length>0&&lines.every(l=>['npc','me'].includes(l.who)&&typeof l.text==='string'&&l.text.length>0);
export function validateContent(c){
 if(c.schema!==1||!Array.isArray(c.topics))throw Error('Invalid dialogue content schema');
 const seen=new Set();
 for(const t of c.topics){
  if(seen.has(t.id)||!ids.has(t.npc)||!SUBJECTS[t.group]?.includes(t.topic)||!Object.hasOwn(PACK_WEIGHTS,t.pack)||!Object.hasOwn(t.nodes,t.start))throw Error('Invalid topic '+t.id);
  seen.add(t.id);
  const visit=(id,path=new Set())=>{
   if(path.has(id)||!Object.hasOwn(t.nodes,id))throw Error('Invalid dialogue edge '+t.id+':'+id);
   const n=t.nodes[id],next=new Set([...path,id]);
   if(!linesOK(n.lines)||!['auto','opinion','decision','end','switch'].includes(n.type))throw Error('Invalid node '+id);
   // Only neutral listening acknowledgements may be automatic player utterances.
   if(n.lines.some(l=>l.who==='me'&&!['응.','네.','그렇구나.','그렇군요.'].includes(l.text)))throw Error('Automatic player decision '+id);
   if(n.type==='auto')visit(n.next,next);
   if(n.type==='opinion'||n.type==='decision'){
    if(!Array.isArray(n.choices)||n.choices.length<2)throw Error('Missing choices '+id);
    for(const ch of n.choices){
     if(!ch.text||!ch.tags?.length||ch.tags.some(x=>!APPRAISALS.includes(x)))throw Error('Invalid choice '+id);
     visit(ch.next,next);
     for(const dst of Object.values(ch.reactions||{}))visit(dst,next);
    }
   }
  };visit(t.start);
 }
 return true;
}
validateContent(CONTENT);
const append=(d,who,text)=>{d.transcript.push({who,text});};
const finish=(d,reason)=>{d.phase='end';d.reason=reason;d.node=null;};
function history(s,id){return s.dialogueHistory?.[id]?.week===week(s)?s.dialogueHistory[id]:{week:week(s),seen:[],mix:{}};}
function mark(s,id,t){s.dialogueHistory??={};const h=history(s,id);if(!h.seen.includes(t.id)){h.seen.push(t.id);h.mix[t.pack]=(h.mix[t.pack]||0)+1;}s.dialogueHistory[id]=h;}
function candidate(s,t){
 if(!t.memory)return true;
 const m=recallMemory(s,t.npc,'player',{topic:t.memory,limit:1})[0];
 const f=knownFact(s,t.npc,'player',t.memory),b=knownInformation(s,t.npc,t.memory);
 return !!(m&&f&&b&&b.status!=='uncertain'&&b.value===f.value&&(t.memoryValue===undefined||f.value===t.memoryValue));
}
function pickTopic(s,id,channel,exclude=[]){
 const h=history(s,id);
 const candidates=CONTENT.topics.filter(t=>t.npc===id&&!exclude.includes(t.id)&&candidate(s,t))
  .map(t=>({...t,lastWeek:h.seen.includes(t.id)?h.week:undefined}));
 const eligible=candidates.filter(t=>{const p=responsePlan(s,id,'player',{group:t.group,topic:t.topic,tags:['interest'],clarity:85,sensitivity:t.sensitivity??20,relevantMemory:!!t.memory});return p&&p.disclosure.maxDepth>=(t.depth??1)&&!terminal.has(p.pattern);});
 return topicPlan(s,id,'player',eligible,h.mix);
}
// Deliberately separate session data from persistent psychological coordinates.
export function begin(s,legacy,{origin='player'}={}){
 if(s.dialogueSession||!legacy||!ids.has(legacy.npc))return null;
 const d={schema:1,npc:legacy.npc,title:legacy.title,channel:legacy.channel,origin,started:s.minute,
  phase:legacy.choices.length?'legacy':'end',legacy:structuredClone(legacy),transcript:[],delta:0,appointment:false,
  topic:null,node:null,visited:[],appraisedTopics:[],reason:legacy.choices.length?null:'exhausted'};
 append(d,'npc',legacy.line);s.dialogueSession=d;return d;
}
export function choices(d){
 if(d?.phase==='legacy')return d.legacy.choices;
 if(d?.phase==='choice')return byId.get(d.topic)?.nodes[d.node]?.choices||[];
 return [];
}
function enter(s,d,t){
 d.topic=t.id;d.node=t.start;d.visited.push(t.id);d.phase='auto';mark(s,d.npc,t);
}
function walk(s,d){
 // Content graph is acyclic, but cap execution as a second safety net.
 for(let i=0;d.phase==='auto'&&i<24;i++){
  const t=byId.get(d.topic),n=t?.nodes[d.node];
  if(!n){finish(d,'invalid');break;}
  for(const l of n.lines)append(d,l.who,l.text);
  if(n.type==='end'){finish(d,'complete');break;}
  if(n.type==='switch'){
   const next=d.visited.length<2?pickTopic(s,d.npc,d.channel,d.visited):null;
   if(next){enter(s,d,next);continue;}
   finish(d,'complete');break;
  }
  if(n.type==='opinion'||n.type==='decision'){d.phase='choice';break;}
  d.node=n.next;
 }
 if(d.phase==='auto')finish(d,'limit');
}
export function step(s,index,api,expected){
 const d=s.dialogueSession;
 if(!d||!Number.isInteger(index)||!['legacy','choice'].includes(d.phase))return null;
 if(expected!==undefined&&expected!==token(d))return null;
 const ch=choices(d)[index];if(!ch)return null;
 if(d.phase==='legacy'){
  const old=s.talkBudget?.[d.npc],count=old?.week===week(s)?old.count:0;
  const result=api.respond(s,d.legacy,index);if(!result)return null;
  append(d,'me',ch.text);append(d,'npc',result.reply);d.delta=result.delta;d.appointment=!!result.appointment;
  const rewarded=s.talkBudget?.[d.npc]?.week===week(s)&&s.talkBudget[d.npc].count>count;
  const extend=d.legacy.kind!=='event'&&!result.exhausted&&!d.appointment&&rewarded&&
   (ch.socialAction==='support'||ch.text==='잠깐 이야기할까?')&&result.reply===ch.reply&&api.available(s,d);
  const chosen=extend?pickTopic(s,d.npc,d.channel):null;
  if(chosen){enter(s,d,chosen);walk(s,d);}else finish(d,'legacy-complete');
 }else{
  const t=byId.get(d.topic),n=t.nodes[d.node];
  // Availability is checked again after the legacy ten-minute time advance.
  if(!api.available(s,d)){append(d,'npc',CONTENT.closing[d.npc]);finish(d,'busy');return d;}
  append(d,'me',ch.text);
  const input={group:t.group,topic:t.topic,tags:ch.tags,clarity:ch.clarity??85,sensitivity:t.sensitivity??20,needOpinion:n.type==='opinion',needDecision:n.type==='decision',relevantMemory:!!t.memory};
  const plan=responsePlan(s,d.npc,'player',input);
  // Up to two distinct topic appraisals per rewarded session; never extra affinity.
  if(!d.appraisedTopics.includes(t.id)){
   const result=resolveInteraction(s,'player',d.npc,input,{explicit:true,key:'dialogue:'+d.npc+':'+d.started+':'+t.id,source:'dialogue-graph',scale:.2,affinityDelta:0,detail:ch.text,...(ch.fact?{fact:ch.fact,sensitivity:20}: {})});
   if(result)d.appraisedTopics.push(t.id); 
  }
  const blocked=terminal.has(plan.pattern)&&!!t.nodes.boundary;
  d.node=blocked?'boundary':ch.reactions?.[plan.pattern]||ch.next;
  d.phase='auto';walk(s,d);
  api.advance(s,2);
  if(d.phase==='end'&&n.type==='decision'&&ch.appointment&&!blocked&&d.reason==='complete')d.appointment=true;
 }
 return d;
}
export const token=d=>d.phase+':'+(d.node??'')+':'+d.transcript.length;
export function close(s){const d=s.dialogueSession;if(!d)return null;delete s.dialogueSession;return d;}
export function restoreSession(s){
 const d=s.dialogueSession;if(!d)return null;
 const t=byId.get(d.topic);
 const ok=d.schema===1&&ids.has(d.npc)&&Number.isFinite(d.started)&&d.started<=s.minute&&
 ['legacy','choice','end'].includes(d.phase)&&['phone','street','in-person'].includes(d.channel)&&
 typeof d.title==='string'&&Number.isFinite(d.delta)&&typeof d.appointment==='boolean'&&
 d.legacy?.npc===d.npc&&Array.isArray(d.legacy.choices)&&Array.isArray(d.visited)&&d.visited.length<=2&&Array.isArray(d.appraisedTopics)&&d.appraisedTopics.length<=2&&
 Array.isArray(d.transcript)&&d.transcript.length<=80&&linesOK(d.transcript)&&
 (d.phase!=='choice'||(t?.npc===d.npc&&['opinion','decision'].includes(t.nodes[d.node]?.type)))&&
 (d.phase!=='legacy'||d.legacy.choices.length>0);
 if(!ok){delete s.dialogueSession;return null;}
 return d;
}
