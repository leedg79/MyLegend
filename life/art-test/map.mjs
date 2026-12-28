import {buildingGeometry,hitsBuilding,entrance,project} from './depth.mjs?v=3';
export {project};
export const places=[
{id:'home',name:'도현의 집',sprite:0,x:-6,z:-4.4,w:3.6,d:3.5,room:0},
{id:'cafe',name:'카페',sprite:1,x:-1.5,z:-4.4,w:3.6,d:3.5,room:1},
{id:'flower',name:'꽃집',sprite:2,x:3,z:-4.4,w:3.6,d:3.5},
{id:'school',name:'학교',sprite:3,x:-6,z:-9,w:4,d:3.4},
{id:'dojo',name:'태권도장',sprite:4,x:-1.5,z:-9,w:3.5,d:3.4,room:2},
{id:'apart',name:'주택',sprite:5,x:3,z:-9,w:3.6,d:3.5}
];
export const npcs=[{name:'루시아',sprite:1,x:-3.8,z:.6},{name:'이네스',sprite:2,x:2.2,z:2.6},{name:'아버지',sprite:3,x:-6,z:-1},{name:'다비드',sprite:4,x:5.7,z:1.4},{name:'앙헬리나',sprite:5,x:2,z:-1.25}];
export const props=[
{sprite:0,x:-8,z:4.8,w:104,block:.34},{sprite:0,x:-3,z:5.5,w:104,block:.34},{sprite:0,x:3.2,z:5.2,w:104,block:.34},{sprite:0,x:8,z:4.8,w:104,block:.34},
{sprite:1,x:-6.5,z:-1.8,w:38},{sprite:1,x:1,z:-1.8,w:38},{sprite:1,x:6,z:3.2,w:38},
{sprite:2,x:-4.2,z:4.8,w:72,block:.24},{sprite:2,x:4.2,z:4.9,w:72,block:.24},
{sprite:3,x:-7.6,z:-2.1,w:59},{sprite:3,x:4.6,z:-2.1,w:62},{sprite:3,x:1.8,z:-2.2,w:55},
{sprite:4,x:-.7,z:-1.3,w:107,block:.45},{sprite:5,x:7.5,z:-.2,w:104,block:.6},
{sprite:6,x:-1,z:5,w:86,block:.3},{sprite:6,x:5.5,z:5.1,w:86,block:.3}];
export const PLAYER={x:0,z:2};
export const buildings=places.map(p=>({...p,type:"building",geometry:buildingGeometry(p)}));
export const door=p=>entrance(buildings.find(b=>b.id===p.id).geometry);
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export function walkable(x,z,r=.20){return x-r>-10&&x+r<10&&z-r>-11&&z+r<6.9&&!buildings.some(p=>hitsBuilding(p.geometry,x,z,r))&&!props.some(p=>p.block&&Math.hypot(x-p.x,z-p.z)<p.block+r);}
export function move(p,dx,dz){const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.12));for(let i=0;i<n;i++){if(walkable(p.x+dx/n,p.z))p.x+=dx/n;if(walkable(p.x,p.z+dz/n))p.z+=dz/n;}}

