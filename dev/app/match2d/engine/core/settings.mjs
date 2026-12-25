// Tactical-setting channels. Every setting is a slider (0..100, or 0..1) in m.tactics[team][key]; the neutral point is P.settings.neutral[key] (default 50),
// so a team that never touches a slider is unchanged. normalised value s in [-1,1] = (slider-neutral)*2. Per-player layers add to it:
// p.traits[key] (individual instruction) and P.settings.roleTraits[attackRole|role][key] (role character, e.g. Regista). Gains: P.settings.gain[key].
import {P} from '../config.mjs';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// Units: m.tactics[team][key] is ALWAYS stored 0..1 (0.5 = neutral). Inputs from outside are 0..100: use setTactic(m,t,key,v100). u01 only clamps, so 1 is 100% and never 1%.
export const u01=v=>clamp(v,0,1);
export const setTactic=(m,t,k,v100)=>{m.tactics[t][k]=clamp(+v100/100,0,1);};
// attackLane axis (0..100): 0 = central/half-space attack (no lane effect, the engine as it was before the settings), 50 = balanced (default), 100 = side attack.
// It adds P.settings.axis.mid (at 50) / .high (at 100) to side, halfspace, overlap, boxRun, buildWidth, interpolated linearly.
const axis=(m,t,k)=>{const a=m.tactics?.[t]?.attackLane;if(typeof a!=='number')return 0;const f=clamp(a*100,0,100),A=P.settings.axis,v1=A.mid[k]??0,v2=A.high[k]??0;return f<=50?v1*f/50:v1+(v2-v1)*(f-50)/50;};
export const atkBias=(m,t)=>{const v=m.tactics?.[t]?.attack;if(typeof v!=='number')return 0;const f=u01(v);return clamp((f-.5)*2,-1,1);};
export const sTeam=(m,t,k)=>{const v=m.tactics?.[t]?.[k];let s=0;if(typeof v==='number'){const f=u01(v),n=P.settings.neutral[k]??.5;s=(f-n)*2;}s+=axis(m,t,k);s+=atkBias(m,t)*(P.settings.atk[k]??0);return clamp(s,-1,1);};
const DEFK=new Set(['defWork','press','hold']);
export const sOf=(m,p,k)=>{let s=sTeam(m,p.team,k);const tr=p.traits?.[k];if(tr)s+=tr;const rt=(m.f48?.rtr||m.f48?.nd)?(P.settings.roleTraits[p.role]?.[k]??0)+(P.settings.roleDelta[DEFK.has(k)?p.defenseRole:p.attackRole]?.[k]??0):0;if(rt)s+=rt;return s===0?0:clamp(s,-1,1);};
// defence: tackle attempt probability (match42.tackle41)
export const tackleAdd=(m,e)=>m.f48?.set?P.settings.gain.tackle*sOf(m,e,'tackle'):0;
// env TACT="0.shot=70,1.cross=30,*.tackle=60" sets sliders for experiments ('*' = both teams); values are always 0..100 here and stored as 0..1 (so 1 means 1%, not 100%)
export function applyTactEnv(m,spec=process.env.TACT){if(!spec)return;for(const it of spec.split(',')){const [l,v]=it.split('=');const [tm,k]=l.trim().split('.');if(!k||v==null)continue;for(const t of(tm==='*'?[0,1]:[+tm]))if(m.tactics[t]){if(k.trim()==='preset'){for(const [pk,pv] of Object.entries(P.settings.presets[v.trim()]))setTactic(m,t,pk,pv);}else setTactic(m,t,k.trim(),v);}}}
