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
      const fin = f.cash == null ? null : f.cash > 50e6 ? '매우 안정' : f.cash > 15e6 ? '안정' : f.cash > 0 ? '보통' : '불안';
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
      <section class="panel fm-attrs">${cols}<p class="fm-legend muted tiny"><span><i class="seg-start"></i>시즌 시작</span><span><i class="seg-grow"></i>이번 시즌 성장</span><span>숫자를 누르면 TP 투자</span></p></section>
      <section class="panel fm-side">
        <div class="fm-ovr"><b>${p.ovr}</b><div><small>OVERALL</small><span>${data.ovr_exact != null ? data.ovr_exact.toFixed(2) : ''}</span></div><div class="fm-tp"><small>TP</small><b class="gold">${p.points.TP}</b></div></div>
        <div class="fm-side-grid"><div class="radar-box">${radar(data.hero_areas || {}, sc.areas || {}, 150)}</div>${pitch(posList.length ? posList : [p.role])}</div>
        <div class="fm-status"><span>컨디션 <b class="${h.condition < 70 ? 'warn' : ''}">${fmt(h.condition)}</b></span><span>피로 <b>${fmt(h.fatigue)}</b></span><span>전술 숙련 <b>${fam ?? '—'}%</b></span>${h.injury_days ? `<span>부상 <b class="warn">${h.injury_days}일</b></span>` : ''}</div>
        ${typeof skillChips === 'function' ? skillChips() : ''}
      </section></div>`;
  }
  SCREENS.선수.능력치 = fmAttributes;
})();
