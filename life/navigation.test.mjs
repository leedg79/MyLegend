import assert from 'node:assert/strict';
import {PLACES,BLOCKS,LAND,DISTRICTS,pointIn} from './city.mjs';
import {findRoute} from './navigation.mjs';
import {newState,move,dist,walkable,restore} from './engine.mjs';
const home=PLACES.find(p=>p.id==='home'), stadium=PLACES.find(p=>p.id==='stadium');
assert.equal(PLACES.length,22);
assert.equal(DISTRICTS.length,6);
assert(stadium.y>home.y&&stadium.x>home.x);
assert(PLACES.every(p=>pointIn(...p.door)&&walkable(...p.door)));
assert(BLOCKS.length>=25);
let reached=0;
for(const p of PLACES){
 const route=findRoute(home.door,p.door);assert(route.length,p.id+' route');
 const s={...newState(),x:home.door[0],y:home.door[1],inside:null};
 for(const target of route){let n=0;while(dist([s.x,s.y],target)>.8&&n++<1500){
  const d=dist([s.x,s.y],target),v=Math.min(2,d);assert(move(s,(target[0]-s.x)*v/d,(target[1]-s.y)*v/d),p.id+' movement blocked');
 }assert(n<1500,p.id+' route timeout');}
 assert(dist([s.x,s.y],p.door)<=1,p.id+' arrival');reached++;
}
const old={...newState(),version:'0.1.0',x:122,y:116,inside:'home',training:4,memories:[{npc:'father',id:'test',text:'기억'}]};
const restored=restore({getItem:()=>JSON.stringify(old)});
assert.deepEqual([restored.x,restored.y],home.door);assert.equal(restored.training,4);assert.equal(restored.memories.length,1);
console.log('PASS: '+reached+' physical destination routes, 6 districts, ' + BLOCKS.length + ' decorative buildings, save migration');
