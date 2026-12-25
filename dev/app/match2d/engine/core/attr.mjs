// Per-context skill lookup + 32-attribute team conversion. Players without p.sk behave exactly as before (p.skill).
export const calState={on:false,dabs:false,acc:false};
export const dg=x=>calState.dabs?x*P.dabs.gain:x;
export const dgm=x=>calState.dabs?x*P.dabs.markGain:x;
export const dgp=x=>calState.dabs?x*P.dabs.posGain:x;
export const sk=(p,c)=>{const v=p.sk?.[c];const s=p.skill??75;return v==null?s:v*(s/(p.skillBase43??s))};
export const rbq=(m,p,q)=>{const r=m.riskB48;if(!r||m.t>r.t+8)return q;return Math.max(.05,Math.min(.995,q+(p.team===r.team?r.b:-r.b)));};
import {P} from '../config.mjs';
// opponent reference level for relative defensive effects (default P.attrBase when the opponent has no converted attributes)
export const aRef=(p,kind)=>{if(calState.dabs)return P.dabs.ref;const B=P.attrBase;if(!p||!p.a32)return B;return kind==='pass'?((p.sk?.pass??B)+(p.sk?.touch??B))/2:kind==='press'?((p.sk?.touch??B)+(p.dribbling??B))/2:(p.offBall??B);};
export const dq=(m,p,q,def)=>q; // interception now acts on the defender touch range (physics rs48), not on quality
const cl=v=>Math.max(25,Math.min(99,Math.round(v)));
export function applyAttrs(pl,src){
  const a=src.attributes,r=src.role;pl.preferredFoot=src.preferredFoot??pl.preferredFoot;
  if(r==='GK'){
    Object.assign(pl,{reaction:a.reflexes,agility:cl((a.diving+a.reflexes)/2),anticipation:a.gkPositioning,judgment:a.composure,jump:a.jump,mass:a.mass,heading:a.aerial,
      skill:cl((a.kickAccuracy+a.distribution)/2),pace:55,acceleration:55,stamina:75,determination:75});
    pl.sk={pass:cl((a.kickAccuracy+a.distribution)/2),long:a.kickRange,touch:a.handling,shoot:50,tackle:50};pl.gk32=a;return pl;}
  Object.assign(pl,{pace:a.speed,acceleration:a.accel,stamina:a.stamina,determination:a.determination,recovery:a.stamina,offBall:a.offBall,agility:a.agility,strength:a.strength,balance:a.balance,jump:a.jump,mass:a.mass,
    heading:a.heading,vision:a.vision,reaction:a.reaction,anticipation:a.anticipation,longShots:a.longShots,weakFoot:a.weakFoot,
    dribbling:cl(.5*a.dribbling+.5*a.technique),judgment:cl(.7*a.judgment+.3*a.composure)});
  pl.creativity=a.creativity;pl.interception=a.interception;pl.crossing=a.crossing;pl.patience=a.patience;pl.leadership=a.leadership;pl.marking=a.marking;pl.pressing=a.pressing;pl.positioning=a.positioning;pl.sk={pass:a.passing,long:a.longPass,touch:a.firstTouch,shoot:a.finishing,tackle:a.tackling};
  pl.skill=cl(.3*a.passing+.3*a.firstTouch+.2*a.tackling+.2*a.finishing);pl.a32=a;return pl;}
export function applyTeam(players,team,teamJson){const src=teamJson.players;const mine=players.filter(p=>p.team===team);mine.forEach((p,i)=>applyAttrs(p,src[i]));return players;}
