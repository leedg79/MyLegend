import {sk} from '../core/attr.mjs';
// Match41: Match39 + v41 rules.
// - same physics/recovery for both teams (flag v41 inside physics-engine.mjs)
// - deflections: lift (height), defender steers wide when it would go in, keeper may handle any non-deliberate ball
// - defender touch judgement near own goal (leave it for the keeper / let it run out)
// - keeper: tracks any ball heading for goal, rushes an attacker who is through, smothers a dribble, dives on loose balls
// - body orientation, settle/scan time after control, real-time press/mark/cover tracking
import {Match39} from './match39.mjs';
import {P} from '../config.mjs';
import {keeperSpot,backLine} from '../tactics/tactical48.mjs';
import {tempoOf,freeAhead} from '../decision/decision48.mjs';
import {predict as trajectory} from '../physics/physics.mjs';
import {local,point,d,predict,clamp} from '../core/common35.mjs';
const ownGoal=t=>({x:t?105:0,y:34});
const inBox=(q,t)=>{const u=local(q,t);return u.x<16.5&&Math.abs(u.y-34)<20.16;};
export class Match41 extends Match39{
 constructor(...a){super(...a);this.v41=true;this.lift41=0;}
 // outgoing direction and height of an unsecured touch
 deflect41(p,q,vx,vy,rel){const b=this.ball,s=Math.hypot(vx,vy),inSpeed=Math.hypot(b.vx,b.vy);
  const r=this.random();this.lift41=inSpeed>6?Math.min(9,s*(.04+.42*r*r)):0;
  const G=ownGoal(p.team);
  if(d(q,G)<25&&s>1){const tt=(G.x-q.x)/(vx||1e-9);if(tt>0&&tt<3){const y=q.y+vy*tt;if(Math.abs(y-34)<(this.v42?6:4.2)){
   const steer=.55+.35*(p.judgment??75)/100;
   if(this.random()<steer){const side=Math.sign(q.y-34)||(this.random()<.5?-1:1),aim={x:G.x,y:34+side*(9+6*this.random())},k=Math.hypot(aim.x-q.x,aim.y-q.y)||1,sp=s*.85;vx=(aim.x-q.x)/k*sp;vy=(aim.y-q.y)/k*sp;this.log('steerWide',{by:p.id});}}}}
  if(this.f48?.cdef){const C=P.cdef,Gd=ownGoal(p.team);
   if(Math.abs(q.x-Gd.x)<C.zone&&Math.abs(q.y-34)<C.width){const f=p.face??Math.atan2(p.vy,p.vx),away=Gd.x===0?0:Math.PI,turnA=Math.abs(Math.atan2(Math.sin(f-away),Math.cos(f-away))),press=this.p.some(e=>e.team!==p.team&&Math.hypot(e.x-p.x,e.y-p.y)<C.press);
    if((turnA>C.turn||press)&&this.random()<C.prob){const side=Math.sign(q.y-34)||(this.random()<.5?-1:1);let ty=clamp(q.y+side*(3+8*this.random()),1,67);if(Math.abs(ty-34)<5)ty=34+side*(5+4*this.random());
     const k=Math.hypot(Gd.x-q.x,ty-q.y)||1,sp=C.minSpeed+(C.maxSpeed-C.minSpeed)*this.random();vx=(Gd.x-q.x)/k*sp;vy=(ty-q.y)/k*sp;this.log('clearOut',{by:p.id});}}}
  return {vx,vy};}
 // should p stretch for a loose/played ball? (both teams use the same rule; only near the own goal does it matter)
 touchWise41(p){const b=this.ball;if(Math.hypot(p.x-b.x,p.y-b.y)>2.6)return true;const G=ownGoal(p.team);if(d(b,G)>26)return true;
  const last=this.p.find(e=>e.id===b.last);if(!last||last.team===p.team)return true;
  const key=Math.round(this.t/.05);if(this._tw41?.k!==key)this._tw41={k:key,v:new Map()};const c=this._tw41.v;if(c.has(p.id))return c.get(p.id);
  let on=false;let q={...b};for(let i=0;i<50;i++){const n=trajectory(q,.05);if((G.x===0?n.x<0:n.x>105)){const f=(G.x-q.x)/((n.x-q.x)||1e-9),y=q.y+f*(n.y-q.y),z=q.z+f*(n.z-q.z);on=Math.abs(y-34)<3.9&&z<2.5;break;}q=n;}
  let ok=true;
  if(!on){const g=this.p.find(e=>e.team===p.team&&e.role==='GK');const rival=Math.min(Infinity,...this.p.filter(e=>e.team!==p.team&&e.id!==b.last&&d(e,b)<12).map(e=>this.intercept(e,1.15,b).t));
   const gt=g?this.intercept(g,1.1,b).t:Infinity;if(rival>=8||gt+.1<rival)ok=false;}
  c.set(p.id,ok);if(!ok)this.log('leaveIt',{by:p.id});return ok;}
 keeperTrack41(){const b=this.ball;if(Math.hypot(b.vx,b.vy)<(this.v42?1.5:4))return;for(const g of this.p.filter(p=>p.role==='GK')){const gx=g.team?105:0;if((gx-b.x)*b.vx<=0)continue;const tt=(gx-b.x)/b.vx;if(tt<=0||tt>2)continue;const y=b.y+b.vy*tt;if(Math.abs(y-34)>5.5)continue;if(!this.v42&&b.deliberate&&this.p.find(e=>e.id===b.last)?.team===g.team)continue;if(this.f48?.gkfix&&Math.abs(g.x-gx)>P.gkfix.far){const sx=gx+(g.team?-1:1)*P.gkfix.stand,ty=clamp(b.y+b.vy*(sx-b.x)/b.vx,30.34-P.gkfix.wide,37.66+P.gkfix.wide);g.target={x:sx,y:ty,task:'save',speedCap:7.2};this.gkfixN=(this.gkfixN??0)+1;continue;}g.target={x:g.x,y:clamp(y,30.34,37.66),task:'save',speedCap:7.2};}}
 swFree(g,o){const S=P.gksweep;if(!o||o.team===g.team||o.role==='GK')return false;const G=ownGoal(g.team),a=Math.atan2(G.y-o.y,G.x-o.x),f=o.face==null?Math.atan2(o.vy,o.vx):o.face;if(Math.cos(f-a)<S.faceCos)return false;return Math.min(...this.p.filter(e=>e.team===g.team&&e.role!=='GK').map(e=>d(e,o)))>S.free;}
 keeper41(){const b=this.ball,o=this.owner;
  for(const g of this.p.filter(p=>p.role==='GK')){if(g===o||g.air)continue;const t=g.team,G=ownGoal(t);
   if(this.t<(g.recoverUntil??0))continue;
   // smother a dribbler in the box (ball-first, no foul modelled)
   if(o&&o.team!==t&&inBox(o,t)&&d(g,b)<(this.f48?.gk4?P.gk4.smotherR:this.f48?.gk2?P.gk2.smotherR:1.9)&&this.t>=(g.smother41??0)&&this.t>=(o.controlAt??-10)+(this.f48?.gk5?P.gk5.smotherDelay:.25)){g.smother41=this.t+.8;
    const chance=clamp(.42+.006*((g.agility??75)-75)-.006*((o.dribbling??75)-75)+.12*(1-Math.min(1,Math.hypot(o.vx,o.vy)/6)),.15,.75)+(this.f48?.gk4?P.gk4.smotherAdd:this.f48?.gk2?P.gk2.smotherAdd:0);
    if(this.random()<chance){if(this.f48?.gk4){g.x=b.x;g.y=b.y;g.slide=this.t;}Object.assign(b,{x:g.x,y:g.y,z:0,vz:0,vx:0,vy:0,owner:g.id,last:g.id,deliberate:true});g.controlAt=this.t;o.recoverUntil=this.t+.3;this.intent=null;this.next=this.t+.6;this.log('smother',{by:g.id,from:o.id});return;}
    g.recoverUntil=this.t+.9;this.log('smotherMiss',{by:g.id,from:o.id});continue;}
   // dive on a contested loose ball in the box
   if(!o&&b.z<.6&&inBox(b,t)&&!(this.f48?.gkbody&&this.holeOk&&this.holeAt===this.kickedAt)&&d(g,b)<(this.f48?.gk4?P.gk4.diveR:this.f48?.gk2?P.gk2.diveR:2.3)&&d(g,b)>1.0&&this.t>=(g.smother41??0)){const last=this.p.find(e=>e.id===b.last),sp=Math.hypot(b.vx,b.vy);
    if(sp<(this.f48?.gk4?P.gk4.diveSp:16)&&!(b.deliberate&&last?.team===t)&&(this.f48?.gk4||this.p.some(e=>e.team!==t&&d(e,b)<4))){g.smother41=this.t+.8;
     if(this.f48?.gk5&&clamp(.75-.02*sp,.3,.75)+P.gk4.diveAdd+P.gk5.diveBoost-.01*d(g,b)*d(g,b)<P.gk5.minP){g.smother41=this.t+.5;continue;}
     if(this.random()<clamp(.75-.02*sp,.3,.75)+(this.f48?.gk4?P.gk4.diveAdd:this.f48?.gk2?P.gk2.diveAdd:0)){if(this.f48?.gk4){g.x=b.x;g.y=b.y;g.slide=this.t;}Object.assign(b,{x:g.x,y:g.y,z:0,vz:0,vx:0,vy:0,owner:g.id,last:g.id,deliberate:true});g.controlAt=this.t;this.intent=null;this.next=this.t+.6;this.log('diveClaim',{by:g.id});return;}
     const dir=t?-1:1;Object.assign(b,{vx:dir*Math.max(3,sp*.3),vy:(b.y>=g.y?1:-1)*4,last:g.id,deliberate:false});g.recoverUntil=this.t+.9;this.kickedAt=this.t;this.intent=null;this.log('diveParry',{by:g.id});continue;}}
   // positioning: keep shot-tracking, rush a through attacker, else angle position every tick
   if(g.target?.task==='save'&&!o&&Math.hypot(b.vx,b.vy)>4&&(G.x-b.x)*b.vx>0)continue;
   if(o&&o.team!==t){const dg=d(o,G),u=local(o,1-t);
    const covered=this.p.some(e=>e.team===t&&e.role!=='GK'&&d(e,G)<dg-.5&&(()=>{const vx=G.x-o.x,vy=G.y-o.y,L=Math.hypot(vx,vy)||1,s=((e.x-o.x)*vx+(e.y-o.y)*vy)/L;if(s<0||s>L)return false;return Math.abs((e.x-o.x)*vy-(e.y-o.y)*vx)/L<2.5;})());
    if(dg<(this.f48?.gk5?P.gk5.rushD:20)&&u.x>83&&!covered&&(!this.f48?.gk5||d(g,b)<P.gk5.rushBall)){const q=dg<12?predict(o,.25):{x:G.x+(o.x-G.x)*.6,y:G.y+(o.y-G.y)*.6};g.target={x:q.x,y:q.y,task:'rush',speedCap:7.2};continue;}}
   if(this.f48?.gksweep){const S=P.gksweep;
    if(g.sw41?.on&&g.sw41.k!==this.kickedAt){g.sw41.on=false;}
    // decided at the moment the pass is played: where does the ball come down / pass, who gets there first?
    if(!o&&g.sw41?.k!==this.kickedAt&&this.intent?.type==='pass'&&this.t-this.kickedAt<.15&&Math.hypot(b.vx,b.vy)>5&&b.vz>S.minVz){g.sw41={k:this.kickedAt,on:false};
     const last=this.p.find(e=>e.id===b.last);if(last&&last.team!==t&&(G.x-b.x)*b.vx>0){const q=this.intercept(g,1.0,b),ub=local(q,t);
      if(q.margin===undefined&&ub.x>S.minX&&ub.x<S.maxX&&q.t<S.maxT){const ea=Math.min(...this.p.filter(e=>e.team!==t&&e.role!=='GK'&&e.id!==b.last).map(e=>(r=>{if(r.margin!==undefined)return 99;const gr=this.f48?.grip?this.grip(e):null;return gr?(gr.mult<=.05?99:r.t/gr.mult):r.t;})(this.intercept(e,1.0,b))));
       if(q.t*S.k1+S.k0<ea+S.edge){g.sw41={k:this.kickedAt,on:true,x:q.x,y:q.y,t:q.t};this.gkSweepN=(this.gkSweepN??0)+1;}}}}
    const W=g.sw41;
    if(W?.on&&W.k===this.kickedAt&&!o){
     const dd=Math.hypot(g.x-b.x,g.y-b.y),reach=b.z>.6?S.headR:S.footR;if(dd<(W.md??99)){W.md=dd;W.mz=b.z;}
     if(dd<reach&&b.z<S.maxZ){W.on=false;const dir=t?-1:1,ys=b.y<34?-1:1;
      if(inBox(b,t)&&b.z<1.2&&this.f48?.gkclaim!==false){Object.assign(b,{x:g.x,y:g.y,z:0,vz:0,vx:0,vy:0,owner:g.id,last:g.id,deliberate:true});g.controlAt=this.t;this.intent=null;this.next=this.t+.6;this.log('sweepCatch',{by:g.id});this.gkSweepCatchN=(this.gkSweepCatchN??0)+1;}
      else{Object.assign(b,{vx:-dir*0+dir*S.clrV,vy:ys*S.clrV*.7,vz:b.z>.6?2.5:1.5,last:g.id,deliberate:false});b.vx=dir*S.clrV;g.recoverUntil=this.t+.7;this.kickedAt=this.t;this.intent=null;this.next=this.t+.5;this.log('sweepClear',{by:g.id,head:b.z>.6});this.gkSweepClearN=(this.gkSweepClearN??0)+1;}
      continue;}
     if(this.t-this.kickedAt>3.5){W.on=false}else{g.target={x:W.x,y:W.y,task:'sweep',speedCap:S.v};continue;}}}
   if(!['receive','looseRecover'].includes(g.target?.task)&&!(this.f48?.gk3&&g.target?.task==='claim'&&this.t<(g.target.until??0)))g.target={...keeperSpot(o??b,t,this.f48?.gksweep&&this.swFree(g,o)?backLine(this,t):null),task:'keeper',speedCap:5};
  }}
 // ball-first tackle contest: same attributes on both sides, shielding by body orientation
 pokeWin41(e,o){const dx=e.x-o.x,dy=e.y-o.y,L=Math.hypot(dx,dy)||1,front=o.face==null?0:(Math.cos(o.face)*dx+Math.sin(o.face)*dy)/L;
  const c=clamp(.38+.006*(sk(e,'tackle')-75)-.006*((o.dribbling??75)-75)+(front<-.3?-.15:front>.3?.05:0)-.05*Math.min(1,Math.hypot(o.vx,o.vy)/5),.1,.7);return this.random()<c;}
 tackle41(e,o){return this.pokeWin41(e,o)?'win':'fail';}
 beaten41(e){return .3*75/e.agility;}
 track41(){const o=this.owner;
  for(const p of this.p){const k=p.track41;if(!k||p.target?.task!==k.kind)continue;const G=ownGoal(p.team);
   if(k.kind==='press'){if(!o||o.team===p.team)continue;const q=predict(o,.2),u=Math.hypot(G.x-q.x,G.y-q.y)||1;p.target={x:q.x+(G.x-q.x)/u*.7,y:q.y+(G.y-q.y)/u*.7,task:'press',speedCap:this.v43?Math.min(7.2,3.5+1.0*Math.hypot(p.x-q.x,p.y-q.y)):7.2};}
   else if(k.kind==='cover'){const src=o??this.ball,u=Math.hypot(G.x-src.x,G.y-src.y)||1,k6=Math.min(6,u*.5);p.target={x:src.x+(G.x-src.x)/u*k6,y:src.y+(G.y-src.y)/u*k6,task:'cover',speedCap:this.v43?Math.min(7.2,2.5+.35*Math.hypot(p.x-src.x,p.y-src.y)):7.2};}
   else if(k.kind==='mark'){const e=this.p.find(z=>z.id===k.id);if(!e)continue;const q=predict(e,.3),u=Math.hypot(G.x-q.x,G.y-q.y)||1;p.target={x:q.x+(G.x-q.x)/u*1.6,y:q.y+(G.y-q.y)/u*1.6,task:'mark',speedCap:this.v43?Math.min(7.2,2.6+.55*Math.hypot(p.x-q.x,p.y-q.y)):7.2};}}}
 receiver41(){const i=this.intent;if(this.owner||!i||i.type!=='pass'||!i.receiver)return;if(this.t-i.started>(i.arrival??0)+.35)return;const r=this.p.find(p=>p.id===i.receiver);if(!r||r.air||r.slideState||this.t<(r.recoverUntil??0))return;if(r.target?.task==='receive')return;const q=this.intercept(r,.45,this.observe(r));r.target={x:q.x,y:q.y,t:q.t,task:'receive',deadline:this.t+q.t,speedCap:7.2};}
 throwFix41(){const r=this.restart;if(!r||r.kind!=='throw'||!r.origins)return;
  // bring the two nearest team-mates to short options (8-12 m) so a throw always has a receiver
  if(!r.fix41){r.fix41=true;const mates=this.p.filter(p=>p.team===r.team&&p.id!==r.taker&&p.role!=='GK').sort((a,b)=>d(a,r)-d(b,r)).slice(0,2);const dir=r.team?-1:1;
   mates.forEach((p,i)=>{if(d(p,r)>12)r.origins.set(p.id,point(r.x+dir*(i?-6:7),r.y+(r.y<34?9:-9),0));});}
  // never stall: after the deadline, throw to the nearest team-mate's direction
  const taker=this.p.find(p=>p.id===r.taker);if(this.t>=r.until+2&&taker&&d(taker,r)<.6){const mate=this.p.filter(p=>p.team===r.team&&p!==taker&&p.role!=='GK').sort((a,b)=>d(a,r)-d(b,r))[0];if(!mate)return;
   const L=d(mate,r)||1,k=Math.min(1,22/L),q={x:r.x+(mate.x-r.x)*k,y:r.y+(mate.y-r.y)*k};this.restart=null;this.planAt=0;this.receiveAt=0;this.intent=null;
   Object.assign(this.ball,{x:r.x,y:r.y,z:0,vz:0,vx:0,vy:0,spin:0,owner:taker.id,last:taker.id});this.log('restart',{by:taker.id,kind:'throw',x:r.x,y:r.y,forced:true});this.kick(taker,q,Math.sqrt(49+2*1.1*d(r,q)),'pass',mate,false);this.next=this.t+.2;}}
 step(){const n=this.events.length,bvx=this.ball.vx,bvy=this.ball.vy;
  this.throwFix41();
  super.step();
  if(this.restart)return;
  for(const e of this.events.slice(n)){if(e.type!=='control')continue;const p=this.p.find(z=>z.id===e.by);if(!p)continue;
   if(Math.hypot(bvx,bvy)>1.5&&!(p.pre48&&this.t<=p.pre48.until+.4)){const sp=Math.hypot(bvx,bvy),G={x:p.team?0:105,y:34},gl=Math.hypot(G.x-p.x,G.y-p.y)||1,open=p.role==='GK'?0:.45;const fx=-bvx/sp*(1-open)+(G.x-p.x)/gl*open,fy=-bvy/sp*(1-open)+(G.y-p.y)/gl*open;p.face=Math.atan2(fy,fx);}p.turn41=null;p.turned41=false;
   // settle + scan before the first decision; shorter under pressure
   const near=Math.min(...this.p.filter(z=>z.team!==p.team).map(z=>d(z,p))),scan=(.7+.6*(1-tempoOf(this,p.team)))*75/(p.judgment??75)*clamp(near/6,.45,1)+(p.role==='GK'?.4:0);
   if(this.owner===p)this.next=Math.max(this.next,this.t+scan*(this.f48?.sprint&&p.role!=='GK'&&freeAhead(this,p)?P.sprint.scanFree:1));}
  for(const p of this.p){if(p.turn41){if(this.t>=p.turn41.until){p.face=p.turn41.face;p.turn41=null;p.turned41=true;}continue;}if(p.pre48&&this.t<=p.pre48.until){p.face=p.pre48.face;continue;}const s=Math.hypot(p.vx,p.vy);if(s>1.2)p.face=Math.atan2(p.vy,p.vx);}
  this.receiver41();this.keeper41();this.track41();
 }
}
