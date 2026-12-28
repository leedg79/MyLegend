import {syncLife,canSchedule,reconcileAppointments,setLifeFact,addLifeCommitment} from './life-schedule.mjs?v=22';
import {streetStatus,nearbyStreet,pollGreeting} from './street.mjs?v=23';
export {canSchedule,setLifeFact,addLifeCommitment,nearbyStreet,pollGreeting};
export const npcStatus=streetStatus;
import {LAND,PLACES,BLOCKS,NPCS,EVENTS,TOPICS,VERSION} from './data.mjs?v=23';
import {geometry,bounds,pointHits} from './projection.mjs?v=21';
import {toWorld} from './geo.mjs?v=21';
export const KEY='legend-life-v1';
export const place=id=>PLACES.find(p=>p.id===id);
export const npc=id=>NPCS.find(n=>n.id===id);
export const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
export function inside(x,y,poly=LAND){let yes=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [a,b]=poly[i],[c,d]=poly[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)yes=!yes;}return yes;}
export const solids=[...PLACES.filter(p=>!p.open),...BLOCKS.map(([x,y,w,h,sprite])=>({x,y,w,h,sprite:sprite<6?sprite:undefined,landmarkArt:sprite===6?4:undefined}))].map(p=>{const polygon=geometry(p).polygon;return {polygon,b:bounds(polygon)};});
const grid=new Map(),cell=48;for(const obj of solids){const b=obj.b;for(let x=Math.floor(b[0]/cell);x<=Math.floor((b[0]+b[2])/cell);x++)for(let y=Math.floor(b[1]/cell);y<=Math.floor((b[1]+b[3])/cell);y++){const k=x+','+y;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(obj);}}
function nearby(x,y,r){const all=new Set();for(let a=Math.floor((x-r)/cell);a<=Math.floor((x+r)/cell);a++)for(let b=Math.floor((y-r)/cell);b<=Math.floor((y+r)/cell);b++)for(const obj of grid.get(a+','+b)||[])all.add(obj);return [...all];}
export function walkable(x,y,r=2.2){return [[x-r,y],[x+r,y],[x,y-r],[x,y+r]].every(([a,b])=>inside(a,b))&&!nearby(x,y,r).some(o=>pointHits(o.polygon,x,y,r));}
export function newState(){const [x,y]=place('home').door;const s={schema:1,version:VERSION,x,y,minute:8*60,inside:'home',relations:Object.fromEntries(NPCS.map(n=>[n.id,n.start])),met:['father'],completed:[],memories:[],appointments:[],lastTalk:{},journal:[],training:0};syncLife(s);return s;}
export function valid(s){return !!s&&s.schema===1&&Number.isFinite(s.x)&&Number.isFinite(s.y)&&Number.isFinite(s.minute)&&s.minute>=0&&s.minute<=52596000&&typeof s.relations==='object'&&['met','completed','memories','appointments','journal'].every(k=>Array.isArray(s[k]))&&(!s.inside||!!place(s.inside))&&NPCS.every(n=>Number.isFinite(s.relations[n.id]));}
export function restore(storage){try{const s=JSON.parse(storage.getItem(KEY));if(!valid(s))return newState();const result={...newState(),...s};if(s.version!==VERSION){if(s.version==='0.2.0'&&!result.inside){[result.x,result.y]=toWorld(result.x,result.y);}else if(!['0.2.1','0.3.0'].includes(result.version)){const p=place(result.inside)||place('home');[result.x,result.y]=p.door;}result.version=VERSION;}if(!walkable(result.x,result.y)){const start=[result.x,result.y];let best=null,bestD=Infinity;for(let r=2;r<=26&&!best;r+=2)for(let i=0;i<16;i++){const a=i*Math.PI/8,x=start[0]+Math.cos(a)*r,y=start[1]+Math.sin(a)*r;if(walkable(x,y)&&r<bestD){best=[x,y];bestD=r;}}[result.x,result.y]=best||(place(result.inside)||place('home')).door;}syncLife(result);reconcileAppointments(result);return result;}catch{return newState();}}
export function save(s,storage){try{storage.setItem(KEY,JSON.stringify(s));return true;}catch{return false;}}
export function day(s){return Math.floor(s.minute/1440);}
export function clock(s){const t=s.minute%1440;return [Math.floor(t/60),Math.floor(t%60)].map(x=>String(x).padStart(2,'0')).join(':');}
export function date(s){return new Intl.DateTimeFormat('ko-KR',{timeZone:'UTC',year:'numeric',month:'long',day:'numeric',weekday:'short'}).format(new Date(Date.UTC(2018,6,2+day(s))));}
export function advance(s,m){if(!Number.isFinite(m)||m<0||s.minute+m>52596000)return false;s.minute+=m;syncLife(s);reconcileAppointments(s);return true;}
export function npcLocation(s,id){const r=npcStatus(s,id);return r?.city==='cadiz'&&!r.transit?r.place:null;}
export function move(s,dx,dy){if(s.inside)return false;const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/2));let moved=false;for(let i=0;i<steps;i++){const x=s.x+dx/steps,y=s.y+dy/steps;if(walkable(x,y)){s.x=x;s.y=y;moved=true;}else{if(dx&&walkable(x,s.y)){s.x=x;moved=true;}if(dy&&walkable(s.x,y)){s.y=y;moved=true;}}}return moved;}
export function near(s){return PLACES.map(p=>({p,d:dist([s.x,s.y],p.door)})).sort((a,b)=>a.d-b.d)[0];}
export function canEnter(s,id){const p=place(id);if(!p)return false;if(!p.private||id==='home')return true;return s.appointments.some(a=>a.place===id&&a.status==='pending'&&Math.abs(s.minute-a.at)<=60);}
export function enter(s,id){const p=place(id);if(s.inside||!p||dist([s.x,s.y],p.door)>14||!canEnter(s,id))return false;s.inside=id;advance(s,5);return true;}
export function exit(s){if(!s.inside)return false;[s.x,s.y]=place(s.inside).door;s.inside=null;return true;}
export function available(s,id){return EVENTS.filter(e=>e.npc===id&&e.place===s.inside&&!s.completed.includes(e.id)&&day(s)>=(e.day||0)&&(e.requires||[]).every(r=>s.completed.includes(r)));}
export function dialogue(s,id,phone=false){if(!npc(id)||(phone?!s.met.includes(id):!s.inside||npcLocation(s,id)!==s.inside))return null;if(!s.met.includes(id))s.met.push(id);const e=!phone&&available(s,id)[0];if(e)return {...e,kind:'event'};const [line,reply]=TOPICS[id];const old=s.memories.find(m=>m.npc===id);return {id:'free-'+id,npc:id,kind:'free',title:phone?'전화 통화':'일상 대화',line:old?'지난번 이야기 기억하고 있어. '+line:line,choices:[{text:'응, 더 이야기해 줘.',reply,delta:2},{text:'오늘은 인사만.',reply:'그래. 다음에 또 이야기하자.',delta:0},{text:'다음에 만날까?',reply:'좋아. 편한 시간을 정해 보자.',delta:0,appointment:true}]};}
export function streetDialogue(s,id,f=0){
 const actor=nearbyStreet(s,f).find(a=>a.id===id);if(!actor)return null;
 const known=s.met.includes(id);if(!known)s.met.push(id);
 const intro=known?({father:'여기서 만났구나.',cc:'어, 도현! 산책 중이야?',ines:'안녕. 여기서 보네.',david:'도현, 잘 지내니?',angelina:'어머, 도현아. 반가워.'}[id]):({cc:'안녕! 나는 루시아야. CC라고 불러도 돼.',ines:'안녕하세요… 이네스예요.',david:'반갑다. 나는 다비드다.',angelina:'안녕, 나는 앙헬리나야.'}[id]||'안녕!');
 const choices=actor.busy?[{text:'인사만 하고 갈게요.',reply:'그래, 다음에 보자.',delta:1}]:[{text:'잠깐 이야기할까?',reply:TOPICS[id][1],delta:2},{text:'반가워. 나중에 또 봐.',reply:'그래, 다음에 보자.',delta:0},{text:'나중에 만날까?',reply:'좋아. 편한 시간을 정해 보자.',delta:0,appointment:true}];
 return {id:'street-'+id,npc:id,kind:'free',title:'거리에서 만남',line:intro,choices};
}
export function respond(s,d,index){if(!d||!d.choices[index]||(d.kind==='event'&&s.completed.includes(d.id)))return null;const c=d.choices[index],id=d.npc;const last=s.lastTalk[id]??-9999;const delta=d.kind==='event'||s.minute-last>=180?c.delta||0:0;s.relations[id]=clamp(s.relations[id]+delta,0,100);s.lastTalk[id]=s.minute;if(d.kind==='event'){s.completed.push(d.id);s.journal.push({id:d.id,title:d.title,chapter:d.chapter,at:s.minute});if(c.memory)s.memories.push({id:c.memory,npc:id,text:c.text,at:s.minute});}advance(s,10);return {...c,delta};}
export function book(s,id,where,at){if(!s.met.includes(id)||s.relations[id]<10||!place(where)||!Number.isFinite(at)||at<s.minute+30||at>s.minute+10080)return false;const p=place(where);if(p.private&&where!=='home'&&p.owner!==id&&!(['angelina','cc'].includes(id)&&where==='davidHome'))return false;if(!canSchedule(s,id,at)||s.appointments.some(a=>a.status==='pending'&&Math.abs(a.at-at)<=120))return false;s.appointments.push({id:id+'-'+at,npc:id,place:where,at,status:'pending'});return true;}
export function meet(s,id){const a=s.appointments.find(a=>a.npc===id&&a.place===s.inside&&a.status==='pending'&&Math.abs(s.minute-a.at)<=60);if(!a||npcLocation(s,id)!==s.inside)return false;a.status='done';s.relations[id]=clamp(s.relations[id]+3,0,100);s.memories.push({id:a.id,npc:id,text:'약속을 지켰다',at:s.minute});return true;}
