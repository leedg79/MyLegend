export const G=9.81, DT=.05;
import {MU_ROLL,kDrag} from '../core/kin43.mjs';
export function advance(b,dt=DT){if(b.m43)return advance43(b,dt);let air=b.z>0||b.vz>0,s=Math.hypot(b.vx,b.vy),drag=air?.18:1.1,angle=air?(b.spin??0)*.012*dt:0,k=Math.max(0,s-drag*dt)/(s||1),vx=b.vx,vy=b.vy;b.x+=vx*dt;b.y+=vy*dt;b.vx=(vx*Math.cos(angle)-vy*Math.sin(angle))*k;b.vy=(vx*Math.sin(angle)+vy*Math.cos(angle))*k;if(air){b.z+=b.vz*dt-G*dt*dt/2;b.vz-=G*dt;if(b.z<=0){b.z=0;b.vz=Math.abs(b.vz)>2?-b.vz*.35:0;}}return b;}
export function predict(b,t){let q={...b};while(t>1e-8){let dt=Math.min(t,DT);advance(q,dt);t-=dt;}return q;}
export function approach(p,q,time,reach=.5,rivalTime=Infinity){let d=Math.hypot(q.x-p.x,q.y-p.y);const vm=p.vmax43??7.2;let a=p.a043??(4+3*p.agility/75),base=Math.min(vm,Math.sqrt(2*a*Math.max(0,d-reach*.3)));if(!Number.isFinite(rivalTime))return base;let deadline=Math.max(DT,Math.min(time,rivalTime)),required=Math.max(0,d-reach)/deadline;return Math.min(vm,Math.max(base,required));}

// Stationary contact surface: normal restitution, tangential retention.
export function collideSurface(b,nx,ny,e=.25,mu=.85){const n=Math.hypot(nx,ny);if(!n)throw Error('zero normal');nx/=n;ny/=n;const vn=b.vx*nx+b.vy*ny;if(vn>=0)return false;const tx=b.vx-vn*nx,ty=b.vy-vn*ny;b.vx=mu*tx-e*vn*nx;b.vy=mu*ty-e*vn*ny;return true;}

// Moving contact surface, prescribed foot velocity; dissipative in foot frame.
export function collideMoving(b,nx,ny,fx,fy,e=.25,mu=.85){let q={vx:b.vx-fx,vy:b.vy-fy};if(!collideSurface(q,nx,ny,e,mu))return false;b.vx=q.vx+fx;b.vy=q.vy+fy;return true;}
// Compliant foot: blend rigid impact with body-frame cushioning, without
// adding energy relative to the actual contact surface.
export function controlledCollision(b,nx,ny,fx,fy,p,slide){
 const incoming={...b};if(!collideMoving(b,nx,ny,fx,fy,slide?.25:.08,slide?.85:.45))return false;
 if(!slide){const k=.65;let x=b.vx*(1-k)+p.vx*k,y=b.vy*(1-k)+p.vy*k;
 // Do not pull the ball through the contact surface in its moving frame.
 const vn=(x-fx)*nx+(y-fy)*ny;if(vn<0){x-=vn*nx;y-=vn*ny;}
 if(Math.hypot(x-fx,y-fy)<=Math.hypot(incoming.vx-fx,incoming.vy-fy)+1e-9){b.vx=x;b.vy=y;}}
 return true;
}

// v43 ball: quadratic aerodynamic drag (drag crisis) in the air and on the ground, rolling resistance on the ground,
// bounce with vertical restitution 0.6 and 12% horizontal loss (FIFA turf rebound 0.6-1.0 m from 2 m)
function advance43(b,dt=DT){const air=b.z>0||b.vz>0,s3=Math.hypot(b.vx,b.vy,air?b.vz:0),k=kDrag(s3);
 const angle=air?(b.spin??0)*.012*dt:0;let vx=b.vx,vy=b.vy;b.x+=vx*dt;b.y+=vy*dt;
 if(air){const f=Math.max(0,1-k*s3*dt);vx*=f;vy*=f;b.z+=b.vz*dt-G*dt*dt/2;b.vz=b.vz*Math.max(0,1-k*s3*dt)-G*dt;
  if(b.z<=0){b.z=0;if(Math.abs(b.vz)>1.5){b.vz=-b.vz*.6;vx*=.88;vy*=.88;}else b.vz=0;}}
 else{const s=Math.hypot(vx,vy),dec=(MU_ROLL+k*s*s)*dt,f=s>0?Math.max(0,s-dec)/s:0;vx*=f;vy*=f;}
 b.vx=vx*Math.cos(angle)-vy*Math.sin(angle);b.vy=vx*Math.sin(angle)+vy*Math.cos(angle);return b;}
