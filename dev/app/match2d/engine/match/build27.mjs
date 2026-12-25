import {plan} from '../tactics/offball32.mjs';
import {tacticalCandidates} from '../tactics/threat-map.mjs';
import {RoleMatch} from '../tactics/role-match.mjs';
import {evaluate} from '../decision/decision-engine.mjs';
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),cl=(v,a,b)=>Math.max(a,Math.min(b,v)),ang=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x),diff=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
export class BuildMatch extends RoleMatch {
 constructor(...a){super(...a);this.supportAudit=[];}
 planBuild(team,source,receiver){plan(this,team,source,receiver);const g=this.p.find(p=>p.team===team&&p.role==='GK');if(g&&g!==receiver&&g!==this.owner){const bx=team?105-source.x:source.x;g.target={x:team?105-cl(bx-12,3,13):cl(bx-12,3,13),y:cl(source.y*.25+25.5,24,44),task:'recycle',speedCap:5};}}
 shape(){const old=this.planAt;super.shape();if(old===this.planAt)return;const o=this.owner, r=!o&&this.intent?.type==='pass'?this.p.find(p=>p.id===this.intent.receiver):null;const h=o??r;if(!h)return;const q=r?this.intent.q:h;this.planBuild(h.team,q,h);}
 prepareRestart(){super.prepareRestart();if(this.restart.kind==='goalKick'&&!this.restart.buildReady){this.restart.buildReady=true;const g=this.p.find(p=>p.id===this.restart.taker);this.planBuild(this.restart.team,this.restart,g);}}
 decide(p){const actions=evaluate(p,this.ball,this.p,this.tactics[p.team]);const dir=p.team?-1:1;const face=p.face??(p.team?Math.PI:0);for(const a of actions){if(a.type!=='pass')continue;const r=d(p,a.q),turn=diff(face,ang(p,a.q));const range=15+((p.vision??75)-75)*.16;const next=this.p.filter(z=>z.team===p.team&&z!==p&&z!==a.r&&d(z,a.q)<15&&d(z,a.q)>4);a.value+=.014*Math.min(2,next.length)+.012*(r<=range)-.012*Math.max(0,turn-Math.PI/3)-.001*Math.max(0,r-range);if(p.role==='GK'&&r>22)a.value-=.08;}
 const best=actions.sort((a,b)=>b.value-a.value)[0];if(!best)return;if(best.type==='carry'||best.type==='hold'){p.target=best.q;this.next=this.t+best.duration;p.carryTime=(p.carryTime??0)+best.duration;}else{p.face=ang(p,best.q);if(best.r){best.r.face=dir===1?0:Math.PI;}this.kick(p,best.q,best.speed,best.type,best.r,best.loft);this.planAt=0;}return best;}
}
