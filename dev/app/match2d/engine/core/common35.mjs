import __KNOW from '../data/knowledge34.mjs';
import {etaExp} from './kin43.mjs';
const db=__KNOW;
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),sig=x=>1/(1+Math.exp(-x));
export const local=(q,t)=>t?{x:105-q.x,y:68-q.y}:q;
export const point=(x,y,t=0)=>local({x:clamp(x,1,104),y:clamp(y,1,67)},t);
export const zone=(q,t)=>{q=local(q,t);return 'ABCDE'[clamp(Math.floor(q.y/13.6),0,4)]+clamp(6-Math.floor(q.x/17.5),1,6)};
const rows=db.tables['LEGEND-tactical-knowledge-v1/transition.csv'], sums=new Map(), routes=new Map();
for(const r of rows){const k=r.from;let a=sums.get(k)??[0,0];a[0]+=r.attempts;a[1]+=r.future_xg_sum;sums.set(k,a);if(r.action==='Pass')routes.set(k+':'+r.to,r);}
export const prior=(q,t)=>{const a=sums.get(zone(q,t));return a?a[1]/a[0]:.006};
export const shapeStats=db.tables['LEGEND-V3-426-analysis/shape_summary.csv'];
const losses=db.tables['LEGEND-V3-transition-sample/summary.csv'].filter(r=>r.window===15);
export const loss=(q,t)=>losses[clamp(Math.floor(local(q,1-t).x/17.5),0,5)]?.xg??.01;
export function eta(p,q,reach=.85){const px=p.x,py=p.y,qx=q.x,qy=q.y,len=Math.hypot(px-qx,py-qy);if(len<=reach)return 0;const vx=p.vx??0,vy=p.vy??0,vm=p.vmax43;if(vm){const v0=(vx*(qx-px)+vy*(qy-py))/len;return etaExp(v0,len-reach,vm,p.tau43);}const v=clamp((vx*(qx-px)+vy*(qy-py))/len,-7.2,7.2),a=7,tt=(7.2-v)/a,s=v*tt+a*tt*tt/2,l=len-reach;return l<s?(-v+Math.sqrt(v*v+2*a*l))/a:tt+(l-s)/7.2;}
const LX=new Float64Array(64),LY=new Float64Array(64),LVX=new Float64Array(64),LVY=new Float64Array(64),LVM=new Float64Array(64),LT=new Float64Array(64);
export function lane(a,b,es,speed=15){let m=3;const ax=a.x,ay=a.y,bx=b.x,by=b.y,len=Math.hypot(ax-bx,ay-by),n=es.length,ex=LX,ey=LY,evx=LVX,evy=LVY,evm=LVM,etau=LT;
 for(let i=0;i<n;i++){const e=es[i];ex[i]=e.x;ey[i]=e.y;evx[i]=e.vx??0;evy[i]=e.vy??0;evm[i]=e.vmax43;etau[i]=e.tau43;}
 for(const f of [.25,.5,.75,1]){const qx=ax+(bx-ax)*f,qy=ay+(by-ay)*f,lf=len*f/speed;
  for(let i=0;i<n;i++){const px=ex[i],py=ey[i],l=Math.hypot(px-qx,py-qy);let t;
   if(l<=.85)t=0;else{const vm=evm[i],proj=(evx[i]*(qx-px)+evy[i]*(qy-py))/l;
    if(vm)t=etaExp(proj,l-.85,vm,etau[i]);else{const v=clamp(proj,-7.2,7.2),aa=7,tt=(7.2-v)/aa,ss=v*tt+aa*tt*tt/2,ll=l-.85;t=ll<ss?(-v+Math.sqrt(v*v+2*aa*ll))/aa:tt+(ll-ss)/7.2;}}
   m=Math.min(m,t-lf);}}
 return sig((m+.22)*4);}
export function state(q,t,es,mates){const pressure=Math.min(3,...es.map(e=>eta(e,q)));const w=p=>Math.exp(-((d(p,q)/7)**2));const bal=mates?mates.reduce((s,p)=>s+w(p),0)-es.reduce((s,p)=>s+w(p),0):0;const g={x:t?0:105,y:34};return (prior(q,t)+.025*Math.exp(-d(q,g)/24))*(.45+.55*sig((pressure+.22*bal-.35)*3));}
export function option(a,q,t,es,mates){return lane(a,q,es)*state(q,t,es,mates);}
export function predict(p,t){const r=Object.create(p),x=p.x+(p.vx??0)*t,y=p.y+(p.vy??0)*t;r.x=x<1?1:x>104?104:x;r.y=y<1?1:y>67?67:y;return r;}
