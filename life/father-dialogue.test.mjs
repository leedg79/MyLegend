import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import * as E from './engine.mjs?v=32';
import {FATHER_CONTENT,eligibleCases,selectFather,validFatherContent} from './father-dialogue.mjs?v=32';

const {source,cases}=FATHER_CONTENT;
const raw=gunzipSync(Buffer.concat(await Promise.all(source.chunks.map(n=>readFile(new URL('./packs/'+n,import.meta.url))))));
assert.equal(createHash('sha256').update(raw).digest('hex'),source.sha256);
const full=JSON.parse(raw),all=new Map(full.cases.map(c=>[c.id,c])),routes=new Map(full.patterns.flatMap(p=>p.routes).map(r=>[r.id,r]));
assert.equal(all.size,180);assert.equal(routes.size,900);assert.equal(full.cases.flatMap(c=>c.continuation.chains).length,118);
assert(validFatherContent());
for(const c of cases){const original=all.get(c.id);assert(original);for(const r of c.routes){assert(routes.has(r.id));assert(original.allowed.includes(r.id));assert(!original.blocked.includes(r.id));for(const x of r.chains)assert(original.continuation.chains.some(y=>y.id===x.id&&y.route===r.id));}}
assert.equal(cases.length,18);assert.equal(cases.flatMap(c=>c.routes).length,54);

const choose=(s,intent)=>{const d=s.dialogueSession;const i=E.dialogueChoices(d).findIndex(c=>c.intent===intent);assert(i>=0,intent);return E.stepDialogue(s,i,E.dialogueToken(d));};
const restore=s=>E.restore({getItem:()=>JSON.stringify(s)});
const s=E.newState(),base=s.relations.father;
let d=E.beginConversation(s,'father');assert(d.intents.includes('deep'));const c=d.context;
assert(eligibleCases(s,c,'light').some(c=>c.id==='F02'));
assert(!eligibleCases(s,c,'light').some(c=>c.id==='E15'));
assert(!eligibleCases(s,{...c,venue:'market',channel:'street'},'deep').some(c=>c.gate==='private'));
assert(!eligibleCases(s,{...c,channel:'phone'},'deep').some(c=>c.gate==='private'));
assert.equal(eligibleCases(s,{...c,exhausted:true},'light').length,0);
let stamp=E.dialogueToken(d);choose(s,'light');
assert.equal(d.phase,'end');assert.equal(d.routine,'father-v11:F02');assert(d.fatherRoute);assert(d.transcript.length>=12);
assert.equal(s.relations.father,base+2);assert.equal(s.talkBudget.father.count,1);assert.equal(s.completed.length,0);assert.equal(s.appointments.length,0);
assert.deepEqual(restore(s).dialogueSession,d);assert.equal(E.stepDialogue(s,0,stamp),null);
assert.equal(E.knownFact(s,'father','player','father-v11-scene').value,d.routine);
assert.equal(E.knownFact(s,'cc','player','father-v11-scene'),null);
E.closeDialogue(s);
d=E.beginConversation(s,'father');assert.deepEqual(d.intents.filter(x=>x!=='story'),['greet']);choose(s,'greet');assert.equal(s.relations.father,base+2);E.closeDialogue(s);
E.advance(s,7*1440);d=E.beginConversation(s,'father');choose(s,'light');assert.equal(d.routine,'recall:father-v11:F02');assert(d.transcript.some(l=>l.text.includes('지난번에')));E.closeDialogue(s);
// Deep intent selects actual family subject even without previously accepted football goal.
const s2=E.newState();d=E.beginConversation(s2,'father');choose(s2,'deep');assert.match(d.routine,/^father-v11:/);assert(d.transcript.length>=12);assert.equal(d.phase,'end');assert.equal(s2.completed.length,0);assert.deepEqual(restore(s2).dialogueSession,d);
// Route rotation and no unverified health, dating or match scenes.
for(const intent of ['light','deep']){
 const state=E.newState(),context=E.beginConversation(state,'father').context;
 const seen=new Set();for(let i=0;i<8;i++){
  const row=selectFather(state,context,intent);if(!row)break;assert(!seen.has(row.id));seen.add(row.id);
  state.dialogueLastUsed??={father:{}};state.dialogueLastUsed.father[row.id]=Math.floor(state.minute/10080);
 }
 assert(seen.size>=6);
}
console.log('PASS: father v1.1 archive 180/900/118, reviewed 18 cases/54 routes, policy auto turns, private gating, weekly caps, memory and save compatibility');
