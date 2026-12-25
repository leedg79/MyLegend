import {PhysicsEngine} from '../physics/physics-engine.mjs';
import {ProgressMatch} from './build28.mjs';
export class Match35 extends PhysicsEngine{
 constructor(...a){super(...a);this.audit35=[];this.tacticalEngine={shape:()=>{}};this.decisionEngine={decide:()=>{}};this.footMode=true;this.purposeContact=true;this.duelMode='planned';this.movingTackle=true;this.overlapRecovery=true;}
 step(){if(this.restart&&this.t+.05>=this.restart.until&&this.restart.kind==='kickoff'){for(const p of this.p){p.x=p.team?Math.max(53,p.home.x):Math.min(52,p.home.x);p.y=p.home.y;p.vx=p.vy=0;p.target={x:p.x,y:p.y};}this.planAt=0;}super.step();}
 updateReceiver(){if(this.t<(this.receiveAt??0))return;this.receiveAt=this.t+.15;ProgressMatch.prototype.updateReceiver.call(this);}
}
