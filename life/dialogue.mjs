// Serializable dialogue graph. Legacy scene rewards remain in engine.respond.
// The graph only commits explicit opinion/decision input and never chooses it for the player.
import * as P from './encounter-dialogue.mjs?v=31';
import {eligibleCases,selectFather} from './father-dialogue.mjs?v=32';
import {NPCS} from './data.mjs?v=30';
import {SUBJECTS,APPRAISALS,PACK_WEIGHTS} from './situations.mjs?v=30';
import {responsePlan,topicPlan,resolveInteraction,recallMemory,knownFact,knownInformation,relationshipState,moodLabel,profile} from './social.mjs?v=30';
import {moodExpression,reactionExpression,EXPRESSIONS} from './face-expression.mjs?v=30';
const url=new URL('./dialogue-content.json?v=30',import.meta.url);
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
const append=(d,who,text,expression)=>{d.transcript.push(who==='npc'?{who,text,expression:EXPRESSIONS.includes(expression)?expression:d.expression||'neutral'}:{who,text});};
const finish=(d,reason)=>{d.phase='end';d.reason=reason;d.node=null;};
function history(s,id){return s.dialogueHistory?.[id]?.week===week(s)?s.dialogueHistory[id]:{week:week(s),seen:[],mix:{}};}
function mark(s,id,t){s.dialogueHistory??={};const h=history(s,id);if(!h.seen.includes(t.id)){h.seen.push(t.id);h.mix[t.pack]=(h.mix[t.pack]||0)+1;}s.dialogueHistory[id]=h;s.dialogueLastUsed??={};s.dialogueLastUsed[id]??={};s.dialogueLastUsed[id][t.id]=week(s);}
function candidate(s,t){
 if(!t.memory)return true;
 const m=recallMemory(s,t.npc,'player',{topic:t.memory,limit:1})[0];
 const f=knownFact(s,t.npc,'player',t.memory),b=knownInformation(s,t.npc,t.memory);
 return !!(m&&f&&b&&b.status!=='uncertain'&&b.value===f.value&&(t.memoryValue===undefined||f.value===t.memoryValue));
}
function pickTopic(s,id,channel,exclude=[]){
 const h=history(s,id);
 const candidates=CONTENT.topics.filter(t=>t.npc===id&&!t.authored&&!exclude.includes(t.id)&&candidate(s,t))
  .map(t=>({...t,lastWeek:h.seen.includes(t.id)?h.week:undefined}));
 const eligible=candidates.filter(t=>{const p=responsePlan(s,id,'player',{group:t.group,topic:t.topic,tags:['interest'],clarity:85,sensitivity:t.sensitivity??20,relevantMemory:!!t.memory});return p&&p.disclosure.maxDepth>=(t.depth??1)&&!terminal.has(p.pattern);});
 const last=s.dialogueLastUsed?.[id]||{};
 const memory=eligible.filter(t=>t.memory&&!h.seen.includes(t.id)&&last[t.id]===undefined);
 if(memory.length)return topicPlan(s,id,'player',memory,h.mix);
 const available=eligible.filter(t=>!h.seen.includes(t.id));
 const oldest=Math.min(...available.map(t=>last[t.id]??-1));
 return topicPlan(s,id,'player',available.filter(t=>(last[t.id]??-1)===oldest),h.mix);
}
// Deliberately separate session data from persistent psychological coordinates.
// Only explicitly reviewed, location/stage/relation-gated pack entries can start directly.
export function selectAuthored(s,legacy,context){
 if(!context||legacy.kind==='event'||legacy.channel!=='in-person'||!legacy.choices.length||!context.available)return null;
 const id=legacy.npc,rel=relationshipState(s,id,'player');
 if(!rel||!context.known||s.minute-(s.lastTalk[id]??-9999)<180)return null;
 if(CONTENT.topics.some(t=>t.npc===id&&t.memory&&candidate(s,t)&&s.dialogueLastUsed?.[id]?.[t.id]===undefined))return null;
 const matches=CONTENT.topics.filter(t=>t.npc===id&&t.authored&&t.authored.places.includes(context.place)&&
  (!t.authored.phase||t.authored.phase===context.phase)&&t.authored.relations.includes(rel.actual)&&
  (s.dialogueLastUsed?.[id]?.[t.id]===undefined||t.authored.repeat&&s.dialogueLastUsed[id][t.id]!==week(s))&&
  !terminal.has(responsePlan(s,id,'player',{group:t.group,topic:t.topic,tags:['interest'],clarity:85}).pattern));
 return matches.find(t=>!t.authored.fallback)||matches.find(t=>t.authored.fallback)||null;
}
export function begin(s,legacy,{origin='player',context=null}={}){
 if(s.dialogueSession||!legacy||!ids.has(legacy.npc))return null;
 const d={schema:1,npc:legacy.npc,title:legacy.title,channel:legacy.channel,origin,started:s.minute,
  phase:legacy.choices.length?'legacy':'end',legacy:structuredClone(legacy),transcript:[],delta:0,appointment:false,
  topic:null,node:null,visited:[],appraisedTopics:[],reason:legacy.choices.length?null:'exhausted',expression:moodExpression(moodLabel(s,legacy.npc))};
 const authored=selectAuthored(s,legacy,context);
 if(authored){d.direct=true;d.topic=authored.id;d.node=authored.start;d.visited.push(authored.id);d.phase='auto';walk(s,d);}
 else append(d,'npc',legacy.line);
 s.dialogueSession=d;return d;
}
// New encounter entry point; legacy begin() is retained for old saves and external callers.
export function beginPolicy(s,id,channel,context,event=null){
 if(s.dialogueSession||!ids.has(id))return null;
 const relation=relationshipState(s,id,'player')?.actual||'acquaintance';
 const p=profile(id,s.minute);
 const c={...context,channel,relation,register:P.register(id,relation,context.known),mood:moodLabel(s,id),initiative:p.initiative,empathy:p.empathy};
 const d={schema:1,policy:true,npc:id,title:'대화 방침',channel,origin:c.origin,venue:c.venue,started:s.minute,context:c,
  phase:'intent',delta:0,appointment:false,topic:null,node:null,visited:[],appraisedTopics:[],reason:null,expression:moodExpression(moodLabel(s,id)),
  legacy:event||{npc:id,kind:'free',channel,choices:[]},transcript:[{who:'system',text:'어떤 방식으로 대화할까요?'}]};
 d.intents=['greet'];
 if(c.available&&!c.exhausted){d.intents.push('light');if(c.known&&(selectPolicyTopic(s,d)||id==='father'&&eligibleCases(s,c,'deep').length))d.intents.push('deep');}
 if(event&&c.available)d.intents.push('story');
 s.dialogueSession=d;return d;
}
const addLines=(d,lines)=>lines.forEach(l=>append(d,l.who,l.text,l.expression));
const closePolicy=(d,reason)=>{addLines(d,P.closing(d.npc,d.context,reason));finish(d,reason);};
function selectPolicyTopic(s,d){
 // Only source scenes that do not require an unmodeled physical prop or unverified shared event.
 const c=d.context,legacy={npc:d.npc,kind:'free',channel:d.channel,choices:[{}]};
 const meaningful=new Set(['father-goal','cc-design','cc-recall-color','cc-recall-shape','david-practice','ines-writing','angelina-life']);
 const exclude=CONTENT.topics.filter(t=>!meaningful.has(t.id)).map(t=>t.id);
 const old=pickTopic(s,d.npc,d.channel,exclude),memory=old?.memory;
 if(memory)return old;
 const safe=new Set(['authored-lucia-shirt','pack-lucia-lucia_020','pack-lucia-lucia_027','pack-lucia-add_lucia_03_001']);
 const seen=s.dialogueLastUsed?.[d.npc]||{};
 const source=CONTENT.topics.filter(t=>t.npc===d.npc&&safe.has(t.id)&&t.authored?.places.includes(c.venue)&&t.authored.phase===c.phase&&t.authored.relations.includes(c.relation)&&seen[t.id]===undefined);
 const t=source.find(t=>!terminal.has(responsePlan(s,d.npc,'player',{group:t.group,topic:t.topic,tags:['interest'],clarity:85}).pattern));
 return t||old;
}
function stepIntent(s,d,ch,api){
 if(!api.present(s,d)){finish(d,'unavailable');return d;}
 const c=d.context,id=d.npc;d.intent=ch.intent;d.title=ch.text;
 // A policy is not a spoken line. Only the approved scene emits actual utterances.
 if(ch.intent!=='story')addLines(d,P.opening(id,c));api.encounter(s,d);
 if(ch.intent==='greet'){closePolicy(d,'greeting');api.advance(s,1);return d;}
 if(!api.available(s,d)){addLines(d,[P.decline(id,c)]);closePolicy(d,'busy');api.advance(s,1);return d;}
 if(ch.intent==='story'){
  if(d.legacy.kind!=='event'||s.completed.includes(d.legacy.id)){closePolicy(d,'unavailable');return d;}
  d.phase='legacy';d.title=d.legacy.title;
  const revisit={'angelina-meet':'어머, 도현아. 카디스 생활에는 좀 익숙해졌니?','cc-meet':'안녕, 도현아! 학교에서 보니 반갑네. CC라고 불러도 돼.','ines-meet':'도현아, 학교 신문을 만들고 있는데… 나중에 축구 이야기 좀 들어도 될까?'};
  append(d,'npc',c.known&&revisit[d.legacy.id]||d.legacy.line);return d;
 }
 const input={group:'E',topic:'daily',motive:ch.intent==='deep'?'develop_relation':'maintain_relation',tags:['care','interest'],clarity:85,sensitivity:10};
 const plan=responsePlan(s,id,'player',input);d.expression=reactionExpression(plan,moodExpression(moodLabel(s,id)));
 if(terminal.has(plan.pattern)||!api.accept(s,d)){addLines(d,[P.decline(id,c)]);closePolicy(d,'boundary');api.advance(s,1);return d;}
 if(!api.consume(s,d,{next:'talk'})){closePolicy(d,'exhausted');return d;}
 d.policyConsumed=true;
 if(ch.intent==='deep'&&!['불쾌함','속상함','긴장함'].includes(moodLabel(s,id))){
  const t=selectPolicyTopic(s,d);
  // Explicit previously recorded football goals take precedence over generic family talk.
  if(t&&(id!=='father'||t.memory&&s.dialogueLastUsed?.[id]?.[t.id]===undefined)){enter(s,d,t);walk(s,d);if(d.phase==='end')closePolicy(d,d.reason);api.advance(s,2);return d;}
 }
 if(id==='father'){
  const scene=selectFather(s,c,ch.intent,history(s,id).mix);
  if(scene){
   mark(s,id,scene);d.routine=scene.id;d.fatherRoute=scene.route||null;d.fatherChain=scene.chain||null;
   if(scene.route)s.dialogueLastUsed[id]['father-route:'+scene.route]=week(s);
   addLines(d,scene.lines);
   const result=resolveInteraction(s,'player',id,{...input,group:scene.group,topic:scene.topic,relevantMemory:!!scene.recalled},{source:'father-v11',key:'father-v11:'+d.started,scale:.2,affinityDelta:2,detail:'부자 대화: '+scene.title,...(!scene.recalled?{fact:{key:'father-v11-scene',value:scene.id}}:{})});
   d.delta=result?.delta||0;if(c.venue==='home'&&c.channel==='in-person'){addLines(d,[{who:'me',text:'그럼 이따 봐, 아빠.'},{who:'npc',text:'그래, 도현아.'}]);finish(d,'complete');}else closePolicy(d,'complete');api.advance(s,ch.intent==='deep'?6:4);return d;
  }
  if(ch.intent==='deep'&&!['불쾌함','속상함','긴장함'].includes(moodLabel(s,id))){const t=selectPolicyTopic(s,d);if(t){enter(s,d,t);walk(s,d);if(d.phase==='end')closePolicy(d,d.reason);api.advance(s,2);return d;}}
 }
 const last=s.dialogueLastUsed?.[id]||{};
 const prior=knownFact(s,id,'player','routine-scene'),belief=knownInformation(s,id,'routine-scene');
 const recalled=c.known&&!['불쾌함','속상함','긴장함'].includes(moodLabel(s,id))&&prior&&belief?.status!=='uncertain'&&belief?.value===prior.value&&week(s)>Math.floor(prior.at/10080)&&last['recall:'+prior.value]===undefined&&recallMemory(s,id,'player',{topic:'routine-scene',limit:3}).some(m=>m.fact?.value===prior.value)?P.recallExchange(prior.value):null;
 if(recalled){
  addLines(d,recalled);d.routine='recall:'+prior.value;mark(s,id,{id:d.routine,pack:'interest'});
  const result=resolveInteraction(s,'player',id,{group:'C',topic:'memory',tags:['care','recognition'],clarity:85,relevantMemory:true},{source:'encounter-policy',key:'encounter:'+id+':'+d.started,scale:.2,affinityDelta:2,detail:'이전 일상 대화 회상'});
  d.delta=result?.delta||0;closePolicy(d,'complete');api.advance(s,4);return d;
 }
 const candidates=P.routineCandidates(id,{...c,mood:moodLabel(s,id)}),oldest=Math.min(...candidates.map(t=>last[t.id]??-1));
 const eligible=candidates.filter(t=>!terminal.has(responsePlan(s,id,'player',{group:t.group,topic:t.topic,motive:input.motive,tags:input.tags,clarity:85,sensitivity:10}).pattern));
 const chosen=topicPlan(s,id,'player',eligible.filter(t=>(last[t.id]??-1)===oldest),history(s,id).mix);
 if(chosen){
  mark(s,id,chosen);d.routine=chosen.id;
  addLines(d,P.routineExchange(chosen,c));
  const result=resolveInteraction(s,'player',id,{...input,group:chosen.group,topic:chosen.topic},{source:'encounter-policy',key:'encounter:'+id+':'+d.started,scale:.2,affinityDelta:chosen.id.startsWith('S08/')?0:2,detail:'가벼운 안부: '+chosen.id,fact:c.known?{key:'routine-scene',value:chosen.id}:undefined,sensitivity:10});
  d.delta=result?.delta||0;
 }else addLines(d,P.routineFallback(id,c));
 closePolicy(d,'complete');api.advance(s,c.known?4:2);return d;
}
export function choices(d){
 if(d?.policy&&d.phase==='intent')return d.intents.map(intent=>({text:P.INTENTS[intent],intent}));
 if(d?.phase==='legacy'){
  const variants=d.policy?{'father-start':['축구부터 할래.','도장부터 도울게.'],'father-dojo':['자세를 배울래.','오늘은 가볍게 할게.'],'father-next':['내 선택을 믿어 줘.','조금 더 생각해 볼게.'],'cc-meet':d.context.known?['반가워, CC.','앞으로 잘 부탁해.']:null}[d.legacy.id]:null;
  return variants?d.legacy.choices.map((c,i)=>({...c,text:variants[i]||c.text})):d.legacy.choices;
 }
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
  for(const l of n.lines)append(d,l.who,l.text,l.expression);
  if(n.type==='end'){finish(d,'complete');break;}
  if(n.type==='switch'){
   const next=d.visited.length<2&&!d.policy?pickTopic(s,d.npc,d.channel,d.visited):null;
   if(next){enter(s,d,next);continue;}
   finish(d,'complete');break;
  }
  if(n.type==='opinion'||n.type==='decision'){
   const safe=d.policy&&n.type==='opinion'?{'authored-lucia-shirt':{opening:0},'pack-lucia-lucia_020':{opening:0},'pack-lucia-lucia_027':{opening:1},'pack-lucia-add_lucia_03_001':{opening:0}}[t.id]?.[d.node]:undefined;
   const ch=Number.isInteger(safe)?n.choices[safe]:null;
   if(ch&&!ch.fact&&!ch.appointment){append(d,'me',ch.text);d.node=ch.next;continue;}
   d.phase='choice';break;
  }
  d.node=n.next;
 }
 if(d.phase==='auto')finish(d,'limit');
}
export function step(s,index,api,expected){
 const d=s.dialogueSession;
 if(!d||!Number.isInteger(index)||!['legacy','choice','intent'].includes(d.phase))return null;
 if(expected!==undefined&&expected!==token(d))return null;
 const ch=choices(d)[index];if(!ch)return null;
 if(d.policy&&d.phase==='intent')return stepIntent(s,d,ch,api);
 if(d.phase==='legacy'){
  const old=s.talkBudget?.[d.npc],count=old?.week===week(s)?old.count:0;
  const result=api.respond(s,d.legacy,index);if(!result)return null;
  append(d,'me',ch.text);d.expression=reactionExpression(result.plan,moodExpression(moodLabel(s,d.npc)));append(d,'npc',result.reply);d.delta=result.delta;d.appointment=!!result.appointment;
  const rewarded=s.talkBudget?.[d.npc]?.week===week(s)&&s.talkBudget[d.npc].count>count;
  const extend=d.legacy.kind!=='event'&&!result.exhausted&&!d.appointment&&rewarded&&
   (ch.socialAction==='support'||ch.text==='잠깐 이야기할까?')&&result.reply===ch.reply&&api.available(s,d);
  const chosen=extend?pickTopic(s,d.npc,d.channel):null;
  if(chosen){enter(s,d,chosen);walk(s,d);}else finish(d,'legacy-complete');
  if(d.policy&&d.phase==='end')closePolicy(d,d.reason);
 }else{
  const t=byId.get(d.topic),n=t.nodes[d.node];
  // Availability is checked again after the legacy ten-minute time advance.
  if(!api.available(s,d)){append(d,'npc',CONTENT.closing[d.npc]);if(d.policy)closePolicy(d,'busy');else finish(d,'busy');return d;}
  // A direct authored scene consumes the ordinary weekly slot on the first meaningful response.
  // Opening or closing it without a response cannot farm affinity or memory.
  if(d.direct&&['bye','beta-bye'].includes(ch.next)){append(d,'me',ch.text);d.node=ch.next;d.phase='auto';walk(s,d);return d;}
  if(d.direct&&!d.appraisedTopics.length){
   if(!api.consume(s,d,ch)){finish(d,'exhausted');return d;}
   mark(s,d.npc,t);
  }
  append(d,'me',ch.text);
  const input={group:t.group,topic:t.topic,tags:ch.tags,clarity:ch.clarity??85,sensitivity:t.sensitivity??20,needOpinion:n.type==='opinion',needDecision:n.type==='decision',relevantMemory:!!t.memory};
  const plan=responsePlan(s,d.npc,'player',input);d.expression=reactionExpression(plan,moodExpression(moodLabel(s,d.npc)));
  // Up to two distinct topic appraisals per rewarded session; never extra affinity.
  if(!d.appraisedTopics.includes(t.id)){
   const result=resolveInteraction(s,'player',d.npc,input,{explicit:true,key:'dialogue:'+d.npc+':'+d.started+':'+t.id,source:'dialogue-graph',scale:.2,affinityDelta:0,detail:ch.text,...(ch.fact?{fact:ch.fact,sensitivity:20}: {})});
   if(result)d.appraisedTopics.push(t.id); 
  }
  if(d.direct&&terminal.has(plan.pattern)&&!t.nodes.boundary){
   append(d,'npc',CONTENT.closing[d.npc]);finish(d,'boundary');api.advance(s,2);return d;
  }
  const blocked=terminal.has(plan.pattern)&&!!t.nodes.boundary;
  d.node=blocked?'boundary':ch.reactions?.[plan.pattern]||ch.next;
  d.phase='auto';walk(s,d);
  api.advance(s,2);
  if(d.phase==='end'&&n.type==='decision'&&ch.appointment&&!blocked&&d.reason==='complete')d.appointment=true;
  if(d.policy&&d.phase==='end')closePolicy(d,d.reason);
 }
 return d;
}
export const token=d=>d.phase+':'+(d.node??'')+':'+d.transcript.length;
export function close(s){const d=s.dialogueSession;if(!d)return null;delete s.dialogueSession;return d;}
export function restoreSession(s){
 const d=s.dialogueSession;if(!d)return null;
 const t=byId.get(d.topic);
 const ok=d.schema===1&&ids.has(d.npc)&&Number.isFinite(d.started)&&d.started<=s.minute&&
 ['legacy','choice','end','intent'].includes(d.phase)&&['phone','street','in-person'].includes(d.channel)&&
 typeof d.title==='string'&&Number.isFinite(d.delta)&&typeof d.appointment==='boolean'&&
 d.legacy?.npc===d.npc&&Array.isArray(d.legacy.choices)&&Array.isArray(d.visited)&&d.visited.length<=2&&Array.isArray(d.appraisedTopics)&&d.appraisedTopics.length<=2&&
 Array.isArray(d.transcript)&&d.transcript.length<=80&&(d.policy?d.transcript.every(l=>['npc','me','system'].includes(l.who)&&typeof l.text==='string'&&l.text.length>0):linesOK(d.transcript))&&
 (d.phase!=='choice'||(t?.npc===d.npc&&['opinion','decision'].includes(t.nodes[d.node]?.type)))&&
 (d.phase!=='legacy'||d.legacy.choices.length>0)&&
 (d.phase!=='intent'||d.policy===true&&Array.isArray(d.intents)&&d.intents.length>0&&d.intents.every(x=>Object.hasOwn(P.INTENTS,x)))&&
 (!d.policy||d.context&&['family','respect','formal','peer','friend'].includes(d.context.register)&&typeof d.context.known==='boolean');
 if(!ok||(d.direct&&(!t?.authored||t.npc!==d.npc))){delete s.dialogueSession;return null;}
 if(!Number.isInteger(d.displayed)||d.displayed<1||d.displayed>d.transcript.length)delete d.displayed;
 return d;
}



