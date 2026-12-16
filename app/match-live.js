/* Match interaction stays in memory until the entire week commits. */
(() => {
  const original = window.legendApi;
  const labels = {width:'측면 활용',dribble:'과감한 돌파',cross:'크로스 중심',short_pass:'짧은 패스',shoot:'적극적인 슈팅',possession:'볼 소유 유지',defense:'수비 지원',free:'자유로운 플레이'};
  const actions = {pass:'패스',shot:'슈팅',cross:'크로스',dribble:'드리블',carry:'볼 운반',clear:'걷어내기'};
  const zones = ['수비 지역','중원','공격 지역','페널티 박스'];
  const lanes = ['왼쪽','중앙','오른쪽'];
  function screen(title, lines, buttons) {
    return new Promise(resolve => {
      const el = document.createElement('section'); el.className='match-live'; el.setAttribute('role','dialog'); el.setAttribute('aria-modal','true');
      const panel=document.createElement('div'); panel.className='match-live-panel'; el.append(panel);
      const heading=document.createElement('h2'); heading.textContent=title; heading.id='match-live-title'; el.setAttribute('aria-labelledby',heading.id); panel.append(heading);
      for(const line of lines){const p=document.createElement('p');p.textContent=line;panel.append(p);}
      const choices=document.createElement('div');choices.className='match-live-choices';panel.append(choices);
      buttons.forEach(([label,value])=>{const b=document.createElement('button');b.textContent=label;b.onclick=()=>{if(!el.isConnected)return;el.remove();resolve(value);};choices.append(b);});
      document.body.append(el); choices.firstChild?.focus();
    });
  }
  function present(p){
    const lines=[p.opponent || '',p.score ? `우리 팀 ${p.score[0]} : ${p.score[1]} 상대 팀` : ''].filter(Boolean);
    if(p.instructions) lines.push('감독 지시: '+p.instructions.map(x=>labels[x]||x).join(' · '));
    if(p.kind==='choice'){
      lines.push(`${Math.floor(p.minute)}분 · ${zones[p.zone]||''} · ${lanes[p.lane]||''}`);
      return screen('경기 개입',lines,p.options.map((o,i)=>[`${actions[o.action]||o.action} · ${zones[o.zone]||''} ${lanes[o.lane]||''}${o.target==null?'':` · 선수 슬롯 ${o.target+1}`}`,i]));
    }
    if(p.kind==='result'){const r=p.report;lines.push(`전술 이행 ${r.tactics} · 상황 판단 ${r.judgment} · 실행 ${r.execution}`,`종합 평가 ${r.score}점`);}
    return screen({briefing:'경기 전 감독 지시',halftime:'하프타임 감독 지시',result:'경기 종료 · 감독 평가'}[p.kind],lines,[['계속',0]]);
  }
  window.legendApi=async(path,body)=>{
    if(path!=='advance'||!body||body.play_match!==true)return original(path,body);
    const mode=await screen('경기 진행 방식',['이번 주 경기의 개입 수준을 선택하세요.'],[['일반 · 10회 (기본)','normal'],['자동','auto'],['하이라이트 · 5회','highlights'],['상세 · 20회','detailed'],['전체','all']]);
    const answers=[];
    while(true){const result=await original(path,{...body,match_mode:mode,match_answers:answers});if(!result.match_pending)return result;const p=result.match_pending;answers.push({key:p.key,choice:await present(p)});}
  };
})();
