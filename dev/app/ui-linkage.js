/* UI-only linkage: no changes to match, quest or relationship rules. */
function legendMatchSummary(m) {
  const r=m?.coach;
  const substitutions=(m?.timeline||[]).filter(e=>e.event==='substitution'&&e.player==='hero');
  const parts=[];
  if(r) parts.push(`감독 평가 ${fmt(r.score)} · 전술 ${fmt(r.tactics)} · 판단 ${fmt(r.judgment)} · 실행 ${fmt(r.execution)}`);
  if(r?.trust_after!=null) parts.push(`감독 신뢰도 ${fmt(r.trust_before)} → ${fmt(r.trust_after)}`);
  for(const e of substitutions) parts.push(`${e.minute}분 교체${e.reason==='fatigue'?' · 체력 저하':''}`);
  return parts.length?`<div class="match-summary">${parts.map(t=>`<p>${esc(t)}</p>`).join('')}</div>`:'';
}
(()=>{
  const previous=SCREENS.축구.경기;
  SCREENS.축구.경기=()=>{
    const host=document.createElement('div');host.innerHTML=previous();
    const filter=host.querySelector('.u7-filter');
    if(filter){const b=document.createElement('button');b.textContent='경기 · 주간 진행';b.className='primary';b.setAttribute('onclick','advance()');filter.append(b);}
    const active=filter?.querySelector('.active');
    if(active?.textContent==='이전 경기'){
      const panel=host.querySelector('.u7-three .u7-scroll');
      if(panel&&!host.querySelector('.u7-prev'))panel.insertAdjacentHTML('beforeend',legendMatchSummary(data.records.matches.at(-1)));
    }
    return host.innerHTML;
  };
  const oldAction=action;
  action=async function(path,body){
    const before=data?.date, rev=data?.npc_transfers?.rev;
    if (!await oldAction(path,body)) return false;
    if(data&&(data.date!==before||data.npc_transfers?.rev!==rev)){
      clubCache.clear();playerCache.clear();
      render();
    }
    return true;
  };
})();
