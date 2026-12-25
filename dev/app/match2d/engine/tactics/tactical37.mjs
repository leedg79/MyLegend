import {clamp,d,local,point,shapeStats,eta,option,state,predict} from '../core/common35.mjs';
export class Tactical37{
 plan(m,throwIn=null){const o=throwIn?m.p.find(p=>p.id===throwIn.taker):m.owner,b=m.ball,holder=o??m.p.find(p=>p.id===m.intent?.receiver),team=holder?.team??m.p.find(p=>p.id===b.last)?.team??0,source=throwIn??o??(holder?m.intent?.q??b:b);
 if(m.t<(m.planAt??0)&&m.planTeam===team)return;m.planAt=m.t+.5;m.planTeam=team;
 for(const side of [0,1]){const own=m.p.filter(p=>p.team===side&&p.role!=='GK'),es=m.p.filter(p=>p.team!==side),att=side===team,bx=local(source,side).x,by=local(source,side).y,stats=shapeStats[clamp(Math.floor(local(source,team).x/17.5),0,5)],width=att?stats.a_widthy:stats.d_widthy,depth=att?stats.a_widthx:stats.d_widthx;
 const center=att?clamp(bx+5,depth/2+3,105-depth/2-3):clamp(bx-12,depth/2+3,105-depth/2-3);
 const anchors=new Map(own.map(p=>{const h=local(p.home,side);if(throwIn)return [p.id,throwIn.origins.get(p.id)];return [p.id,point(center+(h.x-41)/44*depth,34+(h.y-34)/51*width+(att?.15:.32)*(by-34),side)];}));
 const active=own.filter(p=>p!==o&&!p.air&&!p.slideState&&m.t>=(p.recoverUntil??0)),used=[],future=es.map(e=>predict(e,.8));
 if(!throwIn&&!att&&o){const press=active.slice().sort((a,b)=>eta(a,o)-eta(b,o))[0];if(press&&eta(press,o)<3.5){const q=local(o,side);press.target={...point(q.x- .7,q.y,side),task:'press',speedCap:7.2};used.push(press.target);active.splice(active.indexOf(press),1);}}
 const limit=Math.max(52.5,local(source,side).x,...[0]);const off=es.map(e=>local(e,side).x).sort((a,b)=>b-a)[1]??105;
 for(const p of active){const a=anchors.get(p.id);let best=null;
 const candidates=[a,{x:p.x,y:p.y}];for(const dx of [-6,0,6])for(const dy of [-6,0,6])candidates.push(point(a.x+dx,a.y+dy));
 for(const q of candidates){if(!throwIn&&att&&local(q,side).x>Math.max(limit,off)+.05)continue;if(used.some(z=>d(z,q)<4)||throwIn&&(!att&&d(q,source)<2.3||att&&d(q,source)>25&&d(p,source)<25))continue;
 let v;if(att){v=option(source,q,side,future)-.00045*d(p,q)-.0006*d(a,q);const len=d(source,q);v-=.00035*Math.max(0,5-len);if(!throwIn&&['CB','DLP'].includes(p.role))v-=.001*Math.max(0,local(q,side).x-bx);}
 else{v=-.0006*d(a,q)-.00025*d(p,q);for(const e of es){if(e===o||e.role==='GK')continue;const threat=option(source,e,team,[]),base=Math.min(8,...used.map(z=>d(z,e))),gain=Math.max(0,base-d(q,e));v+=threat*gain*.16;}}
 if(!best||v>best.v)best={q,v};}
 const q=best?.q??a;p.target={...q,task:att?'support':'block',speedCap:clamp(2+d(p,q)*.65,2,7.2)};used.push(q);}
 const g=m.p.find(p=>p.team===side&&p.role==='GK');if(!throwIn&&g&&g!==o)g.target={...point(clamp(3+bx*.065,3,9),34+(by-34)*.12,side),task:'keeper',speedCap:5};
 }}
}
