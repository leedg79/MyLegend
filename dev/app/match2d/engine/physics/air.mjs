export const G=9.81;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function launch(p,q,mode='run',pressure=0){const dx=q.x-p.x,dy=q.y-p.y,d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d,s=Math.hypot(p.vx,p.vy),forward=Math.max(0,p.vx*ux+p.vy*uy),turn=s>.1?1-(p.vx*ux+p.vy*uy)/s:0,stability=clamp(1-.35*turn-.4*pressure,.35,1),j=(.65+.35*p.jump/100)*stability;return {ux,uy,mode,vz:(mode==='dive'?1.6:Math.sqrt(2*G*(.45+.005*p.jump))+.10*forward)*j,vh:(mode==='stand'?0:mode==='dive'?Math.min(6,2.8+forward*.65):(forward*.75+Math.min(s,2)*.15+.55))*stability,reach:mode==='dive'?.55:.45,base:p.role==='GK'?2.35:1.75};}
export function pose(a,t){const h=Math.max(0,a.vz*t-G*t*t/2);return {h,reach:a.reach,travel:a.vh*t,top:a.mode==='dive'?1.05+h:a.base+h};}
export function flight(b,t){return {x:b.x+b.vx*t,y:b.y+b.vy*t,z:Math.max(0,b.z+b.vz*t-G*t*t/2)};}

export function headerQuality(p,a,ball,offset=0){const speed=Math.hypot(ball.vx,ball.vy,ball.vz), disturbance=a.disturbance??0;return clamp(.92-.018*speed-.45*offset-.22*disturbance+.004*(p.heading-75),.08,.96);}
export function headerError(p,a,ball,offset=0){return .12+.014*Math.hypot(ball.vx,ball.vy,ball.vz)+.45*offset+.35*(a.disturbance??0)+.004*(100-p.heading)+.025*Math.abs(ball.spin??0);}
