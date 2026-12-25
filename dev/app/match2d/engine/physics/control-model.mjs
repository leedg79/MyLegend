import {P} from '../config.mjs';
import {sk,calState} from '../core/attr.mjs';
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export function reception(p,d,rel,alignment,exec=false){const skill=clamp(sk(p,'touch')/100),disturbance=p.disturbance??0;const difficulty=.23*Math.max(0,d-.65)/.65+.18*(Math.max(0,rel-(10+6*skill))/10)**1.3+.08*Math.max(0,-alignment)*Math.max(0,Math.hypot(p.vx,p.vy)-3)/4+.20*disturbance;const cal=exec&&calState.on&&p.a32?P.cal:null;return clamp(.997-.04*(1-skill)-difficulty+(cal?cal.recv*(skill-.5)+((p.role==='CB'||p.role==='FB')?cal.defRecv:0):0),.12,.995);}
export function acceleration(p){return 4+3*(p.agility??75)/75;}
