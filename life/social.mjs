// Character causality: source personality -> appraisal -> emotion/memory -> decision -> result.
import {DB,npcStatus as scheduled,canSchedule,syncLife} from './life-schedule.mjs?v=30';
import {ensurePsychology,applyPsychology,setPersonal,coordinates} from './psychology.mjs?v=30';
import {recall} from './memory.mjs?v=30';
import {pairState,progress,signal,agreement,describe} from './relationship.mjs?v=30';
import {planReaction,outcomeInput,memoryImpact,actionPlan,learn,chooseTopic} from './response.mjs?v=30';
import {knowledge,receive,belief,exchange} from './knowledge.mjs?v=30';
const source=new URL('./personality.json?v=30',import.meta.url);
export const PERSONALITY=source.protocol==='file:'?JSON.parse(await (await import('node:fs/promises')).readFile(source,'utf8')):await fetch(source).then(r=>{if(!r.ok)throw Error('Personality DB '+r.status);return r.json()});
import {CORE_IDS,ALL_IDS,BETA_NPCS,betaById} from './beta-roster.mjs?v=30';
export const IDS=ALL_IDS;
const NPC=IDS.slice(1),people=new Map(DB.people.map(p=>[p.id,p])),DAY=1440,epoch=Date.parse(DB.referenceDate+'T00:00:00Z');
const clamp=n=>Math.max(0,Math.min(100,Math.round(n*10)/10));
const finite=(n,d=0)=>Number.isFinite(n)?n:d;
const key=(a,b)=>a+'>'+b;
const between=(a,b)=>a!==b&&IDS.includes(a)&&IDS.includes(b);
const hash=x=>{let h=2166136261;for(const c of x)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
const jitter=(tag,span=10)=>(hash(tag)%1001/1000-.5)*span;
const baseline={joy:35,sadness:8,anger:5,anxiety:12};
const DEFAULT_REL={affinity:10,trust:25,respect:35,conflict:0,interest:0};
const relationship=(a,b)=>people.get(a)?.relationships.find(r=>r.target===b)?.type||'acquaintance';
function age(id,t){
 const b=people.get(id)?.profile.birth;if(!b)return -1;
 const d=new Date(epoch+t*60000),year=d.getUTCFullYear();
 // Unknown date: don't grant adult status before the entire birth-year anniversary has elapsed.
 return year-b.year-(!b.month||!b.day?1:Number(d.getUTCMonth()+1<b.month||(d.getUTCMonth()+1===b.month&&d.getUTCDate()<b.day)));
}
export function profile(id,t=0){
 const beta=betaById(id),sourceId=PERSONALITY.active[id]||beta?.source;
 const raw=PERSONALITY.profiles[sourceId]||(id==='guillermo'?{mbti:'ESTJ',personality:'직설적, 다혈질, 선수 보호'}:{}),type=raw.mbti||'',desc=raw.personality||'',values=raw.values||{};
 const adult=age(id,t)>=18;
 // Non-romantic temperament defaults derived from MBTI/trait text, not claimed source measurements.
 const outgoing=type[0]==='E'?76:type[0]==='I'?30:45;
 const initiative=clamp(outgoing+(/장난|능청|솔직/.test(desc)?9:0)-(/수줍/.test(desc)?9:0));
 const empathy=finite(values['공감'],/배려|가족|섬세|의리/.test(desc)?76:type[2]==='F'?65:50);
 const independence=finite(values['자율'],/솔직|자존심/.test(desc)?70:55);
 return {sourceId,mbti:raw.mbti??null,traits:desc,initiative,empathy,independence,
  achievement:finite(values['성취'],/승부욕|꿈/.test(desc)?74:55),stability:finite(values['안정'],/현실|가족/.test(desc)?70:55),
  adult,romance:!beta&&adult&&age(id,t)>=(raw.adult_romance_min_age||18)&&raw.romance_enabled?raw.adult_personality_fixed||null:null};
}
function initialRelation(s,a,b){
 const type=relationship(a,b),close=['parent','child','spouse','close_friend'].includes(type);
 const r={...DEFAULT_REL,type,memories:[],positive:0,negative:0,last:0};
 if(close){r.affinity=type==='close_friend'?62:78;r.trust=type==='close_friend'?62:78;r.respect=68;}
 if(b==='player'&&a!=='player'){r.affinity=clamp(finite(s.relations?.[a],r.affinity));r.trust=clamp(close?Math.max(50,r.affinity):20+r.affinity*.25);}
 if(a==='player'&&b!=='player')r.affinity=clamp(finite(s.relations?.[b],r.affinity));
 return r;
}
function empty(s){
 const relations={};for(const a of IDS)for(const b of IDS)if(a!==b)relations[key(a,b)]=initialRelation(s,a,b);
 return {schema:1,cursor:s.minute,relations,emotions:Object.fromEntries(NPC.map(n=>[n,{...baseline,at:s.minute}])),inbox:[],audit:[],lastDecision:{},recentKeys:[],lifeSeen:(s.life?.events||[]).map(e=>e.id),lifeEffects:[]};
}
function valid(x,s){
 return x?.schema===1&&Number.isFinite(x.cursor)&&x.cursor<=s.minute&&x.relations&&x.emotions&&Array.isArray(x.inbox)&&Array.isArray(x.audit)&&Array.isArray(x.recentKeys)&&Array.isArray(x.lifeSeen)&&Array.isArray(x.lifeEffects)&&x.lastDecision&&IDS.every(a=>IDS.every(b=>a===b||(()=>{const r=x.relations[key(a,b)];return r&&['affinity','trust','respect','conflict','interest','positive','negative','last'].every(k=>Number.isFinite(r[k]))&&Array.isArray(r.memories);})()))&&NPC.every(n=>x.emotions[n]&&Object.keys(baseline).every(k=>Number.isFinite(x.emotions[n][k]))&&Number.isFinite(x.emotions[n].at));
}
const checked=new WeakSet();
export function ensureSocial(s){
 const x=s.social;
 if(!x||typeof x!=='object'||!checked.has(x)||x.cursor>s.minute){
  if(x?.schema===1&&x.relations&&x.emotions){
   for(const a of IDS)for(const b of IDS)if(a!==b&&(!CORE_IDS.includes(a)||!CORE_IDS.includes(b)))x.relations[key(a,b)]??=initialRelation(s,a,b);
   for(const n of BETA_NPCS)x.emotions[n.id]??={...baseline,at:s.minute};
  }
  if(!valid(x,s))s.social=empty(s);
  ensurePsychology(s,IDS,s.social.relations);knowledge(s);
  for(let i=0;i<IDS.length;i++)for(let j=i+1;j<IDS.length;j++)pairState(s.social.psyche,IDS[i],IDS[j],s.social.relations[key(IDS[i],IDS[j])]);
  checked.add(s.social);
 }
 return s.social;
}
export function relation(s,a,b){return between(a,b)?ensureSocial(s).relations[key(a,b)]:null;}
export function mood(s,id,t=s.minute){
 const e=ensureSocial(s).emotions[id];if(!e)return {...baseline};
 const factor=2**(-Math.max(0,t-e.at)/(18*60));
 return Object.fromEntries(Object.entries(baseline).map(([k,v])=>[k,clamp(v+(e[k]-v)*factor)]));
}
export function moodLabel(s,id){
 const m=mood(s,id);
 if(m.anger>=35)return '불쾌함';if(m.anxiety>=35)return '긴장함';if(m.sadness>=35)return '속상함';if(m.joy>=55)return '기분 좋음';return '평온함';
}
function affect(s,id,deltas,t){
 if(id==='player')return;const e={...mood(s,id,t),at:t};
 for(const [k,v] of Object.entries(deltas))e[k]=clamp(e[k]+v);const l=ensureSocial(s);l.emotions[id]=e;setPersonal(l.psyche,id,t,deltas);
}
function recentBias(r,t){
 return r.memories.slice(-8).reduce((sum,m)=>sum+finite(m.valence)*Math.max(0,1-(t-m.at)/(14*DAY)),0);
}
function push(a,v,max){a.push(v);if(a.length>max)a.splice(0,a.length-max);}
export function decide(s,actor,target,action,context={}){
 if(!between(actor,target))return {accepted:false,reason:'invalid',score:0};
 const r=relation(s,target,actor),p=profile(target,s.minute),m=mood(s,target),t=s.minute;
 const long=ensureSocial(s).psyche.edges[key(target,actor)];
 const deep=long.accumulated.resentment*2**(-Math.max(0,t-long.accumulated.at)/(120*DAY));
 const memory=recentBias(r,t)+Math.max(-2,Math.min(2,(long.memory.positive-long.memory.negative)/50)),kind=action==='invite'?4:action==='call'?0:action==='romantic_interest'?-20:8;
 const busy=!!context.busy;
 const adultBias=action==='romantic_interest'&&p.romance?((p.romance.adult_openness||50)-50)*.15+((p.romance.affection||50)-50)*.10:0;
 const score=clamp(28+adultBias+(action==='romantic_interest'?r.interest*.12:0)+r.affinity*.36+r.trust*.19+r.respect*.05-r.conflict*.55+(p.initiative-50)*.17+(p.empathy-50)*.11+(p.independence-50)*(action==='invite'?-.12:0)+(m.joy-35)*.17-m.anger*.18-m.anxiety*.12+memory*1.8-deep*.10+kind+jitter(actor+'|'+target+'|'+action+'|'+Math.floor(t/180),8)-(busy?45:0));
 const threshold=action==='invite'?41:action==='romantic_interest'?65:35;
 if(action==='romantic_interest'&&(target==='player'||!romanceEligible(s,actor,target)||r.affinity<50||r.trust<45||t<long.route.blockedUntil||t<ensureSocial(s).psyche.edges[key(actor,target)].route.blockedUntil))return {accepted:false,score,reason:'boundary',memory};
 return {accepted:!busy&&score>=threshold,score,reason:busy?'busy':score>=threshold?'accept':r.conflict>25?'conflict':'hesitant',memory};
}
const outcomeSpec={
 support:{a:2,t:2.7,r:1.8,c:-1.5,v:2,e:{joy:7,sadness:-2,anxiety:-3}},
 chat:{a:1,t:1,r:.6,c:-.4,v:1,e:{joy:4,anxiety:-1}},
 respect:{a:0,t:.8,r:1.5,c:-.5,v:.5,e:{anxiety:-2,joy:1}},
 dismiss:{a:-2,t:-2.2,r:-1.4,c:3,v:-2,e:{anger:8,sadness:4}},
 kept:{a:3,t:5,r:2,c:-2,v:3,e:{joy:9,anxiety:-4}},
 missed:{a:-3,t:-6,r:-2,c:5,v:-3,e:{sadness:8,anger:5,anxiety:3}},
 apology:{a:1,t:2,r:2,c:-5,v:2,e:{anger:-9,sadness:-3,joy:3}},
 declined:{a:0,t:0,r:0,c:0,v:0,e:{}},
 proposal_declined:{a:0,t:0,r:0,c:0,v:-.3,e:{sadness:3,joy:-1}},
 cancelled:{a:0,t:-.5,r:0,c:.5,v:-.5,e:{sadness:2}},
 accepted:{a:0,t:1,r:.6,c:-.5,v:1,e:{joy:3,anxiety:-1}},
 conflict:{a:-1,t:-2,r:-1,c:3,v:-2,e:{anger:6,sadness:3}},
 shared_interest:{a:2,t:1,r:2,c:-.5,v:2,e:{joy:5}},
 jealousy:{a:0,t:-1,r:0,c:2,v:-2,e:{anxiety:5,sadness:3}},
 reassure:{a:1,t:2,r:1,c:-2,v:2,e:{anxiety:-6,joy:3}},
 betrayal:{a:-6,t:-15,r:-8,c:15,v:-5,e:{anger:15,sadness:15}},
 romantic_interest:{a:1,t:1,r:0,c:0,v:1,e:{joy:4,anxiety:2}}
};
// One directed appraisal plus the counterpart's independent response to that outcome.
// No NPC decision changes what the player chooses or forces romance.
export function recordOutcome(s,actor,target,outcome,opts={}){
 if(!between(actor,target)||!outcomeSpec[outcome])return null;
 const l=ensureSocial(s),t=s.minute,tag=opts.key||null;
 if(tag&&l.recentKeys.includes(tag))return null;
 if(outcome==='romantic_interest'&&!decide(s,actor,target,outcome).accepted)return null;
 if(tag)push(l.recentKeys,tag,256);
 const spec=outcomeSpec[outcome],p=profile(target,t),r=relation(s,target,actor),back=relation(s,actor,target);
 const coord=psychology(s,target,actor,false),bank=l.psyche.edges[key(target,actor)].memory;
 const input={...outcomeInput(outcome),...(opts.input||{}),romanceEligible:romanceEligible(s,actor,target)};
 const plan=target==='player'?null:planReaction(coord,input,bank);
 const before={affinity:r.affinity,trust:r.trust,respect:r.respect,conflict:r.conflict};
 const scale=Math.max(0,Math.min(3,finite(opts.scale,1))),temper=spec.v<0?1+(100-p.stability)/200:1+(p.empathy-50)/180;
 const da=finite(opts.affinityDelta,spec.a*scale);
 const change=(edge,mult,affinity)=>{edge.affinity=clamp(edge.affinity+affinity);edge.trust=clamp(edge.trust+spec.t*scale*mult);edge.respect=clamp(edge.respect+spec.r*scale*mult);edge.conflict=clamp(edge.conflict+spec.c*scale*mult);edge.last=t;edge.positive=clamp(edge.positive+Math.max(0,spec.v)*scale);edge.negative=clamp(edge.negative+Math.max(0,-spec.v)*scale);push(edge.memories,{at:t,outcome,valence:spec.v*scale,source:opts.source||'social'},24);};
 change(r,temper,da);
 // Counterpart receives only a smaller observable relationship signal, not a simulated player feeling.
 const reverseAffinity=actor==='player'?da*.45:da*.65;
 change(back,.55,reverseAffinity);
 if(outcome==='romantic_interest'){
  r.interest=clamp(r.interest+Math.max(1,(profile(target,t).romance?.affection??50)/35));
  // An explicit expression by the actor is evidence, not inferred player emotion.
  back.interest=clamp(back.interest+5);
  signal(l.psyche,actor,target,t,'interest',true);
  // Receiving an expression is not a reciprocal signal.
 }
 affect(s,target,Object.fromEntries(Object.entries(spec.e).map(([k,v])=>[k,v*scale*temper])),t);
 if(actor!=='player')affect(s,actor,Object.fromEntries(Object.entries(spec.e).map(([k,v])=>[k,v*scale*.45])),t);
 const romantic=romanceEligible(s,actor,target);
 if(romantic&&['shared_interest','betrayal','reassure'].includes(outcome)){
  if(target!=='player')r.interest=clamp(r.interest+spec.v*scale*(p.empathy/100+.4));
  if(actor!=='player')back.interest=clamp(back.interest+spec.v*scale*.35);
 }
 const memory=memoryImpact(coord,{valence:spec.v*scale,impact:opts.impact,depth:opts.depth},plan);
 const importance=Math.max(opts.importance??(opts.source==='story'?4:Math.abs(spec.v*scale)),memory.importance);
 const retentionDays=importance>=8?36500:importance>=5?1825:importance>=2.5?365:30;
 if(opts.lesson!=null&&plan)learn(bank,plan.domain,opts.lesson,importance);
 const evidence={...memory,retentionDays,outcome,romanticContext:romantic&&(r.interest>=8||outcome==='romantic_interest'),source:opts.source||'social',topic:opts.topic||outcome,valence:spec.v*scale,importance,fact:opts.fact,detail:opts.detail};
 applyPsychology(l.psyche,target,actor,t,evidence,p);
 // The reverse edge records an observed encounter, with lower weight; private facts are not copied.
 applyPsychology(l.psyche,actor,target,t,{...evidence,romanticContext:romantic&&back.interest>=8,fact:undefined,valence:spec.v*scale*.45},profile(actor,t));
 if(opts.fact&&target!=='player')receive(s,target,{key:opts.fact.key,value:opts.fact.value,source:actor,subject:actor,method:'testimony',sensitivity:opts.sensitivity??55,secret:!!opts.secret,importance:importance*10},coord,{access:80});
 refreshRoutes(s,actor,target);
 if(target!=='player'&&actor==='player')s.relations[target]=r.affinity;
 if(target==='player'&&actor!=='player')s.relations[actor]=back.affinity;
 const entry={at:t,actor,target,outcome,source:opts.source||'social',decision:opts.decision||null,before,after:{affinity:r.affinity,trust:r.trust,respect:r.respect,conflict:r.conflict},emotion:target==='player'?null:mood(s,target,t),reaction:plan?.pattern??null};
 push(l.audit,entry,180);return {entry,delta:Math.round((r.affinity-before.affinity)*10)/10,plan};
}
// Only explicitly eligible source characters, adults, and non-family pairs.
export function romanceEligible(s,a,b){
 if(!between(a,b)||!profile(a,s.minute).adult||!profile(b,s.minute).adult)return false;
 if(relationship(a,b)!=='acquaintance'||relationship(b,a)!=='acquaintance')return false;
 return a==='player'?!!profile(b,s.minute).romance:b==='player'?!!profile(a,s.minute).romance:!!(profile(a,s.minute).romance&&profile(b,s.minute).romance);
}
function refreshRoutes(s,a,b){
 const q=ensureSocial(s).psyche,r=relation(s,a,b),back=relation(s,b,a),eligible=romanceEligible(s,a,b);
 progress(q,a,b,s.minute,r,back,eligible);progress(q,b,a,s.minute,back,r,eligible);
}
export function psychology(s,a,b,includeMemories=true){
 if(!between(a,b))return null;
 const q=ensureSocial(s).psyche;return coordinates(q,a,b,s.minute,relation(s,a,b),profile(a,s.minute),includeMemories);
}
export function recallMemory(s,a,b,filter={}){
 if(!between(a,b))return [];return recall(ensureSocial(s).psyche.edges[key(a,b)].memory,s.minute,filter);
}
export function knownFact(s,a,b,name){
 if(!between(a,b))return null;const facts=ensureSocial(s).psyche.edges[key(a,b)].memory.facts;return Object.hasOwn(facts,name)?{...facts[name]}:null;
}
export function responsePlan(s,observer,other,input={}){
 if(!between(observer,other)||observer==='player')return null;
 const c=psychology(s,observer,other,false),bank=ensureSocial(s).psyche.edges[key(observer,other)].memory;
 return planReaction(c,{...input,romanceEligible:romanceEligible(s,observer,other)},bank);
}
// New authored nodes call this after a player opinion/decision or an NPC utterance.
// It appraises the perceived meaning instead of attaching a fixed right/wrong reward.
export function resolveInteraction(s,actor,target,input,opts={}){
 if(!between(actor,target)||target==='player'||!input||((input.needDecision||input.needOpinion)&&actor==='player'&&!opts.explicit))return null;
 const plan=responsePlan(s,target,actor,input);
 const primary=plan.interpretations[0].id;
 const outcomes={interest:'chat',affection:'shared_interest',care:'support',recognition:'respect',trust:'reassure',closeness:'chat',difference:'respect',indifference:'dismiss',rejection:'declined',disrespect:'conflict',control:'conflict',threat:'conflict',distrust:'conflict',exploitation:'conflict',neutral:'respect',uncertainty:'respect',discomfort:'declined'};
 // A reaction is not consent; no automatic affection signal, proposal or relationship transition.
 return recordOutcome(s,actor,target,outcomes[primary]||'respect',{...opts,input,source:opts.source||'authored-response',topic:input.topic,scale:opts.scale??(.4+plan.interpretations[0].score/100)});
}
export function topicPlan(s,observer,other,candidates,mix={}){
 if(!between(observer,other)||observer==='player')return null;
 const c=psychology(s,observer,other,false),bank=ensureSocial(s).psyche.edges[key(observer,other)].memory;
 return chooseTopic(c,candidates,bank,s.minute,mix);
}
export function learnFromExperience(s,observer,other,domain,lesson,impact){
 if(!between(observer,other)||observer==='player')return false;
 learn(ensureSocial(s).psyche.edges[key(observer,other)].memory,domain,lesson,impact);return true;
}
function sourceContext(s,listener,source,report){
 const topic=report?.key||'',role=scheduled(s,source)?.role||'';
 const expertise=/match|football|team|transfer|coach|career/.test(topic)&&/축구|선수|지도|기자/.test(role)?78:50;
 let checked=0,correct=0;
 const book=knowledge(s).people[listener]||{};
 for(const item of Object.values(book).slice(-24)){
  const proof=item.reports.find(r=>r.verified);if(!proof)continue;
  const claim=item.reports.find(r=>r.source===source&&!r.verified);if(!claim)continue;
  checked++;if(claim.value===proof.value)correct++;
 }
 return {expertise,access:report?.subject===source?85:50,priorAccuracy:checked?((correct+2)/(checked+4))*100:50};
}
export function receiveInformation(s,listener,report,context={}){
 if(!IDS.includes(listener))return null;
 ensureSocial(s);
 const coord=between(listener,report?.source)?psychology(s,listener,report.source,false):null;
 return receive(s,listener,report,coord,{...sourceContext(s,listener,report?.source,report),...context});
}
export function knownInformation(s,id,key){if(!IDS.includes(id))return null;ensureSocial(s);return belief(s,id,key);}
export function inferInformation(s,id,fromKey,newKey,value){
 if(!IDS.includes(id)||id==='player'||fromKey===newKey)return null;
 const prior=knownInformation(s,id,fromKey);if(!prior||prior.status==='uncertain')return null;
 const best=prior.reports.filter(x=>x.value===prior.value).sort((a,b)=>b.weight-a.weight)[0];
 if(!best)return null;
 return receiveInformation(s,id,{key:newKey,value,subject:prior.subject,source:id,origin:best.origin,method:'inference',evidenceId:best.evidenceId+':inference:'+newKey,importance:prior.importance,sensitivity:best.sensitivity},{access:20,expertise:30});
}
export function recordWitness(s,observer,a,b,venue){
 if(!IDS.includes(observer)||observer===a||observer===b||!between(a,b))return null;
 const ordered=[a,b].sort(),id='seen:'+ordered.join(':')+':'+Math.floor(s.minute/DAY)+':'+venue;
 return receiveInformation(s,observer,{key:id,value:'together',subject:ordered.join(':'),source:observer,origin:observer,method:'direct',verified:true,importance:35,sensitivity:35,evidenceId:id+':'+observer});
}
export function reinterpretMemory(s,observer,other,id,interpretation){
 if(!between(observer,other)||observer==='player'||typeof interpretation!=='string'||interpretation.length>80)return false;
 const bank=ensureSocial(s).psyche.edges[key(observer,other)].memory;
 const events=[...bank.recent,...bank.milestones].filter(e=>e.id===id);if(!events.length)return false;
 for(const e of events){e.revisions??=[];if(e.revisions.some(r=>r.at===s.minute&&r.interpretation===interpretation))continue;e.revisions.push({at:s.minute,interpretation});if(e.revisions.length>8)e.revisions.shift();}
 return true;
}
export function relationshipState(s,a,b){
 if(!between(a,b))return null;
 const q=ensureSocial(s).psyche,p=pairState(q,a,b,relation(s,a,b));
 return {...describe(p,psychology(s,a,b),psychology(s,b,a)),since:p.since,history:p.history.map(x=>({...x})),proposal:p.proposal?{...p.proposal,consents:[...p.proposal.consents]}:null};
}
// For future authored dialogue nodes: a signal is explicitly expressed by its actor.
// NPC signals require their own readiness; a player signal is an explicit input only.
export function relationshipSignal(s,a,b,kind,accepted){
 if(!romanceEligible(s,a,b)||typeof accepted!=='boolean')return false;
 const q=ensureSocial(s).psyche,e=q.edges[key(a,b)],r=relation(s,a,b);
 const levels=['interest','explore','flirt','confirm'],i=levels.indexOf(kind);if(i<0)return false;
 if(accepted&&(s.minute<e.route.blockedUntil||i>0&&e.route.stage!==levels[i-1]&&e.route.stage!==kind))return false;
 if(accepted&&a!=='player'&&(r.trust<30||r.conflict>=30||r.affinity<35))return false;
 if(accepted&&e.route.signals[kind])return false;
 if(!signal(q,a,b,s.minute,kind,accepted))return false;
 if(accepted)r.interest=clamp(r.interest+[10,8,10,12][i]);
 refreshRoutes(s,a,b);return true;
}
// Consent is directional and expires; separate explicit call for each participant.
export function setRelationshipWish(s,a,b,wish){
 if(!between(a,b)||!['acquaintance','friend','dating','partner','married','end','undecided'].includes(wish))return false;
 if(['dating','partner','married'].includes(wish)&&!romanceEligible(s,a,b))return false;
 const e=ensureSocial(s).psyche.edges[key(a,b)];e.route.wish=wish;e.route.explicitWish=wish!=='undecided';return true;
}
export function relationshipAgreement(s,a,b,kind,accept){
 if(!between(a,b)||typeof accept!=='boolean')return false;
 const q=ensureSocial(s).psyche,r=relation(s,a,b);
 if(accept&&kind!=='end'&&a!=='player'&&(r.trust<45||r.conflict>=30))return false;
 const p=pairState(q,a,b,r);
 if(accept&&kind!=='end'&&p.proposal?.kind===kind&&p.proposal.consents.includes(b)){
  const other=relation(s,b,a),route=q.edges[key(b,a)].route;
  if(s.minute<route.blockedUntil||b!=='player'&&(other.trust<45||other.conflict>=30)||['dating','partner'].includes(kind)&&!['confirm','established'].includes(route.stage)){p.proposal=null;return false;}
 }
 return agreement(q,a,b,s.minute,r,romanceEligible(s,a,b),kind,accept);
}
export function rememberDecision(s,id,action,d){
 const l=ensureSocial(s);l.lastDecision[id]={...d,action,at:s.minute};return d;
}
export function lastDecision(s,id){return ensureSocial(s).lastDecision[id]||null;}
export function request(s,id,action,context={}){
 const d=rememberDecision(s,id,action,decide(s,'player',id,action,context));
 if(!d.accepted)recordOutcome(s,'player',id,'declined',{source:action,decision:d,key:'decline:'+id+':'+action+':'+Math.floor(s.minute/180)});
 return d;
}
export function pendingSocial(s){return ensureSocial(s).inbox.filter(i=>i.status==='pending'&&i.expires>=s.minute);}
export function finishSocial(s,id,accept){
 const x=pendingSocial(s).find(i=>i.id===id);if(!x)return null;
 x.status=accept?'accepted':'declined';
 recordOutcome(s,'player',x.npc,accept?'accepted':'proposal_declined',{source:'npc-proposal',key:x.id+':'+x.status});
 // A polite decline is not punished.
 return x;
}
// Appraise actual independent life milestones once. Legacy saves don't invent past emotions.
export function appraiseLife(s){
 const l=ensureSocial(s);
 for(const e of s.life?.events||[]){
  if(l.lifeSeen.includes(e.id)||!NPC.includes(e.npc))continue;
  l.lifeSeen.push(e.id);
  const changes=e.id==='david-retire'?{sadness:20,anxiety:12,joy:-8}:e.id==='cc-paris'||e.id==='ines-madrid'?{joy:17,anxiety:16}:e.id==='angelina-next'?{joy:12,anxiety:6}:{joy:14,anxiety:5};
  affect(s,e.npc,changes,s.minute);
  receiveInformation(s,e.npc,{key:'life:'+e.id,value:e.detail||e.phase,subject:e.npc,source:e.npc,method:'direct',verified:true,importance:70,sensitivity:55,evidenceId:'life:'+e.id});
  for(const n of NPC)if(n!==e.npc&&['parent','child','spouse','close_friend'].includes(relationship(n,e.npc))){
   affect(s,n,e.id==='david-retire'?{sadness:9,anxiety:6}:{joy:7,anxiety:3},s.minute);
  }
  push(l.lifeEffects,{id:e.id,npc:e.npc,at:s.minute,changes},30);
 }
}
function dailyTick(s,t){
 const l=ensureSocial(s),statuses=Object.fromEntries(NPC.map(n=>[n,scheduled(s,n)]));
 for(const i of l.inbox)if(i.status==='pending'&&i.expires<t)i.status='expired';
 const free=n=>statuses[n]&&!statuses[n].busy&&!statuses[n].transit;
 const day=Math.floor(t/DAY),slot=Math.floor(t%DAY/60);
 // Existing acquaintances only: co-location or established family/friend phone contact.
 for(let i=0;i<CORE_IDS.length-1;i++)for(let j=i+1;j<CORE_IDS.length-1;j++){
  const a=NPC[i],b=NPC[j],ra=relation(s,a,b),rb=relation(s,b,a),sa=statuses[a],sb=statuses[b];
  if(!free(a)||!free(b))continue;
  const same=sa.city===sb.city&&sa.place&&sa.place===sb.place,known=ra.type!=='acquaintance'||rb.type!=='acquaintance';
  if(!same&&!known)continue;
  if(!same&&hash(a+b+day+slot)%5!==0)continue;
  const initiator=hash(a+b+day+slot)%100<profile(a,t).initiative?a:b,target=initiator===a?b:a;
  const rr=relation(s,initiator,target),tm=mood(s,target),im=mood(s,initiator),action=rr.conflict>=18?(im.anger>=35&&profile(initiator,t).empathy<60?'conflict':'apology'):(tm.sadness>25||tm.anxiety>35)?'support':'chat';
  const d=decide(s,initiator,target,action);
  const result=d.accepted?action:'declined';
  // Small changes and diminishing affinity prevent daily saturation.
  const factor=.25*Math.max(.12,(100-relation(s,target,initiator).affinity)/100);
  recordOutcome(s,initiator,target,result,{source:same?'npc-meeting':'npc-call',scale:factor,decision:d,key:'npc:'+a+':'+b+':'+t});
  if(d.accepted){
   exchange(s,a,b,(observer,other)=>psychology(s,observer,other,false), (observer,other,report)=>sourceContext(s,observer,other,report));
   if(same)for(const w of CORE_IDS.slice(1))if(w!==a&&w!==b&&statuses[w]?.city===sa.city&&statuses[w]?.place===sa.place&&!statuses[w]?.transit)recordWitness(s,w,a,b,sa.place);
  }
 }
 // Player is never autonomously signed up for a meeting. Offer only when known/free.
 if(slot!==20)return;
 for(let i=0;i<CORE_IDS.length;i++)for(let j=i+1;j<CORE_IDS.length;j++)refreshRoutes(s,CORE_IDS[i],CORE_IDS[j]);
 for(const n of BETA_NPCS)if(s.met.includes(n.id))refreshRoutes(s,'player',n.id);
 for(const n of NPC){
  if(!s.met.includes(n)||!free(n)||l.inbox.some(i=>i.npc===n&&i.status==='pending'&&i.expires>=t))continue;
  const r=relation(s,n,'player'),p=profile(n,t);
  if(r.affinity<18||t-r.last<DAY/2||l.inbox.some(i=>i.npc===n&&t-i.at<3*DAY))continue;
  const action=actionPlan(psychology(s,n,'player',false),{desire:r.affinity,available:free(n)},l.psyche.edges[key(n,'player')].memory);
  if(['abandon','suppress','substitute','delay'].includes(action.action))continue;
  const chance=clamp((p.initiative*.36+r.affinity*.22+r.trust*.10-r.conflict*.4-mood(s,n).anger*.2)-8);
  if(hash(n+'proposal'+day)%100>=chance)continue;
  const when=[17,19,14].map(h=>(day+1)*DAY+h*60).find(at=>canSchedule(s,n,at));
  const kind=when&&statuses[n].city==='cadiz'&&hash(n+'kind'+day)%2===0?'invite':'contact';
  push(l.inbox,{id:'proposal:'+n+':'+day,npc:n,kind,at:t,expires:kind==='invite'?Math.min(t+2*DAY,when-30):t+2*DAY,when:kind==='invite'?when:null,place:kind==='invite'?'cafe':null,status:'pending'},40);
 }
}
// Step chronologically so schedule/phase changes are evaluated at the actual time,
// not at the destination of a multi-year skip. Legacy saves start at their own date.
export function advanceCausality(s,to,onTick=()=>{}){
 const l=ensureSocial(s),from=s.minute,ticks=new Map();
 // A missed appointment is processed at the first whole minute after its grace period.
 for(const a of s.appointments||[])if(a.status==='pending'&&Number.isFinite(a.at)){
  const t=Math.floor(a.at+60)+1;if(t>from&&t<=to)ticks.set(t,false);
 }
 for(let day=Math.floor(from/DAY);day<=Math.floor(to/DAY);day++)for(const hour of [0,13,20]){
  const t=day*DAY+hour*60;if(t>from&&t>l.cursor&&t<=to)ticks.set(t,hour!==0);
 }
 for(const [t,regular] of [...ticks.entries()].sort((a,b)=>a[0]-b[0])){
  s.minute=t;syncLife(s);appraiseLife(s);onTick();if(regular)dailyTick(s,t);l.cursor=t;
 }
 s.minute=to;syncLife(s);appraiseLife(s);onTick();l.cursor=to;
 for(const i of l.inbox)if(i.status==='pending'&&i.expires<to)i.status='expired';
}

