import {sk} from '../core/attr.mjs';
// Match42: Match41 + real-data shape (426-match table), lofted long balls, deliberate tackling decision
import {tackleAdd} from '../core/settings.mjs';
import {Match41} from './match41.mjs';
import {clamp,local} from '../core/common35.mjs';
import {predict as trajectory} from '../physics/physics.mjs';
export class Match42 extends Match41{
 constructor(...a){super(...a);this.v42=true;}
 // can p take this dropping ball on the chest/thigh/foot (z<=1.5 on the way down) instead of jumping? same rule for both teams
 chestable42(p){let q={...this.ball};for(let i=1;i<=30;i++){q=trajectory(q,.05);const t=i*.05;if(q.z<=1.5&&q.vz<=0&&this.eta(p,q,1.0)<=t)return true;}return false;}
 // a defender in reach chooses to tackle only from a goal-side/side angle; otherwise he jockeys (no attempt)
 tackle41(e,o){const G={x:e.team?105:0,y:34},gx=G.x-o.x,gy=G.y-o.y,gl=Math.hypot(gx,gy)||1,ex=e.x-o.x,ey=e.y-o.y,el=Math.hypot(ex,ey)||1;
  const goalSide=(gx*ex+gy*ey)/(gl*el);if(goalSide<-.2)return 'none';
  const int=(()=>{const v=this.tactics[e.team]?.intensity;return v==null?.6:clamp(v,0,1);})();
  const u=local(o,e.team),danger=u.x<30?.25:0;
  if(this.random()>.22+.25*int+danger+tackleAdd(this,e))return 'none';
  const front=o.face==null?0:(Math.cos(o.face)*ex+Math.sin(o.face)*ey)/el;
  const c=clamp(.55+.006*(sk(e,'tackle')-75)-.006*((o.dribbling??75)-75)+(front<-.3?-.12:front>.3?.05:0)-.06*Math.min(1,Math.hypot(o.vx,o.vy)/5),.15,.8);
  return this.random()<c?'win':'fail';}
 beaten41(e){return .6*75/e.agility;}
}
