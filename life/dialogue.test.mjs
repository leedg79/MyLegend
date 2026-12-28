import assert from 'node:assert/strict';
import * as E from './engine.mjs?v=27';
import {CONTENT,validateContent} from './dialogue.mjs?v=27';
import {recordOutcome} from './social.mjs?v=26';
const D=1440;
const save=s=>E.restore({getItem:()=>JSON.stringify(s)});
const phone=(s,id='cc')=>{s.met.includes(id)||s.met.push(id);return E.beginDialogue(s,id,true);};
const click=(s,i)=>E.stepDialogue(s,i,E.dialogueToken(s.dialogueSession));
function evening(s){E.advance(s,D-s.minute%D+1200);}
assert(validateContent(CONTENT));
const invalid=structuredClone(CONTENT);invalid.topics[0].nodes.opening.next='opening';assert.throws(()=>validateContent(invalid));
// Original authored event, exact dialogue and one reward; save mid-scene.
let story=E.newState(),d=E.beginDialogue(story,'father');
assert.equal(d.legacy.id,'father-start');const line=d.legacy.line;
story=save(story);assert.equal(story.dialogueSession.transcript[0].text,line);
assert.equal(click(story,0).delta,4);assert.equal(story.relations.father,69);
assert.equal(story.dialogueSession.phase,'end');assert.equal(click(story,0),null);
assert.equal(story.completed.filter(x=>x==='father-start').length,1);
E.closeDialogue(story);assert.equal(E.knownFact(story,'father','player','football-goal').value,'축구부터 할게요.');
assert.equal(E.knownFact(story,'ines','player','football-goal'),null);
// Recall is gated by the actual prior story and the recipient's knowledge.
evening(story);d=phone(story,'father');assert(d);
click(story,0);assert.equal(d.topic,'father-goal');
assert(d.transcript.some(l=>l.text.includes('전에 네가 축구부터')));
E.closeDialogue(story);
// Multiple turns, automatic lines, explicit opinion, rejoin, saved decision, appointment handoff.
let s=E.newState();E.advance(s,1200-s.minute);
d=phone(s);assert(d);let stamp=E.dialogueToken(d);
assert.equal(E.stepDialogue(s,-1,stamp),null);
assert.equal(E.stepDialogue(s,0,stamp).phase,'choice');
assert.equal(d.topic,'cc-design');assert(d.transcript.length>=6);assert.equal(s.relations.cc,12);
assert.equal(s.talkBudget.cc.count,1);assert.equal(E.stepDialogue(s,0,stamp),null);
const before=JSON.stringify(d);s=save(s);d=s.dialogueSession;assert.equal(JSON.stringify(d),before);
const branch=save(s);click(s,0);click(branch,1);
assert.equal(d.node,'meeting');assert.equal(branch.dialogueSession.node,'meeting');
assert(d.transcript.some(l=>l.text.includes('색이 먼저 보여')));
assert(branch.dialogueSession.transcript.some(l=>l.text.includes('전체적인 모양')));
assert.equal(s.relations.cc,12);assert.equal(branch.relations.cc,12);
assert.equal(E.knownInformation(s,'cc','design-preference').value,'색이 먼저 보여.');
assert.equal(E.knownInformation(branch,'cc','design-preference').value,'전체적인 모양.');
assert.equal(E.knownInformation(s,'ines','design-preference'),null);
assert.equal(s.appointments.length,0);assert.equal(s.dialogueSession.appointment,false);
s=save(s);assert.equal(click(s,0).appointment,true);assert.equal(s.appointments.length,0);
assert.equal(s.dialogueSession.phase,'end');assert.equal(click(s,0),null);
assert.equal(click(branch,1).appointment,false);
assert.equal(s.talkBudget.cc.count,1);assert.equal(s.social.audit.filter(a=>a.source==='dialogue-graph').length,1);
E.closeDialogue(s);assert.equal(save(s).dialogueSession,undefined);
// Cooldown and weekly cap shared with legacy phone/street sessions, not per dialogue node.
d=phone(s);assert(d);click(s,0);assert.equal(d.phase,'end');assert.equal(s.talkBudget.cc.count,1);E.closeDialogue(s);
evening(s);d=phone(s);click(s,0);assert.notEqual(d.topic,'cc-design');const second=d.topic;E.closeDialogue(s);
evening(s);d=phone(s);click(s,0);assert.notEqual(d.topic,second);assert.notEqual(d.topic,'cc-design');E.closeDialogue(s);
assert.equal(s.talkBudget.cc.count,3);evening(s);d=phone(s);assert.equal(d.phase,'end');assert.equal(E.dialogueChoices(d).length,0);E.closeDialogue(s);
E.advance(s,7*D);d=phone(s);assert.equal(d.phase,'legacy');click(s,0);assert.equal(d.topic,'cc-recall-color');assert(d.transcript.some(l=>l.text.includes('색이 먼저 보인다고')));
E.closeDialogue(s);
// A private report to another character cannot unlock CC's memory candidate.
const hidden=E.newState();E.advance(hidden,1200-hidden.minute);
recordOutcome(hidden,'player','ines','support',{fact:{key:'design-preference',value:'색이 먼저 보여.'}});
d=phone(hidden);click(hidden,0);assert.equal(d.topic,'cc-design');E.closeDialogue(hidden);
// NPC can switch topics itself, without an additional affinity reward or weekly slot.
const switcher=E.newState();E.advance(switcher,1200-switcher.minute);
d=phone(switcher,'father');click(switcher,0);click(switcher,0);E.closeDialogue(switcher);evening(switcher);
d=phone(switcher,'father');click(switcher,0);assert.equal(d.topic,'father-food');const aff=switcher.relations.father;
click(switcher,0);assert.equal(d.topic,'father-sport');assert.equal(d.visited.length,2);assert.equal(d.phase,'choice');
click(switcher,0);assert.equal(d.phase,'end');assert.equal(switcher.relations.father,aff);assert.equal(switcher.talkBudget.father.count,2);
assert.equal(d.appraisedTopics.length,2);E.closeDialogue(switcher);
// A character no longer available ends the exchange without accepting a forged decision.
const unavailable=E.newState();E.advance(unavailable,1200-unavailable.minute);d=phone(unavailable);click(unavailable,0);
E.advance(unavailable,10*60);const audit=unavailable.social.audit.filter(a=>a.source==='dialogue-graph').length;
click(unavailable,0);assert.equal(d.reason,'busy');assert.equal(d.appointment,false);
assert.equal(unavailable.social.audit.filter(a=>a.source==='dialogue-graph').length,audit);
E.closeDialogue(unavailable);
// Migration of valid 0.5.1 coordinates and existing relations, no session fabricated.
const legacy=E.newState();E.exit(legacy);legacy.x+=1;legacy.version='0.5.1';legacy.training=8;
const restored=save(legacy);assert.equal(restored.version,'0.5.2');assert.equal(restored.x,legacy.x);assert.equal(restored.training,8);
assert.equal(restored.dialogueSession,undefined);
legacy.dialogueSession={schema:1,phase:'choice',npc:'cc'};assert.equal(save(legacy).dialogueSession,undefined);
// NPC-origin street session uses the actual spatial greeting (no forced teleport/relationship reward).
const street=E.newState();E.exit(street);street.minute=9*60+33;
const {streetActor}=await import('./street.mjs?v=26');
const a=streetActor(street,'cc');street.x=a.x;street.y=a.y;
const greeting=E.pollGreeting(street);assert.equal(greeting?.id,'cc');
const affinity=street.relations.cc;d=E.beginDialogue(street,'cc',false,true);
assert.equal(d.origin,'npc');assert.equal(street.relations.cc,affinity);
E.closeDialogue(street);
console.log('PASS: authored graph validation, exact legacy reward, auto turns, explicit opinion/decision, branch/rejoin, save/resume, stale click, private memory and knowledge, weekly cap/cooldown, NPC-origin greeting and migration');
