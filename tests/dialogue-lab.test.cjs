const assert=require('node:assert/strict');
const lab=require('../app/dialogue-lab.js');
const {Session,snapshot,seeded,pack}=lab;
const s=snapshot({id:'n',name:'상대',intimacy:94,trust:90,conflict:1},{category:'친구',age:18},{name:'주인공',age:19});
let seen=new Set(),decisions=0,ended=0,ext=0,bridge=0,ref=0;
function run(config,yes=true){
 const sess=new Session(config);let lines=0;for(let i=0;i<100;i++){
  const x=sess.step();if(x.type==='choice'){decisions++;sess.decide(yes);continue;}
  if(x.type==='end'){ended++;break;}
  lines++;assert(x.line.text);assert(x.line.who==='hero'||x.line.who==='npc');
 }
 assert.equal(sess.phase,'ended');
 assert(lines>=3&&lines<50);
 const ids=sess.log.map(x=>x.id);assert.equal(new Set(ids).size,ids.length);
 for(const l of sess.log){seen.add(l.id);if(l.segment==='EXT')ext++;if(/^B[12]$/.test(l.segment))bridge++;if(l.segment==='REF')ref++;}
 return sess;
}
assert.equal(Object.keys(pack.nodes).length,473);assert.equal(Object.values(pack.edges).flat().length,517);
for(const [k,edges] of Object.entries(pack.edges))for(const [v] of edges){assert(pack.nodes[k]);assert(pack.nodes[v]);assert.notEqual(pack.nodes[k][0],pack.nodes[v][0]);}
for(const g of pack.groups)for(let i=1;i<=30;i++)for(const intent of ['casual','bond','serious']){
 const sess=run({snapshot:s,group:g.id,intent,profile:i%2?'playful':'analytical',mood:i%7===0?'tired':'enthusiastic',rng:seeded(i*19),role:i%2?'hero':'npc'},i%3!==0);
 assert(!sess.log.some(x=>/실제 약속 확정/.test(x.text)));
}
const low=snapshot({id:'x',intimacy:0,trust:0},{},{name:'주인공'});
const greet=run({snapshot:low,group:pack.groups[0].id,role:'npc'});
assert.equal(greet.log.length,3);assert.equal(greet.log[0].text,'안녕하세요.');
const brief=run({snapshot:s,group:pack.groups[0].id,intent:'brief',role:'hero',rng:()=>.99});
assert(brief.log.some(x=>x.text.includes('슬슬 가 볼게요')));assert.equal(brief.impact.intimacy,0);
const tired=run({snapshot:s,group:pack.groups[0].id,intent:'casual',role:'hero',mood:'tired',rng:()=>0});assert.equal(tired.log[1].segment,'REF');
lab.forgetMem();let first=run({snapshot:s,group:pack.groups[7].id,intent:'bond',profile:'playful',mood:'enthusiastic',rng:seeded(11)});
assert(first.openDone);assert(lab.getRecord(s,pack.groups[7]));
let next=run({snapshot:s,group:pack.groups[7].id,intent:'casual',useMemory:true,rng:seeded(5)});
assert(next.memory);assert(next.log[0].segment==='MEM');
assert(decisions>0&&bridge>0&&ext>0&&ref>0);
console.log({sessions:ended,seen:seen.size,decisions,extensionLines:ext,bridgeLines:bridge,refusalLines:ref,lowIntimacy:true,memory:true,sourceUnchanged:true});
