// Match47: Match46 + stage-1 rules, each behind a flag, per team. env F47 = comma list, 'none' | 'def' | 'atk' | 'all' | items floor,align,lead,oa ; suffix @0 / @1 limits to one team (e.g. "def@0").
//  floor: back players' mark spots never go below (back-line - 1.5 m) outside the box zone
//  align: back line aligns to the deepest centre-back while defending (clamped to line +-2) / to the most advanced one in possession
//  lead : the leader centre-back (highest judgment) never presses and never takes a man-mark
//  oa   : passers skip receivers who would be offside at the kick moment (positions predicted by the turn time)
import {Match46} from './match46.mjs';
const KEYS=['floor','align','lead','oa'],GROUP={def:['floor','align','lead'],atk:['oa'],all:KEYS};
export function flags47(s){const v=(s??process.env.F47??'none').trim();const f=Object.fromEntries(KEYS.map(k=>[k,[false,false]]));if(v==='none'||v==='')return f;
 for(const tok of v.split(',')){const [name,side]=tok.split('@');const ks=GROUP[name]??[name];for(const k of ks){if(!KEYS.includes(k))continue;for(const t of [0,1])if(side==null||+side===t)f[k][t]=true;}}return f;}
export class Match47 extends Match46{
 constructor(...a){super(...a);this.v47=true;this.f47=flags47();if(process.env.OAM)this.f47.oaMargin=+process.env.OAM;}
 // robustness: a short pass that stops with nobody assigned to it (e.g. a back-pass to the keeper) used to freeze the match for good; release the stale intent
 step(){const i=this.intent,b=this.ball;
  if(i&&!this.owner&&!this.restart&&Math.hypot(b.vx,b.vy)<.3&&this.t>(i.started??0)+(i.arrival??2)+2.5){this.intent=null;this.planAt=0;this.log('unstall47',{kind:'intent',receiver:i.receiver});}
  // still ball, nobody gets it for 4 s (seen once: a back-pass to the keeper stopping on the goal line): free kick to the team whose keeper is nearer
  if(!this.owner&&!this.restart&&Math.hypot(b.vx,b.vy)<.05&&b.z<.2){this.still47??=this.t;if(this.t-this.still47>4){const gk=this.p.filter(z=>z.role==='GK').sort((u,v)=>Math.hypot(u.x-b.x,u.y-b.y)-Math.hypot(v.x-b.x,v.y-b.y))[0];const x=Math.max(1,Math.min(104,b.x)),y=Math.max(1,Math.min(67,b.y));this.log('unstall47',{kind:'still',team:gk.team});Object.assign(b,{x,y,z:0,vx:0,vy:0,vz:0,owner:null});this.intent=null;this.offside=null;this.restart={kind:'freeKick',team:gk.team,x,y,until:this.t+5};this.still47=null;}}else this.still47=null;
  super.step();}
}
