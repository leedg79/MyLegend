/* 주인공 출전 경기 2D 화면: 워커가 계산한 프레임을 재생한다. window.legendMatch2D(payload) → 결과 data */
(() => {
 const BASE = 3.35;               // 1배속 = 실제 1초에 경기 3.35초(90분 ≈ 27분), 2배속 6.7초, 4배속 13.4초
 const POS = { '433': ['GK', 'LB', 'LCB', 'RCB', 'RB', 'DM', 'LCM', 'RCM', 'LW', 'ST', 'RW'], '4231': ['GK', 'LB', 'LCB', 'RCB', 'RB', 'LDM', 'RDM', 'LW', 'AM', 'RW', 'ST'], '442': ['GK', 'LB', 'LCB', 'RCB', 'RB', 'LM', 'LCM', 'RCM', 'RM', 'LST', 'RST'], '352': ['GK', 'LCB', 'CB', 'RCB', 'LWB', 'LCM', 'DM', 'RCM', 'RWB', 'LST', 'RST'], '532': ['GK', 'LWB', 'LCB', 'CB', 'RCB', 'RWB', 'LCM', 'DM', 'RCM', 'LST', 'RST'], '442d': ['GK', 'LB', 'LCB', 'RCB', 'RB', 'DM', 'LCM', 'RCM', 'AM', 'LST', 'RST'], '4411': ['GK', 'LB', 'LCB', 'RCB', 'RB', 'LM', 'LCM', 'RCM', 'RM', 'AM', 'ST'], '433d': ['GK', 'LB', 'LCB', 'RCB', 'RB', 'LDM', 'RDM', 'CM', 'LW', 'ST', 'RW'], '4231d': ['GK', 'LB', 'LCB', 'RCB', 'RB', 'LDM', 'RDM', 'LW', 'AM', 'RW', 'ST'], '424': ['GK', 'LB', 'LCB', 'RCB', 'RB', 'LCM', 'RCM', 'LW', 'LST', 'RST', 'RW'] };
 const POS2 = { LCB: 'CB', RCB: 'CB', LDM: 'DM', RDM: 'DM', LCM: 'CM', RCM: 'CM', LST: 'ST', RST: 'ST', LWB: 'WB', RWB: 'WB' };
 const KITS = [['#f2d02e', '#2a5bd7'], ['#d93a3a', '#ffffff'], ['#2a5bd7', '#ffffff'], ['#ffffff', '#1f3a8a'], ['#2e9e59', '#ffffff'], ['#7b4fb8', '#ffffff'], ['#f08a24', '#222222'], ['#16a5b8', '#ffffff'], ['#2b2b2b', '#d93a3a'], ['#ec6fa5', '#ffffff']];
 const FR = 52, NP = 22;
 const MODES = [['text', '중계만'], ['vimp', '매우 중요'], ['main', '주요'], ['all', '전체']];
 const INSTR = [['attack', '공격 성향', 5], ['width', '좌우 폭', 3], ['shot', '슈팅 빈도', 5], ['dribble', '드리블 빈도', 5], ['press', '압박', 5]];
 const WSTEP = ['좁게', '중간', '넓게'];
 const STEP = ['매우 낮음', '낮음', '기본', '높음', '매우 높음'];
 const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
 const fmt = m => Math.floor(m) + '′';

 window.legendMatch2D = payload => new Promise((resolve, reject) => {
  const worker = new Worker('app/match2d/worker.mjs?v=m2d70', { type: 'module' });
  const S = {
   frames: [], t0: null, playT: 0, speed: 1, mode: 'all', paused: true, ended: false, summary: null,
   people: [], ev: [], log: [], snaps: [], emitted: 0, h2t: null, instr: { attack: 3, width: 2, shot: 3, dribble: 3, press: 3 }, heroRoles: [], heroRole: null,
   lines: [], analysis: false, tab: 'stats', fteam: 0, fper: 'all', fplayer: 'all', buffering: true, lastNow: performance.now(),
  };
  const heroSlot = payload.hero_slot;
  const el = document.createElement('section');
  el.className = 'm2d';
  el.innerHTML = `
   <div class="m2d-rotate">화면을 가로로 돌려주세요</div>
   <header class="m2d-top"><span class="m2d-state"></span>
    <div class="m2d-ctr"><span class="m2d-tn" data-t="0"></span><div class="m2d-sc"><b class="m2d-score">0 : 0</b><span class="m2d-time">0′</span></div><span class="m2d-tn" data-t="1"></span></div>
    <button data-an>분석</button></header>
   <aside class="m2d-side" data-side="0"></aside>
   <main class="m2d-mid"><canvas class="m2d-canvas"></canvas><div class="m2d-text hidden"></div><div class="m2d-buf hidden">계산 중…</div><div class="m2d-cap hidden"></div><div class="m2d-goals g0"></div><div class="m2d-goals g1"></div></main>
   <aside class="m2d-side" data-side="1"></aside>
   <footer class="m2d-bot">
    <div class="m2d-comm"></div>
    <div class="m2d-ctl">
     <span class="m2d-modes">${MODES.map(([k, l]) => `<button data-mode="${k}">${l}</button>`).join('')}</span>
     <span class="m2d-speeds">${[1, 2, 4].map(x => `<button data-speed="${x}">${x}×</button>`).join('')}</span>
     <button data-pause>일시정지</button><button data-end>경기 끝까지</button>
     <span class="m2d-instr"></span>
    </div>
   </footer>
   <div class="m2d-an hidden"></div>
   <div class="m2d-final hidden"></div><div class="m2d-pre"></div>
   <div class="m2d-load"><img src="app/sns/stadium.webp" alt=""><div class="m2d-load-cap"><p class="m2d-load-meta"></p><div class="m2d-load-vs"><span></span><strong>0 : 0</strong><span></span></div><h2>경기 시작 준비 중</h2><p>선수들이 그라운드에 입장합니다.</p><div class="m2d-load-bar"></div></div></div>`;
  document.body.append(el);
  const $ = s => el.querySelector(s), $$ = s => [...el.querySelectorAll(s)];
  const team = i => payload.teams[i];
  $$('.m2d-tn').forEach(n => {
   const i = +n.dataset.t, nm = (i === 0 ? payload.team : payload.opponent) || team(i).name, id = i === 0 ? payload.team_id : payload.opponent_id;
   n.innerHTML = (typeof clubLogo === 'function' ? clubLogo(id, 'logo-xs', nm) : '') + '<span>' + esc(nm) + '</span>';
  });
  {  // 로딩 화면: 자동 경기와 같은 구성(경기장 배경·경기 일시·팀명)
   const logo = (n, id) => (typeof clubLogo === 'function' ? clubLogo(id, 'logo-xs', n) : '') + esc(n);
   const comp = typeof compName === 'function' ? compName(payload.competition || '') : (payload.competition || '');
   $('.m2d-load-meta').textContent = (payload.date || '') + (comp ? ' · ' + comp : '');
   const sp = $$('.m2d-load-vs span'), mine = payload.hero_slot != null ? 0 : 0;
   sp[0].innerHTML = logo(payload.team || team(0).name, payload.team_id); sp[1].innerHTML = logo(payload.opponent || team(1).name, payload.opponent_id);
   S.loadAt = performance.now();
  }
  const hideLoad = () => { const w = Math.max(0, 1500 - (performance.now() - S.loadAt)); setTimeout(() => $('.m2d-load')?.classList.add('hidden'), w); };

  // ---- 명단(콜네임) ----
  const peopleMeta = [];
  [0, 1].forEach(s => team(s).players.forEach((p, i) => peopleMeta.push({ team: s, slot: i, id: s + '-' + i, call: p.callName, hero: !!p.hero, pos: '' })));
  const usedBench = new Set();
  function renderSides() { [0, 1].forEach(s => {
   $(`[data-side="${s}"]`).innerHTML = `<h4>${esc(team(s).name)}${S.presets ? ` <small>${esc(S.presets[s])}</small>` : ''}</h4>` + peopleMeta.filter(p => p.team === s)
    .map(p => `<div class="m2d-p${p.hero ? ' hero' : ''}${p.off ? ' off' : ''}" data-id="${p.id}"><i>${i2code(s, p.slot)}</i>${esc(p.call)}${p.off ? (p.offKind === 'red' ? ' 🟥' : ' 🚑') : p.yel ? ' 🟨' : ''}</div>`).join('')
    + '<h4 class="b">교체 명단</h4>' + (team(s).bench ?? []).map(b => `<div class="m2d-p bn${usedBench.has(b.id) ? ' used' : ''}"><i>${esc(b.pos || '')}</i>${esc(b.callName)}</div>`).join('');
  }); }
  renderSides();
  function i2code(s, slot) {
   const f = payload.formation;
   const a = { 433: ['GK', 'LB', 'CB', 'CB', 'RB', 'DM', 'CM', 'CM', 'LW', 'ST', 'RW'], 4231: ['GK', 'LB', 'CB', 'CB', 'RB', 'DM', 'DM', 'LW', 'AM', 'RW', 'ST'], 442: ['GK', 'LB', 'CB', 'CB', 'RB', 'LM', 'CM', 'CM', 'RM', 'ST', 'ST'], 352: ['GK', 'CB', 'CB', 'CB', 'LWB', 'CM', 'DM', 'CM', 'RWB', 'ST', 'ST'], 532: ['GK', 'LWB', 'CB', 'CB', 'CB', 'RWB', 'CM', 'DM', 'CM', 'ST', 'ST'], '442d': ['GK', 'LB', 'CB', 'CB', 'RB', 'DM', 'CM', 'CM', 'AM', 'ST', 'ST'], 4411: ['GK', 'LB', 'CB', 'CB', 'RB', 'LM', 'CM', 'CM', 'RM', 'AM', 'ST'], '433d': ['GK', 'LB', 'CB', 'CB', 'RB', 'DM', 'DM', 'CM', 'LW', 'ST', 'RW'], '4231d': ['GK', 'LB', 'CB', 'CB', 'RB', 'DM', 'DM', 'LW', 'AM', 'RW', 'ST'], 424: ['GK', 'LB', 'CB', 'CB', 'RB', 'CM', 'CM', 'LW', 'ST', 'ST', 'RW'] }[f] ?? [];
   return a[slot] ?? '';
  }
  // 유니폼 색: 데이터에 kit({shirt, shorts})가 있으면 사용, 없으면 구단명으로 정한 기본 조합
  const hashStr = t => { let h = 7; for (const ch of String(t)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
  const kit = [0, 1].map(s => team(s).kit && team(s).kit.shirt ? [team(s).kit.shirt, team(s).kit.shorts || '#ffffff'] : KITS[hashStr(team(s).name) % KITS.length]);
  if (kit[0][0] === kit[1][0] || (!team(1).kit && kit[0][0] === kit[1][0])) kit[1] = KITS[(KITS.indexOf(kit[1]) + 3) % KITS.length];
  const gkKit = [['#8fd0ff', '#222222'], ['#f1c27a', '#222222']];
  const lum = c => { const n = parseInt(c.slice(1), 16); return (.299 * (n >> 16) + .587 * ((n >> 8) & 255) + .114 * (n & 255)) / 255; };
  const posOf = (s, i) => { const c = (POS[team(s).formation] || POS['433'])[i] || ''; return POS2[c] || c; };
  peopleMeta.forEach(p => p.pos = posOf(p.team, p.slot));
  const nameOf = id => peopleMeta.find(p => p.id === id)?.call ?? '선수';
  const teamOf = id => +String(id).split('-')[0];

  // ---- 워커 ----
  const cfg = { seed: Number(payload.seed) % 4294967295, teams: payload.teams.map(t => ({ ...t, players: t.players.map(p => ({ ...p, hero: !!p.hero })) })), instr: S.instr };
  worker.onerror = e => { cleanup(); reject(new Error('2D 경기 계산 오류: ' + (e.message || ''))); };
  worker.onmessage = ev => {
   const d = ev.data;
   if (d.type === 'ready') { S.heroRoles = d.heroRoles || []; S.heroRole = d.heroRole; S.presets = d.presets; S.pinfo = d.info; renderSides(); showPre(); hideLoad(); }
   else if (d.type === 'chunk') {
    for (let i = 0; i < d.n; i++) S.frames.push(d.data.subarray(i * FR, (i + 1) * FR));
    if (S.t0 == null && S.frames.length) S.t0 = S.frames[0][0];
    for (const x of d.ev) S.ev.push(x); for (const x of d.log) S.log.push(x); for (const x of d.snaps) S.snaps.push(x);
    if (S.h2t == null) { const f = S.frames.find(f => f[51] === 2); if (f) S.h2t = f[0]; }
   } else if (d.type === 'end') { S.summary = d.summary; }
  };
  worker.postMessage({ cmd: 'start', cfg });

  // ---- 경기 전 프리뷰: 포메이션·팀 스타일·주요 전술 지침·공격 방향(양 팀) ----
  function tacticLines(tc) {
   if (!tc) return [];
   const lv = (v, lo, mid, hi) => v >= 62 ? hi : v <= 40 ? lo : mid, L = [];
   L.push(['수비 라인', lv(tc.line, '낮게 내려서서 수비', '중간 높이 유지', '높게 올려서 수비')]);
   L.push(['압박', lv(tc.pressStart, '자기 진영에서 압박', '중원에서 압박', '상대 진영부터 강하게 압박')]);
   L.push(['빌드업', tc.passLength >= 58 ? '긴 패스로 빠르게 전개' : tc.passLength <= 38 ? '짧은 패스로 차분히 전개' : '짧고 긴 패스 혼합']);
   L.push(['공격 방향', tc.buildWidth >= 58 ? '측면 활용 후 크로스·컷백' : tc.buildWidth <= 44 ? '중앙 침투와 연계' : '중앙·측면 균형']);
   L.push(['공격 성향', tc.behind >= 62 ? '뒷공간 침투 노림' : tc.forward >= 62 ? '전진 패스 우선' : tc.shot >= 54 ? '적극적인 슈팅' : '안정적인 점유 중심']);
   return L;
  }
  const insLab = (k, v) => k === 'width' ? WSTEP[v - 1] : STEP[v - 1];
  const instrHtml = () => (S.heroRoles.length ? `<label>역할<select data-role>${S.heroRoles.map(r => `<option value="${r.id}"${r.id === S.heroRole ? ' selected' : ''}>${r.name}</option>`).join('')}</select></label>` : '') + INSTR.map(([k, l, mx]) => `<label>${l}<input type="range" min="1" max="${mx}" step="1" value="${S.instr[k]}" data-ins="${k}"><b>${insLab(k, S.instr[k])}</b></label>`).join('');
  const bindInstr = root => {
   const rs = root.querySelector('[data-role]'); if (rs) rs.onchange = () => { S.heroRole = rs.value; worker.postMessage({ cmd: 'role', id: rs.value }); sync(); };
   root.querySelectorAll('[data-ins]').forEach(r => r.oninput = () => { S.instr[r.dataset.ins] = +r.value; r.nextElementSibling.textContent = insLab(r.dataset.ins, +r.value); worker.postMessage({ cmd: 'instr', instr: S.instr }); sync(); });
  };
  function showPre() {
   const box = $('.m2d-pre'); if (!box || S.preDone || !S.pinfo) return;
   const col = s => { const nm = esc(team(s).name), pf = S.pinfo[s], f = team(s).formation ?? payload.teams[s].formation;
    return `<section><h3>${nm}</h3><p class="m2d-pre-f">${esc(f ?? '')} · ${esc(pf?.name ?? '')}</p>${tacticLines(pf?.tactic).map(([k, v]) => `<div class="m2d-pre-r"><span>${k}</span><b>${esc(v)}</b></div>`).join('')}</section>`; };
   box.innerHTML = `<h2>경기 시작 · 프리뷰</h2><div class="m2d-pre-cols">${col(0)}<div class="m2d-pre-vs">VS</div>${col(1)}</div>${S.heroRoles.length ? `<div class="m2d-pre-ins"><h5>주인공 지침 <small>(경기 중에도 바꿀 수 있음)</small></h5><div>${instrHtml()}</div></div>` : ''}<button data-start>경기 시작</button>`;
   bindInstr(box);
   box.classList.remove('hidden'); S.paused = true; sync();
   box.querySelector('[data-start]').onclick = () => { S.preDone = true; box.classList.add('hidden'); S.paused = false; sync(); };
  }

  // ---- 재생 ----
  const minuteAt = t => S.h2t != null && t >= S.h2t ? 45 + (t - S.h2t) / 60 : t / 60;
  const level = e => e.type === 'goal' ? 4 : e.type === 'halftime' || e.type === 'fulltime' ? 4 : e.type === 'shot' ? (e.onTarget || peopleMeta.find(p => p.id === e.id)?.hero ? 3 : 2) : e.type === 'card' || e.type === 'injury' || e.type === 'save' ? 3 : e.type === 'restart' ? ({ kickoff: 2, corner: 2, goalKick: 2, freeKick: 2, penalty: 3 }[e.kind] || 1) : e.type === 'foul' || e.type === 'sub' || e.type === 'tactic' ? 2 : 1;
  const thr = () => ({ text: 4, vimp: 3, main: 2, all: 0 }[S.mode]);
  const head = () => S.frames.length ? S.frames[S.frames.length - 1][0] : 0;
  const leadFor = () => (S.mode === 'all' ? 20 : 1e9);
  function sendPlay() { worker.postMessage({ cmd: 'play', t: S.playT, lead: S.analysis ? 20 : leadFor() }); }

  function comm(e) {
   const tm = e.team == null && e.id == null ? "" : team(e.team ?? teamOf(e.id)).name;
   if (e.type === 'goal') return ['⚽ 골! ' + (e.own ? '자책골 ' : '') + nameOf(e.id) + ' (' + tm + ')' + (e.assist ? ' · 도움 ' + nameOf(e.assist) : '') + '  ' + e.score.join(' : '), 'goal'];
   if (e.type === 'shot') return null;
   if (e.type === 'foul') return [nameOf(e.id) + '의 파울', ''];
   if (e.type === 'sub') return ['🔁 교체 · ' + tm + ' · OUT ' + e.out + ' → IN ' + e.in + ' (' + e.why + ')', e.hero ? 'goal' : 'on'];
   if (e.type === 'card') return [(e.kind === 'red' ? '🟥 퇴장 · ' : '🟨 경고 · ') + tm + ' · ' + e.call + (e.second ? ' (경고 2회 누적)' : '') + (e.kind === 'red' ? ' — 10명으로 경기' : ''), e.hero ? 'goal' : 'on'];
   if (e.type === 'injury') return ['🚑 부상 · ' + tm + ' · ' + e.call + (e.sub ? ' — 교체 투입' : ' — 교체 불가, 남은 선수로 경기'), e.hero ? 'goal' : 'on'];
   if (e.type === 'tactic') return ['📋 ' + tm + ' 전술 변경: ' + (e.level > 0 ? '공격 강화 +' + e.level : e.level < 0 ? '수비 강화 ' + e.level : '기본 전술로 복귀'), ''];
   if (e.type === 'restart') return ({ kickoff: ['킥오프 · ' + tm, ''], corner: ['코너킥 · ' + tm, ''], freeKick: ['프리킥 · ' + tm, ''], penalty: ['🥅 페널티킥 · ' + tm + ' · ' + nameOf(e.id), 'goal'] })[e.kind] || null;
   if (e.type === 'save') return [nameOf(e.id) + ' 선방', 'on'];
   if (e.type === 'halftime') return ['전반 종료 ' + e.score.join(' : '), 'goal'];
   if (e.type === 'fulltime') return ['경기 종료 ' + e.score.join(' : '), 'goal'];
   return null;
  }
  // 화면 가운데 큰 자막: [큰글자, 작은글자, 크기(1~4), 멈춤 ms]
  function caption(e) {
   const tm = e.team == null && e.id == null ? "" : team(e.team ?? teamOf(e.id)).name;
   if (e.type === 'goal') return ['골!', (e.own ? '자책골 ' : '') + nameOf(e.id) + ' (' + tm + ')' + (e.assist ? ' · 도움 ' + nameOf(e.assist) : '') + '  ' + e.score.join(' : '), 4, 1800];
   if (e.type === 'shot') return null;
   if (e.type === 'save') return ['선방!', nameOf(e.id) + ' · ' + tm, 3, 900];
   if (e.type === 'card') return [e.kind === 'red' ? '퇴장' : '경고', e.call + ' · ' + tm, 3, 1100];
   if (e.type === 'injury') return ['부상', e.call + ' · ' + tm, 2, 900];
   if (e.type === 'halftime') return ['전반 종료', e.score.join(' : '), 3, 1600];
   if (e.type === 'fulltime') return ['경기 종료', e.score.join(' : '), 4, 1600];
   if (e.type === 'restart') {
    const k = e.kind, who = tm + ' · ' + nameOf(e.id);
    return k === 'kickoff' ? ['킥오프', tm, 2, 700] : k === 'penalty' ? ['페널티킥', who, 3, 1000] : k === 'corner' ? ['코너킥', who, 2, 700] : k === 'freeKick' ? ['프리킥', who, 2, 700] : k === 'goalKick' ? ['골킥', who, 2, 800] : ['스로인', who, 1, 600];
   }
   return null;
  }
  function showCap(c) {
   const el2 = $('.m2d-cap'); if (!el2) return;
   el2.className = 'm2d-cap c' + c[2]; el2.innerHTML = `<b>${esc(c[0])}</b><span>${esc(c[1])}</span>`;
   S.capUntil = performance.now() + c[3]; S.capHide = S.capUntil + 250;
  }
  function pushComm() {
   while (S.emitted < S.ev.length && S.ev[S.emitted].t <= S.playT + 0.01) {
    const e = S.ev[S.emitted++];
    if (e.type === 'sub') {
     const pm = peopleMeta.find(p => p.id === e.id), b = team(e.team).bench.find(x => x.id === e.inId);
     if (pm && b) { pm.call = b.callName; pm.hero = !!b.hero; usedBench.add(b.id); renderSides(); }
    }
    if ((e.type === 'card' && e.kind === 'red') || (e.type === 'injury' && !e.sub)) {
     const pm = peopleMeta.find(p => p.id === e.id); if (pm) { pm.off = true; pm.offT = e.t; pm.offKind = e.type === 'card' ? 'red' : 'inj'; renderSides(); }
    }
    if (e.type === 'card' && e.kind === 'yellow') { const pm = peopleMeta.find(p => p.id === e.id); if (pm) { pm.yel = true; renderSides(); } }
    if (S.mode !== 'text' && !S.analysis && level(e) >= thr() && e.t >= S.playT - 3) { const c = caption(e); if (c && c[2] < 3 && !(e.type === 'restart' && e.kind === 'kickoff') && S.lastCapT != null && e.t - S.lastCapT < 30 && e.t >= S.lastCapT) { /* 30초 이내 연속 하위 이벤트는 자막 생략 */ } else if (c && (!S.capNew || c[2] >= S.capNew[2])) { S.capNew = c; S.capT = e.t; } }
    if (level(e) < (S.mode === 'text' ? 2 : 1)) continue;
    const c = comm(e); if (!c) continue;
    S.lines.push([fmt(e.minute ?? 0), c[0], c[1]]);
    if (S.lines.length > 40) S.lines.shift();
   }
   if (S.capNew) { showCap(S.capNew); S.lastCapT = S.capT; S.capNew = null; }
   const box = $('.m2d-comm'), last = S.lines.slice(-3);
   box.innerHTML = last.map(l => `<div class="${l[2]}"><small>${l[0]}</small> ${esc(l[1])}</div>`).join('') || '<div><small>0′</small> 경기 시작</div>';
   const tx = $('.m2d-text');
   if (S.mode === 'text') tx.innerHTML = S.lines.slice().reverse().map(l => `<div class="${l[2]}"><small>${l[0]}</small> ${esc(l[1])}</div>`).join('');
  }

  function skipLogic() {
   const th = thr();
   if (th === 0) return;
   // 장면 1초 전부터 장면 뒤 20초(골은 30초)까지는 건너뛰지 않는다: 슈팅 직전 컷·결과·세레머니 누락 방지
   for (const e of S.ev) if (e.t != null && e.t - 1 <= S.playT && level(e) >= th && S.playT < e.t + (e.type === 'goal' ? 30 : 20)) return;
   // 다음 해당 장면까지 멀면 장면 60초 전으로 건너뛴다
   const nxt = S.ev.find(e => e.t != null && e.t > S.playT && level(e) >= th);
   const H = head();
   if (nxt) {
    const pre = nxt.type === 'restart' && nxt.kind === 'kickoff' ? 5 : 60;
    if (nxt.t - S.playT > pre + 12) S.playT = Math.min(nxt.t - pre, H - 1);
   } else if (!S.summary) S.playT = Math.max(S.playT, H - 1);
   else if (S.playT < S.summary.minutes * 60 - 1) S.playT = Math.max(S.playT, H);
  }

  const cv = $('.m2d-canvas'), cx = cv.getContext('2d');
  function resize() { const r = cv.parentElement.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1); cv.width = Math.max(10, r.width * dpr); cv.height = Math.max(10, r.height * dpr); }
  new ResizeObserver(resize).observe(cv.parentElement);
  addEventListener('resize', resize); setTimeout(resize, 30);
  const MX = 3, MY = 2, WX = 105 + 2 * MX, WY = 68 + 2 * MY;   // 피치 바깥 여유(좌우 3m·상하 2m, 골망 포함)
  function drawPitch(c, W, H) {
   const sx = W / WX, sy = H / WY, X = x => (x + MX) * sx, Y = y => (y + MY) * sy;
   c.fillStyle = '#25663c'; c.fillRect(0, 0, W, H);
   for (let i = 0; i < 10; i++) { c.fillStyle = i % 2 ? '#2a7443' : '#2f804b'; c.fillRect(X(i * 10.5), Y(0), 10.5 * sx + 1, 68 * sy); }
   c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 1.5;
   c.strokeRect(X(0), Y(0), 105 * sx, 68 * sy); c.beginPath(); c.moveTo(X(52.5), Y(0)); c.lineTo(X(52.5), Y(68)); c.stroke();
   c.beginPath(); c.arc(X(52.5), Y(34), 9.15 * sy, 0, 7); c.stroke();
   for (const x of [0, 105]) {
    c.strokeRect(x ? X(105 - 16.5) : X(0), Y(34 - 20.16), 16.5 * sx, 40.32 * sy); c.strokeRect(x ? X(105 - 5.5) : X(0), Y(34 - 9.16), 5.5 * sx, 18.32 * sy);
    // 골대·골망
    const d = x ? 1 : -1, x0 = X(x), x1 = X(x + d * 2.2), y0 = Y(34 - 3.66), y1 = Y(34 + 3.66);
    c.fillStyle = 'rgba(255,255,255,.10)'; c.fillRect(Math.min(x0, x1), y0, Math.abs(x1 - x0), y1 - y0);
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1; c.beginPath();
    for (let k = 1; k < 6; k++) { const yy = y0 + (y1 - y0) * k / 6; c.moveTo(x0, yy); c.lineTo(x1, yy); }
    for (let k = 1; k < 4; k++) { const xx = x0 + (x1 - x0) * k / 4; c.moveTo(xx, y0); c.lineTo(xx, y1); }
    c.stroke();
    c.strokeStyle = '#fff'; c.lineWidth = 2.2; c.strokeRect(Math.min(x0, x1), y0, Math.abs(x1 - x0), y1 - y0);
   }
  }
  // ---- 골 연출: 골망 속 공, 세리머니 ----
  const frameBall = i => S.frames[i] ? [S.frames[i][1], S.frames[i][2]] : null;
  const goalCache = new Map();
  function goalInfo(t) {   // 이벤트 시각 t 직전에 공이 골 안으로 사라지는(중앙으로 순간이동) 프레임을 찾는다
   if (goalCache.has(t)) return goalCache.get(t);
   const i0 = Math.max(1, Math.floor((t - S.t0) * 20) - 40), i1 = Math.min(S.frames.length - 1, i0 + 100);
   for (let j = i0; j < i1; j++) {
    const p = frameBall(j), q = frameBall(j + 1); if (!p || !q) break;
    if (Math.hypot(q[0] - 52.5, q[1] - 34) < 1.2 && Math.hypot(q[0] - p[0], q[1] - p[1]) > 25 && (p[0] < 8 || p[0] > 97)) {
     const pr = frameBall(j - 1), dtf = S.frames[j][0] - S.frames[j - 1][0] || .05;
     const info = { j, t: S.frames[j][0], p, v: [(p[0] - pr[0]) / dtf, (p[1] - pr[1]) / dtf], side: p[0] < 52.5 ? 0 : 1 };
     goalCache.set(t, info); return info;
    }
   }
   if (S.frames.length > i1 + 60) goalCache.set(t, null);
   return null;
  }
  const outCache = new Map();
  function outInfo(idx) {   // 엔드라인 밖으로 나간 공: 순간이동 직전 위치·속도를 찾는다
   for (let j = idx; j >= Math.max(1, idx - 70); j--) {
    if (outCache.has(j)) { const o = outCache.get(j); if (o) return o; continue; }
    const fa = S.frames[j], fb = S.frames[j + 1]; if (!fa || !fb) { continue; }
    const p = [fa[1], fa[2]], q = [fb[1], fb[2]];
    let o = null;
    if ((p[0] < 3.5 || p[0] > 101.5) && Math.hypot(q[0] - p[0], q[1] - p[1]) > 3 && Math.hypot(q[0] - 52.5, q[1] - 34) > 1.2 && fa[4] < 0 + 1e9) {
     const pr = S.frames[j - 1], dtf = fa[0] - pr[0] || .05, v = [(p[0] - pr[1]) / dtf, (p[1] - pr[2]) / dtf];
     if (Math.abs(v[0]) > 3 && (p[0] < 52.5 ? v[0] < 0 : v[0] > 0)) o = { t: fa[0], p, v };
    }
    outCache.set(j, o); if (o) return o;
   }
   return null;
  }
  function outBall(o, tau) {
   const k = 1.6, f = k * (1 - Math.exp(-tau / k));
   return [Math.max(-MX + .6, Math.min(105 + MX - .6, o.p[0] + o.v[0] * f)), Math.max(-MY + .5, Math.min(68 + MY - .5, o.p[1] + o.v[1] * f))];
  }
  function netBall(g, tau) {   // 골망에 들어갔다 튕겨 나오는 공의 위치
   const dir = g.side ? 1 : -1, line = g.side ? 105 : 0;
   const vx = Math.min(30, Math.max(8, Math.abs(g.v[0]))), vy = Math.max(-6, Math.min(6, g.v[1]));
   const d0 = Math.abs(line - g.p[0]), tl = d0 / vx;
   const D = Math.min(2.0, .6 + vx * .05), td = 2 * D / vx * 1.2, R = Math.min(1.1, .04 * vx);
   let s;   // 골라인 밖 방향 깊이
   if (tau < tl) s = -d0 + vx * tau;
   else if (tau < tl + td) { const u = (tau - tl) / td; s = D * (1 - (1 - u) * (1 - u)); }
   else if (tau < tl + td + .7) { const u = (tau - tl - td) / .7; s = D - R * (1 - (1 - u) * (1 - u)); }
   else s = D - R;
   const ty = Math.max(-3.2, Math.min(3.2, g.p[1] - 34 + vy * Math.min(tau, tl + td) * .5));
   return [line + dir * s, 34 + ty];
  }
  function celeb(g, ev) {   // 세리머니 목표 위치 계산(골 이벤트마다 한 번)
   if (ev._cel) return ev._cel;
   const f = S.frames[g.j], team = g.side === 0 ? 1 : 0;   // 오른쪽 골대에 넣었다면 득점은 0팀
   const scoring = g.side === 1 ? 0 : 1;
   const idx = peopleMeta.findIndex(p => p.id === ev.id);
   let sc = idx >= 0 && !ev.own ? idx : -1;
   if (sc < 0 || (sc < 11 ? 0 : 1) !== scoring) sc = -1;
   const rnd = (n => { let h = Math.round(ev.t * 1000) + n * 7919; h = (h ^ h >>> 13) * 1274126177; return ((h ^ h >>> 16) >>> 0) / 4294967296; });
   const pat = Math.floor(rnd(1) * 4), gx = g.side ? 105 : 0, up = g.p[1] < 34 ? 0 : 68;
   const sp = sc >= 0 ? [f[5 + sc * 2], f[6 + sc * 2]] : [g.p[0], g.p[1]];
   let T;   // 득점자 목표
   if (pat === 0) T = [gx + (g.side ? -1.2 : 1.2), up ? 66.8 : 1.2];                       // 코너 플래그
   else if (pat === 1) T = [gx + (g.side ? -22 : 22) + (rnd(2) - .5) * 8, up ? 67 : 1];     // 터치라인
   else if (pat === 2) T = [52.5 + (g.side ? 1 : -1) * (14 + rnd(3) * 16), 34 + (rnd(4) - .5) * 30];   // 필드 어딘가
   else T = [gx + (g.side ? -14 : 14), 34 + (up ? 1 : -1) * (6 + rnd(5) * 8)];                // 박스 앞
   const mates = [];
   for (let i = scoring * 11; i < scoring * 11 + 11; i++) if (i !== sc && i % 11 !== 0) {
    const a = rnd(10 + i) * 6.283, r = 1.6 + rnd(30 + i) * 2.6;
    mates.push({ i, T: [T[0] + Math.cos(a) * r, T[1] + Math.sin(a) * r], full: Math.hypot(f[5 + i * 2] - T[0], f[6 + i * 2] - T[1]) < 45 });
   }
   return ev._cel = { sc, sp, T, mates, f, dur: 11 };
  }
  function goalOverlay(playT) {   // 현재 시각이 골 직후라면 {ball, over:Map(i->[x,y,w])}
   let cur = null;
   for (let k = S.ev.length - 1; k >= 0; k--) { const e = S.ev[k]; if (e.type === 'goal' && e.t <= playT + .2) { cur = e; break; } }
   const g = cur ? goalInfo(cur.t) : null, tauG = g ? playT - g.t : -1;
   if (!g || tauG < 0 || tauG > 14) {
    const ix = Math.max(0, Math.min(S.frames.length - 1, Math.floor((playT - S.t0) * 20))), o = outInfo(ix);
    if (o && playT - o.t >= 0 && playT - o.t < 3.5) return { ball: outBall(o, playT - o.t), over: new Map() };
    return null;
   }
   const tau = tauG;
   const out = { ball: tau < 4.5 ? netBall(g, tau) : null, over: new Map() };
   const c = celeb(g, cur), fade = Math.max(0, Math.min(1, (c.dur - tau) / 3)), w = fade;
   const mv = (i, T, v, full) => {
    const x0 = c.f[5 + i * 2], y0 = c.f[6 + i * 2], dx = T[0] - x0, dy = T[1] - y0, d = Math.hypot(dx, dy) || 1;
    const k = Math.min(d, v * Math.max(0, tau - .4)) * (full ? 1 : .6) / d;
    out.over.set(i, [x0 + dx * k, y0 + dy * k, w]);
   };
   if (tau > .4 && w > 0) {
    if (c.sc >= 0) mv(c.sc, c.T, 7.5, true);
    for (const m of c.mates) mv(m.i, m.T, 6.2 + (m.i % 3) * .5, m.full);
   }
   return out;
  }
  function renderGoals() {
   const cs = [[], []];
   for (const e of S.ev) if (e.type === 'goal' && e.t <= S.playT + .01) {
    const tm = Math.floor(e.minute ?? 0) + '′';
    cs[e.team].push('⚽ ' + (e.own ? '자책 ' : '') + nameOf(e.id) + ' ' + tm + (e.assist ? ' (도움 ' + nameOf(e.assist) + ')' : ''));
   }
   [0, 1].forEach(t => { const h = cs[t].join('<br>'); const n = $('.m2d-goals.g' + t); if (n && n._h !== h) { n._h = h; n.innerHTML = h; } });
  }
  function render() {
   const CW = cv.width, CH = cv.height, c = cx;
   if (S.mode === 'text') return;
   const W = Math.min(CW, CH * WX / WY), H = W * WY / WX;
   c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#0c1520'; c.fillRect(0, 0, CW, CH);
   c.setTransform(1, 0, 0, 1, (CW - W) / 2, (CH - H) / 2);
   drawPitch(c, W, H);
   const sx = W / WX, sy = H / WY;
   if (!S.frames.length) return;
   const idx = Math.max(0, Math.min(S.frames.length - 1, Math.floor((S.playT - S.t0) * 20)));
   const a = S.frames[idx], b = S.frames[Math.min(S.frames.length - 1, idx + 1)];
   const w = b[0] > a[0] ? Math.max(0, Math.min(1, (S.playT - a[0]) / (b[0] - a[0]))) : 0;
   const L = (i) => a[i] + (b[i] - a[i]) * w;
   const go = goalOverlay(S.playT);
   for (let i = 0; i < NP; i++) {
    if (peopleMeta[i].off && S.playT >= peopleMeta[i].offT) continue;
    let ex = L(5 + i * 2), ey = L(6 + i * 2); const ov = go?.over.get(i);
    if (ov) { ex = ex * (1 - ov[2]) + ov[0] * ov[2]; ey = ey * (1 - ov[2]) + ov[1] * ov[2]; }
    const px = (ex + MX) * sx, py = (ey + MY) * sy, t = i < 11 ? 0 : 1, hero = peopleMeta[i].hero, gk = i % 11 === 0;
    const k = gk ? gkKit[t] : kit[t], r = (hero ? 7.6 : 6.4) * (H / 400 + .6);
    c.beginPath(); c.arc(px, py, r, 0, 7); c.fillStyle = k[0]; c.fill();
    c.lineWidth = Math.max(1.6, r * .26); c.strokeStyle = k[1]; c.stroke();
    if (hero) { c.beginPath(); c.arc(px, py, r + c.lineWidth * .9, 0, 7); c.lineWidth = 2; c.strokeStyle = '#ffd24a'; c.stroke(); }
    c.fillStyle = lum(k[0]) > .6 ? '#111' : '#fff'; c.font = 'bold ' + Math.max(7, r * .92) + 'px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(peopleMeta[i].pos, px, py + .5);
    c.textBaseline = 'alphabetic'; c.fillStyle = '#fff'; c.font = Math.max(9, H / 42) + 'px sans-serif';
    c.fillText(peopleMeta[i].call.slice(0, 7), px, py - r - 3);
   }
   const bx = go?.ball ? go.ball[0] : L(1), by = go?.ball ? go.ball[1] : L(2);
   c.beginPath(); c.arc((bx + MX) * sx, (by + MY) * sy, 3.5 * (H / 400 + .6), 0, 7); c.fillStyle = '#fff'; c.fill(); c.strokeStyle = '#222'; c.lineWidth = 1; c.stroke();
   // 현재 점수·시간
   const sc = [Math.round(a[49]), Math.round(a[50])];
   $('.m2d-score').textContent = sc.join(' : ');
   $('.m2d-time').textContent = fmt(Math.min(90, minuteAt(S.playT)));
   renderGoals();
   $$('.m2d-p').forEach(n => n.classList.toggle('ball', peopleMeta[a[4]]?.id === n.dataset.id));
  }

  function tick(now) {
   const dt = Math.min(0.2, (now - S.lastNow) / 1000); S.lastNow = now;
   if (!el.isConnected) return;
   const H = head();
   S.buffering = false;
   const capHold = false; // 자막은 재생을 멈추지 않음
   const capEl = $('.m2d-cap'); if (capEl) capEl.classList.toggle('hidden', performance.now() > (S.capHide || 0) || S.analysis || S.mode === 'text');
   if (!S.paused && !S.analysis && !S.final && !capHold) {
    if (S.playT < H - 0.2 || S.summary) {
     if (S.mode === 'text') S.playT = Math.min(Math.max(S.playT, H - 0.1), S.playT + dt * 600);
     else S.playT = Math.min(H, S.playT + dt * BASE * S.speed);
     skipLogic();
    } else if (!S.summary) S.buffering = true;
    if (S.summary && S.playT >= H - 0.3 && !S.final) finish();
   }
   $('.m2d-buf').classList.toggle('hidden', !S.buffering || S.paused);
   if (S.frames.length) { sendPlay(); pushComm(); render(); }
   requestAnimationFrame(tick);
  }
  requestAnimationFrame(t => { S.lastNow = t; tick(t); });

  // ---- 조작 ----
  function sync() {
   $$('[data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === S.mode));
   $$('[data-speed]').forEach(b => b.classList.toggle('on', +b.dataset.speed === S.speed));
   $('[data-pause]').textContent = S.paused ? '재개' : '일시정지';
   $('.m2d-instr').textContent = '지침 ' + INSTR.map(([k, l]) => l.replace(' 빈도', '') + (k === 'width' ? WSTEP[S.instr[k] - 1] : S.instr[k])).join(' · ');
   $('.m2d-canvas').classList.toggle('hidden', S.mode === 'text');
   $('.m2d-text').classList.toggle('hidden', S.mode !== 'text');
  }
  $$('[data-mode]').forEach(b => b.onclick = () => { S.mode = b.dataset.mode; sync(); sendPlay(); });
  $$('[data-speed]').forEach(b => b.onclick = () => { S.speed = +b.dataset.speed; sync(); });
  $('[data-pause]').onclick = () => { S.paused = !S.paused; sync(); };
  $('[data-end]').onclick = () => { S.mode = 'text'; sync(); sendPlay(); };
  $('[data-an]').onclick = () => openAnalysis();
  sync();

  // ---- 분석 ----
  const TABS = [['stats', '경기 스탯'], ['players', '선수별 스탯'], ['net', '패스 네트워크'], ['avg', '평균 위치'], ['heat', '히트맵'], ['routes', '패스 경로'], ['shots', '슈팅맵']];
  function inPeriod(t) {
   const h2 = S.h2t ?? 1e9, now = S.playT;
   if (S.fper === 'h1') return t < h2; if (S.fper === 'h2') return t >= h2;
   if (S.fper === 'l15') return minuteAt(t) >= minuteAt(now) - 15;
   return true;
  }
  function openAnalysis() { S.analysis = true; sendPlay(); const a = $('.m2d-an'); a.classList.remove('hidden'); drawAnalysis(); }
  function closeAnalysis() { S.analysis = false; $('.m2d-an').classList.add('hidden'); if (S.final) $('.m2d-final').classList.remove('hidden'); sendPlay(); }
  function pitchSvg(inner) {
   return `<svg viewBox="0 0 105 68" class="m2d-psvg"><rect width="105" height="68" fill="#2d7a47"/><g fill="none" stroke="rgba(255,255,255,.7)" stroke-width=".4"><rect x=".3" y=".3" width="104.4" height="67.4"/><path d="M52.5 0V68"/><circle cx="52.5" cy="34" r="9.15"/><rect x=".3" y="13.8" width="16.5" height="40.3"/><rect x="88.2" y="13.8" width="16.5" height="40.3"/></g>${inner}</svg>`;
  }
  const flip = (x, y, t) => t ? [105 - x, 68 - y] : [x, y];
  function avgPos(t, filt) {
   const sum = {}; const upto = S.playT;
   for (let i = 0; i < S.frames.length; i += 10) {
    const f = S.frames[i]; if (f[0] > upto) break; if (!filt(f[0])) continue;
    for (let p = 0; p < NP; p++) { if (peopleMeta[p].team !== t) continue; const s = sum[p] ??= [0, 0, 0]; s[0] += f[5 + p * 2]; s[1] += f[6 + p * 2]; s[2]++; }
   }
   return Object.entries(sum).map(([p, s]) => ({ p: +p, x: s[0] / s[2], y: s[1] / s[2] }));
  }
  // 분석 화면은 지금 재생 시각 기준의 누적 기록을 보여 준다(계산이 앞서 있어도 시각이 맞도록 스냅샷을 고른다)
  function snapNow() {
   let r = S.snaps[0], occ = null;
   for (const sn of S.snaps) { if (sn.t > S.playT + 0.05) break; r = sn; if (sn.occ) occ = sn.occ; }
   if (!r) return { stats: {}, teams: [{}, {}], occ: [] };
   // 나간 선수의 기록은 확정값, 뛰고 있는 선수는 이 시각의 누적값
   return { ...r, occ: (occ ?? []).map(o => o.to == null ? { ...o, cur: true, stats: r.stats[o.slot] } : o) };
  }
  function drawAnalysis() {
   const a = $('.m2d-an'), T = S.fteam;
   const tabs = TABS.map(([k, l]) => `<button class="${S.tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('');
   const teamSel = [0, 1].map(i => `<button class="${T === i ? 'on' : ''}" data-ft="${i}">${esc(team(i).name)}</button>`).join('');
   const perSel = [['all', '전체'], ['h1', '전반'], ['h2', '후반'], ['l15', '최근 15분']].map(([k, l]) => `<button class="${S.fper === k ? 'on' : ''}" data-fp="${k}">${l}</button>`).join('');
   const pls = peopleMeta.filter(p => p.team === T);
   const plSel = ['routes', 'shots', 'heat'].includes(S.tab) ? `<select data-fpl><option value="all">전체 선수</option>${pls.map(p => `<option value="${p.id}" ${S.fplayer === p.id ? 'selected' : ''}>${esc(p.call)}</option>`).join('')}</select>` : '';
   let body = '';
   const lg = S.log.filter(l => inPeriod(l.t) && l.t <= S.playT && teamOf(l.id ?? l.from) === T);
   if (S.tab === 'stats') {
    const sn = snapNow(), sum = k => [0, 1].map(t => sn.teams[t]?.[k] ?? 0);
    const rows = [['슈팅', 'shots'], ['유효슈팅', 'shotsOn'], ['패스', 'passes'], ['패스 성공', 'passesOk'], ['드리블 시도','dribbles'], ['드리블 성공','dribbleSuccess'], ['드리블 실패','dribbleFailed'], ['돌파 중 피파울','dribbleFouled'], ['태클 성공', 'tackles'], ['태클 실패','tackleFails'], ['파울', 'fouls'], ['골', 'goals']].map(([l, k]) => { const v = sum(k), tot = Math.max(1, v[0] + v[1]); return `<div class="m2d-row"><b>${v[0]}</b><div class="m2d-bar"><i style="width:${100 * v[0] / tot}%"></i></div><span>${l}</span><div class="m2d-bar r"><i style="width:${100 * v[1] / tot}%"></i></div><b>${v[1]}</b></div>`; }).join('');
    body = `<div class="m2d-stats">${rows}</div>`;
   } else if (S.tab === 'players') {
    const sn = snapNow(), occ = sn.occ.filter(o => o.side === T).sort((x, y) => x.idx - y.idx || x.from - y.from);
    const row = o => { const s = o.stats ?? {}, cur = !!o.cur, pm = peopleMeta.find(p => p.id === o.slot); const mm = cur ? '' : ` <small>${Math.round(o.from)}′–${Math.round(o.to)}′</small>`; const nm = cur && pm ? pm.call : o.call;
     return `<tr class="${o.person === 'hero' ? 'is-hero' : ''}${cur ? '' : ' gone'}"><td>${esc(nm)}${mm}</td><td>${s.goals ?? 0}</td><td>${s.assists ?? 0}</td><td>${s.shots ?? 0}</td><td>${s.shotsOn ?? 0}</td><td>${s.passes ?? 0}</td><td>${s.passes ? Math.round(100 * s.passesOk / s.passes) : '—'}</td><td>${s.keyPasses ?? 0}</td><td>${s.dribbleSuccess ?? 0}/${s.dribbles ?? 0}</td><td>${s.dribbleFailed ?? 0}</td><td>${s.dribbles ? Math.round(100*s.dribbleSuccess/s.dribbles)+'%' : '—'}</td><td>${s.tackles ?? 0}/${(s.tackles ?? 0)+(s.tackleFails ?? 0)}</td><td>${s.interceptions ?? 0}</td><td>${s.fouls ?? 0}</td><td>${Math.round(s.distance ?? 0)}</td></tr>`; };
    body = `<table class="m2d-tbl"><tr><th>선수</th><th>골</th><th>도움</th><th>슈팅</th><th>유효</th><th>패스</th><th>성공%</th><th>키패스</th><th>돌파 성공/시도</th><th>실패</th><th>성공률</th><th>태클 성공/시도</th><th>인터셉트</th><th>파울</th><th>이동(m)</th></tr>${occ.map(row).join('')}</table>`;
   } else if (S.tab === 'avg' || S.tab === 'net') {
    const pos = avgPos(T, inPeriod), by = {}; pos.forEach(o => by[o.p] = o);
    let lines = '';
    if (S.tab === 'net') {
     const cnt = {};
     lg.filter(l => l.k === 'pass' && l.ok).forEach(l => { const a = peopleMeta.find(p => p.id === l.from), b = peopleMeta.find(p => p.id === l.to); if (!a || !b || a === b) return; const key = [a.slot, b.slot].sort() + ''; cnt[key] = (cnt[key] ?? 0) + 1; });
     const idx = s => peopleMeta.findIndex(p => p.team === T && p.slot === +s);
     lines = Object.entries(cnt).filter(([, n]) => n >= 2).map(([k, n]) => { const [s1, s2] = k.split(','), o1 = by[idx(s1)], o2 = by[idx(s2)]; if (!o1 || !o2) return ''; const [x1, y1] = flip(o1.x, o1.y, T), [x2, y2] = flip(o2.x, o2.y, T); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#fff" stroke-opacity=".75" stroke-width="${Math.min(2.6, .25 + n * .12)}"/>`; }).join('');
    }
    const dots = pos.map(o => { const [x, y] = flip(o.x, o.y, T), pm = peopleMeta[o.p]; return `<circle cx="${x}" cy="${y}" r="2.3" fill="${pm.hero ? '#ffd24a' : T ? '#e24b4b' : '#3b82f6'}" stroke="#fff" stroke-width=".3"/><text x="${x}" y="${y - 3}" font-size="2.6" fill="#fff" text-anchor="middle">${esc(pm.call.slice(0, 6))}</text>`; }).join('');
    body = pitchSvg(lines + dots);
   } else if (S.tab === 'routes') {
    const only = S.fplayer;
    const ps = lg.filter(l => l.k === 'pass' && (only === 'all' || l.from === only) && l.tx != null);
    body = pitchSvg(ps.map(l => { const [x1, y1] = flip(l.fx, l.fy, T), [x2, y2] = flip(l.tx, l.ty, T); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${l.ok ? '#8fe3ff' : '#ff8a8a'}" stroke-width=".35" stroke-opacity=".8"/><circle cx="${x2}" cy="${y2}" r=".6" fill="${l.ok ? '#8fe3ff' : '#ff8a8a'}"/>`; }).join('')) + `<small>패스 ${ps.length}개 · 파랑 성공 / 빨강 실패</small>`;
   } else if (S.tab === 'shots') {
    const only = S.fplayer;
    const ss = lg.filter(l => l.k === 'shot' && (only === 'all' || l.id === only));
    const rr = xg => .35 + 3.65 * Math.pow(Math.max(.005, Math.min(1, xg)), .6);
    const mark = l => {
     const [x, y] = flip(l.x, l.y, T), r = rr(l.xg), res = l.res ?? (l.goal ? 'goal' : l.on ? 'save' : 'miss'), sw = Math.max(.18, Math.min(.4, r * .18)), st = `stroke="#fff" stroke-width="${sw}"`;
     const X = (rx) => `<path d="M${x - rx} ${y - rx}L${x + rx} ${y + rx}M${x - rx} ${y + rx}L${x + rx} ${y - rx}" stroke="#fff" stroke-width="${sw}" fill="none" stroke-linecap="round"/>`;
     if (res === 'goal') return `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" ${st}/>`;
     if (res === 'miss') return X(r * .75);
     if (res === 'block') return `<circle cx="${x}" cy="${y}" r="${r}" fill="none" ${st}/>` + X(r * .6);
     return `<circle cx="${x}" cy="${y}" r="${r}" fill="none" ${st}/><path d="M${x} ${y - r}A${r} ${r} 0 0 0 ${x} ${y + r}Z" fill="#fff"/>`;
    };
    body = pitchSvg(ss.map(mark).join('')) + `<small>슈팅 ${ss.length}개 · ● 골 · ✕ 빗나감 · ◐ 선방 · ⊗ 수비 블록 · 크기 = 기대득점(xG)</small>`;
   } else if (S.tab === 'heat') {
    const gx = 105, gy = 68, only = S.fplayer;   // 1m 격자에 위치를 쌓고 가우시안으로 번지게 한 뒤 색 곡선으로 칠한다(네모 입자 없음)
    let cell = new Float32Array(gx * gy);
    for (let i = 0; i < S.frames.length; i += 4) {
     const f = S.frames[i]; if (f[0] > S.playT) break; if (!inPeriod(f[0])) continue;
     for (let p = 0; p < NP; p++) { const pm = peopleMeta[p]; if (pm.team !== T || (only !== 'all' && pm.id !== only)) continue; if (pm.off && f[0] >= pm.offT) continue;
      const [x, y] = flip(f[5 + p * 2], f[6 + p * 2], T), cx = Math.min(gx - 1, Math.max(0, Math.floor(x))), cy = Math.min(gy - 1, Math.max(0, Math.floor(y))); cell[cy * gx + cx]++; }
    }
    const sg = only === 'all' ? 3.6 : 3.2, R = Math.ceil(sg * 3), kr = []; for (let k = -R; k <= R; k++) kr.push(Math.exp(-k * k / (2 * sg * sg)));
    const blur = (src, w, h, horiz) => { const o = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let k = -R; k <= R; k++) { const xx = horiz ? x + k : x, yy = horiz ? y : y + k; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; v += src[yy * w + xx] * kr[k + R]; } o[y * w + x] = v; } return o; };
    cell = blur(blur(cell, gx, gy, true), gx, gy, false);
    const srt = Float32Array.from(cell).sort(), mx = srt[Math.floor(srt.length * .985)] || srt[srt.length - 1] || 0;   // 골키퍼처럼 한곳에 오래 서 있는 선수 때문에 나머지가 옅어지지 않게 상위 1.5%는 포화 처리
    const stops = [[0, [20, 40, 220]], [.25, [0, 190, 255]], [.5, [60, 220, 90]], [.75, [255, 225, 40]], [1, [255, 45, 25]]];
    const ramp = v => { for (let k = 1; k < stops.length; k++) if (v <= stops[k][0]) { const [v0, c0] = stops[k - 1], [v1, c1] = stops[k], u = (v - v0) / (v1 - v0); return c0.map((c, i) => c + (c1[i] - c) * u); } return stops[4][1]; };
    const sm = document.createElement('canvas'); sm.width = gx; sm.height = gy;
    const sc = sm.getContext('2d'), im = sc.createImageData(gx, gy);
    for (let i = 0; i < gx * gy; i++) { const v = mx ? cell[i] / mx : 0, c = ramp(Math.min(1, v)), al = Math.min(.82, Math.max(0, (v - .04) * 1.5)); im.data[i * 4] = c[0]; im.data[i * 4 + 1] = c[1]; im.data[i * 4 + 2] = c[2]; im.data[i * 4 + 3] = Math.round(255 * al); }
    sc.putImageData(im, 0, 0);
    const big = document.createElement('canvas'); big.width = gx * 4; big.height = gy * 4;
    const bc = big.getContext('2d'); bc.imageSmoothingEnabled = true; bc.imageSmoothingQuality = 'high'; bc.drawImage(sm, 0, 0, big.width, big.height);
    body = pitchSvg(`<image href="${big.toDataURL()}" x="0" y="0" width="105" height="68" preserveAspectRatio="none"/>`) + `<small>${esc(team(T).name)} ${only === 'all' ? '팀' : esc(peopleMeta.find(p => p.id === only)?.call ?? '')} 히트맵 · 공격 방향 →</small>`;
   }
   const instr = instrHtml();
   a.innerHTML = `<div class="m2d-an-head"><span class="m2d-tabs">${tabs}</span><button class="m2d-x" data-close>닫기 ✕</button></div>
    <div class="m2d-an-filter">${teamSel}<span>${perSel}</span>${plSel}<small>${fmt(minuteAt(S.playT))} 까지</small></div>
    <div class="m2d-an-body">${body}</div>
    <div class="m2d-an-instr"><h5>주인공 지침 <small>(역할이 기본 성향을 정하고 지침은 그 위에 더해짐 · 닫으면 경기 재개 · 계산이 앞서 있어 몇 초 뒤부터 반영)</small></h5><div>${instr}</div></div>`;
   a.querySelector('[data-close]').onclick = closeAnalysis;
   a.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; if (S.tab === 'heat' && !S.heatInit) { S.heatInit = true; const h = peopleMeta.find(p => p.hero && !p.off); if (h) { S.fteam = h.team; S.fplayer = h.id; } } drawAnalysis(); });
   a.querySelectorAll('[data-ft]').forEach(b => b.onclick = () => { S.fteam = +b.dataset.ft; S.fplayer = 'all'; drawAnalysis(); });
   a.querySelectorAll('[data-fp]').forEach(b => b.onclick = () => { S.fper = b.dataset.fp; drawAnalysis(); });
   const sel = a.querySelector('[data-fpl]'); if (sel) sel.onchange = () => { S.fplayer = sel.value; drawAnalysis(); };
   bindInstr(a);
  }

  // ---- 종료 ----
  function finish() {
   S.final = true;
   const sm = S.summary, f = $('.m2d-final'); f.classList.remove('hidden');
   const t = sm.teams, hero = { call: peopleMeta.find(p => p.hero)?.call ?? payload.teams[0].players[heroSlot].callName }, hs = (sm.occupants.find(o => o.person === 'hero') ?? {}).stats ?? {};
   f.innerHTML = `<h2>경기 종료</h2><div class="m2d-fs">${esc(team(0).name)} <b>${sm.score[0]} : ${sm.score[1]}</b> ${esc(team(1).name)}</div>
    <div class="m2d-fgrid"><div><h4>팀 기록</h4><p>슈팅 ${t[0].shots} : ${t[1].shots}</p><p>유효슈팅 ${t[0].shotsOn} : ${t[1].shotsOn}</p><p>패스 ${t[0].passes} : ${t[1].passes}</p><p>드리블 성공 ${t[0].dribbleSuccess} : ${t[1].dribbleSuccess}</p><p>점유 ${Math.round(100 * t[0].poss / Math.max(1, t[0].poss + t[1].poss))}% : ${Math.round(100 * t[1].poss / Math.max(1, t[0].poss + t[1].poss))}%</p></div>
    <div><h4>${esc(hero.call)}</h4><p>골 ${hs.goals ?? 0} · 도움 ${hs.assists ?? 0}</p><p>슈팅 ${hs.shots ?? 0} (유효 ${hs.shotsOn ?? 0})</p><p>패스 ${hs.passesOk ?? 0}/${hs.passes ?? 0} · 키패스 ${hs.keyPasses ?? 0}</p><p>드리블 ${hs.dribbleSuccess ?? 0}/${hs.dribbles ?? 0} · 실패 ${hs.dribbleFailed ?? 0} · 피파울 ${hs.dribbleFouled ?? 0}</p><p>태클 ${hs.tackles ?? 0} · 이동 ${Math.round((hs.distance ?? 0) / 100) / 10}km</p></div></div>
    <button data-an2>경기 분석</button> <button data-next>다음으로</button>`;
   f.querySelector('[data-next]').onclick = () => { const out = { score: sm.score, stats: sm.stats, occupants: sm.occupants.map(o => ({ side: o.side, idx: o.idx, person: o.person, from: o.from, to: o.to, stats: o.stats })), teams: sm.teams, timeline: sm.timeline.filter(e => e.type === 'goal') }; cleanup(); resolve(out); };
   f.querySelector('[data-an2]').onclick = () => { f.classList.add('hidden'); openAnalysis(); };
  }
  function cleanup() { worker.terminate(); el.remove(); removeEventListener('resize', resize); }
 });

 // 화면 확대·회전 비율 변화 막기
 for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
 document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });
 try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch (e) {}
})();
