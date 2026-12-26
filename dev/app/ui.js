
// LEGEND V23 화면 구성 (integration.js 다음에 읽힌다)
// - 화면 전체는 스크롤하지 않는다. 내용이 넘치는 칸만 그 안에서 스크롤.
// - 팀·인물 이름을 누르면 해당 화면으로 이동, 상단 ‹ 버튼으로 이전 화면 복귀.
// - 홈 대시보드, 한 화면 능력치(기술·정신·신체), 팀/선수/인물 화면.
// integration.js의 같은 이름 함수(render, home, attributes, back, jump, training, advance 등)를 덮어쓴다.
'use strict';

// ---------------------------------------------------------------- 공통 상태
let clubIndex = null;          // 구단 이름 → id
class ViewCache extends Map {
  constructor(limit) { super(); this.limit = limit; }
  set(k,v) {
    this.delete(k);
    if (this.size >= this.limit) this.delete(this.keys().next().value);
    return super.set(k,v);
  }
}
const clubCache = new ViewCache(16);   // id → 구단 화면 데이터
const playerCache = new ViewCache(100); // id → 선수 공개 정보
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
  if (/^(NT|U23)-/.test(cid||'')) return clubLogo(cid.replace(/^U23-/,'NT-'),'logo-xs',name)+esc(name);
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
  선수: { 능력치: () => attributes(), 기록: () => records(), 스카우팅: () => heroScouting(), 에이전트: () => contractPanel() },
  축구: {
    구단: () => clubScreen(data.career_market.club_id), 경기: () => match(), 훈련: () => training(), 대회: () => competitions(),
    계약: () => contractPanel(), 에이전트: () => contractPanel(), 이적: () => grid(marketPanel(), transferPanel()),
  },
  일상: { 인간관계: () => relations(), '개인 스태프': () => staffPanel(), 생활: () => lifePanel(), 활동: () => activityPanel(), '언론·SNS': () => mediaPanel() },
  자산: { '자산 현황': () => assets(), 예금: () => investmentPanel('bank'), 주식: () => investmentPanel('stock'), 부동산: () => investmentPanel('property'), 사업: () => investmentPanel('business') },
  시스템: { 미션: () => rewardPanel('미션'), 상점: () => rewardPanel('상점'), 특별상점: () => rewardPanel('특별상점'), 보관함: () => rewardPanel('보관함'), '특성·스킬': () => skillScreen(), 설정: () => settingsScreen() },
};
const STUDIO_ICONS = {
  홈: '<path d="M3 10 12 3l9 7v10h-6v-6H9v6H3z"/>',
  선수: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-3a8 8 0 0 1 16 0v3z"/>',
  축구: '<circle cx="12" cy="12" r="9"/><path d="m12 7 5 4-2 6H9l-2-6zM12 3v4m9 4h-4m-2 6 3 4M9 17l-3 4m1-10H3"/>',
  일상: '<circle cx="8" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M2 20v-3a6 6 0 0 1 12 0v3zm14 0h6v-3a5 5 0 0 0-6-4"/>',
  자산: '<path d="M3 5h18v14H3zM3 9h18m-5 5h3M7 14h4"/>',
  시스템: '<circle cx="12" cy="12" r="3"/><path d="m10 2 4 0 1 4 4-1 2 4-3 3 3 3-2 4-4-1-1 4h-4l-1-4-4 1-2-4 3-3-3-3 2-4 4 1z"/>'
};
function studioIcon(k) { return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${STUDIO_ICONS[k] || ''}</svg>`; }
function studioHeading(k, label, detail='') { return `<h2 class="studio-heading"><span class="studio-index">${k}</span><span>${label}</span>${detail ? `<small>${detail}</small>` : ''}</h2>`; }
function render() {
  if (!data) return;
  $('nav').innerHTML = Object.keys(tabs).map(s => `<button class="nav-item ${s === section ? 'active' : ''}" onclick="jump('${s}')" aria-current="${s === section ? 'page' : 'false'}">${studioIcon(s)}<span>${s}</span></button>`).join('');
  $('status').innerHTML = `${esc(data.date)}<br>${esc(data.season)} · ${data.week + 1}주차`;
  let body, head;
  if (section === '팀') { head = `<div class="subnav title">구단</div>`; body = clubScreen(view.club); }
  else if (section === '선수정보') { head = `<div class="subnav title">선수 정보</div>`; body = playerScreen(view.player); }
  else if (section === '인물') { head = `<div class="subnav title">인물</div>`; body = personScreen(view.person); }
  else {
    head = tabs[section].length > 1 ? `<div class="subnav">${tabs[section].map(t => btn(t, `jump('${section}','${t}')`, sub === t ? 'active' : '')).join('')}</div>` : '';
    body = SCREENS[section]?.[sub]?.() ?? pending();
  }
  $('main').dataset.section = section; $('main').dataset.screen = sub; $('main').innerHTML = `${head}<div class="view">${body}</div>`;
}

// ---------------------------------------------------------------- 홈 대시보드
function heroProfile() {
  const p = data.player, pf = data.profile || {};
  const pos = [pf.pos1, pf.pos2 && pf.pos2 !== pf.pos1 ? pf.pos2 : null].filter(Boolean).join(' / ') || p.role;
  const foot = pf.foot_right ? `오른발 ${pf.foot_right} · 왼발 ${pf.foot_left}` : '—';
  return `<div class="hero studio-identity">
    <div class="identity-portrait">${portrait(heroId(), 'hero-face', p.name)}<span class="identity-pos">${esc(pos)}</span></div>
    <div class="hero-info"><div class="identity-kicker">MY CAREER · PLAYER</div><div class="hero-name">${esc(p.name)}${pf.free_mode ? ' <span class="tag">자유 모드</span>' : ''}</div>
      <div class="identity-club">${clubLink(data.club, data.career_market.club_id)}</div>
      <div class="hero-ovr"><b>${p.ovr}</b><small>OVERALL<br>RATING</small></div>
      <div class="identity-status">${esc(data.career_market.tier)} · ${data.career_market.selected ? '출전 후보' : '선발 제외'}</div>
    </div></div><div class="identity-facts"><div><small>나이 · 국적</small><b>${p.age}세${pf.nation ? ' · '+esc(pf.nation) : ''}</b></div><div><small>신장 · 체중</small><b>${pf.height ? pf.height+'cm · '+pf.weight+'kg' : '—'}</b></div><div class="identity-foot"><small>주발</small><b>${foot}</b></div></div>`;
}
function careerCard() {
  const c = data.records.career, s = data.records.season;
  const row = (label, r) => `<tr><th>${label}</th><td>${fmt(r.totals.appearances)}</td><td>${fmt(r.totals.goals)}</td><td>${fmt(r.totals.assists)}</td><td>${fmt(r.average_rating)}</td><td>${fmt(r.totals.minutes)}</td></tr>`;
  const L = data.leaders?.hero_row;
  const league = L ? `<tr><th>리그</th><td>${fmt(L.apps)}</td><td>${fmt(L.goals)}</td><td>${fmt(L.assists)}</td><td>${L.rating != null ? L.rating.toFixed(1) : '—'}</td><td>${fmt(L.minutes)}</td></tr>` : '';
  return `<table class="compact"><thead><tr><th></th><th>출전</th><th>골</th><th>도움</th><th>평점</th><th>분</th></tr></thead><tbody>${row('통산', c)}${row('시즌', s)}${league}</tbody></table>
    <p class="muted tiny">시즌 = 모든 대회 · 리그 = ${esc(compName(data.leaders?.code || data.competitions.league))}</p>`;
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
const MISSION_STATUS = { offered: '제안 받음', active: '진행 중', complete: '완료', failed: '실패', expired: '만료', declined: '거절', excused: '면제' };
const MISSION_METRIC = {
  sessions: n => `훈련 ${n}회 참여 — 주간 진행 때 실제로 받은 구단 훈련과 개인 훈련 횟수만큼 올라갑니다(구단 훈련 주 10회, 부상 중에는 0회).`,
  appearances: n => `경기 ${n}회 출전 — 소속 팀 경기에 출전한 횟수만큼 올라갑니다.`,
};
function missionItem(m) {
  return `<li class="tap" onclick="missionInfo('${m.id}')"><span class="tag">미션</span>${esc(m.title)} <small class="muted">${m.status === 'active' ? `${m.progress}/${m.target}` : MISSION_STATUS[m.status] || ''}</small><span class="info-dot">!</span></li>`;
}
function missionInfo(id) {
  const m = data.social_world.missions.find(x => x.id === id);
  if (!m) return;
  const who = data.relationships.find(r => r.id === m.person);
  const left = m.deadline - data.week;
  const skill = m.skill ? (data.skill_labels?.[m.skill] || m.skill) : null;
  const professional=m.kind==='professional_goal';
  const cond = (MISSION_METRIC[m.metric] || (n => `${esc(m.description)} (${n})`))(m.target);
  dialog(`<h2>${esc(m.title)} <small class="muted">${MISSION_STATUS[m.status] || ''}</small></h2>
    <p class="muted small">${who ? '제안한 사람: ' + esc(who.name) + ' · ' : ''}${esc(m.description)}</p>
    <table class="compact wrap"><tbody>
      <tr><th>달성 조건</th><td>${cond}</td></tr>
      <tr><th>진행</th><td>${m.progress} / ${m.target}${m.status === 'offered' ? ' (수락한 뒤부터 셉니다)' : ''}</td></tr>
      <tr><th>기한</th><td>${m.deadline + 1}주차까지 · ${left >= 0 ? left + '주 남음' : '지남'}${m.status === 'offered' ? ` (수락 후 ${m.duration||8}주간 수행)` : ''}</td></tr>
      <tr><th>보상</th><td>${professional?`TP +${m.reward_tp} · 신뢰 +${m.reward_trust} · 존중 +${m.reward_respect} (관계 탄성 적용)`:`SP +${m.reward}`} · ${m.status === 'complete' ? '지급 완료' : ['failed','expired','declined','excused'].includes(m.status) ? '미지급' : '달성 시 지급'}${skill ? ` · 특성 ‘${esc(skill)}’ 해금` : ''}</td></tr>
      ${professional?`<tr><th>미달 시</th><td>${m.fail_trust?`신뢰 ${m.fail_trust} (관계 탄성 적용)`:'추가 감점 없음'} · 부상 등 수행 제한 시 면제</td></tr>${m.result?`<tr><th>결과</th><td>${esc(m.result)}</td></tr>`:''}`:''}
    </tbody></table>
    ${m.status === 'offered' ? `<div class="actions">${btn('수락', `$('modal').close();action('social_mission',{id:'${m.id}',accept:true})`, 'primary')}${btn('거절', `$('modal').close();action('social_mission',{id:'${m.id}',accept:false})`)}</div>` : ''}`);
}
function weekPlan() {
  const b = data.body;
  return `<p>구단 훈련 주 10회${b?.extras?.length ? ` + 개인 ${b.extras.length}회` : ''} · 피로 ${fmt(b?.risk?.fatigue)}${b?.current ? ` · <b class="bad">부상 ${b.current.remaining}일</b>` : ''}</p>`;
}
function lifeHighlights() {
  const w = data.social_world, l = data.life_world, items = [];
  const nm = id => personLink(id, data.relationships.find(r => r.id === id)?.name || id);
  for (const a of w.appointments) items.push(`<li><span class="tag">약속</span>${nm(a.person)} · ${esc(w.people[a.person]?.topics.find(t => t.id === a.topic)?.label || '만남')} · ${a.week === data.week ? '<b>이번 주</b>' : (a.week - data.week) + '주 후'}</li>`);
  for (const e of w.inbox) items.push(`<li><span class="tag">연락</span>${nm(e.person)} · ${({ text: '안부 문자', call: '통화 요청', meet: '만남 제안', proposal: e.topic })[e.kind] || e.kind}</li>`);
  for (const m of w.missions.filter(m => ['offered', 'active'].includes(m.status))) items.push(missionItem(m));
  if (data.skill_progress.pending) items.push(`<li><span class="tag">인연</span>새 인연 이벤트 제안</li>`);
  if (l.arrears > 0) items.push(`<li><span class="tag warn">미납</span>생활비 €${fmt(l.arrears)}</li>`);
  if (l.stress >= 70) items.push(`<li><span class="tag warn">스트레스</span>${l.stress} — 휴식이 필요합니다</li>`);
  return items.length ? `<ul class="feed">${items.join('')}</ul>` : '<p class="muted">특별한 일정 없음</p>';
}
function home() {
  const l = data.life_world;
  const gauges = [['컨디션',data.hero_sys?.condition,''],['전술 숙련',data.hero_sys?.familiarity != null ? Math.round(data.hero_sys.familiarity * 100) : null,'%'],['행복',l.happiness,''],['스트레스',l.stress,'']];
  return `<div class="dash home6 studio-home">
    <section class="panel col h-prof">${heroProfile()}<div class="studio-career">${studioHeading('01','커리어 기록','CAREER')}${careerCard()}</div>
      <div class="studio-last">${studioHeading('02','지난 경기','LAST MATCH')}${lastResult()}</div>
      <div class="studio-vitals">${gauges.map(([k,v,u])=>`<div class="vital"><div><span>${k}</span><b>${fmt(v)}${v!=null?u:''}</b></div><div class="vital-track"><i style="width:${Math.min(100,Math.max(0,+v||0))}%" class="${k==='스트레스'?'stress':''}"></i></div></div>`).join('')}</div></section>
    <section class="panel col h-next">${studioHeading('03','다음 경기','MATCHDAY')}${nextMatchCard()}</section>
    <section class="panel col h-ovr">${studioHeading('04','OVR 변화','PROGRESSION')}${ovrChart()}</section>
    <section class="panel col h-table">${studioHeading('05',esc(compName(data.competitions.league))+' 순위','TABLE')}${homeTable()}</section>
    <section class="panel col h-lead">${studioHeading('06','개인 순위',esc(compName(data.leaders?.code || data.competitions.league))+' · 리그')}${leadersBox()}</section>
    <section class="panel col h-week"><div class="week-caption"><span class="studio-index">07</span><div><strong>이번 주</strong><small>WEEK ${data.week + 1}</small></div></div><div class="week-plan">${weekPlan()}</div><div class="week-events">${lifeHighlights()}</div></section></div>`;
}
const clubIdOf = name => clubIndex?.get(name);
function nextMatchCard() {
  const list = data.competitions.next;
  const f = list[0];
  if (!f) return '<p class="muted">예정된 경기 없음</p>';
  const side = (name, label) => `<div class="nm-team">${clubLogo(clubIdOf(name), 'logo-match', name)}<div class="nm-name">${clubLink(name, clubIdOf(name))}</div><small class="muted">${label}</small></div>`;
  const more = list.slice(1, 3).map(g => { const home = g.home === data.club, opp = home ? g.away : g.home;
    return `<div class="fx"><span class="fx-date">${esc(g.date.slice(5))}</span><span class="fx-opp">${home ? '홈' : '원정'} · ${clubLink(opp, clubIdOf(opp))}</span></div>`; }).join('');
  return `<div class="fixture-feature"><div class="nm-meta">${esc(f.date.slice(5).replace('-', '/'))} · ${esc(compName(f.competition))}</div><div class="nm">${side(f.home, '홈')}<div class="nm-vs"><span>VS</span><small>예정</small></div>${side(f.away, '원정')}</div></div><div class="fixture-more">${more}</div>`;
}
// 홈: 이번 시즌 OVR을 주 단위로(가로 1눈금 = 1주, 시즌 1~52주, 세로 = OVR)
function seasonOf(dateStr) { const d = new Date(dateStr + 'T00:00:00'); return d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1; }
function seasonWeek(dateStr) { const d = new Date(dateStr + 'T00:00:00'), s = new Date(seasonOf(dateStr) + '-07-01T00:00:00'); return Math.min(52, Math.floor((d - s) / 864e5 / 7) + 1); }
function ovrChart() {
  const all = data.ovr_hist || [];
  const now = data.ovr_exact ?? data.player.ovr;
  const today = data.assets?.date || data.date || (all.length ? all[all.length - 1][1] : null);
  const season = today ? seasonOf(today) : null;
  const byWeek = new Map();
  for (const [, date, v] of all) if (seasonOf(date) === season) byWeek.set(seasonWeek(date), v);   // 같은 주는 마지막 값
  const pts = [...byWeek.entries()].sort((a, b) => a[0] - b[0]);
  const prev = all.length > 1 ? all[all.length - 2][2] : null, first = pts.length ? pts[0][1] : null;
  const d1 = prev == null ? null : now - prev, dS = first == null ? null : now - first;
  const sign = v => v == null ? '—' : `${v >= 0 ? '+' : ''}${v.toFixed(1)}`, cls = v => v > 0 ? 'up' : v < 0 ? 'down' : '';
  const head = `<div class="ovr-head"><b>${now.toFixed(1)}</b><span>지난주 <em class="${cls(d1)}">${sign(d1)}</em></span><span>시즌 시작 대비 <em class="${cls(dS)}">${sign(dS)}</em></span><span>${season ? `${season}/${String((season + 1) % 100).padStart(2, '0')} 시즌` : ''}</span></div>`;
  if (!pts.length) return head + '<p class="muted small">주간 진행을 하면 이번 시즌 주차별 OVR이 쌓입니다.</p>';
  // 세로축: 시즌 시작 OVR을 바닥으로 20칸(범위를 벗어나면 넓힘), 5 단위 눈금
  const ys = pts.map(p => p[1]);
  let lo = Math.floor(pts[0][1]), hi = lo + 20;
  lo = Math.min(lo, Math.floor(Math.min(...ys))); hi = Math.max(hi, Math.ceil(Math.max(...ys)));
  const step = 5;
  const W = 520, H = 100, X = w => (w - 1) / 51 * W, Y = v => H - (v - lo) / (hi - lo) * H;
  const yTicks = [lo]; for (let v = Math.ceil((lo + 1) / step) * step; v < hi; v += step) yTicks.push(v); yTicks.push(hi);
  const weekTicks = Array.from({ length: 52 }, (_, i) => i + 1);
  const line = pts.map(([w, v]) => `${X(w).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];
  return head + `<div class="ovr-wrap"><div class="ovr-plot">
    <svg class="ovr-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      ${yTicks.map(v => `<line x1="0" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" class="ovr-grid"/>`).join('')}
      ${weekTicks.map(w => `<line x1="${X(w)}" x2="${X(w)}" y1="${H}" y2="${H - (w % 4 === 1 ? 5 : 2.5)}" class="ovr-tick"/>`).join('')}
      <polyline points="${line}" class="ovr-line"/>
      ${pts.map(([w, v]) => `<line x1="${X(w)}" y1="${Y(v)}" x2="${X(w)}" y2="${Y(v)}" class="ovr-dot${w === last[0] ? ' last' : ''}"/>`).join('')}
    </svg>
    ${yTicks.map(v => `<span class="ovr-y" style="top:${(Y(v) / H * 100).toFixed(1)}%">${v}</span>`).join('')}
    ${[1, 9, 17, 25, 33, 41, 49].map(w => `<span class="ovr-x" style="left:${(X(w) / W * 100).toFixed(1)}%">${w}주</span>`).join('')}
  </div></div>`;
}
function homeTable() {
  const t = data.competitions.tables[data.competitions.league] || [];
  if (!t.length) return '<p class="muted">순위표 없음</p>';
  const i = Math.max(0, t.findIndex(r => r.team === data.club));
  const from = Math.max(0, Math.min(t.length - 5, i - 2));
  return `<table class="compact mini"><thead><tr><th>#</th><th>구단</th><th>경기</th><th>득실</th><th>승점</th></tr></thead><tbody>${t.slice(from, from + 5).map((r, k) =>
    `<tr class="${r.team === data.club ? 'hl' : ''}"><td>${from + k + 1}</td><td class="ell">${clubLink(r.team, clubIdOf(r.team))}</td><td>${r.P}</td><td>${r.GD > 0 ? '+' : ''}${r.GD}</td><td><b>${r.Pts}</b></td></tr>`).join('')}</tbody></table>`;
}
let leaderTab = 'goals';
function setLeaderTab(k) { leaderTab = k; render(); }
function leadersBox() {
  const L = data.leaders;
  const tabsHtml = `<div class="seg mini-seg">${[['goals', '골'], ['assists', '도움'], ['dribbles', '드리블']].map(([k, label]) => btn(label, `setLeaderTab('${k}')`, leaderTab === k ? 'active' : '')).join('')}</div>`;
  if (!L || !L[leaderTab]?.length) return tabsHtml + '<p class="muted small">아직 기록이 없습니다.</p>';
  const me = L[leaderTab + '_hero'];
  return tabsHtml + `<table class="compact mini"><tbody>${L[leaderTab].slice(0, 3).map((r, i) =>
    `<tr class="${r.id === heroId() ? 'hl' : ''}"><td>${i + 1}</td><td class="ell">${r.id === heroId() ? esc(r.name) : playerLink(r.id, r.name)} <small class="muted">${esc(r.club_name)}</small></td><td><b>${r.value}</b></td></tr>`).join('')}
    <tr class="hl"><td>${me ? me.rank : '—'}</td><td>나</td><td><b>${me ? me.value : 0}</b></td></tr></tbody></table>`;
}

// ---------------------------------------------------------------- 능력치 (한 화면)
function attributes() {
  const p = data.player, pf = data.profile || {}, sc = data.scouting?.club || {};
  const pos = [pf.pos1, pf.pos2 && pf.pos2 !== pf.pos1 ? pf.pos2 : null].filter(Boolean).join(' / ') || p.role;
  const h32 = data.hero32;
  const cols32 = h32 ? Object.entries(h32).map(([g, rows]) => `<section class="panel col attrs a32"><h2 class="attribute-heading"><span>${esc(g)}</span><small>${rows.length} 항목</small></h2><div class="attribute-rows">${rows.map(r => {
    const start = Math.max(0, Math.min(100, r.start)), growth = Math.max(0, Math.min(100 - start, r.base - r.start));
    return `<div class="arow"><span class="alabel">${esc(r.label)}</span><b class="aval">${r.base}${r.base > r.start ? `<em class="bonus up">+${r.base - r.start}</em>` : ''}</b><span class="abar"><i class="seg-start" style="width:${start}%"></i><i class="seg-grow" style="width:${growth}%"></i></span></div>`;
  }).join('')}</div></section>`).join('') : null;
  const cols = Object.entries(p.groups).map(([g, rows]) => `<section class="panel col attrs"><h2 class="attribute-heading"><span>${esc(g)}</span><small>${rows.length} 항목</small></h2><div class="attribute-rows">${rows.map(r => {
    const start = Math.max(0, Math.min(100, r.season_start));
    const growth = Math.max(0, Math.min(100 - start, r.base - r.season_start));
    return `<button class="arow" onclick="tpPopup('${r.key}')" aria-label="${esc(r.label)} ${r.base} 상세"><span class="alabel">${esc(r.label)}</span><b class="aval">${r.base}${r.item_effect ? `<em class="bonus ${r.item_effect > 0 ? 'up' : 'down'}">${r.item_effect > 0 ? '+' : ''}${r.item_effect}</em>` : ''}</b><span class="attr-chevron">›</span>
      <span class="abar"><i class="seg-start" style="width:${start}%"></i><i class="seg-grow" style="width:${growth}%"></i></span></button>`;
  }).join('')}</div></section>`).join('');
  const card = `<section class="panel col attr-hero">
    <div class="attribute-id">PLAYER DEVELOPMENT</div><div class="ah-top">${portrait(heroId(), 'ah-face', p.name)}<div class="hero-info">
      <div class="hero-name">${esc(p.name)}</div>
      <div class="hero-ovr"><b>${p.ovr}</b><small>OVR ${data.ovr_exact != null ? data.ovr_exact.toFixed(1) : ''}</small> <span class="ah-tp">TP <b class="gold">${p.points.TP}</b></span></div>
      <div class="ah-line">${esc(pos)} · ${p.age}세${pf.nation ? ' · ' + esc(pf.nation) : ''}</div></div></div>
    <div class="radar-box">${radar(data.hero_areas || {}, sc.areas || {}, 230)}</div>
    <div class="ah-chips">${heroStatusChips()}${skillChips()}</div>
    <p class="muted tiny"><span class="legend"><i class="seg-start"></i>시즌 시작 <i class="seg-grow"></i>성장</span> <em class="bonus up">+n</em> 보너스</p></section>`;
  return `<div class="dash four studio-attributes">${card}${cols32 || cols}</div>`;
}
function heroStatusChips() {
  const h = data.hero_sys || {};
  const fam = h.familiarity != null ? Math.round(h.familiarity * 100) : null;
  return `<div class="chips small-chips"><span>컨디션 <b class="${h.condition < 70 ? 'warn' : ''}">${fmt(h.condition)}</b></span><span>전술 숙련 <b>${fam ?? '—'}%</b></span>${h.injury_days ? `<span>부상 <b class="warn">${h.injury_days}일</b></span>` : ''}</div>`;
}
function skillChips() {
  const h = data.hero_sys || {}, got = (h.skills || []).filter(k => k.unlocked);
  return `<div class="skill-chips" onclick="jump('시스템','특성·스킬')"><span class="sp">SP <b>${h.sp ?? 0}</b></span>${got.length ? got.map(k => `<span>${esc(k.name)} <b>${k.level}</b></span>`).join('') : '<span class="muted">해금 스킬 없음</span>'}</div>`;
}
function tpPopup(key) {
  const r = Object.values(data.player.groups).flat().find(x => x.key === key);
  const have = data.player.points.TP, can = r.tp_cost != null && have >= r.tp_cost;
  const buffs = data.buffs?.[key] || [];
  dialog(`<h2>${esc(r.label)} ${r.base}${r.item_effect ? ` <small>(경기 중 ${r.item_effect > 0 ? '+' : ''}${r.item_effect} → ${r.effective})</small>` : ''}</h2>
    ${buffs.length ? `<p class="small">${buffs.map(([src, v]) => `${esc(src)} <b class="${v > 0 ? 'gold' : 'warn'}">${v > 0 ? '+' : ''}${v}</b>`).join(' · ')}</p>` : ''}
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
      ${mine ? `<h3>다음 경기</h3>${fixtures.map(f => `<div class="fx"><span class="fx-date">${esc(f.date.slice(5))}</span><span class="fx-comp">${esc(compName(f.competition))}</span><span>${clubLink(f.home,f.home_id)} - ${clubLink(f.away,f.away_id)}</span></div>`).join('') || '<p class="muted">없음</p>'}` : ''}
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
  action('staff', { id, kind }).then(ok => {
    if (!ok) return;
    const last = data.staff_world?.last;
    if (!last || JSON.stringify(last) === before) return;
    const title = last.label.split(' (')[0];
    if (last && last.person === id && last.week === data.week) dialog(`<h2>${esc(title)}${last.outcome !== title ? ' · ' + esc(last.outcome) : ''}</h2><p class="quote">“${esc(last.text)}”</p><p class="muted">— ${esc(last.name)}</p>`);
  });
}
function clubStaffPanel(id) {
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
  const work = clubStaffPanel(id);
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
      ${btn('할 얘기가 있어요. 통화 가능하세요?', `callDialog('${r.id}')`)}${btn('시간되면 한번 봐요', `bookDialog('${r.id}')`)}
      ${p.specials.map(k => btn(esc(k.label), `specialDialog('${r.id}','${k.id}')`)).join('')}</div></section>
    ${work || `<section class="panel col"><h2>최근 사건</h2><div class="scroll">${p.events.slice().reverse().map(e => `<p>${esc(e.day)} · ${esc(e.text)}</p>`).join('') || '<p class="muted">기록 없음</p>'}</div></section>`}
  </div>`;
}

// ---------------------------------------------------------------- 훈련 (V35: 구단 훈련 주 10회 + 개인 추가 훈련)
let trainingCache = null;
function getTrainingPlan() { return { sessions: data.body?.last_week?.sessions ?? 10, types: [] }; }
function trainingData() {
  if (!trainingCache || trainingCache.key !== data.week + ':' + data.date) {
    const key = data.week + ':' + data.date;
    trainingCache = { key, loading: true };
    api('training').then(x => { trainingCache = Object.assign(x, { key }); render(); })
      .catch(e => { trainingCache = { key, error: e.message }; render(); });
  }
  return trainingCache;
}
function setExtra(day, slot, type) {
  const t = trainingData();
  const list = (t.extras || []).filter(e => !(e.day === day && e.slot === slot));
  if (type) list.push({ day, slot, type });
  trainingCache = null;
  action('training_plan', { extras: list });
}
const SLOT_KO = { am: '오전', pm: '오후', eve: '저녁', day: '종일' };
function trainingDayRow(day, t) {
  const types = t.types || [];
  const extra = (slot) => {
    const cur = (t.extras || []).find(e => e.day === day.weekday && e.slot === slot);
    return `<select class="xtra" onchange="setExtra(${day.weekday},'${slot}',this.value)"><option value="">${SLOT_KO[slot]} —</option>${types.map(x => `<option value="${x.id}" ${cur?.type === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>`;
  };
  const cells = [];
  if (day.match) cells.push(`<span class="tsl match">경기${day.slots[0].expected_minutes ? ` · 예상 ${day.slots[0].expected_minutes}분` : ''}</span>`);
  else {
    for (const slot of ['am', 'pm', 'eve']) {
      const sl = day.slots.find(x => x.slot === slot);
      if (sl && sl.kind === 'club') cells.push(`<span class="tsl ${sl.intensity}">${SLOT_KO[slot]} ${esc(sl.name)}</span>`);
      else if (day.weekday < 5 ? slot === 'eve' : true) cells.push(extra(slot));
    }
  }
  return `<tr><th>${esc(day.day_ko)} <small class="muted">${esc(day.date.slice(5))}</small></th><td class="tcells">${cells.join('')}</td><td class="num">${fmt(day.fatigue_end)}</td></tr>`;
}
function bodyPanel() {
  const b = data.body;
  if (!b) return '<p class="muted">정보 없음</p>';
  const r = b.risk, cur = b.current, ro = b.retire_offer;
  return `<table class="compact"><tbody>
    <tr><th>피로</th><td>${fmt(r.fatigue)} / 100 · 컨디션 ${fmt(b.condition)} (배율 ×${r.fatigue_mult})</td></tr>
    <tr><th>고정 위험</th><td>${fmt(r.fixed)}% <small class="muted">시즌 기준 · 예방 효과 반영</small></td></tr>
    <tr><th>유동 위험</th><td>${fmt(r.floating)}</td></tr>
    <tr><th>지금 위험</th><td>경기 1회 ${r.match_p}% · 훈련 1회 ${r.training_p}%</td></tr>
    <tr><th>예방</th><td>예방 ${r.protection.prevention}% · 자기관리 ${r.protection.discipline}% · 의료진 ${r.protection.medical}%</td></tr>
    <tr><th>부상</th><td>${cur ? `<b class="bad">${esc(cur.detail)}</b> · ${esc(cur.severity_ko || '')} · ${cur.remaining}일 남음` : '없음'}</td></tr>
  </tbody></table>
  ${ro && ro.status === 'pending' ? `<p class="bad">의료진이 은퇴를 권유했습니다.</p><div class="actions">${btn('재활하고 계속 뛰기', "action('retire_advice',{retire:false})", 'primary')}${btn('은퇴 결정', "action('retire_advice',{retire:true})")}</div>` : ''}
  ${ro && ro.status === 'retire' ? '<p class="muted small">은퇴를 결정했습니다. 설정 → 은퇴에서 커리어를 마무리하세요.</p>' : ''}`;
}
function training() {
  const t = trainingData();
  if (t.loading) return grid(panel('주간 훈련', '<p class="muted">불러오는 중…</p>'), panel('몸 상태', bodyPanel()));
  if (t.error) return grid(panel('주간 훈련', `<p class="bad">${esc(t.error)}</p>`), panel('몸 상태', bodyPanel()));
  const f = t.forecast, gains = Object.entries(f.gains || {});
  const lw = t.last_week;
  return grid(
    panel(`주간 훈련 <small class="muted">${esc(t.group)} 프리셋 ${t.preset}/${t.presets}</small>`, `<div class="scroll"><table class="compact ttable"><thead><tr><th>요일</th><th>오전·오후·저녁 <small class="muted">(빈 칸은 개인 훈련)</small></th><th>피로</th></tr></thead><tbody>${f.schedule.days.map(d => trainingDayRow(d, t)).join('')}</tbody></table></div>
      ${btn('주간 진행', 'advance()', 'primary')}`),
    panel('다음 주 예상', `<table class="compact"><tbody>
      <tr><th>훈련</th><td>${f.sessions}회 · ${Object.entries(f.by_category).map(([k, v]) => `${esc(k)} ${v}`).join(' · ')}</td></tr>
      <tr><th>AXP</th><td>${fmt(f.axp_total)}${gains.length ? ' · 상승 ' + gains.map(([k, v]) => `${esc(attrName(k))} +${v}`).join(', ') : ''}</td></tr>
      <tr><th>전술 숙련</th><td>${Math.round(f.familiarity.now * 100)}% → ${Math.round(f.familiarity.after * 100)}%</td></tr>
      <tr><th>피로</th><td>${fmt(f.fatigue_start)} → ${fmt(f.fatigue_end)}</td></tr>
      <tr><th>부상 위험</th><td>${f.week_injury_p}%</td></tr></tbody></table>
      <div class="scroll staff-adv">${(f.staff || []).map(s => `<p><b>${personLink(s.id, s.name)}</b> <small class="muted">${esc(s.job)}</small><br>${esc(s.text)}</p>`).join('')}</div>`),
    panel('몸 상태', bodyPanel() + (lw ? `<p class="muted small">지난주: 훈련 ${lw.sessions}회 · 피로 ${fmt(lw.fatigue_start)}→${fmt(lw.fatigue_end)}${lw.injuries?.length ? ' · 부상 ' + lw.injuries.map(i => esc(i.detail)).join(', ') : ''}</p>` : '')));
}
function attrName(k) { return Object.values(data.player.groups).flat().find(r => r.key === k)?.label || k; }
function advance() {
  trainingCache = null;
  return action('advance', { play_match: true });
}

// ---------------------------------------------------------------- 설정
function settingsScreen() {
  return `<div class="dash">
    <section class="panel col"><h2>커리어</h2>
      <p class="muted">저장 슬롯 ${legendStart.currentSlot() ?? '—'}</p>
      ${legendSave.controls()}
      <div class="actions">${btn('지금 저장','legendSave.saveNow()','primary')}${btn('오류 기록','legendSave.diagnostics()')}</div>
      <div class="actions col-actions">${btn('타이틀 화면으로', 'legendStart.toTitle()')}${btn('저장 파일 내보내기', 'exportSave()')}${btn('저장 파일을 이 슬롯에 불러오기', 'importSave()')}${btn('은퇴하기', 'retireCareer()')}</div></section>
    <section class="panel col"><h2>얼굴 DB</h2>
      <p>저장된 얼굴 <b>${fmt(legendFaces.count())}</b>명 · 사용자 사진 <b>${fmt(legendFaces.customCount())}</b>장 · 인간관계 NPC <b>${fmt(legendFaces.npcCount())}</b>명</p>
      <p>${poolLine()}</p>
      <p class="muted">얼굴을 누르면 사진을 바꿀 수 있습니다. 사진은 이 기기에만 저장됩니다. 생성 얼굴팩·NPC 얼굴팩도 같은 ‘불러오기’로 넣으면 됩니다.</p>
      <div class="actions col-actions">${btn('페이스팩 불러오기', 'importFaces()', 'primary')}${btn('페이스팩 내보내기', 'exportFaces()')}${btn('NPC 얼굴팩 내보내기', 'legendFaces.exportNpcPack()')}${btn('내 선수 얼굴 바꾸기', `legendFaces.edit(heroId(),data.player.name)`)}${btn('사용자 사진 모두 지우기', 'clearFaces()')}</div></section>
    <section class="panel col"><h2>구단 로고 · 선수 DB</h2><p>저장된 로고 <b>${fmt(legendLogos.count())}</b>개</p>
      <p class="muted">구단 화면에서 큰 로고를 누르면 바꿀 수 있습니다.</p>
      <div class="actions col-actions">${btn('로고팩 불러오기', 'importLogos()')}${btn('로고팩 내보내기', 'exportLogos()')}${btn('선수 DB 다시 불러오기', 'reloadWorldDb()')}${btn('대화팩 불러오기 (JSONL)','importDialoguePack()')}${btn('대화팩 설치 상태','dialoguePackStatus()')}</div></section></div>`;
}
async function exportSave() {
  let d;
  try { d = await legendEngine.exportText(); } catch (e) { alert(e.message); return; }
  const day = String(data?.date || '').replace(/[^0-9-]/g, '');
  legendFaces.offerFile(new File([d], `LEGEND-save-${(data.player.name || 'player').replace(/[^\w가-힣-]/g, '')}-${day}.json`, { type: 'application/json' }), '커리어 백업 파일입니다. 설정에서 다시 불러올 수 있습니다.');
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
async function reloadWorldDb() { if (!await legendSave.leave()) return; if (!confirm('선수 DB 파일을 다시 불러올까요? 불러온 뒤 앱을 다시 시작합니다.')) return; try { if (await legendWorldDb.import()) location.reload(); } catch (e) { alert('선수 DB를 불러오지 못했습니다: ' + e.message); } }

// ---------------------------------------------------------------- 표 압축 / 관계 화면
function fixtureTable(fs) {
  if (!fs.length) return '<p class="muted">경기 없음</p>';
  return `<table class="compact fixtures"><tbody>${fs.map(f => `<tr><td class="gold">${esc(f.date.slice(2))}</td><td class="muted ell">${esc(compName(f.competition))}</td><td class="ell">${clubLink(f.home,f.home_id)} - ${clubLink(f.away,f.away_id)}</td><td>${f.score ? f.score.join(':') + (f.penalties ? ' (PK)' : '') : '예정'}</td></tr>`).join('')}</tbody></table>`;
}
const CAT_COLOR = { 가족: '#c9a86a', 친구: '#6f9bd1', 구단: '#4fa38d', 선수: '#d98c6a', 전문가: '#a187c9', 지인: '#7d8a9a' };
const CAT_ORDER = ['가족', '구단', '선수', '친구', '전문가', '지인'];
// V36: 선수·구단 인물은 친밀도 80 이상일 때만 인간관계 지도와 목록에 나온다(그 전에는 인물 화면에서 확인)
const onMap = r => !(['PLY', 'CLUB'].includes(r.group) && (r.intimacy || 0) < 80);
// 버블맵: 실제 픽셀 원 위에 배치(같은 친밀도 = 같은 거리), 방향은 인물 ID로 고정, 바뀌면 부드럽게 이동
const bubblePos = new Map();
function bubbleAngle(id) { let h = 2166136261; for (const ch of String(id)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return (h % 3600) / 3600 * Math.PI * 2; }
function layoutBubbles() {
  const map = document.querySelector('.bubblemap');
  if (!map) return;
  // V37: 창을 꽉 채우는 타원(세로 반지름 R = 높이의 절반, 가로 반지름 Rx = 너비의 절반, 가장자리 여백만 뺌)
  const w = map.clientWidth, h = map.clientHeight, R = Math.max(1, h / 2 - 5);
  const Rx = Math.max(1, w / 2 - 5), ex = Rx / R;
  const k = Math.max(.62, Math.min(1.1, R / 120));
  const me = map.querySelector('.bubble.self');
  if (me) me.style.width = me.style.height = Math.round(64 * k) + 'px';
  const selfSize = Math.round(64 * k), minSize = 5;
  map.querySelectorAll('.bubble[data-id]').forEach(el => {
    const resp = Math.max(0, Math.min(100, +el.dataset.resp || 0));
    const sz = Math.round(minSize + (selfSize - minSize) * resp / 100);
    el.style.width = el.style.height = sz + 'px';
    el.classList.toggle('tiny', sz < 22);
  });
  // 가장 가까운 원도 가운데 내 버블 바깥에서 시작한다(겹쳐 가려지지 않게)
  const inner = selfSize / 2;
  const dist = v => (1 - Math.max(0, Math.min(100, v)) / 100);
  const rx = r => inner + (Rx - inner) * r, ry = r => inner + (R - inner) * r;
  map.querySelectorAll('.bring').forEach(el => { const d = dist(+el.dataset.ring); el.style.width = 2 * rx(d) + 'px'; el.style.height = 2 * ry(d) + 'px'; });
  const items = [...map.querySelectorAll('.bubble[data-id]')].map(el => ({ el, id: el.dataset.id, r: dist(+el.dataset.int), a: bubbleAngle(el.dataset.id), s: el.offsetWidth }));
  const point = ({r,a,s}) => {const ca=Math.cos(a),sa=Math.sin(a), near=.9*(selfSize+s)/2, far=1/Math.hypot(ca/Math.max(1,Rx-s/2),sa/Math.max(1,R-s/2)), d=near+(Math.max(near,far)-near)*r;return [ca*d,sa*d];};
  // 같은 거리(친밀도)는 지키고, 겹치는 버블은 원을 따라 각도만 벌린다
  for (let it = 0; it < 60; it++) {
    let moved = false;
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const p = items[i], q = items[j];
      const [px,py]=point(p),[qx,qy]=point(q); const dx=px-qx,dy=py-qy;
      const need = (p.s + q.s) / 2 + 2, d = Math.hypot(dx, dy);
      if (d >= need) continue;
      let diff = Math.atan2(Math.sin(q.a - p.a), Math.cos(q.a - p.a)) || 0.01;
      const step = Math.min(.25, (need - d) / Math.max(30, (ry(p.r) + ry(q.r)))) * Math.sign(diff);
      p.a -= step / 2; q.a += step / 2; moved = true;
    }
    if (!moved) break;
  }
  for (const item of items) {
    const {el,id}=item,[dx,dy]=point(item); const x=w/2+dx,y=h/2+dy;
    const old = bubblePos.get(id);
    if (old && (Math.abs(old[0] - x) > .5 || Math.abs(old[1] - y) > .5)) {
      el.style.transition = 'none'; el.style.left = old[0] + 'px'; el.style.top = old[1] + 'px';
      void el.offsetWidth; el.style.transition = 'left .8s ease, top .8s ease';
    }
    el.style.left = x + 'px'; el.style.top = y + 'px';
    bubblePos.set(id, [x, y]);
  }
}
window.addEventListener('resize', () => requestAnimationFrame(layoutBubbles));
let relationSortKey = 'intimacy', relationSortDir = -1;
function sortRelations(key) {
  if (!['intimacy','trust','respect','conflict'].includes(key)) return;
  relationSortDir = relationSortKey === key ? -relationSortDir : -1;
  relationSortKey = key; render();
}
function relationSortHeader() {
  return `<div class="relation-sort"><span>인물</span>${[['intimacy','친밀'],['trust','신뢰'],['respect','존중'],['conflict','갈등']].map(([k,l]) => `<button onclick="sortRelations('${k}')" aria-label="${l} 정렬">${l}${relationSortKey === k ? (relationSortDir === -1 ? '▼' : '▲') : '↕'}</button>`).join('')}</div>`;
}
function relations() {
  const contacts = data.relationships, w = data.social_world;
  const nm = id => personLink(id, data.relationships.find(r => r.id === id)?.name || id);
  const hidden = contacts.filter(r => !onMap(r)).length;
  const bubbles = contacts.map((r, i) => {
    if (!onMap(r)) return '';
    const size = 40 + (r.respect || 0) * .34;
    const color = CAT_COLOR[data.people_info?.[r.id]?.category] || CAT_COLOR.지인;
    return `<button class="bubble" data-id="${esc(r.id)}" data-int="${r.intimacy}" data-resp="${r.respect || 0}" style="left:50%;top:50%;width:${size}px;height:${size}px;border-color:${color};opacity:${.45 + .55 * r.trust / 100}" onclick="person(${i})">${portrait(r.id, 'bubble-face')}<span>${esc(r.name)}</span></button>`;
  }).join('') + [0, 20, 40, 60, 80].map(v => `<i class="bring" data-ring="${v}"><em>${v}</em></i>`).join('');
  requestAnimationFrame(layoutBubbles);
  const inbox = w.inbox.map(e => `<li><span class="tag">${({ text: '문자', call: '전화', meet: '만남', proposal: e.topic })[e.kind] || e.kind}</span>${nm(e.person)}
      <span class="li-actions">${btn(e.kind === 'call' ? '받기' : '수락', `incoming('${e.id}','${e.kind}')`)}${btn('거절', `action('social_inbox',{id:'${e.id}',decision:'decline'})`)}</span></li>`).join('');
  const appts = w.appointments.map(a => `<li><span class="tag">약속</span>${nm(a.person)} · ${esc(w.people[a.person]?.topics.find(t => t.id === a.topic)?.label)} · ${a.week === data.week ? '이번 주' : (a.week - data.week) + '주 후'}
      ${a.week === data.week ? `<span class="li-actions">${btn('만나기', `meeting('${a.id}')`)}</span>` : ''}</li>`).join('');
  const missions = w.missions.filter(m => ['offered', 'active'].includes(m.status)).map(missionItem).join('');
  return `<div class="dash studio-relations">
    <section class="panel col wide">${studioHeading('01','인간관계','SOCIAL NETWORK')}<div class="relation-key">거리 = 친밀도 <span>크기 = 존중도</span> <span>선명도 = 신뢰도</span></div>
      <div class="cat-legend">${Object.entries(CAT_COLOR).map(([k, c]) => `<span><i style="background:${c}"></i>${k}</span>`).join('')}</div>
      <div class="bubblemap"><div class="bubble self">${portrait(heroId(), 'bubble-face', data.player.name)}<span>${esc(data.player.name)}</span></div>${bubbles}</div></section>
    <section class="panel col relation-inbox">${studioHeading('02','연락 · 약속','INBOX')}<div class="scroll"><ul class="feed">${inbox + appts + missions || '<li class="muted">새 연락 없음</li>'}</ul>
      <h3>관계 목록</h3>${hidden ? `<p class="muted small">친밀도 80 미만인 선수·구단 인물 ${hidden}명은 구단·선수 화면에서 볼 수 있습니다.</p>` : ''}${relationSortHeader()}${contacts.filter(onMap).slice().sort((a,b) => relationSortDir*((Number(a[relationSortKey])||0)-(Number(b[relationSortKey])||0)) || String(a.name).localeCompare(String(b.name))).map(r => `<button class="relation-person" onclick="openPerson('${esc(r.id)}')">${portrait(r.id,'relation-avatar',r.name)}<span class="relation-person-name"><b>${esc(r.name)}</b><small>${esc(data.people_info?.[r.id]?.category || '')} · ${esc(data.people_info?.[r.id]?.title || r.job)}</small></span><span class="relation-values"><small>친밀</small><b>${Math.round(r.intimacy)}</b></span><span class="relation-values"><small>신뢰</small><b>${Math.round(r.trust)}</b></span><span class="relation-values"><small>존중</small><b>${Math.round(r.respect || 0)}</b></span><span class="relation-values"><small>갈등</small><b>${Math.round(r.conflict || 0)}</b></span></button>`).join('')}</div></section></div>`;
}

