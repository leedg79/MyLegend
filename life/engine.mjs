import {LAND,PLACES,BLOCKS,NPCS,EVENTS,TOPICS,VERSION} from './data.mjs';
export const KEY='legend-life-v1';
export const place=id=>PLACES.find(p=>p.id===id);
export const npc=id=>NPCS.find(n=>n.id===id);
export const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
export function inside(x,y,poly=LAND){let yes=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [a,b]=poly[i],[c,d]=poly[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)yes=!yes;}return yes;}
export const solids=[...PLACES.filter(p=>!p.open).map(p=>[p.x,p.y,p.w,p.h]),...BLOCKS];
export function walkable(x,y,r=2.2){return [[x-r,y],[x+r,y],[x,y-r],[x,y+r]].every(([a,b])=>inside(a,b))&&!solids.some(([a,b,w,h])=>x+r>a&&x-r<a+w&&y+r>b&&y-r<b+h);}
export function newState(){return {schema:1,version:VERSION,x:122,y:116,minute:8*60,inside:'home',relations:Object.fromEntries(NPCS.map(n=>[n.id,n.start])),met:['father'],completed:[],memories:[],appointments:[],lastTalk:{},journal:[],training:0};}
export function valid(s){return !!s&&s.schema===1&&Number.isFinite(s.x)&&Number.isFinite(s.y)&&Number.isFinite(s.minute)&&s.minute>=0&&typeof s.relations==='object'&&['met','completed','memories','appointments','journal'].every(k=>Array.isArray(s[k]))&&(!s.inside||!!place(s.inside))&&NPCS.every(n=>Number.isFinite(s.relations[n.id]));}
export function restore(storage){try{const s=JSON.parse(storage.getItem(KEY));return valid(s)?{...newState(),...s}:newState();}catch{return newState();}}
export function save(s,storage){try{storage.setItem(KEY,JSON.stringify(s));return true;}catch{return false;}}
export function day(s){return Math.floor(s.minute/1440);}
export function clock(s){const t=s.minute%1440;return [Math.floor(t/60),Math.floor(t%60)].map(x=>String(x).padStart(2,'0')).join(':');}
export function date(s){return new Intl.DateTimeFormat('ko-KR',{timeZone:'UTC',year:'numeric',month:'long',day:'numeric',weekday:'short'}).format(new Date(Date.UTC(2018,6,2+day(s))));}
export function advance(s,m){s.minute+=m;for(const a of s.appointments)if(a.status==='pending'&&s.minute>a.at+60)a.status='missed';}
export function npcLocation(s,id){const ap=s.appointments.find(a=>a.npc===id&&a.status==='pending'&&Math.abs(s.minute-a.at)<=60);if(ap)return ap.place;const n=npc(id);const h=(s.minute%1440)/60;const weekend=(day(s)%7)>=5;if(weekend&&h>=9&&h<15&&['cc','ines'].includes(id))return 'park';return n.week[h<9?0:h<15?1:h<19?2:3];}
export function move(s,dx,dy){if(s.inside)return false;const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/2));let moved=false;for(let i=0;i<steps;i++){if(walkable(s.x+dx/steps,s.y)){s.x+=dx/steps;moved=true;}if(walkable(s.x,s.y+dy/steps)){s.y+=dy/steps;moved=true;}}return moved;}
export function near(s){return PLACES.map(p=>({p,d:dist([s.x,s.y],p.door)})).sort((a,b)=>a.d-b.d)[0];}
export function canEnter(s,id){const p=place(id);if(!p)return false;if(!p.private||id==='home')return true;return s.appointments.some(a=>a.place===id&&a.status==='pending'&&Math.abs(s.minute-a.at)<=60);}
export function enter(s,id){const p=place(id);if(s.inside||!p||dist([s.x,s.y],p.door)>14||!canEnter(s,id))return false;s.inside=id;advance(s,5);return true;}
export function exit(s){if(!s.inside)return false;[s.x,s.y]=place(s.inside).door;s.inside=null;return true;}
export function available(s,id){return EVENTS.filter(e=>e.npc===id&&e.place===s.inside&&!s.completed.includes(e.id)&&day(s)>=(e.day||0)&&(e.requires||[]).every(r=>s.completed.includes(r)));}
export function dialogue(s,id,phone=false){if(!npc(id)||(phone?!s.met.includes(id):npcLocation(s,id)!==s.inside))return null;if(!s.met.includes(id))s.met.push(id);const e=!phone&&available(s,id)[0];if(e)return {...e,kind:'event'};const [line,reply]=TOPICS[id];const old=s.memories.find(m=>m.npc===id);return {id:'free-'+id,npc:id,kind:'free',title:phone?'전화 통화':'일상 대화',line:old?'지난번 이야기 기억하고 있어. '+line:line,choices:[{text:'응, 더 이야기해 줘.',reply,delta:2},{text:'오늘은 인사만.',reply:'그래. 다음에 또 이야기하자.',delta:0},{text:'다음에 만날까?',reply:'좋아. 편한 시간을 정해 보자.',delta:0,appointment:true}]};}
export function respond(s,d,index){if(!d||!d.choices[index]||(d.kind==='event'&&s.completed.includes(d.id)))return null;const c=d.choices[index],id=d.npc;const last=s.lastTalk[id]??-9999;const delta=d.kind==='event'||s.minute-last>=180?c.delta||0:0;s.relations[id]=clamp(s.relations[id]+delta,0,100);s.lastTalk[id]=s.minute;if(d.kind==='event'){s.completed.push(d.id);s.journal.push({id:d.id,title:d.title,chapter:d.chapter,at:s.minute});if(c.memory)s.memories.push({id:c.memory,npc:id,text:c.text,at:s.minute});}advance(s,10);return {...c,delta};}
export function book(s,id,where,at){if(!s.met.includes(id)||s.relations[id]<10||!place(where)||!Number.isFinite(at)||at<s.minute+30||at>s.minute+10080)return false;const p=place(where);if(p.private&&where!=='home'&&p.owner!==id&&!(id==='angelina'&&where==='davidHome'))return false;if(s.appointments.some(a=>a.status==='pending'&&Math.abs(a.at-at)<120))return false;s.appointments.push({id:id+'-'+at,npc:id,place:where,at,status:'pending'});return true;}
export function meet(s,id){const a=s.appointments.find(a=>a.npc===id&&a.place===s.inside&&a.status==='pending'&&Math.abs(s.minute-a.at)<=60);if(!a)return false;a.status='done';s.relations[id]=clamp(s.relations[id]+3,0,100);s.memories.push({id:a.id,npc:id,text:'약속을 지켰다',at:s.minute});return true;}
