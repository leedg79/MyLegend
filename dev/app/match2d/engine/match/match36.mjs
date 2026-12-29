import {Match35} from './match35.mjs';
import {DT} from '../physics/physics-engine.mjs';
import {acceleration} from '../physics/control-model.mjs';
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),cl=(x,a,b)=>Math.max(a,Math.min(b,x));
export class Match36 extends Match35{
 step(){
 if(!this.restart){super.step();return;}
 const r=this.restart;
 if(!r.layout)this.prepare(r);
 this.t+=DT;
 for(const p of this.p){
 const q=r.layout.get(p.id),dist=d(p,q),speed=this.v43?Math.min(p.id===r.taker?4.6:3.4,dist*1.2):Math.min(6,dist*3),vx=(q.x-p.x)/(dist||1)*speed,vy=(q.y-p.y)/(dist||1)*speed;
 const k=Math.min(1,acceleration(p)*DT/(Math.hypot(vx-p.vx,vy-p.vy)||1));
 p.vx+=(vx-p.vx)*k;p.vy+=(vy-p.vy)*k;p.x=cl(p.x+p.vx*DT,.5,104.5);p.y=cl(p.y+p.vy*DT,.5,67.5);
 }
 const taker=this.p.find(p=>p.id===r.taker),error=Math.max(...this.p.map(p=>d(p,r.layout.get(p.id))));
 if(this.t>=r.until&&(error<1.2||(this.v43&&this.t>r.until+6))&&d(taker,r)<.35){
 this.restart=null;this.planAt=0;this.receiveAt=0;this.intent=null;
 Object.assign(this.ball,{x:r.x,y:r.y,z:0,vz:0,vx:0,vy:0,spin:0,owner:taker.id,last:taker.id});
 this.log('restart',{by:taker.id,x:r.x,y:r.y,kind:r.kind,mode:r.mode,error});
 const mates=this.p.filter(p=>p.team===r.team&&p!==taker&&p.role!=='GK');
 const target=r.kind==='corner'?mates.sort((a,b)=>d(a,{x:r.x<52?9:96,y:34})-d(b,{x:r.x<52?9:96,y:34}))[0]:r.mode==='long'?mates.filter(p=>['ST','W','CM','AM'].includes(p.role)).sort((a,b)=>Math.abs(a.x-52.5)-Math.abs(b.x-52.5))[0]:mates.sort((a,b)=>d(a,r)-d(b,r))[0];
 if(target){const len=d(r,target);this.kick(taker,target,r.mode==='long'?Math.max(22,len/2.1):Math.sqrt(36+2*1.1*len),'pass',target,r.mode==='long'||r.kind==='corner');}
 this.next=this.t+.2;
 }
 if(Math.round(this.t/DT)%4===0)this.frames.push({t:this.t,b:[this.ball.x,this.ball.y,this.ball.owner,0],p:this.p.map(p=>[p.x,p.y])});
 }
 prepare(r){
 const pending=this.events.findLast(e=>e.type==='restartPending');
 if(r.kind!=='kickoff'&&pending){const end=pending.exitX<0||pending.exitX>105;r.kind=end?(r.team===(pending.exitX<0?0:1)?'goalKick':'corner'):'throw';}
 const own=this.p.filter(p=>p.team===r.team);
 const taker=(r.kind==='throw'?this.pickThrower?.(r,own):null)??(r.kind==='goalKick'?own.find(p=>p.role==='GK'):own.filter(p=>p.role!=='GK').sort((a,b)=>d(a,r)-d(b,r))[0]);
 r.taker=taker.id;r.mode=r.kind==='goalKick'?(this.random()<.5?'short':'long'):'normal';r.layout=new Map();
 // crnd: defending side at a corner = one ST/W stays up for the counter, FBs on near/far post, the rest mark around the box
 const cd=new Map();
 if(r.kind==='corner'&&this.f48?.crnd){const left=r.x<52,sg=Math.sign(r.y-34)||1,gx=d=>left?d:105-d;
  const air=q=>{const a=q.person?.attrs??{},hh=q.person?.height;return (a.heading??60)*.5+(a.jump??60)*.3+(a.strength??60)*.2+({CB:12,ST:6,DM:3,DLP:3}[q.role]??0)+(hh?(hh-180):0);};
  const def=this.p.filter(q=>q.team!==r.team&&q.role!=='GK');
  // 수비: 발 빠른 ST/W 한 명은 자기 진영 센터서클 앞에서 역습 대기, 풀백은 니어·파포스트, 큰 선수는 박스 안 마크, 작은 선수는 박스 바깥 세컨볼
  const spd=q=>q.vmaxBase43??7,att=def.filter(q=>q.role==='ST'||q.role==='W').sort((a,b)=>spd(b)-spd(a)),cnt=att[0];
  if(cnt)cd.set(cnt.id,{x:left?40:65,y:34+(cnt.home.y>=34?4:-4)});
  const fbs=def.filter(q=>q.role==='FB').sort((a,b)=>(b.home.y-34)*sg-(a.home.y-34)*sg);
  if(fbs[0])cd.set(fbs[0].id,{x:gx(1),y:34+sg*2.8});if(fbs[1])cd.set(fbs[1].id,{x:gx(1.5),y:34-sg*2.8});
  const rest=def.filter(q=>!cd.has(q.id)).sort((a,b)=>air(b)-air(a));
  const zs=[[6,sg*5],[6.5,-sg*3],[10,sg*1],[11,-sg*6],[13,sg*8],[18,sg*8],[18.5,-sg*7],[17.5,0],[20,sg*14],[20,-sg*13]];
  rest.forEach((q,i)=>{const z=zs[Math.min(i,zs.length-1)];cd.set(q.id,{x:gx(z[0]),y:34+z[1]});});
  // 공격: 큰 선수 4~5명은 박스 안 경합, 풀백은 하프라인 근처 역습 대비, 작은 선수는 박스 바깥 세컨볼, 수비형 미드필더는 아크와 센터서클 사이
  const ownF=this.p.filter(q=>q.team===r.team&&q.role!=='GK'&&q!==taker);
  const afb=ownF.filter(q=>q.role==='FB').sort((a,b)=>a.home.y-b.home.y);
  afb.forEach((q,i)=>cd.set(q.id,{x:left?50+i*3:55-i*3,y:afb.length>1?(i?34+14:34-14):34+(q.home.y>=34?13:-13)}));
  const ac=ownF.filter(q=>q.role!=='FB').sort((a,b)=>air(b)-air(a)),nb=Math.min(5,Math.max(3,ac.length-3));
  const bz=[[5.5,sg*3],[8,-sg*1],[11,sg*5],[9,-sg*8],[12,-sg*2]],ez=[[19,sg*7],[19,-sg*8],[30,0],[22,0],[25,sg*12]];
  const small=ac.slice(nb),dm=small.filter(q=>q.role==='DM'||q.role==='DLP')[0];
  ac.slice(0,nb).forEach((q,i)=>cd.set(q.id,{x:gx(bz[i][0]),y:34+bz[i][1]}));
  if(dm)cd.set(dm.id,{x:gx(30),y:34});
  let ei=0;const ez2=[ez[0],ez[1],ez[3],ez[4]];small.filter(q=>q!==dm).forEach(q=>{const z=ez2[ei++%4];cd.set(q.id,{x:gx(z[0]),y:34+z[1]});});}
 for(const p of this.p){
 const ownSide=p.team===r.team,h=p.team?105-p.home.x:p.home.x,dir=p.team?-1:1;
 let x=p.home.x,y=p.home.y;
 if(r.kind==='kickoff'){x=p.team?Math.max(53,p.home.x):Math.min(52,p.home.x);if(!ownSide&&Math.hypot(x-52.5,y-34)<9.15)x=p.team?62:43;}
 else if(r.kind==='goalKick'){
 let u=p.role==='GK'?5:cl(52.5+(h-41)*.65,25,77);
 if(r.mode==='short'&&ownSide){u=({GK:5.5,CB:12,FB:23,DLP:22,DM:24,CM:36,AM:43,W:52,ST:58})[p.role]??36;if(p.role==='CB')y=34+Math.sign(y-34)*13;}
 if(r.mode==='short'&&!ownSide&&p.role!=='GK')u=cl(52.5+(h-41)*.65+12,25,88);
 x=p.team?105-u:u;
 if(!ownSide&&(r.team?105-x:x)<16.5&&Math.abs(y-34)<20.16)x=r.team?88:17;
 }else if(r.kind==='corner'){
 if(cd.has(p.id)){x=cd.get(p.id).x;y=cd.get(p.id).y;}else if(p.role!=='GK'&&['CB','ST','CM','AM','W'].includes(p.role)){x=r.x<52?9+(h%4):96-(h%4);y=34+(p.home.y-34)*.45+(ownSide?2:-2);}
 }else {if(p.role!=='GK'){x=cl(p.home.x+(r.x-52.5)*.35,3,102);y=cl(p.home.y+(r.y-34)*.25,2,66);}}
 if(p===taker){x=r.x;y=r.y;}
 else if(!ownSide){const min=r.kind==='kickoff'||r.kind==='corner'?9.15:r.kind==='throw'?2:0;const dd=Math.hypot(x-r.x,y-r.y);if(dd<min){x=cl(r.x+(x-r.x)/(dd||1)*(min+.2),.5,104.5);y=cl(r.y+(y-r.y)/(dd||1)*(min+.2),.5,67.5);}}
 const q={x,y,task:'restart'};r.layout.set(p.id,q);p.target=q;p.air=null;p.slideState=null;p.footAction=null;p.offPlan=null;p.observation=null;p.seenBall=null;p.recoverUntil=0;p.holdTime=0;
 }
 this.intent=null;this.log('restartLayout',{kind:r.kind,mode:r.mode,taker:r.taker,targets:[...r.layout]});
 }
}
