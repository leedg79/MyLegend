// 팀 전술 프리셋 12개 = 팀 스타일 4 × 전력 차 3. 슬라이더 값은 0..100, 50 = 중립(효과 없음).
// 스타일: 점유(build) / 역습(counter) / 강한 압박(press) / 안정 수비(solid)
// 전력 차: 우세(up) / 대등(even) / 열세(down). 우세하면 라인·압박을 올리고, 열세면 내려 앉아 간격을 좁힌다.
export const STYLES = {
  build:   { name: '점유', tempo: 42, line: 62, pressStart: 62, intensity: 55, passLength: 30, forward: 42, passRisk: 42, spacePass: 60, buildWidth: 60, compactness: 52, shot: 46, cross: 42, behind: 42, tackle: 50 },
  counter: { name: '역습', tempo: 64, line: 36, pressStart: 40, intensity: 55, passLength: 64, forward: 72, passRisk: 60, spacePass: 55, buildWidth: 45, compactness: 62, shot: 55, cross: 50, behind: 68, tackle: 50 },
  press:   { name: '강한 압박', tempo: 66, line: 68, pressStart: 76, intensity: 76, passLength: 52, forward: 58, passRisk: 54, spacePass: 52, buildWidth: 50, compactness: 56, shot: 52, cross: 50, behind: 55, tackle: 60 },
  solid:   { name: '안정 수비', tempo: 44, line: 34, pressStart: 38, intensity: 56, passLength: 56, forward: 50, passRisk: 34, spacePass: 46, buildWidth: 42, compactness: 72, shot: 44, cross: 48, behind: 50, tackle: 46 },
};
// 전력 차에 따른 가산(슬라이더 단위)
export const GAPS = {
  up:   { name: '우세', line: 6, pressStart: 6, tempo: 3, intensity: 3, shot: 5, passRisk: 4, compactness: -4, forward: 3 },
  even: { name: '대등' },
  down: { name: '열세', line: -8, pressStart: -8, tempo: -2, intensity: -2, shot: -3, passRisk: -5, compactness: 8, behind: 4, forward: -2 },
};
export const GAP_EDGE = 3;                       // 팀 평균 능력 차이가 이 값 이상이면 우세/열세
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const PRESETS = {};
for (const [sk, s] of Object.entries(STYLES)) for (const [gk, g] of Object.entries(GAPS)) {
  const t = {};
  for (const k of Object.keys(s)) if (k !== 'name') t[k] = clamp(s[k] + (g[k] ?? 0), 0, 100);
  for (const k of Object.keys(g)) if (k !== 'name' && !(k in t)) t[k] = clamp(50 + g[k], 0, 100);
  PRESETS[`${sk}-${gk}`] = { id: `${sk}-${gk}`, style: sk, gap: gk, name: `${s.name}·${g.name}`, tactic: t };
}

const avg = (ps, ks) => ps.reduce((s, p) => s + ks.reduce((q, k) => q + (p.attrs?.[k] ?? 50), 0) / ks.length, 0) / Math.max(1, ps.length);
const ALL = ['finishing', 'dribbling', 'passing', 'vision', 'tackling', 'marking', 'speed', 'stamina', 'strength', 'judgment', 'composure'];

/** 선수 구성(필드 10명 평균 능력)으로 스타일을 고르고, 상대와의 전력 차로 우세/대등/열세를 정한다. */
export function choosePreset(players, oppPlayers) {
  const f = players.slice(1).filter(p => p.attrs);
  const o = oppPlayers.slice(1).filter(p => p.attrs);
  const mine = avg(f, ALL), theirs = avg(o, ALL), diff = mine - theirs;
  const gap = diff >= GAP_EDGE ? 'up' : diff <= -GAP_EDGE ? 'down' : 'even';
  const tech = avg(f, ['passing', 'vision', 'firstTouch', 'technique', 'creativity']);
  const pace = avg(f, ['speed', 'accel']);
  const work = avg(f, ['stamina', 'pressing', 'determination']);
  const def = avg(f, ['tackling', 'marking', 'positioning', 'interception']);
  const score = {
    build: tech - 50 + (gap === 'up' ? 4 : 0),
    counter: pace - 50 + (gap === 'down' ? 6 : 0),
    press: work - 50 + (gap === 'up' ? 4 : 0) - (gap === 'down' ? 6 : 0),
    solid: def - 50 + (gap === 'down' ? 8 : 0) - (gap === 'up' ? 6 : 0),
  };
  // 약팀은 항상 내려 서서 역습(스타일 고정). 열세가 클수록 라인·압박 시작점을 더 내린다(최대 -10).
  const style = gap === 'down' ? 'counter' : Object.keys(score).sort((a, b) => score[b] - score[a])[0];
  const pr = PRESETS[`${style}-${gap}`];
  if (gap !== 'down') return { ...pr, diff: +diff.toFixed(1) };
  const extra = clamp(-diff - GAP_EDGE, 0, 10);
  const tactic = { ...pr.tactic, line: clamp(pr.tactic.line - extra, 0, 100), pressStart: clamp(pr.tactic.pressStart - extra, 0, 100), compactness: clamp(pr.tactic.compactness + extra / 2, 0, 100) };
  return { ...pr, tactic, diff: +diff.toFixed(1) };
}
