import assert from 'node:assert/strict';
import * as E from './engine.mjs?v=30';
import {NPCS} from './data.mjs?v=30';
import {BETA_NPCS,CORE_IDS} from './beta-roster.mjs';
import {faceRect} from './face-expression.mjs?v=30';
import {readFile} from 'node:fs/promises';
const save=s=>E.restore({getItem:()=>JSON.stringify(s)}),D=1440;
assert.equal(NPCS.length,11);
for(const n of BETA_NPCS){
 const s=E.newState();let found=false;
 for(let t=9*60+15;t<19*60;t+=30){s.minute=t;const r=E.npcStatus(s,n.id);if(!r.busy&&r.place){s.inside=r.place;[s.x,s.y]=E.place(s.inside).door;found=true;break;}}
 assert(found,n.id);assert(E.relation(s,n.id,'player'));assert(faceRect(n.id,'beta','angry'));
 assert(await readFile(new URL(faceRect(n.id,'beta').file,import.meta.url)));
 const d=E.beginDialogue(s,n.id);assert(d,n.id);assert(s.met.includes(n.id));assert(E.stepDialogue(s,0,E.dialogueToken(d)));E.closeDialogue(s);
 assert.equal(E.profile(n.id,s.minute).romance,null);
 s.minute=365*D+600;assert.equal(E.npcLocation(s,n.id),null);
}
// A real 3-way encounter at training during the staff break.
const s=E.newState();E.advance(s,12*60+15-s.minute);s.inside='training';[s.x,s.y]=E.place('training').door;
const g=E.availableGroup(s);assert(g&&g.ids.length>=2);const d=E.beginGroupDialogue(s);assert(d.group&&d.participants.length>=2);
assert.equal(d.transcript[0].who,'system');
let r=save(s);assert.deepEqual(r.dialogueSession,d);
const before=structuredClone(r.relations),stamp=E.dialogueToken(r.dialogueSession);
assert.equal(E.stepDialogue(r,0,stamp).phase,'end');assert.deepEqual(r.relations,before);assert.equal(new Set(r.dialogueSession.transcript.filter(l=>l.who==='npc').map(l=>l.speaker)).size,d.participants.length);
for(const id of d.participants)assert.equal(r.talkBudget[id].count,1);
assert.equal(E.stepDialogue(r,0,stamp),null);E.closeDialogue(r);assert.equal(E.availableGroup(r),null);
r=save(s);r.inside='home';assert.equal(E.stepDialogue(r,0,E.dialogueToken(r.dialogueSession)).reason,'unavailable');assert.equal(r.talkBudget,undefined);
r=save(s);const original=structuredClone(r.relations);assert.equal(E.stepDialogue(r,1,E.dialogueToken(r.dialogueSession)).reason,'greeting');assert.deepEqual(r.relations,original);assert.equal(r.talkBudget,undefined);
const old=E.newState();old.training=11;old.relations.cc=42;old.social.relations['cc>player'].affinity=42;old.social.knowledge.people.cc['test-fact']={reports:[]};
for(const n of BETA_NPCS){delete old.relations[n.id];delete old.life.people[n.id];delete old.social.emotions[n.id];delete old.social.knowledge.people[n.id];delete old.social.psyche.personal[n.id];}
for(const k of Object.keys(old.social.relations))if(k.split('>').some(id=>!CORE_IDS.includes(id))){delete old.social.relations[k];delete old.social.psyche.edges[k];}
for(const k of Object.keys(old.social.psyche.pairs))if(k.split('|').some(id=>!CORE_IDS.includes(id)))delete old.social.psyche.pairs[k];
const migrated=save(old);assert.equal(migrated.training,11);assert.equal(E.relation(migrated,'cc','player').affinity,42);assert(migrated.social.knowledge.people.cc['test-fact']);assert.equal(Object.keys(migrated.relations).length,11);
console.log('PASS: 6 additional NPCs, role scheduling/phase, face assets, group branching and persistence, no repeat reward, old save migration');
