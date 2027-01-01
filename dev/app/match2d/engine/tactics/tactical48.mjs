import {aRef,dg} from '../core/attr.mjs';
// Tactical46 (= Tactical45 + press trigger / line sync / fullback mark / flight shift, flags in m.f46). Tactical43: tactical35 + (1) never re-task the ball's intended receiver / loose-ball chaser,
// (2) replan when the ball holder changes, (3) press + cover unit, (4) centre-backs mark central forwards
// goal-side and the back line drops to the deepest forward, (5) tactic settings line/width/pressStart/intensity,
// (6) same movement-speed rule for both teams, (7) keeper angle positioning.
import {zoneFn} from '../core/zones.mjs';
import {sTeam,sOf} from '../core/settings.mjs';
import {runs40} from './runs40.mjs';
import {P} from '../config.mjs';
import {clamp,d,local,point,shapeStats,eta,option,predict} from '../core/common35.mjs';
// band 0..5 (attacking team's own goal -> opponent goal), values from legend-tactical-calibration.md section 2
const REAL={aw:[40.3,42.5,45.8,44.8,40.4,34.9],al:[12.9,22.5,37.0,53.5,68.6,81.1],dw:[34.5,35.3,35.1,33.4,30.1,25.7],dd:[25.8,24.6,24.0,22.0,17.8,14.6],dl:[66.6,56.2,41.1,27.3,17.1,8.0]};
export function realShape(bxAtt){const f=clamp(bxAtt/17.5-.5,0,5),i=Math.min(4,Math.floor(f)),w=f-i,g=k=>REAL[k][i]*(1-w)+REAL[k][i+1]*w;return {aw:g('aw'),al:g('al'),dw:g('dw'),dd:g('dd'),dl:g('dl')};}
export const tac=(m,s,k,def)=>{const v=m.tactics[s]?.[k];if(v==null||typeof v!=='number')return def;return clamp(v,0,1);};
export const speedRule=dist=>clamp(P.tactics.speedRule.base+P.tactics.speedRule.perM*dist,P.tactics.speedRule.min,P.tactics.speedRule.max);
// urgent recovery: a player caught upfield of the ball while the opponent attacks sprints back
const behindBall=(p,o,side)=>o&&local(p,side).x>local(o,side).x+3;
export function backLine(m,side){const bk=m.p.filter(p=>p.team===side&&['CB','FB'].includes(p.role));return bk.length?bk.reduce((s,p)=>s+local(p,side).x,0)/bk.length:30;}
// gksweep: the keeper steps up with the back line (about k*(line-base) m, to max m) while the ball is still far from goal, to sweep balls played in behind
export function keeperSpot(src,side,line=null){const u=local(src,side);let adv=clamp(3+u.x*.065,3,9);if(line!=null){const S=P.gksweep;adv=Math.max(adv,clamp(S.k*(line-S.base),0,S.max)*clamp((u.x-S.ballFrom)/S.ballRange,0,1));}const y=34+(u.y-34)*adv/Math.max(u.x,adv);const lt=line!=null?P.gksweep.lat:3.7;return point(adv,clamp(y,34-lt,34+lt),side);}
export class Tactical48{
 plan(m){return this.plan0(m);}
 plan0(m){const F=m.f46??{},F7=m.f47??{};const o=m.owner,b=m.ball,holder=o??m.p.find(p=>p.id===m.intent?.receiver),team=holder?.team??m.p.find(p=>p.id===b.last)?.team??0,source0=o??(holder?m.intent?.q??b:b);const gkUp=!!(m.f48?.gkup&&o&&o.role==='GK'),source=gkUp?point(P.gkup.x,local(o,o.team).y,o.team):source0;
  const key=o?.id??'-';
  if(m.t<(m.planAt??0)&&m.planTeam===team&&m.planOwner41===key)return;m.planAt=m.t+(m.f48?.defr?P.defr.plan:m.f48?.reflex?P.reflex.plan:.5);m.planTeam=team;m.planOwner41=key;
  if(o&&m.phaseTeam!==team){m.phaseTeam=team;m.phaseStart=m.t;m.phaseX=local(o,team).x;m.counter=true;}
  if(o&&m.counter){const ahead=m.p.filter(e=>e.team!==team&&local(e,team).x>local(o,team).x&&e.role!=='GK').length;if(ahead>=7||(m.t-m.phaseStart>3&&local(o,team).x-m.phaseX<3))m.counter=false;}
  // players already committed to the ball (intended receiver, loose-ball chaser) are not re-tasked
  const busy=new Set();if(!o){for(const p of m.p)if(['receive','looseRecover','combo','claim'].includes(p.target?.task))busy.add(p.id);if(m.intent?.receiver)busy.add(m.intent.receiver);}
  for(const side of [0,1]){const trig=!!(F.trig&&m.trig46&&m.trig46.team===side&&m.t<m.trig46.until);const own=m.p.filter(p=>p.team===side&&p.role!=='GK'),es=m.p.filter(p=>p.team!==side),att=side===team,bx=local(source,side).x,by=local(source,side).y,stats=shapeStats[clamp(Math.floor(local(source,team).x/17.5),0,5)];
   if(m.f48?.defr&&att){if(m.t<(m.attNext??0))continue;m.attNext=m.t+P.reflex.plan;}
   const sg=m.f48?.sdef&&!att?clamp((m.oppGap?.[side]??0)/P.sdef.span,0,1):0,sdW=m.f48?.sdef&&!att?1-P.sdef.narrow-P.sdef.narrowG*sg:1;
   const rs=realShape(local(source,team).x),wScale=(att?1:.7+.4*tac(m,side,'width',.75))*sdW,width=(att?rs.aw:rs.dw)*wScale*(m.f48?.set?1+(att?P.settings.gain.buildWidth*sTeam(m,side,'buildWidth'):P.settings.gain.defWidth*sTeam(m,side,'defWidth')):1),depth=(att?stats.a_widthx:rs.dd)*(trig?.9:1);
   const lineDef=clamp(rs.dl+(tac(m,side,'line',.5)-.5)*P.tactics.lineTacRange-P.sdef.dropM*sg,5,75);
   const lf=m.f48?.lift&&att?P.lift.m*clamp((bx-P.lift.from)/P.lift.ramp,0,1)+clamp((side?-m.ball.vx:m.ball.vx)*P.lift.lead,0,P.lift.leadMax):0;
   const center=att?clamp(bx+5+lf,depth/2+3,105-depth/2-3):clamp(lineDef+.48*depth,depth/2+3,105-depth/2-3);
   const anchors=new Map(own.map(p=>{const h=local(p.home,side);return [p.id,point(center+(h.x-41)/44*depth,34+(h.y-34)/51*width+(att?.15:.32)*(by-34),side)];}));
   const back=own.filter(p=>['CB','FB'].includes(p.role));
   const g7=k=>!!F7[k]?.[side],cbsAll=own.filter(p=>p.role==='CB'),leader=(g7('lead')||g7('align'))&&cbsAll.length?cbsAll.slice().sort((a,b)=>(b.judgment??75)-(a.judgment??75)||String(a.id).localeCompare(String(b.id)))[0]:null;
   let line=att?clamp(rs.al+lf,8,88):lineDef;
   const pressure=o?Math.min(...own.map(p=>eta(p,o))):2;
   const runners=es.filter(e=>e.role!=='GK'&&local(e,side).x<line+8&&local(e,side).x>line-12&&['ST','W','AM'].includes(e.role));
   const safeStep=!att&&o&&pressure<P.tactics.safeStepPressure&&local(o,side).x>line+P.tactics.safeStepGap;
   if(att){const risk=o&&Math.min(...es.filter(e=>e.role!=='GK').map(e=>eta(e,o)))<1.0;if(o){const R=m.riskStat48??={n:0,r:0};R.n++;if(risk)R.r++;}if(risk&&!m.f48?.norisk)line=Math.max(line-3,Math.min(line,...runners.map(e=>local(e,side).x-3).filter(x=>x>8)));}
   else{const fwd=es.filter(e=>e.role!=='GK'&&e!==o&&Math.abs(local(e,side).y-34)<24).map(e=>local(e,side).x);const base=line+(m.f48?.dln?0:(safeStep?P.tactics.safeStepBonus:(trig&&pressure<P.tactics.trigPressureMax?P.tactics.trigBonus:0)));line=clamp(Math.max(base-2,Math.min(base,...fwd.map(x=>x-1.2))),5.5,75);}
   // drop (flag `drop`): when the ball (carrier or loose) runs at / is behind our back line, the whole line drops 5-10 m at full speed (the engaging player delays, the others turn and sprint back)
   let dropMode=false;
   if(!att&&m.f48?.drop){const DR=P.drop,vx=side?-source.vx:source.vx,vg=clamp(-(vx??0)/DR.vref,0,1),ahead=bx-line;
    if(bx>=3&&(ahead<0||(ahead<DR.range&&vg>=DR.vmin))){const th=ahead<0?1:clamp(1-ahead/DR.range,0,1)*clamp(.4+.6*vg,0,1),dr=(DR.min+(DR.max-DR.min)*th)*(1+P.sdef.dropK*sg);line=Math.max(5.5,line-dr);dropMode=true;}}
   // dl8: while an opposing midfielder/forward has the ball the back line (everybody but the presser) drops P.dl8.drop m below its usual reference, the opponent's most advanced outfield player
   const lineRef=line,dropBall=dropMode;
   if(!att&&m.f48?.dl8&&o&&o.team!==side&&!['CB','FB','GK'].includes(o.role)){const hi=Math.min(...es.filter(e=>e.role!=='GK').map(e=>local(e,side).x)),tg=Math.max(5.5,hi-1.2-P.dl8.drop*(1+P.sdef.dropK*sg));if(tg<line){line=tg;dropMode=true;m.dl8N=(m.dl8N??0)+1;}}
   if(!att&&m.f48?.cbcap){const hi2=Math.min(...es.filter(e=>e.role!=='GK').map(e=>local(e,side).x)),tg2=Math.max(5.5,hi2-P.cbcap.margin);if(tg2<line){line=tg2;dropMode=true;m.cbcapN=(m.cbcapN??0)+1;}}
   if(!att&&m.f48?.lineup&&!dropBall&&bx>=P.lineup.ballX&&dropMode&&line<lineRef){const hi3=Math.min(...es.filter(e=>e.role!=='GK').map(e=>local(e,side).x));line=Math.max(line,Math.min(lineRef,hi3-P.lineup.margin,bx-5));dropMode=false;m.lineupN=(m.lineupN??0)+1;}
   let lineV=0;
   if(F.sync){const bk=own.filter(p=>back.includes(p)&&!p.air&&!p.slideState&&!['mark','press','cover','looseRecover','restart'].includes(p.target?.task));
    if(bk.length>=3){const cur=bk.reduce((u,p)=>u+local(p,side).x,0)/bk.length,stp=clamp(line-cur,-(dropMode?P.drop.step:P.tactics.lineStepDown),P.tactics.lineStepUp*(m.f48?.lift&&att?P.lift.stepK:1));line=cur+stp;lineV=Math.abs(stp)/.5;}}
   let lineB=line;
   if(g7('align')&&cbsAll.length>=2){const cbx=cbsAll.filter(p=>!p.air&&!p.slideState).map(p=>local(p,side).x);if(cbx.length>=2)lineB=att?clamp(Math.max(...cbx),line-4,line):clamp(Math.min(...cbx),line-2,line+2);}
   // compact: the more opposing forwards stand in the central channel in front of the back line, the narrower the centre-backs and the full-backs (who keep their gap to the CBs) stand
   let cbCap=1e9;if(m.f48?.cbs){const xs=es.filter(e=>e.role!=='GK').map(e=>local(e,side).x);if(xs.length){cbCap=Math.max(P.cbs.half,Math.min(...xs)+P.cbs.margin);lineB=Math.min(lineB,cbCap);}}
   let cmpD=0,cmpS=1;if(!att&&m.f48?.compact){const CP=P.tactics.compact,nC=es.filter(e=>e.role!=='GK'&&['ST','AM','W'].includes(e.role)&&Math.abs(local(e,side).y-34)<CP.centerHalf&&local(e,side).x<lineB+CP.depth).length;cmpS=1-(CP.k*(1+P.settings.gain.compactness*sTeam(m,side,'compactness')))*Math.min(1,nC/CP.full);const cb=back.filter(p=>p.role==='CB');if(cb.length)cmpD=cb.reduce((u,p)=>u+Math.abs(local(anchors.get(p.id),side).y-34),0)/cb.length*(1-cmpS);}
   for(const p of back){const a=anchors.get(p.id),h=local(a,side);let hy=h.y;if(cmpS<1){const oy=hy-34;hy=p.role==='CB'?34+oy*cmpS:34+Math.sign(oy)*Math.max(0,Math.abs(oy)-cmpD);}anchors.set(p.id,point(Math.min(lineB+(att&&p.role==='FB'?9:0),m.f48?.lift&&att&&P.lift.cap[p.role]!==undefined?P.lift.cap[p.role]:999),hy,side));}
   // fdrop: the opposing ball carrier is free (no defender close) so a ball in behind is possible -> the back line drops, except the centre-back who stays close to the striker and keeps checking him
   const fdRef=new Map();
   if(m.f48?.fdrop&&!att&&o){const FD=P.fdrop,nd=Math.min(...own.map(p=>d(p,o))),fF=clamp((nd-FD.from)/FD.range,0,1);
    if(fF>0){const sts=es.filter(e=>e.role==='ST'&&e!==o).sort((u,v)=>local(v,side).x-local(u,side).x),T=sts[0],cbs=back.filter(p=>p.role==='CB'),keep=T&&cbs.length?cbs.slice().sort((u,v)=>Math.abs(local(u,side).y-local(T,side).y)-Math.abs(local(v,side).y-local(T,side).y))[0]:null;
     for(const p of back){const a=anchors.get(p.id);if(!a)continue;const la=local(a,side);
      if(p===keep&&T){const lt=local(T,side);const kx=clamp(lt.x-FD.tight,5.5,Math.max(la.x,5.5));anchors.set(p.id,point(kx,lt.y+(34-lt.y)*.1,side));fdRef.set(p.id,kx);}
      else{const nx=Math.max(5.5,la.x-FD.m*fF);anchors.set(p.id,point(nx,la.y,side));fdRef.set(p.id,nx);}}
     m.fdropN=(m.fdropN??0)+1;}}
   // cover2: when an attacker confronts the back line, the nearest defender engages and the neighbouring defender drops behind him (goal-side, towards the centre) instead of holding the flat line, so one beaten defender is not a 1v1
   const cov2=new Set();
   if(m.f48?.cover2&&!att&&o){const C=P.cover2,lo=local(o,side),bk=back.filter(p=>!p.air&&!p.slideState&&p!==o);
    if(bk.length>=3&&lo.x<lineB+C.reach&&lo.x>6){const eng=bk.slice().sort((u,v)=>d(u,o)-d(v,o))[0];
     if(d(eng,o)<C.engage){const le=local(eng,side),cv=bk.filter(p=>p!==eng).sort((u,v)=>Math.abs(local(u,side).y-le.y)-Math.abs(local(v,side).y-le.y))[0];
      if(cv&&Math.abs(local(cv,side).y-le.y)<C.maxLat){anchors.set(cv.id,point(Math.max(5.5,le.x-C.depth),le.y+(34-le.y)*C.inside,side));cov2.add(cv.id);m.cover2N=(m.cover2N??0)+1;}}}}
   const active=own.filter(p=>p!==o&&!busy.has(p.id)&&!p.air&&!p.slideState&&m.t>=(p.recoverUntil??0)&&!((m.f48?.combo||m.f48?.pat)&&m.combo48&&m.combo48.team===side&&m.combo48.runner===p.id&&m.t<m.combo48.until)),used=[];
   for(const p of own){p.track41=null;p.floor48=(g7('floor')&&back.includes(p)&&bx>18)?lineB-1.5:null;}
   const future=es.map(e=>predict(e,.8));
   if(!att&&o){const ps=tac(m,side,'pressStart',.55),int=tac(m,side,'intensity',.6),inZone=local(o,side).x<=35+70*Math.min(1,ps+(trig?.25:0))||Math.abs(o.y-34)>26||m.t-(o.controlAt??m.t)>3;
    const order=(g7('lead')&&leader?active.filter(p=>p!==leader):active).slice().sort((a,b)=>eta(a,o)-eta(b,o));const press=order[0];
    if(press&&inZone&&eta(press,o)<1.4+2.8*int+(trig?1.2:0)+(m.f48?.dpress&&press.pressing!=null?P.dpress.eta*dg(press.pressing+(press.leadD??0)-aRef(o,'press'))/25:0)+(m.f48?.rtr?P.settings.q.pressK*sOf(m,press,'press'):0)){const q=local(o,side);press.target={...point(q.x-.7,q.y,side),task:'press',speedCap:7.2};press.track41={kind:'press'};used.push(press.target);active.splice(active.indexOf(press),1);
     const second=order.slice(1).find(p=>active.includes(p)&&(!back.includes(p)||local(o,side).x<30));
     if(second&&eta(second,o)<3.5+(trig?1:0)){const kind=(int>.75||trig)?'press':'cover',G={x:side?105:0,y:34},k=6/Math.max(6,d(o,G));const q2=kind==='press'?point(q.x-1.5,q.y+(local(second,side).y<q.y?-1.5:1.5),side):{x:o.x+(G.x-o.x)*k,y:o.y+(G.y-o.y)*k};
      second.target={...q2,task:kind,speedCap:kind==='press'?7.2:speedRule(d(second,q2))+1.5};second.track41={kind};used.push(second.target);active.splice(active.indexOf(second),1);}}}
   const marks=new Map();
   if(!att){const threats=es.filter(e=>e!==o&&e!==holder&&e.role!=='GK').sort((a,b)=>option(source,b,team,[])-option(source,a,team,[]));
    // stmark: the opposing striker is always marked. Inside the reach of the centre-backs the nearest CB follows him goal-side,
    // when he drops further in front of the line a defensive midfielder takes him over (hysteresis avoids flip-flopping)
    if(m.f48?.stmark){const SM=P.tactics.stMark,S=(m.stMark48??=[{},{}])[side];
     for(const T of es.filter(e=>e.role==='ST'&&e!==o&&e!==holder)){const tx=local(T,side).x,ty=local(T,side).y,cbs=active.filter(p=>p.role==='CB'),mids=active.filter(p=>SM.midRoles.includes(p.role));
      let kind=S.kind??'cb';if(kind==='cb'&&tx>lineB+SM.cbRange+SM.handoffGap)kind='mid';else if(kind==='mid'&&tx<lineB+SM.cbRange-SM.handoffGap)kind='cb';S.kind=kind;
      let mk=null;if(kind==='cb'&&cbs.length)mk=cbs.slice().sort((u,v)=>Math.abs(local(u,side).y-ty)-Math.abs(local(v,side).y-ty))[0];
      if(!mk&&mids.length)mk=mids.slice().sort((u,v)=>(d(u,T)-(u.role==='CM'?0:SM.dmBonus))-(d(v,T)-(v.role==='CM'?0:SM.dmBonus)))[0];
      if(!mk&&cbs.length)mk=cbs[0];
      if(mk)marks.set(mk.id,T);}}
    // centre-backs take the most dangerous central forward in their channel, goal-side
    for(const cb of active.filter(p=>p.role==='CB'&&!marks.has(p.id)&&!cov2.has(p.id)&&!(g7('lead')&&p===leader))){const a=anchors.get(cb.id);const e=threats.find(e=>![...marks.values()].includes(e)&&Math.abs(local(e,side).y-local(a,side).y)<12&&local(e,side).x<lineB+14&&['ST','W','AM'].includes(e.role));if(e)marks.set(cb.id,e);}
    if(F.fb)for(const fb of active.filter(p=>p.role==='FB'&&!cov2.has(p.id))){const a=anchors.get(fb.id);const e=threats.find(e=>![...marks.values()].includes(e)&&Math.abs(local(e,side).y-local(a,side).y)<11&&local(e,side).x<lineB+14&&local(e,side).x>lineB-6&&['W','AM'].includes(e.role));if(e)marks.set(fb.id,e);}
    const available=active.filter(p=>!back.includes(p)&&!marks.has(p.id));
    for(const e of threats){if(!available.length)break;if([...marks.values()].includes(e))continue;const p=available.slice().sort((a,b)=>d(anchors.get(a.id),e)-d(anchors.get(b.id),e))[0];if(d(anchors.get(p.id),e)>12)continue;marks.set(p.id,e);available.splice(available.indexOf(p),1);}}
   const fl=!!(F.shift&&!att&&!o&&m.intent?.receiver&&d(b,m.intent.q??b)>14);
   const limit=Math.max(52.5,local(source,side).x);const off=es.map(e=>local(e,side).x).sort((a,b)=>b-a)[1]??105;
   // fwd: forwards look for space instead of holding the anchor: gaps between the opposing back line, wide grid, weak leash
   let gaps=[];if(att&&m.f48?.fwd){const dl=es.filter(e=>e.role!=='GK').map(e=>({x:local(e,side).x,y:local(e,side).y})).sort((u,v)=>v.x-u.x).slice(0,4).sort((u,v)=>u.y-v.y);const lx=dl.map(e=>e.x),spread=lx.length?Math.max(...lx)-Math.min(...lx):0,avg=lx.length?lx.reduce((u,v)=>u+v,0)/lx.length:0;for(let i=0;i+1<dl.length;i++){gaps.push({x:(dl[i].x+dl[i+1].x)/2+3,y:(dl[i].y+dl[i+1].y)/2,w:dl[i+1].y-dl[i].y,pull:spread});gaps.push({x:avg-8,y:(dl[i].y+dl[i+1].y)/2,w:0,pocket:true});}
    // a defender that stepped out of the line leaves the space behind him: aim at the deepest defender's depth, in that defender's channel
    if(spread>3){const dMax=Math.max(...lx);for(const e of dl)if(dMax-e.x>3)gaps.push({x:dMax+2,y:e.y,w:8,pull:dMax-e.x});}}
   // psup: the ball holder's pass options (back / central / switch) are designated and the designated team-mates move to a spot where they can be played (open lane, free space, 2.8 m personal space)
   if(att&&m.f48?.dbg)(m.dbg48??={})[side]={line,lineB,limit,off,center,lf,bx,rsal:rs.al,depth,anc:Object.fromEntries(own.map(z=>[z.id,anchors.get(z.id)?local(anchors.get(z.id),side).x:null])),home:Object.fromEntries(own.map(z=>[z.id,local(z.home,side).x]))};
   const handled=new Set();
   if(att&&o&&m.f48?.psup&&o.role!==undefined){const PS=P.tactics.psup,lo=local(o,side),offBall=active.filter(z=>z!==o&&!['W','ST','AM'].includes(z.role)&&d(z,o)>=PS.minD&&d(z,o)<=PS.maxD&&local(z,side).x<=lo.x+6).sort((u,v)=>d(u,o)-d(v,o)).slice(0,PS.k);
    for(const r of offBall){let bs=null;for(const dd of PS.dists)for(const ag of PS.angs){const an=ag*Math.PI/180,spot=point(o.x+dd*(side?-1:1)*Math.cos(an),o.y+dd*Math.sin(an));
      if(spot.x<4||spot.x>101||spot.y<3||spot.y>65)continue;if(d(r,spot)>PS.maxMove)continue;if(m.f48?.nd&&r.role==='CB'&&Math.cos(an)>PS.cbMaxCos)continue;
      if(own.some(z=>z!==r&&z!==o&&d(z,spot)<PS.space)||used.some(z=>d(z,spot)<PS.space+1.2))continue;
      const nopp=Math.min(8,...es.filter(e=>e.role!=='GK').map(e=>d(predict(e,.8),spot)));if(nopp<PS.minFree)continue;
      const vx=spot.x-o.x,vy=spot.y-o.y,L2=vx*vx+vy*vy||1;let ln=6;for(const e of es){if(e.role==='GK')continue;const tt=Math.max(0,Math.min(1,((e.x-o.x)*vx+(e.y-o.y)*vy)/L2));ln=Math.min(ln,Math.hypot(o.x+tt*vx-e.x,o.y+tt*vy-e.y));}
      if(ln<PS.minLane)continue;const sc=ln+.8*nopp-.06*d(r,spot);if(!bs||sc>bs.sc)bs={spot,sc};}
     if(bs){r.target={...bs.spot,task:'offer',speedCap:PS.speed};used.push(bs.spot);handled.add(r.id);}}}
   for(const p of active){if(handled.has(p.id))continue;const a0=anchors.get(p.id),wd=p.traits?.width,a=wd?{...a0,y:clamp(34+(a0.y-34)*(1+.8*wd),3,65)}:a0;let best=null;const ZF1=m.f48?.zones&&p.role!=='GK'?zoneFn(p,att?'att':'def',own.filter(z=>['CB','FB'].includes(z.role)).length>=4?'4':'3',side):null;const zsh=m.f48?.dyn&&ZF1?center-(att?P.dyn.refA:P.dyn.refD):0,ZF=ZF1&&(zsh?(q=>{const u=local(q,side);return ZF1(point(u.x-zsh,u.y,side));}):ZF1),fa=ZF?ZF(a):1;let fw=att&&m.f48?.fwd&&['ST','W','AM'].includes(p.role);const SS=m.f48?.set&&att&&p.role!=='GK'?{side:sOf(m,p,'side'),half:sOf(m,p,'halfspace'),ov:sOf(m,p,'overlap'),un:sOf(m,p,'underlap'),br:sOf(m,p,'boxRun')}:null;if(SS&&p.role==='FB'&&(SS.ov>0||SS.un>0))fw=true;
    const candidates=[a,{x:p.x,y:p.y}];for(const dx of [-6,0,6])for(const dy of [-6,0,6])candidates.push(point(a.x+dx,a.y+dy));
    if(m.f48?.space&&att&&!fw&&!back.includes(p)&&p.role!=='GK'){const la=local(a,side);for(const dx of [-10,10])for(const dy of [-10,0,10])candidates.push(point(la.x+dx,la.y+dy,side));}
    if(fw){const la=local(a,side);for(const dx of [-10,-5,5,10,14,19,24])for(const dy of [-14,-7,0,7,14])candidates.push(point(la.x+dx,la.y+dy,side));if(m.f48?.free){const cap=Math.max(limit,off)-.5;for(const dx of [2,6,10,15,20,26])for(const yy of [8,17,26,34,42,51,60])candidates.push(point(Math.max(8,cap-dx),yy,side));}for(const g of gaps){const c=point(g.x,g.y,side);c.gapW=g.w;c.pull=g.pull??0;c.pocket=!!g.pocket;candidates.push(c);}}
    const marker=att?es.filter(e=>e.role!=='GK').sort((a,b)=>d(a,p)-d(b,p))[0]:null;const mate=att?own.filter(e=>e!==p&&e!==o&&['W','ST','AM'].includes(e.role)).sort((a,b)=>d(a,p)-d(b,p))[0]:null;const mark=marks.get(p.id);
    let markSpot=null;if(mark){const e=local(predict(mark,.5),side);markSpot=point(g7('floor')&&back.includes(p)&&bx>18?Math.max(e.x-1.6,lineB-1.5):(back.includes(p)&&(F.sync||p.role==='FB')?clamp(e.x-1.6,lineB-1.2,lineB+3.5):e.x-1.6),e.y+(34-e.y)*.15,side);if(m.f48?.stmark&&back.includes(p)){const lm=local(markSpot,side),cap=lineB+P.tactics.stMark.maxStep;if(lm.x>cap)markSpot=point(cap,lm.y,side);}candidates.push(markSpot);}
    for(const q of candidates){const u=local(q,side).x;if(att&&m.f48?.lane2&&p.role!=='GK'&&q!==a){const lq=local(q,side),ln=z=>Math.min(4,Math.floor(Math.max(0,z.y)/P.tactics.lane2.laneWidth));let nl=0,nh=0;for(const z of used){const lz=local(z,side);if(ln(lz)===ln(lq))nl++;if(Math.abs(lz.x-lq.x)<P.tactics.lane2.heightWindow)nh++;}if(o&&o!==p){const lo=local(o,side);if(ln(lo)===ln(lq))nl++;if(Math.abs(lo.x-lq.x)<P.tactics.lane2.heightWindow)nh++;}if(nl>=P.tactics.lane2.maxPerLane||nh>=P.tactics.lane2.maxSameHeight)continue;}
    if(att&&m.f48?.dyn&&!back.includes(p)&&p.role!=='GK'){const fg=p.dynGap??(p.role==='W'&&local(p.home,side).x<55?P.dyn.gap.CM:P.dyn.gap[p.role]);if(fg!==undefined&&u<Math.min(lineB+fg,Math.max(limit,off)-P.dyn.limitMargin))continue;}
    if(att&&m.f48?.lift&&p.role!=='GK'&&q!==a){const lq=local(q,side),cp=P.lift.cap[p.role];if(cp!==undefined&&lq.x>cp)continue;if(p.role==='W'&&bx>P.lift.wFrom){const mids=own.filter(e=>['CM','DLP','DM','AM'].includes(e.role)),mx=mids.length?mids.reduce((z,e)=>z+local(e,side).x,0)/mids.length:0;if(lq.x<mx+P.lift.wMargin)continue;}}
    if(att&&m.f48?.zone){const lq=local(q,side);
     if(p.role==='W'){const h=local(p.home,side),M=P.tactics.zone.wingerBase+P.tactics.zone.wingerWidthSlope*(1-tac(m,side,'width',.75));if((lq.x<P.tactics.zone.boxX||Math.abs(lq.y-34)>=P.tactics.zone.boxHalfY)&&(h.y<34?lq.y>34+M:lq.y<34-M))continue;}
     if(p.role==='ST'){const mids=own.filter(e=>['CM','DLP','DM','AM'].includes(e.role)),mx=mids.length?mids.reduce((z,e)=>z+local(e,side).x,0)/mids.length:0;if(bx>P.tactics.zone.stFloorBallX&&lq.x<mx+P.tactics.zone.stFloorMargin)continue;}}
    if(p.role==='CB'&&u>cbCap&&!(mark&&q===markSpot&&u<=cbCap+2))continue;if(back.includes(p)&&!(mark&&q===markSpot)){if(!att&&Math.abs(u-(fdRef.get(p.id)??lineB))>(F.sync?.6:2))continue;if(att&&p.role==='CB'&&u>lineB+3)continue;if(att&&p.role==='CB'&&m.f48?.bkx&&u<lineB-1)continue;if(att&&p.role==='FB'&&u<lineB+4)continue;}if(att&&local(q,side).x>Math.max(limit,off)-.5)continue;if(used.some(z=>d(z,q)<4))continue;if(att&&m.f48?.spread&&o&&p.role!=='GK'&&d(q,o)<P.tactics.spread.minBall)continue;
     let v;if(att){v=option(source,q,side,future,own.filter(e=>e!==p&&e!==o))*(m.f48?.space&&p.role!=='GK'?(local(q,side).x>=P.space.thirdX?1:P.space.wOpt):1)-(back.includes(p)&&m.f48?.nomove?0:.00045)*d(p,q)-(fw?(m.f48?.free?0:.0001):.0006)*d(a,q)-(m.f48?.dyn&&!fw&&p.role!=='GK'&&p.role!=='CB'?P.dyn.pull:0)*d(a,q);if(SS&&(SS.side||SS.half||SS.ov||SS.un||SS.br)){const lq=local(q,side),dyq=Math.abs(lq.y-34),Q=P.settings.q,wide=dyq>Q.laneWide,half=!wide&&dyq>Q.laneHalf;if(lq.x>50)v+=Q.laneK*(SS.side*wide+SS.half*half);if(p.role==='FB'&&lq.x>bx+3&&Math.sign(lq.y-34)===Math.sign(local(p.home,side).y-34))v+=Q.laneK*(Math.max(0,SS.ov)*wide+Math.max(0,SS.un)*half);if(['W','ST','AM','FB'].includes(p.role)&&lq.x>=Math.max(limit,off)-6)v+=Q.laneK*Math.max(0,SS.br);}if(fw&&m.f48?.free&&p.target&&d(p.target,q)<2.5)v+=.0005;if(fw&&q.gapW)v+=.004*Math.min(q.gapW,14)/14;if(fw&&q.pull>3)v+=.003*Math.min(q.pull,8)/8;if(marker&&mate&&d(marker,p)<5&&d(p,q)>2){const w=.35*(1-d(marker,p)/5),moved=future.map(e=>e.id===marker.id?Object.assign(Object.create(e),{x:e.x+(q.x-p.x)*w,y:e.y+(q.y-p.y)*w}):e);const dest=anchors.get(mate.id);v+=.35*Math.max(0,option(source,dest,side,moved)-option(source,dest,side,future));}const len=d(source,q);v-=.00035*Math.max(0,5-len);if(['CB','DLP'].includes(p.role))v-=.001*Math.max(0,local(q,side).x-bx);if(p.role==='ST'&&!fw)v-=.0008*Math.max(0,local(a,side).x-local(q,side).x);}
     else{v=-.0006*d(a,q)-.00025*d(p,q);if(mark)v-=.0035*Math.max(0,d(q,mark)-1.5);for(const e of es){if(e===o||e.role==='GK')continue;const threat=option(source,e,team,[]),base=Math.min(8,...used.map(z=>d(z,e))),gain=Math.max(0,base-d(q,e));v+=threat*gain*.16*(m.f48?.rtr?1+P.settings.q.defK*sOf(m,p,'defWork'):1);}}
     if(m.f48?.space&&att&&p.role!=='GK'&&!(mark&&q===markSpot)){const SPc=P.space;let c=SPc.sat;for(const e of es){if(e.role==='GK')continue;const pe=predict(e,.8),dd=d(pe,q),fx=Math.cos(e.face??0),fy=Math.sin(e.face??0),cs=dd>.1?(fx*(q.x-pe.x)+fy*(q.y-pe.y))/dd:1,eff=dd*(1+SPc.back*Math.max(0,-cs));if(eff<c)c=eff;}v+=SPc.k*Math.min(1,c/SPc.sat);
      if(o){const dh=d(q,o),lq2=local(q,side),lo2=local(o,side);if(dh<SPc.holderMin&&lq2.x<lo2.x+SPc.runAhead)v-=SPc.kh*(SPc.holderMin-dh)/SPc.holderMin;let ln=SPc.laneSat;const vx=q.x-o.x,vy=q.y-o.y,L2=vx*vx+vy*vy||1;for(const e of es){if(e.role==='GK')continue;const tt=Math.max(0,Math.min(1,((e.x-o.x)*vx+(e.y-o.y)*vy)/L2));ln=Math.min(ln,Math.hypot(o.x+tt*vx-e.x,o.y+tt*vy-e.y));}v+=SPc.kl*Math.min(1,ln/SPc.laneSat);}
      let dm=SPc.mateMin;for(const z of used){const dz=d(z,q);if(dz<dm)dm=dz;}if(dm<SPc.mateMin)v-=SPc.km*(SPc.mateMin-dm)/SPc.mateMin;}
     if(m.f48?.rtr&&p.role!=='GK'&&!(mark&&q===markSpot)){const sh=sOf(m,p,'hold');if(sh)v-=P.settings.q.holdK*sh*d(a,q);if(att){const sa=sOf(m,p,'attack');if(sa)v+=P.settings.q.atkK*sa*(local(q,side).x-local(a,side).x)/10;}}
     if(ZF&&!(mark&&q===markSpot))v-=P.zones.k*(1-Math.min(1,ZF(q)/Math.max(fa,P.zones.minRef)));
     if(!best||v>best.v)best={q,v};}
    let q=best?.q??a;if(att&&local(q,side).x>Math.max(limit,off)-.5){const u=local(q,side);q=point(Math.max(1,Math.max(limit,off)-.5),u.y,side);}
    const marking=!att&&mark&&d(q,mark)<3;
    const urgent=!att&&o&&(m.counter||local(o,side).x<40)&&behindBall(p,o,side);
    if(att&&m.f48?.dbg){const R=(m.dbg48s??={})[p.role]??={n:0,stay:0,nearA:0,far:0};R.n++;if(q.x===p.x&&q.y===p.y)R.stay++;else if(d(q,a)<8)R.nearA++;if(d(p,a)>12)R.far++;}
    p.target={...q,task:att?'support':marking?'mark':'block',speedCap:urgent?7.2:marking?Math.min(7.2,2.6+.55*d(p,q)):Math.min(fl&&d(p,q)>6?6:99,speedRule(d(p,q))+(fl&&d(p,q)>6?1.5:0))};if(marking)p.track41={kind:'mark',id:mark.id};if(!att&&m.f48?.rec&&back.includes(p)&&bx<local(p,side).x-P.rec.gap)p.target.speedCap=Math.max(p.target.speedCap,P.rec.cap);if(!att&&dropMode&&back.includes(p)&&p.target.task==='block'&&local(p,side).x>local(p.target,side).x+1.5)p.target.speedCap=Math.max(p.target.speedCap,P.drop.cap);if(att&&m.f48?.lift&&p.role!=='GK'&&local(q,side).x-local(p,side).x>P.lift.catchGap)p.target.speedCap=Math.max(p.target.speedCap,P.lift.catchSpeed);if(fw&&d(p,q)>3)p.target.speedCap=Math.max(p.target.speedCap,Math.min(7.2,2.5+.5*d(p,q)));if(att&&m.f48?.spread&&o&&p.role!=='GK'&&d(p,o)<P.tactics.spread.minBall)p.target.speedCap=Math.max(p.target.speedCap,P.tactics.spread.flee);used.push(q);}
   if(!att&&m.f48?.dsp)for(const p of active){if(back.includes(p)&&p.target&&p.target.task==='block'&&local(p,side).x>local(p.target,side).x+P.tactics.retreat.gap)p.target.speedCap=Math.max(p.target.speedCap,Math.min(P.tactics.retreat.vmax,P.tactics.retreat.a+P.tactics.retreat.b*d(p,p.target)));}
   if(!att&&m.f48?.trans&&o&&m.counter&&m.t-(m.phaseStart??-99)<P.trans.window){const TR=P.trans,act=own.filter(p=>!p.air&&!p.slideState);
    const presser=act.slice().sort((u,v)=>eta(u,o)-eta(v,o))[0];
    if(presser&&eta(presser,o)<TR.pressEta+(m.f48?.dpress&&presser.pressing!=null?P.dpress.eta*dg(presser.pressing+(presser.leadD??0)-aRef(o,'press'))/25:0)){const q=predict(o,.3);presser.target={x:q.x,y:q.y,task:'press',speedCap:TR.cap};}
    const bxl=local(o,side).x,rec=act.filter(p=>p!==presser&&local(p,side).x>bxl-2).sort((u,v)=>local(u,side).x-local(v,side).x);
    rec.forEach((p,i)=>{const lp=local(p,side),tx=Math.max(6,bxl-TR.depth-TR.step*i);p.target={...point(Math.min(tx,lp.x),34+(lp.y-34)*TR.compress,side),task:'block',speedCap:TR.cap};});}
   if(m.f48?.sep){const SP=P.tactics.sep,ok=new Set(['support','block','offer','penetrate','overlap']);for(const p of own){if(p.role==='GK'||p===o||!p.target||!ok.has(p.target.task))continue;let ax=0,ay=0,n=0,dm=SP.d;for(const z of own){if(z===p||z.role==='GK')continue;const dd=d(p,z);if(dd<SP.d){const w=(SP.d-dd)/SP.d;ax+=(p.x-z.x)/(dd||.1)*w;ay+=(p.y-z.y)/(dd||.1)*w;n++;if(dd<dm)dm=dd;}}if(!n)continue;const L=Math.hypot(ax,ay)||1,push=SP.d+.8-dm;p.target={...p.target,x:clamp(p.target.x+ax/L*push,1,104),y:clamp(p.target.y+ay/L*push,1,67),speedCap:Math.max(p.target.speedCap,SP.flee)};if(SP.nudge&&dm<SP.hard&&!p.air&&!p.slideState){const k=Math.min(SP.nudge,SP.hard-dm);p.x=clamp(p.x+ax/L*k,1,104);p.y=clamp(p.y+ay/L*k,1,67);}}}
   // dsprint: a defender the ball carrier has already passed turns and sprints at full speed to the goal side of him (instead of back-pedalling at line-keeping speed)
   if(!att&&m.f48?.dsprint&&o&&o.role!=='GK'){const DS=P.dsprint,lo=local(o,side);if(lo.x<DS.xMax){for(const p of active.filter(z=>z.role!=='GK'&&local(z,side).x>lo.x+DS.gap&&d(z,o)<DS.range).sort((u,v)=>d(u,o)-d(v,o)).slice(0,DS.n)){const vm=p.vmax43??8.2,tc=Math.min(DS.lead,d(p,o)/vm);p.target={x:clamp(o.x+o.vx*tc,1,104),y:clamp(o.y+o.vy*tc,1,67),task:'cover',speedCap:vm};m.dsprintN=(m.dsprintN??0)+1;}}}
   // shoulder: an opposing runner sprints at the back line -> the nearest back defender does not back-pedal: he runs to the goal-side shoulder of the runner, turns with him and fights for the ball (strength duel: see grip)
   if(!att&&m.f48?.shoulder&&o&&o.role!=='GK'){const SH=P.shoulder,Gp=local({x:side?0:105,y:34},side),taken=new Set();
    const runners=es.filter(e=>e.role!=='GK'&&e!==o&&!e.air).map(e=>({e,l:local(e,side),v:Math.hypot(e.vx,e.vy)})).filter(r=>r.v>=SH.vmin&&(local({x:r.e.x+r.e.vx,y:r.e.y+r.e.vy},side).x-r.l.x)/r.v<-SH.dir&&r.l.x>lineB-SH.behind&&r.l.x<lineB+SH.ahead).sort((u,v)=>u.l.x-v.l.x).slice(0,SH.n);
    for(const r of runners){const cand=active.filter(p=>back.includes(p)&&!taken.has(p.id)&&p.target?.task!=='mark'&&d(p,r.e)<SH.reach).sort((u,v)=>d(u,r.e)-d(v,r.e))[0];if(!cand)continue;taken.add(cand.id);
     const pr=predict(r.e,SH.lead),lp=local(pr,side),vm=cand.vmax43??8.2;cand.target={...point(Math.max(1,lp.x-SH.gap),lp.y+(34-lp.y)*SH.inside*.25,side),task:'shoulder',speedCap:vm};m.shoulderN=(m.shoulderN??0)+1;}}
   if(F.sync){const grp=active.filter(p=>back.includes(p)&&p.target&&['block','support'].includes(p.target.task));grp.forEach(p=>{let c=p.target.speedCap+lineV;if(!att&&local(p,side).x>line+3)c=Math.max(c,Math.min(6.8,2.5+.6*d(p,p.target)));p.target.speedCap=clamp(c,1.2,6.8);});}
   if(att&&o)runs40(m,o,own,es,off);
   const g=m.p.find(p=>p.team===side&&p.role==='GK');if(g&&g!==o&&!busy.has(g.id))g.target={...keeperSpot(source,side,m.f48?.gksweep?backLine(m,side):null),task:'keeper',speedCap:5};
  }}
}

// gkup: while a keeper holds the ball in open play everybody (both teams) moves to the long goal-kick layout around the halfway line (applied after all overlays)
export function applyGkUp(m){const o=m.owner;if(!m.f48?.gkup||!o||o.role!=='GK')return;const cl=(v,a,b)=>Math.max(a,Math.min(b,v));for(const p of m.p){if(p.role==='GK')continue;const h=p.team?105-p.home.x:p.home.x,u=cl(52.5+(h-41)*.65,25,77);p.target={x:p.team?105-u:u,y:p.home.y,task:'gkup',speedCap:7.2};}}
