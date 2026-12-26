// 시작 흐름: 로고 → 타이틀(새로하기·이어하기·아카이브·설정) → 선수 생성 → 인트로 → 홈
'use strict';
window.LEGEND_DEV = window.LEGEND_DEV ?? (/\/dev\//.test(location.pathname) || new URLSearchParams(location.search).has('dev'));
window.legendStart = (function () {
  const SLOT_COUNT = 10;
  const POS_LAYOUT = [ // 미니 피치 위 위치(%). 위쪽이 상대 골문
    ['ST', 50, 12], ['LW', 16, 22], ['RW', 84, 22], ['AM', 50, 34], ['CM', 50, 52],
    ['DM', 50, 66], ['LB', 14, 74], ['RB', 86, 74], ['CB', 50, 80], ['GK', 50, 94],
  ];
  const LEAGUE_ORDER = ['ESP1', 'ESP2', 'ENG1', 'ENG2', 'GER1', 'GER2', 'ITA1', 'ITA2', 'FRA1', 'FRA2', 'NED1', 'POR1', 'SCO1', 'TUR1', 'KOR1'];
  let engineState = '엔진 불러오는 중…', engineReady = false, needDb = false;
  const UI_VERSION = '2026.12.24-1';
  let engineVersion = '';
  const versionText = () => 'DEV · v' + UI_VERSION + (engineVersion ? ' / 엔진 ' + engineVersion : ' / 엔진 확인 중…') + (window.LEGEND_BUILD ? ' · 커밋 ' + window.LEGEND_BUILD : '');
  let currentSlot = null, options = null, clubs = null;
  const el = () => document.getElementById('start');
  const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function versionTag() { return '<div class="start-version">' + e(versionText()) + '</div>'; }
  function show(html, cls = '') {
    document.body.classList.add('in-start');
    const s = el();
    s.className = 'startscreen ' + cls;
    s.innerHTML = html;
  }
  function status() {
    const s = document.querySelector('.start-status');
    if (s) s.innerHTML = engineReady ? '' : `<span class="spinner small"></span>${e(engineState)}`;
  }

  // ---------------------------------------------------------- 로고
  const resumeKey = 'legend-dev-resume-slot';
  function rememberSlot(n) { try { n == null ? sessionStorage.removeItem(resumeKey) : sessionStorage.setItem(resumeKey, String(n)); } catch {} }
  function resumeSlot() { try { return Number(sessionStorage.getItem(resumeKey)) || null; } catch { return null; } }
  function splash() {
    show(`<div class="splash" onclick="legendStart.title()"><img src="icons/icon-512.png" alt=""><div class="wordmark">LEGEND</div><div class="tagline">FOOTBALL CAREER RPG</div>${versionTag()}</div>`, 'splash-mode');
    setTimeout(() => { if (el().classList.contains('splash-mode')) title(); }, 2200);
  }

  // ---------------------------------------------------------- 타이틀
  function title() {
    if (needDb) return dbPrompt();
    show(`<div class="title-screen">
      <div class="title-logo"><img src="icons/icon-512.png" alt=""><div><div class="wordmark">LEGEND</div><div class="tagline">FOOTBALL CAREER RPG</div>${versionTag()}</div></div>
      <div class="title-menu">
        <button class="primary" onclick="legendStart.newGame()">새로하기</button>
        <button onclick="legendStart.slots()">이어하기</button>
        <button onclick="legendStart.archive()">아카이브</button>
        <button onclick="legendStart.settings()">설정</button>
      </div>
      <button class="reloadbtn title-reload" onclick="legendReload()" aria-label="새로고침">↻</button>
      <div class="start-status"></div></div>`, 'title-mode');
    status();
  }
  function dbPrompt() {
    show(`<div class="title-screen">
      <div class="title-logo"><img src="icons/icon-512.png" alt=""><div><div class="wordmark">LEGEND</div><div class="tagline">FOOTBALL CAREER RPG</div>${versionTag()}</div></div>
      <div class="title-menu"><h2>선수 DB 불러오기</h2>
        <p class="muted">게임에 필요한 선수 DB 파일(LEGEND-worlddb.zip 또는 world_real.sqlite)을 처음 한 번 불러와 주세요. 이 기기 안에만 저장됩니다.</p>
        <button class="primary" onclick="legendStart.importDb()">파일 선택</button></div>
      <div class="start-status"></div></div>`, 'title-mode');
    status();
  }
  async function importDb() {
    try { if (await legendWorldDb.import()) { needDb = false; engineState = '선수 DB 설치 중…'; title(); } }
    catch (err) { alert('선수 DB를 불러오지 못했습니다: ' + err.message); }
  }
  function waitEngine(next) {
    if (engineReady) return next();
    show(`<div class="center"><div class="spinner"></div><p>${e(engineState)}</p><p class="muted">처음 실행할 때는 시간이 조금 걸립니다.</p><button onclick="legendStart.title()">‹ 돌아가기</button></div>`);
    const timer = setInterval(() => {
      if (engineReady) { clearInterval(timer); next(); }
      else if (!document.querySelector('.startscreen .center')) clearInterval(timer);
      else document.querySelector('.startscreen .center p').textContent = engineState;
    }, 300);
  }

  // ---------------------------------------------------------- 이어하기 (슬롯 10개)
  function slotCard(s, mode) {
    if (s.empty) return `<div class="slot empty" ${mode === 'new' ? `onclick="legendStart.form(${s.slot})"` : ''}><span class="slot-no">${s.slot}</span><span class="muted">빈 슬롯</span></div>`;
    const act = mode === 'new' ? `legendStart.overwrite(${s.slot})` : `legendStart.load(${s.slot})`;
    return `<div class="slot" onclick="${act}"><span class="slot-no">${s.slot}</span>${facePortrait(s.hero_id, 'slot-face no-face-edit', s.name)}
      <div class="slot-info"><b>${e(s.name)}</b> <span class="gold">OVR ${s.ovr}</span><br><small>${s.club_id ? clubLogo(s.club_id, 'logo-xs', s.club) : ''}${e(s.club)} · ${e(s.position)} · ${s.age}세</small><br><small class="muted">${e(s.date)} · ${e(s.season)}</small></div>
      ${mode === 'new' ? '' : `<button class="slot-del" onclick="event.stopPropagation();legendStart.removeSlot(${s.slot})">삭제</button>`}</div>`;
  }
  async function slots(mode = 'load') {
    waitEngine(async () => {
      const list = await legendEngine.slots();
      show(`<div class="sub-screen"><div class="sub-head"><button onclick="legendStart.title()">‹</button><h1>${mode === 'new' ? '새 커리어를 저장할 슬롯' : '이어하기'}</h1></div>
        <div class="slot-grid">${list.map(s => slotCard(s, mode)).join('')}</div></div>`);
    });
  }
  let loading = false;
  async function load(n) {
    if (loading) return;
    loading = true;
    try { const d = await legendEngine.load(n); currentSlot = n; await enterGame(d); }
    catch (err) { rememberSlot(null); title(); alert(err.message); }
    finally { loading = false; }
  }
  async function removeSlot(n) {
    if (!confirm(`${n}번 슬롯의 커리어를 삭제할까요? 되돌릴 수 없습니다.`)) return;
    await legendEngine.remove(n); slots();
  }

  // ---------------------------------------------------------- 새로하기
  async function newGame() {
    waitEngine(async () => {
      const list = await legendEngine.slots();
      const empty = list.find(s => s.empty);
      empty ? form(empty.slot) : slots('new');
    });
  }
  function overwrite(n) {
    if (confirm(`${n}번 슬롯의 커리어를 지우고 새로 시작할까요?`)) form(n);
  }
  async function form(slot) {
    options ??= await legendApi('options');
    clubs ??= await legendApi('clubs');
    const days = Array.from({ length: 31 }, (_, i) => i + 1);
    const feet = side => [1, 2, 3, 4, 5].map(n => `<label class="seg"><input type="radio" name="foot_${side}" value="${n}" ${n === (side === 'right' ? 5 : 2) ? 'checked' : ''}><span>${n}</span></label>`).join('');
    const leagues = LEAGUE_ORDER.filter(l => clubs.some(c => c.league === l));
    formSeed = Math.random().toString(16).slice(2, 10);
    attrState = null;
    show(`<form class="sub-screen create" onsubmit="event.preventDefault();legendStart.submit(${slot})">
      <div class="sub-head step1"><button type="button" onclick="legendStart.title()">‹</button><h1>새 선수 만들기 <small class="muted">슬롯 ${slot} · 1/2 기본 정보</small></h1><button class="primary" type="submit">다음: 능력치 ›</button></div>
      <div class="sub-head step2" hidden><button type="button" onclick="legendStart.step(1)">‹</button><h1>능력치 정하기 <small class="muted">2/2 · 1~99 자유 입력</small> <span class="tag free-tag" hidden>자유 모드</span></h1><button class="primary" type="submit">시작하기</button></div>
      <div class="attr-step" hidden></div>
      <div class="create-grid">
        <section class="panel">
          <label class="row">이름<input name="name" maxlength="24" required placeholder="선수 이름" autocomplete="off"></label>
          <label class="row">콜네임<input name="call_name" maxlength="8" placeholder="경기 화면 표시(비우면 이름)" autocomplete="off"></label>
          <label class="row">국적<select name="nation">${options.nations.map(n => `<option ${n === '대한민국' ? 'selected' : ''}>${e(n)}</option>`).join('')}</select></label>
          <div class="row">생일<span class="inline"><b>${options.birth_year}년</b><select name="month">${days.slice(0, 12).map(m => `<option value="${m}" ${m === 7 ? 'selected' : ''}>${m}월</option>`).join('')}</select><select name="day">${days.map(d => `<option value="${d}">${d}일</option>`).join('')}</select></span></div>
          <label class="row">키<span class="inline"><input type="range" name="height" min="155" max="205" value="178" oninput="this.nextElementSibling.textContent=this.value+'cm'"><b>178cm</b></span></label>
          <label class="row">몸무게<span class="inline"><input type="range" name="weight" min="50" max="100" value="70" oninput="this.nextElementSibling.textContent=this.value+'kg'"><b>70kg</b></span></label>
          <div class="row">오른발<span class="segs">${feet('right')}</span></div>
          <div class="row">왼발<span class="segs">${feet('left')}</span></div>
        </section>
        <section class="panel pos-panel">
          <div class="pitch">${POS_LAYOUT.map(([p, x, y]) => `<label class="pos" style="left:${x}%;top:${y}%"><input type="radio" name="pos1" value="${p}" ${p === 'AM' ? 'checked' : ''}><span>${p}</span></label>`).join('')}</div>
          <div class="pos-side">
            <div class="muted">1포지션은 피치에서 선택</div>
            <label class="row">2포지션<select name="pos2"><option value="">없음</option>${options.positions.map(p => `<option>${p}</option>`).join('')}</select></label>
            <label class="row">리그<select name="league" onchange="legendStart.fillClubs(this.value)">${leagues.map(l => `<option value="${l}">${e(compName(l))}</option>`).join('')}</select></label>
            <label class="row">구단<select name="club"></select></label>
            <p class="muted small">키·몸무게·주발은 프로필 정보입니다. 생년은 2002년 고정, 2018년 7월에 시작합니다.</p>
            ${window.LEGEND_DEV ? `<label class="row story-mode-row"><span>스토리 모드 <small class="tag">개발용</small></span><input type="checkbox" name="story_mode" value="las_palmas" onchange="legendStart.storyMode(this.checked)"></label>
            <p class="muted small">스토리 모드는 라스팔마스(2부) 유스로 시작합니다. 검증을 마친 이벤트만 실행되며, 지금은 진행 상태만 기록합니다.</p>` : ''}
          </div>
        </section>
      </div></form>`);
    fillClubs(leagues[0], 'club-09c58af5e0ed');
  }
  // 스토리 모드(개발용): 구단을 라스팔마스로 고정하고 데이터의 기본값(이름·키·몸무게)을 채운다
  async function storyMode(on) {
    const root = document.querySelector('.create');
    const lg = root.querySelector('select[name=league]'), cl = root.querySelector('select[name=club]');
    const st = root.querySelector('input[name=pos1][value=ST]');
    st.disabled = on;
    if (on && st.checked) root.querySelector('input[name=pos1][value=AM]').checked = true;
    if (!on) return;
    const modes = await legendApi('story/modes').catch(() => []);
    const m = modes.find(x => x.id === 'las_palmas');
    if (!m) {
      root.querySelector('[name=story_mode]').checked = false;
      st.disabled = false;
      if (confirm('이 기기에 스토리 데이터가 없습니다. 인수인계 zip(data 폴더 포함)을 지금 불러올까요?')) legendStory.importPack();
      return;
    }
    const club = clubs.find(c => c.id === m.club_id);
    if (club) { lg.value = club.league; fillClubs(club.league, club.id); }
    const h = m.hero_defaults || {};
    const set = (n, v, unit) => { const i = root.querySelector(`[name=${n}]`); if (i && v != null) { i.value = v; if (unit) i.nextElementSibling.textContent = v + unit; } };
    if (h.name && !root.querySelector('[name=name]').value) set('name', h.name);
    set('height', h.height_cm, 'cm'); set('weight', h.weight_kg, 'kg');
    if (h.nation) set('nation', h.nation);
  }
  function fillClubs(league, pick) {
    const sel = document.querySelector('.create select[name=club]');
    const list = clubs.filter(c => c.league === league).sort((a, b) => a.name.localeCompare(b.name));
    sel.innerHTML = list.map(c => `<option value="${c.id}" ${c.id === pick ? 'selected' : ''}>${e(c.name)}</option>`).join('');
  }
  // ---------------------------------------------------------- 능력치 자유 입력 (2단계)
  let formSeed = '', attrState = null, previewTimer = null;
  const ATTR_GROUPS = {
    기술: [['finishing', '골 결정력'], ['longShots', '중거리 슛'], ['heading', '헤딩'], ['dribbling', '드리블'], ['firstTouch', '퍼스트터치'], ['technique', '테크닉'], ['passing', '패스'], ['longPass', '롱패스'], ['crossing', '크로스'], ['tackling', '태클'], ['marking', '마킹'], ['interception', '인터셉트']],
    정신: [['offBall', '오프더볼'], ['positioning', '위치선정'], ['anticipation', '예측력'], ['vision', '시야'], ['judgment', '판단력'], ['composure', '침착성'], ['creativity', '창의성'], ['pressing', '압박'], ['determination', '투지'], ['patience', '인내심'], ['leadership', '리더십']],
    '신체·기타': [['speed', '주력'], ['accel', '가속력'], ['agility', '민첩성'], ['stamina', '지구력'], ['strength', '힘'], ['balance', '밸런스'], ['jump', '점프'], ['reaction', '반응속도'], ['weakFoot', '약발']],
  };
  function positions() {
    const f = new FormData(document.querySelector('.create'));
    return [f.get('pos1'), f.get('pos2') || f.get('pos1')];
  }
  function step(n) {
    const root = document.querySelector('.create');
    root.querySelector('.step1').hidden = n !== 1;
    root.querySelector('.step2').hidden = n !== 2;
    root.querySelector('.create-grid').hidden = n !== 1;
    root.querySelector('.attr-step').hidden = n !== 2;
  }
  async function submit(slot) {
    const root = document.querySelector('.create');
    if (!root.querySelector('.attr-step').hidden) return create(slot);
    if (!new FormData(root).get('name').trim()) return alert('이름을 입력하세요.');
    const pos = positions().join('/');
    if (!attrState || attrState.pos !== pos) {
      const pv = await legendApi(`preview?pos1=${pos.split('/')[0]}&pos2=${pos.split('/')[1]}&seed=${formSeed}`);
      attrState = { pos, defaults: pv.defaults32, attrs: { ...pv.defaults32 }, pv };
    }
    renderAttrStep();
    step(2);
  }
  function renderAttrStep() {
    const st = attrState, el = document.querySelector('.attr-step');
    const col = ([g, rows]) => `<section class="panel"><h2>${g}</h2>${rows.map(([k, label]) => {
      const v = st.attrs[k], d = st.defaults[k];
      return `<div class="attr-in"><span>${label}</span><button type="button" onclick="legendStart.bump('${k}',-1)">−</button>
        <input type="number" min="1" max="99" value="${v}" data-k="${k}" onchange="legendStart.setAttr('${k}',this.value)">
        <button type="button" onclick="legendStart.bump('${k}',1)">+</button><small class="${v > d ? 'up' : v < d ? 'down' : ''}">${v !== d ? (v > d ? '+' : '') + (v - d) : ''}</small></div>`;
    }).join('')}</section>`;
    el.innerHTML = `<div class="attr-grid a32">${Object.entries(ATTR_GROUPS).map(col).join('')}
      <section class="panel attr-prev"><h2>미리보기</h2>
        <div class="prev-ovr">OVR <b>${st.pv.ovr.toFixed(1)}</b> <small class="muted">기본 ${st.pv.default_ovr.toFixed(1)}</small></div>
        <div class="radar-box">${typeof radar === 'function' ? radar(st.pv.areas, {}, 170) : ''}</div>
        <div class="actions col-actions"><button type="button" onclick="legendStart.allAttr(5)">전체 +5</button><button type="button" onclick="legendStart.allAttr(-5)">전체 −5</button><button type="button" onclick="legendStart.resetAttr()">되돌리기</button></div>
        <p class="muted small">32개 능력치는 포지션에 맞춘 OVR 58 수준에서 시작합니다. 하나라도 바꾸면 ‘자유 모드’로 기록됩니다.</p></section></div>`;
    const changed = Object.keys(st.defaults).some(k => st.attrs[k] !== st.defaults[k]);
    document.querySelector('.create .free-tag').hidden = !changed;
  }
  function setAttr(k, v) {
    attrState.attrs[k] = Math.max(1, Math.min(99, Math.round(Number(v) || 1)));
    refreshPreview();
  }
  function bump(k, d) { setAttr(k, attrState.attrs[k] + d); }
  function allAttr(d) { for (const k in attrState.attrs) attrState.attrs[k] = Math.max(1, Math.min(99, attrState.attrs[k] + d)); refreshPreview(); }
  function resetAttr() { attrState.attrs = { ...attrState.defaults }; refreshPreview(); }
  function refreshPreview() {
    renderAttrStep();
    clearTimeout(previewTimer);
    previewTimer = setTimeout(async () => {
      const [p1, p2] = attrState.pos.split('/');
      attrState.pv = await legendApi(`preview?pos1=${p1}&pos2=${p2}&seed=${formSeed}&attrs32=${encodeURIComponent(JSON.stringify(attrState.attrs))}`);
      renderAttrStep();
    }, 180);
  }

  async function create(slot) {
    const f = new FormData(document.querySelector('.create'));
    const pad = n => String(n).padStart(2, '0');
    const month = Number(f.get('month')), day = Number(f.get('day'));
    if (day > new Date(2002, month, 0).getDate()) return alert('없는 날짜입니다.');
    const body = {
      name: f.get('name').trim(), call_name: (f.get('call_name') || '').trim(), nation: f.get('nation'), birthday: `2002-${pad(month)}-${pad(day)}`,
      height: Number(f.get('height')), weight: Number(f.get('weight')),
      foot_right: Number(f.get('foot_right')), foot_left: Number(f.get('foot_left')),
      pos1: f.get('pos1'), pos2: f.get('pos2') || null, club: f.get('club'),
      seed: formSeed, attrs32: attrState?.attrs,
    };
    if (f.get('story_mode')) body.story_mode = f.get('story_mode');
    if (!body.name) return alert('이름을 입력하세요.');
    document.querySelectorAll('.create button[type=submit]').forEach(b => b.disabled = true);
    let made = null, failed = null, introDone = false;
    const enterIfReady = () => {
      if (failed) { alert(failed); form(slot); return; }
      if (made && introDone) { currentSlot = slot; enterGame(made); }
    };
    legendEngine.create(slot, body).then(d => { made = d; enterIfReady(); }, err => { failed = err.message; if (introDone) enterIfReady(); });
    show('', 'black');
    legendIntro.play(() => { introDone = true; if (!made && !failed) show('<div class="center"><div class="spinner"></div><p>커리어 준비 중…</p></div>'); enterIfReady(); });
  }

  // ---------------------------------------------------------- 아카이브
  async function archive() {
    waitEngine(async () => {
      const list = await legendEngine.archive();
      show(`<div class="sub-screen"><div class="sub-head"><button onclick="legendStart.title()">‹</button><h1>아카이브 <small class="muted">은퇴한 선수 ${list.length}명</small></h1></div>
        <div class="archive-grid">${list.map((r, i) => `<div class="slot" onclick="legendStart.record(${i})">${facePortrait(r.hero_id, 'slot-face no-face-edit', r.name)}
          <div class="slot-info"><b>${e(r.name)}</b>${r.free_mode ? ' <span class="tag">자유 모드</span>' : ''}<br><small>${e(r.final_club)} · ${r.age}세 은퇴 · ${e(r.retired_on)}</small><br><small>${r.totals.apps ?? 0}경기 ${r.totals.goals ?? 0}골 ${r.totals.assists ?? 0}도움</small></div></div>`).join('') || '<p class="muted">은퇴한 선수가 없습니다. 게임 안의 시스템 > 설정에서 은퇴할 수 있습니다.</p>'}</div></div>`);
      window.__archive = list;
    });
  }
  function record(i) {
    const r = window.__archive[i];
    show(`<div class="sub-screen"><div class="sub-head"><button onclick="legendStart.archive()">‹</button><h1>${e(r.name)}</h1><button onclick="legendStart.deleteRecord('${e(r.id)}')">기록 삭제</button></div>
      <div class="create-grid">
        <section class="panel"><div class="hero">${facePortrait(r.hero_id, 'hero-face', r.name)}<div class="hero-info">
          <div class="kv"><span>국적</span>${e(r.nation || '—')}</div><div class="kv"><span>생일</span>${e(r.birthday || '—')}</div>
          <div class="kv"><span>포지션</span>${e([...new Set(r.positions.filter(Boolean))].join(' / '))}</div><div class="kv"><span>은퇴</span>${e(r.retired_on)} · ${r.age}세</div>
          <div class="kv"><span>마지막 소속</span>${e(r.final_club)}</div><div class="kv"><span>최종 OVR</span>${r.final_ovr}</div></div></div>
          <div class="chips"><span>출전 <b>${r.totals.apps ?? 0}</b></span><span>골 <b>${r.totals.goals ?? 0}</b></span><span>도움 <b>${r.totals.assists ?? 0}</b></span><span>평점 <b>${r.totals.rating ?? '—'}</b></span></div></section>
        <section class="panel"><h2>시즌별 기록</h2><div class="scroll"><table class="compact"><thead><tr><th>시즌</th><th>구단</th><th>경기</th><th>골</th><th>도움</th><th>평점</th></tr></thead><tbody>
          ${r.seasons.map(s => `<tr><td>${s.season}</td><td>${e(s.club)}</td><td>${s.apps}</td><td>${s.goals}</td><td>${s.assists}</td><td>${s.rating ?? '—'}</td></tr>`).join('') || '<tr><td colspan="6">경기 기록 없음</td></tr>'}</tbody></table></div></section>
      </div></div>`);
  }
  async function deleteRecord(id) {
    if (!confirm('이 은퇴 기록을 삭제할까요? 되돌릴 수 없습니다.')) return;
    await legendEngine.archiveDelete(id); archive();
  }

  // ---------------------------------------------------------- 설정 (타이틀)
  function settings() {
    show(`<div class="sub-screen"><div class="sub-head"><button onclick="legendStart.title()">‹</button><h1>설정</h1></div>
      <div class="create-grid">
        <section class="panel"><h2>얼굴 DB</h2><p>저장된 얼굴 <b>${legendFaces.count()}</b>명 · 사용자 사진 <b>${legendFaces.customCount()}</b>장 · NPC <b>${legendFaces.npcCount()}</b>명</p><p class="small">${poolLine()}</p>
          <div class="actions col-actions"><button class="primary" onclick="legendStart.faces('import')">페이스팩 불러오기</button><button onclick="legendStart.faces('export')">페이스팩 내보내기</button><button onclick="legendFaces.exportNpcPack()">NPC 얼굴팩 내보내기</button></div></section>
        <section class="panel"><h2>구단 로고</h2><p>저장된 로고 <b>${legendLogos.count()}</b>개</p>
          <div class="actions row-actions"><button onclick="importLogos().then(()=>legendStart.settings())">로고팩 불러오기</button><button onclick="exportLogos()">로고팩 내보내기</button></div>
          <h2>저장 · 선수 DB</h2>
          <div class="actions col-actions"><button onclick="legendStart.importSaveFile()">저장 파일 가져오기 (빈 슬롯)</button><button onclick="reloadWorldDb()">선수 DB 다시 불러오기</button><button onclick="importDialoguePack()">대화팩 불러오기 (JSONL)</button><button onclick="dialoguePackStatus()">설치 상태</button></div>
          <p class="muted small">진행 상황·얼굴·선수 DB는 모두 이 기기 안에만 저장됩니다. 홈 화면에 추가해서 쓰고, 가끔 내보내기로 백업해 두세요.</p></section>
      </div></div>`);
  }
  async function faces(kind) {
    try {
      if (kind === 'import') { const r = await legendFaces.importPack(); if (r) { alert(faceImportMsg(r)); settings(); } }
      else { if (!legendFaces.count()) return alert('저장된 얼굴이 없습니다.'); await legendFaces.exportPack(); }
    } catch (err) { alert(err.message); }
  }
  async function importSaveFile() {
    waitEngine(async () => {
      const [f] = await legendFaces.pickFiles('');
      if (!f) return settings();
      const list = await legendEngine.slots(), empty = list.find(s => s.empty);
      if (!empty) { alert('빈 슬롯이 없습니다. 이어하기에서 슬롯을 하나 지워 주세요.'); return settings(); }
      try { const d = await legendEngine.importSave(await f.text(), empty.slot); currentSlot = empty.slot; enterGame(d); }
      catch (err) { alert(err.message); settings(); }
    });
  }

  // ---------------------------------------------------------- 게임 진입/복귀
  async function enterGame(d) {
    await loadClubIndex();
    rememberSlot(currentSlot);
    closeAllSheets(); playerCache.clear();
    data = d; trail = []; section = '홈'; sub = '홈'; trainingPlan = null; clubCache.clear();
    document.body.classList.remove('in-start');
    el().innerHTML = '';
    render();
  }
  async function toTitle(mode) {
    if (mode !== 'archive') {
      if (!await legendSave.leave()) return;
      await legendEngine.close();
    }
    closeAllSheets();
    currentSlot = null;
    data = null;
    rememberSlot(null);
    if ($('modal').open) $('modal').close();
    mode === 'archive' ? archive() : title();
  }

  // ---------------------------------------------------------- 시작
  function boot() {
    legendFaces.init().catch(() => {});
    legendLogos.init().catch(() => {});
    splash();
    legendEngine.boot({
      progress: m => { engineState = m; status(); },
      version: v => { engineVersion = v || ''; el().querySelectorAll('.start-version').forEach(n => n.textContent = versionText()); },
      needDb: () => { needDb = true; if (!el().classList.contains('splash-mode')) dbPrompt(); },
      ready: () => { engineReady = true; status();
        const n = resumeSlot();
        if (n && n >= 1 && n <= SLOT_COUNT && (el().classList.contains('splash-mode') || el().classList.contains('title-mode'))) {
          rememberSlot(null); load(n);
        }
      },
      recover: async () => {
        closeAllSheets();
        if (!currentSlot) return title();
        show('<div class="start-status">마지막 저장을 불러오는 중…</div>', 'loading-mode');
        await load(currentSlot);
      },
      fatal: m => { document.body.classList.remove('working'); engineReady = false; engineState = '엔진 오류: ' + m; status(); alert(engineState + '\n새로고침 후 마지막 정상 저장을 불러오세요.'); },
    });
    legendIntro.preload().catch(() => {});
  }

  return { boot, title, slots, load, removeSlot, newGame, overwrite, form, fillClubs, storyMode, create, submit, step, setAttr, bump, allAttr, resetAttr, archive, record, deleteRecord, settings, faces, importSaveFile, importDb, toTitle, currentSlot: () => currentSlot };
})();
document.addEventListener('DOMContentLoaded', () => legendStart.boot());

// Only normalized schema-1 JSONL packs are accepted; raw authoring ZIPs stay offline.
window.importDialoguePack = () => {
  const input=document.createElement('input');input.type='file';input.accept='.jsonl';
  input.onchange=async()=>{if(!input.files[0])return;try{const r=await legendDialoguePack.importFile(input.files[0]);alert('대화팩 설치 완료 · '+r.count+'개');}catch(e){alert('대화팩 설치 실패 · '+e.message);}};input.click();
};

window.dialoguePackStatus=async()=>{try{const p=await legendDialoguePack.status();alert(p?'대화팩 '+p.version+' · '+p.count+'개 설치됨':'설치된 대화팩 없음 · 기본 대화 사용 중');}catch(e){alert(e.message);}};
