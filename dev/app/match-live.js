/* One persistent match dialog; deterministic replay remains in the engine. */
(() => {
 const original=window.legendApi, labels={width:'측면 활용',dribble:'과감한 돌파',cross:'크로스 중심',short_pass:'짧은 패스',shoot:'적극적인 슈팅',possession:'볼 소유 유지',defense:'수비 지원',free:'자유로운 플레이'}, actions={pass:'패스',shot:'슈팅',cross:'크로스',dribble:'드리블',carry:'볼 운반',clear:'걷어내기'}, zones=['수비 지역','중원','공격 지역','페널티 박스'], lanes=['왼쪽','중앙','오른쪽'];
 let el, fixture, stats={}, lastStats={}, lastMinute=0, seen=0, speed=2, paused=false, skipFeed=false, lastScore=[0,0], matchInfo={}, log=[], mode='normal', appliedMode='normal', choiceCancel=null, phase='preview', energy=null;
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 function mount(){if(el)return;el=document.createElement('section');el.className='match-live';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.innerHTML='<div class="match-live-panel"><header class="ml-header"></header><div class="ml-grid"><aside class="ml-rosterL"></aside><aside class="ml-pitchbox"><div class="ml-pf"><svg class="ml-pitch" viewBox="0 0 105 68" preserveAspectRatio="none"></svg><aside class="ml-teamstats"></aside><aside class="ml-analysis"></aside><aside class="ml-threat"></aside></div></aside><aside class="ml-rosterR"></aside><section class="ml-center"></section><aside class="ml-location"></aside><div class="ml-choice-overlay" hidden></div></div><div class="ml-toolbar"></div><section class="ml-fulltime-report" aria-label="경기 결과 리포트" hidden></section><footer class="ml-result-footer" hidden><span role="status" aria-live="polite"></span><button type="button" class="ml-result-toggle" hidden>중계 기록</button><button type="button" class="ml-result-next">다음으로</button></footer><div class="ml-effect" hidden></div></div>';document.body.append(el);}
 const get=s=>el.querySelector(s);
 function location(p){
  const active=p.kind==='choice' && p.zone!=null;
  const palette={pass:{high:'#287e4b',medium:'#75bd91',low:'#b2dbc0',unknown:'#647c70'},move:{high:'#bd5c12',medium:'#e58c3b',low:'#f5cba3',unknown:'#897562'}};
  const cells=[];
  for(let z=3;z>=0;z--)for(let l=0;l<3;l++){
   const current=(active||p.kind==='broadcast')&&z===p.zone&&l===p.lane;
   const opts=active?(p.options||[]).map((o,i)=>({...o,n:i+1})).filter(o=>o.zone===z&&o.lane===l&&['pass','cross','dribble','carry'].includes(o.action)):[];
   const chips=opts.map(o=>{const type=['pass','cross'].includes(o.action)?'pass':'move',h=o.hint||'',level=h.endsWith('높음')?'high':h.endsWith('낮음')?'low':h==='성공 보통'?'medium':'unknown';return `<span class="ml-zone-option" style="background:${palette[type][level]};color:${level==='high'||level==='unknown'?'#fff':'#182534'}" title="${esc(h)}">${o.n} ${actions[o.action]}</span>`;}).join('');
   cells.push(`<div class="ml-zone-cell${current?' current':''}"><span class="ml-zone-id">${l+1}-${z+1}${current?' · 현재':''}</span><div class="ml-zone-options">${chips}</div></div>`);
  }
  return `<div class="ml-zone-direction">공격 방향 ↑</div><div class="ml-zone-map">${cells.join('')}<svg class="ml-field-lines" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="#d1e0d5" stroke-width=".7"><path d="M1 1H99V139H1Z M1 70H99 M22 1V22H78V1 M22 139V118H78V139 M37 1V8H63V1 M37 139V132H63V139"/><ellipse cx="50" cy="70" rx="12" ry="12"/></g></svg></div><div class="ml-zone-legend">${active?'노랑 현재 · 녹색 패스 · 주황 이동':p.kind==='broadcast'?'현재 공격 지역':'개입 장면 대기 중'}</div>`;
 }
 function situation(p){const score=p.score||[],state=score.length===2?(score[0]===score[1]?'동점':score[0]>score[1]?'리드':'열세'):'', opts=[...new Set((p.options||[]).map(o=>actions[o.action]||o.action))];return `${lanes[p.lane]||''} ${zones[p.zone]||''}에서 볼을 처리할 상황입니다. ${state?`현재 ${score.join(':')} ${state}입니다. `:''}${p.counter_phase?'역습 전개 중입니다. ':''}${p.pressure!=null?`상대 압박은 ${p.pressure>=.7?'강함':p.pressure>=.4?'보통':'약함'} 수준입니다. `:''}${p.compact_block?'상대가 밀집 수비 중입니다. ':''}${opts.length?opts.join(' · ')+' 선택이 가능합니다.':''}`; }
 function buttons(items,popup=false,allowAuto=false){
  return new Promise(resolve=>{
   const root=popup?get('.ml-choice-overlay .ml-choice-card'):get('.ml-center');
   const div=document.createElement('div');div.className='match-live-choices';root.append(div);let done=false;
   const finish=value=>{
    if(done)return;done=true;choiceCancel=null;
    div.querySelectorAll('button').forEach(x=>x.disabled=true);
    if(popup){get('.ml-choice-overlay').hidden=true;get('.ml-choice-overlay').innerHTML='';header(lastMinute,lastScore,'경기 진행');get('.ml-feed-state').textContent='경기 진행 중…';}
    resolve(value);
   };
   if(allowAuto)choiceCancel=()=>finish(-1);
   items.forEach(([label,value,hint])=>{
    const b=document.createElement('button'),txt=document.createElement('span');txt.textContent=label;b.append(txt);
    if(hint){const note=document.createElement('small');note.className='ml-choice-hint';note.textContent=hint;note.dataset.level=hint.endsWith('높음')?'high':hint.endsWith('낮음')?'low':hint.includes('보통')?'medium':'unknown';b.append(note);}
    b.onclick=()=>finish(value);div.append(b);
   });
  });
 }
 async function celebrate(next){for(const [key,label] of [['goals','GOAL!'],['assists','ASSIST!']]){const n=Number(next[key]||0),old=Number(lastStats[key]||0);for(let i=old+1;i<=n;i++){const fx=get('.ml-effect');fx.hidden=false;fx.className='ml-effect '+(key==='assists'?'assist':'goal');fx.textContent=key==='goals'&&i===3?'HAT-TRICK!':label;await wait(1050);fx.hidden=true;}}lastStats={...next};}
 function teamLogo(name,id){return (typeof clubLogo==='function' ? clubLogo(id||(typeof clubIdOf==='function'?clubIdOf(name):undefined),'logo-xs',name):'')+esc(name);}
 function renderStats(p){
 const personal=(key)=>p.kind==='result'&&stats[key]==null&&stats.minutes!==0?'—':stats[key]||0;
 const t=p.team_stats||(p.kind==='briefing'?[{},{}]:null), num=(a,k)=>Number(a[k]||0), pct=(a,b)=>b?Math.round(100*a/b):0;
 const rows=[['점유율','possession_seconds'],['슈팅','shots'],['유효슈팅','on_target'],['패스','passes'],['패스 성공률','completed'],['코너킥','corners'],['드리블 시도','dribbles'],['드리블 성공','dribble_success'],['드리블 실패','dribble_failed'],['태클','tackles'],['파울','fouls']];
 get('.ml-teamstats').innerHTML='<h3>팀 경기기록</h3>'+(!t?'<small>기록 제공 없음</small>':rows.map(([label,k])=>{let a=num(t[0],k),b=num(t[1],k),suffix='';if(k==='possession_seconds'){const total=a+b;a=pct(a,total);b=total?100-a:0;suffix='%';}if(k==='completed'){a=pct(a,num(t[0],'passes'));b=pct(b,num(t[1],'passes'));suffix='%';}const share=a+b?a/(a+b):.5;return `<div class="ml-statrow"><div><b>${a}${suffix}</b><span>${label}</span><b>${b}${suffix}</b></div><i><em style="width:${share*100}%"></em></i></div>`;}).join(''));
 const threat=p.threat||[], events=p.xg_events||[], max=Math.max(1,...threat.flat());
 const bars=threat.map((v,i)=>v.map((n,j)=>`<rect x="${i*2}" y="${j?30:30-27*n/max}" width="1.6" height="${27*n/max}" fill="${j?'#cf8b85':'#91b9df'}"/>`).join('')).join('');
 const sums=[0,0];const peak=Math.max(.1,...[0,1].map(j=>events.filter(e=>e[1]===j).reduce((a,e)=>a+e[2],0)));const lines=[0,1].map(j=>{let d='M24 100';for(const [minute,side,xg] of events){if(side!==j)continue;sums[j]+=xg;d+=`H${24+minute*1.7}V${100-90*sums[j]/peak}`;}d+=`H${24+Math.min(90,lastMinute)*1.7}`;return `<path d="${d}" fill="none" stroke="${j?'#cf8b85':'#91b9df'}" stroke-width="1.8"/>`;}).join('');
 get('.ml-threat').innerHTML=!p.threat&&p.kind==='result'?'<h3>공격 위협도</h3><small>기록 미수집</small>':`<h3>공격 위협도</h3><svg viewBox="0 0 180 60" preserveAspectRatio="none" class="ml-chart"><path d="M0 30H180" stroke="#53647a"/>${bars}</svg><div class="ml-axis"><span>0′</span><span>45′</span><span>90′</span></div>`; get('.ml-analysis').innerHTML=`<h3>팀 누적 xG ${p.xg_events?sums.map(x=>x.toFixed(1)).join(' : '):'—'}</h3><svg viewBox="0 0 180 115" preserveAspectRatio="none" class="ml-chart ml-xg"><g fill="#aab9cb" font-size="8">${[0,.5,1].map(v=>`<path d="M24 ${100-90*v}H177" stroke="#53647a" stroke-dasharray="2 3"/><text x="1" y="${103-90*v}">${(peak*v).toFixed(1)}</text>`).join('')}<text x="24" y="112">0′</text><text x="95" y="112">45′</text><text x="163" y="112">90′</text></g>${lines}</svg><h3>개인 경기기록</h3><div class="ml-personstats">${[['골',personal('goals')],['도움',personal('assists')],['슈팅',personal('shots')],['유효',personal('on_target')],['패스',`${personal('completed')}/${personal('passes')}`],['드리블',`${personal('dribble_success')}/${personal('dribbles')}`],['태클',`${personal('tackle_success')}/${personal('tackles')}`],['평점',p.kind==='result'?(stats.rating_sum==null?'—':Number(Number(stats.rating_sum).toFixed(1))):'—'],['체력',energy==null?'—':Math.round(energy*100)+'%']].map(([k,v])=>`<div>${k} <b>${v}</b></div>`).join('')}</div>`; const analysis=get('.ml-analysis');const heading=analysis.querySelectorAll('h3')[1];const personalPanel=analysis.querySelector('.ml-personstats');analysis.prepend(heading,personalPanel);
 }
 function matchCard(p,preview){
  const n=v=>v==null?'—':typeof v==='number'?Number(v.toFixed(1)):esc(v);
  const club=(id,name)=> (typeof clubLogo==='function'?clubLogo(id,'logo-xs',name):'')+esc(name||'—');
  const row=(k,v)=>`<div class="ml-report-row"><span>${k}</span><b>${n(v)}</b></div>`;
  const meta=`<p class="ml-report-meta">${esc(p.date||'')} · ${esc(typeof compName==='function'?compName(p.competition||''):p.competition||'')}${preview&&p.home!=null?' · '+(p.home?'홈':'원정'):''}</p>`;
  const teams=`<div class="ml-report-score"><b>${club(p.team_id,p.team||data.club)}</b><strong>${preview?'VS':(p.score||[]).join(' : ')}</strong><b>${club(p.opponent_id,p.opponent)}</b></div>`;
  if(preview){
   const ins=(p.instructions||[]).map(x=>esc(labels[x]||x)).join(' · ')||'별도 지시 없음';
   const sel=p.selection==='starter'?'선발':p.selection==='bench'?'교체 명단':p.selection==='absent'?'미출전 · 관전':'경기 명단';
   return `<div class="ml-prev"><h2>경기 시작 · 프리뷰</h2>${meta}${teams}<div class="ml-prev-grid"><aside class="ml-prev-r">${rosterHtml(p,0)}</aside><div class="ml-prev-mid"><svg viewBox="0 0 105 68" preserveAspectRatio="xMidYMid meet">${pitchSvg(p)}</svg><p class="ml-prev-info"><b>${esc(p.formation||'')}</b> vs <b>${esc(p.opp_formation||'')}</b> · ${sel}</p><p class="ml-prev-ins">감독 지시: ${ins}</p></div><aside class="ml-prev-r">${rosterHtml(p,1)}</aside></div></div>`;
  }
  const st=p.stats||{},t=p.team_stats,r=p.report;
  const teamLabels=[['슈팅','shots'],['유효슈팅','on_target'],['패스','passes'],['패스 성공','completed'],['코너킥','corners'],['드리블 시도','dribbles'],['드리블 성공','dribble_success'],['드리블 실패','dribble_failed'],['태클','tackles'],['파울','fouls']];
  const teamRows=Array.isArray(t)?teamLabels.filter(([,k])=>t[0]?.[k]!=null&&t[1]?.[k]!=null).map(([label,k])=>row(label,t[0][k]+' : '+t[1][k])).join(''):'';
  const personal=[['출전 시간','minutes'],['골','goals'],['도움','assists'],['슈팅','shots'],['유효슈팅','on_target'],['패스','passes'],['패스 성공','completed'],['드리블','dribbles'],['드리블 성공','dribble_success'],['드리블 실패','dribble_failed'],['돌파 중 피파울','dribble_fouled'],['태클','tackles'],['태클 성공','tackle_success'],['평점','rating_sum']].filter(([,k])=>st[k]!=null).map(([label,k])=>row(label,st[k])).join('');
  const assessments=r?[['전술',r.tactics],['판단',r.judgment],['실행',r.execution],['종합',r.score]].filter(([,v])=>v!=null).map(([k,v])=>row(k,v)).join(''):'';
  return `<h2>경기 결과 리포트</h2>${meta}${teams}<div class="ml-report-columns"><section><h3>팀 기록</h3>${teamRows||'<p>팀 세부 기록 미수집</p>'}</section><section><h3>개인 기록</h3>${personal||'<p>기록 미수집</p>'}</section><section><h3>감독 평가</h3>${assessments||'<p>별도 평가 없음</p>'}</section></div>`;
 }
 function resetFixture(p){
  const id=p.key.split(/:(?:briefing|choice|broadcast|halftime|result):/)[0];
  if(id!==fixture){get('.ml-result-footer').hidden=true;get('.ml-result-next').onclick=null;get('.ml-result-toggle').hidden=true;get('.ml-result-toggle').onclick=null;get('.ml-fulltime-report').hidden=true;get('.ml-fulltime-report').innerHTML='';el.classList.remove('ml-final-report-view');fixture=id;stats={};lastStats={};lastMinute=0;seen=0;log=[];lastScore=[0,0];skipFeed=false;paused=false;matchInfo={};mode=appliedMode='normal';phase='preview';energy=null;choiceCancel=null;}
  matchInfo={...matchInfo,...Object.fromEntries(Object.entries(p).filter(([k,v])=>['team','opponent','team_id','opponent_id','selection','lineup','scripted','date','competition','home','formation','opp_lineup','opp_formation'].includes(k)&&v!=null))};
 }
 function header(minute,score,state='경기 진행'){
  lastMinute=Math.min(90,Math.floor(minute||0));lastScore=score||lastScore;
  get('.ml-header').innerHTML=`<span class="ml-hstat">${esc(state)}</span><div class="ml-hctr"><span>${teamLogo(matchInfo.team||data?.club||'우리 팀',matchInfo.team_id)}</span><div class="ml-hscore"><strong>${lastScore.join(' : ')}</strong><small>${lastMinute}′</small></div><span>${teamLogo(matchInfo.opponent||'상대 팀',matchInfo.opponent_id)}</span></div><progress max="90" value="${lastMinute}"></progress>`;
 }
 const modes={auto:'자동 플레이',highlights:'하이라이트 · 5회',normal:'일반 · 10회',detailed:'상세 · 20회',all:'전체'};
 function updateToolbar(){
  const bar=get('.ml-toolbar');
  if(!bar.children.length){
   bar.innerHTML='<label class="ml-mode-label">개입 빈도 <select aria-label="개입 빈도">'+Object.entries(modes).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label><small class="ml-mode-state"></small><div class="ml-speed-group"><button data-speed="1">1×</button><button data-speed="2">2×</button><button data-speed="4">4×</button></div><button data-pause>일시정지</button><button data-skip>중계 스킵</button>';
   bar.querySelector('select').onchange=e=>{mode=e.target.value;updateToolbar();if(mode==='auto'&&choiceCancel)choiceCancel();};
   bar.querySelectorAll('[data-speed]').forEach(b=>b.onclick=()=>{speed=+b.dataset.speed;updateToolbar();});
   bar.querySelector('[data-pause]').onclick=()=>{paused=!paused;if(paused)skipFeed=false;updateToolbar();};
   bar.querySelector('[data-skip]').onclick=()=>{skipFeed=!skipFeed;paused=false;updateToolbar();};
  }
  const disabled=phase==='finished';
  const select=bar.querySelector('select');
  select.value=matchInfo.scripted?'auto':mode;
  select.disabled=disabled||!!matchInfo.scripted;
  bar.querySelector('.ml-mode-state').textContent=disabled?'경기 종료':matchInfo.scripted?'관전 / 고정 경기':mode!==appliedMode?'다음 진행부터 적용':'';
  bar.querySelectorAll('[data-speed]').forEach(b=>{b.classList.toggle('active',+b.dataset.speed===speed);b.disabled=disabled;});
  const pause=bar.querySelector('[data-pause]'),skip=bar.querySelector('[data-skip]');
  pause.textContent=paused?'재개':'일시정지';pause.classList.toggle('active',paused);pause.disabled=disabled;
  skip.textContent=skipFeed?'스킵 해제':'중계 스킵';skip.classList.toggle('active',skipFeed);skip.disabled=disabled;
 }
 function kickoffView(p){
  phase='kickoff';el.classList.add('ml-report-view');el.classList.add('ml-kickoff-view');
  get('.ml-center').innerHTML='<div class="ml-kickoff"><img src="app/sns/stadium.webp" alt="축구 경기장"><div class="ml-kickoff-caption"><p class="ml-report-meta">'+esc(p.date||'')+' · '+esc(typeof compName==='function'?compName(p.competition||''):p.competition||'')+'</p><div class="ml-kickoff-score"><span>'+teamLogo(matchInfo.team||'우리 팀',matchInfo.team_id)+'</span><strong>0 : 0</strong><span>'+teamLogo(matchInfo.opponent||'상대 팀',matchInfo.opponent_id)+'</span></div><h2>경기 시작 준비 중</h2><p>선수들이 그라운드에 입장합니다.</p><div class="ml-loading" role="status" aria-label="경기 계산 중"></div></div></div>';
 }
 // ---- 라이브 화면: 양쪽 명단 + 어두운 피치(포메이션)와 오버레이 ----
 const FPOS={GK:[.05,.5],LB:[.2,.86],LWB:[.24,.88],CB:[.18,.5],RB:[.2,.14],RWB:[.24,.12],DM:[.34,.5],CDM:[.34,.5],CM:[.46,.5],LM:[.52,.86],RM:[.52,.14],AM:[.58,.5],CAM:[.58,.5],LW:[.68,.86],RW:[.68,.14],ST:[.78,.5],CF:[.78,.5],SS:[.7,.5]};
 const spreadY={CB:[.34,.66],CM:[.28,.72],DM:[.36,.64],ST:[.36,.64],AM:[.3,.7]};
 function shape(lineup){
  const cnt={},idx={};(lineup||[]).forEach(x=>cnt[x.position]=(cnt[x.position]||0)+1);
  return (lineup||[]).map(x=>{const b=FPOS[x.position]||[.45,.5];let y=b[1];const n=cnt[x.position];if(n>1){const [lo,hi]=spreadY[x.position]||[.3,.7],i=idx[x.position]=(idx[x.position]??-1)+1;y=n===1?.5:lo+(hi-lo)*i/(n-1);}return {...x,fx:b[0],fy:y};});
 }
 function rosterHtml(p,side){
  const rows=(side?p.opp_lineup:p.lineup)||[],nm=side?p.opponent:(p.team||data?.club),id=side?p.opponent_id:p.team_id,fm=side?p.opp_formation:p.formation;
  return `<h3>${teamLogo(nm||'',id)}</h3><small>${esc(fm||'')}</small>`+(rows.length?rows.map(x=>`<div class="ml-ros${x.hero?' ml-hero':''}"><span>${esc(x.position||'')}</span>${esc(x.name||'—')}</div>`).join(''):'<p class="ml-none">명단 정보 없음</p>');
 }
 function pitchSvg(p, showPlayers=true){
  const A=shape(p.lineup).map(q=>({...q,x:q.fx*52.5*.96,y:q.fy*68})),B=shape(p.opp_lineup).map(q=>({...q,x:105-q.fx*52.5*.96,y:68-q.fy*68}));
  const dot=(q,c)=>`<circle cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="2.3" fill="${q.hero?'#ffd24a':c}" fill-opacity=".85" stroke="#fff" stroke-width=".3"/><text x="${q.x.toFixed(1)}" y="${(q.y+.8).toFixed(1)}" font-size="2" fill="#fff" text-anchor="middle" font-weight="700">${esc(q.position||'')}</text><text x="${q.x.toFixed(1)}" y="${(q.y+4.9).toFixed(1)}" font-size="2.2" fill="#cfe0f0" text-anchor="middle">${esc(String(q.name||'').split(' ').pop().slice(0,8))}</text>`;
  return `<rect width="105" height="68" fill="#13251d"/><g fill="none" stroke="#2e5242" stroke-width=".35"><rect x=".4" y=".4" width="104.2" height="67.2"/><path d="M52.5 0V68"/><circle cx="52.5" cy="34" r="9.15"/><rect x=".4" y="13.8" width="16.5" height="40.4"/><rect x="88.1" y="13.8" width="16.5" height="40.4"/><rect x=".4" y="24.8" width="5.5" height="18.4"/><rect x="99.1" y="24.8" width="5.5" height="18.4"/></g>`+ (showPlayers?A.map(q=>dot(q,'#3b82f6')).join('')+B.map(q=>dot(q,'#e24b4b')).join(''):'');
 }
 function renderRosters(){
  get('.ml-rosterL').innerHTML=rosterHtml(matchInfo,0);get('.ml-rosterR').innerHTML=rosterHtml(matchInfo,1);get('.ml-pitch').innerHTML=pitchSvg(matchInfo,false);
 }
 function feedView(){
  phase='live';el.classList.remove('ml-report-view','ml-kickoff-view');
  const c=get('.ml-center');
  if(!get('.ml-feed')){
   c.innerHTML='<div class="ml-feed-title"><h3>실시간 경기 중계</h3><small class="ml-feed-state"></small></div><div class="ml-feed" role="log" aria-live="polite"></div>';
   log.forEach(renderLine);
  }
  get('.ml-feed-state').textContent=matchInfo.selection==='absent'?'미출전 · 관전 중':'경기 중';
  el.classList.toggle('ml-absent',matchInfo.selection==='absent');renderRosters();
  updateToolbar();
 }
 function renderLine(line){const f=get('.ml-feed');if(!f)return;const row=document.createElement('div');row.className='ml-feed-line '+(line.tone||'');const tm=document.createElement('small');tm.textContent=line.minute==null?'—':Math.floor(line.minute)+"′";const msg=document.createElement('span');msg.textContent=line.text;row.append(tm,msg);f.prepend(row);while(f.children.length>30)f.lastChild.remove();}
 function addLine(minute,text,tone){const line={minute,text,tone};log.push(line);if(log.length>30)log.shift();renderLine(line);}
 function actor(e,recipient=false){const who=recipient?e.target:e.actor;
  if(who?.hero)return who.name||matchInfo.lineup?.find(x=>x.hero)?.name||'플레이어';
  if(who?.name)return who.name;
  const side=e.side===0?'우리 팀':'상대 팀';
  // Slot names can change after substitutions; only use an exact roster ID when available.
  const player=e.side===0&&who?.id?matchInfo.lineup?.find(x=>x.id===who.id):null;
  return player?.name||side+' 선수';
 }
 function describe(e){
  const name=actor(e),target=actor(e,true),act=actions[e.action]||e.action;
  if(e.action==='shot'){
   const prefix=e.setpiece?'코너킥에서 슈팅!':e.big?'결정적인 찬스! '+name+'의 슈팅!':name+'의 슈팅!';
   const outcome={goal:e.side===0?'GOAL! 득점합니다!':'실점! 상대 팀이 득점합니다.',saved:'골키퍼가 막아냅니다!',blocked:'수비수가 슈팅을 차단합니다.',missed:'유효 슈팅으로 이어지지 않습니다.'}[e.outcome]||'';
   return [[prefix,e.big?'chance':''],[outcome,e.outcome==='goal'?(e.side===0?'goal':'conceded'):e.big?'chance':''],...(e.corner?[['코너킥이 선언됩니다.','']]:[])];
  }
  const result=e.outcome==='complete'?(e.action==='dribble'?'수비수를 제치고 돌파 성공!':e.action==='carry'?'공을 지키며 전진합니다.':target+'에게 연결됩니다.'):({intercepted:'상대가 공을 가로챕니다.',tackled:'상대 태클에 공을 빼앗깁니다.',lost:'공을 빼앗깁니다.',foul:'상대의 파울입니다.',held:'돌파하지 못하고 공을 지킵니다.'}[e.outcome]||'');
  return [[name+' · '+act+'!',e.manual?'personal':''],[result,e.manual?'personal':'']];
 }
 async function pacing(ms){let elapsed=0;while(!skipFeed&&lastMinute<90&&phase!=='finished'&&elapsed<ms){await wait(40);if(!paused)elapsed+=40*speed;}while(paused&&!skipFeed&&lastMinute<90&&phase!=='finished')await wait(40);}
 async function playFeed(p){
  const entries=p.live_events||[];
  feedView();header(lastMinute,lastScore);if(!seen)get('.ml-location').innerHTML='<h3>경기 위치</h3>'+location({});
  if(!seen&&lastMinute===0)renderStats({kind:'briefing'});
  for(const e of entries.slice(seen)){
   const lines=describe(e);
   header(e.minute,lastScore);
   if(e.zone!=null){get('.ml-location').innerHTML='<h3>경기 위치</h3>'+location({kind:'broadcast',zone:e.side===0?e.zone:3-e.zone,lane:e.side===0?e.lane:2-e.lane});}
   for(let i=0;i<lines.length;i++){if(i===1){header(e.minute,e.score);if(e.team_stats)renderStats({team_stats:e.team_stats,threat:(p.threat||[]).map((v,i)=>i<Math.floor(e.minute)?v:[0,0]),xg_events:(p.xg_events||[]).filter(x=>x[0]<=e.minute)});}if(lines[i][0])addLine(e.minute,...lines[i]);await pacing(e.manual||e.outcome==='goal'?1100:520);}
   seen++;
  }
  if(p.story_timeline?.length&&!entries.length){
   for(const e of p.story_timeline){const t=e.event==='goal'?(e.side==='team'?'스토리 경기 · 우리 팀 득점':'스토리 경기 · 상대 득점'):e.event==='substitution'?'스토리 경기 · 교체':null;if(t){addLine(e.minute,t,e.event==='goal'?(e.side==='team'?'goal':'conceded'):'');await pacing(1000);}}
  }
  if(p.stats)stats=p.stats;if(p.energy!=null)energy=p.energy;
  header(p.minute??lastMinute,p.score||lastScore,p.kind==='choice'?'개입 대기':p.kind==='halftime'?'하프타임':p.kind==='result'?'경기 종료':'경기 진행');
  renderStats(p);
 }
 function finishView(p){
  phase='finished';paused=false;updateToolbar();
  const c=get('.ml-center'), st=p.stats||{},r=p.report;
  const rows=r?[['전술',r.tactics],['판단',r.judgment],['실행',r.execution],['종합',r.score]].filter(([,v])=>v!=null).map(([k,v])=>'<span>'+k+' <b>'+esc(Number(Number(v).toFixed(1)))+'</b></span>').join(''):'별도 평가 없음';
  const summary=document.createElement('section');summary.className='ml-finish-summary';
  summary.innerHTML='<h3>경기 결과 리포트</h3><div class="ml-finish-facts">'+(st.minutes!=null?'출전 '+esc(Number(Number(st.minutes).toFixed(1)))+'분':'출전 기록 미수집')+' · '+(st.rating_sum!=null?'평점 '+esc(Number(Number(st.rating_sum).toFixed(1))):'평점 —')+'</div><h3>감독 평가</h3><div class="ml-finish-facts">'+rows+'</div>';
  c.prepend(summary);
  get('.ml-feed-title h3').textContent='경기 중계 기록';
  get('.ml-feed-state').textContent='경기 종료';
  if(!p.live_events?.length&&!p.story_timeline?.length)addLine(90,'세부 중계 기록 미수집','');
  const end=(p.live_events||[]).at(-1);
  get('.ml-location').innerHTML='<h3>마지막 중계 위치</h3>'+location(end?.zone!=null?{kind:'broadcast',zone:end.side===0?end.zone:3-end.zone,lane:end.side===0?end.lane:2-end.lane}:{});
 }
 // The engine has already calculated this fixture. The advance control must
 // not depend on the scrollable feed, graph rendering or the pause state.
 async function presentResult(p){
  const footer=get('.ml-result-footer'),button=get('.ml-result-next'),toggle=get('.ml-result-toggle'),report=get('.ml-fulltime-report'),message=footer.querySelector('span');
  footer.hidden=false;toggle.hidden=true;report.hidden=true;el.classList.remove('ml-final-report-view');
  button.disabled=false;button.textContent='경기 결과 보기';
  message.textContent='남은 중계 재생 중';
  button.onclick=()=>{skipFeed=true;paused=false;button.disabled=true;message.textContent='경기 종료 처리 중…';};
  try{
   await playFeed(p);
  }catch(e){
   console.error('Match feed rendering failed',e);
   window.legendSave?.note('경기 중계 결과',e.message);
  }
  // Reserve the independent next button; final report rendering cannot block it.
  phase='finished';paused=false;choiceCancel=null;
  get('.ml-choice-overlay').hidden=true;get('.ml-effect').hidden=true;
  button.disabled=false;button.textContent='다음으로';
  message.textContent='경기 종료 · 결과 확정';
  const proceed=new Promise(resolve=>{
   button.onclick=()=>{
    if(button.disabled)return;
    button.disabled=true;toggle.disabled=true;button.textContent='반영 중…';message.textContent='경기 결과 및 주간 기록 반영 중…';
    resolve(0);
   };
  });
  try{
   header(p.minute??90,p.score||lastScore,'경기 종료');
   if((p.live_events||[]).length||p.story_timeline?.length)addLine(90,'경기 종료','personal');
   finishView(p);
  }catch(e){
   console.error('Match feed summary failed',e);
   window.legendSave?.note('경기 중계 요약',e.message);
  }
  // Show the full report automatically in its own viewport, not a small
  // summary inside the scrolling commentary. The live grid remains intact.
  try{
   report.innerHTML=matchCard({...matchInfo,...p},false);
  }catch(e){
   console.error('Match full-time report failed',e);
   window.legendSave?.note('경기 결과 화면',e.message);
   report.innerHTML='<h2>경기 결과 리포트</h2><p>최종 스코어</p><strong>'+esc((p.score||lastScore).join(' : '))+"</strong><p>세부 기록을 표시할 수 없습니다.</p>";
  }
  el.classList.remove('ml-report-view','ml-kickoff-view');
  const showReport=on=>{
   report.hidden=!on;
   el.classList.toggle('ml-final-report-view',on);
   toggle.textContent=on?'중계 기록':'경기 결과 리포트';
  };
  showReport(true);
  toggle.hidden=false;toggle.disabled=false;toggle.onclick=()=>showReport(report.hidden);
  lastStats={...stats};
  const answer=await proceed;
  // 결과 반영은 주간 전체를 다시 계산하므로 기기에 따라 오래 걸린다: 경과 시간을 보여 멈춘 것이 아님을 알린다
  let prog=null;const onProg=e=>{prog=e.detail;};window.addEventListener('legend-matchprogress',onProg);
  const t0=Date.now(),tick=setInterval(()=>{if(!message.isConnected){clearInterval(tick);window.removeEventListener('legend-matchprogress',onProg);return;}const sec=Math.round((Date.now()-t0)/1000);message.textContent='경기 결과 및 주간 기록 반영 중… '+sec+'초'+(prog&&prog.total?' · 경기 계산 '+Math.min(prog.done,prog.total)+'/'+prog.total:'')+' (기기에 따라 1분 이상 걸릴 수 있습니다)';},1000);
  try{header(p.minute??90,p.score||lastScore,'결과 반영 중');}catch(e){console.warn(e);}
  return answer;
 }
 async function present(p){
  mount();resetFixture(p);
  if(p.match_mode)appliedMode=p.match_mode;
  if(p.kind==='briefing'){
   el.classList.add('ml-report-view');el.classList.remove('ml-kickoff-view');phase='preview';
   get('.ml-center').innerHTML=matchCard(p,true);
   const result=await buttons([['경기 시작',0]]);
   kickoffView(p);
   // Ensure the image/status can paint before initiating the next worker request.
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   return result;
  }
  if(p.kind==='result')return presentResult(p);
  await playFeed(p);
  header(p.minute??lastMinute,p.score||lastScore,p.kind==='choice'?'개입 대기':p.kind==='halftime'?'하프타임':'경기 진행');
  if(p.zone!=null)get('.ml-location').innerHTML='<h3>현재 플레이 위치</h3>'+location(p);
  if(!skipFeed)await celebrate(stats);else lastStats={...stats};
  if(p.kind==='broadcast'){
   get('.ml-feed-state').textContent='경기 진행 중…';
   await pacing(350);
   return 0;
  }
  if(p.kind==='choice'){
   // Cancel an unplayed manual choice if automatic play was selected during the feed.
   if(mode==='auto'){header(lastMinute,lastScore,'경기 진행');return -1;}
   const overlay=get('.ml-choice-overlay');overlay.hidden=false;
   overlay.innerHTML='<div class="ml-choice-card" role="dialog" aria-label="플레이어 개입"><h3>플레이어 개입 · '+lastMinute+'분</h3><p>'+esc(situation(p))+'</p><small>감독 지시: '+(p.instructions||[]).map(x=>esc(labels[x]||x)).join(' · ')+'</small></div>';
   return buttons(p.options.map((o,i)=>{const target=p.lineup?.[o.target];return [`${i+1}. ${actions[o.action]||o.action} · ${zones[o.zone]||''} ${lanes[o.lane]||''}${o.target==null?'':` · ${target?.name||'이름 미등록'}${target?.position?' ('+target.position+')':''}`}`,i,o.hint];}),true,true);
  }
  const overlay=get('.ml-choice-overlay');overlay.hidden=false;overlay.innerHTML='<div class="ml-choice-card" role="dialog" aria-label="하프타임 감독 지시"><h3>하프타임 감독 지시</h3><p>'+(p.instructions||[]).map(x=>esc(labels[x]||x)).join(' · ')+'</p></div>';
  return buttons([['계속',0]],true);
 }
 window.__mlPresent=present;
 window.legendApi=async(path,body)=>{
  if(path!=='advance'||!body||body.play_match!==true)return original(path,body);
  const answers=[];
  try{
   while(true){
    // Keep the initial mode fixed; changes are recorded at replay boundaries.
    const result=await original(path,{...body,match_mode:'normal',match_answers:answers});
    if(!result.match_pending)return result;
    const p=result.match_pending;
    if(answers.some(a=>a.key===p.key))throw new Error('경기 진행 응답이 반복됐습니다. 주간 진행을 다시 시도하세요.');
    if(p.kind==='match2d'){if(el){el.remove();el=null;fixture=null;}const data=await window.legendMatch2D(p);answers.push({key:p.key,choice:0,data});continue;}
    const choice=await present(p);
    answers.push({key:p.key,choice,...(!matchInfo.scripted&&p.kind!=='result'?{next_mode:mode}:{})});
   }
  }finally{el?.remove();el=null;fixture=null;}
 };
})();
