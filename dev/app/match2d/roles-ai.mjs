// AI 감독의 롤 배정: 포메이션 슬롯마다 후보 롤의 (선수 능력 적합도 + 주 발 조건) 점수에서 같은 팀 다른 롤과 구역이 겹치는 만큼 뺀다.
import { ROLES } from './roles.mjs?v=m2d69';

const OPPOSITE_FOOT = new Set(['ifwd', 'iw', 'ifb', 'iwb']);   // 반대발이면 안쪽으로 접기 쉬움
const SAME_FOOT = new Set(['w', 'wb', 'fb']);
const mirror = (lane, side) => (side === 'R' ? 11 - lane : lane);

/** 두 롤(각각 {def, side}) 구역이 겹치는 정도 0..1 — 레인 경로와 세로 범위를 함께 본다. */
export function zoneOverlap(a, b) {
  const xo = Math.max(0, Math.min(a.def.zone.x[1], b.def.zone.x[1]) - Math.max(a.def.zone.x[0], b.def.zone.x[0]));
  const xr = xo / Math.min(a.def.zone.x[1] - a.def.zone.x[0], b.def.zone.x[1] - b.def.zone.x[0]);
  if (xr <= 0) return 0;
  let s = 0;
  for (let i = 0; i < 4; i++) {
    const d = Math.abs(mirror(a.def.zone.lane[i], a.side) - mirror(b.def.zone.lane[i], b.side));
    s += Math.max(0, 1 - d / (a.def.zone.tol + b.def.zone.tol + 1));
  }
  return (s / 4) * xr;
}

const fit = (def, attrs) => def.key.length ? def.key.reduce((s, k) => s + (attrs?.[k] ?? 60), 0) / def.key.length : 60;

/**
 * slots: [{ engineRole, side:'L'|'R'|'C', foot, attrs, backs, fixedId? }] (한 팀, 필드 10명 + GK)
 * 반환: 슬롯마다 롤 id. fixedId(이미 정해진 롤, 예: 주인공)는 그대로 두고 겹침 계산에만 쓴다.
 */
export function pickRoles(slots, backs = 4, prefs = null) {
  const out = new Array(slots.length).fill(null), placed = [];
  slots.forEach((s, i) => { if (s.fixedId && ROLES[s.engineRole]?.[s.fixedId]) { out[i] = s.fixedId; placed.push({ def: ROLES[s.engineRole][s.fixedId], side: s.side }); } });
  const order = ['CB', 'DLP', 'DM', 'CM', 'FB', 'W', 'AM', 'ST', 'GK'];
  const idx = slots.map((_, i) => i).filter(i => out[i] == null).sort((a, b) => order.indexOf(slots[a].engineRole) - order.indexOf(slots[b].engineRole));
  for (const i of idx) {
    const s = slots[i], group = ROLES[s.engineRole] ?? {};
    let best = null, bs = -1e9;
    const first = Object.keys(group)[0];
    for (const [id, def] of Object.entries(group)) {
      if (def.backs && def.backs !== backs) continue;
      let sc = (fit(def, s.attrs) - 60) * .12;
      const sideFoot = s.side === 'L' ? 'right' : 'left';           // 왼쪽 자리에서 오른발 = 안쪽으로 접는 발
      if (OPPOSITE_FOOT.has(id)) sc += (s.foot === sideFoot && s.side !== 'C' ? 1.2 : -1.2);
      if (SAME_FOOT.has(id) && s.side !== 'C') sc += (s.foot !== sideFoot ? .8 : -.2);
      if (id === first) sc += .6;
      if (prefs) sc += (prefs[`${s.engineRole}.${id}`] ?? 0) + (s.side !== 'C' ? (prefs[`${s.engineRole}.${id}@${s.side}`] ?? 0) : 0);   // AI 감독 선호(스타일·상대)                                    // 기본 롤 선호(특수 롤은 능력이 받쳐 줄 때만)
      let ov = 0;
      for (const p of placed) ov += zoneOverlap({ def, side: s.side }, p) * (p.def === def ? 2 : 1);
      sc -= ov * 2.4;
      if (sc > bs) { bs = sc; best = id; }
    }
    out[i] = best ?? first;
    placed.push({ def: group[out[i]], side: s.side });
  }
  return out;
}
