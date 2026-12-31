import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {NPCS, PLACES} from './data.mjs?v=21';
import {CORE_IDS,BETA_NPCS} from './beta-roster.mjs';

const db=JSON.parse(readFileSync(new URL('./characters.json',import.meta.url),'utf8'));
const uniq=(values,label)=>assert.equal(new Set(values).size,values.length,label);
const words=(x,label)=>assert.ok(Array.isArray(x)&&x.length&&x.every(v=>typeof v==='string'&&v.trim()),label);
const people=new Map(db.people.map(p=>[p.id,p]));
const external=new Set(db.externalPeople.map(p=>p.id));
const cities=new Map(db.cities.map(c=>[c.id,c]));
const places=new Set(PLACES.map(p=>p.id));
const events=new Map(db.people.flatMap(p=>p.milestones.map(e=>[e.id,{...e,owner:p.id}])));
uniq(db.people.map(p=>p.id),'unique characters');
uniq(db.externalPeople.map(p=>p.id),'unique background persons');
uniq(db.cities.map(c=>c.id),'unique cities');
uniq(db.people.flatMap(p=>p.milestones.map(e=>e.id)),'unique milestone IDs');
assert.equal(db.mode,'free_life');
assert.equal(db.people.filter(p=>p.kind==='player_template').length,1);
assert.deepEqual(db.people.filter(p=>p.kind==='npc').map(p=>p.id).sort(),NPCS.filter(n=>CORE_IDS.includes(n.id)).map(n=>n.id).sort(),'core narrative DB IDs');
assert.deepEqual(NPCS.filter(n=>!CORE_IDS.includes(n.id)).map(n=>n.id).sort(),BETA_NPCS.map(n=>n.id).sort(),'additional beta roster IDs');
for(const p of db.people){
 assert.ok(!external.has(p.id),'background and playable IDs must not overlap');
 assert.ok(p.profile.name&&p.profile.latinName&&p.goal);
 let {year,month,day}=p.profile.birth;
 assert.ok(Number.isInteger(year)&&year<=2018);
 assert.ok(month===null||Number.isInteger(month)&&month>=1&&month<=12);
 assert.ok(day===null||month!==null&&Number.isInteger(day)&&new Date(Date.UTC(year,month-1,day)).getUTCMonth()===month-1);
 assert.equal(p.profile.startAge,2018-year-(month!==null&&(month>7||month===7&&day!==null&&day>2)?1:0));
 assert.ok(cities.get(p.initial.city)?.implemented&&places.has(p.initial.home));
 for(const k of ['traits','values','interests','voice'])words(p.personality[k],p.id+'.'+k);
 for(const k of ['preferences','boundaries'])words(p.relationshipStyle[k],p.id+'.'+k);
 assert.ok(p.relationshipStyle.approach);
 words(p.sources,p.id+' sources');for(const src of p.sources)assert.ok(db.sources[src]);
 uniq(p.phases.map(v=>v.id),p.id+' phase IDs');
 const phases=new Set(p.phases.map(v=>v.id));
 assert.ok(phases.has(p.initial.phase));
 for(const ph of p.phases){
  assert.ok(ph.city===null||cities.has(ph.city));
  words(ph.habits,p.id+' phase habits');
  for(const l of ph.locations){
   const [city,place,...rest]=l.split(':');
   assert.ok(place&&!rest.length&& (city==='role'||cities.has(city)),l);
   if(city==='cadiz')assert.ok(places.has(place),l);
   if(city!=='role')assert.equal(city,ph.city,l);
  }
 }
 const initial=p.phases.find(ph=>ph.id===p.initial.phase);
 assert.equal(initial.city,p.initial.city);assert.ok(initial.locations.includes('cadiz:'+p.initial.home));
 for(const e of p.milestones){
  assert.ok(['anchor','conditional','simulation'].includes(e.policy));
  assert.ok(e.targetYear===null||Number.isInteger(e.targetYear)&&e.targetYear>=2018);
  assert.ok(e.phaseAfter===null||phases.has(e.phaseAfter),e.id);
  assert.ok(Array.isArray(e.requires)&&Array.isArray(e.options)&&Array.isArray(e.factors));
  assert.ok(e.detail.length>0);
  for(const r of e.requires){assert.ok(events.has(r)&&r!==e.id,r);const prev=events.get(r);if(e.targetYear!==null&&prev.targetYear!==null)assert.ok(prev.targetYear<=e.targetYear,r);}
  if(e.policy==='anchor')assert.ok(!e.requires.some(r=>events.get(r)?.owner==='player'),'independent NPC anchor');
 }
 uniq(p.relationships.map(r=>r.target),p.id+' relationships');
 const inverse={parent:'child',child:'parent',spouse:'spouse',close_friend:'close_friend'};
 for(const r of p.relationships){
  assert.ok(r.target!==p.id&&(people.has(r.target)||external.has(r.target)),r.target);
  if(people.has(r.target))assert.ok(people.get(r.target).relationships.some(x=>x.target===p.id&&x.type===inverse[r.type]),p.id+' reciprocal '+r.target);
 }
}
function visit(id,stack=new Set(),done=new Set()){
 if(done.has(id))return;assert.ok(!stack.has(id),'cycle: '+id);stack.add(id);
 for(const r of events.get(id).requires)visit(r,stack,done);
 stack.delete(id);done.add(id);
}
for(const id of events.keys())visit(id);
assert.equal(people.get('cc').profile.birth.month,2);
assert.equal(events.get('cc-paris').targetYear,2020);
assert.equal(events.get('cc-brand').targetYear,2028);
assert.equal(events.get('ines-reporter').targetYear,2025);
assert.equal(events.get('david-retire').policy,'conditional');
assert.equal(events.get('david-coach').policy,'conditional');
assert.deepEqual(events.get('angelina-next').requires,['cc-paris','david-retire']);
assert.equal(people.get('father').profile.latinName,'Seo Kim');
assert.equal(people.get('cc').initial.home,people.get('david').initial.home);
assert.equal(people.get('david').initial.home,people.get('angelina').initial.home);
console.log('PASS:',people.size,'person records;',external.size,'background references;',events.size,'milestones;',places.size,'existing venue IDs;',db.people.reduce((s,p)=>s+p.phases.length,0),'life phases');

