export const radius=.22;
export function footPose(p,a,t){let u=Math.max(0,Math.min(1,(t-a.start)/a.duration)),r=.30+(a.reach-.30)*Math.sin(Math.PI*u);return {x:p.x+a.ux*r,y:p.y+a.uy*r};}
export function sweep(b0,b1,f0,f1,dt=.05){let x=b0.x-f0.x,y=b0.y-f0.y,dx=b1.x-f1.x-x,dy=b1.y-f1.y-y,A=dx*dx+dy*dy,B=2*(x*dx+y*dy),C=x*x+y*y-radius*radius,D=B*B-4*A*C;if(A<1e-12||D<0)return null;let t=C<=0?0:(-B-Math.sqrt(D))/(2*A);if(t<0||t>1)return null;let nx=x+dx*t,ny=y+dy*t,n=Math.hypot(nx,ny);if(n<1e-9||nx*dx+ny*dy>=0)return null;return {f:t,nx:nx/n,ny:ny/n,fx:(f1.x-f0.x)/dt,fy:(f1.y-f0.y)/dt};}
