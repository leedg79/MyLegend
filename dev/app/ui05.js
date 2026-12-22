
(function(){
'use strict';
const arr=x=>Array.isArray(x)?x:[], arg=x=>esc(JSON.stringify(String(x))), demo=()=>document.documentElement.dataset.uiDemo==='true';
const sample=(real,fake)=>real??(demo()?fake:null);
const panel5=(t,b)=>'<section class="panel col u5-panel"><h2>'+t+'</h2><div class="u5-scroll">'+b+'</div></section>';
const row5=(k,v)=>'<div class="kv"><span>'+esc(k)+'</span><b>'+fmt(v)+'</b></div>';
const no5='<p class="muted">엔진 데이터 연동 대기</p>';
const tag5=()=>demo()?'<small class="u5-demo">디자인 예시</small>':'';
const link5=(id,n)=>'<button class="u4-link" onclick="openPerson('+arg(id)+')">'+esc(n)+'</button>';
const person5=(id,n)=>'<div class="u5-person">'+portrait(id,'u5-avatar',n)+link5(id,n)+'</div>';
function line5(vals,max=100){if(!vals?.length)return no5;let min=Math.min(...vals),hi=Math.max(max,...vals),y=v=>66-(v-min)*58/Math.max(1,hi-min),x=i=>8+i*284/Math.max(1,vals.length-1);return '<svg class="u5-line" viewBox="0 0 300 76"><path d="M8 8H292M8 37H292M8 66H292" stroke="#475a70" stroke-dasharray="3 4"/><polyline points="'+vals.map((v,i)=>x(i)+','+y(v)).join(' ')+'" stroke="#bca681" stroke-width="2" fill="none"/><text x="8" y="75" fill="#aab9c8" font-size="8">12개월 전</text><text x="292" y="75" text-anchor="end" fill="#aab9c8" font-size="8">현재</text></svg>'}
function feet5(){let p=data.profile||{};return '<div class="u5-feet">'+['left','right'].map((k,i)=>{let n=p['foot_'+k];return '<svg viewBox="0 0 30 54" aria-label="'+(i?'오른발':'왼발')+' '+fmt(n)+'"><g transform="'+(i?'translate(30 0) scale(-1 1)':'')+'" fill="#c2d1e0" opacity="'+(n==null?.3:Math.max(.2,Math.min(1,n/(n>5?100:5))))+'"><path d="M13 13C6 15 5 23 9 31L13 43Q16 51 22 46Q26 42 23 31L25 20Q25 11 19 12Z"/><ellipse cx="21" cy="6" rx="4" ry="5"/><circle cx="13" cy="7" r="3"/><circle cx="7" cy="10" r="2.6"/><circle cx="3" cy="14" r="2"/></g></svg>'}).join('')+'</div>'}
const oldAttr=SCREENS.선수.능력치;
SCREENS.선수.능력치=()=>'<div class="u5-stack u5-attr">'+oldAttr()+'<div class="u5-growth">'+['기술','정신','신체'].map((n,i)=>{let v=sample(data.ui_v4?.attribute_history?.[n],[42+i*4,43+i*4,45+i*4,45+i*4,47+i*4,48+i*4,50+i*4,51+i*4,52+i*4,53+i*4,55+i*4,57+i*4]);return '<div><b>'+n+' 성장 '+tag5()+'</b>'+line5(v,65)+'</div>'}).join('')+'</div></div>';
const prevRender=render;
render=function(){prevRender();document.querySelectorAll('.identity-foot').forEach(e=>{e.innerHTML='<small>주발</small>'+feet5()});document.querySelectorAll('.skill-card').forEach((e,i)=>{if(!e.querySelector('.u5-skillmark'))e.insertAdjacentHTML('afterbegin','<span class="u5-skillmark">'+['◎','↗','◇','⚡','✦','⌁'][i%6]+'</span>')});document.querySelectorAll('.u4-bars button span').forEach(e=>e.innerHTML=e.textContent.replaceAll('◆','<svg class="u5-boot" viewBox="0 0 24 16"><path d="M3 2h7l2 6 9 3v3H2L1 9z" fill="#b7c9db"/><path d="M4 14v2m5-2v2m7-2v2" stroke="#b7c9db"/></svg>'));};
let scheduleChoice={};
const trainingKinds=['technique','tactics','speed','strength','recovery','position','finishing','defending','team'];
function body5(){let risks=sample(data.ui_v4?.injury_regions,[12,18,9,20,45,72,29,36]);let coords=[[60,18],[24,69],[60,65],[60,91],[46,113],[73,143],[45,165],[73,191]];let names=['머리','팔','허리','고관절','허벅지','무릎','종아리','발목'];return '<svg class="u5-body" viewBox="0 0 120 215"><defs>'+coords.map((p,i)=>{let r=risks?.[i]??0,c=risks?'hsl('+Math.round(120*(1-r/100))+' 80% 52%)':'#8394a4';return '<radialGradient id="risk5'+i+'"><stop stop-color="'+c+'" stop-opacity=".95"/><stop offset="1" stop-color="'+c+'" stop-opacity="0"/></radialGradient>'}).join('')+'</defs><g fill="#52667b" stroke="#93a5b6" stroke-width="1"><circle cx="60" cy="17" r="13"/><path d="M48 32H72L88 42 99 99 88 103 76 61 77 99 83 143 80 196 66 196 60 139 54 196 40 196 37 143 43 99 44 61 32 103 21 99 32 42Z"/></g>'+coords.map((p,i)=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="20" fill="url(#risk5'+i+')"><title>'+names[i]+' '+fmt(risks?.[i])+'</title></circle>').join('')+'</svg>'}
window.u5Train=(d,s,v)=>{scheduleChoice[d+'-'+s]=v;render()};
const trainingLabels={...sessionNames,prevention:'부상 예방',analysis:'영상 분석',rest:'휴식',match:'경기',empty:'추가'};
const trainingArt={
  match:'<circle cx="12" cy="12" r="9"/><path d="m12 7 4 3-1.5 5h-5L8 10zM12 7V3M16 10l5-2M14.5 15l3 4M9.5 15l-3 4M8 10 3 8"/>',
  technique:'<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  tactics:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16M3 12h4m10 0h4"/><circle cx="12" cy="12" r="3"/><path d="m7 8 3-2m7 10-3 2"/>',
  speed:'<path d="m13 2-9 12h7l-1 8 10-12h-7z"/>',
  strength:'<path d="M3 9v6m3-9v12m3-6h6m3-6v12m3-9v6"/>',
  recovery:'<path d="M12 20S3 15 3 9a5 5 0 0 1 9-2 5 5 0 0 1 9 2c0 6-9 11-9 11z"/><path d="M8 12h8m-4-4v8"/>',
  position:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18M3 9h18m-18 6h18"/><circle cx="12" cy="6" r="2" fill="currentColor"/>',
  finishing:'<path d="M3 18V5h18v13M3 5l5 4h8l5-4M8 9v9m8-9v9M3 18h18"/><circle cx="12" cy="19" r="3" fill="#14202e"/>',
  defending:'<path d="M12 3 4 6v7c0 5 8 8 8 8s8-3 8-8V6z"/><path d="m8 12 3 3 5-6"/>',
  team:'<circle cx="12" cy="7" r="3"/><circle cx="5" cy="10" r="2"/><circle cx="19" cy="10" r="2"/><path d="M7 20v-3a5 5 0 0 1 10 0v3M2 18v-2a3 3 0 0 1 4-3m16 5v-2a3 3 0 0 0-4-3"/>',
  prevention:'<path d="M12 3 4 6v7c0 5 8 8 8 8s8-3 8-8V6z"/><path d="M8 12h8m-4-4v8"/>',
  analysis:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4m-2-13 5 3-5 3z"/>',
  rest:'<path d="M4 18V8m0 7h16v3m-16-6h5V9H6m4 3V8h7a3 3 0 0 1 3 3v4"/>',
  empty:'<path d="M12 5v14M5 12h14"/>'
};
function trainingIcon(k){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(trainingArt[k]||trainingArt.empty)+'</svg>'}
function training5(){
  const h=data.hero_sys||{},u=data.ui_v4||{},plan=u.training_schedule,coaches=arr(u.coaches),history=arr(u.injury_history);
  const kinds=[...trainingKinds,'prevention','analysis'];
  const meter=(label,v,cls)=>'<div class="train-meter '+cls+'">'+row5(label,v)+'<i><em style="width:'+Math.max(0,Math.min(100,Number(v)||0))+'%"></em></i></div>';
  const injured=data.body?.current;
  const status=meter('컨디션',h.condition,'condition')+meter('피로도',h.fatigue,'fatigue')+row5('부상 위험',h.injury_risk)+body5()+'<div class="u5-risklegend">안전 <i></i> 위험</div>'+'<div class="u7-risk">'+row5('고정 위험',h.fixed_injury_risk)+row5('유동 위험',h.dynamic_injury_risk)+'</div>'+(injured?'<p class="bad">'+esc(injured.detail)+' · '+fmt(injured.remaining)+'일</p>':'')+(history.length?'<details class="train-history"><summary>부상 이력 ('+history.length+')</summary>'+history.map(x=>'<p>'+esc(x.date||'')+' · '+esc(x.diagnosis||x.region||'')+' · '+fmt(x.days)+'일</p>').join('')+'</details>':'');
  const schedule=plan?'<div class="u5-week"><b></b>'+['월','화','수','목','금','토','일'].map(d=>'<b>'+d+'</b>').join('')+['오전','오후','추가'].map((n,s)=>'<b>'+n+'</b>'+Array.from({length:7},(_,d)=>{
    const match=plan[d]?.[0]==='match',v=plan[d]?.[s], key=v||'empty',select=s===2&&!match;
    const label=v?trainingLabels[v]||v:select?'추가':'';
    return '<div class="u5-session '+esc(key)+(select?' train-select':'')+'" title="'+esc(label||'일정 없음')+'">'+(v||select?trainingIcon(key)+'<small>'+esc(label)+'</small>':'<span class="muted">—</span>')+(select?'<select aria-label="'+['월','화','수','목','금','토','일'][d]+' 추가 훈련" onchange="u5Train('+d+','+s+',this.value)"><option value="">추가 없음</option>'+kinds.map(k=>'<option '+(k===v?'selected':'')+' value="'+k+'">'+esc(trainingLabels[k])+'</option>').join('')+'</select>':'')+'</div>';
  }).join('')).join('')+'</div>':'<p>훈련 일정 정보 없음</p>';
  const result='<div class="u5-two"><div><h3>지난 주 성과</h3>'+row5('AXP',u.training_result?.axp)+row5('전술 숙련',u.training_result?.familiarity)+'</div><div><h3>이번 주 예상</h3>'+row5('AXP',u.training_forecast?.axp)+row5('피로 변화',u.training_forecast?.fatigue)+'</div></div>';
  const staff=coaches.map(c=>'<article class="train-coach">'+portrait(c.id,'train-coach-face',c.name)+'<div><small>'+esc(c.role||'코치')+'</small>'+link5(c.id,c.name)+'<p>'+esc(c.advice||'')+'</p></div></article>').join('')||no5;
  return '<div class="u5-training">'+panel5('선수 상태',status)+panel5('주간 훈련',schedule+result)+panel5('코칭스태프',staff)+'</div>';
}
SCREENS.축구.훈련=training5;
const oldAgent=SCREENS.선수.에이전트;SCREENS.선수.에이전트=()=>{let m=data.career_market||{},p=arr(data.relationships).find(r=>/에이전트/.test(data.people_info?.[r.id]?.title||r.job||''));return '<div class="u5-agent">'+panel5('에이전트',p?person5(p.id,p.name)+row5('친밀도',p.intimacy)+row5('신뢰도',p.trust):'<p>현재 에이전트 정보 없음</p>')+panel5('인맥 · 소개 요청 '+tag5(),arr(sample(data.ui_v4?.agent_contacts,arr(m.agents))).map(a=>person5(a.id,a.name)+row5('전문 분야',a.specialty||'—')+'<button disabled>소개 요청 · 엔진 연동</button>').join('')||no5)+panel5('계약 및 업무',oldAgent())+'</div>'};
const previousMatch=SCREENS.축구.경기;
function heat5(){let spots=sample(data.ui_v4?.match_heatmap,[[43,35,35],[64,42,42],[78,55,24],[54,61,20]]);return '<svg viewBox="0 0 150 95" class="u5-pitch"><defs><radialGradient id="heat5"><stop stop-color="#e9a34c" stop-opacity=".9"/><stop offset=".5" stop-color="#d7594e" stop-opacity=".5"/><stop offset="1" stop-color="#d7594e" stop-opacity="0"/></radialGradient></defs><rect x="2" y="2" width="146" height="91" fill="#314c4b" stroke="#a0b7b4"/><path d="M75 2V93M2 25H27V70H2M148 25H123V70H148" stroke="#a0b7b4" fill="none"/><circle cx="75" cy="47.5" r="12" stroke="#a0b7b4" fill="none"/>'+arr(spots).map(p=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="'+p[2]+'" fill="url(#heat5)"/>').join('')+'</svg>'}
SCREENS.축구.경기=()=>'<div class="u5-match">'+previousMatch()+panel5('경기 분석 '+tag5(),heat5()+row5('출전 위치',sample(data.ui_v4?.match_position,data.player.role))+row5('평균 위치',sample(data.ui_v4?.average_position,'공격 2선'))+'<h3>다음 경기 전술</h3>'+row5('우리 팀',sample(data.ui_v4?.next_formation,'4-3-3'))+row5('상대 팀',sample(data.ui_v4?.opponent_formation,'4-2-3-1'))+row5('상대 전적',sample(data.ui_v4?.head_to_head,'2승 1무 2패')))+'</div>';
const prevClub=clubScreen;clubScreen=function(id){let c=clubCache.get(id),meta=sample(data.ui_v4?.club_details?.[id],{reputation:'국가',finance:'안정',policy:'유소년 육성'});return '<div class="u5-stack u5-club">'+prevClub(id)+'<div class="u5-clubfacts">'+row5('명성',meta?.reputation)+row5('재정',meta?.finance)+row5('운영 방침',meta?.policy)+tag5()+'</div></div>'};
const oldAsset=SCREENS.자산['자산 현황'];SCREENS.자산['자산 현황']=()=>'<div class="u5-stack">'+oldAsset()+'<section class="panel u5-net"><h2>최근 12개월 자산 변동 '+tag5()+'</h2>'+line5(sample(data.ui_v4?.net_worth_history,[12,14,15,14,18,19,21,20,23,24,27,30]),30)+'</section></div>';
tabs.자산.splice(1,0,'수입·지출');SCREENS.자산['수입·지출']=()=>panel5('거래 내역',table(['일자','항목','금액'],arr(data.assets.ledger).slice().reverse().map(r=>[esc(r.day),esc(r.kind),currency(r.amount)])));
const prevRender2=render;render=function(){if(demo()){data.ui_v4=data.ui_v4||{};let k=data.competitions.league;data.ui_v4.rank_history=data.ui_v4.rank_history||{[k]:[8,7,9,6,5,4,6,3,4,2,3,2]};}prevRender2();};
window.LEGEND_UI05={version:'5.0',demo,refresh:()=>render()};
})();
