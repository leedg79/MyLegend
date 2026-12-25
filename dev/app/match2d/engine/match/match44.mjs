// Match44: Match43 + player inertia (separate braking / lateral limits) and a direction-dependent touch range
import {Match43} from './match43.mjs';
import {P} from '../config.mjs';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const BRAKE44=.8,LAT44=1.15; // x a043 (a043 ~ 9.5 m/s2): braking ~7.6, lateral/total ~10.9
export class Match44 extends Match43{
 constructor(...a){super(...a);this.v44=true;}
 // acceleration vector toward the desired velocity change (dx,dy); limit depends on the direction of the change
 // relative to current motion: speeding up (falls with speed) < braking < sideways
 accel44(p,dx,dy){const dm=Math.hypot(dx,dy);if(dm<1e-9)return [0,0];const v=Math.hypot(p.vx,p.vy),a0=p.a043*(this.f48?.defr&&this.possessionTeam!=null&&p.team!==this.possessionTeam?P.defr.acc:1)*(this.f48?.snap?P.snap.k:1),nx=dx/dm,ny=dy/dm;
  const ex=v>.5?p.vx/v:nx,ey=v>.5?p.vy/v:ny,c=nx*ex+ny*ey,s=Math.abs(-nx*ey+ny*ex);
  const lon=c>=0?a0*Math.max(.2,1-v/p.vmax43):a0*BRAKE44,lat=a0*LAT44;
  const A=1/Math.sqrt((c/lon)**2+(s/lat)**2),step=Math.min(dm/.05,A);return [nx*step,ny*step];}
 // radius of the touch range toward (q) relative to the body: front (grows with speed) > side 1.3 > back 0.95
 range44(p,qx,qy){const dx=qx-p.x,dy=qy-p.y,dl=Math.hypot(dx,dy);const sp=Math.hypot(p.vx,p.vy);const f=p.face??(sp>.5?Math.atan2(p.vy,p.vx):null);if(f==null||dl<1e-6)return 1.15;
  const cs=(dx*Math.cos(f)+dy*Math.sin(f))/dl,front=1.25+.35*clamp(sp/4,0,1),side=1.3,back=.95;
  return cs>=0?side+(front-side)*cs:side+(back-side)*(-cs);}
 reachScale44(p,q){return 1.15/this.range44(p,q.x,q.y);}
 footLimit44(p,q){return this.range44(p,q.x,q.y)*(1/1.15);}
}
