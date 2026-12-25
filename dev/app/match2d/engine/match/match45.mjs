import {sk} from '../core/attr.mjs';
// Match45: Match44 + (1) independent body orientation, (2) fouls (free kick / penalty, tackle choice priced by foul risk),
// (3) back line holds the real line in possession and steps up under pressure (offside trap) -- Tactical45
import {Match44} from './match44.mjs';
import {clamp,local,d} from '../core/common35.mjs';
import {P} from '../config.mjs';
const TURN45=7;            // rad/s at agility 75
const BACK45=4.5,SIDE45=6; // max speed moving backwards / sideways relative to body
const FOUL_FAIL=.09,FOUL_WIN=.01,FOUL_BEHIND=.12;
const angDiff=(a,b)=>{let x=b-a;while(x>Math.PI)x-=2*Math.PI;while(x<-Math.PI)x+=2*Math.PI;return x;};
const inBox=(q,team)=>{const u=local(q,team);return u.x<16.5&&Math.abs(u.y-34)<20.16;};
export class Match45 extends Match44{
 constructor(...a){super(...a);this.v45=true;this.fouls45=[0,0];}
 // ---------- body orientation ----------
 // Match37 prepares every restart with the base layout (skipping the free-kick / penalty set-ups): prepare those here first
 step(){const r=this.restart;if(r&&!r.layout&&(r.kind==='penalty'||r.kind==='freeKick'))this.prepare(r);super.step();if(!this.restart)this.orient45();}
 orient45(){const o=this.owner,b=this.ball;
  for(const p of this.p){if(p.body45==null)p.body45=p.face??(p.team?Math.PI:0);
   if(p===o||p.turn41||p.air||p.slideState){p.body45=p.face??p.body45;continue;}
   const sp=Math.hypot(p.vx,p.vy);let target=null;
   if(sp>5.5)target=Math.atan2(p.vy,p.vx);                                        // sprinting: look where running
   else{const defending=o&&o.team!==p.team,dh=o?Math.hypot(o.x-p.x,o.y-p.y):Math.hypot(b.x-p.x,b.y-p.y);
    if(defending&&dh<14)target=Math.atan2(o.y-p.y,o.x-p.x);                       // jockey: face the ball carrier
    else if(!o&&dh<18&&p.role!=='GK')target=Math.atan2(b.y-p.y,b.x-p.x);          // loose / in flight: face the ball
    else if(sp>1.2)target=Math.atan2(p.vy,p.vx);}
   if(target!=null){const w=TURN45*(p.agility??75)/75*.05,dl=angDiff(p.body45,target);p.body45+=Math.abs(dl)<w?dl:Math.sign(dl)*w;}
   p.face=p.body45;
   // moving against the body direction is slow (backpedal / shuffle)
   if(sp>1.5){const dl=Math.abs(angDiff(p.body45,Math.atan2(p.vy,p.vx))),cap=dl>2.0?BACK45:dl>1.0?SIDE45:99;if(sp>cap){const f=cap/sp;p.vx*=f;p.vy*=f;}}}}
 // ---------- fouls ----------
 tackle41(e,o){
  const ex=e.x-o.x,ey=e.y-o.y,el=Math.hypot(ex,ey)||1,f=o.face??Math.atan2(o.vy,o.vx),front=(Math.cos(f)*ex+Math.sin(f)*ey)/el,behind=front<-.3;
  const inOwn=inBox(e,e.team);
  // attempt is priced by foul risk: from behind and inside the own box a defender hesitates
  if(this.random()>(inOwn?.5:1)*(behind?.55:1))return 'none';
  const r=super.tackle41(e,o);if(r==='none')return r;
  const int=(()=>{const v=this.tactics[e.team]?.intensity;return v==null?.6:clamp(v,0,1);})();
  let pf=(r==='fail'?FOUL_FAIL:FOUL_WIN)+(behind?FOUL_BEHIND:0)+.03*Math.min(1,Math.hypot(e.vx,e.vy)/6)+.03*int-.001*((e.skill??75)-75);
  if(this.random()<clamp(pf*(this.f48?.fcalm?P.fcalm.k:1)*(this.f48?.fref?P.fref.k*(inOwn?P.fref.box:1):1),0,.6)){this.foul45(e,o);return 'none';}
  return r;}
 foul45(e,o){const x=clamp(o.x,.5,104.5),y=clamp(o.y,.5,67.5),team=o.team;this.fouls45[e.team]++;
  const pen=inBox({x,y},e.team);this.log('foul',{by:e.id,on:o.id,x,y,penalty:pen});
  Object.assign(this.ball,{x,y,z:0,vx:0,vy:0,vz:0,owner:null});this.intent=null;this.offside=null;e.poke41=this.t+.6;e.recoverUntil=this.t+.4;
  this.restart=pen?{kind:'penalty',team,x:team===0?94:11,y:34,until:this.t+this.rd48('penalty',6)}:{kind:'freeKick',team,x,y,until:this.t+this.rd48('freeKick',5)};}
 prepare(r){
  this.pendingDirect45=null;
  if(r.kind==='penalty'){const own=this.p.filter(p=>p.team===r.team&&p.role!=='GK').sort((a,b)=>sk(b,'shoot')-sk(a,'shoot'));r.taker=own[0].id;r.mode='normal';r.layout=new Map();r.direct45=true;
   const gx=r.team===0?105:0;let k=0;
   for(const p of this.p){let x=p.x,y=p.y;
    if(p.id===r.taker){x=r.x;y=r.y;}
    else if(p.role==='GK'&&p.team!==r.team){x=gx+(r.team===0?-.6:.6);y=34;}
    else{ // everybody else outside the box and the 9.15 m arc
     x=r.team===0?Math.min(x,88):Math.max(x,17);
     const dd=Math.hypot(x-r.x,y-r.y);if(dd<10){const a=Math.atan2(y-r.y,x-r.x);x=r.x+10.2*Math.cos(a);y=r.y+10.2*Math.sin(a);x=r.team===0?Math.min(x,88):Math.max(x,17);}
     x=clamp(x,.5,104.5);y=clamp(y+((k++%3)-1)*.6,.5,67.5);}
    const q={x,y,task:'restart'};r.layout.set(p.id,q);p.target=q;p.air=null;p.slideState=null;p.footAction=null;p.recoverUntil=0;}
   this.pendingDirect45={taker:r.taker,kind:'penalty'};this.log('restartLayout',{kind:'penalty',taker:r.taker});return;}
  super.prepare(r);
  if(r.kind==='freeKick'){const gd=Math.hypot((r.team?0:105)-r.x,34-r.y);const direct=gd<26&&Math.abs(r.y-34)<22&&this.random()<.55;
   if(direct){r.direct45=true;this.pendingDirect45={taker:r.taker,kind:'direct'};
    // a wall of three, 9.5 m from the ball on the line to the goal
    const gx=r.team?0:105,gl=Math.hypot(gx-r.x,34-r.y)||1,ux=(gx-r.x)/gl,uy=(34-r.y)/gl;const dfs=this.p.filter(p=>p.team!==r.team&&p.role!=='GK').sort((a,b)=>Math.hypot(a.x-r.x,a.y-r.y)-Math.hypot(b.x-r.x,b.y-r.y)).slice(0,3);
    dfs.forEach((p,i)=>{const q={x:clamp(r.x+ux*9.6-uy*(i-1)*.9,.5,104.5),y:clamp(r.y+uy*9.6+ux*(i-1)*.9,.5,67.5),task:'restart'};r.layout.set(p.id,q);p.target=q;});}}}
 // a penalty / direct free kick is shot instead of the default short pass
 kick(p,q,speed,type,receiver,loft=false){
  const pd=this.pendingDirect45;
  if(pd&&type==='pass'&&p.id===pd.taker&&this.events.at(-1)?.type==='restart'){this.pendingDirect45=null;
   const gx=p.team?0:105,y=pd.kind==='penalty'?34+(this.random()<.5?-1:1)*(1.6+1.6*this.random()):34+(this.random()-.5)*5;
   return super.kick(p,{x:gx,y},24,'shot',null,false);}
  if(pd&&type!=='pass')this.pendingDirect45=null;
  return super.kick(p,q,speed,type,receiver,loft);}
}
