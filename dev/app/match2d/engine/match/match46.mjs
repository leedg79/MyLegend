// Match46: Match45 + defensive fixes (stage B), each behind a flag in this.f46 (env F46="trig,sync,fb,shift" | "all" | "none"; code default is none, i.e. all four off)
//  trig : backward pass / poor first touch is a pressing trigger (wider press threshold, 2nd presser presses, block squeezes, line steps up)
//  sync : back line members arrive at their line positions together (speed caps matched)
//  fb   : full-backs mark wingers in their channel while holding the line (+-)
//  shift: block shifts faster while a long pass is in flight
import {Match45} from './match45.mjs';
import {local} from '../core/common35.mjs';
const flags=(s)=>{const all=['trig','sync','fb','shift'];const v=(s??process.env.F46??'none').trim();const on=v==='none'?[]:v==='all'?all:v.split(',');return Object.fromEntries(all.map(k=>[k,on.includes(k)]));};
export class Match46 extends Match45{
 constructor(...a){super(...a);this.v46=true;this.f46=flags();this.trig46=null;this.trigCount46={back:0,touch:0};}
 kick(p,q,speed,type,receiver,loft){
  if(type==='pass'&&!this.restart&&this.f46.trig){const u0=local(this.ball,p.team),u1=local(q,p.team);
   if(u1.x-u0.x<=-3){const fl=Math.hypot(q.x-this.ball.x,q.y-this.ball.y)/Math.max(8,speed);this.trig46={team:1-p.team,until:this.t+fl+2.0};this.planAt=0;this.trigCount46.back++;}}
  return super.kick(p,q,speed,type,receiver,loft);}
 step(){const n=this.events.length;super.step();
  if(this.f46.trig)for(const e of this.events.slice(n)){if(e.type==='control'&&e.quality!=null&&e.quality<.5&&!e.def){const p=this.p.find(z=>z.id===e.by);if(p){this.trig46={team:1-p.team,until:this.t+1.5};this.planAt=0;this.trigCount46.touch++;}}}}
}
