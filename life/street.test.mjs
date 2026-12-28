import assert from 'node:assert/strict';
import * as E from './engine.mjs?v=23';
import {streetActor,streetActors,streetStatus,citizens,nearbyStreet,pollGreeting} from './street.mjs?v=23';
import {npcStatus as scheduled} from './life-schedule.mjs?v=22';
import {NPCS,PLACES} from './data.mjs?v=23';
const DAY=1440, ids=NPCS.map(n=>n.id);
const at=(d,h,m)=>d*DAY+h*60+m;
const s=E.newState();E.exit(s);
let positions=0,stroll=0,pause=0,groups=0,commuters=0;
for(let d=0;d<14;d++){
 for(let h=7;h<23;h++){
  for(const m of [0,5,15,25,28,33,40,44,50]){
   s.minute=at(d,h,m);
   const actors=streetActors(s,.37);
   assert.equal(new Set(actors.map(a=>a.id)).size,actors.length);
   for(const a of actors){
    assert(E.walkable(a.x,a.y),a.id+' blocked street '+s.minute);
    assert(Number.isFinite(a.dx)&&Number.isFinite(a.dy));
    const r=scheduled(s,a.id);
    if(a.mode==='stroll'||a.mode==='pause'){
     assert(!r.busy&&!r.transit&&r.city==='cadiz');
     assert.equal(E.npcLocation(s,a.id),null);
     if(a.mode==='stroll'){assert(a.moving);stroll++;}else{assert(!a.moving);pause++;}
     if(a.companion){
      const b=actors.find(x=>x.id===a.companion);
      assert(b&&b.companion===a.id&&b.mode===a.mode);
      assert(E.dist([a.x,a.y],[b.x,b.y])<12);
      groups++;
     }
    }
    if(a.mode==='transit'){commuters++;assert(a.moving);}
    positions++;
   }
  }
 }
}
assert(stroll>100&&pause>50&&groups>20&&commuters>100);
// Continuous positions on a real travel route and during a shared walk.
const t=E.newState();E.exit(t);t.minute=at(0,9,5);
const a=streetActor(t,'cc',0),b=streetActor(t,'cc',.9);
assert(a&&b&&E.dist([a.x,a.y],[b.x,b.y])>0);
t.minute=at(0,9,33);
const cc=streetActor(t,'cc'),ines=streetActor(t,'ines');
assert.equal(cc.mode,'pause');assert.equal(cc.companion,'ines');assert.equal(ines.companion,'cc');
assert(E.dist([cc.x,cc.y],[ines.x,ines.y])>0);
assert.deepEqual(streetActor(t,'cc',.7),cc); // a resting character remains on the spot
t.x=cc.x;t.y=cc.y;
assert(nearbyStreet(t).some(n=>n.id==='cc'));
const greeted=pollGreeting(t);assert.equal(greeted.id,'cc');assert.equal(pollGreeting(t),null);
const d=E.streetDialogue(t,'cc');assert.equal(d.title,'거리에서 만남');
assert(t.met.includes('cc'));assert.equal(E.respond(t,d,0).delta,2);
assert(!t.completed.includes('cc-meet'));assert.equal(t.relations.cc,12);
const far={...t,x:-100,y:-100};assert.equal(E.streetDialogue(far,'cc'),null);
const indoors={...t,inside:'home'};assert.equal(E.streetDialogue(indoors,'cc'),null);
// Existing protected duties and appointments never turn into optional strolls.
const p=E.newState();p.minute=at(0,9,15);p.met.push('cc');
assert(E.book(p,'cc','park',at(0,10,30)));
E.advance(p,75);assert.equal(streetStatus(p,'cc').activity,'약속');assert.equal(E.npcLocation(p,'cc'),'park');
assert.equal(streetActor(p,'cc')?.mode,'venue');
E.advance(p,180);assert(E.addLifeCommitment(p,{id:'school-duty',npc:'cc',start:p.minute,end:p.minute+90,place:'school',activity:'수업'}));
assert.equal(streetActor(p,'cc'),null);assert.equal(E.npcLocation(p,'cc'),'school');
// Crowd density, walkability, identity stability, night reduction and far/off-map behavior.
let crowdSamples=0,max=0;
const crowd=E.newState();E.exit(crowd);
for(const place of PLACES){
 [crowd.x,crowd.y]=place.door;crowd.minute=at(0,14,34);
 const list=citizens(crowd,.3);max=Math.max(max,list.length);assert(list.length<=20);
 assert.equal(new Set(list.map(c=>c.id)).size,list.length);
 for(let k=0;k<12;k++){
  const x=citizens(crowd,k/12);for(const c of x){assert(E.walkable(c.x,c.y));crowdSamples++;}
 }
 assert.deepEqual(citizens(crowd,.5),citizens(crowd,.5));
 crowd.minute=at(0,2,0);assert(citizens(crowd).length<=4);
}
assert(max>=12);assert(crowdSamples>1000);
assert.equal(citizens({...crowd,inside:'home'}).length,0);
// Migration preserves coordinates, relationships and old life state. Greeting cooldown survives.
const old=E.newState();E.exit(old);[old.x,old.y]=PLACES.find(p=>p.id==='park').door;old.version='0.3.0';old.training=7;
const restored=E.restore({getItem:()=>JSON.stringify(old)});assert.deepEqual([restored.x,restored.y],[old.x,old.y]);assert.equal(restored.training,7);assert.deepEqual(restored.life,old.life);
const again=E.restore({getItem:()=>JSON.stringify(t)});assert.deepEqual(again.streetGreetings,t.streetGreetings);assert.deepEqual(again.relations,t.relations);assert.deepEqual(again.life,t.life);
// After departure from Cádiz neither NPC can appear in the city crowd.
const remote=E.newState();remote.minute=3*365*DAY+at(0,14,33);assert(!streetActor(remote,'cc')&&!streetActor(remote,'ines'));
console.log('PASS: '+positions+' named actor positions, '+stroll+' stroll, '+pause+' pause, '+groups+' group samples, '+commuters+' commute samples; '+crowdSamples+' citizen positions, max '+max+'; proximity, greeting, dialogue, priority, migration, remote exclusion');
