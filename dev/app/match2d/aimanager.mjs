// AI 감독의 경기 전 대응 로직: 스타일(4종) · 포메이션(상성) · 롤 선호 · 상대 제공권에 따른 크로스/돌파 비중.
// 스타일: counter(약팀: 내려 앉아 역습) · build(점유: 중립 라인·강한 압박·느린 템포·짧은 패스·넓은 폭·윙백 가담)
//        · gegenbuild(전방 압박+높은 라인+느린 템포+짧은 패스로 상대를 가둠) · gegen(전방 압박+높은 라인+빠른 역습)
// 엔진 포메이션은 433 · 4231 · 442 뿐이라 3-5-2 · 5-3-2 · 다이아몬드 · 4-1-1-1 은 아직 고르지 못한다(수비형 MF/풀백 롤로 비슷한 효과를 냄).
const avg = (ps, ks) => ps.length ? ps.reduce((s, p) => s + ks.reduce((q, k) => q + (p.attrs?.[k] ?? 60), 0) / ks.length, 0) / ps.length : 60;
const field = ps => ps.filter(p => p.attrs && p.code !== 'GK' && p.role !== 'GK').slice(0, 10);

/** 상대 포메이션에 대한 상성: 433 ← 442, 442 ← (3-5-2 대신 가장 가까운) 4231, 4231 ← 433. */
export const COUNTER_FORM = { '433': '442', '442': '4231', '4231': '433' };
export function chooseFormation(oppFormation) { return COUNTER_FORM[oppFormation] ?? '433'; }

/** 스타일 선택. gap: 'up' | 'even' | 'down'. 약팀은 항상 역습(내려 서기). */
export function chooseStyle(players, gap) {
  const f = field(players);
  const tech = avg(f, ['passing', 'vision', 'firstTouch', 'technique']);
  const pace = avg(f, ['speed', 'accel']);
  const work = avg(f, ['stamina', 'pressing', 'determination']);
  if (gap === 'down') return 'counter';
  const sc = { build: tech - 50 + (gap === 'up' ? 3 : 0), gegenbuild: Math.min(tech, work) - 50 + (gap === 'up' ? 4 : 0), gegen: Math.min(pace, work) - 50 };
  return Object.keys(sc).sort((a, b) => sc[b] - sc[a])[0];
}

// 스타일별 롤 선호(점수 가산). 키는 '엔진포지션.롤' 또는 '엔진포지션.롤@L|R'(그 쪽 자리만).
const PREF = {
  counter: { 'DM.anchor': 1.4, 'DM.ballwinner': 1.0, 'CM.carrilero': 1.2, 'CM.ballwinner': 1.0, 'FB.fb': 1.0, 'W.dw': .6, 'ST.runner': 1.0, 'CB.cb': .8 },
  build: { 'FB.wb': 1.8, 'DM.dlp': 1.6, 'CM.ap': 1.0, 'CM.mezzala': .6, 'CB.bpd': 1.0 },
  gegenbuild: { 'DM.ballwinner': 1.0, 'CM.bbm': 1.3, 'CM.ap': .8, 'ST.pf': 1.6, 'FB.wb': 1.0, 'CB.bpd': .8 },
  gegen: { 'ST.pf': 1.6, 'CM.ballwinner': 1.2, 'CM.bbm': 1.2, 'ST.runner': .8, 'W.ifwd': .6, 'DM.ballwinner': .8 },
};
// 상대가 강하거나(수비 보강) 투톱이면: 수비형 MF 가 내려가 3백처럼 서고, 한쪽 풀백은 안쪽(인버티드), 반대쪽 풀백은 수비 전담.
const DEF_STRUCT = { 'DM.anchor': 1.5, 'FB.ifb@L': 1.4, 'FB.fb@R': 1.6, 'FB.wb': -1.6, 'FB.iwb': -1.0 };

/** 제공권: 우리 ST 헤더가 상대 CB 보다 뚜렷이 좋으면 크로스 위주, 아니면 윙어 돌파·컷백. → {prefs, cross}(슬라이더 가산). */
function aerial(own, opp) {
  const st = own.filter(p => p.code && /ST/.test(p.code) || p.role === 'ST'), cb = opp.filter(p => p.code && /CB/.test(p.code) || p.role === 'CB');
  const a = avg(st, ['heading', 'strength']), d = avg(cb, ['heading', 'jump']);
  if (a > d + 5) return { prefs: { 'ST.target': 1.3, 'W.w': 1.2 }, cross: 10 };
  if (a < d - 5) return { prefs: { 'W.iw': .8, 'W.ifwd': .8, 'W.w': -.4 }, cross: -10 };
  return { prefs: {}, cross: 0 };
}

/** 한 팀의 AI 감독 결정: {style, prefs, crossAdd}. oppFormation 은 상대 포메이션. */
export function decide(own, opp, gap, oppFormation) {
  const style = chooseStyle(own, gap);
  const prefs = { ...PREF[style] };
  const f = field(own), of = field(opp);
  const strongOpp = gap === 'down' || oppFormation === '442' || of.filter(p => p.code && /ST/.test(p.code)).length >= 2;
  if (strongOpp && (gap === 'down' || style !== 'build')) for (const [k, v] of Object.entries(DEF_STRUCT)) prefs[k] = (prefs[k] ?? 0) + v;
  const a = aerial(f, of);
  for (const [k, v] of Object.entries(a.prefs)) prefs[k] = (prefs[k] ?? 0) + v;
  return { style, prefs, crossAdd: a.cross };
}
