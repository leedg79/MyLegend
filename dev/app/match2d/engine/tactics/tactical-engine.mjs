import {footPose,sweep} from '../core/foot.mjs';
import {advance,predict as trajectory,approach,collideMoving,controlledCollision} from '../physics/physics.mjs';
import {launch,pose,G,headerQuality,headerError} from '../physics/air.mjs';
import {defaults,support} from '../core/tactics.mjs';
// Independent continuous-space prototype. Metres, seconds.
export const DT=.05, L=105,W=68;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const unit=(x,y)=>{let d=Math.hypot(x,y)||1;return [x/d,y/d]};
export class TacticalEngine {
 shape() {
  const b=this.ball,o=this.owner;
  if(!o && this.intent?.type==='pass' && (Math.hypot(b.vx,b.vy)<1 || this.t>this.intent.started+this.intent.arrival+.5 || ((b.x-this.intent.q.x)*b.vx+(b.y-this.intent.q.y)*b.vy)>0)){this.log('passExpired');this.intent=null;}
  const last=this.p.find(p=>p.id===b.last);
  const team=o?.team??last?.team;
  for(const side of [0,1]){
    const t=this.tactics[side],players=this.p.filter(p=>p.team===side);
    const field=players.filter(p=>p.role!=='GK');
    const routes=!o?field.map(p=>({p,q:this.intercept(p,side===team?.9:1.0)})).sort((a,c)=>a.q.t-c.q.t):[];
    const intended=routes.find(r=>r.p.id===this.intent?.receiver);
    const chase=intended&&intended.q.t<=routes[0].q.t+.35?intended:routes[0];
    const nearest=o?field.sort((a,c)=>this.eta(a,b,1)-this.eta(c,b,1))[0]:chase?.p;
    const depth=(side===0?b.x:105-b.x)/105;
    for(const p of players){
      if(p===o) continue;
      if(p.role==='GK'){
        const dir=side===0?1:-1, gx=side===0?0:105, depth=Math.abs(b.x-gx), line=Math.min(...field.map(e=>dir*(e.x-gx)));
        const advance=clamp(Math.min(depth*.16, line-1),.6,9);
        let y=34+(b.y-34)*advance/Math.max(depth,advance);
        if(!o&&dir*b.vx<0){const dt=(gx+dir*advance-b.x)/b.vx;if(dt>=0)y=clamp(b.y+b.vy*dt,29,39);}
        p.target={x:gx+dir*advance,y:clamp(y,27,41)};continue;
      }
      p.target=support(p,b,t,side===team);
      if(!o && p===chase?.p && this.intent?.type!=='shot') p.target={...chase.q,deadline:this.t+chase.q.t};
      if(this.t<(p.recoverUntil??0)){p.target={x:p.x,y:p.y};continue;}
      if(o && p===nearest && side!==team && (depth<=t.pressStart || dist(p,b)<4) && dist(p,b)<7+24*t.intensity) p.target={x:b.x,y:b.y};
    }
  }
 }
}
