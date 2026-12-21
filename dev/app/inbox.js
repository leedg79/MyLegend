/* LEGEND — unified career inbox. Existing action endpoints remain authoritative. */
(()=>{
  const oldTabs=Object.entries(tabs);for(const k of Object.keys(tabs))delete tabs[k];
  for(const [k,v] of oldTabs){tabs[k]=v;if(k==='홈')tabs.뉴스=['수신함'];}
  STUDIO_ICONS.뉴스='<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>';
  const arg=x=>esc(JSON.stringify(x)), find=(a,k,v)=>(a||[]).find(x=>x[k]===v);
  const act=(title,path,body,cls='')=>btn(title,`action(${arg(path)},${arg(body)})`,cls);
  const pair=(path,body)=>act('수락',path,{...body,decision:'accept'},'primary')+act('거절',path,{...body,decision:'decline'});
  const labels={contact:'연락',appointment:'약속',mission:'인물 퀘스트',mission_result:'퀘스트 결과',agent:'에이전트',renewal:'계약',sponsor:'후원',transfer:'이적',life_offer:'생활 제안',referral:'소개',player_intro:'선수 소개',bond:'인연',quest:'퀘스트',quest_result:'퀘스트 결과',story:'스토리',story_notice:'스토리 알림',retire:'의료진',club_news:'구단',article:'언론',week:'주간 보고',injury:'부상',system_log:'시스템',reward:'보상'};
  let selected=null,filter='all',archive=[],offset=120,slot=null,leftScroll=0,rightScroll=0;
  function reset(){selected=null;filter='all';archive=[];offset=120;leftScroll=rightScroll=0;}
  function rows(){
    const map=new Map(archive.map(r=>[r.id,r]));
    for(const r of data.inbox_center?.rows||[])map.set(r.id,r);
    return [...map.values()].sort((a,b)=>b.week-a.week||((b.status==='pending')-(a.status==='pending'))||b.id.localeCompare(a.id));
  }
  function content(row){
    if(!row)return '<p class="muted">항목을 선택하세요.</p>';
    const m=data.career_market,sw=data.social_world,lw=data.life_world,ref=row.ref;
    const paragraph=x=>`<p class="inbox-copy">${esc(x||'')}</p>`;
    const decline=act('거절','inbox_decline',{id:row.id});
    let body=paragraph(row.detail);
    if(row.kind==='article'){
      const b=(data.media_world?.batches||[]).find(x=>x.week===row.ref[0]&&x.type===row.ref[1]&&x.headline===row.ref[2]);
      if(b)body=newsCard(b,6);
    }
    if(row.status!=='pending')return body+(row.status==='closed'?paragraph(row.resolution||'현재 처리할 제안이 없습니다. (처리 또는 만료)'):'');
    switch(row.kind){
    case 'contact':{
      const e=find(sw.inbox,'id',ref);if(!e)break;
      const person=data.relationships.find(r=>r.id===e.person);
      body=(person?portrait(person.id,'inbox-face',person.name):'')+paragraph(e.kind==='meet'?(sw.people[e.person]?.topics.find(x=>x.id===e.topic)?.label||e.topic):e.topic);
      body+=`<div class="actions">${btn(e.kind==='call'?'통화 받기':e.kind==='text'?'답장':'수락',`incoming(${arg(e.id)},${arg(e.kind)})`,'primary')}${act('거절','social_inbox',{id:e.id,decision:'decline'})}</div>`;break;}
    case 'appointment':{
      const a=find(sw.appointments,'id',ref);if(!a)break;
      body=paragraph((sw.people[a.person]?.topics.find(x=>x.id===a.topic)?.label||'만남')+' · '+(a.week+1)+'주차');
      if(a.week===data.week)body+=btn('만남 진행',`meeting(${arg(a.id)})`,'primary');break;}
    case 'mission':{
      const q=find(sw.missions,'id',ref);if(!q)break;
      body+=paragraph(`진행 ${q.progress}/${q.target} · 기한 ${q.deadline+1}주차 · ${q.kind==='professional_goal'?'TP '+q.reward_tp:'SP '+q.reward}`);
      if(q.status==='offered')body+=act('수락','social_mission',{id:q.id,accept:true},'primary')+act('거절','social_mission',{id:q.id,accept:false});
      body+=btn('세부 조건',`missionInfo(${arg(q.id)})`);break;}
    case 'agent':if(find(m.agents,'id',ref))body+=act('계약','agent_accept',{id:ref},'primary')+decline;break;
    case 'renewal':if(m.renewal)body='<div class="inbox-offers">'+m.renewal.options.map((q,i)=>`<section><h3>${['성과급형','균형형','고정급형'][i]}</h3>${quoteTable(q)}${btn('조건 승인',`action('renew',{option:${i},olympic_release:confirm('올림픽 차출 협조 조항을 요청하시겠습니까?')})`,'primary')}</section>`).join('')+'</div>'+decline;break;
    case 'sponsor':if(m.sponsor)body+=paragraph(`연간 €${fmt(m.sponsor.annual)}`)+act('승인','sponsor_accept',{},'primary')+decline;break;
    case 'transfer':{
      const o=find(m.offers,'club',ref);if(!o)break;
      body+=quoteTable(o.terms)+`<div class="actions"><input id="inboxAsk" type="number" min="1" placeholder="희망 이적료 (€)">${btn('재협상',`action('transfer_counter',{club:${arg(ref)},ask:Number($('inboxAsk').value)})`)}${btn('이적 승인',`if(confirm('이적 조건을 승인할까요?'))action('transfer_accept',{club:${arg(ref)},olympic_release:confirm('올림픽 차출 협조 조항을 요청하시겠습니까?')})`,'primary')}${decline}</div>`;break;}
    case 'life_offer':body+=pair('life_respond',{id:ref[0],activity:ref[1]});break;
    case 'referral':body+=pair('life_referral',{id:ref});break;
    case 'player_intro':body+=btn('만나기',`v36Incoming(${arg(ref)},true)`,'primary')+btn('거절',`v36Incoming(${arg(ref)},false)`);break;
    case 'bond':body+=act('약속 수락','bond_resolve',{id:ref,accept:true},'primary')+act('거절','bond_resolve',{id:ref,accept:false});break;
    case 'quest':{
      const q=find(data.quests?.quests,'id',ref);if(!q)break;
      body+=paragraph(`기한 ${q.deadline+1}주차 · ${q.status==='waiting'?'결과 대기':q.status==='offered'?'제안 받음':'진행 중'}`);
      body+=(q.log||[]).map(x=>paragraph(x.text)).join('');
      if(q.status==='offered')body+=btn('이야기 더 듣기',`v36QuestDo(${arg(ref)},'accept',true)`,'primary')+btn('거절',`v36QuestDo(${arg(ref)},'accept',false)`);
      if(q.status==='active'){
        body+='<h3>할 수 있는 일</h3>'+(q.actions||[]).map(a=>`<div class="inbox-action"><div><b>${esc(a.label)}</b><small>${esc(a.person_name||'')} · ${a.hours}시간 ${esc(a.note||'')}</small></div>${a.available?btn('하기',`v36QuestDo(${arg(ref)},'act',${arg(a.id)})`):''}</div>`).join('');
        body+='<h3>결정</h3>'+(q.choices||[]).map(c=>`<button ${c.available?'':'disabled'} onclick="v36QuestChoose(${arg(ref)},${arg(c.id)},${arg(c.label)})">${esc(c.label)}</button>`).join('');
      }break;}
    case 'story':body+=btn('이벤트 진행',`legendStory.play(${arg(ref)})`,'primary');break;
    case 'retire':body+=act('재활 및 계속 뛰기','retire_advice',{retire:false},'primary')+btn('은퇴 결정',`if(confirm('은퇴를 결정할까요?'))action('retire_advice',{retire:true})`);break;
    }
    return body;
  }
  function screen(){
    const identity=window.legendStart?.currentSlot()+':'+data.profile?.hero_id+':'+data.player?.name;
    if(identity!==slot){reset();slot=identity;}
    const items=rows().filter(r=>filter==='all'||(filter==='pending'?r.status==='pending':!r.read||r.id===selected));
    if(!items.some(r=>r.id===selected))selected=items.find(r=>r.status==='pending')?.id||items[0]?.id||null;
    const row=items.find(r=>r.id===selected);
    return `<div class="inbox-screen"><section class="inbox-list"><div class="inbox-toolbar"><b>수신함</b><small>${data.inbox_center?.unread||0}개 미확인 · ${data.inbox_center?.pending||0}개 미처리</small><div class="seg mini-seg">${[['all','전체'],['unread','미확인'],['pending','미처리']].map(([k,t])=>btn(t,`inboxFilter('${k}')`,filter===k?'active':'')).join('')}</div></div><div class="inbox-scroll inbox-left">${items.map(r=>`<button class="inbox-item ${r.id===selected?'selected':''}" onclick="inboxSelect(${arg(r.id)})"><time>${esc(r.date)}</time><span class="inbox-title">${!r.read?'<i class="inbox-dot"></i>':''}${esc(r.title)}</span>${r.status==='pending'?'<small class="inbox-pending">미처리</small>':''}</button>`).join('')||'<p class="muted">수신 항목 없음</p>'}${filter!=='pending'&&offset<(data.inbox_center?.total||0)?btn('이전 기록 더 보기','inboxMore()'):''}</div></section><section class="inbox-detail"><div class="inbox-toolbar"><small>${row?esc(labels[row.kind]||'알림')+' · '+esc(row.date):''}</small><h2>${row?esc(row.title):'수신함'}</h2>${row&&!row.read?btn('읽음 표시',`inboxSelect(${arg(row.id)})`):''}</div><div class="inbox-scroll inbox-right">${content(row)}</div></section></div>`;
  }
  SCREENS.뉴스={수신함:screen};
  window.inboxFilter=f=>{filter=f;selected=null;render();document.querySelector('.inbox-left')?.scrollTo(0,0);document.querySelector('.inbox-right')?.scrollTo(0,0);};
  window.inboxSelect=async id=>{
    if(busy)return;selected=id;rightScroll=0;const r=rows().find(r=>r.id===id);
    if(r&&!r.read){if(await action('inbox_read',{id})){const old=archive.find(x=>x.id===id);if(old)old.read=true;}}
    render();document.querySelector('.inbox-right')?.scrollTo(0,0);
  };
  window.inboxMore=async()=>{if(busy)return;try{const p=await api('inbox/history?offset='+offset);archive.push(...p.rows);offset+=p.rows.length;render();}catch(e){alert(e.message);}};
  const prevRender=render;
  render=function(){
    const l=document.querySelector('.inbox-left'),r=document.querySelector('.inbox-right');
    if(l)leftScroll=l.scrollTop;if(r)rightScroll=r.scrollTop;
    const result=prevRender.apply(this,arguments);
    if(section==='뉴스'){const a=document.querySelector('.inbox-left'),b=document.querySelector('.inbox-right');if(a)a.scrollTop=leftScroll;if(b)b.scrollTop=rightScroll;}
    return result;
  };
  const oldAction=action;
  const priority={renewal:0,transfer:0,agent:0,sponsor:0,article:2};
  let queue=[], showing=false, queueSlot=null;
  async function drain(){
    const current=window.legendStart?.currentSlot();if(current!==queueSlot){queue=[];queueSlot=current;}
    if(showing||!queue.length||busy||document.querySelector('#modal[open],.match-live,.popup-wrap,#storyPlayer'))return;
    showing=true;
    const item=queue.shift(), row=rows().find(r=>r.id===item.id);
    try {
      if(!row||row.read)return;
      const result=['mission_result','quest_result'].includes(row.kind);
      const el=document.createElement('div');el.className='popup-wrap in career-event-wrap';
      el.innerHTML=`<div class="popup career-event ${result?'career-result':''}"><h2>${esc(labels[row.kind]||'알림')}</h2><h3>${esc(row.title)}</h3><div class="career-event-body">${row.kind==='article'?content(row):paragraphEvent(row)}</div><div class="actions"><button data-close>확인</button>${row.status==='pending'?'<button data-open>제안 확인</button>':''}</div></div>`;
      document.body.appendChild(el);
      const open=await new Promise(resolve=>{el.querySelector('[data-close]').onclick=()=>resolve(false);const b=el.querySelector('[data-open]');if(b)b.onclick=()=>resolve(true);});
      el.remove();await oldAction('inbox_read',{id:row.id});
      if(open){selected=row.id;section='뉴스';sub='수신함';render();}
    }finally{showing=false;}
  }
  function paragraphEvent(row){return `<p class="inbox-copy">${esc(row.detail||'수신함에서 세부 내용을 확인할 수 있습니다.')}</p>`;}
  if(typeof setInterval==='function')setInterval(drain,250);
  const endLabels={complete:'완료',done:'종료',claimed:'달성 · 보상 지급',failed:'실패',expired:'기한 만료',declined:'거절',excused:'면제',partial:'부분 달성',cancelled:'취소',canceled:'취소'};
  function missionStates(d){
    const out=[];
    for(const m of d?.social_world?.missions||[])out.push({type:'미션',id:'m:'+m.id,status:m.status,m});
    for(const m of d?.quests?.quests||[])out.push({type:'퀘스트',id:'q:'+m.id,status:m.status,m});
    for(const m of d?.story?.quests||[])out.push({type:'스토리 퀘스트',id:'s:'+m.id,status:m.state,m});
    return out;
  }
  function reportContent(item){
    const {m,type,status}=item,r=m.result,number=v=>typeof v==='number'?Number(v.toFixed(1)):v;
    const row=(k,v)=>v==null||v===''?'':`<div class="career-report-row"><span>${esc(k)}</span><b>${esc(number(v))}</b></div>`;
    let detail='',reward='';
    if(type==='미션'){
      detail=row('달성도',m.target!=null?`${number(m.progress||0)} / ${number(m.target)}`:null)+row('목표',m.description)+row('결과',typeof r==='string'?r:null);
      if(m.reward_paid){reward+=row(m.kind==='professional_goal'?'TP 지급':'SP 지급',m.kind==='professional_goal'?m.reward_tp:m.reward);}
      // Only actual recorded reward or penalty flags; relationship caps may affect deltas.
      if(m.penalty_paid)reward+=row('결과','미달 페널티 적용');
    }else if(type==='스토리 퀘스트'){
      detail=row('달성 조건',m.condition)+row('결과',m.reason)+row('기록일',m.at);
      if(status==='claimed')reward+=row('TP 지급',m.tp)+row('RP 지급',m.rp);
    }else{
      detail=row('의뢰인',m.giver_name)+row('선택',r?.label)+row('결과',r?.text)+row('조사 단서',m.clues?.length?m.clues.join(' · '):null);
      if(r?.effects)for(const [k,v] of Object.entries(r.effects)){
        if(v&&typeof v==='object')for(const [key,delta] of Object.entries(v))reward+=row(((data.relationships||[]).find(x=>x.id===k)?.name||k)+' · '+({intimacy:'친밀',trust:'신뢰',respect:'존중',conflict:'갈등'}[key]||key),delta);
        else reward+=row(k,v);
      }
      if(r?.payout!=null&&typeof r.payout==='number')reward+=row('정산 기록',r.payout);
    }
    return `<h2>${esc(type)} 종료 리포트</h2><div class="career-report-head"><b>${esc(m.title||m.id)}</b><strong data-status="${esc(status)}">${esc(endLabels[status]||status)}</strong></div><div class="career-report-grid"><section><h3>수행 결과</h3>${detail||'<p>별도 기록 없음</p>'}</section><section><h3>보상 · 영향</h3>${reward||'<p>별도 지급·변화 기록 없음</p>'}</section></div><button class="primary" data-next>확인 · 계속</button>`;
  }
  async function showEndReports(items){
    if(!items.length)return;
    const dialog=document.createElement('dialog');dialog.className='career-end-report';document.body.append(dialog);
    try{for(const item of items){
      dialog.innerHTML=reportContent(item);
      await new Promise(resolve=>{dialog.querySelector('[data-next]').onclick=resolve;dialog.oncancel=e=>e.preventDefault();if(!dialog.open)dialog.showModal();});
    }}finally{dialog.remove();}
  }
  action=async function(path,body){
    const tracked=!['new','load','inbox_read'].includes(path), previous=new Map(missionStates(data).map(x=>[x.id,x.status]));
    const before=data?.date, ids=new Set((data?.inbox_center?.rows||[]).map(r=>r.id));
    if(!await oldAction(path,body))return false;
    if(tracked){
      const finished=missionStates(data).filter(x=>Object.hasOwn(endLabels,x.status)&&previous.get(x.id)!==x.status&&!(x.type==='스토리 퀘스트'&&x.status==='expired'&&(!previous.has(x.id)||previous.get(x.id)==='locked')));
      if(finished.length)await showEndReports(finished);
    }
    if(path==='advance'&&data.date!==before){reset();section='홈';sub=tabs.홈[0];render();}
    if(!['new','load','inbox_read'].includes(path)){
      const current=window.legendStart?.currentSlot();if(current!==queueSlot){queue=[];queueSlot=current;}
      const fresh=(data.inbox_center?.rows||[]).filter(r=>!ids.has(r.id)&&!r.read&&Object.hasOwn(priority,r.kind)&&r.week>=data.week-1);
      queue.push(...fresh.filter(r=>!queue.some(q=>q.id===r.id)).sort((a,b)=>priority[a.kind]-priority[b.kind]));
    }
    return true;
  };
  // Home remains the dashboard; all detailed inbound activity lives in News.
  lifeHighlights=function(){const c=data.inbox_center||{};return `<p>미확인 ${c.unread||0}건 · 미처리 ${c.pending||0}건</p>${btn('수신함 열기',"jump('뉴스')",'primary')}`;};
})();
