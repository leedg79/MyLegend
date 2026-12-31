// 팀 전술 프리셋 12개 = 팀 스타일 4 × 전력 차 3. 슬라이더 값은 0..100, 50 = 중립(효과 없음).
// 스타일: 점유(build) / 역습(counter) / 강한 압박(press) / 안정 수비(solid)
// 전력 차: 우세(up) / 대등(even) / 열세(down). 우세하면 라인·압박을 올리고, 열세면 내려 앉아 간격을 좁힌다.
export const STYLES = {
  build:   { name: '점유', tempo: 40, line: 50, pressStart: 70, intensity: 64, passLength: 28, forward: 40, passRisk: 40, spacePass: 58, buildWidth: 68, compactness: 52, shot: 46, cross: 44, behind: 40, tackle: 50 },
  gegenbuild: { name: '전방 압박·점유', tempo: 40, line: 72, pressStart: 80, intensity: 74, passLength: 28, forward: 42, passRisk: 42, spacePass: 58, buildWidth: 62, compactness: 54, shot: 48, cross: 44, behind: 42, tackle: 56 },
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
import { decide } from './aimanager.mjs';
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

/** 선수 구성·상대와의 전력 차·상대 포메이션으로 AI 감독이 스타일·롤 선호를 정한다. */
export function choosePreset(players, oppPlayers, oppFormation) {
  const f = players.slice(1).filter(p => p.attrs);
  const o = oppPlayers.slice(1).filter(p => p.attrs);
  const mine = avg(f, ALL), theirs = avg(o, ALL), diff = mine - theirs;
  const gap = diff >= GAP_EDGE ? 'up' : diff <= -GAP_EDGE ? 'down' : 'even';
  const d = decide(players, oppPlayers, gap, oppFormation);       // 스타일·롤 선호·제공권(aimanager.mjs)
  const pr = PRESETS[`${d.style === 'gegen' ? 'press' : d.style}-${gap}`];
  let tactic = { ...pr.tactic };
  tactic.cross = clamp((tactic.cross ?? 50) + d.crossAdd, 0, 100);
  if (gap === 'down') {                                           // 열세가 클수록 라인·압박 시작점을 더 내린다(최대 -10)
    const extra = clamp(-diff - GAP_EDGE, 0, 10);
    tactic = { ...tactic, line: clamp(tactic.line - extra, 0, 100), pressStart: clamp(tactic.pressStart - extra, 0, 100), compactness: clamp(tactic.compactness + extra / 2, 0, 100) };
  }
  return { ...pr, tactic, style: d.style, rolePrefs: d.prefs, diff: +diff.toFixed(1) };
}
