import {sk} from '../core/attr.mjs';
import {reception} from '../physics/control-model.mjs';
import {advance} from '../physics/physics.mjs';
import {preference} from './pass-policy.mjs';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const sigmoid=x=>1/(1+Math.exp(-x));
const point=(x,y)=>({x:clamp(x,1,104),y:clamp(y,1,67)});
const attr=(p,k)=>clamp((p[k]??75)/100);
export const DT=.05,L=105,W=68;
// All utilities in estimated net goal-equivalent units; no outcome rolls.
export function shotValue(p,gd,angle,margin,keeperOffset,pressure){
 const blend=clamp((gd-12)/15),skill=clamp(sk(p,'shoot')/100)*(1-blend)+attr(p,'longShots')*blend;
 return .65*Math.exp(-gd/11)*clamp(angle/0.65)*(.35+.85*skill)*sigmoid((margin+.12)*5)*(.35+.65*clamp(keeperOffset/4))*sigmoid((pressure-.15)*5);
}
function goal(p){return {x:p.team===0?105:0,y:34}}
function angle(q,g){return Math.abs(Math.atan2(37.66-q.y,Math.max(.1,Math.abs(g.x-q.x)))-Math.atan2(30.34-q.y,Math.max(.1,Math.abs(g.x-q.x))))}
function eta(p,q,reach=0){let dx=q.x-p.x,dy=q.y-p.y,len=Math.hypot(dx,dy),s=Math.max(0,len-reach);if(!s)return 0;let v=clamp(((p.vx??0)*dx+(p.vy??0)*dy)/len,-7.2,7.2),a=4+3*(p.agility??75)/75,t=(7.2-v)/a,z=v*t+a*t*t/2;return s<z?(-v+Math.sqrt(v*v+2*a*s))/a:t+(s-z)/7.2}
function predict(p,t){return {...p,...point(p.x+(p.vx??0)*t,p.y+(p.vy??0)*t)}}
function pressure(es,q){return Math.min(4,...es.map(e=>eta(e,q,.9)))}
function baseValue(p,q,es){let g=goal(p),gd=d(q,g),pr=pressure(es,q);return .018+.16*Math.exp(-gd/19)*(.25+.75*clamp(angle(q,g)/.55))*(.55+.45*sigmoid((pr-.3)*3));}
function stateValue(p,q,es,mates=[]){
 const g=goal(p),gd=d(q,g),pr=pressure(es,q),keeper=es.find(e=>e.role==='GK');
 const m=lane(es.filter(e=>e!==keeper),q,g,23);
 const shot=shotValue(p,gd,angle(q,g),m,keeper?Math.hypot(g.x-keeper.x,g.y-keeper.y):5,pr);
 let outlet=0;for(const r of mates){if(r.id===p.id||d(q,r)<2||d(q,r)>28)continue;const margin=lane(es,q,r,Math.max(8,d(q,r)/1.1));outlet=Math.max(outlet,baseValue(r,r,es)*sigmoid(margin*4));}
 return Math.max(baseValue(p,q,es)*.65,shot*.82,outlet*.72);
}
function loss(p,q){return .025+.15*Math.exp(-d(q,{x:105-goal(p).x,y:34})/20)}
function lane(es,a,b,speed,friction=0){let len=d(a,b),m=4;for(let i=1;i<=8;i++){let f=i/8,q={x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f},s=len*f,t=friction?(speed-Math.sqrt(Math.max(0,speed*speed-2*friction*s)))/friction:s/speed;for(const e of es)m=Math.min(m,eta(e,q,.85)-t)}return m}
export function evaluate(p,ball,players,tactics={},lookahead=true){
 const g=goal(p),dir=p.team===0?1:-1,es=players.filter(e=>e.team!==p.team),mates=players.filter(e=>e.team===p.team&&e.id!==p.id),pr=pressure(es,p),gd=d(p,g),actions=[];
 const add=(a,success,reward,cost)=>actions.push({...a,success,reward,value:success*reward-(1-success)*loss(p,a.q??p)-cost});
 const keeper=es.find(e=>e.role==='GK');
 if(p.role!=='GK')for(const y of [31,32.5,34,35.5,37]){let q={x:g.x,y},m=lane(es.filter(e=>e!==keeper),ball,q,23),offset=keeper?Math.hypot(y-keeper.y,g.x-keeper.x):5,prob=shotValue(p,gd,angle(p,g),m,offset,pr);actions.push({type:'shot',q,speed:23,success:prob,reward:1,value:prob-(1-prob)*.025-.003});}
 for(const r of mates){
 if((r.x-52.5)*dir>0.01&&(r.x-ball.x)*dir>0.01&&es.filter(e=>(e.x-r.x)*dir>=-0.01).length<2)continue;
 if(p.role==='GK'&&(r.x-p.x)*dir<2)continue;
 const seen=attr(p,'vision'),judgment=attr(p,'judgment');
 const horizon=.8+2.4*seen;
 const candidates=[point(r.x,r.y)];
 for(const t of [.5,1.2,horizon]){const z=predict(r,t);candidates.push(point(z.x,z.y));candidates.push(point(z.x+dir*Math.min(8,2+t*2),z.y));}
 for(const q of candidates){let len=d(ball,q);if(len<2||len>65)continue;
 const receive=eta({...r,agility:75},q,.5),ux=(q.x-ball.x)/len,uy=(q.y-ball.y)/len;
 const forward=dir*(q.x-p.x),wide=Math.abs(q.y-p.y)/68;
 for(const arrival of [5,9,13]){const speed=Math.sqrt(arrival*arrival+2*1.1*len);if(speed>26)continue;
 const travel=(speed-arrival)/1.1;if(receive>travel+.35)continue;
 const margin=lane(es,ball,q,speed,1.1),rel=Math.hypot(ux*arrival-(r.vx??0),uy*arrival-(r.vy??0));
 const success=sigmoid((margin+.25)*5)*sigmoid((travel+.25-receive)*7)*(.94+.05*attr(p,'skill'))*reception({...r,skill:75,sk:undefined,disturbance:0},.5,rel,(ux*(r.vx??0)+uy*(r.vy??0))/(Math.hypot(r.vx??0,r.vy??0)||1));
 const future=es.map(e=>predict(e,Math.min(travel,1.5))),futureMates=mates.filter(e=>e.id!==r.id).concat(p).map(e=>predict(e,Math.min(travel,1.5)));
 const reward=stateValue(r,q,future,futureMates)+.00065*forward+.012*wide+.004*(attr(r,'judgment')-.5)+preference(p,r,len,forward,wide);
 const routeLoss=Math.max(loss(p,ball),loss(p,q));
 actions.push({type:'pass',q,r,speed,loft:false,success,reward,travel,margin,arrival,value:success*reward-(1-success)*routeLoss-.002-travel*.0015});
 }
 if(len>=25){
 const speed=Math.min(26,Math.max(15,len/2.4));let z={x:ball.x,y:ball.y,z:0,vx:ux*speed,vy:uy*speed,vz:Math.min(9,len/speed*9.81/2),spin:2},margin=4,best=null;
 for(let t=.05;t<=5;t+=.05){advance(z);if(z.x<0||z.x>105||z.y<0||z.y>68)break;if(z.z<=1.8){for(const e of es)margin=Math.min(margin,eta(e,z,.85)-t);if(d(z,q)<2&&z.z<.45&&(!best||d(z,q)<best.err))best={t,err:d(z,q),margin,speed:Math.hypot(z.vx,z.vy)};}if(d(ball,z)>len+3)break;}
 if(best&&receive<=best.t+.3){const success=.82*sigmoid((best.margin+.25)*5)*sigmoid((best.t+.25-receive)*6)*Math.exp(-.05*Math.max(0,best.speed-10));const reward=stateValue(r,q,es.map(e=>predict(e,Math.min(best.t,1.5))),mates)+.00065*forward+.012*wide+preference(p,r,len,forward,wide);actions.push({type:'pass',q,r,speed,loft:true,success,reward,travel:best.t,margin:best.margin,arrival:best.speed,value:success*reward-(1-success)*Math.max(loss(p,ball),loss(p,q))-.004-best.t*.0015});}
 }

 }}
 if(p.role!=='GK')for(const length of [2,4,6])for(const a of [0,.55,-.55,1.2,-1.2,2.5,-2.5]){let q=point(p.x+dir*Math.cos(a)*length,p.y+Math.sin(a)*length);if(d(p,q)<length*.7)continue;let time=Math.max(.6,d(p,q)/3.2),margin=4;for(let i=1;i<=4;i++){let f=i/4,z={x:p.x+(q.x-p.x)*f,y:p.y+(q.y-p.y)*f};margin=Math.min(margin,pressure(es,z)-time*f)}let success=sigmoid((margin+.25)*4)*(.75+.24*attr(p,'dribbling'));add({type:'carry',q,duration:time},success,stateValue(p,q,es.map(e=>predict(e,time)),mates),.004+time*.002+.003*Math.max(0,1-dir*(q.x-p.x)/length)+(p.carryTime??0)*.002);}
 if(pr<.35){let r=mates.sort((a,b)=>dir*(b.x-a.x))[0];if(r)add({type:'pass',q:point(r.x,r.y),r,speed:23,loft:true,clearance:true},.35,.025,.005);}
 if(lookahead){
 const tempo=clamp((tactics.tempo??50)/100), cost=.001+.007*tempo;
 const options=[{type:'hold',q:point(p.x,p.y),duration:.6,success:1},...actions.filter(a=>a.type==='carry'&&a.success>.45).sort((a,b)=>b.value-a.value).slice(0,2)];
 for(const a of options){const t=a.duration,pp={...p,...a.q,vx:0,vy:0};
 const future=players.map(e=>{if(e.id===p.id)return pp;const z=predict(e,t);if(e.target&&Number.isFinite(e.target.x)){const len=d(e,e.target),f=Math.min(1,t*4/Math.max(.01,len));return {...z,x:e.x+(e.target.x-e.x)*f,y:e.y+(e.target.y-e.y)*f};}return z;});
 const next=evaluate(pp,pp,future,tactics,false).find(z=>z.type==='pass');if(!next)continue;
 const safe=Math.min(a.success,sigmoid((pr-t-.15)*5));const v=safe*next.value-(1-safe)*loss(p,a.q)-cost*t-.002*(p.holdTime??0);
 if(a.type==='hold')actions.push({...a,success:safe,value:v,preparation:true,futureSuccess:next.success});else if(v>a.value){a.value=v;a.preparation=true;a.futureSuccess=next.success;}
 }}
 return actions.sort((a,b)=>b.value-a.value);
}
export class DecisionEngine {
 decide(p){const actions=evaluate(p,this.ball,this.p,this.tactics[p.team]),best=actions[0];if(!best)return; if(this.decisionAudit)this.decisionAudit.push({t:this.t,team:p.team,id:p.id,x:p.x,y:p.y,gd:d(p,goal(p)),chosen:best.type,preparation:best.preparation??false,futureSuccess:best.futureSuccess,success:best.success,to:best.r?.id,q:best.q,speed:best.speed,margin:best.margin,arrival:best.arrival,values:Object.fromEntries(['shot','pass','carry','hold'].map(k=>[k,actions.find(a=>a.type===k)?.value??null]))});p.carryTime=best.type==='carry'?(p.carryTime??0)+best.duration:0;p.holdTime=best.type==='hold'?(p.holdTime??0)+best.duration:0;if(best.type==='carry'||best.type==='hold'){p.target=best.q;this.next=this.t+best.duration;}else this.kick(p,best.q,best.speed,best.type,best.r,best.loft);return best;}
}
