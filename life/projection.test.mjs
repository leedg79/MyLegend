import assert from 'node:assert/strict';
import {AXIS,project,unproject,screenDelta,geometry,bounds,pointHits,frontDepth} from './projection.mjs';
import {PLACES,BLOCKS,ROADS} from './city.mjs';
import {toWorld,toGeo} from './geo.mjs';
import {walkable,newState,restore} from './engine.mjs';
for(const [x,y] of [[0,0],[100,300],[400,850],[45,1060],[-5,20]]){
 const v=unproject(...project(x,y));assert(Math.hypot(v[0]-x,v[1]-y)<1e-8);
 const geo=toGeo(...toWorld(x,y));assert(Math.hypot(geo[0]-x,geo[1]-y)<1e-8);
 const screen=project(...screenDelta(x,y));assert(Math.hypot(screen[0]-x,screen[1]-y)<1e-8);
}
let count=0;
for(const r of ROADS.filter(r=>r.kind!=='coast'||r.n==='Paseo Marítimo')){
 for(let i=1;i<r.p.length;i++){const a=r.p[i-1],b=r.p[i];assert(Math.abs(a[0]-b[0])<1e-6||Math.abs(a[1]-b[1])<1e-6,r.n+' non-aligned segment');count++;}
}
for(const p of PLACES.filter(p=>!p.open)){const o=geometry(p),[x,y,w,h]=bounds(o.polygon);assert(x>=p.x-.001&&y>=p.y-.001&&x+w<=p.x+p.w+.001&&y+h<=p.y+p.h+.001,p.id+' footprint exceeds lot');assert(!pointHits(o.polygon,...p.door,2.2),p.id+' blocked door');assert(walkable(...p.door));assert(pointHits(o.polygon,p.x+p.w/2,p.y+p.h/2));assert(Math.abs(frontDepth(o,o.front[0])-o.front[1])<1e-6);}
const old={...newState(),version:'0.2.0',inside:null,x:697,y:1040};const restored=restore({getItem:()=>JSON.stringify(old)});assert(walkable(restored.x,restored.y));assert(Math.abs(restored.x-400)<28&&Math.abs(restored.y-1040)<28);
console.log('PASS: measured '+(Math.atan2(AXIS.xy,AXIS.xx)*180/Math.PI).toFixed(1)+'° / '+(Math.atan2(AXIS.yy,-AXIS.yx)*180/Math.PI).toFixed(1)+'° axes, '+count+' aligned urban road segments, footprint and save checks');
