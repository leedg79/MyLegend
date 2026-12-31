import {streetActors,citizens} from './street.mjs?v=30';
import {LAND,ROADS,PLACES,BLOCKS,NPCS} from './data.mjs?v=30';
import {MAP_BOUNDS,DISTRICTS,BEACHES,SCENERY,pointIn} from './city.mjs?v=30';
import {npcLocation,npcStatus,place} from './engine.mjs?v=30';
import {ATLAS as BASE} from './art-test/atlas.mjs?v=3';
import {LANDMARKS} from './landmarks.mjs?v=30';
import {AXIS,project as proj,geometry,frontDepth} from './projection.mjs?v=30';
import {toGeo} from './geo.mjs?v=30';
import {FACE_ATLASES,faceRect} from './face-expression.mjs?v=30';
import {mattePortrait,portraitPlacement} from './dialogue-presentation.mjs?v=34';
const cutoutCache=new Map();
function portraitCutout(im,face){
 const key=face.file+':'+face.rect.join(',');if(cutoutCache.has(key))return cutoutCache.get(key);
 const c=document.createElement('canvas');c.width=face.rect[2];c.height=face.rect[3];const g=c.getContext('2d',{willReadFrequently:true});
 g.drawImage(im,...face.rect,0,0,c.width,c.height);const data=g.getImageData(0,0,c.width,c.height);if(!data?.data)return null;
 const bounds=mattePortrait(data.data,c.width,c.height,{threshold:face.file.endsWith('/father.webp')&&face.rect[0]===0&&face.rect[1]===0?245:235});g.putImageData(data,0,0);const result=bounds?{c,bounds}:null;cutoutCache.set(key,result);return result;
}
const ATLAS={...Object.fromEntries(Object.entries(BASE).map(([k,a])=>[k,{...a,file:'art-test/'+a.file}])),landmarks:LANDMARKS};
const images={};for(const [key,a] of Object.entries(ATLAS)){if(key==='people'||key==='walk'||key==='buildings'||key==='props'||key==='rooms'||key==='landmarks'){const img=new Image();img.src=a.file;images[key]=img;}}
const faceImages={};
for(const id of Object.keys(FACE_ATLASES)){const img=new Image();img.src='assets/faces/'+id+'.webp';faceImages[id]=img;}
export const ready=Promise.all([...Object.values(images).map(im=>im.decode()),...Object.values(faceImages).map(im=>im.decode().catch(()=>null))]);
const poly=(g,p,c,stroke,sw=1)=>{g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fillStyle=c;g.fill();if(stroke){g.strokeStyle=stroke;g.lineWidth=sw;g.stroke();}};
const line=(g,p,c,w,closed=false)=>{g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));if(closed)g.closePath();g.strokeStyle=c;g.lineWidth=w;g.lineCap='round';g.lineJoin='round';g.stroke();};
const rng=seed=>()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
const rand=rng(1802);
const ground=document.createElement('canvas'),GW=MAP_BOUNDS.w,GH=MAP_BOUNDS.h;
ground.width=GW*2;ground.height=GH*2;
const b=ground.getContext('2d');b.scale(2,2);
poly(b,LAND,'#deceb0','#9e916f',3);
b.save();b.beginPath();LAND.forEach(([x,y],i)=>i?b.lineTo(x,y):b.moveTo(x,y));b.closePath();b.clip();
// Baked paving variation, plazas and coastal sand. No per-frame tile loops.
const colors=['#cfc2a8','#d8cbb1','#d4c8ad','#d9cfb8','#d6c6ab'];
for(let y=20;y<GH;y+=4)for(let x=30;x<GW;x+=4){if(!pointIn(x,y))continue;b.fillStyle=colors[Math.floor(rand()*colors.length)];b.fillRect(x+.15,y+.15,3.7,3.7);}
for(const beach of BEACHES){poly(b,beach,'#e4cd9b','#dcc18c',1.1);const minX=Math.min(...beach.map(p=>p[0])),maxX=Math.max(...beach.map(p=>p[0])),minY=Math.min(...beach.map(p=>p[1])),maxY=Math.max(...beach.map(p=>p[1]));for(let i=0;i<650;i++){const x=minX+rand()*(maxX-minX),y=minY+rand()*(maxY-minY);if(pointIn(x,y,beach)){b.fillStyle=rand()>.5?'#f4e5b5':'#d8be8d';b.fillRect(x,y,.8,.6);}}}
for(const p of PLACES.filter(p=>p.open&&p.w&&p.kind!=='beach')){
 if(p.kind==='park'){b.fillStyle='#9ab38a';b.fillRect(p.x,p.y,p.w,p.h);b.strokeStyle='#e8d9b7';b.lineWidth=4;b.strokeRect(p.x+4,p.y+4,p.w-8,p.h-8);line(b,[[p.x+p.w/2,p.y],[p.x+p.w/2,p.y+p.h]],'#e9dabe',5);line(b,[[p.x,p.y+p.h/2],[p.x+p.w,p.y+p.h/2]],'#e9dabe',4);}
 else if(p.kind==='plaza'){b.fillStyle='#e6d5b6';b.fillRect(p.x,p.y,p.w,p.h);b.strokeStyle='#b5a78c';b.lineWidth=1;b.strokeRect(p.x,p.y,p.w,p.h);for(let j=0;j<p.h;j+=5)for(let i=0;i<p.w;i+=5){b.fillStyle=(i+j)%10?'#e3d3b4':'#d6c5a6';b.fillRect(p.x+i+.25,p.y+j+.25,4.5,4.5);}}
 else{b.fillStyle='#bfb8a3';b.fillRect(p.x,p.y,p.w,p.h);}
}
for(const r of ROADS){line(b,r.p,'#aa9e89',r.w+3);line(b,r.p,'#e7d9bd',r.w+1);}
for(const r of ROADS){const main=r.kind==='main';line(b,r.p,main?'#9a9990':r.kind==='coast'?'#c7c0ad':'#c1b6a1',main?r.w-5:r.w-3);
 if(main){b.save();b.setLineDash([5,4]);line(b,r.p,'#f0e6c9',.65);b.restore();}else{b.save();b.setLineDash([2.4,2.4]);line(b,r.p,'#eae0ca55',.5);b.restore();}}
line(b,LAND,'#b5a385',2,true);b.restore();
const structures=[...PLACES.filter(p=>!p.open).map(p=>({...p,type:'building'})),...BLOCKS.map(([x,y,w,h,sprite],i)=>({id:'block-'+i,x,y,w,h,type:'building',sprite:sprite<6?sprite:undefined,landmarkArt:sprite===6?4:undefined}))];
const decorations=[...SCENERY,...PLACES.filter(p=>p.kind==='park').flatMap(p=>[.18,.82].flatMap(a=>[.19,.52,.84].map(f=>({x:p.x+p.w*a,y:p.y+p.h*f,sprite:0})))),...PLACES.filter(p=>p.kind==='plaza'&&p.w>0).flatMap(p=>[{x:p.x+p.w*.5,y:p.y+p.h*.5,sprite:5},{x:p.x+7,y:p.y+7,sprite:3},{x:p.x+p.w-7,y:p.y+p.h-7,sprite:2}])];
const city=structures.map(geometry).sort((a,b)=>a.front[1]-b.front[1]);
function sprite(g,set,i,x,y,w,h=0,flip=false){const r=ATLAS[set].rects[i];h=h||w*r[3]/r[2];g.save();g.translate(x,y);if(flip)g.scale(-1,1);g.drawImage(images[set],...r,-w/2,-h,w,h);g.restore();}
function spriteHeight(g,set,i,x,y,h,flip=false){const r=ATLAS[set].rects[i];sprite(g,set,i,x,y,h*r[2]/r[3],h,flip);}
const npcIndex={father:3,cc:1,ines:2,david:4,angelina:5};
function shadow(g,x,y,w,h){g.fillStyle='#39362e30';g.beginPath();g.ellipse(x+1,y+1,w,h,0,0,Math.PI*2);g.fill();}
let pH=64;
function player(g,x,y,motion={}){shadow(g,x,y,12,4);const d=motion.dir||0;if(motion.moving){spriteHeight(g,'walk',d*2+(motion.frame||0)%2,x,y,pH,d===1);}else if(d===0||d===1||d===7){spriteHeight(g,'people',0,x,y,pH,d===7);}else{spriteHeight(g,'walk',d*2,x,y,pH,d===1);}}
// Individual NPC identity sprites stay intact; the walk cycle is a lightweight
// procedural weight shift, bob and flip instead of reusing the player's art.
function npcSprite(g,x,y,n,h=62*zoomFactor,motion=null,clock=0){
 shadow(g,x,y,11,4);
 if(!motion?.moving){spriteHeight(g,'people',(npcIndex[n.id]??n.sprite??0),x,y,h);return;}
 const phase=clock*11+hashPhase(n.id),bob=Math.abs(Math.sin(phase))*2*zoomFactor;
 const [sx]=proj(motion.dx,motion.dy);
 g.save();g.translate(x,y-bob);g.rotate(Math.sin(phase)*.035);
 spriteHeight(g,'people',(npcIndex[n.id]??n.sprite??0),0,0,h*(1+.018*Math.sin(phase)),sx<0);g.restore();
}
const hashPhase=id=>[...id].reduce((a,c)=>a+c.charCodeAt(0),0)%12;
// Anonymous civilian art: small neutral-color figures with independent foot cycles.
const shirts=['#627d88','#aa785e','#767f53','#b4a48c','#60748d','#ad9395','#667b73'];
function civilianSprite(g,x,y,a,clock){
 const z=zoomFactor,h=47*z,phase=clock*10+a.variant,step=a.moving?Math.sin(phase)*4*z:0;
 const [sx]=proj(a.dx,a.dy),flip=sx<0?-1:1;
 shadow(g,x,y,7*z,3*z);g.save();g.translate(x,y-Math.abs(step)*.3);g.scale(flip,1);
 g.lineCap='round';g.lineWidth=5*z;g.strokeStyle='#35424a';
 g.beginPath();g.moveTo(-3*z,-17*z);g.lineTo(-3*z-step, -2*z);g.moveTo(3*z,-17*z);g.lineTo(3*z+step,-2*z);g.stroke();
 g.lineWidth=3*z;g.strokeStyle='#d0a184';g.beginPath();g.moveTo(-6*z,-29*z);g.lineTo(-8*z+step*.5,-18*z);g.moveTo(6*z,-29*z);g.lineTo(8*z-step*.5,-18*z);g.stroke();
 g.fillStyle=shirts[a.variant];g.beginPath();g.roundRect(-7*z,-32*z,14*z,17*z,3*z);g.fill();
 g.fillStyle='#d0a184';g.beginPath();g.ellipse(0,-38*z,4.5*z,6*z,0,0,Math.PI*2);g.fill();
 g.fillStyle=['#4f433a','#382e2d','#6b5140'][a.variant%3];g.beginPath();g.ellipse(-.6*z,-41*z,4.7*z,3.9*z,0,Math.PI,Math.PI*2);g.fill();
 g.restore();
}
export function portrait(canvas,n,expression='neutral',phase=null,faceToFace=false){const g=canvas.getContext('2d'),r=canvas.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);canvas.width=Math.max(1,r.width*d);canvas.height=Math.max(1,r.height*d);g.scale(d,d);const face=faceToFace?faceRect(n.id,phase,expression):null,im=faceImages[n.id];
 if(face&&im?.complete&&im.naturalWidth===1200&&im.naturalHeight===1100){
  const cut=portraitCutout(im,face);if(cut){g.drawImage(cut.c,...cut.bounds,...portraitPlacement(r.width,r.height,cut.bounds));return;}
 }const idx=npcIndex[n.id]??n.sprite??0,rect=ATLAS.people.rects[idx],h=Math.min(r.height*(faceToFace ? .995 : .94),r.width*.94*rect[3]/rect[2]);spriteHeight(g,'people',idx,r.width*(faceToFace ? .60 : .5),r.height*(faceToFace ? 1 : .94),h);}
function label(g,text,x,y,near=false){g.font=(near?'700 ':'600 ')+'11px system-ui';g.textAlign='center';const w=g.measureText(text).width+14;g.fillStyle=near?'#f4d998':'#223e44d9';g.beginPath();g.roundRect(x-w/2,y-18,w,18,5);g.fill();g.fillStyle=near?'#29464a':'#fff2dc';g.fillText(text,x,y-5);}
let camera=null,zoomFactor=1;
export function adjustZoom(delta){zoomFactor=Math.min(1.35,Math.max(.48,zoomFactor+delta));}
export function drawWorld(g,w,h,s,motion={},route=[],fraction=0,clock=0){
 const zoom=Math.min(3.15,Math.max(2.4,h/220))*zoomFactor,[tx,ty]=proj(s.x,s.y);
 if(!camera||Math.hypot(camera[0]-tx,camera[1]-ty)>90)camera=[tx,ty];else{camera[0]+=(tx-camera[0])*.22;camera[1]+=(ty-camera[1])*.22;}
 pH=64*zoomFactor;const [cx,cy]=camera,P=(x,y)=>[w/2+(x-cx)*zoom,h*.59+(y-cy)*zoom];
 const water=g.createLinearGradient(0,0,w,h);water.addColorStop(0,'#90c3c5');water.addColorStop(1,'#427f91');g.fillStyle=water;g.fillRect(0,0,w,h);
 // Draw a single pre-baked surface; transformed from the same navigation coordinates.
 g.save();g.setTransform(g.getTransform().multiply(new DOMMatrix([AXIS.xx*zoom,AXIS.xy*zoom,AXIS.yx*zoom,AXIS.yy*zoom,w/2-cx*zoom,h*.59-cy*zoom])));g.drawImage(ground,0,0,GW,GH);g.restore();
 if(route.length){g.save();g.setLineDash([5,7]);line(g,[[s.x,s.y],...route].map(p=>P(...proj(...p))),'#f9e19b',3.5);g.restore();}
 const visible=city.filter(o=>{const [x,y]=P(o.cx,o.baseY);return x+o.width*zoom/2>=-30&&x-o.width*zoom/2<=w+30&&y>=-30&&y-o.height*zoom<=h+30;});
 const actors=[...decorations.map(a=>({...a,type:'prop'})),{x:s.x,y:s.y,type:'player'}];
 for(const a of streetActors(s,fraction))actors.push({...a,type:'npc'});
 for(const a of citizens(s,fraction))actors.push({...a,type:'citizen'});
 const slots=Array.from({length:visible.length+1},()=>[]);
 for(const a of actors){const [x,y]=proj(a.x,a.y),[sx,sy]=P(x,y);if(sx<-100||sx>w+100||sy<-50||sy>h+100)continue;let lo=0,hi=visible.length,normal=0;
  visible.forEach((o,i)=>{if(y>=o.front[1])normal=i+1;if(x<o.cx-o.width/2-4||x>o.cx+o.width/2+4)return;if(y>=frontDepth(o,x)-.1)lo=Math.max(lo,i+1);else hi=Math.min(hi,i);});
  slots[lo>hi?lo:Math.max(lo,Math.min(hi,normal))].push({...a,sx,sy});
 }
 const playerPlane=proj(s.x,s.y);
 for(let i=0;i<slots.length;i++){
  slots[i].sort((a,b)=>proj(a.x,a.y)[1]-proj(b.x,b.y)[1]).forEach(a=>{if(a.type==='player')player(g,a.sx,a.sy,motion);else if(a.type==='npc'){npcSprite(g,a.sx,a.sy,a.n,62*zoomFactor,a,clock);if(Math.hypot(a.x-s.x,a.y-s.y)<25){label(g,'··· '+a.n.name+(a.companion&&a.mode==='pause'?' · 대화 중':''),a.sx,a.sy-66*zoomFactor);if(a.saying&&Math.floor(clock/3)%2===(hashPhase(a.id)%2))label(g,a.saying,a.sx,a.sy-66*zoomFactor-21);}}else if(a.type==='citizen'){civilianSprite(g,a.sx,a.sy,a,clock);}else{const sizes=[23,8,18,14,18,20,22,7],sw=sizes[a.sprite]*zoom;shadow(g,a.sx,a.sy,sw*.32,4);sprite(g,'props',a.sprite,a.sx,a.sy,sw);}});
  const o=visible[i];if(!o)continue;const [x,y]=P(o.cx,o.baseY);poly(g,o.screen.map(v=>P(v[0]+1.4,v[1]+1.5)),'#6157442c');
  const [px,py]=playerPlane,behind=px>=o.cx-o.width/2-3&&px<=o.cx+o.width/2+3&&py<frontDepth(o,px)-.1&&py>=o.baseY-o.height&&py-pH/zoom<o.baseY;
  g.save();if(behind)g.globalAlpha=.42;sprite(g,o.set,o.i,x,y,o.width*zoom,o.height*zoom);g.restore();
 }
 for(const p of PLACES){const [x,y]=P(...proj(...p.door)),d=Math.hypot(s.x-p.door[0],s.y-p.door[1]);if(x<10||x>w-10||y<25||y>h-15)continue;if(d<34){g.fillStyle=d<14?'#f4dc9c':'#355862';g.beginPath();g.arc(x,y,3.5,0,7);g.fill();label(g,p.name,x,y+22,d<14);}}
}
export function drawInterior(g,w,h,s){
 pH=64;const p=place(s.inside),grad=g.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#779494');grad.addColorStop(1,'#213c43');g.fillStyle=grad;g.fillRect(0,0,w,h);
 const scale=Math.min(w*.8,h*.88),list=NPCS.filter(n=>npcLocation(s,n.id)===p.id);
 if(p.room!==undefined)sprite(g,'rooms',p.room,w/2,h*.93,scale);
 else if(p.landmarkArt!==undefined)sprite(g,'landmarks',p.landmarkArt,w/2,h*.79,Math.min(w*.78,h*.95));
 else if(p.open){const floor=[[w*.13,h*.58],[w*.5,h*.36],[w*.87,h*.58],[w*.5,h*.85]];poly(g,floor,p.kind==='beach'?'#e6d0a0':p.kind==='park'?'#a2b88f':'#dfceb0');if(p.kind==='park'){sprite(g,'props',0,w*.28,h*.57,75);sprite(g,'props',0,w*.72,h*.57,75);}else if(p.kind==='plaza')sprite(g,'props',5,w*.5,h*.57,70);}
 else{const floor=[[w*.12,h*.6],[w*.5,h*.34],[w*.88,h*.6],[w*.5,h*.88]];poly(g,floor,'#c7b797');sprite(g,'buildings',p.sprite??0,w/2,h*.58,Math.min(w*.48,h*.52));}
 list.forEach((n,i)=>{const x=w/2+(i-(list.length-1)/2)*80,y=h*.72;npcSprite(g,x,y,n,62);label(g,n.name,x,y-65)});player(g,w*.5,h*.86);
}
let mapPins=[];
export function mapHit(x,y){let best=null,d=20;for(const a of mapPins){const dd=Math.hypot(a.x-x,a.y-y);if(dd<d){d=dd;best=a.id;}}return best;}
export function drawMap(canvas,s,route=[],selected=null){
 const r=canvas.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2),w=r.width,h=r.height;canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);const g=canvas.getContext('2d');g.scale(d,d);
 const k=Math.min((w-22)/GW,(h-26)/GH),ox=(w-GW*k)/2,oy=(h-GH*k)/2,P=(x,y)=>{const [gx,gy]=toGeo(x,y);return [ox+gx*k,oy+gy*k]};g.fillStyle='#518994';g.fillRect(0,0,w,h);poly(g,LAND.map(p=>P(...p)),'#deceb0','#ccbc9b',1);for(const p of BEACHES)poly(g,p.map(v=>P(...v)),'#e4cd9b');for(const r of ROADS){const pts=[];for(let i=0;i<r.p.length-1;i++){const a=r.p[i],b=r.p[i+1],n=Math.max(1,Math.ceil(Math.abs(b[1]-a[1])/20));for(let j=0;j<n;j++)pts.push(P(a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n));}pts.push(P(...r.p.at(-1)));line(g,pts,'#a9a18f',Math.max(1,r.w*k));line(g,pts,'#f0e6d0',Math.max(.7,(r.w-3)*k));}for(const o of city)poly(g,o.polygon.map(p=>P(...p)),o.landmark?'#bd9b68':'#b2a28c');
 if(route.length)line(g,[[s.x,s.y],...route].map(p=>P(...p)),'#bd7835',2.6);
 const font=Math.min(11,Math.max(8,k*16));g.font='700 '+font+'px system-ui';g.fillStyle='#f5eed9';g.textAlign='left';g.fillText('N ↑',10,16);
 // Pins plus separately readable place list; names can overlap at city-map scale.
 mapPins=PLACES.map((p,i)=>{const [x,y]=P(...p.door);const active=p.id===selected;g.fillStyle=active?'#eabb73':p.landmark?'#a36335':p.fictional?'#39666b':'#535d45';g.beginPath();g.arc(x,y,active?5:3,0,7);g.fill();if(active){g.strokeStyle='#fff';g.lineWidth=1.5;g.stroke();}return {id:p.id,x,y};});
 const important=['park','beach','market','cathedral','gate','santaBeach','victoriaBeach','stadium','cortadura'];
 for(const id of important){const p=place(id),[x,y]=P(...p.door);g.font='600 '+font+'px system-ui';const tw=g.measureText(p.name).width;let side=['market','cathedral','gate','stadium'].includes(id)?1:-1;if(side===1&&x+8+tw>w-5)side=-1;if(side===-1&&x-8-tw<5)side=1;const endX=side===1?Math.min(x+8,w-tw-5):Math.max(x-8,tw+5);g.textAlign=side===1?'left':'right';g.strokeStyle='#163f48aa';g.lineWidth=2.8;g.strokeText(p.name,endX,y-2);g.fillStyle='#fff4df';g.fillText(p.name,endX,y-2);}
 const [x,y]=P(s.x,s.y);g.beginPath();g.arc(x,y,5.5,0,7);g.fillStyle='#c13533';g.fill();g.strokeStyle='#fff';g.lineWidth=1.7;g.stroke();
}



