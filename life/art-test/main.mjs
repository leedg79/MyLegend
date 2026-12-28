import {ATLAS} from './atlas.mjs?v=3';
import {places,buildings,npcs,props,PLAYER,door,distance,walkable,move,project} from './map.mjs?v=3';
import {orderScene,obscuresPlayer} from './depth.mjs?v=3';
const $=id=>document.getElementById(id),canvas=$('world'),g=canvas.getContext('2d',{alpha:false});
const images={};for(const [k,a] of Object.entries(ATLAS)){const img=new Image();img.src=a.file;images[k]=img;}
await Promise.all(Object.values(images).map(img=>img.decode()));
let width=1,height=1,dpr=1,zoom=.85,scale=1,room=null,position={...PLAYER},camera={x:PLAYER.x-.75,z:PLAYER.z-1.15},lastDir=0,moving=false,frame=0,walkClock=0;
const names={people:['도현','루시아 (CC)','이네스','아버지','다비드','앙헬리나'],buildings:places.map(p=>p.name),props:['오렌지 나무','가로등','벤치','꽃 화분','카페 테이블','분수','화단','볼라드'],rooms:['도현의 집','카페','태권도장']};
function drawSprite(ctx,set,index,x,y,w,h=0,flip=false){const r=ATLAS[set].rects[index];if(!r)return;const [sx,sy,sw,sh]=r;h=h||w*sh/sw;ctx.save();ctx.translate(x,y);if(flip)ctx.scale(-1,1);ctx.drawImage(images[set],sx,sy,sw,sh,-w/2,-h,w,h);ctx.restore();}
function heightSprite(ctx,set,index,x,y,h,flip=false){const r=ATLAS[set].rects[index];drawSprite(ctx,set,index,x,y,h*r[2]/r[3],h,flip);}
function resize(){const r=canvas.getBoundingClientRect();width=r.width;height=r.height;dpr=Math.min(devicePixelRatio||1,1.5);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);scale=Math.min(1.15,Math.max(.58,height/450))*zoom;}
addEventListener('resize',resize);resize();
function seeded(seed){return()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}}
const random=seeded(148);function path(ctx,points,fill,stroke=null){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}}
const bg=document.createElement('canvas');bg.width=2300;bg.height=1350;const b=bg.getContext('2d');const bx=1150,by=675;
const P=(x,z)=>{const [a,c]=project(x,z);return [bx+a,by+c]};
function diamond(x,z,w=1,d=1){return [P(x,z),P(x+w,z),P(x+w,z+d),P(x,z+d)];}
const sea=b.createLinearGradient(0,0,0,bg.height);sea.addColorStop(0,'#8bc0c0');sea.addColorStop(.6,'#609fa5');sea.addColorStop(1,'#397d91');b.fillStyle=sea;b.fillRect(0,0,bg.width,bg.height);
for(let i=0;i<350;i++){let x=random()*bg.width,y=random()*bg.height,len=8+random()*78;b.strokeStyle='rgba(230,248,235,'+(random()*.10)+')';b.lineWidth=.6+random()*1.2;b.beginPath();b.moveTo(x,y);b.quadraticCurveTo(x+len*.5,y-2,x+len,y);b.stroke();}
path(b,diamond(-10.7,-11.7,21.4,19.2),'#c0a076');path(b,diamond(-10.4,-11.4,20.8,18.6),'#d8c5a1');
for(let z=-11;z<7;z++)for(let x=-10;x<10;x++){
 const road=z>=-2&&z<=4,walk=z===5||z===-2, palette=walk?['#cab997','#d5c4a6','#dfcdb1','#c5b28f']:road?['#bcb4a1','#c8c0aa','#b1aa99','#d1c7b0']:['#e3d4b7','#d7c7a8','#d2c09f','#e9dbbd'];
 let q=diamond(x,z);path(b,q,palette[Math.floor(random()*palette.length)],'#a79b8340');
 // Small irregular pavers with staggered bonds, baked once.
 for(let j=0;j<4;j++)for(let i=0;i<4;i++){const xx=x+i/4,zz=z+j/4,pt=diamond(xx+.010,zz+.010,.23,.23);const c=palette[Math.floor(random()*palette.length)];path(b,pt,c,'rgba(112,101,86,.15)');if(random()>.8){const [ax,ay]=P(xx+.09,zz+.10);b.fillStyle='#faf5db60';b.fillRect(ax,ay,1.5,1);}}
}
for(let i=-10;i<10;i++){path(b,diamond(i,5.8,.91,.14),'#f5e4b9','#b29d75');path(b,diamond(i,-2.07,.91,.14),'#eee1c1','#b6a27e');}
for(let i=-10;i<10;i++){path(b,diamond(i,7.03,.98,.23),'#d5b991','#9d855f');const [x,y]=P(i,7.25);const [xx,yy]=P(i+.98,7.25);path(b,[[x,y],[xx,yy],[xx,yy+12],[x,y+12]],'#8b806d');}
function toPoint(x,z){return screenPoint(...project(x,z));}
function screenPoint(px,py){const [cx,cy]=project(camera.x,camera.z);return [width/2+(px-cx)*scale,height*.61+(py-cy)*scale];}
function shadow(x,y,w,h){g.save();g.fillStyle='#33382c30';g.beginPath();g.ellipse(x+4*scale,y+1*scale,w*scale,h*scale,0,0,Math.PI*2);g.fill();g.restore();}
function label(text,x,y){g.font='600 '+Math.max(10,11*scale)+'px system-ui';g.textAlign='center';const w=g.measureText(text).width+12;g.fillStyle='#213d40d9';g.beginPath();g.roundRect(x-w/2,y-15,w,17,5);g.fill();g.fillStyle='#fff0da';g.fillText(text,x,y-3);}
const pairs=[[0,1],[2,3],[4,5],[6,7],[8,9],[10,11],[12,13],[14,15]];
function playerSprite(x,y,H){shadow(x,y,15,5);if(moving){let pair=pairs[lastDir];let flip=lastDir===1; // generated southeast row faced southwest, so mirror in game
heightSprite(g,'walk',pair[frame%2],x,y-(frame%2?1.8:0)*scale,H,flip);}else if(lastDir===0||lastDir===1||lastDir===7){heightSprite(g,'people',0,x,y,H,lastDir===7);}else{heightSprite(g,'walk',pairs[lastDir][0],x,y,H,lastDir===1);}}
function renderWorld(){const [cx,cy]=project(camera.x,camera.z);const sky=g.createLinearGradient(0,0,0,height);sky.addColorStop(0,'#88b1b3');sky.addColorStop(1,'#629c9f');g.fillStyle=sky;g.fillRect(0,0,width,height);g.drawImage(bg,width/2-(bx+cx)*scale,height*.61-(by+cy)*scale,bg.width*scale,bg.height*scale);
const objects=orderScene(buildings,[...props.map(p=>({...p,type:'prop'})),...npcs.map(p=>({...p,type:'npc'})),{...position,type:'player'}]);
for(const o of objects){const [x,y]=toPoint(o.x,o.z);
if(o.type==='building'){const geo=o.geometry,[sx,sy]=screenPoint(geo.x,geo.y),w=geo.width*scale,h=geo.height*scale;
if(sx+w/2<0||sx-w/2>width||sy-h>height||sy<0)continue;
const [fx,fy]=screenPoint(...geo.front);shadow(fx,fy,w/scale*.35,10);
g.save();if(obscuresPlayer(geo,position))g.globalAlpha=.42;drawSprite(g,'buildings',o.sprite,sx,sy,w,h);g.restore();
const entrance=door(o);if(distance(position,entrance)<1.55){const [ex,ey]=toPoint(entrance.x,entrance.z);label(o.name,ex,ey+17*scale);}}
else if(o.type==='prop'){if(x< -120||x>width+120||y<-120||y>height+160)continue;shadow(x,y,15,5);drawSprite(g,'props',o.sprite,x,y,o.w*scale);}
else if(o.type==='npc'){shadow(x,y,14,4);heightSprite(g,'people',o.sprite,x,y,67*scale);if(distance(position,o)<1.55)label(o.name,x,y-75*scale);}
else{playerSprite(x,y,73*scale);}}
}
function renderRoom(){const gradient=g.createLinearGradient(0,0,0,height);gradient.addColorStop(0,'#688180');gradient.addColorStop(1,'#243b40');g.fillStyle=gradient;g.fillRect(0,0,width,height);const r=ATLAS.rooms.rects[room],ratio=r[2]/r[3],w=Math.min(width*.84,height*.87*ratio),h=w/ratio;drawSprite(g,'rooms',room,width/2,height*.91,w,h);const xp=width/2+(position.x)*20*scale,yp=height*.71+(position.z)*10*scale;playerSprite(xp,yp,69*scale);}
function node(tag,txt,cls){const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n}
function button(txt,fn){const n=node('button',txt);n.onclick=fn;return n}
function panel(title){const p=$('panel');p.hidden=false;keys.clear();joy=[0,0];$('knob').style.transform='';const head=node('div',undefined,'panelHead');head.append(node('h2',title),button('닫기 ×',()=>p.hidden=true));p.replaceChildren(head);return p;}
function catalog(){const p=panel('2.5D 디자인 에셋');p.append(node('div','실제 게임에서 사용 중인 원본 스프라이트입니다.','panelNote'));for(const [key,lis] of Object.entries(names)){p.append(node('div',({people:'SD 캐릭터',buildings:'건축물',props:'거리 소품',rooms:'실내'})[key],'panelTitle'));const grid=node('div',undefined,'grid');lis.forEach((name,i)=>{const card=node('div',undefined,'card'),c=node('canvas');c.width=225;c.height=220;const ct=c.getContext('2d');const r=ATLAS[key].rects[i];drawSprite(ct,key,i,112,210,Math.min(210,200*r[2]/r[3]));card.append(c,node('span',name));grid.append(card)});p.append(grid);}}
let previous={...PLAYER};
function enterRoom(i){if(room===null)previous={...position};room=i;position={x:0,z:0};$('panel').hidden=true;update();}
function leaveRoom(){room=null;position={...previous};camera={x:position.x-.75,z:position.z-1.15};update();}
function roomMenu(){const p=panel('실내 디자인');const grid=node('div',undefined,'grid');names.rooms.forEach((n,i)=>{const c=node('div',undefined,'card');c.append(button(n,()=>enterRoom(i)));grid.append(c)});p.append(grid);}
function nearest(){const list=[...places.map(p=>({p,d:distance(position,door(p)),type:'place'})),...npcs.map(p=>({p,d:distance(position,p),type:'npc'}))];return list.sort((a,b)=>a.d-b.d)[0];}
function action(){if(room!==null){leaveRoom();return}const n=nearest();if(n.d>1.6)return;if(n.type==='place'){if(n.p.room!==undefined)enterRoom(n.p.room);else{const p=panel(n.p.name);p.append(node('p','외관 디자인 검증용 장소입니다. 실내 에셋은 준비 중입니다.'));}}else{const p=panel(n.p.name);const card=node('div',undefined,'card'),c=node('canvas');c.width=200;c.height=220;heightSprite(c.getContext('2d'),'people',n.p.sprite,100,215,205);card.append(c,node('p','SD 캐릭터 디자인 테스트 · 본 게임의 대화는 사실주의 인물 CG를 유지합니다.'));p.append(card);}}
function update(){if(room!==null){$('place').querySelector('strong').textContent=names.rooms[room];$('action').textContent='밖으로 나가기';$('action').disabled=false;}else{$('place').querySelector('strong').textContent='카디스 구시가지';const n=nearest();$('action').textContent=n.d<1.6?(n.type==='npc'?n.p.name+' · 말 걸기':n.p.name+' · 입장'):'가까이 이동';$('action').disabled=n.d>=1.6;}}
$('action').onclick=action;$('catalog').onclick=catalog;$('room').onclick=roomMenu;$('zoomIn').onclick=()=>{zoom=Math.min(1.65,zoom+.15);resize()};$('zoomOut').onclick=()=>{zoom=Math.max(.65,zoom-.15);resize()};$('reset').onclick=()=>{room=null;position={...PLAYER};camera={x:PLAYER.x-.75,z:PLAYER.z-1.15};zoom=.85;resize();update()};
const keys=new Set();let joy=[0,0],pid=null;
const stick=$('joystick');function point(e){const r=stick.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2,lim=r.width*.31,m=Math.max(lim,Math.hypot(x,y));joy=[x/m,y/m];$('knob').style.transform='translate('+joy[0]*lim+'px,'+joy[1]*lim+'px)';}
stick.addEventListener('pointerdown',e=>{pid=e.pointerId;stick.setPointerCapture(pid);point(e)});stick.addEventListener('pointermove',e=>{if(pid===e.pointerId)point(e)});for(const type of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(type,e=>{if(pid===e.pointerId){pid=null;joy=[0,0];$('knob').style.transform=''}});
addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','e'].includes(k)){e.preventDefault();keys.add(k);if(k==='e'&&!e.repeat&&$('panel').hidden)action();}if(k==='escape')$('panel').hidden=true;});addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));addEventListener('blur',()=>{keys.clear();joy=[0,0];$('knob').style.transform=''});
let previousTime=performance.now(),sample=previousTime,frames=0;function tick(now){const dt=Math.min(.12,(now-previousTime)/1000);previousTime=now;let x=joy[0]+(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0),y=joy[1]+(keys.has('s')||keys.has('arrowdown')?1:0)-(keys.has('w')||keys.has('arrowup')?1:0);const m=Math.max(1,Math.hypot(x,y));x/=m;y/=m;moving=false;if($('panel').hidden&&Math.abs(x)+Math.abs(y)>.08){lastDir=(Math.round(Math.atan2(x,y)/(Math.PI/4))+8)%8;const px=position.x,pz=position.z,dx=(x+y*1.4)*dt*1.55,dz=(-x+y*1.4)*dt*1.55;if(room!==null){position.x=Math.max(-2,Math.min(2,position.x+dx));position.z=Math.max(-1.4,Math.min(1.0,position.z+dz));}else move(position,dx,dz);moving=Math.hypot(position.x-px,position.z-pz)>.0001;walkClock+=dt;frame=Math.floor(walkClock*6)%2;}
if(room===null){camera.x+=(position.x-.75-camera.x)*Math.min(1,dt*7);camera.z+=(position.z-1.15-camera.z)*Math.min(1,dt*7);}
g.setTransform(dpr,0,0,dpr,0,0);if(room!==null)renderRoom();else renderWorld();frames++;if(now-sample>=1000){$('stats').textContent='2D · '+Math.round(frames*1000/(now-sample))+' FPS';$('stats').dataset.position=position.x.toFixed(2)+','+position.z.toFixed(2);$('stats').dataset.room=room===null?'outdoor':room;$('stats').dataset.direction=lastDir;$('stats').dataset.moving=String(moving);sample=now;frames=0;update();}requestAnimationFrame(tick);}
$('status').hidden=true;update();requestAnimationFrame(tick);
