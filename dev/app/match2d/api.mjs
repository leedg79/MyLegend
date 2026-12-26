// LEGEND 2D 경기 — 엔진(engine/) 위에 얹는 얇은 계층.
// 선수 만들기(포메이션·역할·능력치), 전반/후반 진행, 이벤트 → 기록 집계, 지침 반영을 맡는다.
import './shim.mjs';
import { Match48 } from './engine/match48.mjs';
import { player } from './engine/engine.mjs';
import { lineup } from './engine/tactics.mjs';
import { applyAttrs } from './engine/core/attr.mjs';
import { setTactic } from './engine/core/settings.mjs';
import { ROLES, roleFor } from './roles.mjs';
import { physique43 } from './engine/match/match43.mjs';
import { AICoach } from './coach.mjs';
import { choosePreset, PRESETS } from './presets.mjs';

export const FLAGS = 'all,dabs,acc,dint,dmark,dpress,dpos,lead,gkabs,wshot';
export const DT = 0.05;
export const HALF = 45 * 60;            // 한 하프 = 시계 45분
export const STOP_MAX = 150;            // 추가시간 최대(초)

// 엔진 레이아웃 순서(core/tactics.mjs lineup) → 게임의 포지션 코드
export const FORM_SLOTS = {
  '433': ['GK', 'LB', 'LCB', 'RCB', 'RB', 'DM', 'LCM', 'RCM', 'LW', 'ST', 'RW'],
  '4231': ['GK', 'LB', 'LCB', 'RCB', 'RB', 'LDM', 'RDM', 'LW', 'AM', 'RW', 'ST'],
  '442': ['GK', 'LB', 'LCB', 'RCB', 'RB', 'LM', 'LCM', 'RCM', 'RM', 'LST', 'RST'],
};

// 지침(1~5, 3 = 역할 기본) → 엔진의 개인 성향(traits, -1..+1 가산)
export const INSTR = {
  shot: ['shot'], dribble: ['carry', 'takeOn'], passRisk: ['passRisk'], cross: ['cross'], tackle: ['tackle'], press: ['press'],
};
export const INSTR_STEP = 0.3;
export const DEFAULT_INSTR = { shot: 3, dribble: 3, passRisk: 3, cross: 3, tackle: 3, press: 3 };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const GK_KEYS = ['reflexes', 'diving', 'handling', 'gkPositioning', 'rushing', 'aerial', 'kickAccuracy', 'kickRange', 'distribution', 'composure', 'jump'];

export class Match2D {
  /**
   * cfg = { seed, teams:[{name, formation, players:[{id,code,name,callName,role,foot,mass,attrs,hero?}], tactic:{key:0..100}}, {...}], instr }
   * teams[0] 이 항상 오른쪽(+x)으로 공격한다. 주인공 팀을 teams[0] 에 둔다.
   */
  constructor(cfg) {
    this.cfg = cfg;
    process.env.F48 = FLAGS;
    const all = [];
    this.people = {};
    for (const t of [0, 1]) {
      const T = cfg.teams[t];
      const eng = lineup(t, T.formation, player);
      const slots = FORM_SLOTS[T.formation];
      eng.forEach((z, i) => {
        const code = slots[i];
        const person = T.players[i];
        this._wear(z, person);
        all.push(z);
      });
    }
    this.p = all;
    this.byId = Object.fromEntries(all.map(z => [z.id, z]));
    this.m = new Match48(all, all[0]);
    this.m.rng = cfg.seed >>> 0;
    this.hero = all.find(z => z.person?.hero) ?? null;
    // 팀 전술: 지정이 없으면 프리셋(스타일×전력 차)을 고른다. cfg.teams[t].preset 으로 직접 지정할 수도 있다.
    this.preset = [0, 1].map(t => {
      const T = cfg.teams[t];
      if (T.tactic) return { id: 'custom', name: '직접 지정', tactic: T.tactic };
      return (T.preset && PRESETS[T.preset]) || choosePreset(T.players, cfg.teams[1 - t].players);
    });
    this.baseTactic = this.preset.map(p => p.tactic);
    for (const t of [0, 1]) this.setTactics(t, this.baseTactic[t]);
    this.setInstr(cfg.instr ?? DEFAULT_INSTR);
    this.half = 1;
    this.halfStart = 0;
    this.stats = {};
    for (const z of all) this.stats[z.id] = newStats();
    this.timeline = [];       // 중요 사건(골, 슈팅, 카드 …)
    this.log = [];            // 분석용 이벤트(패스·슈팅·태클)
    this.pendingPass = null;
    this.lastPass = [null, null];  // 팀별 마지막 패스(도움 판정)
    this.poss = [0, 0];
    this.bench = [0, 1].map(t => [...(cfg.teams[t].bench ?? [])]);
    this.occ = all.map(z => ({ slot: z.id, side: z.team, idx: +z.id.split('-')[1], person: z.person.id, name: z.person.name, call: z.callName, from: 0, to: null, stats: null }));
    this.archive = [];
    this.over = false;
    this.ended = false;
    this._cursor = 0;
    this.coach = new AICoach(this);
    this._dist = Object.fromEntries(all.map(z => [z.id, 0]));
    this._last = Object.fromEntries(all.map(z => [z.id, [z.x, z.y]]));
  }

  _wear(z, person) {
    const attrs = { ...person.attrs, mass: person.mass ?? 75 };
    if (z.role === 'GK') for (const k of GK_KEYS) attrs[k] ??= 70;
    applyAttrs(z, { role: z.role, preferredFoot: person.foot ?? 'right', attributes: attrs });
    z.person = person;
    z.name = person.name;
    z.callName = person.callName ?? person.name;
    const r = roleFor(person.role, z.role);
    z.roleName = r.name;
    if (r.attackRole) z.attackRole = r.attackRole;
    if (r.defenseRole) z.defenseRole = r.defenseRole;
    z.traits = { ...(r.traits ?? {}) };
    z.baseTraits = { ...z.traits };
    if (person.hero) z.isHero = true;
  }

  setTactics(t, tactic) {
    for (const [k, v] of Object.entries(tactic)) setTactic(this.m, t, k, v);
  }

  // 주인공 지침(1~5). 3 = 역할 기본값
  setInstr(instr) {
    this.instr = { ...DEFAULT_INSTR, ...instr };
    if (!this.hero) return;
    const z = this.hero;
    z.traits = { ...z.baseTraits };
    for (const [k, keys] of Object.entries(INSTR)) {
      const s = (this.instr[k] ?? 3) - 3;
      if (!s) continue;
      for (const key of keys) z.traits[key] = (z.traits[key] ?? 0) + s * INSTR_STEP;
    }
  }

  get t() { return this.m.t; }
  get score() { return this.m.score; }
  get minute() {
    const sec = this.m.t - this.halfStart;
    return this.half === 1 ? sec / 60 : 45 + sec / 60;
  }

  // 한 스텝 진행. 하프 종료·경기 종료도 여기서 처리한다.
  step() {
    if (this.ended) return false;
    const m = this.m;
    const n = m.events.length;
    m.step();
    { const o = m.ball.owner != null ? this.byId[m.ball.owner] : null; if (o) this.poss[o.team] += DT; }
    this._collect(m.events.slice(n));
    if (this._cursor++ % 20 === 0) for (const z of this.p) {   // 이동 거리(초당 1회 표본)
      const l = this._last[z.id];
      this._dist[z.id] += Math.hypot(z.x - l[0], z.y - l[1]);
      l[0] = z.x; l[1] = z.y;
    }
    this.coach.tick();
    if (m.events.length > 3000) m.events.splice(0, m.events.length - 300);
    if (m.frames.length > 40) m.frames.length = 0;
    const el = m.t - this.halfStart;
    if (el >= HALF && (m.restart || el >= HALF + STOP_MAX) && !this.over) this._endHalf();
    return !this.ended;
  }

  // 교체: 같은 칸(선수 객체)에 새 선수의 능력치·역할을 입히고 체력을 채운다
  substitute(slotId, b) {
    const z = this.byId[slotId], oc = this.occ.find(o => o.slot === slotId && o.to == null);
    const min = Math.min(90, this.minute);
    oc.to = min; oc.stats = this.stats[slotId]; oc.dist = this._dist[slotId];
    this.archive.push(oc);
    this.stats[slotId] = newStats(); this._dist[slotId] = 0;
    this._wear(z, b);
    physique43(z);
    z.stam43 = 100; z.fat43 = 0; z.isHero = !!b.hero;
    this.occ.push({ slot: slotId, side: z.team, idx: oc.idx, person: b.id, name: b.name, call: b.callName, from: min, to: null, stats: null });
    if (this.hero === z && !b.hero) this.hero = null;
  }

  _endHalf() {
    const m = this.m;
    if (this.half === 1) {
      this.timeline.push({ type: 'halftime', minute: 45, score: [...m.score] });
      this.half = 2;
      this.halfStart = m.t;
      // 후반 킥오프: 팀 1 이 시작
      Object.assign(m.ball, { owner: null, vx: 0, vy: 0, z: 0, vz: 0, x: 52.5, y: 34 });
      m.intent = null;
      m.restart = { team: 1, x: 52.5, y: 34, kind: 'kickoff', until: m.t + 20 };
      this.halftimeAt = m.t;
    } else {
      this.timeline.push({ type: 'fulltime', minute: 90, score: [...m.score] });
      this.ended = true;
    }
  }

  _collect(events) {
    const m = this.m, min = +this.minute.toFixed(1), tl0 = this.timeline.length;
    for (const e of events) {
      const by = e.by ?? e.from ?? e.p;
      const z = by ? this.byId[by] : null;
      const S = z ? this.stats[z.id] : null;
      switch (e.type) {
        case 'pass': {
          if (!S) break;
          const pp = this.pendingPass;
          if (pp && pp.team === z.team) this._passResult(pp, true);       // 상대 터치 없이 이어진 패스
          else if (pp) this._passResult(pp, false);
          S.passes++;
          this.pendingPass = { from: z.id, to: e.to, t: e.t, team: z.team };
          this.log.push({ k: 'pass', t: e.t, m: min, from: z.id, to: e.to, fx: z.x, fy: z.y, tx: e.x, ty: e.y, loft: !!e.loft });
          break;
        }
        case 'control': {
          if (!S) break;
          S.touches++;
          const pp = this.pendingPass;
          if (pp && e.t - pp.t < 8) {
            if (z.team === pp.team) {
              if (z.id !== pp.from) this.lastPass[z.team] = { from: pp.from, to: z.id, t: e.t };
              this._passResult(pp, true, z);
            } else { this.stats[z.id].interceptions++; this._passResult(pp, false); }
            this.pendingPass = null;
          }
          break;
        }
        case 'shot': {
          if (!S) break;
          S.shots++;
          this._shot = { id: z.id, t: e.t, onTarget: false, x: z.x, y: z.y, team: z.team, min };
          const lp = this.lastPass[z.team];
          this._shot.assist = lp && lp.to === z.id && e.t - lp.t < 8 ? lp.from : null;
          if (this._shot.assist) this.stats[lp.from].keyPasses++;
          this._shotLog = { k: 'shot', t: e.t, m: min, id: z.id, x: z.x, y: z.y, team: z.team, on: false, xg: xgOf(z.x, z.y, z.team) };
          this.log.push(this._shotLog);
          this._shotTl = { type: 'shot', minute: min, id: z.id, team: z.team, onTarget: false };
          this.timeline.push(this._shotTl);
          break;
        }
        case 'goal': {
          const gz = this.byId[e.last];
          const scoringTeam = e.own ? 1 - gz.team : gz.team;
          const sh = this._shot;
          if (sh && e.t - sh.t < 6) this._markOn();
          if (!e.own && gz) {
            this.stats[gz.id].goals++;
            if (sh && sh.id === gz.id && sh.assist) this.stats[sh.assist].assists++;
            if (this.log.length) { const l = this.log.findLast(x => x.k === 'shot' && x.id === gz.id); if (l) l.goal = true; }
          } else if (gz) this.stats[gz.id].ownGoals++;
          this.timeline.push({ type: 'goal', minute: min, id: gz?.id, team: scoringTeam, own: !!e.own, assist: !e.own && sh?.assist || null, score: [...m.score] });
          break;
        }
        case 'save': {
          if (this._shot && e.t - this._shot.t < 4 && !this._shot.onTarget) { this._markOn(); if (S) S.saves++; }
          break;
        }
        case 'footHit': case 'slideStart': if (S && e.type === 'footHit') S.tackles++; break;
        case 'tackleFail': if (S) S.tackleFails++; break;
        case 'footMiss': case 'slideMiss': if (S) S.tackleFails++; break;
        case 'foul': if (S) S.fouls++; this.timeline.push({ type: 'foul', minute: min, id: z?.id, team: z?.team }); break;
        case 'clear': if (S) S.clearances++; break;
        case 'badTouch': if (S) S.badTouches++; break;
        case 'header': if (S && !e.def === false) S.headers++; break;
        default: break;
      }
    }
    for (let i = tl0; i < this.timeline.length; i++) this.timeline[i].t ??= +m.t.toFixed(1);
  }

  _passResult(pp, ok, rz) {
    if (ok) this.stats[pp.from].passesOk++;
    const l = this.log.findLast(x => x.k === 'pass' && x.from === pp.from && x.t === pp.t);
    if (l) { l.ok = ok; if (ok && rz) { l.to = rz.id; l.tx = rz.x; l.ty = rz.y; } }
  }
  _markOn() {
    const sh = this._shot; if (!sh || sh.onTarget) return;
    sh.onTarget = true; this.stats[sh.id].shotsOn++;
    if (this._shotLog) this._shotLog.on = true;
    if (this._shotTl) this._shotTl.onTarget = true;
  }

  // 한 장면(프레임) — 화면용. 선수 22명과 공.
  frame() {
    const m = this.m, b = m.ball;
    return { t: m.t, min: this.minute, half: this.half, score: [...m.score], ball: [b.x, b.y, b.z ?? 0, b.owner ?? null], p: this.p.map(z => [z.x, z.y]), restart: m.restart?.kind ?? null };
  }

  distance(id) { return this._dist[id] ?? 0; }

  summary() {
    const occupants = [...this.archive.map(o => ({ ...o, stats: { ...o.stats, distance: Math.round(o.dist ?? 0) } })),
      ...this.occ.filter(o => o.to == null).map(o => ({ ...o, to: Math.min(90, this.minute), stats: { ...this.stats[o.slot], distance: Math.round(this._dist[o.slot]) } }))];
    const out = { occupants, score: [...this.m.score], minutes: Math.round(this.minute), stats: {}, timeline: this.timeline, teams: [{}, {}] };
    for (const z of this.p) {
      const s = { ...this.stats[z.id], distance: Math.round(this._dist[z.id]) };
      out.stats[z.id] = s;
      const T = out.teams[z.team];
      for (const k of ['shots', 'shotsOn', 'passes', 'passesOk', 'tackles', 'tackleFails', 'fouls', 'goals', 'saves']) T[k] = (T[k] ?? 0) + s[k];
    }
    out.teams[0].preset = this.preset[0].name; out.teams[1].preset = this.preset[1].name;
    out.teams[0].poss = Math.round(this.poss[0]); out.teams[1].poss = Math.round(this.poss[1]);
    return out;
  }
}

export function newStats() {
  return { passes: 0, passesOk: 0, keyPasses: 0, touches: 0, shots: 0, shotsOn: 0, goals: 0, assists: 0, ownGoals: 0, tackles: 0, tackleFails: 0, interceptions: 0, fouls: 0, clearances: 0, saves: 0, badTouches: 0, headers: 0 };
}

// 슈팅 위치로 본 대략의 기대득점(분석 화면 표시용 근사식)
export function xgOf(x, y, team) {
  const gx = team === 0 ? 105 : 0;
  const dx = Math.abs(gx - x), dy = y - 34;
  const dist = Math.hypot(dx, dy);
  const ang = Math.atan2(7.32 * dx, dx * dx + dy * dy - 3.66 * 3.66);
  const a = Math.abs(ang);
  return clamp(0.02 + 0.5 * Math.min(1, a / 0.55) * Math.exp(-dist / 28), 0.01, 0.8);
}

export { ROLES };
