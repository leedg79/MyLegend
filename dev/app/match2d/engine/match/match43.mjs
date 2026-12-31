// Match43: Match42 + physical realism
// - players: top speed from pace (15-36 km/h), exponential sprint (tau from acceleration), fatigue (stamina) lowering speed/acceleration/skill
// - ball: quadratic air drag with drag crisis, rolling resistance, bounce restitution (physics.mjs advance43)
// - kicks: execution error for every pass/clear/cross (skill, distance, pressure, composure, loft, weak foot, running cross),
//          lofted launches solved with drag, shot speed from ability and shot height solved with drag
import {P} from '../config.mjs';
import {calState} from '../core/attr.mjs';
import {Match42} from './match42.mjs';
import {loftLaunch,vzForHeight,G} from '../core/kin43.mjs';
import {kickSigma,gauss} from '../execution/exec43.mjs';
import {clamp} from '../core/common35.mjs';
export function physique43(p){let pace=(p.pace??75)/100;const acc=(p.acceleration??75)/100;if(calState.acc)pace=.75+(pace-.75)*P.acc.paceK;p.vmaxBase43=(15+21*pace)/3.6;p.tauBase43=calState.acc?clamp(.9*(1-P.acc.k*((p.acceleration??75)-75)/25),P.acc.min,P.acc.max):clamp(1.0-.4*(acc-.5),.75,1.15);p.skillBase43??=p.skill??75;p.judgBase43??=p.judgment??75;p.stam43??=100;p.dist43=0;apply43(p);}
function apply43(p){const det=(p.determination??75)/100,f=Math.max(-.5,Math.min(1,Math.pow(1-p.stam43/100,1.6)*(1-.6*det)*(1-(p.leadB??0))+(p.slack??0)));p.fat43=f;p.vmax43=p.vmaxBase43*(1-.40*f);p.tau43=p.tauBase43*(1+.40*f);p.a043=p.vmax43/p.tau43;p.skill=p.skillBase43*(1-.35*f);p.judgment=p.judgBase43*(1-.10*f);}
export class Match43 extends Match42{
 constructor(...a){super(...a);this.v43=true;this.ball.m43=true;for(const p of this.p)physique43(p);}
 kick(p,q,speed,type,receiver,loft=false){
  const b=this.ball,len0=Math.hypot(q.x-b.x,q.y-b.y);
  if(type!=='shot'&&len0>.5){
   const cross=type==='pass'&&loft&&Math.abs(b.y-34)>16&&(p.team?105-b.x:b.x)>75;
   let sg=kickSigma(this,p,len0,loft,b,q,true);if(p.otNow)sg*=P.otp.sig;if(cross)sg*=1+.6*clamp(Math.hypot(p.vx,p.vy)/(p.vmax43??7.2),0,1);if(cross&&this.f48?.xcross&&p.crossing!=null)sg*=clamp(1-(p.crossing-P.attrBase)*P.xcross.k,P.xcross.min,P.xcross.max);
   const a=Math.atan2(q.y-b.y,q.x-b.x)+gauss(this)*sg,lenE=1+gauss(this)*sg*.8,len=Math.max(.5,len0*lenE);
   q={x:b.x+Math.cos(a)*len,y:b.y+Math.sin(a)*len};if(!loft)speed=speed*Math.sqrt(Math.max(.3,lenE));
   this.kickErr43={sg,dev:Math.hypot(q.x-b.x-Math.cos(Math.atan2(q.y-b.y,q.x-b.x))*len0,0)};}
  super.kick(p,q,speed,type,receiver,loft);
  if(type==='shot'){// keep the aimed height that the base kick drew, but reach it with drag
   const gd=Math.hypot((p.team===0?105:0)-b.x,34-b.y),hs=Math.hypot(b.vx,b.vy),tt=gd/Math.max(1,hs),h=b.vz*tt-G*tt*tt/2;b.vz=h<=0?0:vzForHeight(hs,gd,h,0);}
  else if(loft&&len0>.5){const L=Math.hypot(q.x-b.x,q.y-b.y),ll=loftLaunch(L,type==='clear'?35:28,type==='clear'?32:30),u=Math.hypot(b.vx,b.vy)||1;b.vx=b.vx/u*ll.hs;b.vy=b.vy/u*ll.hs;b.vz=ll.vz;b.z=.1;if(this.intent)this.intent.arrival=ll.T*1.2;}
 }
 step(){const pre=this.p.map(p=>[p.x,p.y]);super.step();
  for(let i=0;i<this.p.length;i++){const p=this.p[i],s=Math.hypot(p.vx,p.vy);p.dist43+=Math.hypot(p.x-pre[i][0],p.y-pre[i][1]);
   const sta=(p.stamina??75)/100,load=(.0055+.045*(s/8)**2)*(1.45-.65*sta);p.stam43=clamp(p.stam43-load*.05+(s<2?.0045*((p.recovery??75)/100)*.05*10/10:0),0,100);
   if(Math.round(this.t/.05)%20===0)apply43(p);}}
}
