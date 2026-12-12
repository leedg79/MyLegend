// LEGEND V23 화면 구성 (integration.js 다음에 읽힌다)
// - 화면 전체는 스크롤하지 않는다. 내용이 넘치는 칸만 그 안에서 스크롤.
// - 팀·인물 이름을 누르면 해당 화면으로 이동, 상단 ‹ 버튼으로 이전 화면 복귀.
// - 홈 대시보드, 한 화면 능력치(기술·정신·신체), 팀/선수/인물 화면.
// integration.js의 같은 이름 함수(render, home, attributes, back, jump, training, advance 등)를 덮어쓴다.
'use strict';

// ---------------------------------------------------------------- 공통 상태
let clubIndex = null;          // 구단 이름 → id
const clubCache = new Map();   // id → 구단 화면 데이터
const playerCache = new Map(); // id → 선수 공개 정보
let view = { club: null, player: null, person: null };
let trainingPlan = null;

const heroId = () => data?.profile?.hero_id || 'hero-demo';
const POS_LABEL = { GK: '골키퍼', CB: '센터백', LB: '왼쪽 풀백', RB: '오른쪽 풀백', FB: '풀백', DM: '수비형 미드필더', CM: '중앙 미드필더', AM: '공격형 미드필더', LW: '왼쪽 윙어', RW: '오른쪽 윙어', WG: '윙어', ST: '스트라이커' };
const FOOT = n => ['', '매우 약함', '약함', '보통', '좋음', '매우 좋음'][n] || '—';
const TIER = { first: '1군', reserve: '리저브', youth: '유스' };

async function loadClubIndex() {
  if (clubIndex) return;
  try {
    const list = await api('clubs');
    clubIndex = new Map(list.map(c => [c.name, c.id]));
    const leagues = new Map(list.map(c => [c.id, c.league]));
    window.clubLeagueOf = id => leagues.get(id);
    window.legendFaces?.rehydrate();
  } catch { clubIndex = new Map(); }
}

// ---------------------------------------------------------------- 이름 링크
function clubLink(name, id) {
  const cid = id || clubIndex?.get(name);
  if (!cid) return esc(name);
  return `<a class="lk club" onclick="openClub('${esc(cid)}')">${clubLogo(cid, 'logo-xs', name)}${esc(name)}</a>`;
}
function personLink(id, name) {
  return `<a class="lk" onclick="openPerson('${esc(id)}')">${esc(name)}</a>`;
}
function playerLink(id, name) {
  return `<a class="lk" onclick="openPlayer('${esc(id)}')">${esc(name)}</a>`;
}

// ---------------------------------------------------------------- 이동
function pushTrail() { trail.push([section, sub, { ...view }]); }
async function jump(s, t = tabs[s][0]) {
  pushTrail();
  section = s; sub = t;
  render();
}
function back() {
  if ($('modal').open) { $('modal').close(); return; }
  const p = trail.pop();
  if (!p) { if (section !== '홈') { section = '홈'; sub = '홈'; render(); } return; }
  [section, sub] = p;
  view = { ...p[2] };
  render();
}
async function openClub(id) {
  pushTrail();
  section = '팀'; sub = ''; view.club = id;
  render();
  if (!clubCache.has(id)) {
    try { clubCache.set(id, await api('club/' + id)); } catch (e) { alert(e.message); }
    if (section === '팀' && view.club === id) render();
  }
}
async function openPlayer(id) {
  if (id === heroId()) return jump('선수', '능력치');
  pushTrail();
  section = '선수정보'; sub = ''; view.player = id;
  render();
  if (!playerCache.has(id)) {
    try { playerCache.set(id, await api('player/' + id)); } catch (e) { alert(e.message); }
    if (section === '선수정보' && view.player === id) render();
  }
}
function openPerson(id) {
  if ($('modal').open) $('modal').close();
  pushTrail();
  section = '인물'; sub = ''; view.person = id;
  render();
}
// 관계 버블·목록에서 부르던 person(i)는 인물 화면으로 연결
function person(i) { openPerson(data.relationships[i].id); }

// ---------------------------------------------------------------- 렌더링
const SCREENS = {
  홈: { 홈: () => home() },
  선수: { 능력치: () => attributes(), 기록: () => records(), 스카우팅: () => scouting(), 에이전트: () => contractPanel() },
  축구: {
    구단: () => clubScreen(data.career_market.club_id), 경기: () => match(), 훈련: () => training(), 대회: () => competitions(),
    계약: () => contractPanel(), 에이전트: () => contractPanel(), 이적: () => grid(marketPanel(), transferPanel()),
  },
  일상: { 인간관계: () => relations(), '개인 스태프': () => staffPanel(), 생활: () => lifePanel(), 활동: () => activityPanel(), '언론·SNS': () => mediaPanel() },
  자산: { '자산 현황': () => assets(), 예금: () => investmentPanel('bank'), 주식: () => investmentPanel('stock'), 부동산: () => investmentPanel('property'), 사업: () => investmentPanel('business') },
  시스템: { 미션: () => rewardPanel('미션'), 상점: () => rewardPanel('상점'), 특별상점: () => rewardPanel('특별상점'), 보관함: () => rewardPanel('보관함'), '특성·스킬': () => skillPanel(), 설정: () => settingsScreen() },
};
function render() {
  if (!data) return;
  $('nav').innerHTML = Object.keys(tabs).map(s => btn(s, `jump('${s}')`, s === section ? 'active' : '')).join('');
  $('status').innerHTML = `${esc(data.date)}<br>${esc(data.season)} · ${data.week + 1}주차`;
  let body, head;
  if (section === '팀') { head = `<div class="subnav title">구단</div>`; body = clubScreen(view.club); }
  else if (section === '선수정보') { head = `<div class="subnav title">선수 정보</div>`; body = playerScreen(view.player); }
  else if (section === '인물') { head = `<div class="subnav title">인물</div>`; body = personScreen(view.person); }
  else {
    head = tabs[section].length > 1 ? `<div class="subnav">${tabs[section].map(t => btn(t, `jump('${section}','${t}')`, sub === t ? 'active' : '')).join('')}</div>` : '';
    body = SCREENS[section]?.[sub]?.() ?? pending();
  }
  $('main').innerHTML = `${head}<div class="view">${body}</div>`;
}

// ---------------------------------------------------------------- 홈 대시보드
function heroProfile() {
  const p = data.player, pf = data.profile || {};
  const pos = [pf.pos1, pf.pos2 && pf.pos2 !== pf.pos1 ? pf.pos2 : null].filter(Boolean).join(' / ') || p.role;
  const foot = pf.foot_right ? `오른발 ${pf.foot_right} · 왼발 ${pf.foot_left}` : '—';
  return `<div class="hero">
    ${portrait(heroId(), 'hero-face', p.name)}
    <div class="hero-info">
      <div class="hero-name">${esc(p.name)}</div>
      <div class="hero-ovr"><b>${p.ovr}</b><small>OVR</small></div>
      <div class="kv"><span>소속</span>${clubLink(data.club, data.career_market.club_id)}</div>
      <div class="kv"><span>단계</span>${esc(data.career_market.tier)} · ${data.career_market.selected ? '출전 후보' : '선발 제외'}</div>
      <div class="kv"><span>포지션</span>${esc(pos)}</div>
      <div class="kv"><span>나이</span>${p.age}세${pf.nation ? ' · ' + esc(pf.nation) : ''}</div>
      <div class="kv"><span>신체</span>${pf.height ? pf.height + 'cm · ' + pf.weight + 'kg' : '—'}</div>
      <div class="kv"><span>주발</span>${foot}</div>
    </div></div>`;
}
function careerCard() {
  const c = data.records.career, s = data.records.season;
  const row = (label, r) => `<tr><th>${label}</th><td>${fmt(r.totals.appearances)}</td><td>${fmt(r.totals.goals)}</td><td>${fmt(r.totals.assists)}</td><td>${fmt(r.average_rating)}</td><td>${fmt(r.totals.minutes)}</td></tr>`;
  return `<table class="compact"><thead><tr><th></th><th>출전</th><th>골</th><th>도움</th><th>평점</th><th>분</th></tr></thead><tbody>${row('통산', c)}${row('시즌', s)}</tbody></table>`;
}
function homeFixtures() {
  const club = data.club;
  const list = data.competitions.next.slice(0, 4);
  if (!list.length) return '<p class="muted">예정된 경기 없음</p>';
  return list.map(f => {
    const home = f.home === club, opp = home ? f.away : f.home;
    return `<div class="fx"><span class="fx-date">${esc(f.date.slice(5))}</span><span class="fx-comp">${esc(compName(f.competition))}</span><span class="fx-opp">${home ? '홈' : '원정'} · ${clubLink(opp)}</span></div>`;
  }).join('');
}
function lastResult() {
  const m = data.records.matches.at(-1);
  if (!m) return '<p class="muted">아직 경기 기록 없음</p>';
  return `<div class="fx"><span class="fx-date">${esc(m.date.slice(5))}</span><span class="fx-comp">${clubLink(m.opponent)}</span><b>${m.score.join(' : ')}</b></div>
    <p class="muted">평점 ${fmt(m.stats.rating_sum)} · ${fmt(m.stats.goals)}골 ${fmt(m.stats.assists)}도움 · ${fmt(m.minutes)}분</p>`;
}
function weekPlan() {
  const plan = getTrainingPlan();
  const names = plan.types.slice(0, plan.sessions).map(t => sessionNames[t]);
  return `<p>팀 훈련 ${plan.sessions}회 · ${names.join(' · ') || '휴식'}</p>`;
}
function lifeHighlights() {
  const w = data.social_world, l = data.life_world, items = [];
  const nm = id => personLink(id, data.relationships.find(r => r.id === id)?.name || id);
  for (const a of w.appointments) items.push(`<li><span class="tag">약속</span>${nm(a.person)} · ${esc(w.people[a.person]?.topics.find(t => t.id === a.topic)?.label || '만남')} · ${a.week === data.week ? '<b>이번 주</b>' : (a.week - data.week) + '주 후'}</li>`);
  for (const e of w.inbox) items.push(`<li><span class="tag">연락</span>${nm(e.person)} · ${({ text: '안부 문자', call: '통화 요청', meet: '만남 제안' })[e.kind] || e.kind}</li>`);
  for (const m of w.missions) items.push(`<li><span class="tag">미션</span>${esc(m.title)}</li>`);
  if (data.skill_progress.pending) items.push(`<li><span class="tag">인연</span>새 인연 이벤트 제안</li>`);
  if (l.arrears > 0) items.push(`<li><span class="tag warn">미납</span>생활비 €${fmt(l.arrears)}</li>`);
  if (l.stress >= 70) items.push(`<li><span class="tag warn">스트레스</span>${l.stress} — 휴식이 필요합니다</li>`);
  return items.length ? `<ul class="feed">${items.join('')}</ul>` : '<p class="muted">특별한 일정 없음</p>';
}
function home() {
  const p = data.player.points, l = data.life_world;
  return `<div class="dash">
    <section class="panel col">${heroProfile()}<h3>기록</h3>${careerCard()}</section>
    <section class="panel col">
      <h2>다음 경기 ${clubLink(data.club, data.career_market.club_id)}</h2>${homeFixtures()}
      <h3>지난 경기</h3>${lastResult()}
      <h3>이번 주 훈련</h3>${weekPlan()}
      <div class="actions">${btn('훈련 설정', "jump('축구','훈련')")}${btn('주간 진행', 'advance()', 'primary')}</div>
    </section>
    <section class="panel col">
      <h2>개인 일상</h2>${lifeHighlights()}
      <h3>상태</h3>
      <div class="chips"><span>행복 <b>${l.happiness}</b></span><span>스트레스 <b>${l.stress}</b></span><span>TP <b>${p.TP}</b></span><span>RP <b>${p.RP}</b></span><span>SP <b>${p.SP}</b></span><span>현금 <b>${currency(data.assets.cash)}</b></span></div>
      <div class="actions">${btn('인간관계', "jump('일상','인간관계')")}${btn('자산', "jump('자산')")}</div>
    </section></div>`;
}

// ---------------------------------------------------------------- 능력치 (한 화면)
function attributes() {
  const p = data.player;
  const cols = Object.entries(p.groups).map(([g, rows]) => `<section class="panel col attrs"><h2>${g}</h2>${rows.map(r => {
    const start = Math.max(0, Math.min(100, r.season_start));
    const growth = Math.max(0, Math.min(100 - start, r.base - r.season_start));
    return `<div class="arow" onclick="tpPopup('${r.key}')"><span class="alabel">${esc(r.label)}</span>
      <span class="abar"><i class="seg-start" style="width:${start}%"></i><i class="seg-grow" style="width:${growth}%"></i></span>
      <b class="aval">${r.effective}</b></div>`;
  }).join('')}</section>`).join('');
  return `<div class="attr-head"><span>OVR <b>${p.ovr}</b></span><span>TP <b>${p.points.TP}</b></span>
    <span class="legend"><i class="seg-start"></i>시즌 시작 <i class="seg-grow"></i>이번 시즌 성장</span><span class="muted">능력치를 누르면 TP 투자</span></div>
    <div class="dash three">${cols}</div>`;
}
function tpPopup(key) {
  const r = Object.values(data.player.groups).flat().find(x => x.key === key);
  const have = data.player.points.TP, can = r.tp_cost != null && have >= r.tp_cost;
  dialog(`<h2>${esc(r.label)} ${r.base}${r.item_effect ? ` <small>(장비 +${r.item_effect} → ${r.effective})</small>` : ''}</h2>
    <div class="chips"><span>시즌 시작 <b>${r.season_start}</b></span><span>자연 성장 <b>+${r.natural_gain}</b></span><span>TP 투자 <b>+${r.tp_gain}</b></span></div>
    <p>AXP ${fmt(r.axp)} / ${fmt(r.axp_threshold)}</p>
    <p>${r.tp_cost == null ? '최대치입니다.' : `+1 비용 <b>${r.tp_cost} TP</b> · 보유 ${have} TP`}</p>
    ${can ? btn('TP로 +1', `$('modal').close();action('tp',{key:'${key}'})`, 'primary') : ''}`);
}

// ---------------------------------------------------------------- 팀 / 선수 / 인물 화면
function clubScreen(id) {
  const c = clubCache.get(id);
  if (!c) { if (id && !clubCache.has(id)) api('club/' + id).then(x => { clubCache.set(id, x); render(); }).catch(() => {}); return '<p class="muted">불러오는 중…</p>'; }
  const table = data.competitions.tables[c.league] || [];
  const rank = table.findIndex(r => r.team === c.name);
  const row = table[rank];
  const mine = id === data.career_market.club_id;
  const fixtures = mine ? data.competitions.next.slice(0, 6) : [];
  const heroTier = { '1군': 'first', '리저브': 'reserve', '유소년': 'youth' }[data.career_market.tier];
  const groups = ['first', 'reserve', 'youth'].map(t => [t, c.roster.filter(r => r.tier === t)]).filter(([t, rs]) => rs.length || (mine && t === heroTier));
  const heroRow = () => {
    const pf = data.profile || {};
    const pos = [...new Set([pf.pos1, pf.pos2].filter(Boolean))].join(',') || data.player.role;
    return `<tr class="hl"><td>${portrait(heroId(), 'face-thumb', data.player.name)}</td><td><a class="lk" onclick="jump('선수','능력치')">${esc(data.player.name)}</a> <span class="tag">나</span></td><td>${data.player.age}</td><td>${esc(pf.nation || '—')}</td><td>${esc(pos)}</td></tr>`;
  };
  const rosterRows = (t, rs) => (mine && t === heroTier ? heroRow() : '') + rs.map(r => `<tr><td>${portrait(r.id, 'face-thumb', r.name)}</td><td>${playerLink(r.id, r.name)}</td><td>${r.start_age}</td><td>${esc(r.nation)}</td><td>${esc(r.positions)}</td></tr>`).join('');
  return `<div class="dash">
    <section class="panel col"><div class="club-head">${clubLogo(id, 'logo-lg logo-edit', c.name)}<h2>${esc(c.name)}</h2></div>
      <div class="kv"><span>리그</span>${esc(compName(c.league))}</div>
      <div class="kv"><span>순위</span>${rank >= 0 ? `${rank + 1}위 · ${row.P}경기 ${row.W}승 ${row.D}무 ${row.L}패 · 승점 ${row.Pts}` : '—'}</div>
      ${mine ? `<h3>다음 경기</h3>${fixtures.map(f => `<div class="fx"><span class="fx-date">${esc(f.date.slice(5))}</span><span class="fx-comp">${esc(compName(f.competition))}</span><span>${clubLink(f.home)} - ${clubLink(f.away)}</span></div>`).join('') || '<p class="muted">없음</p>'}` : ''}
      <h3>리그 순위</h3><div class="scroll">${miniTable(table, c.name)}</div>
    </section>
    <section class="panel col wide"><h2>선수단 <small>${c.roster.length + (mine ? 1 : 0)}명 · 2018 등록 기준${mine ? ' · 주인공 포함' : ''}</small></h2><div class="scroll">
      ${groups.map(([t, rs]) => `<h3>${TIER[t]}</h3><table class="compact"><thead><tr><th></th><th>이름</th><th>나이</th><th>국적</th><th>포지션</th></tr></thead><tbody>${rosterRows(t, rs)}</tbody></table>`).join('')}
    </div></section></div>`;
}
function miniTable(rows, highlight) {
  return `<table class="compact"><thead><tr><th>#</th><th>구단</th><th>경기</th><th>득실</th><th>승점</th></tr></thead><tbody>${rows.map((r, i) =>
    `<tr class="${r.team === highlight ? 'hl' : ''}"><td>${i + 1}</td><td>${clubLink(r.team)}</td><td>${r.P}</td><td>${r.GD}</td><td>${r.Pts}</td></tr>`).join('')}</tbody></table>`;
}
function table2(h, rows) {
  return `<table class="compact"><thead><tr>${h.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(v => `<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
function playerScreen(id) {
  const p = playerCache.get(id);
  if (!p) return '<p class="muted">불러오는 중…</p>';
  const foot = { Left: '왼발', Right: '오른발' }[p.foot] || p.foot || '—';
  return `<div class="dash">
    <section class="panel col"><div class="hero">${portrait(p.id, 'hero-face', p.name)}<div class="hero-info">
      <div class="hero-name">${esc(p.name)}</div>
      <div class="kv"><span>소속</span>${p.club ? clubLink(p.club, p.club_id) : '—'} · ${esc(TIER[p.tier] || p.tier)}</div>
      <div class="kv"><span>포지션</span>${esc(p.exact_positions || p.positions)}</div>
      <div class="kv"><span>나이</span>${p.age_now ?? p.start_age}세 · ${esc(p.nation || '—')}</div>
      <div class="kv"><span>신체</span>${p.height ? esc(p.height) + 'cm · ' + esc(p.weight) + 'kg' : '—'}</div>
      <div class="kv"><span>주발</span>${esc(foot)}</div></div></div></section>
    <section class="panel col wide"><h2>스카우팅</h2><p class="muted">다른 선수의 실제 능력치와 잠재력은 공개되지 않습니다. 관찰 기반 평가와 공개 경기 기록은 이후 버전에서 연결됩니다.</p></section>
  </div>`;
}
function personTitle(id) {
  const pi = data.people_info?.[id];
  if (!pi) return '';
  if (pi.category === '구단') return `${pi.club ? clubLink(pi.sub, pi.club) : esc(pi.sub)} ${esc(pi.title)}`;
  return [pi.title, pi.sub].filter(Boolean).map(esc).join(' · ');
}
function staffAction(id, kind) {
  const before = JSON.stringify(data.staff_world?.last ?? null);
  action('staff', { id, kind }).then(() => {
    const last = data.staff_world?.last;
    if (!last || JSON.stringify(last) === before) return;
    const title = last.label.split(' (')[0];
    if (last && last.person === id && last.week === data.week) dialog(`<h2>${esc(title)}${last.outcome !== title ? ' · ' + esc(last.outcome) : ''}</h2><p class="quote">“${esc(last.text)}”</p><p class="muted">— ${esc(last.name)}</p>`);
  });
}
function staffPanel(id) {
  const menu = data.staff_world?.menus?.[id];
  if (!menu) return '';
  return `<section class="panel col"><h2>업무</h2><div class="actions col-actions">${menu.items.map(x =>
    `<button ${x.wait ? 'disabled' : ''} onclick="staffAction('${esc(id)}','${x.kind}')">${esc(x.label)}${x.wait ? ` · ${x.wait}주 후` : ''}</button>`).join('')}</div>
    ${data.staff_world.promise ? `<p class="muted small">출전 약속: ${data.staff_world.promise.until + 1}주차까지</p>` : ''}</section>`;
}
function personScreen(id) {
  const i = data.relationships.findIndex(r => r.id === id);
  const r = data.relationships[i], p = data.social_world.people[id], pi = data.people_info?.[id] || {};
  if (!r || !p) return `<section class="panel"><h2>${esc(id)}</h2><p class="muted">아직 연락처에 없는 인물입니다.</p></section>`;
  const work = staffPanel(id);
  return `<div class="dash">
    <section class="panel col"><div class="hero">${portrait(r.id, 'hero-face', r.name)}<div class="hero-info">
      <div class="hero-name">${esc(r.name)}</div>
      <div class="kv"><span>구분</span>${esc(pi.category || '—')}</div>
      <div class="kv"><span>${pi.category === '가족' ? '관계' : '직책'}</span>${personTitle(id)}</div>
      ${pi.stage ? `<div class="kv"><span>단계</span>${esc(pi.stage)}</div>` : ''}
      ${pi.age ? `<div class="kv"><span>나이</span>${pi.age}세</div>` : ''}</div></div>
      <div class="chips"><span>친밀도 <b>${Math.round(r.intimacy)}</b></span><span>신뢰도 <b>${Math.round(r.trust)}</b></span><span>존중도 <b>${Math.round(r.respect ?? 0)}</b></span><span>갈등도 <b>${Math.round(r.conflict ?? 0)}</b></span></div>
    </section>
    <section class="panel col"><h2>연락</h2><div class="actions col-actions">
      ${btn('그냥 오랜만에 연락해봤어요', `contact('${r.id}','social_text')`)}${btn('할 얘기가 있어요. 통화 가능하세요?', `callDialog('${r.id}')`)}${btn('시간되면 한번 봐요', `bookDialog('${r.id}')`)}
      ${p.specials.map(k => btn(esc(k.label), `specialDialog('${r.id}','${k.id}')`)).join('')}</div></section>
    ${work || `<section class="panel col"><h2>최근 사건</h2><div class="scroll">${p.events.slice().reverse().map(e => `<p>${esc(e.day)} · ${esc(e.text)}</p>`).join('') || '<p class="muted">기록 없음</p>'}</div></section>`}
  </div>`;
}

// ---------------------------------------------------------------- 훈련 계획 (화면을 떠나도 유지)
function planKey() { return 'legend-training-' + heroId(); }
function getTrainingPlan() {
  if (trainingPlan && trainingPlan.hero === heroId()) return trainingPlan;
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(planKey())); } catch {}
  trainingPlan = saved || { sessions: 5, types: data.reward_growth.sessions.slice(0, 5) };
  trainingPlan.hero = heroId();
  return trainingPlan;
}
function setTrainingPlan(patch) {
  Object.assign(getTrainingPlan(), patch);
  try { localStorage.setItem(planKey(), JSON.stringify(trainingPlan)); } catch {}
}
function setSession(i, value) { const t = getTrainingPlan().types.slice(); t[i] = value; setTrainingPlan({ types: t }); }
function training() {
  const plan = getTrainingPlan(), all = data.reward_growth.sessions;
  return grid(
    panel('주간 훈련', `<label>팀 훈련 횟수 <select onchange="setTrainingPlan({sessions:Number(this.value)});render()">${[0, 1, 2, 3, 4, 5].map(i => `<option ${i === plan.sessions ? 'selected' : ''}>${i}</option>`).join('')}</select></label>
      <div class="sessions">${plan.types.slice(0, plan.sessions).map((k, i) => `<label>${i + 1}차 <select onchange="setSession(${i},this.value)">${all.map(t => `<option value="${t}" ${t === k ? 'selected' : ''}>${sessionNames[t]}</option>`).join('')}</select></label>`).join('')}</div>
      <p class="muted">설정은 저장되어 다음 주에도 유지됩니다.</p>${btn('주간 진행', 'advance()', 'primary')}`),
    panel('최근 획득 AXP', data.last ? `<div class="scroll">${table(['능력치', 'AXP'], Object.values(data.player.groups).flat().map(r => [r.label, fmt(data.last.axp_earned?.[r.key])]))}</div>` : '<p class="muted">기록 없음</p>'),
    panel('주간 기록', `<div class="scroll">${table(['주차', '훈련', '경기', '성장'], data.weekly_history.slice().reverse().map(w => [w.week, w.sessions ?? '—', w.matches ?? '—', Object.keys(w.gains || {}).length]))}</div>`));
}
function advance() {
  const plan = getTrainingPlan();
  return action('advance', { sessions: plan.sessions, session_types: plan.types.slice(0, plan.sessions), play_match: true });
}

// ---------------------------------------------------------------- 설정
function settingsScreen() {
  return `<div class="dash">
    <section class="panel col"><h2>커리어</h2>
      <p class="muted">진행 상황은 이 기기에 자동 저장됩니다(슬롯 ${legendStart.currentSlot() ?? '—'}).</p>
      <div class="actions col-actions">${btn('타이틀 화면으로', 'legendStart.toTitle()')}${btn('저장 파일 내보내기', 'exportSave()')}${btn('저장 파일을 이 슬롯에 불러오기', 'importSave()')}${btn('은퇴하기', 'retireCareer()')}</div></section>
    <section class="panel col"><h2>얼굴 DB</h2>
      <p>저장된 얼굴 <b>${fmt(legendFaces.count())}</b>명 · 사용자 사진 <b>${fmt(legendFaces.customCount())}</b>장 · 인간관계 NPC <b>${fmt(legendFaces.npcCount())}</b>명</p>
      <p>${poolLine()}</p>
      <p class="muted">얼굴을 누르면 사진을 바꿀 수 있습니다. 사진은 이 기기에만 저장됩니다. 생성 얼굴팩·NPC 얼굴팩도 같은 ‘불러오기’로 넣으면 됩니다.</p>
      <div class="actions col-actions">${btn('페이스팩 불러오기', 'importFaces()', 'primary')}${btn('페이스팩 내보내기', 'exportFaces()')}${btn('NPC 얼굴팩 내보내기', 'legendFaces.exportNpcPack()')}${btn('내 선수 얼굴 바꾸기', `legendFaces.edit(heroId(),data.player.name)`)}${btn('사용자 사진 모두 지우기', 'clearFaces()')}</div></section>
    <section class="panel col"><h2>구단 로고 · 선수 DB</h2><p>저장된 로고 <b>${fmt(legendLogos.count())}</b>개</p>
      <p class="muted">구단 화면에서 큰 로고를 누르면 바꿀 수 있습니다.</p>
      <div class="actions col-actions">${btn('로고팩 불러오기', 'importLogos()')}${btn('로고팩 내보내기', 'exportLogos()')}${btn('선수 DB 다시 불러오기', 'reloadWorldDb()')}</div></section></div>`;
}
async function exportSave() {
  const d = await api('save');
  const day = String(data?.date || '').replace(/[^0-9-]/g, '');
  legendFaces.offerFile(new File([JSON.stringify(d)], `LEGEND-save-${(data.player.name || 'player').replace(/[^\w가-힣-]/g, '')}-${day}.json`, { type: 'application/json' }), '커리어 백업 파일입니다. 설정에서 다시 불러올 수 있습니다.');
}
async function importSave() {
  const [f] = await legendFaces.pickFiles('');
  if (!f || !confirm('지금 슬롯의 커리어를 이 저장 파일로 바꿀까요?')) return;
  try { data = await legendEngine.importSave(await f.text()); trail = []; render(); alert('불러왔습니다.'); } catch (e) { alert(e.message); }
}
async function retireCareer() {
  if (!confirm(`${data.player.name} 선수를 은퇴시키고 기록을 아카이브에 보관할까요?\n이 슬롯은 비워집니다.`)) return;
  if (!confirm('정말 은퇴할까요? 되돌릴 수 없습니다.')) return;
  try { await legendEngine.retire(); data = null; legendStart.toTitle('archive'); } catch (e) { alert(e.message); }
}
function poolLine() {
  const n = legendFaces.poolCount(), m = legendFaces.poolSummary();
  return n ? `생성 얼굴 풀 <b>${n}</b>장 (선수 ${m.player || 0} · 감독 ${m.manager || 0} · 코치 ${m.coach || 0}) — 생성 선수·감독·코치에게 자동 배정` : '<span class="muted">생성 얼굴 풀 없음 — 생성 선수·감독·코치는 실루엣</span>';
}
function faceImportMsg(r) { return r.pool ? `생성 얼굴 ${r.pool}장을 얼굴 풀에 저장했습니다.` : `얼굴 ${r.added}장을 저장했습니다. (전체 ${r.total}명)`; }
async function importFaces() { try { const r = await legendFaces.importPack(); if (r) { alert(faceImportMsg(r)); render(); } } catch (e) { alert('불러오기 실패: ' + e.message); } }
async function exportFaces() { if (!legendFaces.count()) return alert('저장된 얼굴이 없습니다.'); try { await legendFaces.exportPack(); } catch (e) { alert('내보내기 실패: ' + e.message); } }
async function clearFaces() { if (confirm('사용자 사진을 모두 지울까요? 원본 사진은 남습니다. 먼저 내보내기로 백업해 두세요.')) { await legendFaces.clearCustom(); render(); } }
async function importLogos() { try { const r = await legendLogos.importPack(); if (r) { alert(`로고 ${r.added}개를 저장했습니다. (전체 ${r.total}개)`); render(); } } catch (e) { alert('불러오기 실패: ' + e.message); } }
async function exportLogos() { if (!legendLogos.count()) return alert('저장된 로고가 없습니다.'); try { await legendLogos.exportPack(); } catch (e) { alert('내보내기 실패: ' + e.message); } }
async function reloadWorldDb() { if (!confirm('선수 DB 파일을 다시 불러올까요? 불러온 뒤 앱을 다시 시작합니다.')) return; try { if (await legendWorldDb.import()) location.reload(); } catch (e) { alert('선수 DB를 불러오지 못했습니다: ' + e.message); } }

// ---------------------------------------------------------------- 표 압축 / 관계 화면
function fixtureTable(fs) {
  if (!fs.length) return '<p class="muted">경기 없음</p>';
  return `<table class="compact fixtures"><tbody>${fs.map(f => `<tr><td class="gold">${esc(f.date.slice(2))}</td><td class="muted ell">${esc(compName(f.competition))}</td><td class="ell">${clubLink(f.home)} - ${clubLink(f.away)}</td><td>${f.score ? f.score.join(':') + (f.penalties ? ' (PK)' : '') : '예정'}</td></tr>`).join('')}</tbody></table>`;
}
const CAT_COLOR = { 가족: '#c9a86a', 친구: '#6f9bd1', 구단: '#4fa38d', 전문가: '#a187c9', 지인: '#7d8a9a' };
const CAT_ORDER = ['가족', '구단', '친구', '전문가', '지인'];
function relations() {
  const contacts = data.relationships, w = data.social_world;
  const nm = id => personLink(id, data.relationships.find(r => r.id === id)?.name || id);
  const bubbles = contacts.map((r, i) => {
    const a = i * 2.399963, rad = 12 + Math.min(34, (100 - r.intimacy) * .34), size = 40 + (r.respect || 0) * .34;
    const color = CAT_COLOR[data.people_info?.[r.id]?.category] || CAT_COLOR.지인;
    return `<button class="bubble" style="left:${50 + Math.cos(a) * rad}%;top:${50 + Math.sin(a) * rad}%;width:${size}px;height:${size}px;border-color:${color};opacity:${.45 + .55 * r.trust / 100}" onclick="person(${i})">${portrait(r.id, 'bubble-face')}<span>${esc(r.name)}</span></button>`;
  }).join('');
  const inbox = w.inbox.map(e => `<li><span class="tag">${({ text: '문자', call: '전화', meet: '만남' })[e.kind] || e.kind}</span>${nm(e.person)}
      <span class="li-actions">${btn(e.kind === 'call' ? '받기' : '수락', `incoming('${e.id}','${e.kind}')`)}${btn('거절', `action('social_inbox',{id:'${e.id}',decision:'decline'})`)}</span></li>`).join('');
  const appts = w.appointments.map(a => `<li><span class="tag">약속</span>${nm(a.person)} · ${esc(w.people[a.person]?.topics.find(t => t.id === a.topic)?.label)} · ${a.week === data.week ? '이번 주' : (a.week - data.week) + '주 후'}
      ${a.week === data.week ? `<span class="li-actions">${btn('만나기', `meeting('${a.id}')`)}</span>` : ''}</li>`).join('');
  const missions = w.missions.map(m => `<li><span class="tag">미션</span>${esc(m.title)} · ${esc(m.progress ?? '')}</li>`).join('');
  return `<div class="dash">
    <section class="panel col wide"><h2>인간관계 <small class="muted">거리 친밀도 · 크기 존중도 · 선명도 신뢰도</small></h2>
      <div class="cat-legend">${Object.entries(CAT_COLOR).map(([k, c]) => `<span><i style="background:${c}"></i>${k}</span>`).join('')}</div>
      <div class="bubblemap"><div class="bubble self">${esc(data.player.name)}</div>${bubbles}</div></section>
    <section class="panel col"><h2>연락 · 약속</h2><div class="scroll"><ul class="feed">${inbox + appts + missions || '<li class="muted">새 연락 없음</li>'}</ul>
      <h3>관계 목록</h3>${table2(['인물', '구분', '관계·직책', '친밀', '신뢰'], contacts.slice().sort((a, b) => CAT_ORDER.indexOf(data.people_info?.[a.id]?.category) - CAT_ORDER.indexOf(data.people_info?.[b.id]?.category)).map(r => [personLink(r.id, r.name), esc(data.people_info?.[r.id]?.category || ''), esc(data.people_info?.[r.id]?.title || r.job), Math.round(r.intimacy), Math.round(r.trust)]))}</div></section></div>`;
}
