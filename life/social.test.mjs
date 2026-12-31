import assert from 'node:assert/strict';
import * as E from './engine.mjs?v=26';
import {PERSONALITY,IDS,profile,relation,mood,decide,recordOutcome,ensureSocial,pendingSocial} from './social.mjs?v=26';
import {streetActor} from './street.mjs?v=26';
const DAY=1440,ep=Date.UTC(2018,6,2),at=d=>(Date.parse(d+'T00:00:00Z')-ep)/60000;
assert.equal(Object.keys(PERSONALITY.profiles).length,160);
assert.equal(Object.values(PERSONALITY.profiles).filter(x=>x.sourceTable==='social_npc').length,101);
assert.equal(PERSONALITY.profiles.ST_CICI.adult_personality_fixed.initiative,90);
assert.equal(PERSONALITY.profiles.ST_INES.adult_personality_fixed.initiative,25);
assert.equal(profile('david').mbti,'ESTP');assert.equal(profile('father').mbti,'ENFP');
const s=E.newState();assert.equal(Object.keys(s.social.relations).length,132);
assert.equal(profile('cc',s.minute).romance,null);assert.equal(profile('ines',s.minute).romance,null);
assert(profile('cc',s.minute).initiative>profile('ines',s.minute).initiative);
const cc=decide(s,'player','cc','invite'),ines=decide(s,'player','ines','invite');assert(cc.score>ines.score);
assert(decide(s,'player','cc','invite',{busy:true}).accepted===false);
assert.equal(decide(s,'player','cc','romantic_interest').reason,'boundary');
assert.equal(recordOutcome(s,'player','cc','romantic_interest'),null);
const prior=relation(s,'cc','player').trust,baseMood=mood(s,'cc').joy;
recordOutcome(s,'player','cc','support',{key:'first'});assert(relation(s,'cc','player').trust>prior);assert(mood(s,'cc').joy>baseMood);
assert.equal(recordOutcome(s,'player','cc','support',{key:'first'}),null);
assert(relation(s,'player','cc').trust>25);assert.notEqual(relation(s,'cc','player').trust,relation(s,'player','cc').trust);
assert.equal(s.relations.cc,relation(s,'cc','player').affinity);
const afterSupport=decide(s,'player','cc','invite').score;
for(let i=0;i<8;i++)recordOutcome(s,'player','cc','dismiss',{key:'bad'+i});
assert(decide(s,'player','cc','invite').score<afterSupport);assert.equal(decide(s,'player','cc','invite').accepted,false);
assert(mood(s,'cc').anger>=35);const high=mood(s,'cc').anger;
E.advance(s,DAY*2);assert(mood(s,'cc').anger<high);
const conflict=relation(s,'cc','player').conflict;recordOutcome(s,'player','cc','apology');assert(relation(s,'cc','player').conflict<conflict);
// A genuine wronged relationship changes both street group behavior and actual proposal consent.
const pair=E.newState();E.exit(pair);pair.minute=9*60+33;
assert.equal(streetActor(pair,'cc').companion,'ines');
for(let i=0;i<10;i++)recordOutcome(pair,'ines','cc','dismiss',{key:'group'+i});
assert.notEqual(streetActor(pair,'cc')?.companion,'ines');
// Actual busy call denial and available request behavior.
const b=E.newState();b.met.push('cc','ines');E.advance(b,at('2018-09-17')+10*60-b.minute);
assert.equal(E.dialogue(b,'cc',true),null);assert.equal(E.lastDecision(b,'cc').reason,'busy');
E.advance(b,7*60);for(let i=0;i<10;i++)recordOutcome(b,'player','ines','dismiss',{key:'refuse'+i});
assert(!E.book(b,'ines','cafe',b.minute+120));
assert.equal(b.appointments.length,0);
// NPC proposals require explicit player choice; refusal doesn't harm affinity.
const p=E.newState();p.met.push('cc');for(let i=0;i<15;i++)recordOutcome(p,'player','cc','support',{key:'seed'+i});
let offer;for(let d=0;d<30&&!offer;d++){E.advance(p,DAY);offer=pendingSocial(p).find(i=>i.npc==='cc');}
assert(offer);const before=relation(p,'cc','player').affinity;assert(E.answerProposal(p,offer.id,false));assert.equal(relation(p,'cc','player').affinity,before);assert(!E.answerProposal(p,offer.id,false));
assert.equal(p.appointments.length,0);
// Long simulation must produce same independent relationships regardless of time stepping.
const slow=E.newState(),fast=E.newState(),end=at('2030-07-02')+480;
const original=relation(fast,'cc','ines').trust;E.advance(fast,end-fast.minute);
while(slow.minute<end)E.advance(slow,Math.min(DAY,end-slow.minute));
assert.deepEqual(slow.social,fast.social);assert.deepEqual(slow.life,fast.life);
assert(relation(fast,'cc','ines').trust>original);
assert(fast.social.audit.some(e=>e.source==='npc-call'||e.source==='npc-meeting'));
assert(fast.social.lifeEffects.some(e=>e.id==='cc-paris')&&fast.social.lifeEffects.some(e=>e.id==='david-retire'));
assert.equal(fast.completed.length,0);assert.equal(fast.appointments.length,0);
assert(profile('cc',fast.minute).romance);assert(profile('ines',fast.minute).romance);
for(const r of Object.values(fast.social.relations)){for(const k of ['affinity','trust','respect','conflict','interest'])assert(r[k]>=0&&r[k]<=100);assert(r.memories.length<=24);}
assert(fast.social.audit.length<=180);assert(fast.social.inbox.length<=40);
// Age and mutual threshold: explicit interest never changes family or minors.
const adult=E.newState();E.advance(adult,at('2022-07-02')-adult.minute);
for(let i=0;i<35;i++)recordOutcome(adult,'player','cc','support',{key:'adult'+i});
assert(decide(adult,'player','cc','romantic_interest').accepted);
assert(recordOutcome(adult,'player','cc','romantic_interest'));assert(relation(adult,'cc','player').interest>0);
assert(!recordOutcome(adult,'player','father','romantic_interest'));
// Old saves retain calendar, coordinates and affinity, do not invent past causal history.
const legacy=E.newState();E.exit(legacy);legacy.version='0.3.1';legacy.relations.cc=47;legacy.training=11;delete legacy.social;
const migrated=E.restore({getItem:()=>JSON.stringify(legacy)});
assert.deepEqual([migrated.x,migrated.y,migrated.minute,migrated.training],[legacy.x,legacy.y,legacy.minute,11]);assert.equal(relation(migrated,'cc','player').affinity,47);
assert.equal(migrated.social.audit.length,0);
const store={v:null,getItem(){return this.v},setItem(k,v){this.v=v}};
assert(E.save(fast,store));assert.deepEqual(E.restore(store),fast);
// Appointment missed at exact grace expiry regardless of skip size.
const m1=E.newState(),m2=E.newState();for(const m of [m1,m2]){m.met.push('cc');assert(E.book(m,'cc','park',m.minute+120));}
E.advance(m1,300);for(let i=0;i<300;i++)E.advance(m2,1);
assert.deepEqual(m1.social,m2.social);assert.equal(m1.appointments[0].status,'missed');assert(m1.social.audit.some(e=>e.outcome==='missed'));
console.log('PASS: 160 source profiles, 30 directional relationships, personality differentiation, emotion decay, causal memory, actual refusal, street avoidance, autonomous proposals, 12-year step equivalence, life appraisals, age boundaries, migration and missed appointment timing');

