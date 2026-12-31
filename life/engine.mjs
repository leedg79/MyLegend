import * as G from './group-dialogue.mjs?v=31';
import {BETA_GREETINGS,betaById,CORE_IDS} from './beta-roster.mjs?v=30';
import * as D from './dialogue.mjs?v=32';
import {npcStatus as scheduledStatus} from './life-schedule.mjs?v=30';
import {responsePlan,recordWitness,ensureSocial,advanceCausality,appraiseLife,recordOutcome,request,decide,profile,relation,moodLabel,pendingSocial,finishSocial,lastDecision,rememberDecision} from './social.mjs?v=30';
export {profile,relation,moodLabel,pendingSocial,lastDecision};
export {psychology,recallMemory,knownFact,relationshipState,relationshipSignal,relationshipAgreement,setRelationshipWish,responsePlan,topicPlan,learnFromExperience,receiveInformation,knownInformation,recordWitness,reinterpretMemory,resolveInteraction,inferInformation} from './social.mjs?v=30';
import {syncLife,canSchedule,reconcileAppointments,setLifeFact as setScheduleFact,addLifeCommitment} from './life-schedule.mjs?v=30';
import {streetStatus,nearbyStreet,pollGreeting} from './street.mjs?v=30';
export {canSchedule,addLifeCommitment,nearbyStreet,pollGreeting};
export function setLifeFact(s,key,value){const ok=setScheduleFact(s,key,value);if(ok)appraiseLife(s);return ok;}
export const npcStatus=streetStatus;
import {LAND,PLACES,BLOCKS,NPCS,EVENTS,TOPICS,VERSION} from './data.mjs?v=30';
import {geometry,bounds,pointHits} from './projection.mjs?v=30';
import {toWorld} from './geo.mjs?v=30';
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
export function newState(){const [x,y]=place('home').door;const s={schema:1,version:VERSION,x,y,minute:8*60,inside:'home',relations:Object.fromEntries(NPCS.map(n=>[n.id,n.start])),met:['father'],completed:[],memories:[],appointments:[],lastTalk:{},journal:[],training:0};syncLife(s);ensureSocial(s);return s;}
export function valid(s){return !!s&&s.schema===1&&Number.isFinite(s.x)&&Number.isFinite(s.y)&&Number.isFinite(s.minute)&&s.minute>=0&&s.minute<=52596000&&typeof s.relations==='object'&&['met','completed','memories','appointments','journal'].every(k=>Array.isArray(s[k]))&&(!s.inside||!!place(s.inside))&&NPCS.filter(n=>CORE_IDS.includes(n.id)).every(n=>Number.isFinite(s.relations[n.id]));}
export function restore(storage){try{const s=JSON.parse(storage.getItem(KEY));if(!valid(s))return newState();const defaults=newState(),result={...defaults,...s,relations:{...defaults.relations,...s.relations}};if(!s.social)delete result.social;if(s.version!==VERSION){if(s.version==='0.2.0'&&!result.inside){[result.x,result.y]=toWorld(result.x,result.y);}else if(!['0.2.1','0.3.0','0.3.1','0.4.0','0.5.0','0.5.1'].includes(result.version)){const p=place(result.inside)||place('home');[result.x,result.y]=p.door;}result.version=VERSION;}if(!walkable(result.x,result.y)){const start=[result.x,result.y];let best=null,bestD=Infinity;for(let r=2;r<=26&&!best;r+=2)for(let i=0;i<16;i++){const a=i*Math.PI/8,x=start[0]+Math.cos(a)*r,y=start[1]+Math.sin(a)*r;if(walkable(x,y)&&r<bestD){best=[x,y];bestD=r;}}[result.x,result.y]=best||(place(result.inside)||place('home')).door;}if(result.inside==='ccHome'&&result.appointments.some(a=>a.npc==='cc'&&a.place==='ccHome'&&a.status==='pending')){
 result.inside='davidHome';[result.x,result.y]=place('davidHome').door;
 }for(const a of result.appointments)if(a.npc==='cc'&&a.place==='ccHome'&&a.status==='pending')a.place='davidHome';
 syncLife(result);reconcileAppointments(result);ensureSocial(result);if(result.dialogueSession?.group)G.restoreGroup(result);else D.restoreSession(result);return result;}catch{return newState();}}
export function save(s,storage){try{storage.setItem(KEY,JSON.stringify(s));return true;}catch{return false;}}
export function day(s){return Math.floor(s.minute/1440);}
export function clock(s){const t=s.minute%1440;return [Math.floor(t/60),Math.floor(t%60)].map(x=>String(x).padStart(2,'0')).join(':');}
export function date(s){return new Intl.DateTimeFormat('ko-KR',{timeZone:'UTC',year:'numeric',month:'long',day:'numeric',weekday:'short'}).format(new Date(Date.UTC(2018,6,2+day(s))));}
function reconcileSocialAppointments(s){
 const pending=s.appointments.filter(a=>a.status==='pending');
 reconcileAppointments(s);
 for(const a of pending)if(a.status==='missed')recordOutcome(s,'player',a.npc,'missed',{source:'appointment',key:a.id+':missed'});
}
export function advance(s,m){if(!Number.isFinite(m)||m<0||s.minute+m>52596000)return false;advanceCausality(s,s.minute+m,()=>reconcileSocialAppointments(s));return true;}
export function npcLocation(s,id){const r=npcStatus(s,id);return r?.city==='cadiz'&&!r.transit?r.place:null;}
export function move(s,dx,dy){if(s.inside)return false;const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/2));let moved=false;for(let i=0;i<steps;i++){const x=s.x+dx/steps,y=s.y+dy/steps;if(walkable(x,y)){s.x=x;s.y=y;moved=true;}else{if(dx&&walkable(x,s.y)){s.x=x;moved=true;}if(dy&&walkable(s.x,y)){s.y=y;moved=true;}}}return moved;}
export function near(s){return PLACES.map(p=>({p,d:dist([s.x,s.y],p.door)})).sort((a,b)=>a.d-b.d)[0];}
export function canEnter(s,id){const p=place(id);if(!p)return false;if(!p.private||id==='home')return true;return s.appointments.some(a=>a.place===id&&a.status==='pending'&&Math.abs(s.minute-a.at)<=60);}
export function enter(s,id){const p=place(id);if(s.inside||!p||dist([s.x,s.y],p.door)>14||!canEnter(s,id))return false;s.inside=id;advance(s,5);return true;}
export function exit(s){if(!s.inside)return false;[s.x,s.y]=place(s.inside).door;s.inside=null;return true;}
export function available(s,id){return EVENTS.filter(e=>e.npc===id&&e.place===s.inside&&!s.completed.includes(e.id)&&day(s)>=(e.day||0)&&(e.requires||[]).every(r=>s.completed.includes(r)));}
function addSocialChoices(s,id,choices){
 if(relation(s,id,'player').conflict>=5)choices.push({text:'지난번에는 미안했어.',reply:'그렇게 말해 줘서 고마워.',delta:1,socialAction:'apology'});
 choices.push({text:'그 이야기는 별로 관심 없어.',reply:'알겠어. 오늘은 여기까지 하자.',delta:-2,socialAction:'dismiss'});
 if(profile('player',s.minute).adult&&profile(id,s.minute).romance)choices.push({text:'너에게 호감이 있어.',reply:'진심으로 말해 줘서 고마워.',delta:0,socialAction:'romantic_interest'});
 return choices;
}
const exhaustedLines={...BETA_GREETINGS,father:'또 왔구나. 무슨 일 있니?',cc:'어, 또 보네! 더 할 얘기 있었어?',ines:'안녕. 또 만났네.',david:'도현아, 또 보는구나. 잘 지내지?',angelina:'어머, 또 만났네. 무슨 일 있니?'};
function exhausted(s,id){const b=s.talkBudget?.[id];return b?.week===Math.floor(s.minute/(7*1440))&&b.count>=1;}
export function dialogue(s,id,phone=false){
 if(!npc(id)||(phone?!s.met.includes(id):!s.inside||npcLocation(s,id)!==s.inside))return null;
 if(phone){const r=scheduledStatus(s,id);if(!request(s,id,'call',{busy:!r||r.busy||r.transit}).accepted)return null;}
 if(!s.met.includes(id))s.met.push(id);
 const e=!phone&&available(s,id)[0];if(e)return {...e,kind:'event',channel:'in-person'};
 if(exhausted(s,id))return {id:'exhausted-'+id,npc:id,kind:'free',channel:phone?'phone':'in-person',title:phone?'전화 통화':'일상 대화',line:exhaustedLines[id],choices:[]};
 const [line,reply]=TOPICS[id],old=s.memories.find(m=>m.npc===id),r=relation(s,id,'player');
 const prefix=r.conflict>=12?'지난 일은 조금 마음에 남아 있어. ':old?'지난번 이야기 기억하고 있어. ':'';
 const choices=addSocialChoices(s,id,[{text:betaById(id)?.kind==='staff'?'네, 더 말씀해 주세요.':'응, 더 이야기해 줘.',reply,delta:2,socialAction:'support'},{text:'오늘은 인사만.',reply:'그래. 다음에 또 이야기하자.',delta:0,socialAction:'respect'},{text:'다음에 만날까?',reply:'시간을 먼저 확인해 보자.',delta:0,appointment:true,socialAction:'respect'}]);
 return {id:'free-'+id,npc:id,kind:'free',channel:phone?'phone':'in-person',plan:responsePlan(s,id,'player',{group:'E',topic:'daily',tags:['interest']}),title:phone?'전화 통화':'일상 대화',line:prefix+line,choices};
}
export function streetDialogue(s,id,f=0){
 const actor=nearbyStreet(s,f).find(a=>a.id===id);if(!actor)return null;
 const known=s.met.includes(id);if(!known)s.met.push(id);
 if(exhausted(s,id))return {id:'exhausted-'+id,npc:id,kind:'free',channel:'street',title:'거리에서 만남',line:exhaustedLines[id],choices:[]};
 const intro=known?({father:'여기서 만났구나.',cc:'어, 도현! 산책 중이야?',ines:'안녕. 여기서 보네.',david:'도현, 잘 지내니?',angelina:'어머, 도현아. 반가워.'}[id]||BETA_GREETINGS[id]):({cc:'안녕! 나는 루시아야. CC라고 불러도 돼.',ines:'안녕하세요… 이네스예요.',david:'반갑다. 나는 다비드다.',angelina:'안녕, 나는 앙헬리나야.'}[id]||BETA_GREETINGS[id]||'안녕!');
 const choices=actor.busy?[{text:'인사만 하고 갈게요.',reply:'그래, 다음에 보자.',delta:0,socialAction:'respect'}]:[{text:betaById(id)?.kind==='staff'?'잠깐 이야기할 수 있을까요?':'잠깐 이야기할까?',reply:TOPICS[id][1],delta:2,...(betaById(id)?.kind==='staff'?{socialAction:'support'}:{})},{text:'반가워. 나중에 또 봐.',reply:'그래, 다음에 보자.',delta:0},{text:'나중에 만날까?',reply:'시간을 먼저 확인해 보자.',delta:0,appointment:true}];
 return {id:'street-'+id,npc:id,kind:'free',channel:'street',plan:responsePlan(s,id,'player',{group:'E',topic:'greeting',tags:['interest']}),title:'거리에서 만남',line:intro,choices:actor.busy?choices:addSocialChoices(s,id,choices)};
}
export function respond(s,d,index){
 if(!d||!npc(d.npc)||!d.choices[index]||(d.kind==='event'&&s.completed.includes(d.id)))return null;
 const c=d.choices[index],id=d.npc,last=s.lastTalk[id]??-9999,cooldown=s.minute-last<180;
 let delta=0,reply=c.reply,appointment=c.appointment,plan=null;
 // A free conversation budget is shared across calls and encounters. Story scenes bypass it.
 const week=Math.floor(s.minute/(7*1440));s.talkBudget??={};
 const budget=s.talkBudget[id]?.week===week?s.talkBudget[id]:{week,count:0};
 if(d.kind!=='event'&&budget.count>=1){
  return {...c,reply:exhaustedLines[id],appointment:false,delta:0,exhausted:true};
 }
 if(d.kind==='event'){
  // Keep approved scene text and legacy affinity rewards exactly as authored.
  delta=recordOutcome(s,'player',id,c.delta>0?'support':c.delta<0?'dismiss':'respect',{affinityDelta:c.delta||0,source:'story',key:'story:'+d.id,topic:d.id,fact:c.memory?{key:c.memory,value:c.text}:undefined,detail:d.title})?.delta||0;
  s.completed.push(d.id);s.journal.push({id:d.id,title:d.title,chapter:d.chapter,at:s.minute});if(c.memory)s.memories.push({id:c.memory,npc:id,text:c.text,at:s.minute});
 }else if(!cooldown&&c.text!=='오늘은 인사만.'&&c.text!=='인사만 하고 갈게요.'&&c.text!=='반가워. 나중에 또 봐.'){
  let outcome=c.socialAction||(c.delta>0?'chat':'respect'),decision=null;
  if(outcome==='support'||outcome==='chat'||outcome==='romantic_interest'){
   decision=rememberDecision(s,id,outcome,decide(s,'player',id,outcome));
   if(!decision.accepted){reply=outcome==='romantic_interest'?'미안해. 아직 그런 마음은 아니야.':'미안해. 지금은 조금 혼자 있고 싶어.';outcome='declined';appointment=false;}
  }
  const result=recordOutcome(s,'player',id,outcome,{affinityDelta:outcome==='declined'?0:c.delta||0,source:'dialogue',decision,key:'talk:'+id+':'+s.minute});
  delta=result?.delta||0;plan=result?.plan||null;
  if(result&&['support','chat'].includes(outcome)){budget.count++;s.talkBudget[id]=budget;}
 }else if(c.socialAction==='romantic_interest'){reply='그 이야기는 시간을 두고 생각하고 싶어.';appointment=false;}
 if(d.channel==='in-person'&&s.inside&&npcLocation(s,id)===s.inside){
  for(const n of NPCS)if(n.id!==id&&npcLocation(s,n.id)===s.inside)recordWitness(s,n.id,'player',id,s.inside);
 }else if(d.channel==='street'&&nearbyStreet(s).some(n=>n.id===id)){
  for(const n of nearbyStreet(s,0,18))if(n.id!==id)recordWitness(s,n.id,'player',id,'street');
 }
 if(d.kind==='event'||['support','chat','romantic_interest'].includes(c.socialAction||(c.delta>0?'chat':'respect')))s.lastTalk[id]=s.minute;advance(s,c.delta===0&&!c.appointment?1:10);return {...c,reply,appointment,delta,plan};
}
function bookingAllowed(s,id,where,at){
 if(!s.met.includes(id)||s.relations[id]<10||!place(where)||!Number.isFinite(at)||at<s.minute+30||at>s.minute+10080)return false;
 const p=place(where);if(p.private&&where!=='home'&&p.owner!==id&&!(['angelina','cc'].includes(id)&&where==='davidHome'))return false;
 return canSchedule(s,id,at)&&!s.appointments.some(a=>a.status==='pending'&&Math.abs(a.at-at)<=120);
}
export function book(s,id,where,at){
 if(!bookingAllowed(s,id,where,at)){if(npc(id))rememberDecision(s,id,'invite',{accepted:false,reason:'schedule',score:0});return false;}
 const d=request(s,id,'invite');if(!d.accepted)return false;
 s.appointments.push({id:id+'-'+at,npc:id,place:where,at,status:'pending'});
 recordOutcome(s,'player',id,'accepted',{source:'appointment',decision:d,key:id+'-'+at+':book'});return true;
}
export function answerProposal(s,id,accept){
 const item=pendingSocial(s).find(i=>i.id===id);if(!item)return false;
 if(accept&&item.kind==='invite'){
  if(!bookingAllowed(s,item.npc,item.place,item.when))return false;
  s.appointments.push({id:item.npc+'-'+item.when,npc:item.npc,place:item.place,at:item.when,status:'pending'});
 }
 return !!finishSocial(s,id,accept);
}
export function cancelAppointment(s,id){
 const a=s.appointments.find(a=>a.id===id&&a.status==='pending');if(!a)return false;
 a.status='cancelled';
 recordOutcome(s,'player',a.npc,'cancelled',{source:'appointment',scale:a.at-s.minute<120?1:.2,key:a.id+':cancel'});return true;
}
export function meet(s,id){
 const a=s.appointments.find(a=>a.npc===id&&a.place===s.inside&&a.status==='pending'&&Math.abs(s.minute-a.at)<=60);
 if(!a||npcLocation(s,id)!==s.inside)return false;a.status='done';recordOutcome(s,'player',id,'kept',{source:'appointment',key:a.id+':kept'});
 s.memories.push({id:a.id,npc:id,text:'약속을 지켰다',at:s.minute});return true;
}

// The old dialogue/respond API remains intact for story and external callers.
function sessionAvailable(s,d){
 if(d.channel==='phone'){const r=scheduledStatus(s,d.npc);return !!r&&!r.busy&&!r.transit;}
 if(d.channel==='street')return nearbyStreet(s).some(a=>a.id===d.npc&&!a.busy);
 return !!s.inside&&npcLocation(s,d.npc)===s.inside&&!scheduledStatus(s,d.npc)?.busy;
}
export function beginDialogue(s,id,phone=false,street=false,f=0){
 if(s.dialogueSession)return null;
 const known=s.met.includes(id);
 const legacy=street?streetDialogue(s,id,f):dialogue(s,id,phone);
 if(!legacy)return null;
 if(!phone&&!street)meet(s,id);
 const greeted=street&&Number.isFinite(s.streetGreetings?.[id])&&s.minute-s.streetGreetings[id]<=2;
 return D.begin(s,legacy,{origin:greeted?'npc':'player',context:{known,place:s.inside,phase:scheduledStatus(s,id)?.phase,available:sessionAvailable(s,legacy)}});
}
// Primary UI path: select conversational intent before any actual utterance.
export function beginConversation(s,id,phone=false,street=false,f=0){
 if(s.dialogueSession||!npc(id))return null;
 const actor=street?nearbyStreet(s,f).find(a=>a.id===id):null;
 if(street&&!actor||!phone&&!street&&(!s.inside||npcLocation(s,id)!==s.inside)||phone&&!s.met.includes(id))return null;
 if(phone){const r=scheduledStatus(s,id);if(!request(s,id,'call',{busy:!r||r.busy||r.transit}).accepted)return null;}
 const known=s.met.includes(id),channel=phone?'phone':street?'street':'in-person',venue=street?actor.venue:s.inside;
 const appointment=!phone&&!street&&s.appointments.some(a=>a.npc===id&&a.place===venue&&a.status==='pending'&&Math.abs(s.minute-a.at)<=60);
 const last=s.lastEncounter?.[id],greeted=street&&Number.isFinite(s.streetGreetings?.[id])&&s.minute-s.streetGreetings[id]<=2;
 const scheduled=!street&&!phone&&['school','training','stadium','dojo','home'].includes(venue);
 const meeting=appointment?'appointment':known&&Number.isFinite(last)&&s.minute-last>=14*1440?'reunion':scheduled?'scheduled':'chance';
 const event=!street&&!phone?available(s,id)[0]:null;
 return D.beginPolicy(s,id,channel,{known,venue,meeting,origin:greeted?'npc':'player',phase:scheduledStatus(s,id)?.phase,available:sessionAvailable(s,{npc:id,channel}),exhausted:exhausted(s,id)||s.minute-(s.lastTalk[id]??-9999)<180,repeat:Number.isFinite(last)&&s.minute-last<180},event?{...event,kind:'event',channel}:null);
}
function policyPresent(s,d){
 if(d.channel==='phone')return sessionAvailable(s,d);
 if(d.channel==='street')return nearbyStreet(s).some(a=>a.id===d.npc);
 return !!s.inside&&s.inside===d.venue&&npcLocation(s,d.npc)===s.inside;
}
function policyEncounter(s,d){
 const id=d.npc;if(!s.met.includes(id))s.met.push(id);
 s.lastEncounter??={};s.lastEncounter[id]=s.minute;
 if(d.channel==='in-person'){meet(s,id);for(const n of NPCS)if(n.id!==id&&npcLocation(s,n.id)===d.venue)recordWitness(s,n.id,'player',id,d.venue);}
 else if(d.channel==='street')for(const n of nearbyStreet(s,0,18))if(n.id!==id)recordWitness(s,n.id,'player',id,'street');
}
export const dialogueChoices=d=>d?.group?G.groupChoices(d):D.choices(d),dialogueToken=d=>d?.group?G.groupToken(d):D.token(d),closeDialogue=D.close;
function groupPresent(s,street=false,f=0){
 if(street)return nearbyStreet(s,f).filter(a=>!a.busy&&!exhausted(s,a.id));
 return NPCS.filter(n=>s.inside&&sessionAvailable(s,{npc:n.id,channel:'in-person'})&&!exhausted(s,n.id)).map(n=>({id:n.id,venue:s.inside}));
}
export function availableGroup(s,street=false,f=0){
 const actors=groupPresent(s,street,f),venues=street?[...new Set(actors.map(a=>a.venue).filter(Boolean))]:[s.inside];
 for(const venue of venues){const g=G.groupCandidates(actors.filter(a=>a.venue===venue).map(a=>a.id),venue);if(g)return {...g,venue};}return null;
}
export function beginGroupDialogue(s,street=false,f=0){
 if(s.dialogueSession)return null;
 const g=availableGroup(s,street,f);if(!g)return null;
 // Attendance is not acquaintance: remember only after an actual player reply.
 return G.beginGroup(s,g,g.venue,street?'street':'in-person');
}
function groupAvailable(s,id,d){
 return !exhausted(s,id)&&(d.channel==='street'?nearbyStreet(s).some(a=>a.id===id&&a.venue===d.venue&&!a.busy):s.inside===d.venue&&sessionAvailable(s,{npc:id,channel:'in-person'}));
}
function commitGroup(s,d,ids){
 if(ids.some(id=>!groupAvailable(s,id,d)))return false;
 // One ordinary slot per participating NPC; no story reward or additional affinity.
 for(const id of ids){if(!s.met.includes(id))s.met.push(id);consumeAuthored(s,{npc:id},{next:'talk'});recordOutcome(s,'player',id,'chat',{source:'group-dialogue',key:'group:'+d.started+':'+id,scale:.15,affinityDelta:0,topic:'daily',detail:'함께 대화'});}
 return true;
}
function consumeAuthored(s,d,ch){
 if(exhausted(s,d.npc))return false;
 // A greeting-only ending is not a substantive discussion and does not consume the slot.
 if(ch.next==='bye')return true;
 s.talkBudget??={};s.talkBudget[d.npc]={week:Math.floor(s.minute/10080),count:1};s.lastTalk[d.npc]=s.minute;return true;
}
export function stepDialogue(s,index,token){if(s.dialogueSession?.group)return G.stepGroup(s,index,token,{available:(id,d)=>groupAvailable(s,id,d),commit:(d,ids)=>commitGroup(s,d,ids),advance});return D.step(s,index,{respond,available:sessionAvailable,present:policyPresent,encounter:policyEncounter,accept:(s,d)=>decide(s,'player',d.npc,'chat').accepted,advance,consume:consumeAuthored},token);}



