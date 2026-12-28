import assert from 'node:assert/strict';
import {Match2D} from '../app/match2d/api.mjs';
const keys='speed accel agility stamina strength balance jump passing longPass firstTouch dribbling technique finishing longShots heading crossing weakFoot tackling interception marking pressing judgment vision composure positioning offBall determination reaction leadership patience anticipation creativity'.split(' ');
const roles=['GK','LB','LCB','RCB','RB','DM','LCM','RCM','LW','ST','RW'];
const first=Number(process.argv[2]||1), last=Number(process.argv[3]||100);
for(let seed=first;seed<=last;seed++){
 const cfg={seed,teams:[0,1].map(side=>({name:'Team '+side,formation:'433',players:Array.from({length:11},(_,i)=>({id:side+'-'+i,name:'P'+i,hero:side===0&&i===8,attrs:Object.fromEntries(keys.map(k=>[k, k==='dribbling'||k==='technique'? (side===0?85:65):75]))}))}))};
 const g=new Match2D(cfg);
 while(g.step()){}
 const s=g.summary(), players=s.occupants.map(o=>({side:o.side,role:roles[o.idx],minutes:o.to-o.from,attempt:o.stats.dribbles,ok:o.stats.dribbleSuccess,fail:o.stats.dribbleFailed,foul:o.stats.dribbleFouled,lost:o.stats.dribbleLost}));
 for(const p of players){assert.equal(p.attempt,p.ok+p.fail+p.foul);assert(p.lost<=p.fail);}
 for(const side of [0,1])assert.equal(s.teams[side].dribbles,players.filter(p=>p.side===side).reduce((n,p)=>n+p.attempt,0));
 console.log(JSON.stringify({seed,score:s.score,players}));
}
