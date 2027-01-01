// Match44: Match43 + player inertia (separate braking / lateral limits) and a direction-dependent touch range
import {Match43} from './match43.mjs';
import {P} from '../config.mjs';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const BRAKE44=.8,LAT44=1.15; // x a043 (a043 ~ 9.5 m/s2): braking ~7.6, lateral/total ~10.9
export class Match44 extends Match43{
 constructor(...a){super(...a);this.v44=true;}
 // acceleration vector toward the desired velocity change (dx,dy); limit depends on the direction of the change
 // relative to current motion: speeding up (falls with speed) < braking < sideways
 // grip: a defender running alongside an attacker (both chasing, same direction, within body contact) cancels part of the attacker's drive: attacker acceleration x (S_att - S_def)/S_att, negative = braking; a stronger defender only slows to the attacker's speed (controls him), never out-runs him
 grip(p){const G=P.grip,b=this.ball,lt=this.p.find(e=>e.id===b.last),att=this.possessionTeam??lt?.team;if(att==null||p.team!==att||p.role==='GK')return null;const v=Math.hypot(p.vx,p.vy);if(v<G.vmin)return null;let best=null,bd=G.range;
  for(const e of this.p){if(e.team===p.team||e.role==='GK'||e.air||e.slideState)continue;const dd=Math.hypot(e.x-p.x,e.y-p.y);if(dd>bd)continue;const ve=Math.hypot(e.vx,e.vy);if(ve<G.vmin)continue;if((p.vx*e.vx+p.vy*e.vy)/(v*ve)<G.align)continue;bd=dd;best=e;}
  if(!best)return null;const sa=p.strength??75,sd=best.strength??75;return {e:best,mult:Math.max(G.floor,(sa-sd)/Math.max(sa,1)),ve:Math.hypot(best.vx,best.vy)};}
 accel44(p,dx,dy){const dm=Math.hypot(dx,dy);if(dm<1e-9)return [0,0];const v=Math.hypot(p.vx,p.vy),a0=p.a043*(this.f48?.defr&&this.possessionTeam!=null&&p.team!==this.possessionTeam?P.defr.acc:1)*(this.f48?.snap?P.snap.k:1),nx=dx/dm,ny=dy/dm;
  const ex=v>.5?p.vx/v:nx,ey=v>.5?p.vy/v:ny,c=nx*ex+ny*ey,s=Math.abs(-nx*ey+ny*ex);
  const lon=c>=0?a0*Math.max(.2,1-v/p.vmax43):a0*BRAKE44,lat=a0*LAT44;
  let A=1/Math.sqrt((c/lon)**2+(s/lat)**2),step=Math.min(dm/.05,A);
  if(this.f48?.grip){const Gp=P.grip;const gr=this.grip(p);if(gr){this.gripN=(this.gripN??0)+1;if(gr.mult>=0)step*=gr.mult;else{const br=Math.min(v/.05,a0*-gr.mult);return [-ex*br,-ey*br];}}
   else{const lt=this.p.find(z=>z.id===this.ball.last),att=this.possessionTeam??lt?.team;if(att!=null&&p.team!==att&&p.role!=='GK'&&v>Gp.vmin){let ba=null,bd=Gp.range;for(const e of this.p){if(e.team!==att||e.role==='GK')continue;const dd=Math.hypot(e.x-p.x,e.y-p.y);if(dd>bd)continue;const ve=Math.hypot(e.vx,e.vy);if(ve<Gp.vmin||(p.vx*e.vx+p.vy*e.vy)/(v*ve)<Gp.align)continue;bd=dd;ba=e;}
    if(ba&&(p.strength??75)>(ba.strength??75)){const ve=Math.hypot(ba.vx,ba.vy),cap=(ve+Gp.tol-v)/.05;if(cap<step){step=Math.max(cap,-a0*BRAKE44);if(step<0){const br=-step;return [-ex*br,-ey*br];}}}}}}
  return [nx*step,ny*step];}
 // radius of the touch range toward (q) relative to the body: front (grows with speed) > side 1.3 > back 0.95
 range44(p,qx,qy){const dx=qx-p.x,dy=qy-p.y,dl=Math.hypot(dx,dy);const sp=Math.hypot(p.vx,p.vy);const f=p.face??(sp>.5?Math.atan2(p.vy,p.vx):null);if(f==null||dl<1e-6)return 1.15;
  const cs=(dx*Math.cos(f)+dy*Math.sin(f))/dl,front=1.25+.35*clamp(sp/4,0,1),side=1.3,back=.95;
  return cs>=0?side+(front-side)*cs:side+(back-side)*(-cs);}
 reachScale44(p,q){return 1.15/this.range44(p,q.x,q.y);}
 footLimit44(p,q){return this.range44(p,q.x,q.y)*(1/1.15);}
}
