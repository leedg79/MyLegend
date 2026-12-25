import {sk} from '../core/attr.mjs';
import {P} from '../config.mjs';
// v43 kick execution error (adapted from the football-tactics engine kickTo): angular sigma (rad)
// grows with low skill, distance, pressure x low composure, lofted balls, weak foot, crossing on the run
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function pressureOn(m,p){let n=99;for(const e of m.p)if(e.team!==p.team){const d=Math.hypot(e.x-p.x,e.y-p.y);if(d<n)n=d;}return clamp(1-(n-1)/4,0,1);}
export function weakFootUsed(p,q,b){if(p.face==null)return false;const a=Math.atan2(q.y-b.y,q.x-b.x)-p.face,s=Math.sin(a);return (p.preferredFoot==='left'?s<-.5:s>.5);}
export function kickSigma(m,p,len,loft,b=m.ball,q=null,exec=false){const bl=clamp((len-20)/20,0,1),skill=clamp((p.sk?(sk(p,'pass')*(1-bl)+sk(p,'long')*bl):(p.skill??75))/100,0,1.2),comp=clamp((p.judgment??75)/100,0,1.2),press=pressureOn(m,p);
 const K=P.execution.kick,weak=q&&weakFootUsed(p,q,b)?1+(100-(p.weakFoot??65))/100*K.weakFoot:1;
 if(m.f48?.kdir&&p.kmode48){if(p.kmode48==='heel')return P.execution.heelSigma;}
 const sideK=(m.f48?.kdir&&typeof p.kmode48==='number')?1+P.execution.kdir.sideSigmaGain*Math.min(1,p.kmode48/P.execution.kdir.sideAngle):1;
 const cal=exec&&m.f48?.cal&&p.a32?P.cal:null,isD=p.role==='CB'||p.role==='FB',cf=cal?Math.pow(Math.max(.2,(K.skillOff-skill)/(K.skillOff-.5)),cal.gamma-1)*(isD?cal.defSig:1):1,cJ=cal&&isD?cal.defJ/100:0;
 return cf*sideK*K.sigma*(K.skillOff-skill)*(1+len/K.lenDiv*(1-skill))*(1+press*(K.pressure-comp-cJ))*(loft?(K.loft[0]+len/K.loft[1])*K.loft[2]:1)*weak;}
export function gauss(m){let u=0;for(let i=0;i<6;i++)u+=m.random();return (u-3)/Math.sqrt(.5);}
