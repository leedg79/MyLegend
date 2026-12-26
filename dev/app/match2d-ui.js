/* 주인공 출전 경기 2D 화면: 워커가 계산한 프레임을 재생한다. window.legendMatch2D(payload) → 결과 data */
(() => {
 const BASE = 3.35;               // 1배속 = 실제 1초에 경기 3.35초(90분 ≈ 27분), 2배속 6.7초, 4배속 13.4초
 const POS = { '433': ['GK', 'LB', 'LCB', 'RCB', 'RB', 'DM', 'LCM', 'RCM', 'LW', 'ST', 'RW'], '4231': ['GK', 'LB', 'LCB', 'RCB', 'RB', 'LDM', 'RDM', 'LW', 'AM', 'RW', 'ST'], '442': ['GK', 'LB', 'LCB', 'RCB', 'RB', 'LM', 'LCM', 'RCM', 'RM', 'LST', 'RST'] };
 const POS2 = { LCB: 'CB', RCB: 'CB', LDM: 'DM', RDM: 'DM', LCM: 'CM', RCM: 'CM', LST: 'ST', RST: 'ST' };
 const KITS = [['#f2d02e', '#2a5bd7'], ['#d93a3a', '#ffffff'], ['#2a5bd7', '#ffffff'], ['#ffffff', '#1f3a8a'], ['#2e9e59', '#ffffff'], ['#7b4fb8', '#ffffff'], ['#f08a24', '#222222'], ['#16a5b8', '#ffffff'], ['#2b2b2b', '#d93a3a'], ['#ec6fa5', '#ffffff']];
 const FR = 52, NP = 22;
 const MODES = [['text', '중계만'], ['vimp', '매우 중요'], ['main', '주요'], ['all', '전체']];
 const INSTR = [['shot', '슈팅 빈도'], ['dribble', '드리블 빈도'], ['passRisk', '위험한 패스'], ['cross', '크로스 빈도'], ['tackle', '태클'], ['press', '압박']];
 const STEP = ['매우 낮음', '낮음', '기본', '높음', '매우 높음'];
 const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
 const fmt = m => Math.floor(m) + '′';

 window.legendMatch2D = payload => new Promise((resolve, reject) => {
  const worker = new Worker('app/match2d/worker.mjs?v=m2d4', { type: 'module' });
  const S = {
   frames: [], t0: null, playT: 0, speed: 1, mode: 'all', paused: false, ended: false, summary: null,
   people: [], ev: [], log: [], snaps: [], emitted: 0, h2t: null, instr: { shot: 3, dribble: 3, passRisk: 3, cross: 3, tackle: 3, press: 3 },
   lines: [], analysis: false, tab: 'stats', fteam: 0, fper: 'all', fplayer: 'all', buffering: true, lastNow: performance.now(),
  };
  const heroSlot = payload.hero_slot;
  const el = document.createElement('section');
  el.className = 'm2d';
  el.innerHTML = `
   <div class="m2d-rotate">화면을 가로로 돌려주세요</div>
   <header class="m2d-top"><span class="m2d-tn" data-t="0"></span><b class="m2d-score">0 : 0</b><span class="m2d-tn" data-t="1"></span>
    <span class="m2d-time">0′</span><span class="m2d-state"></span>
    <button data-an>분석</button></header>
   <aside class="m2d-side" data-side="0"></aside>
   <main class="m2d-mid"><canvas class="m2d-canvas"></canvas><div class="m2d-text hidden"></div><div class="m2d-buf hidden">계산 중…</div><div class="m2d-cap hidden"></div></main>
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
   <div class="m2d-final hidden"></div>`;
  document.body.append(el);
  const $ = s => el.querySelector(s), $$ = s => [...el.querySelectorAll(s)];
  const team = i => payload.teams[i];
  $$('.m2d-tn').forEach(n => n.textContent = team(+n.dataset.t).name);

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
   const a = { 433: ['GK', 'LB', 'CB', 'CB', 'RB', 'DM', 'CM', 'CM', 'LW', 'ST', 'RW'], 4231: ['GK', 'LB', 'CB', 'CB', 'RB', 'DM', 'DM', 'LW', 'AM', 'RW', 'ST'], 442: ['GK', 'LB', 'CB', 'CB', 'RB', 'LM', 'CM', 'CM', 'RM', 'ST', 'ST'] }[f] ?? [];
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
   if (d.type === 'ready') { S.presets = d.presets; renderSides(); }
   else if (d.type === 'chunk') {
    for (let i = 0; i < d.n; i++) S.frames.push(d.data.subarray(i * FR, (i + 1) * FR));
    if (S.t0 == null && S.frames.length) S.t0 = S.frames[0][0];
    S.ev.push(...d.ev); S.log.push(...d.log); S.snaps.push(...d.snaps);
    if (S.h2t == null) { const f = S.frames.find(f => f[51] === 2); if (f) S.h2t = f[0]; }
   } else if (d.type === 'end') { S.summary = d.summary; }
  };
  worker.postMessage({ cmd: 'start', cfg });

  // ---- 재생 ----
  const minuteAt = t => S.h2t != null && t >= S.h2t ? 45 + (t - S.h2t) / 60 : t / 60;
  const level = e => e.type === 'goal' ? 4 : e.type === 'halftime' || e.type === 'fulltime' ? 4 : e.type === 'shot' ? (e.onTarget ? 3 : 2) : e.type === 'card' || e.type === 'injury' || e.type === 'save' ? 3 : e.type === 'restart' ? ({ kickoff: 2, corner: 2, freeKick: 2, penalty: 3 }[e.kind] || 1) : e.type === 'foul' || e.type === 'sub' || e.type === 'tactic' ? 2 : 1;
  const thr = () => ({ text: 4, vimp: 3, main: 2, all: 0 }[S.mode]);
  const head = () => S.frames.length ? S.frames[S.frames.length - 1][0] : 0;
  const leadFor = () => (S.mode === 'all' ? 20 : 1e9);
  function sendPlay() { worker.postMessage({ cmd: 'play', t: S.playT, lead: S.analysis ? 20 : leadFor() }); }

  function comm(e) {
   const tm = team(e.team ?? teamOf(e.id)).name;
   if (e.type === 'goal') return ['⚽ 골! ' + (e.own ? '자책골 ' : '') + nameOf(e.id) + ' (' + tm + ')' + (e.assist ? ' · 도움 ' + nameOf(e.assist) : '') + '  ' + e.score.join(' : '), 'goal'];
   if (e.type === 'shot') return [nameOf(e.id) + '의 슈팅' + (e.onTarget ? ' — 유효슈팅' : ' — 빗나감'), e.onTarget ? 'on' : ''];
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
   const tm = team(e.team ?? teamOf(e.id)).name;
   if (e.type === 'goal') return ['골!', (e.own ? '자책골 ' : '') + nameOf(e.id) + ' (' + tm + ')' + (e.assist ? ' · 도움 ' + nameOf(e.assist) : '') + '  ' + e.score.join(' : '), 4, 1800];
   if (e.type === 'shot') return e.onTarget ? ['유효슈팅', nameOf(e.id) + ' · ' + tm, 3, 900] : ['슈팅', nameOf(e.id) + ' · ' + tm, 2, 700];
   if (e.type === 'save') return ['선방!', nameOf(e.id) + ' · ' + tm, 3, 900];
   if (e.type === 'card') return [e.kind === 'red' ? '퇴장' : '경고', e.call + ' · ' + tm, 3, 1100];
   if (e.type === 'injury') return ['부상', e.call + ' · ' + tm, 2, 900];
   if (e.type === 'halftime') return ['전반 종료', e.score.join(' : '), 3, 1600];
   if (e.type === 'fulltime') return ['경기 종료', e.score.join(' : '), 4, 1600];
   if (e.type === 'restart') {
    const k = e.kind, who = tm + ' · ' + nameOf(e.id);
    return k === 'kickoff' ? ['킥오프', tm, 2, 700] : k === 'penalty' ? ['페널티킥', who, 3, 1000] : k === 'corner' ? ['코너킥', who, 2, 700] : k === 'freeKick' ? ['프리킥', who, 2, 700] : k === 'goalKick' ? ['골킥', who, 1, 600] : ['스로인', who, 1, 600];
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
   // 다음 해당 장면까지 멀면 장면 12초 전으로 건너뛴다
   const nxt = S.ev.find(e => e.t > S.playT + 0.5 && level(e) >= th);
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
  function drawPitch(c, W, H) {
   c.fillStyle = '#2d7a47'; c.fillRect(0, 0, W, H);
   const sx = W / 105, sy = H / 68;
   for (let i = 0; i < 10; i++) { c.fillStyle = i % 2 ? '#2a7443' : '#2f804b'; c.fillRect(i * 10.5 * sx, 0, 10.5 * sx, H); }
   c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 1.5;
   c.strokeRect(1, 1, W - 2, H - 2); c.beginPath(); c.moveTo(W / 2, 0); c.lineTo(W / 2, H); c.stroke();
   c.beginPath(); c.arc(W / 2, H / 2, 9.15 * sy, 0, 7); c.stroke();
   for (const x of [0, 105]) { const d = x ? -1 : 1; c.strokeRect(x ? W - 16.5 * sx : 0, (34 - 20.16) * sy, 16.5 * sx, 40.32 * sy); c.strokeRect(x ? W - 5.5 * sx : 0, (34 - 9.16) * sy, 5.5 * sx, 18.32 * sy); }
  }
  function render() {
   const CW = cv.width, CH = cv.height, c = cx;
   if (S.mode === 'text') return;
   const W = Math.min(CW, CH * 105 / 68), H = W * 68 / 105;
   c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#0c1520'; c.fillRect(0, 0, CW, CH);
   c.setTransform(1, 0, 0, 1, (CW - W) / 2, (CH - H) / 2);
   drawPitch(c, W, H);
   const sx = W / 105, sy = H / 68;
   if (!S.frames.length) return;
   const idx = Math.max(0, Math.min(S.frames.length - 1, Math.floor((S.playT - S.t0) * 20)));
   const a = S.frames[idx], b = S.frames[Math.min(S.frames.length - 1, idx + 1)];
   const w = b[0] > a[0] ? Math.max(0, Math.min(1, (S.playT - a[0]) / (b[0] - a[0]))) : 0;
   const L = (i) => a[i] + (b[i] - a[i]) * w;
   for (let i = 0; i < NP; i++) {
    if (peopleMeta[i].off && S.playT >= peopleMeta[i].offT) continue;
    const px = L(5 + i * 2) * sx, py = L(6 + i * 2) * sy, t = i < 11 ? 0 : 1, hero = peopleMeta[i].hero, gk = i % 11 === 0;
    const k = gk ? gkKit[t] : kit[t], r = (hero ? 7.6 : 6.4) * (H / 400 + .6);
    c.beginPath(); c.arc(px, py, r, 0, 7); c.fillStyle = k[0]; c.fill();
    c.lineWidth = Math.max(1.6, r * .26); c.strokeStyle = k[1]; c.stroke();
    if (hero) { c.beginPath(); c.arc(px, py, r + c.lineWidth * .9, 0, 7); c.lineWidth = 2; c.strokeStyle = '#ffd24a'; c.stroke(); }
    c.fillStyle = lum(k[0]) > .6 ? '#111' : '#fff'; c.font = 'bold ' + Math.max(7, r * .92) + 'px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(peopleMeta[i].pos, px, py + .5);
    c.textBaseline = 'alphabetic'; c.fillStyle = '#fff'; c.font = Math.max(9, H / 42) + 'px sans-serif';
    c.fillText(peopleMeta[i].call.slice(0, 7), px, py - r - 3);
   }
   c.beginPath(); c.arc(L(1) * sx, L(2) * sy, 3.5 * (H / 400 + .6), 0, 7); c.fillStyle = '#fff'; c.fill(); c.strokeStyle = '#222'; c.lineWidth = 1; c.stroke();
   // 현재 점수·시간
   const sc = [Math.round(a[49]), Math.round(a[50])];
   $('.m2d-score').textContent = sc.join(' : ');
   $('.m2d-time').textContent = fmt(Math.min(90, minuteAt(S.playT)));
   $$('.m2d-p').forEach(n => n.classList.toggle('ball', peopleMeta[a[4]]?.id === n.dataset.id));
  }

  function tick(now) {
   const dt = Math.min(0.2, (now - S.lastNow) / 1000); S.lastNow = now;
   if (!el.isConnected) return;
   const H = head();
   S.buffering = false;
   const capHold = performance.now() < (S.capUntil || 0);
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
   $('.m2d-instr').textContent = '지침 ' + INSTR.map(([k, l]) => l.replace(' 빈도', '') + S.instr[k]).join(' · ');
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
  const TABS = [['stats', '경기 스탯'], ['players', '선수별 스탯'], ['net', '패스 네트워크'], ['avg', '평균 위치'], ['routes', '패스 경로'], ['shots', '슈팅맵']];
  function inPeriod(t) {
   const h2 = S.h2t ?? 1e9, now = S.playT;
   if (S.fper === 'h1') return t < h2; if (S.fper === 'h2') return t >= h2;
   if (S.fper === 'l15') return minuteAt(t) >= minuteAt(now) - 15;
   return true;
  }
  function openAnalysis() { S.analysis = true; sendPlay(); const a = $('.m2d-an'); a.classList.remove('hidden'); drawAnalysis(); }
  function closeAnalysis() { S.analysis = false; $('.m2d-an').classList.add('hidden'); sendPlay(); }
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
   const plSel = ['routes', 'shots'].includes(S.tab) ? `<select data-fpl><option value="all">전체 선수</option>${pls.map(p => `<option value="${p.id}" ${S.fplayer === p.id ? 'selected' : ''}>${esc(p.call)}</option>`).join('')}</select>` : '';
   let body = '';
   const lg = S.log.filter(l => inPeriod(l.t) && l.t <= S.playT && teamOf(l.id ?? l.from) === T);
   if (S.tab === 'stats') {
    const sn = snapNow(), sum = k => [0, 1].map(t => sn.teams[t]?.[k] ?? 0);
    const rows = [['슈팅', 'shots'], ['유효슈팅', 'shotsOn'], ['패스', 'passes'], ['패스 성공', 'passesOk'], ['태클', 'tackles'], ['파울', 'fouls'], ['골', 'goals']].map(([l, k]) => { const v = sum(k), tot = Math.max(1, v[0] + v[1]); return `<div class="m2d-row"><b>${v[0]}</b><div class="m2d-bar"><i style="width:${100 * v[0] / tot}%"></i></div><span>${l}</span><div class="m2d-bar r"><i style="width:${100 * v[1] / tot}%"></i></div><b>${v[1]}</b></div>`; }).join('');
    body = `<div class="m2d-stats">${rows}</div>`;
   } else if (S.tab === 'players') {
    const sn = snapNow(), occ = sn.occ.filter(o => o.side === T).sort((x, y) => x.idx - y.idx || x.from - y.from);
    const row = o => { const s = o.stats ?? {}, cur = !!o.cur, pm = peopleMeta.find(p => p.id === o.slot); const mm = cur ? '' : ` <small>${Math.round(o.from)}′–${Math.round(o.to)}′</small>`; const nm = cur && pm ? pm.call : o.call;
     return `<tr class="${o.person === 'hero' ? 'is-hero' : ''}${cur ? '' : ' gone'}"><td>${esc(nm)}${mm}</td><td>${s.goals ?? 0}</td><td>${s.assists ?? 0}</td><td>${s.shots ?? 0}</td><td>${s.shotsOn ?? 0}</td><td>${s.passes ?? 0}</td><td>${s.passes ? Math.round(100 * s.passesOk / s.passes) : '—'}</td><td>${s.keyPasses ?? 0}</td><td>${s.tackles ?? 0}</td><td>${s.interceptions ?? 0}</td><td>${s.fouls ?? 0}</td><td>${Math.round(s.distance ?? 0)}</td></tr>`; };
    body = `<table class="m2d-tbl"><tr><th>선수</th><th>골</th><th>도움</th><th>슈팅</th><th>유효</th><th>패스</th><th>성공%</th><th>키패스</th><th>태클</th><th>인터셉트</th><th>파울</th><th>이동(m)</th></tr>${occ.map(row).join('')}</table>`;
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
    body = pitchSvg(ss.map(l => { const [x, y] = flip(l.x, l.y, T); return `<circle cx="${x}" cy="${y}" r="${1 + 3 * l.xg}" fill="${l.goal ? '#ffd24a' : l.on ? '#8fe3ff' : 'none'}" stroke="${l.goal ? '#fff' : '#ddd'}" stroke-width=".35" fill-opacity=".85"/>`; }).join('')) + `<small>슈팅 ${ss.length}개 · 금색 골 / 하늘색 유효 / 빈 원 빗나감 · 원 크기 = 기대득점</small>`;
   }
   const instr = INSTR.map(([k, l]) => `<label>${l}<input type="range" min="1" max="5" step="1" value="${S.instr[k]}" data-ins="${k}"><b>${STEP[S.instr[k] - 1]}</b></label>`).join('');
   a.innerHTML = `<div class="m2d-an-head"><span class="m2d-tabs">${tabs}</span><button class="m2d-x" data-close>닫기 ✕</button></div>
    <div class="m2d-an-filter">${teamSel}<span>${perSel}</span>${plSel}<small>${fmt(minuteAt(S.playT))} 까지</small></div>
    <div class="m2d-an-body">${body}</div>
    <div class="m2d-an-instr"><h5>주인공 지침 <small>(3 = 역할 기본 · 닫으면 경기 재개 · 계산이 앞서 있어 몇 초 뒤부터 반영)</small></h5><div>${instr}</div></div>`;
   a.querySelector('[data-close]').onclick = closeAnalysis;
   a.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; drawAnalysis(); });
   a.querySelectorAll('[data-ft]').forEach(b => b.onclick = () => { S.fteam = +b.dataset.ft; S.fplayer = 'all'; drawAnalysis(); });
   a.querySelectorAll('[data-fp]').forEach(b => b.onclick = () => { S.fper = b.dataset.fp; drawAnalysis(); });
   const sel = a.querySelector('[data-fpl]'); if (sel) sel.onchange = () => { S.fplayer = sel.value; drawAnalysis(); };
   a.querySelectorAll('[data-ins]').forEach(r => r.oninput = () => { S.instr[r.dataset.ins] = +r.value; r.nextElementSibling.textContent = STEP[+r.value - 1]; worker.postMessage({ cmd: 'instr', instr: S.instr }); sync(); });
  }

  // ---- 종료 ----
  function finish() {
   S.final = true;
   const sm = S.summary, f = $('.m2d-final'); f.classList.remove('hidden');
   const t = sm.teams, hero = { call: peopleMeta.find(p => p.hero)?.call ?? payload.teams[0].players[heroSlot].callName }, hs = (sm.occupants.find(o => o.person === 'hero') ?? {}).stats ?? {};
   f.innerHTML = `<h2>경기 종료</h2><div class="m2d-fs">${esc(team(0).name)} <b>${sm.score[0]} : ${sm.score[1]}</b> ${esc(team(1).name)}</div>
    <div class="m2d-fgrid"><div><h4>팀 기록</h4><p>슈팅 ${t[0].shots} : ${t[1].shots}</p><p>유효슈팅 ${t[0].shotsOn} : ${t[1].shotsOn}</p><p>패스 ${t[0].passes} : ${t[1].passes}</p><p>점유 ${Math.round(100 * t[0].poss / Math.max(1, t[0].poss + t[1].poss))}% : ${Math.round(100 * t[1].poss / Math.max(1, t[0].poss + t[1].poss))}%</p></div>
    <div><h4>${esc(hero.call)}</h4><p>골 ${hs.goals ?? 0} · 도움 ${hs.assists ?? 0}</p><p>슈팅 ${hs.shots ?? 0} (유효 ${hs.shotsOn ?? 0})</p><p>패스 ${hs.passesOk ?? 0}/${hs.passes ?? 0} · 키패스 ${hs.keyPasses ?? 0}</p><p>태클 ${hs.tackles ?? 0} · 이동 ${Math.round((hs.distance ?? 0) / 100) / 10}km</p></div></div>
    <button data-an2>경기 분석</button> <button data-next>다음으로</button>`;
   f.querySelector('[data-next]').onclick = () => { const out = { score: sm.score, stats: sm.stats, occupants: sm.occupants.map(o => ({ side: o.side, idx: o.idx, person: o.person, from: o.from, to: o.to, stats: o.stats })), teams: sm.teams, timeline: sm.timeline.filter(e => e.type === 'goal') }; cleanup(); resolve(out); };
   f.querySelector('[data-an2]').onclick = () => { f.classList.add('hidden'); S.analysis = true; $('.m2d-an').classList.remove('hidden'); drawAnalysis(); $('.m2d-an [data-close]').onclick = () => { S.analysis = false; $('.m2d-an').classList.add('hidden'); f.classList.remove('hidden'); }; };
  }
  function cleanup() { worker.terminate(); el.remove(); removeEventListener('resize', resize); }
 });

 // 화면 확대·회전 비율 변화 막기
 for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
 document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });
 try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch (e) {}
})();
