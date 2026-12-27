// fpl: final-third plays by role (flag `fpl`). Called from Decision48 with the scored action list; may replace the chosen action.
// Winger: (cut) carry diagonally to the box corner -> curl shot at the far post, (bye) carry to the byline -> cut-back / cross.
// Hold-up striker (target, dlf, f9) with a marker on the goal side: through-ball to a runner, lay-off to a midfielder, or spread to the wing; after the lay-off he runs behind the line.
import {P} from '../config.mjs';
import {clamp,d,local,point,eta,predict,sig} from '../core/common35.mjs';
const nz=(a,b,k,tq)=>{const x=Math.sin(a*127.1+b*311.7+k*74.7+tq*19.3)*43758.5453;return (x-Math.floor(x))*2-1;};
const idn=e=>{const s=String(e.id).split('-');return (+s[0])*11+(+s[1]||0);};
export function finPlan(m,p,t,actions,best,es0,turnTime){
 const F=P.fin,u=local(p,t),dir=t?-1:1,vt=p.vmax43??7.2,ay=Math.abs(u.y-34),sg=Math.sign(u.y-34)||1,es=es0.filter(e=>e.role!=='GK');
 m.finStat??={};const cnt=k=>{m.finStat[k]=(m.finStat[k]||0)+1;};
 const sc=a=>a.success*(Math.max(0,a.sv??0)+.3);
 if(p.role==='W'&&u.x>=F.wx&&u.x<=99){
  if(best.type==='shot'&&best.value>0)return null;
  if(es.some(e=>d(e,p)<F.pressD)){p.fin51=null;return null;}
  let f=p.fin51;
  if(!f||m.t>f.until){if(ay<F.minAy){p.fin51=null;return null;}const rid=p.roleId,r=(nz(idn(p),Math.floor(m.t),9,1)+1)/2,cutP=['iw','ifwd'].includes(rid)?.75:rid==='w'?.35:.5;f=p.fin51={kind:r<cutP?'cut':'bye',until:m.t+F.dur};cnt(f.kind+'Plan');}
  const mk=T=>{const dx=T.x-u.x,dy=T.y-u.y,dist=Math.hypot(dx,dy);if(dist<1)return null;const L=Math.min(F.step,dist),q=point(u.x+dx/dist*L,u.y+dy/dist*L,t),dur=L/(vt*.9),s=sig((Math.min(4,...es.map(e=>eta(e,q)))-.25-.7*dur)*4);if(s<F.minS)return null;
   return {type:'carry',q,duration:dur,success:s,value:s,sprint:true,takeOn:es.some(e=>d(e,p)<F.takeD),tau:turnTime(p,q)*.6,fin:f.kind};};
  if(f.kind==='cut'){if(u.x>=F.cutX-4&&ay<=24&&ay>=7){p.fin51=null;cnt('cutDone');const sh=actions.filter(a=>a.type==='shot').sort((a,b)=>(b.xg??0)-(a.xg??0))[0];if(sh&&(sh.xg??0)>=F.cutXg){cnt('cutShot');return {...sh,fin:'cutShot'};}return null;}const o=mk({x:F.cutX,y:34+sg*F.cutY});if(!o){p.fin51=null;return null;}cnt('cutCarry');return o;}
  if(u.x>=F.byX){const box=a=>{const q=local(a.q,t);return q.x>80&&q.x<97&&Math.abs(q.y-34)<12;};
   const ps=actions.filter(a=>a.type==='pass'&&a.r&&a.r.role!=='GK'&&box(a));
   const cb=ps.filter(a=>!a.loft&&a.success>=F.cbSucc).sort((a,b)=>sc(b)-sc(a))[0];
   if(cb){cnt('cutback');p.fin51=null;return {...cb,fin:'cutback'};}
   const cc=ps.filter(a=>a.loft&&a.success>=F.xSucc).sort((a,b)=>sc(b)-sc(a))[0];
   if(cc){cnt('byCross');p.fin51=null;return {...cc,fin:'cross'};}
   p.fin51=null;cnt('byAbort');return null;}
  const o=mk({x:F.byTo,y:34+sg*Math.max(ay,F.byY)});if(!o){p.fin51=null;return null;}cnt('byCarry');return o;}
 if(p.role==='ST'&&F.holdRoles.includes(p.roleId)&&u.x>=F.sx){
  if(best.type==='shot'&&best.value>0)return null;
  if(!es.some(e=>d(e,p)<F.backD&&(e.x-p.x)*dir>-.5))return null;
  const ps=actions.filter(a=>a.type==='pass'&&a.r&&a.r.id!==p.id&&a.r.role!=='GK').map(a=>({a,mg:Math.min(99,...es.map(e=>eta(e,a.q)))-eta(a.r,a.q,.5)}));
  const thr=ps.filter(o=>o.a.success>=F.thr&&['W','AM','CM','ST'].includes(o.a.r.role)&&local(o.a.q,t).x>u.x+5&&(o.a.r.vx??0)*dir>=1&&o.mg>0).sort((x,y)=>y.mg-x.mg)[0];
  if(thr){cnt('holdThru');return {...thr.a,fin:'thr'};}
  const lay=ps.map(o=>o.a).filter(a=>a.success>=F.lay&&['DM','CM','DLP','AM'].includes(a.r.role)&&local(a.q,t).x<=u.x+2&&a.length<=25).sort((a,b)=>sc(b)-sc(a))[0];
  const spr=ps.map(o=>o.a).filter(a=>a.success>=F.spr&&['W','FB'].includes(a.r.role)&&Math.abs(a.q.y-34)>18).sort((a,b)=>sc(b)-sc(a))[0];
  const pk=lay&&(!spr||sc(lay)>=sc(spr)*.8)?lay:spr;
  if(pk){cnt(pk===lay?'holdLay':'holdSpread');return {...pk,fin:'lay'};}}
 return null;}
// after the lay-off the hold-up striker runs into the channel with most room behind the back line
export function behindRun(m,p){const t=p.team,es=m.p.filter(e=>e.team!==t&&e.role!=='GK');if(!es.length)return null;const lastX=Math.max(...es.map(e=>local(e,t).x)),x=Math.min(98,lastX+2);let best=null;
 for(let y=14;y<=54;y+=4){const q=point(x,y,t),dm=Math.min(...es.map(e=>d(e,q)));if(!best||dm>best.s)best={s:dm,q};}
 return best;}
