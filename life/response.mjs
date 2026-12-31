import {EMOTIONS,PATTERNS,APPRAISALS,DOMAIN,OUTCOME_INPUT,SUBJECTS,PACK_WEIGHTS} from './situations.mjs?v=30';
const clamp=(n,a=0,b=100)=>Math.max(a,Math.min(b,n));
const round=n=>Math.round(n*10)/10, v=(x,k,d=0)=>Number.isFinite(x?.[k])?x[k]:d;
export const stableHash=str=>{let h=2166136261;for(const c of String(str))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
// Canonical seven-dimensional view of the existing save coordinates: no duplicate persistent meters.
export function seven(c){
 const p=c.personal||{},m=c.moment||{},d=c.accumulated||{},r=c.perception||{};
 const raw={
  joy:[v(p,'joy'),v(m,'warmth'),18],
  anger:[v(p,'anger'),Math.max(v(m,'irritation'),v(d,'resentment')),120*24],
  sorrow:[Math.max(v(p,'sadness'),v(m,'hurt')),Math.max(v(d,'resentment')*.5,v(d,'longing')*.6),120*24],
  pleasure:[clamp(v(p,'joy')*.55+v(m,'warmth')*.45),v(d,'attachment'),48],
  love:[Math.max(v(m,'warmth')*.65,v(d,'love')),Math.max(v(d,'attachment'),v(d,'love')),120*24],
  aversion:[Math.max(v(m,'irritation'),v(m,'hurt')*.55),Math.max(v(d,'resentment'),v(r,'conflict')),120*24],
  desire:[Math.max(v(m,'hope'),v(d,'longing'),v(p,'anxiety')*.4),Math.max(v(d,'longing'),v(r,'attraction')*.7),120*24]
 };
 return Object.fromEntries(EMOTIONS.map(k=>[k,{intensity:round(clamp(raw[k][0])),depth:round(clamp(raw[k][1])),halfLifeHours:raw[k][2]}]));
}
export function domainFor(group,topic){
 if(['romance','affection','relationship','jealousy'].includes(topic))return 'romance';
 if(['family'].includes(topic))return 'family';if(['finance','economy'].includes(topic))return 'finance';
 if(topic==='school')return 'school';if(group==='A'||['career','achievement','failure','life_event'].includes(topic))return 'career';
 return group==='C'||group==='E'?'social':'general';
}
export function learnedTemperament(c,bank,domain){
 const p=c.temperament||{},prior=v(p,'initiative',50),base=100-prior;
 const experience=bank?.learning?.[domain]||0;
 // bounded evidence-specific learning; personality remains anchored.
 const correction=clamp(experience*(.55+base/100),-18,18);
 return {caution:round(clamp(base+correction)),selfConfidence:round(clamp(prior-correction*.65)),threshold:round(clamp(45+(base-50)*.4+correction)),risk:round(clamp(prior-correction))};
}
export function learn(bank,domain,lesson,impact){
 if(!DOMAIN.includes(domain)||!Number.isFinite(lesson)||!Number.isFinite(impact))return;
 bank.learning??={};
 bank.learning[domain]=round(clamp(v(bank.learning,domain)*.985+clamp(lesson,-1,1)*clamp(impact,0,10)*.3,-15,15));
}
export function disclosure(c,{sensitivity=50,privacy=50,topic='daily',group='E'}={},bank){
 const r=c.perception||{},p=c.temperament||{},m=c.moment||{},d=c.accumulated||{},self=c.personal||{};
 const range=clamp(v(r,'trust')*.50+v(r,'respect')*.20+v(r,'affinity')*.23+v(p,'empathy')*.07);
 const desire=clamp(v(self,'sadness')*.4+v(self,'anxiety')*.25+v(m,'warmth')*.3+v(p,'initiative')*.25);
 const inhibit=clamp(v(m,'hurt')*.35+v(self,'anger')*.28+v(d,'resentment')*.25+v(r,'conflict')*.25+learnedTemperament(c,bank,domainFor(group,topic)).caution*.18+privacy*.2);
 const score=clamp(range+desire*.45-inhibit*.45-sensitivity*.18);
 return {range:round(range),desire:round(desire),inhibit:round(inhibit),maxDepth:Math.max(1,Math.min(6,1+Math.floor(score/17)))};
}
export function planReaction(c,input={},bank){
 const group=SUBJECTS[input.group]?input.group:'E',topic=SUBJECTS[group].includes(input.topic)?input.topic:SUBJECTS[group][0];
 const tags=(input.tags||[]).filter(x=>APPRAISALS.includes(x)),r=c.perception||{},p=c.temperament||{},d=c.accumulated||{},m=c.moment||{},self=c.personal||{};
 const em=seven(c),domain=domainFor(group,topic),learning=learnedTemperament(c,bank,domain),clarity=clamp(input.clarity??60);
 const emotionalBias=v(r,'conflict')*.25+v(d,'resentment')*.22+v(d,'jealousy')*.17;
 const scores=Object.fromEntries(APPRAISALS.map(k=>[k,10]));
 for(const k of tags)scores[k]+=clarity*.7;
 scores.interest+=v(r,'affinity')*.15;scores.care+=v(r,'trust')*.19;scores.trust+=v(r,'trust')*.18;
 scores.discomfort+=clamp((input.sensitivity??20)-v(r,'trust'))*.4+v(m,'hurt')*.18;
 scores.distrust+=emotionalBias+Math.max(0,40-v(r,'trust'))*.4;scores.threat+=emotionalBias*.65;
 scores.uncertainty+=(100-clarity)*.52+learning.caution*.14;scores.neutral+=(100-clarity)*.15;
 const ranked=Object.entries(scores).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
 const interpretations=ranked.slice(0,3).map(([id,score])=>({id,score:round(clamp(score))}));
 const perceived=interpretations[0].id;
 // This is calibration against supplied observable intent tags, not mind reading.
 const match=tags.includes(perceived),understanding=tags.length?clamp(clarity*.63+v(p,'empathy')*.25+v(r,'affinity')*.1-emotionalBias*.45):0;
 const misunderstanding=tags.length&&!match?clamp((100-understanding)*.65+emotionalBias*.5):0;
 const confidence=clamp(clarity*.45+learning.selfConfidence*.38+v(r,'trust')*.15+Math.abs(emotionalBias)*.08);
 const attitude=understanding<20?'reserve':confidence<learning.threshold?'check':v(m,'hurt')>50?'avoid':v(d,'resentment')>60?'deny':'acknowledge';
 const reveal=disclosure(c,{...input,group,topic},bank),bad=['distrust','disrespect','control','threat','exploitation','rejection','indifference','discomfort'].includes(perceived);
 let motive=input.motive|| (bad?'adjust_relation':group==='C'?'maintain_relation':group==='A'?'care':group==='B'?'self_expression':group==='D'?'information':'social');
 let pattern='light_ack';
 if(input.busy)pattern='farewell';
 else if(perceived==='discomfort')pattern='explain_boundary';
 else if(bad)pattern=v(r,'conflict')+v(m,'irritation')>60?'confront':confidence<learning.threshold?'clarify':v(p,'initiative')<40?'withdraw':'explain_boundary';
 else if(topic==='reconciliation')pattern='repair';
 else if(topic==='match_success'||topic==='achievement')pattern='celebrate';
 else if(['match_failure','injury','concern','failure'].includes(topic))pattern=v(r,'trust')>=45?'comfort':'practical_help';
 else if(perceived==='difference')pattern='disagree_with_care';
 else if(confidence<learning.threshold)pattern='clarify';
 else if(topic==='affection'&&input.romanceEligible&&v(r,'attraction')>=12)pattern='explore_affection';
 else if(input.relevantMemory)pattern='recall';
 else if(input.sharedExperience&&reveal.maxDepth>=3)pattern='share_experience';
 else if(input.needDecision)pattern='practical_help';
 const selected=PATTERNS.find(x=>x.id===pattern);
 const defense=bad||attitude==='avoid',initiative=v(p,'initiative',50);
 const expression={strategy:defense?(initiative>=65?'direct':'avoid'):confidence<learning.threshold?'probe':initiative>=65?'direct':initiative<40?'indirect':'direct',
 strength:em.anger.intensity>=65?'exaggerated':initiative<40?'restrained':'normal',
 technique:defense?'plain':initiative>=70&&em.pleasure.intensity>=35?'humor':initiative<40?'hint':'plain',
 tone:defense?(initiative>=65?'sharp':'cool'):initiative<40?'shy':pattern==='celebrate'?'playful':'warm',
 nonverbal:defense?'pause':initiative<40?'gaze':'none'};
 return {group,topic,domain,emotions:em,interpretations,understanding:round(understanding),misunderstanding:round(misunderstanding),confidence:round(confidence),attitude,motive,expression,disclosure:reveal,pattern:selected.id,reaction:selected.reaction,flow:selected.flow,beats:selected.beats.slice(),depth:Math.min(selected.depth,reveal.maxDepth),intervention:input.needDecision?'decision':input.needOpinion?'opinion':'automatic'};
}
export function memoryImpact(c,event,plan){
 const strength=clamp((Math.abs(event.valence||0)*13)+(event.impact??0));
 const depth=clamp(((v(c.perception,'trust')+v(c.perception,'affinity'))*.24+v(c.accumulated,'attachment')*.18)*Math.min(1,strength/30)+(event.depth??0));
 const importance=round(clamp(Math.max(strength*.085,depth*.08,strength*.05+depth*.04),0,10));
 return {impact:round(strength),depth:round(depth),importance,retentionDays:importance>=8?36500:importance>=5?1825:importance>=2.5?365:30,interpretation:plan?.interpretations?.[0]?.id||'neutral'};
}
export function actionPlan(c,{desire=50,busy=false,available=true,domain='social'}={},bank){
 const p=c.temperament||{},r=c.perception||{},m=c.moment||{},d=c.accumulated||{};
 const t=learnedTemperament(c,bank,domain),drive=clamp(desire*.55+v(p,'initiative')*.28+v(d,'longing')*.17),brake=clamp(t.caution*.3+v(r,'conflict')*.32+v(m,'hurt')*.25+(busy?50:0));
 const net=drive-brake;
 return {drive:round(drive),brake:round(brake),action:!available?'substitute':busy?'delay':net>=40?'direct':net>=25?'indirect':net>=10?'probe':net>=0?'conditional':net>=-10?'delay':net>=-25?'suppress':'abandon'};
}
export function chooseTopic(c,candidates,bank,now,mix={}){
 const week=Math.floor(now/(7*1440)),total=Object.values(mix).reduce((a,b)=>a+(Number.isFinite(b)?b:0),0);
 return candidates.filter(x=>x&&SUBJECTS[x.group]?.includes(x.topic)&&(x.repeat||x.lastWeek!==week))
 .map(x=>({...x,score:(x.urgency??0)*.3+(x.importance??0)*.3+(x.desire??0)*.2+(x.unresolved?15:0)+disclosure(c,x,bank).maxDepth*2+(PACK_WEIGHTS[x.pack]?(PACK_WEIGHTS[x.pack]-(total?(mix[x.pack]||0)/total*100:0))*.2:0)}))
 .sort((a,b)=>b.score-a.score||String(a.id).localeCompare(String(b.id)))[0]||null;
}
export const outcomeInput=outcome=>OUTCOME_INPUT[outcome]||OUTCOME_INPUT.chat;

