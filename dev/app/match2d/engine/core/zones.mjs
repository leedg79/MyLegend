// "is this my place": activity-zone fit of a position for a role (0..1, 1 = the densest cell of the role's real heat map)
import {ZONES} from '../data/zones.mjs';
import {local} from './common35.mjs';
const WB=new Set(['WB','CompleteWB','PlaymakingWB']);
export const zoneRole=p=>{const r=p.role;if(r==='DLP')return 'DM';if(r==='FB'&&WB.has(p.attackRole))return 'WB';return r;};
export function zoneFn(p,phase,backs,side,floor=.03){
 const T=ZONES[backs]?.[phase]?.[zoneRole(p)];if(!T)return null;
 let mx=0;for(const row of T)for(const v of row)if(v>mx)mx=v;if(mx<=0)return null;
 return q=>{const u=local(q,side),X=u.x*120/105,lat=Math.abs(u.y-34)*80/68,lane=lat<8?0:lat<24?1:2;
  const f=Math.max(0,Math.min(5,X/20-.5)),i=Math.min(4,Math.floor(f)),w=f-i,v=T[i][lane]*(1-w)+T[i+1][lane]*w;
  return Math.max(floor,v/mx);};}
