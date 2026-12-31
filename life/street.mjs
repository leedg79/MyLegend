import {BETA_GREETINGS} from './beta-roster.mjs?v=30';
import {relation,mood,profile,decide} from './social.mjs?v=30';
// Deterministic street layer. The existing life schedule remains the authority.
import {NPCS,PLACES,ROADS} from './data.mjs?v=30';
import {npcStatus as scheduledStatus} from './life-schedule.mjs?v=30';
import {walkable,dist} from './engine.mjs?v=30';
import {routePosition} from './navigation.mjs?v=30';

const DAY=1440, MAX_CITIZENS=20, TALK_RADIUS=14;
const venues=new Map(PLACES.map(p=>[p.id,p]));
const names=new Map(NPCS.map(p=>[p.id,p]));
const pairs=[['cc','ines'],['david','angelina']];
const hash=str=>{let h=2166136261;for(const c of str)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const frac=f=>Math.max(0,Math.min(.999,Number.isFinite(f)?f:0));
const clear=(a,b,r=2.2)=>{
 const n=Math.max(1,Math.ceil(dist(a,b)/1.5));
 for(let i=0;i<=n;i++){const q=mix(a,b,i/n);if(!walkable(...q,r))return false;}
 return true;
};
// Road corridors are sampled once, split at blocked sections, and never run A* for ambient citizens.
let lanes;
function getLanes(){
 if(lanes)return lanes;
 lanes=[];
 for(const road of ROADS)for(let j=1;j<road.p.length;j++){
  const a=road.p[j-1],b=road.p[j],len=dist(a,b);if(len<4)continue;
  const nx=-(b[1]-a[1])/len,ny=(b[0]-a[0])/len;
  for(const side of [-1,1]){
   const offset=Math.max(2,road.w*.29)*side;
   const start=[a[0]+nx*offset,a[1]+ny*offset],end=[b[0]+nx*offset,b[1]+ny*offset];
   const count=Math.ceil(len/3),points=Array.from({length:count+1},(_,i)=>mix(start,end,i/count));
   let run=null;
   const add=(from,to)=>{
    if(dist(from,to)<12)return;
    const n=Math.max(1,Math.ceil(dist(from,to)/38));
    for(let k=0;k<n;k++){
     const p=mix(from,to,k/n),q=mix(from,to,(k+1)/n);
     if(dist(p,q)>=8)lanes.push({id:lanes.length,a:p,b:q,mid:mix(p,q,.5),len:dist(p,q)});
    }
   };
   for(let i=0;i<points.length;i++){
    const p=points[i],ok=walkable(...p,3)&&(!run||clear(points[i-1],p,3));
    if(!ok){if(run)add(run,points[i-1]);run=null;}
    if(ok&&!run)run=p;
   }
   if(run)add(run,points.at(-1));
  }
 }
 return lanes;
}
// Fixed candidate walks per venue, generated lazily. No per-person path searches each frame.
const walks=new Map();
function candidates(id){
 if(walks.has(id))return walks.get(id);
 const p=venues.get(id);if(!p)return [];
 const road=getLanes().map(l=>l.mid).filter(q=>dist(p.door,q)>=12&&dist(p.door,q)<=50).sort((a,b)=>dist(p.door,a)-dist(p.door,b));
 const options=[];
 for(const q of road){
  if(options.some(old=>dist(q,old)<12))continue;
  // Select only a clear short walking corridor: no search storm on first visit.
  if(clear(p.door,q,3)){
   options.push(q);if(options.length>=3)break;
  }
 }
 // Fallback short walks from the door, always checking the whole segment.
 if(!options.length)for(let i=0;i<16&&options.length<3;i++){
  const a=i*Math.PI/8,q=[p.door[0]+16*Math.cos(a),p.door[1]+16*Math.sin(a)];
  if(clear(p.door,q,3))options.push(q);
 }
 walks.set(id,options);return options;
}
function base(s,id){return scheduledStatus(s,id);}
function free(r){return r?.city==='cadiz'&&!r.busy&&!r.transit&&!!r.place;}
function plan(s,id,r){
 if(!free(r))return null;
 const hour=Math.floor(s.minute/60)%24,minute=s.minute%60;
 if(hour<9||hour>=21||minute<25||minute>=45)return null;
 // Friends/family only walk together if they are both actually free at the same venue.
 const pair=pairs.find(a=>a.includes(id));
 const companion=pair?.find(n=>n!==id);
 const other=companion&&base(s,companion);
 const together=!!other&&free(other)&&other.place===r.place&&relation(s,id,companion).conflict<25&&relation(s,companion,id).conflict<25;
 const key=together?pair.join('+'):id;
 const opts=candidates(r.place);if(!opts.length)return null;
 const seed=hash(key+'|'+Math.floor(s.minute/60)+'|'+r.place);
 // Shared excursions are a little more common; lone NPCs also sometimes stay at the venue.
 if(seed%5===0)return null;
 return {from:venues.get(r.place).door,to:opts[seed%opts.length],companion:together?companion:null,second:together&&pair[1]===id,venue:r.place};
}
function offsetStop(pos,angle){
 for(const a of [angle,angle+Math.PI/2,angle+Math.PI,angle-Math.PI/2]){
  const q=[pos[0]+4.5*Math.cos(a),pos[1]+4.5*Math.sin(a)];if(clear(pos,q))return q;
 }
 return pos;
}
function along(a,b,p){return routePosition(a,b,Math.max(0,Math.min(1,p)));}
function routeActor(a,b,p,moving=true){
 const pos=along(a,b,p);if(!pos)return null;
 const next=along(a,b,Math.min(1,p+.015)),prev=along(a,b,Math.max(0,p-.015));
 return {x:pos[0],y:pos[1],moving,dx:next&&prev?next[0]-prev[0]:0,dy:next&&prev?next[1]-prev[1]:0};
}
function excursion(s,id,r,f){
 const p=plan(s,id,r);if(!p)return null;
 const t=s.minute%60+frac(f);
 // 25–31 outward, 31–38 pause and chat, 38–45 return.
 let a;
 const follow=v=>p.second?v-.11*Math.sin(Math.PI*v):v;
 if(t<31)a=routeActor(p.from,p.to,follow((t-25)/6));
 else if(t<38){
  const q=p.second?offsetStop(p.to,Math.atan2(p.to[1]-p.from[1],p.to[0]-p.from[0])+Math.PI/2):p.to;
  a={x:q[0],y:q[1],moving:false,dx:0,dy:0};
 }else a=routeActor(p.to,p.from,follow((t-38)/7));
 if(!a)return null;
 return {...a,mode:t>=31&&t<38?'pause':'stroll',companion:p.companion,activity:t>=31&&t<38?(p.companion?'함께 이야기 중':'거리에서 잠시 쉬는 중'):(p.companion?'함께 산책 중':'산책 중'),venue:p.venue,saying:t>=31&&t<38&&p.companion?({cc:'조금 더 걷자!',ines:'응, 여긴 조용해서 좋아.',david:'오늘 바람이 좋네.',angelina:'그러게, 천천히 걸어요.'}[id]):null};
}
// Single authoritative actor position used by rendering, interaction and schedule presence.
export function streetActor(s,id,f=0){
 const n=names.get(id),r=n&&base(s,id);if(!r||r.city!=='cadiz')return null;
 let a;
 if(r.transit){
  const from=venues.get(r.from),to=venues.get(r.destination);
  if(from&&to)a=routeActor(from.door,to.door,r.progress+frac(f)/10);
  if(a)a={...a,mode:'transit',activity:'이동 중',companion:null};
 }else{
  a=excursion(s,id,r,f);
  if(!a){
   const p=venues.get(r.place);
   if(!p?.open||p.private)return null;
   const q=offsetStop(p.door,(hash(id)%8)*Math.PI/4);
   a={x:q[0],y:q[1],moving:false,dx:0,dy:0,mode:'venue',activity:r.activity,companion:null,venue:r.place};
  }
 }
 return a?{...a,id,n,busy:r.busy}:null;
}
export function streetActors(s,f=0){return NPCS.map(n=>streetActor(s,n.id,f)).filter(Boolean);}
export function streetStatus(s,id){
 const r=base(s,id);if(!r)return null;
 // Only roaming excludes a person from their normal indoor/venue list.
 const a=free(r)?excursion(s,id,r,0):null;
 return a?{...r,place:null,activity:a.activity,street:true,companion:a.companion}:r;
}
export function nearbyStreet(s,f=0,max=TALK_RADIUS){
 if(s.inside)return [];
 const origin=[s.x,s.y];
 return streetActors(s,f).map(a=>({...a,distance:dist(origin,[a.x,a.y])})).filter(a=>a.distance<=max&&clear(origin,[a.x,a.y],1.2)).sort((a,b)=>a.distance-b.distance);
}
export function pollGreeting(s,f=0){
 if(s.inside)return null;
 const a=nearbyStreet(s,f,11).find(n=>{
  const known=s.met.includes(n.id),relation=s.relations[n.id]||0;
  return !n.busy&&(known?relation>=20:n.id==='cc')&&mood(s,n.id).anger<35&&(profile(n.id,s.minute).initiative>=45||(known&&relation>=65))&&decide(s,'player',n.id,'chat').accepted&&s.minute-(Number.isFinite(s.streetGreetings?.[n.id])?s.streetGreetings[n.id]:-99999)>=180;
 });
 if(!a)return null;
 // Only cooldown is saved. A greeting never changes affinity or forces a conversation.
 if(!s.streetGreetings||typeof s.streetGreetings!=='object'||Array.isArray(s.streetGreetings))s.streetGreetings={};
 s.streetGreetings[a.id]=s.minute;
 const lines={...BETA_GREETINGS,father:'도현아, 잠깐 이야기할래?',cc:'어, 안녕!',ines:'안녕… 여기서 만났네.',david:'도현, 반갑다!',angelina:'어머, 도현아!'};
 return {id:a.id,text:a.n.name+' : '+lines[a.id]};
}
// Camera-local commuters use prevalidated short sidewalk runs, no persistence or A*.
const crowdCells=new Map();
export function citizens(s,f=0){
 if(s.inside)return [];
 const h=Math.floor(s.minute/60)%24,limit=h>=8&&h<21?MAX_CITIZENS:h>=6&&h<23?10:4;
 const cell=[Math.floor(s.x/48)*48+24,Math.floor(s.y/48)*48+24];
 const key=cell.join(',');
 if(!crowdCells.has(key)){if(crowdCells.size>=64)crowdCells.delete(crowdCells.keys().next().value);crowdCells.set(key,getLanes().map(l=>({l,d:dist(cell,l.mid)})).filter(o=>o.d<170).sort((a,b)=>a.d-b.d||a.l.id-b.l.id).slice(0,MAX_CITIZENS));}
 const nearby=crowdCells.get(key).slice(0,limit);
 const t=s.minute+frac(f);
 return nearby.map(({l})=>{
  const seed=hash('citizen:'+l.id),cycle=24+seed%15,phase=((t+seed%101)%cycle)/cycle;
  const forward=phase<.5,raw=forward?phase*2:(1-phase)*2;
  const p=Math.max(0,Math.min(1,(raw-.1)/.8)),q=mix(l.a,l.b,p);
  return {id:'citizen-'+l.id,x:q[0],y:q[1],moving:raw>.1&&raw<.9,dx:(l.b[0]-l.a[0])*(forward?1:-1),dy:(l.b[1]-l.a[1])*(forward?1:-1),variant:seed%7};
 });
}

