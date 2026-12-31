import assert from 'node:assert/strict';
import {PLACES,NPCS,EVENTS} from './data.mjs';
import * as E from './engine.mjs';
const s=E.newState();
assert.equal(E.npcLocation(s,'father'),'home');
const d=E.dialogue(s,'father');assert.equal(d.id,'father-start');
assert.equal(E.respond(s,d,0).delta,4);assert.equal(E.respond(s,d,0),null);
assert.equal(s.memories[0].id,'football-goal');assert.equal(s.relations.father,69);
assert(E.exit(s));assert(!E.move({...s,x:-25,y:-25},1,1));assert(!E.walkable(170,160));
for(const p of PLACES)assert(E.walkable(...p.door),p.id+' door blocked');
// Flood fill walkable grid to prove each entrance can be reached.
const start=PLACES.find(p=>p.id==='home').door.map(x=>2*Math.round(x/2));const queue=[start],seen=new Set([start.join(',')]);for(let i=0;i<queue.length;i++){const [x,y]=queue[i];for(const [dx,dy] of [[2,0],[-2,0],[0,2],[0,-2]]){const a=x+dx,b=y+dy,k=a+','+b;if(!seen.has(k)&&E.walkable(a,b)){seen.add(k);queue.push([a,b]);}}}
for(const p of PLACES)assert(queue.some(q=>E.dist(q,p.door)<4),p.id+' unreachable');
assert(!E.canEnter(s,'davidHome'));assert(!E.book(s,'cc','cafe',s.minute+60));
for(const e of EVENTS){const t=E.newState();t.minute=(e.day||0)*1440+600;t.inside=e.place;t.completed=[...(e.requires||[])];assert(E.available(t,e.npc).some(x=>x.id===e.id));}
s.met.push('cc');assert(E.book(s,'cc','davidHome',s.minute+60));assert(!E.book(s,'cc','park',s.minute+70));E.advance(s,60);assert(E.canEnter(s,'davidHome'));s.inside='davidHome';assert(E.meet(s,'cc'));assert.equal(s.appointments[0].status,'done');
assert(E.book(s,'cc','park',s.minute+60));E.advance(s,121);assert.equal(s.appointments[1].status,'missed');
const store={v:null,getItem(){return this.v},setItem(k,v){this.v=v}};assert(E.save(s,store));assert.deepEqual(E.restore(store),s);store.v='oops';assert.deepEqual(E.restore(store),E.newState());
assert.equal(NPCS.length,11);assert.equal(new Set(EVENTS.map(e=>e.id)).size,EVENTS.length);console.log('PASS: states, memories, relationships, duplicate event, collision, all reachable doors, event gates, appointments, save recovery');


