import assert from 'node:assert/strict';
import { Match2D, newStats } from '../app/match2d/api.mjs';
import { TakeOnStats } from '../app/match2d/takeon-stats.mjs';
const a={id:'a',team:0,x:0,y:0,target:{task:'carry',x:8,y:0}},d={id:'d',team:1,x:2,y:0};
const g={m:{t:0,p:[a,d],owner:a},byId:{a,d},stats:{a:newStats(),d:newStats()}};
let t=new TakeOnStats(g);
t.before(a); t.before(a); assert.equal(g.stats.a.dribbles,1);
a.x=3.2;t.after(a,[]);assert.equal(g.stats.a.dribbleSuccess,1);
t.before(a);assert.equal(g.stats.a.dribbles,1);
t.reset();a.x=0;t.before(a);g.m.owner=d;t.after(a,[]);
assert.equal(g.stats.a.dribbleFailed,1);assert.equal(g.stats.a.dribbleLost,1);assert.equal(g.stats.a.possessionLost,1);
t.reset();a.x=0;g.m.owner=a;t.before(a);g.m.owner=null;t.after(a,[{type:'foul',on:'a'}]);assert.equal(g.stats.a.dribbleFouled,1);
t.reset();a.x=0;d.x=20;g.m.owner=a;t.before(a);assert.equal(g.stats.a.dribbles,3);
const keys='speed accel agility stamina strength balance jump passing longPass firstTouch dribbling technique finishing longShots heading crossing weakFoot tackling interception marking pressing judgment vision composure positioning offBall determination reaction leadership patience anticipation creativity'.split(' ');
const cfg={seed:19,teams:[0,1].map(side=>({name:'Team '+side,formation:'433',players:Array.from({length:11},(_,i)=>({id:side+'-'+i,name:'Player '+i,hero:side===0&&i===8,attrs:Object.fromEntries(keys.map(k=>[k,75]))}))}))};
function run(observe) {
 const g=new Match2D(cfg);
 if(!observe){g.takeOns.before=()=>{};g.takeOns.after=()=>{};}
 for(let i=0;i<7200;i++)g.step();
 g.takeOns.reset();
 return {summary:g.summary(), frame:g.frame(), rng:g.m.rng};
}
const x=run(true),y=run(false);
assert.deepEqual(x.frame,y.frame);assert.equal(x.rng,y.rng);
let n=0;
for(const o of x.summary.occupants){const s=o.stats;n+=s.dribbles;assert.equal(s.dribbles,s.dribbleSuccess+s.dribbleFailed+s.dribbleFouled);assert(s.dribbleLost<=s.dribbleFailed);}
assert(n>0,'no observed duels');
for(const side of [0,1])assert.equal(x.summary.teams[side].dribbles,x.summary.occupants.filter(o=>o.side===side).reduce((sum,o)=>sum+o.stats.dribbles,0));
console.log('PASS take-on cases; six-minute deterministic match, attempts:',n);
