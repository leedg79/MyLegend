// LEGEND FATHER LIFE v1.1 adapter. All original cases are archived; only reviewed,
// context-proven excerpts are playable. The standalone lab's simulated facts and
// relationship scores are deliberately not imported into the main game.
import {responsePlan,topicPlan,knownFact,knownInformation,recallMemory,moodLabel,relation} from './social.mjs?v=30';
const url=new URL('./father-content.json?v=32',import.meta.url);
export const FATHER_CONTENT=url.protocol==='file:'?JSON.parse(await (await import('node:fs/promises')).readFile(url,'utf8')):await fetch(url).then(r=>{if(!r.ok)throw Error('Father dialogue DB '+r.status);return r.json();});
const byId=new Map(FATHER_CONTENT.cases.map(c=>[c.id,c]));
const adverse=new Set(['불쾌함','속상함','긴장함']);
const terminal=new Set(['withdraw','confront','explain_boundary','farewell']);
const week=s=>Math.floor(s.minute/10080);
const key=c=>'father-v11:'+c.id;
const asTurns=(lines,initiator,expression='neutral')=>lines.map((text,i)=>{
 const who=(i%2===0)===(initiator==='hero')?'me':'npc';
 return who==='npc'?{who,text,expression}:{who,text};
});
export function eligibleCases(s,c,intent){
 if(!c?.known||c.register!=='family'||!c.available||c.exhausted||adverse.has(moodLabel(s,'father')))return [];
 if(!['home','dojo','cafe','market','park','plaza','sanAntonio'].includes(c.venue)&&c.channel!=='phone')return [];
 const hour=Math.floor(s.minute%1440/60),last=s.dialogueLastUsed?.father||{};
 return FATHER_CONTENT.cases.filter(t=>t.intent===intent&&last[key(t)]!==week(s)&&
  (t.gate==='any'||t.gate==='morning'&&c.venue==='home'&&c.channel==='in-person'&&hour>=7&&hour<9||
   t.gate==='evening'&&c.venue==='home'&&c.channel==='in-person'&&hour>=19&&hour<23||
   t.gate==='private'&&c.venue==='home'&&c.channel==='in-person')&&
  (()=>{const p=responsePlan(s,'father','player',{group:t.group,topic:t.topic,tags:['care','interest'],clarity:85,sensitivity:t.gate==='private'?30:10});return p&&!terminal.has(p.pattern)&&p.disclosure.maxDepth>=(intent==='deep'?2:1)})());
}
function recalledCase(s,c,intent,rows){
 const f=knownFact(s,'father','player','father-v11-scene'),b=knownInformation(s,'father','father-v11-scene');
 if(!f||b?.status==='uncertain'||b?.value!==f.value||week(s)<=Math.floor(f.at/10080))return null;
 const t=rows.find(t=>key(t)===f.value);if(!t||s.dialogueLastUsed?.father?.['recall:'+key(t)]!==undefined)return null;
 return recallMemory(s,'father','player',{topic:'father-v11-scene',limit:3}).some(m=>m.fact?.value===f.value)?t:null;
}
export function selectFather(s,c,intent,mix={}){
 const rows=eligibleCases(s,c,intent);if(!rows.length)return null;
 const recalled=recalledCase(s,c,intent,rows);
 const last=s.dialogueLastUsed?.father||{};
 if(recalled)return {...recalled,id:'recall:'+key(recalled),pack:'interest',recalled:true,lines:asTurns([
  '지난번에 '+recalled.title+' 이야기했잖아. 기억나?','응, 기억나.','그래. 또 궁금한 게 있으면 편하게 물어봐.','응, 아빠.'
 ],'npc')};
 const oldest=Math.min(...rows.map(t=>last[key(t)]??-1));
 const t=topicPlan(s,'father','player',rows.filter(t=>(last[key(t)]??-1)===oldest).map(t=>({...t,id:key(t),pack:'interest',urgency:t.gate==='morning'||t.gate==='evening'?70:25})),mix);
 if(!t)return null;
 const r=relation(s,'father','player'),m=moodLabel(s,'father');
 const used=last,routeOldest=Math.min(...t.routes.map(x=>used['father-route:'+x.id]??-1));
 const routes=t.routes.filter(x=>(used['father-route:'+x.id]??-1)===routeOldest);
 const weight=x=>({empathy:34,play:26,explore:25,analysis:21,challenge:8,boundary:17}[x.goal]||20)+(m==='기분 좋음'&&x.goal==='play'?24:0)+(intent==='deep'&&x.goal==='explore'?20:0)-(r.conflict||0)*(x.goal==='play'?.4:0);
 // Deterministic variation per week and scene. Never re-roll on save/load.
 let seed=2166136261;for(const a of t.id+':'+s.minute){seed=Math.imul(seed^a.charCodeAt(0),16777619)>>>0;}
 let n=(seed/4294967296)*routes.reduce((sum,x)=>sum+Math.max(1,weight(x)),0);
 const route=routes.find(x=>(n-=Math.max(1,weight(x)))<0)||routes.at(-1);
 const chain=intent==='deep'?route.chains?.[0]:null;
 const lines=[...asTurns(t.opening,t.initiator),...asTurns(route.lines,t.initiator,route.goal==='play'?'smile':'neutral'),...(chain?asTurns(chain.lines,t.initiator):[])];
 return {...t,route:route.id,chain:chain?.id||null,lines};
}
export function validFatherContent(){
 return byId.size===FATHER_CONTENT.cases.length&&FATHER_CONTENT.cases.every(c=>['light','deep'].includes(c.intent)&&['hero','npc'].includes(c.initiator)&&c.opening.length===4&&c.routes.length&&c.routes.every(r=>r.id.startsWith(c.id+'R')&&r.lines.length%2===0&&r.lines.length>=4&&r.chains.every(x=>x.lines.length%2===0)));
}
if(!validFatherContent())throw Error('Invalid father dialogue mapping');
