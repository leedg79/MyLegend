import {Match37} from './match37.mjs';
import {local} from '../core/common35.mjs';
export class Match39 extends Match37{
 kick(p,q,speed,type,receiver,loft=false){
 const last=this.events.at(-1),exempt=last?.type==='restart'&&['throw','corner','goalKick'].includes(last.kind);
 const line=Math.max(52.5,local(this.ball,p.team).x,this.p.filter(e=>e.team!==p.team).map(e=>local(e,p.team).x).sort((a,b)=>b-a)[1]??105);
 this.offside=exempt?null:{team:p.team,ids:new Set(this.p.filter(e=>e.team===p.team&&e!==p&&local(e,p.team).x>line+.001).map(e=>e.id))};
 super.kick(p,q,speed,type,receiver,loft);
 }
 contact(old){
 const n=this.events.length;super.contact(old);
 const ev=this.events.slice(n).find(e=>['control','badTouch','deflect','header'].includes(e.type));
 if(!ev||!this.offside)return;
 const p=this.p.find(p=>p.id===ev.by);if(!p)return;
 if(this.offside.ids.has(p.id)){
 const x=p.x,y=p.y,team=1-p.team;this.log('offside',{by:p.id,x,y});
 Object.assign(this.ball,{x,y,z:0,vx:0,vy:0,vz:0,owner:null});this.intent=null;this.offside=null;
 this.restart={kind:'freeKick',team,x,y,until:this.t+5};return;
 }
 if(p.team===this.offside.team||ev.type==='control')this.offside=null;
 }
 prepare(r){if(r.kind!=='freeKick')return super.prepare(r);
 const own=this.p.filter(p=>p.team===r.team).sort((a,b)=>Math.hypot(a.x-r.x,a.y-r.y)-Math.hypot(b.x-r.x,b.y-r.y));
 r.taker=own[0].id;r.mode='normal';r.layout=new Map();
 for(const p of this.p){let x=p.x,y=p.y;if(p.id===r.taker){x=r.x;y=r.y;}else if(p.team!==r.team&&Math.hypot(x-r.x,y-r.y)<9.15){let a=Math.atan2(y-r.y,x-r.x);x=Math.max(.5,Math.min(104.5,r.x+10*Math.cos(a)));y=Math.max(.5,Math.min(67.5,r.y+10*Math.sin(a)));}let q={x,y,task:'restart'};r.layout.set(p.id,q);p.target=q;p.air=null;p.slideState=null;p.footAction=null;p.recoverUntil=0;}
 this.log('restartLayout',{kind:r.kind,taker:r.taker});
 }
 step(){if(this.restart)this.offside=null;super.step();}
}
