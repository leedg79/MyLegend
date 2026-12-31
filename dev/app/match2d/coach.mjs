// AI 감독: 5분마다 상황을 보고 팀 전술 단계(-2..+2)를 조정하고 교체한다. 난수를 쓰지 않는다.
import { setTactic } from './engine/core/settings.mjs';

export const BASE = { tempo: 50, line: 50, pressStart: 55, intensity: 60 };
// 단계 1당 슬라이더 변화량(0..100 기준)
const PER = { tempo: 8, line: 6, pressStart: 6, intensity: 8 };
export const GROUP = { GK: 'gk', CB: 'def', FB: 'def', DLP: 'mid', DM: 'mid', CM: 'mid', AM: 'mid', W: 'att', ST: 'att' };
const MAX_SUBS = 5;

export class AICoach {
  constructor(g) {
    this.g = g;
    this.level = [0, 0];
    this.next = 5;                       // 다음 평가 시각(경기 분)
    this.subs = [0, 0];
    this.log = [];                       // {minute, team, kind, text}
    this.strength = [0, 1].map(t => g.p.filter(z => z.team === t).reduce((s, z) => s + (z.person?.rating ?? meanAttr(z)), 0) / 11);
  }

  // 목표 단계 — 점수차와 시간
  target(t, minute) {
    const g = this.g, diff = g.score[t] - g.score[1 - t];
    let L = 0;
    // 약팀은 처음부터 내려 서서 역습(프리셋). 실점했다고 라인을 올리지 않는다 — 강팀과 대등한 팀이 끝 무렵 극단적인 경우에만.
    const weak = this.strength[t] < this.strength[1 - t] - 1;
    if (diff === -1) L = !weak && minute >= 85 ? 1 : 0;
    else if (diff === -2) L = !weak && minute >= 80 ? 1 : 0;
    else if (diff <= -3) L = weak ? -1 : 0;           // 큰 점수차로 지면 약팀은 더 내려 서고, 강팀도 무리하지 않는다
    else if (diff === 1) L = minute >= 80 ? -2 : minute >= 70 ? -1 : 0;
    else if (diff === 2) L = minute >= 65 ? -1 : 0;
    else if (diff >= 3 && !this.g.needGoals) L = minute >= 60 ? -2 : minute >= 30 ? -1 : 0;   // 3골 차 이상 앞서면 힘을 뺀다(다득점 필요한 대회 제외)
    else if (diff >= 3) L = minute >= 65 ? -1 : 0;
    if (diff === 0 && minute >= 75 && this.strength[t] > this.strength[1 - t] + 1) L = 1;
    const men = g.men[t] - g.men[1 - t];          // 한 명 적으면 내려 서고, 많으면 밀어붙인다
    if (men < 0) L = Math.max(-2, Math.min(L, 0) - 1);
    else if (men > 0) L = Math.min(2, Math.max(L, 0) + 1);
    return L;
  }

  apply(t, L) {
    this.level[t] = L;
    const base = this.g.baseTactic[t] ?? {};
    for (const k of Object.keys(PER)) setTactic(this.g.m, t, k, (base[k] ?? BASE[k]) + PER[k] * L);
  }

  tick() {
    const g = this.g, minute = g.minute;
    if (g.half === 1 && minute < this.next) return;
    if (g.half === 2 && minute < this.next) return;
    this.next = Math.floor(minute / 5) * 5 + 5;
    for (const t of [0, 1]) {
      if (minute >= 30) {                 // 전술 변경은 30분부터
        const L = this.target(t, minute);
        if (L !== this.level[t]) {
          this.apply(t, L);
          this.log.push({ minute: Math.round(minute), team: t, kind: 'tactic', level: L });
          g.timeline.push({ type: 'tactic', minute: +minute.toFixed(1), team: t, level: L, t: +g.m.t.toFixed(1) });
        }
      }
      this.substitutions(t, minute);
    }
  }

  groupOf(z) { return GROUP[z.role] ?? 'mid'; }

  substitutions(t, minute) {
    const g = this.g, bench = g.bench[t];
    if (!bench.length || this.subs[t] >= MAX_SUBS || minute < 46) return;
    const diff = g.score[t] - g.score[1 - t];
    const field = g.p.filter(z => z.team === t && z.role !== 'GK' && !z.out);
    const energy = z => z.stam43 ?? 100;
    const tired = field.filter(z => (z.isHero ? energy(z) < 30 : minute >= 55 && energy(z) < 40)).sort((a, b) => energy(a) - energy(b));
    let done = 0;
    const take = (grp) => {
      let i = bench.findIndex(b => b.group === grp);
      if (i < 0) i = bench.findIndex(b => b.group !== 'gk');
      return i < 0 ? null : bench.splice(i, 1)[0];
    };
    for (const z of tired) {
      if (done >= 2 || this.subs[t] >= MAX_SUBS) break;
      const b = take(this.groupOf(z)); if (!b) break;
      this.doSub(z, b, z.isHero ? '체력 저하' : '체력 저하'); done++;
    }
    // 상황 교체
    if (done < 2 && this.subs[t] < MAX_SUBS) {
      if (diff < 0 && minute >= (this.strength[t] < this.strength[1 - t] - 1 ? 999 : diff === -1 ? 85 : 75) && bench.some(b => b.group === 'att')) {
        const out = field.filter(z => !z.isHero && !z.out && this.groupOf(z) === 'mid' && (z.role === 'DM' || z.role === 'DLP' || z.role === 'CM'))
          .sort((a, b) => energy(a) - energy(b))[0];
        if (out) { const b = take('att'); if (b) { this.doSub(out, b, '추격'); done++; } }
      } else if (diff > 0 && minute >= 75 && bench.some(b => b.group === 'def')) {
        const out = field.filter(z => !z.isHero && !z.out && this.groupOf(z) === 'att').sort((a, b) => energy(a) - energy(b))[0];
        if (out) { const b = take('def'); if (b) { this.doSub(out, b, '지키기'); done++; } }
      }
    }
  }

  // 부상 등으로 바로 교체해야 할 때. 같은 포지션군 우선. 교체할 수 없으면 false.
  forceSub(z, why) {
    const t = z.team, bench = this.g.bench[t];
    if (!bench.length || this.subs[t] >= MAX_SUBS) return false;
    const grp = this.groupOf(z);
    let i = bench.findIndex(b => b.group === grp);
    if (i < 0 && grp !== 'gk') i = bench.findIndex(b => b.group !== 'gk');
    if (i < 0) return false;
    this.doSub(z, bench.splice(i, 1)[0], why);
    return true;
  }

  doSub(z, b, why) {
    const g = this.g, t = z.team, outName = z.callName, wasHero = !!z.isHero;
    g.substitute(z.id, b);
    this.subs[t]++;
    g.timeline.push({ type: 'sub', id: z.id, inId: b.id, minute: +g.minute.toFixed(1), team: t, out: outName, in: b.callName, why, hero: wasHero, t: +g.m.t.toFixed(1) });
  }
}

function meanAttr(z) {
  const a = z.person?.attrs; if (!a) return 70;
  const v = Object.values(a).filter(x => typeof x === 'number');
  return v.reduce((s, x) => s + x, 0) / Math.max(1, v.length);
}
