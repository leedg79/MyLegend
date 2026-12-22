/* DEV presentation helpers: read actual view data; all actions use existing RPCs. */
(() => {
  const num = v => typeof v === 'number' && Number.isFinite(v);
  const val = v => num(v) ? v.toFixed(1) : '—';
  const eur = v => num(v) ? '€'+Math.round(v).toLocaleString('ko-KR') : '—';
  const rel = id => (data.relationships||[]).find(r=>r.id===id)||{};
  const social = id => data.social_world?.people?.[id]||{};
  const ids = a => (a||[]).map(x=>x.id);
  const keys = [['intimacy','친밀도'],['trust','신뢰도'],['respect','존중도'],['conflict','갈등도']];
  window.interactionSnapshot = id => {
    const r=rel(id),s=social(id);
    return {
      id, values:Object.fromEntries(keys.map(([k])=>[k,r[k]??s[k]])),
      relation:s.relationship_type, cash:data.assets?.cash,
      missions:ids(data.social_world?.missions),appointments:ids(data.social_world?.appointments)
    };
  };
  window.interactionReport = (id,before,last,title) => {
    const after=interactionSnapshot(id),r=rel(id),info=data.people_info?.[id]||{};
    const baseline=before?.id===id?before:null, name=r.name||last?.name||'인물';
    const rows=keys.filter(([k])=>k!=='conflict'||num(after.values[k])).map(([k,label])=>{
      const from=baseline?.values[k],to=after.values[k];
      const d=num(from)&&num(to)?Math.round((to-from)*10)/10:null;
      const tone=d===null||d===0?'':(k==='conflict'?d<0:d>0)?'positive':'negative';
      return `<div class="ir-row"><b>${label}</b><span>${val(from)}</span><span aria-hidden="true">→</span><strong>${val(to)}</strong><em class="${tone}">${d===null?'—':(d>0?'+':'')+val(d)}</em></div>`;
    }).join('');
    const added=(list,old)=>baseline?(list||[]).filter(x=>!old.includes(x.id)&&x.person===id):[];
    const missions=added(data.social_world?.missions,baseline?.missions||[]);
    const appointments=added(data.social_world?.appointments,baseline?.appointments||[]);
    const cash=baseline&&num(baseline.cash)&&num(after.cash)?after.cash-baseline.cash:null;
    const type=after.relation?'<div class="ir-fact"><small>관계</small><b>'+esc(baseline?.relation&&baseline.relation!==after.relation?baseline.relation+' → '+after.relation:after.relation)+'</b></div>':'';
    const goalId=last?.goal_id;
    const goal=goalId?btn('제안된 목표 확인',`$('modal').close();missionInfo(${esc(JSON.stringify(goalId))})`,'primary'):'';
    const modal=$('modal');
    modal.innerHTML=`<div class="interaction-report"><header><h2>상호작용 결과</h2><small>${esc(title)} · ${esc(data.date||'')}</small></header><div class="ir-grid">
      <section class="ir-person">${portrait(id,'ir-portrait no-face-edit',name)}<h3>${esc(name)}</h3><p>${esc(info.title||r.job||'')}</p>${type}</section>
      <section class="ir-metrics"><h3>관계 지표 변화</h3><div class="ir-row ir-labels"><span>지표</span><span>이전</span><span></span><span>현재</span><span>변화</span></div>${rows}${!baseline?'<small>이전 수치가 저장되지 않아 현재 수치만 표시합니다.</small>':''}</section>
      <section class="ir-outcome"><h3>결과</h3>${last?.text?'<blockquote>'+esc(last.text)+'</blockquote>':''}
      ${missions.map(x=>'<div class="ir-fact"><small>새 퀘스트</small><b>'+esc(x.title||x.label||'새 목표')+'</b></div>').join('')}
      ${appointments.map(x=>'<div class="ir-fact"><small>새 약속</small><b>'+esc(x.label||x.title||'만남 약속')+'</b></div>').join('')}
      ${cash!==null&&Math.abs(cash)>.001?'<div class="ir-fact"><small>현금 변화</small><b>'+(cash>0?'+':'−')+eur(Math.abs(cash))+'</b></div>':''}${goal}</section>
      </div><footer>${btn('닫기',"$('modal').close()",'primary')}</footer></div>`;
    if(!modal.open)modal.showModal();
  };

  // Counts match the current career_market.terms_for quote calculation.
  // Only display category expectations when the figures reconcile with the actual quote.
  const counts={appearance:25,goals:5,assists:5,title:.2};
  const names={appearance:'출전',goals:'득점',assists:'도움',clean_sheet:'무실점',title:'우승'};
  const groups=[['출전 수당',['appearance']],['개인 성과 수당',['goals','assists','clean_sheet']],['팀 성과 수당',['title']]];
  function bonuses(q){
    const b=q.bonuses||{}, entries=Object.entries(b).filter(([,v])=>num(v));
    const sum=entries.reduce((a,[k,v])=>a+v*(counts[k]||0),0);
    const reconciled=num(q.expected)&&num(q.guaranteed)&&entries.every(([k,v])=>k in counts||v===0)&&Math.abs(q.expected-q.guaranteed-sum)<1.01;
    const actualGroups=groups.map(([name,keys])=>[name,entries.filter(([k])=>keys.includes(k))]);
    const other=entries.filter(([k])=>!groups.some(([,keys])=>keys.includes(k)));
    if(other.length)actualGroups.push(['기타 수당',other]);
    return actualGroups.filter(([,items])=>items.length).map(([name,items])=>{
      const subtotal=reconciled?eur(items.reduce((a,[k,v])=>a+v*(counts[k]||0),0)):'—';
      return `<details class="co-bonus"><summary><span>${name}</span><b>${subtotal}</b></summary><div class="co-bonus-detail">${items.map(([k,v])=>`<div><span>${esc(names[k]||k)} · 1회</span><b>${eur(v)}</b></div>${reconciled&&k in counts?`<small>연간 예상 ${counts[k]}회 · ${eur(v*counts[k])}</small>`:''}`).join('')}</div></details>`;
    }).join('');
  }
  const row=(label,v)=>`<div class="co-row"><span>${label}</span><b>${v}</b></div>`;
  window.contractQuoteSummary=q=>`<div class="co-summary">
    ${row('주급',eur(q.weekly_wage))}${row('계약 기간',q.years!=null?esc(q.years)+'년':'—')}${row('계약금 (1회)',eur(q.signing))}
    ${row('연간 보장액',eur(q.guaranteed))}
    <div class="co-bonus-head">수당 · 연간 예상 합계</div>${bonuses(q)}
    <div class="co-totals">${row('연간 예상액',eur(q.expected))}${row('연간 최대액',eur(q.maximum))}</div>
    ${row('올림픽 차출 협조',q.olympic_release?'포함':'미포함')}
    </div>`;
  let renewalView=null;
  window.openContractOffers=()=>{
    const renewal=data.career_market?.renewal;
    if(!renewal?.options?.length)return;
    renewalView=JSON.stringify(renewal);
    const a=data.ui_v4?.agent, name=a?.name;
    const labels=['성과급형','균형형','고정급형'];
    const cards=renewal.options.map((q,i)=>`<section class="co-option"><h3>${labels[i]||'계약안 '+(i+1)}</h3>${contractQuoteSummary(q)}${btn('조건 승인',`approveContractOffer(${i})`,'primary')}</section>`).join('');
    const modal=$('modal');
    modal.innerHTML=`<div class="contract-offer-view"><header><h2>재계약 제안</h2><small>${esc(data.club||'')} · ${esc(data.date||'')}</small></header><div class="co-layout"><aside class="co-agent"><h3>담당 에이전트</h3>${a?portrait(a.id,'co-portrait no-face-edit',name)+`<h3>${esc(name)}</h3><p>${esc(a.agency||'')}</p>`: '<p>계약된 에이전트 없음</p>'}<p class="muted">구단의 제안 조건을 비교하고 승인할 수 있습니다.</p></aside><div class="co-options">${cards}</div></div><footer>${btn('닫기',"$('modal').close()")}</footer></div>`;
    if(!modal.open)modal.showModal();
  };
  window.approveContractOffer=async i=>{
    if(busy||JSON.stringify(data.career_market?.renewal)!==renewalView)return;
    const olympic_release=confirm('올림픽 차출 협조 조항을 요청하시겠습니까?');
    if(await action('renew',{option:i,olympic_release})&&$('modal').open)$('modal').close();
  };
})();
