// The character JSON is the authoritative source; keep browser and Node tests on it.
const url=new URL('./characters.json?v=30',import.meta.url);
export const DB=url.protocol==='file:'
  ? JSON.parse(await (await import('node:fs/promises')).readFile(url,'utf8'))
  : await fetch(url).then(r=>{if(!r.ok)throw Error('Character DB '+r.status);return r.json()});
import {PLACES} from './city.mjs?v=30';
const venueIds=new Set(PLACES.map(p=>p.id));
import {BETA_NPCS,betaById} from './beta-roster.mjs?v=30';
const people=[...DB.people.filter(p=>p.kind!=='player_template'),...BETA_NPCS.map(n=>({id:n.id,kind:'npc',initial:{phase:'beta',city:'cadiz',home:'offstage'},profile:{birth:n.birth?{year:n.birth}:null},relationships:[],milestones:[],phases:[{id:'beta',role:n.role,city:'cadiz',locations:n.venues.map(v=>'cadiz:'+v)}]}))];
const byId=new Map(people.map(p=>[p.id,p]));
const milestones=people.flatMap(p=>p.milestones.map(m=>({...m,owner:p.id})));
const DAY=1440, epoch=Date.parse(DB.referenceDate+'T00:00:00Z'), MS=60000;
const dayOf=t=>Math.floor(t/DAY);
export function calendar(t){
 const d=new Date(epoch+dayOf(t)*DAY*MS),month=d.getUTCMonth()+1,day=d.getUTCDate(),weekday=d.getUTCDay();
 const vacation=month===7||month===8||(month===6&&day>=24)||(month===9&&day<10)||(month===12&&day>=23)||(month===1&&day<=7);
 return {year:d.getUTCFullYear(),month,day,weekday,weekend:weekday===0||weekday===6,vacation};
}
function target(m){
 if(m.targetYear===null)return Infinity;
 const month=['cc-paris','ines-madrid','cc-model','ines-intern','ines-reporter'].includes(m.id)?8:0;
 return Math.max(0,Math.floor((Date.UTC(m.targetYear,month,1)-epoch)/MS));
}
function empty(){
 return {schema:1,through:-1,people:Object.fromEntries(people.map(p=>[p.id,{phase:p.initial.phase,city:p.initial.city,home:p.initial.home,since:0,employer:null,choice:null}])),events:[],facts:{},commitments:[]};
}
function validLife(l,minute){
 return l?.schema===1&&Number.isInteger(l.through)&&l.through<=dayOf(minute)&&l.through>=-1&&Array.isArray(l.events)&&l.facts&&typeof l.facts==='object'&&!Array.isArray(l.facts)&&(!l.commitments||Array.isArray(l.commitments)&&l.commitments.every(c=>c&&byId.has(c.npc)&&typeof c.id==='string'&&Number.isFinite(c.start)&&Number.isFinite(c.end)&&c.end>c.start&&DB.cities.some(v=>v.id===c.city)&&typeof c.place==='string'))&&people.every(p=>{
  const x=l.people?.[p.id];return x&&p.phases.some(ph=>ph.id===x.phase)&&DB.cities.some(c=>c.id===x.city)&&typeof x.home==='string'&&Number.isFinite(x.since);
 })&&l.events.every(e=>milestones.some(m=>m.id===e.id&&m.owner===e.npc)&&Number.isFinite(e.at))&&new Set(l.events.map(e=>e.id)).size===l.events.length;
}
function eligible(l,m,t){
 const f=l.facts,x=l.people[m.owner];
 if(m.policy==='anchor')return t>=target(m);
 // No fictional match results or personal decisions are inferred from player stats.
 switch(m.id){
  case 'ines-football-interest': return t>=target(m)&&(f.inesFootballInterest===true||x.phase==='school');
  case 'david-recover': return f.davidRecovered===true&&x.phase==='rehab';
  case 'david-retire': return ['rehab','active'].includes(x.phase)&&(f.davidRetire===true||(f.davidRetire!==false&&t>=target(m)&&x.phase==='rehab'&&t-x.since>=600*DAY));
  case 'david-coach': return f.davidCoachOffer===true&&f.davidCoachAccepted===true;
  case 'angelina-next': return true;
  case 'father-dojo-growth': return f.fatherDojoGrowth===true;
  default:return false;
 }
}
function apply(l,m,t){
 const p=byId.get(m.owner),x=l.people[p.id],oldCity=x.city;
 if(m.phaseAfter&&m.phaseAfter!==x.phase){
  const ph=p.phases.find(v=>v.id===m.phaseAfter);x.phase=ph.id;x.city=ph.city||x.city;x.since=t;
  if(x.city!==oldCity)x.home='home';
 }
 if(m.id==='ines-reporter')x.employer=m.options.includes(l.facts.inesEmployer)?l.facts.inesEmployer:m.options[0];
 if(m.id==='angelina-next')x.choice=m.options.includes(l.facts.angelinaInterest)?l.facts.angelinaInterest:null;
 l.events.push({id:m.id,npc:p.id,at:t,detail:m.detail,phase:x.phase,city:x.city});
}
function evaluate(l,t){
 let changed=true;const done=new Set(l.events.map(e=>e.id));
 while(changed){changed=false;for(const m of milestones){
  if(done.has(m.id)||!m.requires.every(r=>done.has(r))||!eligible(l,m,t))continue;
  apply(l,m,t);done.add(m.id);changed=true;
 }}
}
// Daily catch-up is deterministic across jumps, saves and repeated calls.
export function syncLife(s){
 if(s.life?.schema===1&&s.life.people)for(const n of BETA_NPCS)if(!Object.hasOwn(s.life.people,n.id))s.life.people[n.id]={phase:'beta',city:'cadiz',home:'offstage',since:0,employer:null,choice:null};
 if(!validLife(s.life,s.minute))s.life=empty();
 const l=s.life,end=dayOf(s.minute);
 for(let d=l.through+1;d<=end;d++)evaluate(l,d*DAY);
 l.through=end;if(!Array.isArray(l.commitments))l.commitments=[];return l;
}
const factKeys=new Set(['inesFootballInterest','davidRecovered','davidRetire','davidCoachOffer','davidCoachAccepted','fatherDojoGrowth','inesEmployer','angelinaInterest']);
export function setLifeFact(s,key,value){
 if(!factKeys.has(key))return false;
 if(['inesEmployer','angelinaInterest'].includes(key)){
  const id=key==='inesEmployer'?'ines-reporter':'angelina-next';
  if(!milestones.find(m=>m.id===id).options.includes(value))return false;
 }else if(typeof value!=='boolean')return false;
 const l=syncLife(s);l.facts[key]=value;evaluate(l,s.minute);return true;
}
// Descriptive schedule rows: [start minute, activity, place, protected duty].
// All local places resolve through the phase's own configured venue list.
const row=(h,a,p,b=false)=>[h*60,a,p,b];
function pick(id,t,values){let n=dayOf(t)+[...id].reduce((a,c)=>a+c.charCodeAt(0),0);return values[((n%values.length)+values.length)%values.length];}
export const PREFERRED_VENUES={
 cc:{primary:['park','cafe','market'],other:['cathedral','plaza','santaBeach']},
 ines:{primary:['cafe','alameda','park'],other:['beach','cathedral','plaza']},
 father:{primary:['market','cafe','sanAntonio'],other:['park','plaza','gate']},
 david:{primary:['park','cafe','stadium'],other:['market','victoriaBeach','plaza']},
 angelina:{primary:['market','flower','cafe'],other:['park','plaza','alameda']}
};
export function leisureVenue(id,t,fallback){
 const x=PREFERRED_VENUES[id];if(!x||dayOf(t)<21)return fallback;
 // Four of five flexible outings remain in the preferred area; no forced encounters.
 const day=dayOf(t),offset=[...id].reduce((a,c)=>a+c.charCodeAt(0),0),slot=(day+offset)%5;
 return (slot===4?x.other:x.primary)[(Math.floor((day+offset)/5)+slot)%3];
}
function routine(p,x,t){
 const c=calendar(t),week=c.weekend,home=x.home;let rows;
 const beta=betaById(p.id);
 if(beta){
  if(dayOf(t)>=365)return [row(0,'베타 등장 기간 종료','offstage',true)];
  const [a,b]=beta.venues;
  if(beta.kind==='staff')return [row(0,'휴식','offstage',true),row(9,'훈련 지도',a,true),row(12,'훈련 휴식',a),row(14,'구단 업무',b,true),row(17,'훈련 정리',a),row(20,'퇴근','offstage',true)];
  if(beta.kind==='school')return [row(0,'개인 시간','offstage',true),row(9,c.vacation||week?'자율활동':'수업',c.vacation||week?b:a,!c.vacation&&!week),row(13,'점심·휴식',a),row(15,'여가',b),row(19,'개인 시간','offstage',true)];
  return [row(0,'개인 시간','offstage',true),row(10,'베타 방문',a),row(14,'휴식',b),row(18,'개인 시간','offstage',true)];
 }
 const school=x.phase==='school',term=!c.vacation&&!week;
 const leisure=leisureVenue(p.id,t,p.id==='cc'?'park':'cafe');
 if(school)rows=[row(0,'수면',home,true),row(7,'아침 식사',home),row(9,term?'수업':week?'산책·휴식':'방학 자율활동',week?'park':'school',term),row(13,'점심·자율활동',week?'park':'school'),row(15,p.id==='cc'?'디자인·친구':'독서·기사 작성',dayOf(t)<21?(p.id==='cc'?'park':'cafe'):leisure),row(19,'가족·저녁 식사',home),row(23,'수면',home,true)];
 else if(p.id==='father')rows=[row(0,'수면',home,true),row(7,'아침 식사',home),row(9,week?'개인 용무':'도장 운영',week?'market':'dojo',!week),row(13,'점심',week?home:'dojo'),row(15,week?'휴식':'태권도 지도',week?leisureVenue(p.id,t,'cafe'):'dojo',!week),row(19,'가족·저녁 식사',home),row(23,'수면',home,true)];
 else if(p.id==='david'){
  const retired=x.phase==='retired',rest=c.weekday===0,activity=x.phase==='rehab'?'재활 훈련':x.phase==='coach'?'훈련 지도':'구단 훈련';
  rows=[row(0,'수면',home,true),row(7,'아침 식사',home),row(9,retired?'산책':rest?'휴식':activity,retired?'park':rest?home:'training',!retired&&!rest),row(13,'점심·회복',retired?'cafe':rest?home:'training'),row(15,retired?'지역 활동':rest?'가족 시간':activity,retired?leisureVenue(p.id,t,'stadium'):rest?home:'training',!retired&&!rest),row(19,'가족·저녁 식사',home),row(23,'수면',home,true)];
 }else if(p.id==='angelina')rows=[row(0,'수면',home,true),row(7,'가족·아침 식사',home),row(9,'장보기','market'),row(12,'점심·가사',dayOf(t)<21?'market':home),row(15,x.phase==='explore'?'관심사 탐색':'여가',leisureVenue(p.id,t,x.phase==='explore'?pick(p.id,t,['flower','cafe','park']):'cafe')),row(19,'가족·저녁 식사',home),row(23,'수면',home,true)];
 else {
  const ph=p.phases.find(v=>v.id===x.phase),sites=ph.locations.map(v=>v.split(':')[1]).filter(v=>v!=='home'),work=sites[0]||home,other=sites[1]||work;
  const student=['fashionStudent','journalismStudent'].includes(x.phase),busy=!week&&(!student||!c.vacation);
  rows=[row(0,'수면',home,true),row(7,'아침 식사',home),row(9,busy?student?'대학 수업':'업무':'자율활동',busy?work:other,busy),row(13,'점심',work),row(14,busy?student?'과제·학업':'업무·현장 활동':'여가',other,busy),row(19,'저녁·휴식',home),row(23,'수면',home,true)];
 }
 return rows;
}
function current(l,id,t){
 const p=byId.get(id),x=l.people[id];if(!p||!x)return null;
 const rows=routine(p,x,t),h=t%DAY,i=rows.reduce((j,r,k)=>r[0]<=h?k:j,0),r=rows[i],prev=rows[i-1];
 const transit=!!prev&&prev[2]!==r[2]&&h-r[0]<10;
 const phase=p.phases.find(v=>v.id===x.phase);
 return {id,phase:x.phase,role:phase.role,city:x.city,employer:x.employer,activity:transit?'이동 중':r[1],place:transit||r[2]==='offstage'?null:r[2],destination:r[2],busy:r[3],transit,from:transit?prev[2]:null,progress:transit?(h-r[0])/10:0};
}
function forecast(s,t){
 const l=syncLife(s);
 if(dayOf(t)<=l.through)return l;
 const copy=JSON.parse(JSON.stringify(l));for(let d=copy.through+1;d<=dayOf(t);d++)evaluate(copy,d*DAY);return copy;
}
export function canSchedule(s,id,at){
 if(!byId.has(id)||!Number.isFinite(at)||at<s.minute)return false;
 const l=syncLife(s);
 if(l.commitments.some(c=>c.npc===id&&c.start<=at+60&&c.end>at-60))return false;
 if(s.appointments?.some(a=>a.status==='pending'&&Math.abs(a.at-at)<=120))return false;
 for(let t=Math.max(s.minute,at-60);t<=at+60;t+=15){
  const r=current(forecast(s,t),id,t);if(!r||r.city!=='cadiz'||r.busy)return false;
 }
 return true;
}
export function npcStatus(s,id){
 const l=syncLife(s),r=current(l,id,s.minute);if(!r)return null;
 const duty=l.commitments.find(c=>c.npc===id&&c.start<=s.minute&&s.minute<c.end&&c.city===r.city);
 if(duty)return {...r,activity:duty.activity,place:duty.place,destination:duty.place,busy:true,transit:false};
 const a=s.appointments?.find(a=>a.npc===id&&a.status==='pending'&&Math.abs(s.minute-a.at)<=60);
 if(a&&r.city==='cadiz')return {...r,activity:'약속',place:a.place,destination:a.place,busy:true,transit:false};
 return r;
}
export function npcVenue(s,id){const r=npcStatus(s,id);return r?.city==='cadiz'&&!r.transit?r.place:null;}
export function reconcileAppointments(s){
 for(const a of s.appointments||[])if(a.status==='pending'&&s.minute>a.at+60)a.status='missed';
 else if(a.status==='pending'&&syncLife(s).people[a.npc]?.city!=='cadiz'&&a.at<=s.minute+60)a.status='cancelled';
}

// A future fixture/work-calendar integration can register authoritative duties.
// They outrank personal appointments; no match result is generated here.
export function addLifeCommitment(s,{id,npc,start,end,city='cadiz',place,activity='공식 일정'}={}){
 if(typeof id!=='string'||!id||!byId.has(npc)||!Number.isFinite(start)||!Number.isFinite(end)||start<s.minute||end<=start||!DB.cities.some(c=>c.id===city)||typeof place!=='string'||(city==='cadiz'&&!venueIds.has(place)))return false;
 const l=syncLife(s);
 if(forecast(s,start).people[npc].city!==city||l.commitments.some(c=>c.id===id||(c.npc===npc&&c.start<end&&start<c.end)))return false;
 l.commitments.push({id,npc,start,end,city,place,activity:String(activity)});
 for(const a of s.appointments||[])if(a.npc===npc&&a.status==='pending'&&start<=a.at+60&&end>a.at-60)a.status='cancelled';
 return true;
}

