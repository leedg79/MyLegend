import assert from 'node:assert/strict';
import {buildings,places,door,walkable,npcs,PLAYER,move} from './map.mjs';
import {project,frontDepth,isInFront,hitsBuilding,orderScene,obscuresPlayer} from './depth.mjs';
const toWorld=(x,y)=>({x:x/86+y/43,z:y/43-x/86});
let cases=0;
for(const b of buildings){
 const g=b.geometry;
 assert.ok(hitsBuilding(g,b.x,b.z));
 const entry=door(b);assert.ok(walkable(entry.x,entry.z),'door '+b.id);
 for(const x of [g.left[0]+3,(g.left[0]+g.front[0])/2,g.front[0],(g.right[0]+g.front[0])/2,g.right[0]-3]){
  const y=frontDepth(g,x);
  const front={...toWorld(x,y+12),type:'player'},back={...toWorld(x,y-12),type:'player'};
  assert.ok(isInFront(g,front.x,front.z));assert.ok(!isInFront(g,back.x,back.z));
  assert.ok(!hitsBuilding(g,front.x,front.z));
  assert.ok(!obscuresPlayer(g,front));assert.ok(obscuresPlayer(g,back));
  assert.deepEqual(orderScene([b],[front]),[b,front]);assert.deepEqual(orderScene([b],[back]),[back,b]);cases+=2;
  const multi=orderScene(buildings,[front]);assert.ok(multi.indexOf(b)<multi.indexOf(front));
 }
}
for(const p of [...npcs,PLAYER])assert.ok(walkable(p.x,p.z));
const visited=new Set(),q=[[Math.round(PLAYER.x*5),Math.round(PLAYER.z*5)]];
while(q.length){const [x,z]=q.pop(),id=x+','+z;if(visited.has(id)||!walkable(x/5,z/5))continue;visited.add(id);q.push([x+1,z],[x-1,z],[x,z+1],[x,z-1]);}
for(const p of places){const d=door(p);assert.ok([...visited].some(i=>{const [x,z]=i.split(',').map(Number);return Math.hypot(x/5-d.x,z/5-d.z)<.75;}),'reachable '+p.id);}
console.log(cases+' facade front/back cases; every entrance and NPC reachable; '+visited.size+' walkable positions');
