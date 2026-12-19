
// LEGEND V25 화면 확장 (ui.js 다음에 읽힌다)
// - 선수·인물 정보는 새 창(iOS 시트 스타일)으로 띄우고 ✕로 닫는다. 창은 겹쳐 열 수 있다.
// - 주간 진행 창(진행 중… → 경기 결과·개인 기록), 알림 창(이벤트마다 작은 카드)
// - 6각형 레이더, 인물 대시보드(기분·감정·약속), 전술판, 세계 이적시장
'use strict';

// ================================================================ 시트(새 창)
const sheets = [];
function sheetLayer() {
  let el = document.getElementById('sheets');
  if (!el) { el = document.createElement('div'); el.id = 'sheets'; document.body.appendChild(el); }
  return el;
}
function openSheet(build, cls = '') {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet ${cls}"><div class="sheet-head"><div class="sheet-title"></div><button class="sheet-x" aria-label="닫기">✕</button></div><div class="sheet-body"></div></div>`;
  wrap.addEventListener('click', e => { if (e.target === wrap) closeSheet(); });
  wrap.querySelector('.sheet-x').onclick = () => closeSheet();
  sheetLayer().appendChild(wrap);
  const entry = { wrap, build };
  sheets.push(entry);
  refreshSheet(entry);
  requestAnimationFrame(() => wrap.classList.add('in'));
  return entry;
}
function refreshSheet(entry) {
  const r = entry.build();
  entry.wrap.querySelector('.sheet-title').innerHTML = r.title;
  entry.wrap.querySelector('.sheet-body').innerHTML = r.body;
}
function closeSheet() {
  const s = sheets.pop();
  if (!s) return false;
  s.wrap.classList.remove('in');
  setTimeout(() => s.wrap.remove(), 180);
  return true;
}
function closeAllSheets() { while (sheets.length) closeSheet(); }

// 기존 화면 전환 함수들을 시트 방식으로 바꾼다
const _renderMain = render;
render = function () { _renderMain(); sheets.forEach(refreshSheet); };
const _back = back;
back = function () { if ($('modal').open) { $('modal').close(); return; } if (closeSheet()) return; _back(); };
const _openClub = openClub;
openClub = function (id) { closeAllSheets(); return _openClub(id); };
openPerson = function (id) { if ($('modal').open) $('modal').close(); openSheet(() => personSheet(id), 'wide person-sheet'); };
openPlayer = async function (id) {
  if (id === heroId()) return openSheet(() => heroSheet(), 'wide');
  const entry = openSheet(() => playerSheet(id), 'wide');
  if (!playerCache.has(id)) {
    try { playerCache.set(id, await api('player/' + id)); } catch (e) { playerCache.set(id, { error: e.message }); }
    if (sheets.includes(entry)) refreshSheet(entry);
  }
};
const _jump = jump;
jump = function (s, t) { closeAllSheets(); return _jump(s, t); };

// ================================================================ 6각형 레이더
const AREA_KEYS = ['attack', 'technique', 'passing', 'defence', 'mental', 'physical'];
const AREA_KO = { attack: '공격', technique: '기술', passing: '패스', defence: '수비', mental: '정신', physical: '신체' };
function radar(values, grades = {}, size = 190) {
  const c = size / 2, R = size * .37, pt = (i, v) => {
    const a = -Math.PI / 2 + i * Math.PI / 3;
    return [c + Math.cos(a) * R * v / 100, c + Math.sin(a) * R * v / 100];
  };
  const ring = v => AREA_KEYS.map((_, i) => pt(i, v).join(',')).join(' ');
  const poly = AREA_KEYS.map((k, i) => pt(i, Math.max(4, Math.min(100, values[k] ?? 0))).join(',')).join(' ');
  const labels = AREA_KEYS.map((k, i) => {
    const [x, y] = pt(i, 122);
    return `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle" class="rl">${AREA_KO[k]}${grades[k] ? `<tspan class="rg"> ${esc(grades[k])}</tspan>` : ''}</text>`;
  }).join('');
  return `<svg class="radar6" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
    ${[25, 50, 75, 100].map(v => `<polygon points="${ring(v)}" class="rr"/>`).join('')}
    ${AREA_KEYS.map((_, i) => `<line x1="${c}" y1="${c}" x2="${pt(i, 100)[0]}" y2="${pt(i, 100)[1]}" class="rr"/>`).join('')}
    <polygon points="${poly}" class="rv"/>${labels}</svg>`;
}

// ================================================================ 선수 시트
const euro = n => n == null ? '—' : n >= 1e6 ? `€${(n / 1e6).toFixed(n >= 1e7 ? 1 : 2)}M` : n >= 1e3 ? `€${Math.round(n / 1e3)}K` : `€${Math.round(n)}`;
function playerSheet(id) {
  const p = playerCache.get(id);
  if (!p) return { title: '선수 정보', body: '<p class="muted center-pad">불러오는 중… (처음 열 때는 시장 데이터를 계산하느라 몇 초 걸립니다)</p>' };
  if (p.error) return { title: '선수 정보', body: `<p class="error">${esc(p.error)}</p>` };
  const rep = p.report || {};
  const foot = { Left: '왼발', Right: '오른발' }[p.foot] || p.foot || '—';
  const hist = (p.history || []).slice().reverse();
  return {
    title: `${clubLogo(p.club_id, 'logo-xs', p.club)}${esc(p.name)}`,
    body: `<div class="sheet-cols profile-grid">
      <div class="sheet-col profile-identity">
        <div class="profile-photo">${portrait(p.id, 'profile-face', p.name)}</div><div class="profile-facts">
          <div class="hero-name">${esc(p.name)}</div>
          <div class="kv"><span>소속</span>${p.club ? clubLink(p.club, p.club_id) : '—'} · ${esc(TIER[p.tier] || p.tier || '')}</div>
          <div class="kv"><span>포지션</span>${esc(p.positions || (p.roles || []).join(','))}</div>
          <div class="kv"><span>나이</span>${p.age}세 · ${esc(p.nation || '—')}</div>
          <div class="kv"><span>신체</span>${p.height ? esc(p.height) + 'cm · ' + esc(p.weight) + 'kg' : '—'}</div>
          <div class="kv"><span>주발</span>${esc(foot)}</div></div></div>
      <div class="sheet-col"><h3>능력 평가</h3><div class="radar-box">${radar(rep.values || {}, rep.areas || {})}</div><h3>커리어 기록</h3>${careerTable(p.career)}
      </div>
      <div class="sheet-col">
        <h3>계약 · 가치</h3>
        <div class="chips"><span>시장가치 <b>${euro(p.value)}</b></span><span>기본 주급 <b>${euro(p.weekly_wage)}</b></span><span>계약 <b>${p.years ?? '—'}년 남음</b></span></div>
        <div class="kv"><span>이전 구단</span>${p.original_club ? clubLink(p.original_club) : '—'}</div>
        <div class="kv"><span>최근 이적료</span>${p.last_fee ? euro(p.last_fee) : '—'}</div>
        <h3>스카우팅 리포트 <small class="muted">공개 관찰 ${rep.observations ?? 0}회</small></h3>
        <div class="chips"><span>현재 <b>${esc(rep.current || 'N/A')}</b></span><span>장래 <b>${rep.future ? esc(rep.future.join(' ~ ')) : 'N/A'}</b></span></div>
        ${rep.opinions?.length ? `<p class="muted small">평가: ${rep.opinions.map(esc).join(', ')}</p>` : ''}
        ${profilePublicity(p.publicity)}
        <h3>이적 기록</h3>
        ${hist.length ? `<table class="compact"><thead><tr><th>시기</th><th>이전</th><th>이후</th><th>이적료</th></tr></thead><tbody>${hist.map(h => `<tr><td>${esc(h.when || h.month)}</td><td>${clubLink(h.source_name, h.source)}</td><td>${clubLink(h.destination_name, h.destination)}</td><td>${euro(h.fee)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted small">2018년 시작 이후 이적 없음</p>'}
        <p class="muted small">시장가치·주급·계약은 게임 내 잠정 산정값입니다. 실제 능력치와 잠재력은 공개되지 않습니다.</p>
      </div></div>`,
  };
}
const seasonLabel = s => `${s}/${String((s + 1) % 100).padStart(2, '0')}`;
function careerTable(rows) {
  if (!rows?.length) return '<p class="muted small">2018/19 시즌부터 기록됩니다. 아직 출전 기록 없음</p>';
  const tot = rows.reduce((t, r) => (t.apps += r.apps, t.goals += r.goals, t.assists += r.assists, t), { apps: 0, goals: 0, assists: 0 });
  return `<table class="compact"><thead><tr><th>시즌</th><th>구단</th><th>출전</th><th>골</th><th>도움</th><th>평점</th></tr></thead><tbody>${rows.map(r =>
    `<tr><td>${seasonLabel(r.season)}</td><td class="ell">${clubLink(r.club_name, r.club)}</td><td>${r.apps}</td><td>${r.goals}</td><td>${r.assists}</td><td>${r.rating != null ? r.rating.toFixed(1) : '—'}</td></tr>`).join('')}
    ${rows.length > 1 ? `<tr class="hl"><td>통산</td><td></td><td>${tot.apps}</td><td>${tot.goals}</td><td>${tot.assists}</td><td></td></tr>` : ''}</tbody></table>`;
}
function pressBox() {
  const p = data.press;
  if (!p) return '<p class="muted small">시즌 기록이 쌓이면 언론 평가가 나옵니다.</p>';
  return `${p.grade_now ? `<div class="chips"><span>현재 <b>${esc(p.grade_now)}</b></span><span>잠재 <b>${esc(p.grade_future)}</b></span><span>비교 <b>${p.peers}명</b></span></div>` : ''}
    <p class="small">${esc(p.summary || '')}</p>${(p.lines || []).length ? `<ul class="feed small">${p.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}`;
}
function profilePublicity(p = {}) {
  const field = (label, value) => value != null && Number.isFinite(Number(value)) ? meter(label, Number(value)) : `<div class="kv"><span>${label}</span>—</div>`;
  return `<h3>대외 반응</h3>${field('인지도',p.recognition)}${field('상품성',p.marketability)}${field('호감도',p.likability ?? p.favorability)}`;
}
function heroSheet() {
  const p = data.player, pf = data.profile || {}, sc = data.scouting?.club || {}, a = data.assets || {};
  const contract = a.contract && Object.keys(a.contract).length ? a.contract : null;
  const pos = [pf.pos1,pf.pos2].filter(Boolean).join(' / ') || p.role;
  return {title: `${clubLogo(data.career_market.club_id, 'logo-xs', data.club)}${esc(p.name)} <span class="tag">나</span>`,
    body: `<div class="sheet-cols profile-grid">
      <div class="sheet-col profile-identity"><div class="profile-photo">${portrait(heroId(),'profile-face',p.name)}</div><div class="profile-facts"><div class="hero-name">${esc(p.name)}</div><div>${clubLink(data.club,data.career_market.club_id)} · ${esc(data.career_market.tier)}</div><div>${esc(pos)} · ${p.age}세 · ${esc(pf.nation || '—')}</div><div>${pf.height || '—'}cm · ${pf.weight || '—'}kg</div><div>오른발 ${pf.foot_right ?? '—'} · 왼발 ${pf.foot_left ?? '—'}</div></div></div>
      <div class="sheet-col"><div class="profile-ovr"><b>${p.ovr}</b> OVERALL RATING</div><div class="radar-box">${radar(data.hero_areas || {},sc.areas || {})}</div><h3>커리어 기록</h3>${careerCard()}<div class="actions">${btn('능력치 보기', "closeAllSheets();jump('선수','능력치')")}</div></div>
      <div class="sheet-col"><h3>계약 · 가치</h3><div class="chips"><span>시장가치 <b>${euro(data.scouting?.market?.value)}</b></span><span>주급 <b>${contract ? euro(contract.salary/52) : '정식 계약 없음'}</b></span><span>계약 <b>${contract?.end_year || '—'}</b></span></div><h3>구단 스카우팅 리포트</h3><div class="chips"><span>현재 <b>${esc(sc.current || 'N/A')}</b></span><span>장래 <b>${sc.future ? esc(sc.future.join(' ~ ')) : 'N/A'}</b></span><span>관찰 ${sc.observations ?? 0}회</span></div><h3>언론 평가</h3>${pressBox()}${profilePublicity(data.career_market.publicity)}<h3>최근 이력</h3><ul class="feed">${(data.career_market.events || []).slice().reverse().slice(0,8).map(e => `<li>${esc(e.text)}</li>`).join('') || '<li class="muted">기록 없음</li>'}</ul></div></div>`};
}

// ================================================================ 인물 시트 (대시보드)
function moodSentence(pi, r) {
  const m = pi.mood || {};
  if (m.label === '화남') return '최근 당신에게 화가 나 있습니다. 섣부른 연락은 역효과일 수 있어요.';
  if (m.label === '서운함') return '최근 당신에게 서운한 마음이 있습니다.';
  if (m.label === '기분 좋음') return '요즘 당신에게 좋은 감정을 느끼고 있습니다.';
  if (r.conflict >= 40) return '겉으로는 평온하지만 둘 사이에 앙금이 남아 있습니다.';
  if (r.intimacy >= 60) return '편안하고 가까운 사이로 느끼고 있습니다.';
  if (r.intimacy >= 35) return '좋은 관계를 유지하고 있습니다.';
  return '아직은 서로 잘 모르는 사이입니다.';
}
function meter(label, v, cls = '') {
  const n = Number(v ?? 0);
  return `<div class="meter ${cls}"><span>${label}</span><i><b style="width:${Math.max(0, Math.min(100, n))}%"></b></i><em>${n.toFixed(1)}</em></div>`;
}
function relationChart(id) {
  const points=(data.relation_weekly?.[id]||[]).filter(p=>p.week>=data.week-11&&p.week<=data.week);
  const keys=[['intimacy','친밀도','#78b9ef'],['trust','신뢰도','#70c6a3'],['respect','존중도','#e5bc73']];
  const x=w=>30+(w-(data.week-11))*350/11, y=v=>112-Math.max(0,Math.min(100,v));
  const grid=[0,25,50,75,100].map(v=>`<path d="M30 ${y(v)}H380" stroke="#405367" stroke-width=".6"/><text x="25" y="${y(v)+3}" text-anchor="end">${v}</text>`).join('');
  const lines=keys.map(([k,label,color])=>`<polyline fill="none" stroke="${color}" stroke-width="2" points="${points.map(p=>`${x(p.week)},${y(p[k])}`).join(' ')}"/>`+points.map(p=>`<circle cx="${x(p.week)}" cy="${y(p[k])}" r="2.4" fill="${color}"/>`).join('')).join('');
  const ticks=Array.from({length:12},(_,i)=>data.week-11+i).filter(w=>w>=0&&(w===data.week||(data.week-w)%3===0)).map(w=>`<text x="${x(w)}" y="126" text-anchor="middle">${w+1}주</text>`).join('');
  return `<h3>관계 변화 · 최근 12주</h3><svg viewBox="0 0 400 132" role="img" aria-label="주간 관계 변화">${grid}${lines}${ticks}</svg><div class="npc-chart-legend">${keys.map(([k,l,c])=>`<span style="color:${c}">● ${l}</span>`).join('')}</div>${points.length<2?'<small class="muted">기록 수집 중 · 이전 주차 기록 없음</small>':''}`;
}
function personSheet(id) {
  const r = data.relationships.find(x => x.id === id), p = data.social_world.people[id], pi = data.people_info?.[id] || {};
  if (!r || !p) return { title: '인물', body: '<p class="muted">아직 연락처에 없는 인물입니다.</p>' };
  const w = data.social_world;
  const appts = w.appointments.filter(a => a.person === id);
  const inbox = w.inbox.filter(e => e.person === id);
  const work = data.staff_world?.menus?.[id];
  const mood = pi.mood || {};
  return {
    title: `${esc(r.name)} <small class="muted">${esc(pi.category || '')}</small>`,
    body: `<div class="sheet-cols profile-grid npc-profile-grid">
      <div class="sheet-col profile-identity">
        <div class="profile-photo">${portrait(r.id, 'profile-face', r.name)}</div><div class="profile-facts">
          <div class="kv"><span>${pi.category === '가족' ? '관계' : '직책'}</span>${personTitle(id)}</div>
          ${pi.stage ? `<div class="kv"><span>단계</span>${esc(pi.stage)}</div>` : ''}
          ${pi.age ? `<div class="kv"><span>나이</span>${pi.age}세${pi.mbti ? ' · ' + esc(pi.mbti) : ''}</div>` : ''}</div>
      </div>
      <div class="sheet-col"><h3>관계 지표</h3>
        ${w.people?.[id]?.relationship_type ? `<p class="muted small">${esc(w.people[id].relationship_type)}</p>` : ''}${meter('친밀도', r.intimacy)}${meter('신뢰도', r.trust)}${meter('존중도', r.respect)}${meter('갈등도', r.conflict, 'bad')}
        <h3>지금 상태</h3>
        <div class="mood mood-${esc(mood.label || '평온')}"><b>${esc(mood.label || '평온')}</b><p>${esc(moodSentence(pi, r))}</p></div>
        ${pi.elastic ? `<p class="muted small">반응 성향: ${esc(pi.elastic)}</p>` : ''}
      </div>
      <div class="sheet-col">
        <h3>상호작용</h3><div class="actions col-actions">
          ${btn('통화하기', `callDialog('${r.id}')`)}${btn('만남 제안', `bookDialog('${r.id}')`)}
          ${p.specials.map(k => btn(esc(k.label), `specialDialog('${r.id}','${k.id}')`)).join('')}
          ${data.talk?.person === id ? btn('하던 대화 이어가기', `continueTalk('${r.id}')`, 'primary') : ''}</div>
        ${window.peopleMenu ? peopleMenu(id) : ''}
        ${work ? `<h3>업무</h3><div class="actions col-actions">${work.items.map(x => `<button ${x.wait ? 'disabled' : ''} onclick="staffAction('${esc(id)}','${x.kind}')">${esc(x.label)}${x.wait ? ` · ${x.wait}주 후` : ''}</button>`).join('')}</div>
          ${data.staff_world.promise ? `<p class="muted small">출전 약속: ${data.staff_world.promise.until + 1}주차까지</p>` : ''}` : ''}
        <h3>나와의 일정</h3>
        ${appts.length || inbox.length ? `<ul class="feed">${appts.map(a => `<li><span class="tag">약속</span>${esc(w.people[a.person]?.topics.find(t => t.id === a.topic)?.label || '만남')} · ${a.week === data.week ? '<b>이번 주</b>' : (a.week - data.week) + '주 후'}${a.week === data.week ? `<span class="li-actions">${btn('만나기', `meeting('${a.id}')`)}</span>` : ''}</li>`).join('')}
          ${inbox.map(e => `<li><span class="tag">${({ text: '문자', call: '전화', meet: '만남', proposal: e.topic })[e.kind] || e.kind}</span>받은 연락<span class="li-actions">${btn(e.kind === 'call' ? '받기' : '수락', `incoming('${e.id}','${e.kind}')`)}${btn('거절', `action('social_inbox',{id:'${e.id}',decision:'decline'})`)}</span></li>`).join('')}</ul>` : '<p class="muted small">예정된 약속이나 대기 중인 연락 없음</p>'}
        <h3>퀘스트 · 미션</h3><ul class="feed">${(w.missions || []).filter(m => m.person === id && ['active','offered'].includes(m.status)).map(missionItem).join('') || '<li class="muted">진행 중인 미션 없음</li>'}</ul>
      </div><div class="npc-history">${relationChart(id)}</div></div>`,
  };
}

// ================================================================ 주간 진행 창 + 알림
function snapshot(d) {
  return {
    date: d.date, matches: d.records.matches.length, tier: d.career_market.tier, ovr: d.player.ovr,
    events: d.career_market.events.length, offers: Object.keys(d.career_market.offers || {}),
    renewal: !!d.career_market.renewal, sponsor: !!d.career_market.sponsor,
    inbox: new Set(d.social_world.inbox.map(e => e.id)), missions: new Map(d.social_world.missions.map(m => [m.id, m.status])),
    rewards: d.reward_growth.history.length, media: d.media_world.n ?? d.media_world.batches.length, bond: !!d.skill_progress.pending,
    transfers: d.npc_transfers?.count || 0,
    heroLog: d.hero_sys?.log_n || 0, canUp: canUpgrade(d), relN: d.rel_perf?.n || 0,
  };
}
const REL_KO = { intimacy: '친밀도', trust: '신뢰도', respect: '존중도', conflict: '갈등도' };
const relDelta = dl => Object.entries(dl).map(([k, v]) => `${REL_KO[k]} <b class="${v > 0 ? 'gold' : 'warn'}">${v > 0 ? '+' : ''}${(+v).toFixed(1)}</b>`).join(' ');
function recentProfileDay(day) {
  const age = (Date.parse(data.date) - Date.parse(day)) / 86400000;
  return Number.isFinite(age) && age >= 0 && age <= 30;
}
function relReasons(id) {
  const list = (data.rel_recent?.[id] || []).filter(e => Number.isFinite(e.week) && data.week >= e.week && (data.week-e.week)*7 <= 30);
  if (!list?.length) return '';
  return `<h3>관계 변화 · 최근 30일</h3><ul class="feed small">${list.map(e => `<li><span class="muted">${e.week + 1}주차</span> ${relDelta(e.delta)} <small class="muted">${esc(e.why)}</small></li>`).join('')}</ul>`;
}
function canUpgrade(d) {
  const h = d.hero_sys || {};
  return (h.skills || []).some(k => k.unlocked && k.cost != null && h.sp >= k.cost);
}
function popup(html, cls = '') {
  return new Promise(res => {
    const el = document.createElement('div');
    el.className = 'popup-wrap';
    el.innerHTML = `<div class="popup ${cls}">${html}<div class="popup-hint">터치하면 닫힙니다</div></div>`;
    el.onclick = () => { el.classList.remove('in'); setTimeout(() => { el.remove(); res(); }, 160); };
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('in'));
  });
}
function progressPopup() {
  const el = document.createElement('div');
  el.className = 'popup-wrap in busy';
  el.innerHTML = `<div class="popup"><div class="spinner"></div><p>진행 중…</p><p class="muted small prog-n"></p></div>`;
  document.body.appendChild(el);
  const on = ev => { const { done, total } = ev.detail; el.querySelector('.prog-n').textContent = `경기 계산 ${Math.min(done, total)} / ${total}`; };
  window.addEventListener('legend-matchprogress', on);
  return () => { window.removeEventListener('legend-matchprogress', on); el.remove(); };
}
function weekResultHtml(before) {
  const club = data.club;
  const results = (data.competitions.recent || []).filter(f => f.date > before.date && f.date <= data.date && (f.home === club || f.away === club));
  const mine = data.records.matches.slice(before.matches);
  const rows = results.map(f => {
    const home = f.home === club, gf = f.score[home ? 0 : 1], ga = f.score[home ? 1 : 0];
    const res = gf > ga ? ['승', 'win'] : gf < ga ? ['패', 'loss'] : ['무', 'draw'];
    const me = mine.find(m => m.date === f.date);
    return `<div class="wk-row"><span class="wk-res ${res[1]}">${res[0]}</span><span class="wk-main">${esc(f.date.slice(5))} · ${esc(compName(f.competition))}<br><b>${clubLogo(clubIndex?.get(f.home), 'logo-xs', f.home)}${esc(f.home)} ${f.score.join(' : ')} ${clubLogo(clubIndex?.get(f.away), 'logo-xs', f.away)}${esc(f.away)}</b></span>
      <span class="wk-me">${me ? `${Number(me.minutes).toFixed(1)}분 · ${me.stats.goals ? `<b class="gold">${me.stats.goals}골</b> ` : ''}${me.stats.assists ? `<b class="gold">${me.stats.assists}도움</b> ` : ''}평점 ${fmt(me.stats.rating_sum)}` : '<span class="muted">출전 안 함</span>'}</span></div>`;
  }).join('');
  const extra = mine.filter(m => !results.some(f => f.date === m.date)).map(m => `<div class="wk-row"><span class="wk-res">${m.score[0] > m.score[1] ? '승' : m.score[0] < m.score[1] ? '패' : '무'}</span><span class="wk-main">${esc(m.date.slice(5))} · ${esc(compName(m.competition))}<br><b>vs ${esc(m.opponent)} ${m.score.join(' : ')}</b></span><span class="wk-me">${Number(m.minutes).toFixed(1)}분 · ${m.stats.goals ? `<b class="gold">${m.stats.goals}골</b> ` : ''}${m.stats.assists ? `<b class="gold">${m.stats.assists}도움</b> ` : ''}평점 ${fmt(m.stats.rating_sum)}</span></div>`).join('');
  const lw = data.body?.last_week;
  const inj = lw?.injuries?.length ? `<p class="bad">부상: ${lw.injuries.map(i => esc(i.detail) + ' (' + esc(i.severity_ko) + ', ' + i.days + '일)').join(', ')}</p>` : '';
  return `<h2>${esc(before.date)} → ${esc(data.date)}</h2>${rows + extra || '<p class="muted">이번 주는 경기가 없었습니다.</p>'}${inj}${mine.map(m => legendMatchSummary(m)).join('')}
    <p class="muted small">훈련 ${lw?.sessions ?? 0}회 · 피로 ${fmt(lw?.fatigue_start)}→${fmt(lw?.fatigue_end)} · 능력치 상승 ${Object.keys(data.last?.gains || {}).length}개 항목</p>`;
}
function notifications(before) {
  const out = [], cm = data.career_market;
  if (cm.tier !== before.tier) out.push(['콜업', `${cm.tier} 선수단으로 올라갔습니다!`]);
  if (data.player.ovr > before.ovr) out.push(['성장', `OVR ${before.ovr} → ${data.player.ovr}`]);
  const gains = Object.entries(data.last?.gains || {});
  if (gains.length) {
    const label = k => Object.values(data.player.groups).flat().find(r => r.key === k)?.label || k;
    out.push(['능력치', gains.map(([k, v]) => `${label(k)} +${v}`).join(', ')]);
  }
  cm.events.slice(before.events).forEach(e => out.push(['구단', e.text]));
  Object.keys(cm.offers || {}).filter(k => !before.offers.includes(k)).forEach(k => out.push(['이적 제안', `${cm.offers[k].name}에서 이적 제안이 왔습니다.`]));
  if (cm.renewal && !before.renewal) out.push(['계약', '재계약 제안이 도착했습니다. 축구 > 계약에서 확인하세요.']);
  if (cm.sponsor && !before.sponsor) out.push(['스폰서', `${cm.sponsor.brand} 스폰서 제안이 왔습니다.`]);
  const nm = id => data.relationships.find(r => r.id === id)?.name || id;
  data.social_world.inbox.filter(e => !before.inbox.has(e.id)).forEach(e => out.push(['연락', `${nm(e.person)}: ${({ text: '안부 문자가 왔습니다', call: '통화를 원합니다', meet: '만나자고 합니다' })[e.kind] || '연락이 왔습니다'}`]));
  data.social_world.appointments.filter(a => a.week === data.week).forEach(a => out.push(['약속', `이번 주 ${nm(a.person)}와(과) 약속이 있습니다.`]));
  data.social_world.missions.filter(m => before.missions.get(m.id) !== m.status).forEach(m => out.push(['미션', `${m.title} · ${MISSION_STATUS[m.status] || m.status}${m.status === 'complete' ? ` · ${m.kind==='professional_goal'?'TP +'+m.reward_tp:'SP +'+m.reward}` : ''}`]));
  if (data.skill_progress.pending && !before.bond) out.push(['인연', '새로운 인연 이벤트가 생겼습니다.']);
  data.reward_growth.history.slice(before.rewards).forEach(e => out.push(['보상', `${e.type} · ${e.success === false ? '실패' : '달성'}${e.tp != null ? ` · ${e.tp} TP` : e.rp != null ? ` · ${e.rp} RP` : ''}`]));

  const hlog = data.hero_sys?.log || [];
  const fresh = Math.max(0, (data.hero_sys?.log_n || 0) - before.heroLog);
  (fresh ? hlog.slice(-fresh) : []).forEach(e =>
    out.push([{ injury: '부상', aging: '노화', language: '언어' }[e.kind] || '선수', e.text]));
  if (canUpgrade(data) && !before.canUp) out.push(['스킬', `SP ${data.hero_sys.sp} — 강화할 수 있는 스킬이 있습니다. 시스템 > 특성·스킬`]);
  if ((data.rel_perf?.n || 0) > before.relN) {
    const big = (data.rel_perf.week || []).filter(e => Object.values(e.delta).some(v => Math.abs(v) >= .5)).slice(0, 3);
    const plain = dl => Object.entries(dl).map(([k, v]) => `${REL_KO[k]} ${v > 0 ? '+' : ''}${(+v).toFixed(1)}`).join(' ');
    if (big.length) out.push(['관계', big.map(e => `${e.name} ${plain(e.delta)} (${e.why})`).join(' / ')]);
  }
  const moved = (data.npc_transfers?.count || 0) - before.transfers;
  if (moved > 0) {
    const fresh = (data.npc_transfers.recent || []).slice(0, Math.min(moved, 25));
    const top = fresh.slice().sort((a, b) => b.fee - a.fee)[0];
    out.push(['이적시장', `이적 ${moved}건 성사${top ? ` · 최고액 ${top.name} → ${top.destination_name} ${euro(top.fee)}` : ''}`]);
    const club = data.career_market.club_id;
    fresh.filter(e => e.source === club || e.destination === club).forEach(e =>
      out.push(['우리 구단', `${e.name}: ${e.source_name} → ${e.destination_name} (${euro(e.fee)})`]));
  }
  return out;
}
// 알림은 한 창에 모아서 보여준다(주간 진행마다 여러 번 터치하지 않도록). 중요 알림은 위쪽에 강조.
const IMPORTANT = ['콜업', '이적 제안', '계약', '스폰서', '성장', '우리 구단', '부상', '노화', '스킬'];
const TONE_KO = { praise: '칭찬', hype: '기대', joke: '농담', analysis: '분석', critic: '비판', mock: '조롱', rival: '상대 팬', worry: '걱정' };
function commentList(b, n) {
  const list = (b.comments_rich || (b.comments || []).map(t => ({ text: t, user: '팬', likes: 0, tone: 'analysis' }))).slice(0, n);
  return `<ul class="sns studio-social">${list.map(c => `<li class="t-${esc(c.tone)}"><span class="comment-avatar">${esc(String(c.user || '팬').slice(0,1).toUpperCase())}</span><div class="comment-body"><b>@${esc(c.user)}</b><p>${esc(c.text)}</p><small>${esc(TONE_KO[c.tone] || '')}</small></div><span class="likes">♡ ${fmt(c.likes)}</span></li>`).join('')}</ul>`;
}
function newsCard(b, n = 6) {
  return `<article class="studio-article"><div class="news"><div class="news-src"><span class="press-mark">${esc(String(b.outlet || '기사').slice(0,1))}</span><b>${esc(b.outlet || '기사')}</b><time>${b.week + 1}주차</time></div><div class="press-label">FOOTBALL NEWS</div><h3>${esc(b.headline || '')}</h3><p>${esc(b.article)}</p></div><div class="comment-heading">팬 반응 <small>SOCIAL FEED</small></div>${commentList(b, n)}</article>`;
}
async function showNews(before) {
  const n = (data.media_world.n ?? 0) - before.media;
  if (n <= 0) return;
  const fresh = data.media_world.batches.slice(-Math.min(n, 2));
  for (const b of fresh) await popup(`<h2>${b.type === 'injury' || b.type === 'rumor' ? '속보' : '뉴스'}</h2>${newsCard(b, 4)}`, 'small news-pop');
}
function mediaPanel() {
  const m = data.media_world, p=data.career_market.publicity || {};
  return `<div class="dash media-dash studio-media"><section class="panel col media-profile">${studioHeading('01','선수 인지도','PUBLIC PROFILE')}<div class="media-identity">${portrait(heroId(),'media-face',data.player.name)}<div><b>${esc(data.player.name)}</b><small>${clubLink(data.club)}</small></div></div><div class="media-kpis">${[['명성',p.fame],['인지도',p.recognition],['팬덤',p.fans],['팔로워',p.followers]].map(([k,v])=>`<div><small>${k}</small><b>${fmt(v)}</b></div>`).join('')}</div><h3>활동 기록</h3><div class="scroll">${table(['주차','구분','내용'],(p.posts||[]).slice().reverse().map(x=>[x.week,esc(x.type),esc(x.text)]))}</div></section><section class="panel col press-feed">${studioHeading('02','언론 · SNS','PRESS ROOM')}<div class="scroll">${m.batches.slice().reverse().map(b => newsCard(b)).join('') || '<p class="muted">아직 기사가 없습니다.</p>'}</div></section></div>`;
}
async function showNotifications(list) {
  if (!list.length) return;
  const sorted = list.slice().sort((a, b) => IMPORTANT.includes(b[0]) - IMPORTANT.includes(a[0]));
  await popup(`<h2>알림 ${list.length}건</h2><ul class="feed notes">${sorted.map(([tag, text]) =>
    `<li class="${IMPORTANT.includes(tag) ? 'imp' : ''}"><span class="tag">${esc(tag)}</span>${esc(text)}</li>`).join('')}</ul>`, 'small notes-pop');
}
advance = async function () {
  if (busy) return;
  const before = snapshot(data);
  const done = () => {};
  trainingCache = null;
  try { await action('advance', { play_match: true }); } finally { done(); }
  if (data.date === before.date) return;          // 실패(오류 알림은 action이 처리)
  if(!data.inbox_center){await popup(weekResultHtml(before), 'week');await showNotifications(notifications(before));await showNews(before);}
};
// 행동(업무·대화 등) 뒤의 알림
const _action = action;
action = async function (path, body) {
  if (path === 'advance') return _action(path, body);
  const before = data ? snapshot(data) : null;
  if (!await _action(path, body)) return false;
  if (before && data) {
    try {
      const list = notifications(before).filter(([t]) => !['능력치', '성장'].includes(t) || path === 'tp');
      if (list.length && !data.inbox_center) showNotifications(list).catch(e=>legendSave.note('알림',e.message));
    } catch (e) { legendSave.note('알림',e.message); }
  }
  return true;
};

// ================================================================ 전술판
let tacticsCache = null;
const SLOT_XY = { GK: [6, 50], LB: [26, 14], RB: [26, 86], LCB: [20, 36], RCB: [20, 64], CB: [20, 50], LWB: [40, 10], RWB: [40, 90],
  DM: [38, 50], LDM: [38, 34], RDM: [38, 66], LCM: [52, 30], RCM: [52, 70], AM: [64, 50], LM: [62, 12], RM: [62, 88],
  LW: [78, 16], RW: [78, 84], ST: [88, 50], LST: [86, 36], RST: [86, 64] };
function tacticsScreen() {
  const key = `${data.career_market.club_id}:${data.career_market.tier}:${data.week}`;
  if (!tacticsCache || tacticsCache.key !== key) {
    if (!tacticsCache?.loading) {
      tacticsCache = { key, loading: true };
      api('tactics').then(t => { tacticsCache = { key, t }; render(); }).catch(e => { tacticsCache = { key, error: e.message }; render(); });
    }
    return '<p class="muted">전술판 불러오는 중…</p>';
  }
  if (tacticsCache.error) return `<p class="error">${esc(tacticsCache.error)}</p>`;
  const t = tacticsCache.t, f = t.formation.split('').join('-');
  return `<div class="dash">
    <section class="panel col wide"><h2>${clubLogo(t.club, 'logo-xs', data.club)}${esc(data.club)} · ${esc(TIER[t.tier])} <small class="muted">${f}</small></h2>
      <div class="board">${t.slots.map(s => { const [x, y] = SLOT_XY[s.position] || [50, 50];
        return `<div class="bp ${s.hero ? 'me' : ''}${s.id ? ' tap' : ''}" style="left:${x}%;top:${y}%"${s.id ? ` onclick="openPlayer('${esc(s.hero ? heroId() : s.id)}')"` : ''}>${s.id ? portrait(s.id, 'bp-face no-face-edit', s.name) : ''}<b>${esc(s.position)}</b><span>${esc(s.hero ? s.name : s.name.split(' ').slice(-1)[0])}</span></div>`; }).join('')}
        <div class="board-dir">공격 방향 ▶</div></div></section>
    <section class="panel col"><h2>선발 명단</h2><div class="scroll"><table class="compact"><tbody>${t.slots.map(s => `<tr class="${s.hero ? 'hl' : ''}"><td class="gold">${esc(s.position)}</td><td>${s.id ? (s.hero ? esc(s.name) + ' <span class="tag">나</span>' : playerLink(s.id, s.name)) : esc(s.name)}</td></tr>`).join('')}</tbody></table>
      <p class="muted small">${esc(t.note)}</p></div></section></div>`;
}

// ================================================================ 세계 이적시장
let market = null, marketLoading = false, marketView = { q: '', role: '', league: '', nation: '', club: '', ageMin: '', ageMax: '', sort: 'value', limit: 150 };
const ROLE_KO = { GK: 'GK', CB: 'CB', FB: '풀백', DM: 'DM', CM: 'CM', AM: 'AM', WG: '윙어', ST: 'ST' };
function marketRows() {
  if (!market) return [];
  const v = marketView, q = v.q.trim().toLowerCase(), C = market.colIndex;
  let rows = market.rows.filter(r => (!q || r[C.name].toLowerCase().includes(q)) && (!v.role || r[C.role] === v.role) && (!v.league || r[C.league] === v.league)
    && (!v.nation || r[C.nation] === v.nation) && (!v.club || r[C.club_id] === v.club) && (!v.ageMin || r[C.age] >= +v.ageMin) && (!v.ageMax || r[C.age] <= +v.ageMax));
  const key = { value: [C.value, -1], wage: [C.weekly_wage, -1], age: [C.age, 1], name: [C.name, 1], years: [C.years, 1] }[v.sort];
  rows = rows.slice().sort((a, b) => key[1] * (a[key[0]] > b[key[0]] ? 1 : a[key[0]] < b[key[0]] ? -1 : 0));
  return rows;
}
function setMarket(k, val) { marketView[k] = val; marketView.limit = 150; render(); }
let transfersList = null, transfersRev = -1;
function marketScreen() {
  const rev = data.npc_transfers?.rev ?? 0;
  if (market && market.rev !== rev && !marketLoading) { market = null; playerCache.clear(); }
  if (marketView.mode === 'moves') return movesScreen(rev);
  if (!market) {
    if (!marketLoading) {
      marketLoading = true;
      api('market').then(m => {
        const colIndex = Object.fromEntries(m.columns.map((c, i) => [c, i]));
        const nations = [...new Set(m.rows.map(r => r[colIndex.nation]))].filter(Boolean).sort();
        market = { ...m, colIndex, nations, rev };
        marketLoading = false;
        render();
      }).catch(e => { marketLoading = false; alert(e.message); });
    }
    return '<p class="muted">세계 이적시장 데이터를 계산하는 중… (처음 한 번은 몇 초 걸립니다)</p>';
  }
  const C = market.colIndex, rows = marketRows(), v = marketView;
  const leagues = [...new Set(market.rows.map(r => r[C.league]))].sort();
  const opt = (list, cur, label = x => x) => list.map(x => `<option value="${esc(x)}" ${x === cur ? 'selected' : ''}>${esc(label(x))}</option>`).join('');
  return `<div class="market">
    <div class="market-filters">
      <input placeholder="선수 이름" value="${esc(v.q)}" onchange="setMarket('q',this.value)">
      <select onchange="setMarket('role',this.value)"><option value="">모든 포지션</option>${opt(Object.keys(ROLE_KO), v.role, k => ROLE_KO[k])}</select>
      <select onchange="setMarket('league',this.value)"><option value="">모든 리그</option>${opt(leagues, v.league, compName)}</select>
      <select onchange="setMarket('nation',this.value)"><option value="">모든 국적</option>${opt(market.nations, v.nation)}</select>
      <input class="age" type="number" placeholder="나이≥" value="${esc(v.ageMin)}" onchange="setMarket('ageMin',this.value)"><input class="age" type="number" placeholder="≤" value="${esc(v.ageMax)}" onchange="setMarket('ageMax',this.value)">
      <select onchange="setMarket('sort',this.value)">${opt(['value', 'wage', 'age', 'years', 'name'], v.sort, k => ({ value: '시장가치순', wage: '주급순', age: '나이순', years: '계약 남은 기간', name: '이름순' })[k])}</select>
      <span class="muted small">${rows.length.toLocaleString()}명</span>
      <button class="mini" onclick="setMarket('mode','moves')">최근 이적 기록</button>
    </div>
    <div class="market-list scroll"><table class="compact"><thead><tr><th>#</th><th></th><th>선수</th><th>나이</th><th>국적</th><th>구단</th><th>포지션</th><th>시장가치</th><th>주급</th><th>계약</th></tr></thead><tbody>
      ${rows.slice(0, v.limit).map((r, i) => { const me = r[C.id] === market.hero;
        return `<tr class="${me ? 'hl me-row' : ''}"><td class="muted">${i + 1}</td><td>${portrait(r[C.id], 'face-thumb no-face-edit', r[C.name])}</td><td>${me ? `<a class="lk" onclick="openPlayer(heroId())">${esc(r[C.name])}</a> <span class="tag">나</span>` : playerLink(r[C.id], r[C.name])}</td><td>${r[C.age]}</td><td>${esc(r[C.nation])}</td><td>${clubLink(r[C.club], r[C.club_id])}</td><td>${esc(ROLE_KO[r[C.role]] || r[C.role])}</td><td class="gold">${euro(r[C.value])}</td><td>${r[C.weekly_wage] ? euro(r[C.weekly_wage]) : '미계약'}</td><td>${r[C.years] ? r[C.years] + '년' : '—'}</td></tr>`; }).join('')}
    </tbody></table>${rows.length > v.limit ? `<div class="actions"><button onclick="marketView.limit+=150;render()">더 보기 (${(rows.length - v.limit).toLocaleString()}명 남음)</button></div>` : ''}</div>
    <p class="muted small">시장가치·주급·계약은 엔진 이적시장 모듈의 잠정 산정값입니다.</p></div>`;
}

function movesScreen(rev) {
  if (transfersRev !== rev) {
    if (transfersRev !== -2) { transfersRev = -2; api('transfers').then(t => { transfersList = t; transfersRev = rev; render(); }).catch(e => { transfersRev = -1; alert(e.message); }); }
    return '<p class="muted">이적 기록 불러오는 중…</p>';
  }
  const list = transfersList || [];
  return `<div class="market">
    <div class="market-filters"><button class="mini" onclick="setMarket('mode','')">‹ 선수 목록</button><b>최근 이적 기록</b><span class="muted small">${list.length.toLocaleString()}건 · 2018년 7월 이후</span></div>
    <div class="market-list scroll"><table class="compact"><thead><tr><th>날짜</th><th></th><th>선수</th><th>포지션</th><th>이전 구단</th><th>이후 구단</th><th>이적료</th><th>주급</th></tr></thead><tbody>
      ${list.slice(0, marketView.limit).map(e => `<tr><td class="muted">${esc(e.date.slice(0, 7))}</td><td>${portrait(e.player, 'face-thumb no-face-edit', e.name)}</td><td>${playerLink(e.player, e.name)}</td><td>${esc(ROLE_KO[e.role] || e.role)}</td><td>${clubLink(e.source_name, e.source)}</td><td>${clubLink(e.destination_name, e.destination)}</td><td class="gold">${euro(e.fee)}</td><td>${euro(e.weekly_wage)}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">아직 이적 기록이 없습니다.</td></tr>'}
    </tbody></table>${list.length > marketView.limit ? `<div class="actions"><button onclick="marketView.limit+=150;render()">더 보기</button></div>` : ''}</div></div>`;
}

// 축구 탭에 전술판·이적시장 추가
tabs.축구 = ['구단', '전술', '경기', '훈련', '대회', '계약', '이적', '이적시장'];
SCREENS.축구.전술 = () => tacticsScreen();
SCREENS.축구.이적시장 = () => marketScreen();
SCREENS.축구.이적 = () => grid(marketPanel(), transferPanel());

// ================================================================ 주인공 스카우팅(육각형) · 특성·스킬
function heroScouting() {
  const s = data.scouting, r = s.club || {};
  return `<div class="dash">
    <section class="panel col"><h2>구단 스카우팅 리포트</h2>
      <div class="chips"><span>현재 <b>${esc(r.current || 'N/A')}</b></span><span>장래 <b>${r.future ? esc(r.future.join(' ~ ')) : 'N/A'}</b></span><span>관찰 <b>${r.observations ?? 0}회</b></span></div>
      <div class="radar-box scout-radar">${radar(data.hero_areas || {}, r.areas || {}, 200)}</div>
      <p class="muted small">${(r.opinions || []).map(esc).join(' · ') || '특이 의견 없음'}</p></section>
    <section class="panel col"><h2>언론 스카우팅</h2>${pressBox()}${publicityPanel()}</section>
    <section class="panel col">${marketPanel()}</section></div>`;
}
function skillScreen() {
  const sp = data.skill_progress, e = sp.pending, h = data.hero_sys || {};
  const bond = e ? `<p>${esc(data.relationships.find(r => r.id === e.person)?.name || e.person)}의 만남 제안 · 완료하면 ${e.reward} SP${e.skill ? ` + 스킬 ‘${esc(data.skill_labels?.[e.skill] || e.skill)}’ 해금` : ''}</p>
    <div class="actions">${btn('약속 수락', `action('bond_resolve',{id:'${e.id}',accept:true})`, 'primary')}${btn('거절', `action('bond_resolve',{id:'${e.id}',accept:false})`)}</div>` : '<p class="muted">이번 주 인연 이벤트 없음</p>';
  const rows = (h.skills || []).map(k => `<tr class="${k.unlocked ? '' : 'dim'}"><td>${esc(k.name)}</td><td>${k.unlocked ? k.level + '/5' : '미해금'}</td>
    <td class="eff">${k.unlocked ? esc(k.now) : '<span class="muted">' + esc(k.next || '') + '</span>'}${k.unlocked && k.next ? `<br><small class="muted">다음: ${esc(k.next)}</small>` : ''}</td>
    <td>${!k.unlocked ? '—' : k.cost == null ? '완료' : h.sp >= k.cost ? btn(k.cost + ' SP', `action('skill_upgrade',{key:'${k.id}'})`, 'primary') : `<span class="muted">${k.cost} SP</span>`}</td></tr>`).join('');
  return `<div class="dash">
    <section class="panel col"><h2>SP · 인연 이벤트</h2><div class="chips"><span>SP <b>${sp.sp}</b></span><span>누적 획득 <b>${sp.earned}</b></span></div>
      <h3>인연 이벤트</h3>${bond}
      <p class="muted small">SP는 인연 이벤트 수락·인물 미션 완료로 얻고, 그때 스킬도 하나씩 해금됩니다. 강화 비용은 단계마다 10·5·10·15·20 SP입니다.</p></section>
    <section class="panel col wide"><h2>스킬</h2><div class="scroll"><table class="compact skill-list"><thead><tr><th>스킬</th><th>단계</th><th>효과</th><th>강화</th></tr></thead><tbody>${rows}</tbody></table></div></section></div>`;
}

