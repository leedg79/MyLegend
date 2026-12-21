/* One persistent match dialog; deterministic replay remains in the engine. */
(() => {
 const original=window.legendApi, labels={width:'측면 활용',dribble:'과감한 돌파',cross:'크로스 중심',short_pass:'짧은 패스',shoot:'적극적인 슈팅',possession:'볼 소유 유지',defense:'수비 지원',free:'자유로운 플레이'}, actions={pass:'패스',shot:'슈팅',cross:'크로스',dribble:'드리블',carry:'볼 운반',clear:'걷어내기'}, zones=['수비 지역','중원','공격 지역','페널티 박스'], lanes=['왼쪽','중앙','오른쪽'];
 let el, fixture, stats={}, lastStats={}, lastMinute=0;
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 function mount(){if(el)return;el=document.createElement('section');el.className='match-live';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.innerHTML='<div class="match-live-panel"><header class="ml-header"></header><div class="ml-grid"><aside class="ml-teamstats"></aside><aside class="ml-analysis"></aside><aside class="ml-threat"></aside><main class="ml-center"></main><aside class="ml-location"></aside></div><div class="ml-effect" hidden></div></div>';document.body.append(el);}
 const get=s=>el.querySelector(s);
 function location(p){
  const active=p.kind==='choice' && p.zone!=null;
  const palette={pass:{high:'#287e4b',medium:'#75bd91',low:'#b2dbc0',unknown:'#647c70'},move:{high:'#bd5c12',medium:'#e58c3b',low:'#f5cba3',unknown:'#897562'}};
  const cells=[];
  for(let z=3;z>=0;z--)for(let l=0;l<3;l++){
   const current=active&&z===p.zone&&l===p.lane;
   const opts=active?(p.options||[]).map((o,i)=>({...o,n:i+1})).filter(o=>o.zone===z&&o.lane===l&&['pass','cross','dribble','carry'].includes(o.action)):[];
   const chips=opts.map(o=>{const type=['pass','cross'].includes(o.action)?'pass':'move',h=o.hint||'',level=h.endsWith('높음')?'high':h.endsWith('낮음')?'low':h==='성공 보통'?'medium':'unknown';return `<span class="ml-zone-option" style="background:${palette[type][level]};color:${level==='high'||level==='unknown'?'#fff':'#182534'}" title="${esc(h)}">${o.n} ${actions[o.action]}</span>`;}).join('');
   cells.push(`<div class="ml-zone-cell${current?' current':''}"><span class="ml-zone-id">${l+1}-${z+1}${current?' · 현재':''}</span><div class="ml-zone-options">${chips}</div></div>`);
  }
  return `<div class="ml-zone-direction">공격 방향 ↑</div><div class="ml-zone-map">${cells.join('')}<svg class="ml-field-lines" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="#d1e0d5" stroke-width=".7"><path d="M1 1H99V139H1Z M1 70H99 M22 1V22H78V1 M22 139V118H78V139 M37 1V8H63V1 M37 139V132H63V139"/><ellipse cx="50" cy="70" rx="12" ry="12"/></g></svg></div><div class="ml-zone-legend">${active?'노랑 현재 · 녹색 패스 · 주황 이동':'개입 장면 대기 중'}</div>`;
 }
 function situation(p){const score=p.score||[],state=score.length===2?(score[0]===score[1]?'동점':score[0]>score[1]?'리드':'열세'):'', opts=[...new Set((p.options||[]).map(o=>actions[o.action]||o.action))];return `${lanes[p.lane]||''} ${zones[p.zone]||''}에서 볼을 처리할 상황입니다. ${state?`현재 ${score.join(':')} ${state}입니다. `:''}${p.counter_phase?'역습 전개 중입니다. ':''}${p.pressure!=null?`상대 압박은 ${p.pressure>=.7?'강함':p.pressure>=.4?'보통':'약함'} 수준입니다. `:''}${p.compact_block?'상대가 밀집 수비 중입니다. ':''}${opts.length?opts.join(' · ')+' 선택이 가능합니다.':''}`; }
 function buttons(items){return new Promise(resolve=>{const root=get('.ml-center');const div=document.createElement('div');div.className='match-live-choices';root.append(div);let done=false;items.forEach(([label,value,hint])=>{const b=document.createElement('button');const txt=document.createElement("span");txt.textContent=label;b.append(txt);if(hint){const note=document.createElement('small');note.className='ml-choice-hint';note.textContent=hint;note.dataset.level=hint.endsWith('높음')?'high':hint.endsWith('낮음')?'low':hint.includes('보통')?'medium':'unknown';b.append(note);}b.onclick=()=>{if(done)return;done=true;div.querySelectorAll('button').forEach(x=>x.disabled=true);root.innerHTML='<p class="ml-running">경기 진행 중…</p>';resolve(value);};div.append(b);});});}
 async function celebrate(next){for(const [key,label] of [['goals','GOAL!'],['assists','ASSIST!']]){const n=Number(next[key]||0),old=Number(lastStats[key]||0);for(let i=old+1;i<=n;i++){const fx=get('.ml-effect');fx.hidden=false;fx.className='ml-effect '+(key==='assists'?'assist':'goal');fx.textContent=key==='goals'&&i===3?'HAT-TRICK!':label;await wait(1050);fx.hidden=true;}}lastStats={...next};}
 function teamLogo(name){return (typeof clubLogo==='function' ? clubLogo(typeof clubIdOf==='function'?clubIdOf(name):undefined,'logo-xs',name):'')+esc(name);}
 function renderStats(p){
 const t=p.team_stats||(p.kind==='briefing'?[{},{}]:null), num=(a,k)=>Number(a[k]||0), pct=(a,b)=>b?Math.round(100*a/b):0;
 const rows=[['점유율','possession_seconds'],['슈팅','shots'],['유효슈팅','on_target'],['패스','passes'],['패스 성공률','completed'],['코너킥','corners'],['태클','tackles'],['파울','fouls']];
 get('.ml-teamstats').innerHTML='<h3>팀 경기기록</h3>'+(!t?'<small>기록 제공 없음</small>':rows.map(([label,k])=>{let a=num(t[0],k),b=num(t[1],k),suffix='';if(k==='possession_seconds'){const total=a+b;a=pct(a,total);b=total?100-a:0;suffix='%';}if(k==='completed'){a=pct(a,num(t[0],'passes'));b=pct(b,num(t[1],'passes'));suffix='%';}const share=a+b?a/(a+b):.5;return `<div class="ml-statrow"><div><b>${a}${suffix}</b><span>${label}</span><b>${b}${suffix}</b></div><i><em style="width:${share*100}%"></em></i></div>`;}).join(''));
 const threat=p.threat||[], events=p.xg_events||[], max=Math.max(1,...threat.flat());
 const bars=threat.map((v,i)=>v.map((n,j)=>`<rect x="${i*2}" y="${j?30:30-27*n/max}" width="1.6" height="${27*n/max}" fill="${j?'#cf8b85':'#91b9df'}"/>`).join('')).join('');
 const sums=[0,0];const peak=Math.max(.1,...[0,1].map(j=>events.filter(e=>e[1]===j).reduce((a,e)=>a+e[2],0)));const lines=[0,1].map(j=>{let d='M24 100';for(const [minute,side,xg] of events){if(side!==j)continue;sums[j]+=xg;d+=`H${24+minute*1.7}V${100-90*sums[j]/peak}`;}d+=`H${24+Math.min(90,lastMinute)*1.7}`;return `<path d="${d}" fill="none" stroke="${j?'#cf8b85':'#91b9df'}" stroke-width="1.8"/>`;}).join('');
 get('.ml-threat').innerHTML=`<h3>공격 위협도</h3><svg viewBox="0 0 180 60" preserveAspectRatio="none" class="ml-chart"><path d="M0 30H180" stroke="#53647a"/>${bars}</svg><div class="ml-axis"><span>0′</span><span>45′</span><span>90′</span></div>`; get('.ml-analysis').innerHTML=`<h3>누적 xG ${t?sums.map(x=>x.toFixed(1)).join(' : '):'—'}</h3><svg viewBox="0 0 180 115" preserveAspectRatio="none" class="ml-chart ml-xg"><g fill="#aab9cb" font-size="8">${[0,.5,1].map(v=>`<path d="M24 ${100-90*v}H177" stroke="#53647a" stroke-dasharray="2 3"/><text x="1" y="${103-90*v}">${(peak*v).toFixed(1)}</text>`).join('')}<text x="24" y="112">0′</text><text x="95" y="112">45′</text><text x="163" y="112">90′</text></g>${lines}</svg><h3>개인 경기기록</h3><div class="ml-personstats">${[['골',stats.goals||0],['도움',stats.assists||0],['슈팅',stats.shots||0],['유효',stats.on_target||0],['패스',`${stats.completed||0}/${stats.passes||0}`],['드리블',`${stats.dribble_success||0}/${stats.dribbles||0}`],['태클',`${stats.tackle_success||0}/${stats.tackles||0}`],['평점',p.kind==='result'?(stats.rating_sum??'—'):'—'],['체력',p.energy==null?'—':Math.round(p.energy*100)+'%']].map(([k,v])=>`<div>${k} <b>${v}</b></div>`).join('')}</div>`; const analysis=get('.ml-analysis');const heading=analysis.querySelectorAll('h3')[1];const personal=analysis.querySelector('.ml-personstats');analysis.prepend(heading,personal);
 }
 function matchCard(p,preview){
  const n=v=>v==null?'—':typeof v==='number'?Number(v.toFixed(1)):esc(v);
  const club=(id,name)=> (typeof clubLogo==='function'?clubLogo(id,'logo-xs',name):'')+esc(name||'—');
  const row=(k,v)=>`<div class="ml-report-row"><span>${k}</span><b>${n(v)}</b></div>`;
  const meta=`<p class="ml-report-meta">${esc(p.date||'')} · ${esc(typeof compName==='function'?compName(p.competition||''):p.competition||'')}${preview&&p.home!=null?' · '+(p.home?'홈':'원정'):''}</p>`;
  const teams=`<div class="ml-report-score"><b>${club(p.team_id,p.team||data.club)}</b><strong>${preview?'VS':(p.score||[]).join(' : ')}</strong><b>${club(p.opponent_id,p.opponent)}</b></div>`;
  if(preview){
   const lineup=(p.lineup||[]).filter(x=>x.name).map(x=>`<span class="${x.hero?'ml-hero':''}">${esc(x.position)} · ${esc(x.name)}</span>`).join('');
   return `<h2>경기 시작 · 프리뷰</h2>${meta}${teams}<div class="ml-report-columns"><section><h3>경기 정보</h3>${row('명단',p.selection==='starter'?'선발':p.selection==='bench'?'교체 명단':'경기 명단')}${row('포메이션',p.formation)}</section><section><h3>감독 지시</h3><p>${(p.instructions||[]).map(x=>esc(labels[x]||x)).join(' · ')||'별도 지시 없음'}</p></section><section><h3>선발 명단</h3><div class="ml-lineup">${lineup||'명단 정보 없음'}</div></section></div>`;
  }
  const st=p.stats||{},t=p.team_stats,r=p.report;
  const teamRows=t?['shots','on_target','passes','completed','corners','fouls'].filter(k=>t[0]?.[k]!=null&&t[1]?.[k]!=null).map(k=>row(({shots:'슈팅',on_target:'유효슈팅',passes:'패스',completed:'패스 성공',corners:'코너킥',fouls:'파울'})[k],t[0][k]+' : '+t[1][k])).join(''):'<p>팀 세부 기록 미수집</p>';
  const personal=[['출전 시간','minutes'],['골','goals'],['도움','assists'],['슈팅','shots'],['유효슈팅','on_target'],['패스','passes'],['패스 성공','completed'],['평점','rating_sum']].filter(([k,v])=>st[v]!=null).map(([k,v])=>row(k,st[v])).join('');
  return `<h2>경기 결과 리포트</h2>${meta}${teams}<div class="ml-report-columns"><section><h3>팀 기록</h3>${teamRows}</section><section><h3>개인 기록</h3>${personal||'<p>기록 미수집</p>'}</section><section><h3>감독 평가</h3>${r?[['전술','tactics'],['판단','judgment'],['실행','execution'],['종합','score']].filter(([k,v])=>r[v]!=null).map(([k,v])=>row(k,r[v])).join(''):'<p>별도 평가 없음</p>'}</section></div>`;
 }
 async function present(p){mount();el.classList.toggle("ml-report-view",["briefing","result"].includes(p.kind));const id=p.key.split(/:(?:briefing|choice|halftime|result):/)[0];if(id!==fixture){fixture=id;stats={};lastStats={};lastMinute=0;}if(p.stats)stats=p.stats;if(p.kind==='briefing'||p.kind==='result'){get('.ml-center').innerHTML=matchCard(p,p.kind==='briefing');if(p.kind==='result'&&!p.scripted)await celebrate(stats);return buttons([[p.kind==='briefing'?'경기 시작':'다음으로',0]]);}lastMinute=Math.floor(p.minute??lastMinute);get('.ml-header').innerHTML=`<span>${teamLogo(data?.club||'우리 팀')}</span><strong>${(p.score||[0,0]).join(' : ')}</strong><span>${teamLogo(p.opponent||'상대 팀')}</span><small>${lastMinute}′ · ${esc(p.kind==='result'?'경기 종료':p.kind==='halftime'?'하프타임':'경기 진행')}</small><progress max="90" value="${lastMinute}"></progress>`;renderStats(p);get('.ml-location').innerHTML=`<h3>현재 플레이 위치</h3>${location(p)}`;await celebrate(stats);const center=get('.ml-center');if(p.kind==='choice'){center.innerHTML=`<h3>${lastMinute}분 · ${zones[p.zone]||''} ${lanes[p.lane]||''}</h3><p>${esc(situation(p))}</p><small>감독 지시: ${(p.instructions||[]).map(x=>esc(labels[x]||x)).join(' · ')}</small>`;return buttons(p.options.map((o,i)=>{const target=p.lineup?.[o.target];return [`${i+1}. ${actions[o.action]||o.action} · ${zones[o.zone]||''} ${lanes[o.lane]||''}${o.target==null?'':` · ${target?.name||'이름 미등록'}${target?.position?' ('+target.position+')':''}`}`,i,o.hint];}));}center.innerHTML=`<h3>${({briefing:'경기 전 감독 지시',halftime:'하프타임 감독 지시',result:p.scripted?'경기 종료':'경기 종료 · 감독 평가'})[p.kind]||''}</h3><p>${p.report?`전술 ${p.report.tactics} · 판단 ${p.report.judgment} · 실행 ${p.report.execution} · 종합 ${p.report.score}`:(p.instructions||[]).map(x=>esc(labels[x]||x)).join(' · ')}</p>`;return buttons([['계속',0]]);}
 window.legendApi=async(path,body)=>{
  if(path!=='advance'||!body||body.play_match!==true)return original(path,body);
  const answers=[];let mode='normal',modeChosen=false;
  try{
   while(true){
    const result=await original(path,{...body,match_mode:mode,match_answers:answers});
    if(!result.match_pending)return result;
    const p=result.match_pending;
    if(!modeChosen&&p.kind==='briefing'&&!p.scripted){
     mount();fixture=p.key.split(/:(?:briefing|choice|halftime|result):/)[0];stats={};lastStats={};lastMinute=0;el.classList.add('ml-report-view');get('.ml-center').innerHTML=matchCard(p,true)+'<h3>경기 진행 방식 선택 · 경기 시작</h3>';
     mode=await buttons([['일반 · 10회','normal'],['자동','auto'],['하이라이트 · 5회','highlights'],['상세 · 20회','detailed'],['전체','all']]);
     modeChosen=true;answers.push({key:p.key,choice:0});
    }else answers.push({key:p.key,choice:await present(p)});
   }
  }finally{el?.remove();el=null;fixture=null;}
 };
})();
