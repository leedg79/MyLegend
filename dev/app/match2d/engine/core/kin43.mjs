// v43 kinematics and ball model (shared by physics and prediction code)
// Player: v(t) = vmax - (vmax - v0) e^(-t/tau)  (exponential sprint model)
export function etaExp(v0,l,vm,tau){if(l<=0)return 0;let extra=0;if(v0<0){const a0=vm/tau;extra=-v0/a0;l+=v0*v0/(2*a0);v0=0;}v0=Math.min(v0,vm);
 let t=l/vm+tau;for(let i=0;i<6;i++){const e=Math.exp(-t/tau),f=vm*t-(vm-v0)*tau*(1-e)-l,fp=vm-(vm-v0)*e;if(fp<=1e-9)break;const nt=t-f/fp;if(Math.abs(nt-t)<1e-4){t=nt;break;}t=Math.max(0,nt);}return t+extra;}
// Ball: aerodynamic drag with drag crisis (Cd ~0.45 subcritical -> ~0.22 supercritical), ball 0.43 kg, r 0.11 m, air 1.2 kg/m3
export const MU_ROLL=1.1,G=9.81;
export const cd=v=>v<=10?.45:v>=16?.20:.45-(v-10)/6*.25;
export const kDrag=v=>.5*1.2*Math.PI*.11*.11*cd(v)/.43;
// ground pass: initial speed needed to arrive at distance len with speed vEnd, and the travel time
export function groundPlan(len,vEnd){let v=Math.max(.3,vEnd),t=0;const n=Math.max(4,Math.ceil(len/.5)),ds=len/n;for(let i=0;i<n;i++){const a=MU_ROLL+kDrag(v)*v*v,v2=v+a/v*ds;t+=ds/((v+v2)/2);v=v2;}return {v0:v,t};}
// ground pass: arrival time for a given initial speed (Infinity if it stops short)
export function groundTime(len,v0){let v=v0,t=0;const n=Math.max(4,Math.ceil(len/.5)),ds=len/n;for(let i=0;i<n;i++){const a=MU_ROLL+kDrag(v)*v*v,v2sq=v*v-2*a*ds;if(v2sq<=.01)return Infinity;const v2=Math.sqrt(v2sq);t+=ds/((v+v2)/2);v=v2;}return t;}
export function groundV0ForTime(len,T){let lo=.5,hi=35;if(groundTime(len,hi)>T)return hi;for(let i=0;i<30;i++){const m=(lo+hi)/2;if(groundTime(len,m)>T)lo=m;else hi=m;}return hi;}
// flight with drag (no spin): first landing distance and time for horizontal speed hs and vertical speed vz from height z0
export function flight(hs,vz,z0=.1,dt=.02){let x=0,z=z0,vx=hs,v=vz,t=0;while(t<6){const s=Math.hypot(vx,v),k=kDrag(s);vx-=k*s*vx*dt;v-=(G+k*s*v)*dt;x+=vx*dt;z+=v*dt;t+=dt;if(z<=0&&v<0)return {x,t,vx};}return {x,t,vx};}
// launch for a lofted ball to land at len: fixed angle (deg) unless the speed cap forces a higher angle
const cache=new Map();
export function loftLaunch(len,angle=28,vcap=30){const key=Math.round(len*2)+':'+angle+':'+vcap;if(cache.has(key))return cache.get(key);let out=null;
 for(let ang=angle;ang<=50&&!out;ang+=4){const c=Math.cos(ang*Math.PI/180),s=Math.sin(ang*Math.PI/180);if(flight(vcap*c,vcap*s).x<len)continue;let lo=3,hi=vcap;for(let i=0;i<25;i++){const m=(lo+hi)/2;if(flight(m*c,m*s).x<len)lo=m;else hi=m;}const f=flight(hi*c,hi*s);out={hs:hi*c,vz:hi*s,T:f.t,v0:hi};}
 if(!out){const c=Math.cos(Math.PI/4),f=flight(vcap*c,vcap*c);out={hs:vcap*c,vz:vcap*c,T:f.t,v0:vcap,short:true};}
 cache.set(key,out);return out;}
// vertical speed so that the ball is at height h when it has travelled dist horizontally at initial horizontal speed hs
export function vzForHeight(hs,dist,h,z0=0){let lo=-3,hi=14;const at=vz=>{let x=0,z=z0,vx=hs,v=vz,t=0;const dt=.01;while(x<dist&&t<4){const s=Math.hypot(vx,v),k=kDrag(s);vx-=k*s*vx*dt;v-=(G+k*s*v)*dt;x+=vx*dt;z+=v*dt;t+=dt;}return z;};for(let i=0;i<25;i++){const m=(lo+hi)/2;if(at(m)<h)lo=m;else hi=m;}return (lo+hi)/2;}
