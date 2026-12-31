import assert from 'node:assert/strict';
import * as E from './engine.mjs?v=31';
import {NPCS} from './data.mjs?v=30';
import * as P from './encounter-dialogue.mjs?v=31';
const save=s=>E.restore({getItem:()=>JSON.stringify(s)});
const choose=(s,intent)=>{const d=s.dialogueSession,i=E.dialogueChoices(d).findIndex(c=>c.intent===intent);assert(i>=0,intent);return E.stepDialogue(s,i,E.dialogueToken(d));};
function visit(id,known=false){
 const s=E.newState();for(let m=8*60;m<21*60;m+=15){s.minute=m;const r=E.npcStatus(s,id);if(r?.place&&!r.busy&&r.city==='cadiz'){s.inside=r.place;[s.x,s.y]=E.place(s.inside).door;break;}}
 if(known&&!s.met.includes(id))s.met.push(id);return s;
}
for(const n of NPCS){
 const s=visit(n.id,n.id==='father');const d=E.beginConversation(s,n.id);assert(d,n.id);
 assert.equal(d.phase,'intent');assert.equal(d.transcript[0].who,'system');
 assert.deepEqual(save(s).dialogueSession,d);const before=s.social.audit.length,aff=s.relations[n.id],stamp=E.dialogueToken(d);
 choose(s,'greet');assert.equal(d.phase,'end');assert.equal(d.reason,'greeting');assert.equal(s.relations[n.id],aff);assert.equal(s.social.audit.length,before);assert.equal(s.talkBudget?.[n.id],undefined);
 assert.equal(E.stepDialogue(s,0,stamp),null);assert(d.transcript.some(l=>l.who==='me'));assert(d.transcript.some(l=>l.who==='npc'));assert.deepEqual(save(s).dialogueSession,d);E.closeDialogue(s);
 const again=E.beginConversation(s,n.id);assert(again);assert(again.context.known);assert(again.context.repeat);choose(s,'greet');assert.equal(again.reason,'greeting');assert.equal(s.relations[n.id],aff);E.closeDialogue(s);
}
let s=visit('angelina');let d=E.beginConversation(s,'angelina');
choose(s,'greet');assert(d.transcript.some(l=>l.who==='me'&&l.text.includes('안녕하세요')));assert(d.transcript.some(l=>l.who==='npc'&&l.text.includes('앙헬리나')));
assert(d.transcript.filter(l=>l.who==='me').every(l=>/(요|다|죠|니다)[.!?]$/.test(l.text)));E.closeDialogue(s);
d=E.beginConversation(s,'angelina');assert(d.context.known);choose(s,'light');assert.equal(d.phase,'end');assert(d.transcript.length>=6);assert(d.routine);assert.equal(s.talkBudget.angelina.count,1);assert.equal(s.relations.angelina,12);assert(d.transcript.filter(l=>l.who==='me').every(l=>/(요|다|죠|니다)[.!?]$/.test(l.text)));E.closeDialogue(s);
d=E.beginConversation(s,'angelina');assert.equal(E.dialogueChoices(d).some(c=>c.intent==='light'),false);choose(s,'greet');assert.equal(s.relations.angelina,12);E.closeDialogue(s);
// Prior dialogue is recalled only from the actual directed fact + belief, not from a guess.
const prior=E.knownFact(s,'angelina','player','routine-scene');assert(prior);assert.equal(E.knownInformation(s,'angelina','routine-scene').value,prior.value);
E.advance(s,7*1440);s.inside=E.npcLocation(s,'angelina');assert(s.inside);d=E.beginConversation(s,'angelina');assert(d);choose(s,'light');assert(d.routine.startsWith('recall:'));assert(d.transcript.some(l=>l.text.includes('지난번')));E.closeDialogue(s);
// Explicitly no invented reason for a distressed NPC's response.
const mood={known:true,register:'respect',mood:'속상함',venue:'market',relation:'acquaintance'};
const distressed=P.routineCandidates('angelina',mood);assert.equal(distressed.length,1);assert(distressed[0].lines.some(l=>l.includes('마음이 복잡')));assert(distressed[0].lines[2].includes('안 하셔도'));
// Original event remains an explicit separate route; original one-time reward and known fact preserved.
s=E.newState();d=E.beginConversation(s,'father');choose(s,'story');assert.equal(d.phase,'legacy');assert.equal(d.legacy.id,'father-start');assert.equal(E.dialogueChoices(d)[0].text,'축구부터 할래.');E.stepDialogue(s,0,E.dialogueToken(d));assert.equal(s.relations.father,69);assert.equal(s.completed.length,1);E.closeDialogue(s);
// Memory-aware deep dialogue, no invented player preference; real opinion only.
E.advance(s,1200-s.minute);d=E.beginConversation(s,'father',true);assert(d);choose(s,'deep');assert.equal(d.topic,'father-goal');assert.equal(d.phase,'choice');assert(d.transcript.some(l=>l.text.includes('전에 네가 축구부터')));assert.deepEqual(save(s).dialogueSession,d);E.stepDialogue(s,0,E.dialogueToken(d));assert.equal(d.phase,'end');assert.equal(s.talkBudget.father.count,1);assert.equal(s.relations.father,69);
assert.equal(E.knownFact(s,'ines','player','football-goal'),null);
E.closeDialogue(s);
// Coherent whole exchanges are valid for each register, zero auto player opinion/decision.
for(const n of NPCS){const c={known:true,register:P.register(n.id,'acquaintance',true),channel:'in-person',venue:'training',meeting:'chance'};for(const row of P.routineCandidates(n.id,c)){assert(row.lines.length===4);assert(P.routineExchange(row,c).length===4);}}
console.log('PASS: policy first, all 11 NPC greetings, adult/paternal register, first contact and repeat, automatic light scene, weekly budget, original reward, actual memory recall, save/restore and stale token');
