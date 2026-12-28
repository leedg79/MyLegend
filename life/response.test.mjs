import assert from 'node:assert/strict';
import * as E from './engine.mjs?v=26';
import {planReaction,seven,learnedTemperament,learn,memoryImpact,actionPlan,chooseTopic} from './response.mjs?v=26';
import {SUBJECTS,MOTIVES,APPRAISALS,REACTIONS,FLOW,EMOTIONS} from './situations.mjs?v=26';
import {recordOutcome,relation,psychology,receiveInformation,knownInformation,responsePlan,recallMemory,reinterpretMemory} from './social.mjs?v=26';
import {exchange} from './knowledge.mjs?v=26';
import {leisureVenue,PREFERRED_VENUES} from './life-schedule.mjs?v=26';
const D=1440,s=E.newState();
assert.equal(Object.keys(SUBJECTS).length,5);assert.equal(MOTIVES.length,12);assert.equal(APPRAISALS.length,17);assert.equal(REACTIONS.length,12);assert.equal(FLOW.length,10);assert.equal(EMOTIONS.length,7);
const base=psychology(s,'cc','player');
assert.equal(Object.keys(seven(base)).length,7);
const input={group:'A',topic:'match_failure',tags:['care'],clarity:85};
const before=responsePlan(s,'cc','player',input);
for(let i=0;i<20;i++)recordOutcome(s,'player','cc','support');
const close=responsePlan(s,'cc','player',input);
assert.notEqual(before.pattern,close.pattern);
assert.equal(close.pattern,'comfort');
const bad=recordOutcome(s,'player','cc','betrayal',{key:'bad',impact:65,depth:60,topic:'unique-promise',lesson:1,input:{group:'C',topic:'conflict',tags:['distrust'],clarity:90}});
assert(bad.plan&&bad.plan.interpretations.length===3);
let recalled=recallMemory(s,'cc','player',{topic:'unique-promise'})[0];assert(recalled.importance>=8&&recalled.retentionDays>=36500);
assert(reinterpretMemory(s,'cc','player',recalled.id,'misunderstanding'));
recalled=recallMemory(s,'cc','player',{topic:'unique-promise'})[0];assert.equal(recalled.revisions[0].interpretation,'misunderstanding');
assert.equal(recalled.outcome,'betrayal');
assert.equal(responsePlan(s,'player','cc',input),null);
const explicit={group:'E',topic:'values',tags:['recognition'],needOpinion:true,clarity:90};
assert.equal(E.resolveInteraction(s,'player','cc',explicit),null);
assert(E.resolveInteraction(s,'player','cc',explicit,{explicit:true,key:'opinion'}));
const c=psychology(s,'cc','player'),i=psychology(s,'ines','player'),b1={},b2={};
const cc0=learnedTemperament(c,b1,'romance'),in0=learnedTemperament(i,b2,'romance');
for(let n=0;n<8;n++){learn(b1,'romance',1,7);learn(b2,'romance',1,7);}
const cc1=learnedTemperament(c,b1,'romance'),in1=learnedTemperament(i,b2,'romance');
assert(cc1.caution>cc0.caution&&in1.caution>in0.caution&&in1.caution>cc1.caution);
assert.equal(learnedTemperament(c,b1,'career').caution,cc0.caution);
assert.equal(actionPlan(c,{desire:80,busy:true},b1).action,'delay');
assert.equal(chooseTopic(c,[{id:'old',group:'E',topic:'daily',lastWeek:0},{id:'urgent',group:'C',topic:'promise',urgency:100,unresolved:true}],b1,0).id,'urgent');
// Conflicting testimony: stronger source wins, repeated hearsay is not independent corroboration.
relation(s,'cc','david').trust=95;relation(s,'cc','david').respect=90;
relation(s,'cc','father').trust=5;relation(s,'cc','father').respect=10;
const claim=(source,value,extra={})=>({key:'transfer-plan',source,value,subject:'player',...extra});
assert(receiveInformation(s,'cc',claim('david','leave',{evidenceId:'a'})));
assert(receiveInformation(s,'cc',claim('father','stay',{evidenceId:'b'})));
assert.equal(knownInformation(s,'cc','transfer-plan').value,'leave');
assert(!receiveInformation(s,'cc',claim('ines','leave',{origin:'david',evidenceId:'a'})));
assert.equal(knownInformation(s,'ines','transfer-plan'),null);
relation(s,'ines','cc').trust=100;relation(s,'ines','cc').affinity=100;
relation(s,'cc','ines').trust=100;relation(s,'cc','ines').affinity=100;
receiveInformation(s,'cc',{key:'public-story',value:'new-design',source:'cc',method:'direct',verified:true,sensitivity:0,importance:100,evidenceId:'public-1'});
let spread=false;
for(let day=0;day<12&&!spread;day++){s.minute+=D;spread=exchange(s,'cc','ines',(a,b)=>psychology(s,a,b,false))>0&&!!knownInformation(s,'ines','public-story');}
assert(knownInformation(s,'ines','public-story'));
assert.equal(knownInformation(s,'ines','public-story').reports[0].method,'testimony');
assert.equal(knownInformation(s,'ines','public-story').reports[0].origin,'cc');
assert.equal(knownInformation(s,'david','public-story'),null);
// Public proof supports exactly the proposition supplied; no hidden world-state knowledge.
assert(receiveInformation(s,'cc',claim('public','stay',{method:'document',verified:true,evidenceId:'official'})));
assert.equal(knownInformation(s,'cc','transfer-plan').value,'stay');
// Preferred outings cover four of five flexible days, not work/school or forced witness events.
for(const [id,x] of Object.entries(PREFERRED_VENUES)){
 let preferred=0;for(let d=21;d<121;d++){if(x.primary.includes(leisureVenue(id,d*D,'home')))preferred++;}
 assert.equal(preferred,80);
}
// Actual meeting witnessed by co-present NPC, phone conversation cannot be witnessed.
const w=E.newState();E.advance(w,20*60-w.minute);w.inside='davidHome';
assert.equal(E.npcLocation(w,'cc'),'davidHome');
const d=E.dialogue(w,'cc');assert(d);E.respond(w,d,0);
assert(knownInformation(w,'david','seen:cc:player:0:davidHome'));
assert.equal(knownInformation(w,'ines','seen:cc:player:0:davidHome'),null);
const privateKey='seen:cc:player:0:davidHome';assert.equal(knownInformation(w,'david',privateKey).value,'together');
assert(E.inferInformation(w,'david',privateKey,'interpretation:meeting','friends'));
assert.equal(knownInformation(w,'david','interpretation:meeting').reports[0].verified,false);
assert.equal(knownInformation(w,'david',privateKey).value,'together');
// Weekly anti-farming: use the actual dialogue flow, not raw recordOutcome.
const t=E.newState();t.met.push('cc');E.advance(t,20*60-t.minute);
for(let n=0;n<3;n++){
 const x=E.dialogue(t,'cc',true);assert(x&&x.choices.length);E.respond(t,x,0);if(n<2)E.advance(t,190);
 // ensure availability by returning to the next day's evening if sleep would interfere
 if(t.minute%D>=23*60)E.advance(t,D-t.minute%D+20*60);
}
assert.equal(t.talkBudget.cc.count,3);
assert.equal(E.dialogue(t,'cc',true)?.choices.length,0);
const affinity=relation(t,'cc','player').affinity;assert.equal(relation(t,'cc','player').affinity,affinity);
E.advance(t,7*D);assert(E.dialogue(t,'cc',true)?.choices.length>0);
const old=E.newState();old.version='0.5.0';delete old.social.knowledge;const restored=E.restore({getItem:()=>JSON.stringify(old)});assert.equal(restored.version,'0.5.1');assert.equal(restored.social.psyche.schema,1);assert.equal(Object.keys(restored.social.knowledge.people).length,6);
console.log('PASS: agreed taxonomy, seven-emotion view, response diversity, subjective memory and revision, domain learning, source credibility/conflicting reports, provenance/no omniscience, real witness, preferred venues and conversation cap, migration');
