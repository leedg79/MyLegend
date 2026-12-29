import {Match36} from './match36.mjs';
import {Tactical37} from '../tactics/tactical37.mjs';
import {DT} from '../physics/physics-engine.mjs';
import {acceleration} from '../physics/control-model.mjs';
import {d,point,eta,option,predict} from '../core/common35.mjs';
export class Match37 extends Match36{
 step(){
 const r=this.restart;
 if(!r)return super.step();
 if(!r.layout){
 super.prepare(r);
 if(r.kind==='throw'){
 this.events.pop(); // replace static layout event with dynamic restart event
 r.origins=new Map(this.p.map(p=>[p.id,{x:p.x,y:p.y}]));
 r.start=this.t;r.planAt=0;
 const mates=this.p.filter(p=>p.team===r.team&&p.id!==r.taker&&p.role!=='GK').sort((a,b)=>d(a,r)-d(b,r));
 if(mates[0]&&d(mates[0],r)>18)r.origins.set(mates[0].id,point(r.x+(r.team?-1:1)*5,r.y+(r.y<34?8:-8)));
 for(const p of this.p)p.target={x:p.x,y:p.y};
 this.log('throwDynamic',{taker:r.taker});
 }}
 if(r.kind!=='throw')return super.step();
 const taker=this.p.find(p=>p.id===r.taker);
 this.t+=DT;
 if(this.t>=r.planAt){
 this.planAt=0;new Tactical37().plan(this,r);this.afterThrowPlan?.(r);r.planAt=this.t+.5;
 }
 taker.target={x:r.x,y:r.y};
 for(const p of this.p){
 let q=p.target;
 if(p.team!==r.team&&d(q,r)<2.3){let a=Math.atan2(q.y-r.y,q.x-r.x);q=point(r.x+2.4*Math.cos(a),r.y+(r.y<34?1:-1)*Math.max(.5,Math.abs(2.4*Math.sin(a))));}
 const len=d(p,q),speed=Math.min(7.2,q.speedCap??7.2,len*3),vx=(q.x-p.x)/(len||1)*speed,vy=(q.y-p.y)/(len||1)*speed,k=Math.min(1,acceleration(p)*DT/(Math.hypot(vx-p.vx,vy-p.vy)||1));
 p.vx+=(vx-p.vx)*k;p.vy+=(vy-p.vy)*k;
 p.x=Math.max(.5,Math.min(104.5,p.x+p.vx*DT));p.y=Math.max(.5,Math.min(67.5,p.y+p.vy*DT));
 }
 const es=this.p.filter(p=>p.team!==r.team),legal=es.every(p=>d(p,r)>=2);
 if(legal&&d(taker,r)<.35&&this.t>=r.until-5){
 let best=null;
 for(const p of this.p.filter(p=>p.team===r.team&&p!==taker&&p.role!=='GK')){
 for(const h of [0,.5,1]){
 const q=predict(p,h),len=d(r,q);if(len<3||len>25||eta(p,q,.5)>len/12+.2)continue;
 const v=option(r,q,r.team,es);if(!best||v>best.v)best={p,q,v};
 }}
 if(best&&(best.v>.004||this.t>=r.until)){
 this.restart=null;this.planAt=0;this.receiveAt=0;this.intent=null;
 Object.assign(this.ball,{x:r.x,y:r.y,z:0,vz:0,vx:0,vy:0,spin:0,owner:taker.id,last:taker.id});
 this.log('restart',{by:taker.id,kind:'throw',x:r.x,y:r.y,clearance:Math.min(...es.map(p=>d(p,r))),value:best.v});
 this.kick(taker,best.q,Math.sqrt(49+2*1.1*d(r,best.q)),'pass',best.p,false);
 this.next=this.t+.2;
 }}
 if(Math.round(this.t/DT)%4===0)this.frames.push({t:this.t,b:[this.ball.x,this.ball.y,this.ball.owner,0],p:this.p.map(p=>[p.x,p.y])});
 }
}
