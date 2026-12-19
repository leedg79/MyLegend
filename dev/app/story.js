// LEGEND V37 — 스토리 시스템 화면
// - 일상 › 스토리: 스토리 모드 세이브의 진행 상태(대기 장면·퀘스트·이적 경로·기록)
// - 대화 재생: 원문 대사·지문·화자·선택지를 그대로 보여 준다. 승인된 CG만, 없으면 그림 없이 진행.
//   프로필 사진이 없으면 기본 실루엣.
// - 검토(개발용 dev/ 화면): 데이터 검사 결과, 조건 연결표, 미연결 목록, 예외 규칙, 이벤트 미리보기
// - 스토리 이미지 팩 불러오기/내보내기(CG·프로필 사진은 이 기기에만 저장)
(() => {
  const DEV = window.LEGEND_DEV = /\/dev\//.test(location.pathname) || new URLSearchParams(location.search).has('dev');
  const arg = x => esc(JSON.stringify(String(x)));
  const box = (t, b, cls = '') => `<section class="panel u8-panel ${cls}"><h2>${t}</h2><div class="u8-scroll">${b}</div></section>`;
  const STATE = { locked: '잠김', eligible: '진행 가능', deferred: '연기', completed: '완료', skipped: '생략', dormant: '휴면', expired: '만료' };
  const QSTATE = { locked: '잠김', active: '진행 중', suspended: '중단(구단 이탈)', claimed: '보상 받음' };
  let review = null, reviewTab = '요약', reviewFilter = 'all', storyTab = null;

  // ------------------------------------------------------------ tab
  const ensureTab = () => {
    const want = DEV || !!data?.story;
    const has = tabs.일상.includes('스토리');
    if (want && !has) tabs.일상.push('스토리');
    if (!want && has) tabs.일상.splice(tabs.일상.indexOf('스토리'), 1);
  };
  const origRender = render;
  render = function () { if (typeof data === 'object' && data) ensureTab(); return origRender.apply(this, arguments); };

  // ------------------------------------------------------------ story save screen
  function saveView() {
    const s = data.story;
    if (!s) return '<p class="muted">스토리 모드로 시작한 커리어가 아닙니다. 일반 커리어는 그대로 진행됩니다.</p>';
    if (s.error) return `<p class="notice">스토리 정보를 읽지 못했습니다: ${esc(s.error)}</p>`;
    const counts = Object.entries(s.counts || {}).map(([k, n]) => `<span class="tag">${STATE[k] || k} ${n}</span>`).join(' ');
    const pend = (s.pending || []).length
      ? s.pending.map(p => `<div class="st-row"><div><b>${esc(p.title)}</b><small>${esc(p.id)} · ${p.mode === 'scene' ? '장면' : '알림'}</small></div>${btn('보기', `legendStory.play(${arg(p.id)})`, 'primary')}</div>`).join('')
      : '<p class="muted">지금 볼 수 있는 장면이 없습니다.</p>';
    const reward = q => [q.tp ? q.tp + ' TP' : '', q.rp ? q.rp + ' RP' : ''].filter(Boolean).join(' · ');
    const qorder = { active: 0, claimed: 1, suspended: 2, locked: 3 };
    const qlist = (s.quests || []).filter(q => q.state !== 'locked').sort((a, b) => (qorder[a.state] ?? 9) - (qorder[b.state] ?? 9));
    const qs = qlist.map(q => `<div class="st-row"><div><b>${esc(q.title)}</b><small>${esc(q.target || q.id)} · ${reward(q)}${q.reason && q.state === 'active' ? ' · ' + esc(q.reason) : ''}</small></div><span class="tag s-${q.state}">${QSTATE[q.state] || q.state}</span></div>`).join('') || '<p class="muted">열린 퀘스트가 없습니다.</p>';
    const news = (s.notices || []).map((n, i) => `<div class="st-row"><div><b>${esc(n.title)}</b><small>${esc(n.date)} · ${esc(n.lines?.[0]?.text || '')}</small></div>${btn('보기', `legendStory.notice(${i})`)}</div>`).join('');
    const route = s.route?.barcelona;
    return `<p>${counts}</p>${s.enabled ? '' : '<p class="notice">아직 실행이 허용된 스토리 이벤트가 없습니다(검증 후 하나씩 켭니다). 일반 커리어 진행에는 영향이 없습니다.</p>'}
      ${s.stale ? '<p class="notice">스토리 데이터가 이 세이브를 만든 뒤 바뀌었습니다. 진행 상태는 그대로 두고 새 데이터로 다시 판정합니다.</p>' : ''}
      <p class="muted small">${s.free_romance ? '자유연애모드: 선택지와 관계 수치가 켜져 있습니다.' : '스토리 모드: 선택지는 자유롭게 고르고, 관계 수치는 쓰지 않습니다.'}</p>
      <h3>지금 볼 수 있는 장면</h3>${pend}${news ? '<h3>대회·경기 소식</h3>' + news : ''}<h3>스토리 퀘스트</h3>${qs}
      ${(s.titles || []).length ? '<h3>칭호</h3>' + s.titles.map(x => `<span class="tag">${esc(x.name)}</span>`).join(' ') : ''}
      ${(s.roster || []).length ? '<h3>스토리 선수</h3>' + s.roster.map(r => `<div class="st-row"><div><b>${esc(r.name || r.id)}</b><small>${esc({ active: '소속', coach: '코치', retired: '은퇴' }[r.status] || r.status)}</small></div>${btn('선수 정보', `openPlayer(${arg(r.id)})`)}</div>`).join('') : ''}
      ${route && route.state !== 'idle' ? `<h3>이적 경로</h3><p>바르셀로나: ${esc(route.state)}</p>` : ''}`;
  }

  // ------------------------------------------------------------ review (dev)
  async function loadReview() {
    review = await api('story/review');
    render();
  }
  function reviewView() {
    if (!review) { loadReview().catch(e => { review = { error: e.message }; render(); }); return '<div class="center"><div class="spinner"></div></div>'; }
    if (review.error) return `<p class="notice">${esc(review.error)}</p>`;
    const T = ['요약', '이벤트', '조건 연결', '미연결', '예외 규칙', '중복 사건', 'CG'];
    const head = `<div class="seg mini-seg">${T.map(t => btn(t, `legendStory.rtab(${arg(t)})`, reviewTab === t ? 'active' : '')).join('')}</div>`;
    const r = review, sm = r.summary;
    let body = '';
    if (reviewTab === '요약') {
      const issues = r.issues.map(i => `<li class="lv-${i.level}"><b>${i.level === 'error' ? '오류' : '주의'}</b> ${esc(i.code)} · ${esc(i.where)} — ${esc(i.msg)}</li>`).join('');
      body = `<p>이벤트 ${sm.events} · 발동 조건표 ${sm.adapter} · 인물 ${sm.characters} · 퀘스트 ${sm.quests} · 고정 경기 ${sm.fixed_matches}</p>
        <p>실행 허용 이벤트 <b>${sm.enabled.length}</b>개 · 조건 연결 ${r.mapping.length} · 미연결 ${r.unmapped.length} · 데이터 버전 ${esc(r.content)}</p>
        ${sm.events ? '' : '<p class="notice">스토리 데이터가 없습니다. 아래 \'스토리 팩 불러오기\'로 인수인계 zip(data 폴더 포함)을 불러오세요.</p>'}
        <p>오류 ${sm.errors} · 주의 ${sm.warnings}</p><ul class="st-issues">${issues}</ul>
        <h3>스토리 팩</h3><p class="muted small">대본·이벤트 데이터와 CG·프로필 사진은 공개 저장소에 올리지 않고 이 기기에 불러옵니다. 인수인계 zip(data·assets 폴더)을 그대로 불러오면 됩니다. 승인된 그림만 화면에 나옵니다.</p>
        <div class="actions">${btn('스토리 팩 불러오기', 'legendStory.importPack()', 'primary')}${btn('스토리 팩 내보내기', 'legendStory.exportPack()')}${btn('스토리 팩 지우기', 'legendStory.clearPack()')}</div><p id="stPackInfo" class="muted small"></p>`;
      setTimeout(packInfo, 0);
    } else if (reviewTab === '이벤트') {
      const F = { all: '전체', scene: '장면 있음', choices: '선택지', excluded: '제외', cg: 'CG' };
      const list = r.events.filter(e => reviewFilter === 'all' || (reviewFilter === 'scene' && e.lines) || (reviewFilter === 'choices' && e.choices) || (reviewFilter === 'excluded' && e.excluded) || (reviewFilter === 'cg' && e.cg));
      body = `<div class="seg mini-seg">${Object.entries(F).map(([k, v]) => btn(v, `legendStory.rfilter(${arg(k)})`, reviewFilter === k ? 'active' : '')).join('')}</div>`
        + list.map(e => `<div class="st-row"><div><b>${esc(e.id)}</b> ${esc(e.title)}<small>${esc(e.status)} · ${e.mode === 'scene' ? '장면' : '알림'} · 대사 ${e.lines} · 선택지 ${e.choices}${e.cg ? ' · CG ' + e.cg : ''}${e.excluded ? ' · 제외' : ''}${e.state ? ' · ' + (STATE[e.state] || e.state) : ''}${e.reason ? ' (' + esc(e.reason) + ')' : ''}</small></div>
          <span>${e.lines ? btn('미리보기', `legendStory.preview(${arg(e.id)})`) : ''}${data?.story ? btn('판정', `legendStory.diagnose(${arg(e.id)})`) : ''}</span></div>`).join('');
    } else if (reviewTab === '조건 연결') {
      body = '<p class="muted small">실제 게임 기록으로 뜻이 빠짐없이 판정되는 조건만 연결했습니다(사용자 확인 필요).</p>'
        + table(['이벤트', '원문 조건', '판정 근거', '설명'], r.mapping.map(m => [esc(m.event), esc(m.requirement), esc(m.producer), esc(m.note)]));
    } else if (reviewTab === '미연결') {
      body = `<p class="muted small">이 조건이 붙은 이벤트는 실행되지 않습니다(false 처리). 일부만 판정 가능한 것은 '부분'으로 표시합니다.</p>`
        + table(['이벤트', '원문 조건', '상태'], r.unmapped.map(m => [esc(m.event), esc(m.requirement), m.covers === 'partial' ? '부분: ' + esc(m.note) : '판정 근거 없음']));
    } else if (reviewTab === '예외 규칙') {
      body = table(['상황', '기준 이벤트', '판정', '기준 이벤트 상태', '이후 이벤트'], r.rules.map(x => [esc(x.scenario), esc(x.roots.join(', ')), esc(x.detect.type), esc(STATE[x.root_state] || x.root_state), esc({ wait: '대기', skip: '생략', dormant: '휴면' }[x.dependents])]))
        + '<h3>선행 이벤트 대체 사실</h3>' + table(['선행 이벤트', '대체 사실', '정책'], Object.entries(r.alternatives).map(([k, v]) => [esc(k), esc(v.all_of.map(c => c.type).join(', ')), esc(v.policy)]));
    } else if (reviewTab === '중복 사건') {
      body = table(['사건 키', '이벤트', '방식', '근거'], r.duplicates.groups.map(g => [esc(g.key), esc(g.members.join(', ')), g.mode === 'exclusive' ? '한 번만 실행' : '자료 공유', esc(g.source)]))
        + `<p class="muted small">이벤트 연결이 없는 고정 경기: ${esc(r.duplicates.unlinked_fixed_matches.join(', '))}</p>`;
    } else if (reviewTab === 'CG') {
      body = `<p>CG: ${esc(JSON.stringify(r.cg.cg))}</p><p>프로필: ${esc(JSON.stringify(r.cg.portraits))} · 후보 ${esc(JSON.stringify(r.cg.candidates))}</p><h3>화면에 쓰는 파일</h3><ul>${r.cg.files.map(f => `<li>${esc(f)}</li>`).join('')}</ul>`;
    }
    return `<div class="st-review">${head}<div class="st-review-body">${body}</div></div>`;
  }
  async function packInfo() {
    const el = document.getElementById('stPackInfo');
    if (!el) return;
    try {
      const keys = await legendStoryFiles.keys();
      const need = review?.cg?.files || [];
      el.textContent = `이 기기의 스토리 데이터 파일 ${await legendStoryFiles.dataCount()}개 · 그림 ${keys.length}개 · 승인된 그림 ${need.filter(f => keys.includes(f)).length}/${need.length}개 준비됨`;
    } catch (e) { el.textContent = e.message; }
  }

  function screen() {
    const tabsS = data?.story ? (DEV ? ['진행', '검토'] : ['진행']) : ['검토'];
    if (!tabsS.includes(storyTab)) storyTab = tabsS[0];
    const head = tabsS.length > 1 ? `<div class="seg mini-seg">${tabsS.map(t => btn(t, `legendStory.tab(${arg(t)})`, storyTab === t ? 'active' : '')).join('')}</div>` : '';
    return `<div class="st-wrap">${head}${box(storyTab === '진행' ? '스토리' : '스토리 검토 (개발용)', storyTab === '진행' ? saveView() : reviewView())}</div>`;
  }
  SCREENS.일상.스토리 = screen;

  // ------------------------------------------------------------ dialogue player (V38: one screen = several lines per tap)
  let P = null, autoOpening = false, autoBlocked = null, autoSave = null;
  async function autoStart(force=false) {
    if(!force && section==='뉴스')return;
    if (!data?.story || document.body.classList.contains('in-start')) return;
    const save = heroId();
    if (autoSave !== save) { autoSave = save; autoBlocked = null; }
    if (P || autoOpening || busy || document.querySelector('.match-live,.popup-wrap,#modal[open]')) return;
    const event = data.story.pending?.[0];
    if (!event || event.id === autoBlocked) return;
    autoOpening = true;
    try { await open(await api(`story/event/${encodeURIComponent(event.id)}`)); }
    catch (e) { autoBlocked = event.id; console.error('Story auto start:', e); }
    finally { autoOpening = false; }
  }
  // Poll only the already-loaded pending list; no network request unless an event is eligible.
  setInterval(autoStart, 350);
  const advanceBeforeStory = advance;
  advance = async function () {
    if (data?.story?.pending?.length) {
      autoBlocked = null;
      await autoStart(true);
      return;
    }
    return advanceBeforeStory.apply(this, arguments);
  };
  async function imgURL(path) { try { return await legendStoryFiles.url(path); } catch { return null; } }
  function sil() { return '<span class="st-sil"></span>'; }
  async function open(view) {
    P = { v: view, i: 0, reply: null, picks: [], picked: {}, cg: null, scene: null };
    const cgFile = view.cg?.[0]?.files?.[0];
    if (cgFile) P.cg = await imgURL(cgFile);
    P.faces = {};
    P.cast = new Map();
    for (const [id, p] of Object.entries(view.people || {})) {
      P.faces[id] = (p.portrait?.file && await imgURL(p.portrait.file)) || await legendFaces.url(p.face_id || id, p.age);
    }
    if (!P.faces.hero) P.faces.hero = await legendFaces.url('ST_PLAYER', data?.player?.age);
    let el = document.getElementById('storyPlayer');
    if (!el) { el = document.createElement('div'); el.id = 'storyPlayer'; document.body.appendChild(el); }
    el.className = 'story-player';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    skip(); draw();
  }
  // screens limited to a branch ("only": ["c1:2"]) show only after that pick
  const visible = s => !s.only || s.only.some(k => P.picked[k]);
  function skip() { while (P.i < P.v.screens.length && !visible(P.v.screens[P.i])) P.i++; }
  function nextIndex(from) { let j = from + 1; while (j < P.v.screens.length && !visible(P.v.screens[j])) j++; return j; }
  function lineHTML(line) {
    const narr = !line.speaker || line.speaker === 'narration';
    return `<div class="st-line ${narr ? 'narr' : ''}"><div>${line.name ? `<b>${esc(line.name)}</b>` : ''}<p>${esc(line.text)}</p>${line.original ? `<p class="st-orig">${esc(line.original)}</p>` : ''}</div></div>`;
  }
  function castHTML(lines) {
    const speakers = lines.filter(l => l.speaker && l.speaker !== 'narration');
    const key = l => l.speaker === 'extra' ? 'extra:' + (l.name || '') : l.speaker;
    for (const l of speakers) P.cast.set(key(l), { id: l.speaker, name: P.v.people?.[l.speaker]?.name || l.name || '등장인물' });
    if (P.cast.size === 1 && !P.cast.has('hero') && P.v.people?.hero) P.cast.set('hero', {id:'hero', name:P.v.people.hero.name});
    const active = new Set(speakers.map(key));
    const cast = [...P.cast.entries()].sort(([a],[b]) => a === 'hero' ? -1 : b === 'hero' ? 1 : 0);
    return `<div class="st-cast ${cast.length > 2 ? 'multi' : ''}">${cast.map(([k,p]) => `<figure class="st-portrait ${active.has(k) ? 'speaking' : ''}">${P.faces[p.id] ? `<img src="${esc(P.faces[p.id])}" alt="${esc(p.name)}">` : sil()}<figcaption>${esc(p.name)}</figcaption></figure>`).join('')}</div>`;
  }
  function draw() {
    const el = document.getElementById('storyPlayer');
    if (!P) { el?.remove(); return; }
    const s = P.v.screens[P.i];
    if (s?.scene && s.scene !== P.scene) { P.scene = s.scene; P.cast.clear(); }
    const lines = P.reply ? P.reply : (s?.lines || []);
    const atChoice = !P.reply && s?.choice && !P.picked[s.choice.id + ':*'];
    const last = !atChoice && nextIndex(P.i) >= P.v.screens.length;
    const choices = atChoice ? `<div class="st-choices">${s.choice.options.map(o => `<button onclick="legendStory.choose(${arg(o.id)})">${esc(o.text)}</button>`).join('')}</div>` : '';
    const shown = P.v.screens.filter(visible).length, at = P.v.screens.slice(0, P.i + 1).filter(visible).length;
    el.innerHTML = `<div class="st-stage" ${P.cg ? `style="background-image:url('${P.cg}')"` : ''}>
      <div class="st-top"><span>${esc(P.v.title)} <small>${esc(P.v.event_id)}${P.scene ? ' · ' + esc(P.scene) : ''}${P.v.preview ? ' · 미리보기' : ''}</small></span><button onclick="legendStory.close()">✕</button></div>
      ${castHTML(lines)}
      <div class="st-box" onclick="${atChoice ? '' : 'legendStory.next()'}"><div class="st-lines">${lines.map(lineHTML).join('')}</div>${choices}
        <div class="st-foot"><small>${at}/${shown}</small>${atChoice ? '' : `<small>${last ? (P.v.preview ? '끝' : '눌러서 완료') : '눌러서 계속 ›'}</small>`}</div></div></div>`;
    el.querySelector('.st-box')?.scrollTo?.(0, 0);
  }
  async function next() {
    if (P.reply) { P.reply = null; }
    const j = nextIndex(P.i);
    if (j < P.v.screens.length) { P.i = j; return draw(); }
    return finish();
  }
  function choose(id) {
    const s = P.v.screens[P.i], o = s.choice.options.find(x => x.id === id);
    P.picks.push({ scene: s.choice.id, choice: id });
    P.picked[s.choice.id + ':' + id] = true; P.picked[s.choice.id + ':*'] = true;
    if (o?.reply?.length) { P.reply = o.reply; return draw(); }
    return next();
  }
  async function finish() {
    const v = P.v, picks = P.picks;
    P = null; draw();
    if (!v.preview) { await action('story', { action: 'complete', event: v.event_id, choices: picks }); if (data?.story?.pending?.some(x=>x.id===v.event_id)) autoBlocked=v.event_id; }
  }

  // ------------------------------------------------------------ story people on the relationship map (V37)
  // 스토리 모드에는 관계 수치가 없다: 분류별 고정 거리에 점선 테두리로 두고, 누르면 인물 정보만 보여 준다.
  const STORY_RING = { 가족: 82, 구단: 62, 선수: 62, 친구: 55, 전문가: 40, 지인: 45 };
  const SIL = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#293747"/><circle cx="60" cy="42" r="23" fill="#8494a5"/><path d="M14 120v-12a46 46 0 0 1 92 0v12z" fill="#8494a5"/></svg>');
  const storyFace = (p, cls) => `<img class="${cls}" src="${SIL}" data-story-img="${esc(p.portrait || '')}" data-story-face="${esc(p.source_id || p.character || p.id)}" data-story-age="${esc(p.age ?? '')}" alt="">`;
  async function hydrateStoryFaces() {
    for (const img of document.querySelectorAll('img[data-story-img]:not([data-done])')) {
      img.dataset.done = '1';
      const u = (img.dataset.storyImg && await imgURL(img.dataset.storyImg)) || await legendFaces.url(img.dataset.storyFace, img.dataset.storyAge ? Number(img.dataset.storyAge) : undefined);
      if (u) img.src = u;
    }
  }
  const SINCE = { start: '처음부터', roster: '같은 팀' };
  window.storyPerson = id => {
    const p = (data.story?.people || []).find(x => x.id === id);
    if (!p) return;
    dialog(`<div class="st-person">${storyFace(p, 'st-person-face')}<div><h2>${esc(p.name)}</h2>
      ${p.name_ko && p.name_ko !== p.name ? `<p class="muted">${esc(p.name_ko)}</p>` : ''}
      <p><span class="tag">${esc(p.category)}</span> ${p.job ? `<span class="tag">${esc(p.job)}</span>` : ''} ${p.status ? `<span class="tag">${esc(p.status)}</span>` : ''}</p>
      <p class="muted small">스토리 인물 · ${esc(SINCE[p.since] || p.since + ' 이후')} · 스토리 모드에서는 관계가 이야기로 정해지며 친밀도 등 수치는 쓰지 않습니다.</p></div></div>`);
    setTimeout(hydrateStoryFaces, 0);
  };
  const oldRelations = relations;
  relations = function () {
    let html = oldRelations();
    const people = data.story?.people || [];
    if (!people.length) return html;
    const bubbles = people.map(p => `<button class="bubble st-bubble" data-id="${esc(p.id)}" data-int="${STORY_RING[p.category] ?? 45}" data-resp="55"
      style="left:50%;top:50%;border-color:${CAT_COLOR[p.category] || CAT_COLOR.지인}" onclick="storyPerson(${arg(p.id)})">${storyFace(p, 'bubble-face')}<span>${esc(p.name)}</span></button>`).join('');
    const rows = people.map(p => `<button class="relation-person st-relation" onclick="storyPerson(${arg(p.id)})">${storyFace(p, 'relation-avatar')}<span class="relation-person-name"><b>${esc(p.name)}</b><small>${esc(p.category)}${p.job ? ' · ' + esc(p.job) : ''} · 스토리</small></span><span class="relation-values"><small>스토리</small><b>—</b></span><span></span><span></span></button>`).join('');
    html = html.replace(/(<div class="bubblemap">[\s\S]*?)(<\/div><\/section>)/, (m, a, b) => a + bubbles + b);
    html = html.replace('<h3>관계 목록</h3>', '<h3>스토리 인물</h3>' + rows + '<h3>관계 목록</h3>');
    setTimeout(hydrateStoryFaces, 0);
    return html;
  };

  // ------------------------------------------------------------ 선수 › 칭호 (스토리 칭호)
  if (!SCREENS.선수.칭호) {
    SCREENS.선수.칭호 = () => {
      const ts = data.story?.titles || [];
      return box('칭호', ts.length ? ts.map(x => `<div class="st-row"><div><b>${esc(x.name)}</b><small>${esc(x.date)} 획득</small></div></div>`).join('')
        : '<p class="muted">아직 얻은 칭호가 없습니다.</p>');
    };
  }

  // ------------------------------------------------------------ 축구 › 구단: 스태프 목록 (V37)
  const oldClubScreen = clubScreen;
  clubScreen = function (id) {
    let html = oldClubScreen(id);
    if (id !== data.career_market?.club_id) return html;
    return html.replace(/(<div class="club-head">[\s\S]*?<\/b>)(<\/div>)/, (m, a, b) => a + `<button class="st-staff-btn" onclick="legendStory.staff()">스태프</button>` + b);
  };

  window.legendStory = {
    tab: t => { storyTab = t; render(); },
    rtab: t => { reviewTab = t; render(); },
    rfilter: f => { reviewFilter = f; render(); },
    staff() {
      const list = (data.relationships || []).filter(r => r.group === 'CLUB');
      openSheet(() => ({ title: '구단 스태프 · ' + list.length + '명', body: list.length ? list.map(r => `<button class="relation-person" onclick="openPerson(${arg(r.id)})">${portrait(r.id, 'relation-avatar', r.name)}<span class="relation-person-name"><b>${esc(r.name)}</b><small>${esc(data.people_info?.[r.id]?.title || r.job || '')}</small></span><span class="relation-values"><small>친밀</small><b>${Math.round(r.intimacy || 0)}</b></span><span class="relation-values"><small>신뢰</small><b>${Math.round(r.trust || 0)}</b></span><span class="relation-values"><small>존중</small><b>${Math.round(r.respect || 0)}</b></span></button>`).join('') : '<p class="muted">구단 스태프 정보가 없습니다.</p>' }));
    },
    async play(id) { if(P || autoOpening) return; autoBlocked=null; try { await open(await api(`story/event/${encodeURIComponent(id)}`)); } catch (e) { alert(e.message); } },
    notice(i) {
      const n = (data.story?.notices || [])[i];
      if (!n) return;
      open({ event_id: n.id, title: n.title, preview: true, people: {}, cg: null,
        screens: n.lines.map(l => ({ lines: [l], choice: null, only: null })) });
    },
    async preview(id) { try { await open(await api(`story/event/${encodeURIComponent(id)}?preview=1`)); } catch (e) { alert(e.message); } },
    async diagnose(id) {
      try {
        const r = await api(`story/diagnose/${encodeURIComponent(id)}`);
        dialog(`<h2>${esc(id)} 판정</h2><p>지금 판정: <b>${esc(STATE[r.would_be] || r.would_be || '—')}</b> ${r.reason ? '· ' + esc(r.reason) : ''}</p>${r.note ? `<p class="muted">${esc(r.note)}</p>` : ''}`
          + table(['구분', '조건', '결과', '근거'], (r.rows || []).map(x => [x.kind === 'signal' ? '원문 조건' : '조건', esc(x.cond.requirement || x.cond.type), x.ok ? '충족' : x.ok === false ? '미충족' : '판정 불가', esc(x.why)])));
      } catch (e) { alert(e.message); }
    },
    next, choose, close: () => { if (P && !P.v.preview) autoBlocked=P.v.event_id; P = null; draw(); },
    async importPack() {
      try {
        const r = await legendStoryFiles.importPack();
        if (!r) return;
        alert(`스토리 그림 ${r.added}개, 스토리 데이터 ${r.data}개를 불러왔습니다.` + (r.data ? '\n스토리 데이터는 앱을 다시 열면 적용됩니다.' : ''));
        if (r.data && confirm('지금 다시 열까요?') && await legendSave.leave()) location.reload(); else if (typeof render === 'function' && data) render();
      } catch (e) { alert(e.message); }
    },
    async exportPack() {
      const f = await legendStoryFiles.exportPack();
      if (!f) return alert('저장된 스토리 팩이 없습니다.');
      legendFaces.offerFile(f, '스토리 데이터·CG·프로필 사진 팩입니다. 다른 기기에서 같은 버튼으로 불러오면 됩니다.');
    },
    async clearPack() { if (confirm('이 기기에 저장된 스토리 팩(데이터·그림)을 모두 지울까요?')) { const n = await legendStoryFiles.clear(); alert(`${n}개를 지웠습니다.`); render(); } },
  };
})();
