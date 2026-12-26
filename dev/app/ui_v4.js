// LEGEND V35 — GPT UI10 화면과 실제 엔진 연결 (UI 모양은 GPT 그대로, 데이터·동작만 연결)
// - data.ui_v4는 엔진(web_bridge._view → ui_adapter.build)이 만들어 준다.
// - 구단 상세(명성·재정·운영 방침·잔액)와 선수단 기록은 club/<id> 조회 결과로 채운다.
// - 훈련 화면 '추가' 칸 선택은 엔진 training_plan으로 저장한다(요일 0=월 … 6=일, 저녁 칸).
(() => {
  const money = n => n == null ? null : n;
  const clubMeta = {}, rosterStats = {};
  const origRender = render;
  render = function () {
    if (typeof data === 'object' && data) {
      data.ui_v4 = data.ui_v4 || {};
      data.ui_v4.club_details = clubMeta;
      data.ui_v4.roster_stats = rosterStats;
    }
    return origRender.apply(this, arguments);
  };
  const origApi = api;
  api = async function (path, body) {
    const res = await origApi(path, body);
    if (body === undefined && typeof path === 'string' && path.startsWith('club/') && res && res.id) {
      const f = res.finance || {};
      const available = f.transfer_budget ?? f.cash;
      const fin = available == null ? null : (f.cash < 0 || (f.reserve != null && f.cash < f.reserve)) ? '예산 부족' : available > 50e6 ? '매우 안정' : available > 15e6 ? '안정' : available > 0 ? '보통' : '불안';
      const pol = res.policy ? `스카우팅 범위 ${res.policy.scouting_scope} · 위험 회피 ${Math.round(res.policy.risk_aversion)}` : null;
      clubMeta[res.id] = {
        reputation: res.grade || null, finance: fin, policy: pol, balance: money(f.cash),
        revenue: f.revenue, transfer_budget: f.transfer_budget, payroll: f.payroll,
      };
      for (const p of res.roster || []) if (p.stats) rosterStats[p.id] = p.stats;
    }
    return res;
  };
  window.u5Train = (d, s, v) => {
    if (s !== 2) return;
    const cur = (data.body?.extras || []).filter(e => !(e.day === d && e.slot === 'eve'));
    if (v) cur.push({ day: d, slot: 'eve', type: v });
    action('training_plan', { extras: cur });
  };
})();

// ---------------------------------------------------------------- 선수 › 능력치 (FM 스타일, V35)
// 왼쪽: 큰 얼굴 사진과 프로필 / 가운데: 기술·정신·신체 능력치 3열(숫자 색 = 수준, 막대 = 시즌 성장) / 오른쪽: OVR·육각형·포지션·상태
(() => {
  const tone = v => v >= 85 ? 'v5' : v >= 70 ? 'v4' : v >= 55 ? 'v3' : v >= 40 ? 'v2' : 'v1';
  const XY = { GK: [36, 90], CB: [36, 72], LB: [12, 70], RB: [60, 70], FB: [12, 70], DM: [36, 57], CM: [36, 45], AM: [36, 30], LM: [12, 45], RM: [60, 45], LW: [12, 18], RW: [60, 18], WG: [12, 18], ST: [36, 12], CF: [36, 20] };
  function pitch(list) {
    return `<svg viewBox="0 0 72 100" class="fm-pitch"><rect x="2" y="2" width="68" height="96" rx="2" fill="#2f4b47" stroke="#9eb8ae"/><path d="M2 50H70M15 2V18H57V2M15 98V82H57V98" stroke="#b0c2ba" fill="none"/><circle cx="36" cy="50" r="9" fill="none" stroke="#b0c2ba"/>${list.map((k, i) => { const v = XY[k]; return v ? `<circle cx="${v[0]}" cy="${v[1]}" r="${i ? 4.5 : 6}" fill="${i ? '#8fb7e0' : '#f0c75e'}" stroke="#13202d"/>` : ''; }).join('')}</svg>`;
  }
  function fmAttributes() {
    const p = data.player, pf = data.profile || {}, sc = data.scouting?.club || {}, h = data.hero_sys || {};
    const posList = [...new Set([pf.pos1, pf.pos2].filter(Boolean))];
    const pos = posList.join(' / ') || p.role;
    const fam = h.familiarity != null ? Math.round(h.familiarity * 100) : null;
    const foot = pf.foot_right ? `오른발 ${pf.foot_right} · 왼발 ${pf.foot_left}` : '—';
    const value = data.scouting?.market?.value;
    const cols32 = data.hero32 ? Object.entries(data.hero32).map(([g, rows]) => `<section class="fm-col"><h3>${esc(g)}</h3>${rows.map(r => {
      const start = Math.max(0, Math.min(100, r.start)), grow = Math.max(0, Math.min(100 - start, r.base - r.start));
      return `<button class="fm-row" onclick="popup32('${r.key}')"><span class="fm-label">${esc(r.label)}</span><b class="fm-val ${tone(r.base)}">${r.base}</b><span class="fm-bar"><i class="seg-start" style="width:${start}%"></i><i class="seg-grow" style="width:${grow}%"></i></span></button>`;
    }).join('')}</section>`).join('') : null;
    const cols = Object.entries(p.groups).map(([g, rows]) => `<section class="fm-col"><h3>${esc(g)}</h3>${rows.map(r => {
      const start = Math.max(0, Math.min(100, r.season_start)), grow = Math.max(0, Math.min(100 - start, r.base - r.season_start));
      return `<button class="fm-row" onclick="tpPopup('${r.key}')"><span class="fm-label">${esc(r.label)}</span><b class="fm-val ${tone(r.base)}">${r.base}${r.item_effect ? `<em class="bonus ${r.item_effect > 0 ? 'up' : 'down'}">${r.item_effect > 0 ? '+' : ''}${r.item_effect}</em>` : ''}</b><span class="fm-bar"><i class="seg-start" style="width:${start}%"></i><i class="seg-grow" style="width:${grow}%"></i></span></button>`;
    }).join('')}</section>`).join('');
    return `<div class="fm-attr">
      <section class="panel fm-card">
        <div class="fm-photo">${portrait(heroId(), 'fm-face', p.name)}<span class="fm-pos">${esc(pos)}</span></div>
        <div class="fm-name">${esc(p.name)}</div>
        <div class="fm-club">${clubLink(data.club, data.career_market.club_id)}</div>
        <dl class="fm-facts">
          <dt>나이</dt><dd>${p.age}세</dd><dt>국적</dt><dd>${esc(pf.nation || '—')}</dd>
          <dt>신장</dt><dd>${pf.height ? pf.height + 'cm' : '—'}</dd><dt>체중</dt><dd>${pf.weight ? pf.weight + 'kg' : '—'}</dd>
          <dt>주발</dt><dd>${foot}</dd><dt>가치</dt><dd>${value != null ? euro(value) : '—'}</dd>
        </dl>
      </section>
      <section class="panel fm-attrs${cols32 ? ' a32' : ''}">${cols32 || cols}<p class="fm-legend muted tiny"><span><i class="seg-start"></i>시즌 시작</span><span><i class="seg-grow"></i>이번 시즌 성장</span><span>${cols32 ? '항목을 누르면 성장 진행도' : '숫자를 누르면 TP 투자'}</span></p></section>
      <section class="panel fm-side">
        <div class="fm-ovr"><b>${p.ovr}</b><div><small>OVERALL</small><span>${data.ovr_exact != null ? data.ovr_exact.toFixed(1) : ''}</span></div><div class="fm-tp"><small>TP</small><b class="gold">${p.points.TP}</b></div></div>
        <div class="fm-side-grid"><div class="radar-box">${radar(data.hero_areas || {}, sc.areas || {}, 150)}</div>${pitch(posList.length ? posList : [p.role])}</div>
        <div class="fm-status"><span>컨디션 <b class="${h.condition < 70 ? 'warn' : ''}">${fmt(h.condition)}</b></span><span>피로 <b>${fmt(h.fatigue)}</b></span><span>전술 숙련 <b>${fam ?? '—'}%</b></span>${h.injury_days ? `<span>부상 <b class="warn">${h.injury_days}일</b></span>` : ''}</div>
        ${typeof skillChips === 'function' ? skillChips() : ''}
      </section></div>`;
  }
  window.popup32 = key => {
    const r = Object.values(data.hero32).flat().find(x => x.key === key);
    dialog(`<h2>${esc(r.label)} ${r.base}</h2>
      <div class="chips"><span>시즌 시작 <b>${r.start}</b></span><span>이번 시즌 성장 <b>+${r.base - r.start}</b></span></div>
      ${r.axp_threshold != null ? `<p>성장 진행도 ${fmt(r.axp)} / ${fmt(r.axp_threshold)}</p>` : '<p class="muted">훈련·경기로 직접 오르지 않는 항목입니다.</p>'}
      ${r.tp_cost == null ? '' : `<p>+1 비용 <b>${r.tp_cost} TP</b> · 보유 ${data.player.points.TP} TP</p>${data.player.points.TP >= r.tp_cost ? btn('TP로 +1', `$('modal').close();action('tp',{key:'${r.key}'})`, 'primary') : ''}`}`);
  };
  SCREENS.선수.능력치 = fmAttributes;
})();

// ---------------------------------------------------------------- 선수 › 에이전트 (V36)
// 계약한 에이전트의 얼굴·정보·관계와 업무 요청 버튼, 계약 가능한 에이전트 목록(등급 제한)을 실제 엔진 데이터로 보여 준다.
(() => {
  const arg = x => esc(JSON.stringify(String(x)));
  const row = (k, v) => `<div class="u8-row"><span>${esc(k)}</span><b>${v == null || v === '' ? '—' : esc(String(v))}</b></div>`;
  const box = (t, b, cls = '') => `<section class="panel u8-panel ${cls}"><h2>${t}</h2><div class="u8-scroll">${b}</div></section>`;
  const meter = (n, v) => `<div class="u8-meter"><span>${n}</span><b>${v == null ? '—' : Math.round(v)}</b><div><i style="width:${Math.max(0, Math.min(100, +v || 0))}%"></i></div></div>`;
  const GRADE_NOTE = { S: '세계 정상급 선수 담당', A: '상위권 선수 담당', B: '중견 선수 담당', C: '신인·하위권 선수 담당' };
  const gradeTag = g => g ? `<span class="v36-grade g${g}">${g}</span>` : '';
  const eur = n => n == null ? '—' : '€' + Math.round(n).toLocaleString('ko-KR');
  function mine(a) {
    const known = !!data.social_world?.people?.[a.id];
    return `<div class="u8-agenthero v36-agenthero">${portrait(a.id, 'u8-agentface v36-agentface', a.name)}<div>
      <button class="u4-link" onclick="openPerson(${arg(a.id)})">${esc(a.name)}</button> ${gradeTag(a.grade)}
      ${row('에이전시', a.agency)}${row('국적', a.nation)}${row('나이', a.age)}${row('전문 분야', a.specialty ? a.specialty + ' 전문' : null)}</div></div>
      ${meter('친밀도', a.intimacy)}${meter('신뢰도', a.trust)}${meter('존중도', a.respect)}
      ${row('수수료', a.fee + '% (연봉 기준)')}${row('담당 선수', a.clients + '명')}${row('에이전트 인맥', a.network + '명')}
      <div class="u8-actions">${known ? `<button onclick="callDialog(${arg(a.id)})">☎ 통화</button><button onclick="bookDialog(${arg(a.id)})">♙ 만남</button>` : ''}</div>`;
  }
  function work(a) {
    if (!a) return '<p class="muted">에이전트와 계약하면 이적 시장 타진, 재계약 협상, 스폰서 발굴, 이미지 관리를 맡길 수 있습니다.</p>';
    const items = (a.work || []).map(x => `<div class="u8-job"><b>${esc(x.label)}</b>${x.wait ? `<small>${x.wait}주 후 가능</small>` : `<button onclick="peopleAction(${arg(a.id)},${arg(x.kind)})">요청</button>`}</div>`).join('');
    const cm = data.career_market || {};
    const st = [];
    if (a.probe_weeks) st.push(`이적 시장 타진 중 · ${a.probe_weeks}주 남음`);
    if (cm.renewal) st.push('재계약안 도착 · 축구 › 계약에서 확인');
    if (cm.sponsor) st.push('스폰서 제안 도착 · 축구 › 계약에서 확인');
    if ((cm.offers || []).length) st.push(`이적 제안 ${cm.offers.length}건`);
    const c = data.assets?.contract;
    return items + '<h3>진행 상황</h3>' + (st.length ? st.map(x => `<div class="u8-job"><b>${esc(x)}</b></div>`).join('') : '<p class="muted">진행 중인 업무 없음</p>')
      + row('선수 계약', c?.salary ? eur(c.salary) + ' / 년' : '미체결') + row('계약 만료', c?.end_year ? `${c.end_year}년 ${c.end_month || ''}월` : null);
  }
  function market(a) {
    const u = data.ui_v4 || {}, band = u.agent_band || {}, list = u.agent_candidates || [];
    const head = `<div class="v36-band">${gradeTag(band.grade)}<div><b>내 시장 등급 ${esc(band.grade || '—')}</b><small>선수 가치 ${eur(band.value)} · 세계 ${band.rank ? band.rank.toLocaleString('ko-KR') + '위' : '—'}</small><small>${esc(GRADE_NOTE[band.grade] || '')} 이하 등급 에이전트와 계약할 수 있습니다.</small></div></div>`;
    if (a) return head + '<p class="muted">계약 중에는 다른 에이전트와 계약할 수 없습니다. 등급이 바뀌어도 지금 에이전트와의 계약은 유지됩니다.</p>';
    const rows = list.map(x => {
      const act = !x.eligible ? `<small class="v36-lock">${x.grade}급 · 등급 부족</small>`
        : x.offer ? `<button onclick="action('agent_accept',{id:${arg(x.id)}})">계약</button>`
        : `<button onclick="peopleAction(${arg(x.id)},'agent_sign')">계약 요청</button>`;
      return `<div class="u8-contact">${portrait(x.id, 'face-thumb', x.name)}<div><button class="u4-link" onclick="openPerson(${arg(x.id)})">${esc(x.name)}</button> ${gradeTag(x.grade)}<small>${esc(x.specialty || '')} 전문${x.offer ? ' · 먼저 제안함' : ''}</small></div>${act}</div>`;
    }).join('');
    return head + '<h3>아는 에이전트 · 받은 제안</h3>' + (rows || '<p class="muted">아는 에이전트가 없습니다. 실력과 인지도가 오르면 제안이 옵니다.</p>');
  }
  function agentScreen() {
    const a = data.ui_v4?.agent || null;
    return `<div class="u8-agent">${box('내 에이전트', a ? mine(a) : '<p class="v36-empty">계약된 에이전트 없음</p>')}${box('업무 요청', work(a))}${box(a ? '시장 등급' : '에이전트 계약', market(a))}</div>`;
  }
  SCREENS.선수.에이전트 = agentScreen;
})();

// ---------------------------------------------------------------- 실제 선수와의 관계 (V36)
// 선수 화면: 아는 선수면 관계 값과 인물 화면 버튼, 모르는 선수면 소개해 줄 수 있는 사람과 소개 요청 버튼.
// 인간관계 화면: 선수가 먼저 만나자고 한 연락(동료·에이전트를 통해)을 연락 목록 맨 위에 보여 준다.
(() => {
  const arg = x => esc(JSON.stringify(String(x)));
  const gradeTag = g => g ? `<span class="v36-grade g${g}">${g}</span>` : '';
  function relBox(id, rel) {
    const ag = rel.agent ? `<div class="kv"><span>에이전트</span>${esc(rel.agent.name)} ${gradeTag(rel.agent.grade)} · ${esc(rel.agent.agency || '')}</div>` : '';
    if (rel.known) {
      return `<h3>나와의 관계</h3>${ag}<div class="chips"><span>${esc(rel.status || '')}</span><span>친밀 <b>${Number(rel.intimacy).toFixed(1)}</b></span><span>신뢰 <b>${Number(rel.trust).toFixed(1)}</b></span><span>존중 <b>${Number(rel.respect).toFixed(1)}</b></span></div>
        <div class="actions">${btn('인물 화면 · 상호작용', `openPerson(${arg(rel.id)})`)}</div>
        <p class="muted small">친밀도 80 이상이 되면 인간관계 지도에도 나타납니다.</p>`;
    }
    const list = (rel.connectors || []).map(x => `<div class="v36-conn">${portrait(x.id, 'face-thumb', x.name)}<div><b>${esc(x.name)}</b><small>${esc(x.why)} · 성공 가능성 ${Math.round(x.chance * 100)}%</small></div>${rel.wait ? `<small class="muted">${rel.wait}주 후</small>` : `<button onclick="v36Intro(${arg(id)},${arg(x.id)})">소개 요청</button>`}</div>`).join('');
    return `<h3>나와의 관계</h3>${ag}<p class="muted small">아직 연락처가 없는 선수입니다. 이 선수를 아는 사람에게 소개를 부탁할 수 있습니다(여유 시간 1시간).</p>
      ${list || '<p class="muted small">지금은 소개해 줄 수 있는 사람이 없습니다. 같은 팀 동료나 에이전트와 가까워지면 길이 생깁니다.</p>'}`;
  }
  const oldSheet = playerSheet;
  playerSheet = function (id) {
    const p = oldSheet(id);
    const rel = playerCache.get(id)?.relation;
    if (!rel || rel.error) return p;
    p.body = p.body.replace('<p class="muted">연락처 확보 후 상호작용 가능</p>', '') .replace(/<\/div><\/div>\s*$/, `<div class="v36-rel">${relBox(id, rel)}</div></div></div>`);
    return p;
  };
  window.v36Intro = async (target, via) => {
    if (!await action('player_people', { kind: 'intro', target, via })) return;
    try { playerCache.set(target, await api('player/' + target)); } catch (e) { /* keep old card */ }
    render();
    const last = data.player_people?.last;
    if (last && last.target === target && last.text) dialog(`<h2>소개 요청 · ${last.ok ? '성공' : '실패'}</h2><p>${esc(last.text)}</p>`);
  };
  window.v36Incoming = async (target, accept) => {
    if (!await action('player_people', { kind: 'incoming', target, accept })) return;
    playerCache.delete(target);
    const last = data.player_people?.last;
    if (accept && last && last.target === target && last.text) dialog(`<h2>새로운 만남</h2><p>${esc(last.text)}</p>`);
  };
  const oldRelations = relations;
  relations = function () {
    let html = oldRelations();
    const inc = data.player_people?.incoming || [];
    if (!inc.length) return html;
    const items = inc.map(x => `<li><span class="tag">선수</span>${esc(x.name || '')} <small class="muted">· ${esc(x.via_name)}의 소개로 만나자고 함</small>
      <span class="li-actions">${btn('만나기', `v36Incoming(${arg(x.target)},true)`)}${btn('거절', `v36Incoming(${arg(x.target)},false)`)}</span></li>`).join('');
    html = html.replace('<ul class="feed">', '<ul class="feed">' + items).replace('<li class="muted">새 연락 없음</li>', '');
    return html;
  };
})();

// ---------------------------------------------------------------- 일상 › 퀘스트 (V36 1단계: 친구 사업 · 악성 기사 · 사라진 이적 제안)
(() => {
  const arg = x => esc(JSON.stringify(String(x)));
  const box = (t, b, cls = '') => `<section class="panel u8-panel ${cls}"><h2>${t}</h2><div class="u8-scroll">${b}</div></section>`;
  const STATUS = { offered: '제안 받음', active: '진행 중', waiting: '결과 대기', done: '완료', failed: '실패', declined: '거절' };
  let sel = null, archive = false;
  const list = () => data.quests?.quests || [];
  function item(q) {
    const left = q.status === 'active' || q.status === 'offered' ? (q.weeks_left > 0 ? `${q.weeks_left}주 남음` : '이번 주 기한') : STATUS[q.status];
    return `<button class="v36-q ${q.id === sel ? 'on' : ''} s-${q.status}" onclick="v36Quest(${arg(q.id)})">${q.giver ? portrait(q.giver, 'face-thumb', q.giver_name) : '<span class="v36-q-ico">📰</span>'}
      <span><b>${esc(q.title)}</b><small>${esc(q.giver_name)} · ${esc(q.kind)}</small></span><em>${esc(left)}</em></button>`;
  }
  function detail(q) {
    if (!q) return '<p class="muted">사건을 고르면 자세한 내용이 나옵니다. 사건은 주인공의 상황(친구·돈·기사·이적)에 따라 가끔 생깁니다.</p>';
    const log = q.log.map(x => `<li><small>${x.week + 1}주차</small> ${esc(x.text)}</li>`).join('');
    const clues = q.clues.length ? q.clues.map(x => `<li>${esc(x)}</li>`).join('') : '<li class="muted">아직 확인한 단서 없음</li>';
    let act = '';
    if (q.status === 'offered') act = `<div class="u8-actions">${btn('이야기 더 들어 보기', `v36QuestDo(${arg(q.id)},'accept',true)`, 'primary')}${btn('거절', `v36QuestDo(${arg(q.id)},'accept',false)`)}</div>`;
    if (q.status === 'active') {
      act = '<h3>할 수 있는 일 <small class="muted">(이번 주 면담 · 여유 시간 사용)</small></h3>' + (q.actions || []).map(a => `<div class="v36-act"><div><b>${esc(a.label)}</b><small>${a.person_name ? esc(a.person_name) + ' · ' : ''}${a.hours}시간${a.cost ? ' · €' + a.cost.toLocaleString('ko-KR') : ''}${a.note ? ' · ' + esc(a.note) : ''}</small>${a.hint ? `<small class="v36-hint">${esc(a.hint)}</small>` : ''}</div>${a.available ? `<button onclick="v36QuestDo(${arg(q.id)},'act',${arg(a.id)})">하기</button>` : ''}</div>`).join('')
        + '<h3>결정</h3><div class="v36-choices">' + (q.choices || []).map(c => `<button ${c.available ? '' : 'disabled'} onclick="v36QuestChoose(${arg(q.id)},${arg(c.id)},${arg(c.label)})">${esc(c.label)}${c.available ? '' : ' · 근거 부족'}</button>`).join('') + '</div>';
    }
    const res = q.result ? `<h3>결과</h3><p>${esc(q.result.text || '')}</p>` : '';
    return `<div class="v36-qhead"><b>${esc(q.title)}</b> <span class="tag">${esc(STATUS[q.status])}</span> <small class="muted">${q.week + 1}주차 시작 · 기한 ${q.deadline + 1}주차</small></div>
      ${act}${q.status === 'active' || q.clues.length ? `<h3>확보한 단서</h3><ul class="v36-clues">${clues}</ul>` : ''}${q.status === 'waiting' && q.payout_week != null ? `<p>정산 예정: ${q.payout_week + 1}주차</p>` : ''}${res}<h3>기록</h3><ul class="v36-log">${log}</ul>`;
  }
  function screen() {
    const qs = list().filter(q => archive ? !['offered','active','waiting'].includes(q.status) : ['offered','active','waiting'].includes(q.status));
    if (sel && !qs.some(q => q.id === sel)) sel = null;
    if (!sel) sel = (qs.find(q => q.status === 'active' || q.status === 'offered') || qs[0])?.id || null;
    const q = qs.find(x => x.id === sel);
    return `<div class="v36-quests">${box('사건 목록', `<div class="u8-actions">${btn(archive ? '진행 중 보기' : '종료 기록 보기', 'v36QuestArchive()')}</div>` + (qs.length ? qs.map(item).join('') : '<p class="muted">해당 사건이 없습니다.</p>'))}${box('사건 내용', detail(q))}</div>`;
  }
  window.v36QuestArchive = () => { archive = !archive; sel = null; render(); };
  window.v36Quest = id => { sel = id; render(); };
  window.v36QuestDo = (id, kind, x) => action('quest', kind === 'accept' ? { id, kind, accept: x } : { id, kind, action: x });
  window.v36QuestChoose = (id, choice, label) => { if (confirm(`'${label}'(으)로 결정할까요? 되돌릴 수 없습니다.`)) action('quest', { id, kind: 'choose', choice }); };
  SCREENS.일상.퀘스트 = screen;
  if (!tabs.일상.includes('퀘스트')) tabs.일상.splice(1, 0, '퀘스트');
  const oldAdvance = advance;
  advance = async function () {
    const due = (data.quests?.quests || []).filter(q => (data.quests?.due || []).includes(q.id));
    if (due.length && !confirm(`이번 주가 기한인 사건이 있습니다: ${due.map(q => q.title).join(', ')}\n그대로 다음 주로 넘어갈까요?`)) return;
    return oldAdvance.apply(this, arguments);
  };
})();
