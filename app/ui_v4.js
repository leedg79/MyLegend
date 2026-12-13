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
