// LEGEND 2D 경기 — 엔진(engine/) 위에 얹는 얇은 계층.
// 선수 만들기(포메이션·역할·능력치), 전반/후반 진행, 이벤트 → 기록 집계, 지침 반영을 맡는다.
import './shim.mjs';
import { TakeOnStats } from './takeon-stats.mjs?v=strict1228';
import { Match48 } from './engine/match48.mjs';
import { player } from './engine/engine.mjs';
import { lineup } from './engine/tactics.mjs';
import { applyAttrs } from './engine/core/attr.mjs';
import { setTactic } from './engine/core/settings.mjs';
import { ROLES, roleFor } from './roles.mjs?v=m2d75';
import { pickRoles } from './roles-ai.mjs?v=m2d75';
import { physique43 } from './engine/match/match43.mjs';
import { AICoach } from './coach.mjs';
import { choosePreset, PRESETS } from './presets.mjs';

export const FLAGS = 'all,dabs,acc,dint,dmark,dpress,dpos,lead,gkabs,wshot,bdir,snap,reflex,gkup,swr,dview,gkb,crnd,otp,tmlane,pre,pat,trap,fpl,box3,gkfix,fastT,sprint,gk1,dsprint,dl8,plong,safe2,cbcap,gk1v1,plan,drib2,rzone,sblock,escape,lineup,clr3,edgepass,fkform,corner,run,mrange,gk3,gk4,boxdef,ppath,thrfm,fkwall,thrtk,thrmk,fin75,gkbody,gkprob,gkaim,shacc,shpc,lsrad,gkdef,sdef,dacc,cover2,fdrop';
export const DT = 0.05;
const INJ_FOUL = 0.025;                 // 파울 한 번당 피해 선수의 부상 확률
export const HALF = 45 * 60;            // 한 하프 = 시계 45분
export const STOP_MAX = 150;            // 추가시간 최대(초)

// 엔진 레이아웃 순서(core/tactics.mjs lineup) → 게임의 포지션 코드
export const FORM_SLOTS = {
  '433': ['GK', 'LB', 'LCB', 'RCB', 'RB', 'DM', 'LCM', 'RCM', 'LW', 'ST', 'RW'],
  '4231': ['GK', 'LB', 'LCB', 'RCB', 'RB', 'LDM', 'RDM', 'LW', 'AM', 'RW', 'ST'],
  '442': ['GK', 'LB', 'LCB', 'RCB', 'RB', 'LM', 'LCM', 'RCM', 'RM', 'LST', 'RST'],
  '352': ['GK', 'LCB', 'CB', 'RCB', 'LWB', 'LCM', 'DM', 'RCM', 'RWB', 'LST', 'RST'],
  '532': ['GK', 'LWB', 'LCB', 'CB', 'RCB', 'RWB', 'LCM', 'DM', 'RCM', 'LST', 'RST'],
  '442d': ['GK', 'LB', 'LCB', 'RCB', 'RB', 'DM', 'LCM', 'RCM', 'AM', 'LST', 'RST'],
  '4411': ['GK', 'LB', 'LCB', 'RCB', 'RB', 'LM', 'LCM', 'RCM', 'RM', 'AM', 'ST'],
  '433d': ['GK', 'LB', 'LCB', 'RCB', 'RB', 'LDM', 'RDM', 'CM', 'LW', 'ST', 'RW'],
  '4231d': ['GK', 'LB', 'LCB', 'RCB', 'RB', 'LDM', 'RDM', 'LW', 'AM', 'RW', 'ST'],
  '424': ['GK', 'LB', 'LCB', 'RCB', 'RB', 'LCM', 'RCM', 'LW', 'LST', 'RST', 'RW'],
};

// 지침(1~5, 3 = 역할 기본) → 엔진의 개인 성향(traits, -1..+1 가산)
export const INSTR = {
  shot: { shot: 1 }, dribble: { carry: 1, takeOn: 1 }, press: { press: 1 },
  attack: { attack: 1.6, defWork: -1.6, hold: -.8 },   // 1 = 수비형(거의 안 올라감) · 5 = 공격에만 머무름(수비 가담 없음)
  width: { width: 1 },                                  // 1 좁게 · 2 중간 · 3 넓게 (위치 폭)
};
export const INSTR_STEP = { shot: .2, dribble: .2, press: .2, attack: .3, width: .5 };
export const INSTR_MID = { shot: 3, dribble: 3, press: 3, attack: 3, width: 2 };
export const DEFAULT_INSTR = { shot: 3, dribble: 3, press: 3, attack: 3, width: 2 };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const GK_KEYS = ['reflexes', 'diving', 'handling', 'gkPositioning', 'rushing', 'aerial', 'kickAccuracy', 'kickRange', 'distribution', 'composure', 'jump'];

export class Match2D {
  /**
   * cfg = { seed, teams:[{name, formation, players:[{id,code,name,callName,role,foot,mass,attrs,hero?}], tactic:{key:0..100}}, {...}], instr }
   * teams[0] 이 항상 오른쪽(+x)으로 공격한다. 주인공 팀을 teams[0] 에 둔다.
   */
  constructor(cfg) {
    this.cfg = cfg;
    process.env.F48 = (FLAGS + (process.env.XF ? ',' + process.env.XF : '')).split(',').filter(f => !(process.env.XOFF || '').split(',').includes(f)).join(',');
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
    this.m = new Match48([...all], all[0]);   // 엔진은 복사본을 쓴다(퇴장 시 엔진 배열에서만 뺀다)
    this.needGoals = !!cfg.needGoals;   // 토너먼트·예선처럼 다득점이 필요한 경기면 true
    this.m.rng = cfg.seed >>> 0;
    this.hero = all.find(z => z.person?.hero) ?? null;
    // 팀 전술: 지정이 없으면 프리셋(스타일×전력 차)을 고른다. cfg.teams[t].preset 으로 직접 지정할 수도 있다.
    this.preset = [0, 1].map(t => {
      const T = cfg.teams[t];
      if (T.tactic) return { id: 'custom', name: '직접 지정', tactic: T.tactic };
      return (T.preset && PRESETS[T.preset]) || choosePreset(T.players, cfg.teams[1 - t].players, cfg.teams[1 - t].formation);
    });
    this.baseTactic = this.preset.map(p => p.tactic);
    for (const t of [0, 1]) this.setTactics(t, this.baseTactic[t]);
    this.setInstr(cfg.instr ?? DEFAULT_INSTR);
    this.half = 1;
    this.halfStart = 0;
    this.stats = {};
    for (const z of all) this.stats[z.id] = newStats();
    this.takeOns = new TakeOnStats(this);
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
    this._rs = ((cfg.seed >>> 0) ^ 0x9e3779b9) >>> 0;   // 카드·부상 전용 난수(엔진 난수열과 분리)
    this.cards = {}; this.men = [11, 11]; this.heroOut = null; this._injT = 0;
    this._assignAiRoles();
    this.coach = new AICoach(this);
    this.m.oppGap = [0, 1].map(t => this.coach.strength[1 - t] - this.coach.strength[t]);   // 상대가 강할수록 +(수비 후퇴 폭)
    this._dist = Object.fromEntries(all.map(z => [z.id, 0]));
    this._last = Object.fromEntries(all.map(z => [z.id, [z.x, z.y]]));
  }

  _applyRole(z, id) {
    const r = roleFor(id, z.role);
    z.roleName = r.name; z.roleId = r.id;
    z.attackRole = r.attackRole; z.defenseRole = r.defenseRole;
    z.baseTraits = { ...(r.traits ?? {}) };
    z.traits = { ...z.baseTraits };
    z.pm = ['dlp', 'bpd', 'ap', 'wp', 'treq'].includes(r.id);
  }

  // AI 감독: 롤이 정해지지 않은 선수에게 능력·주 발·구역 겹침을 보고 롤을 배정한다(주인공은 그대로)
  _assignAiRoles() {
    for (const t of [0, 1]) {
      const zs = this.p.filter(z => z.team === t);
      const slots = zs.map(z => {
        const hy = t ? 68 - z.home.y : z.home.y;
        return { engineRole: z.role, side: Math.abs(hy - 34) < 5 ? 'C' : hy < 34 ? 'L' : 'R', foot: z.person?.foot ?? 'right', attrs: z.person?.attrs, fixedId: z.person?.hero || z.person?.role ? z.roleId : null };
      });
      const ids = pickRoles(slots, ['352', '532'].includes(this.cfg.teams[t].formation) ? 3 : 4, this.preset[t]?.rolePrefs);
      zs.forEach((z, i) => { if (!slots[i].fixedId && z.role !== 'GK') this._applyRole(z, ids[i]); });
    }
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
    z.roleId = r.id;
    if (r.attackRole) z.attackRole = r.attackRole;
    if (r.defenseRole) z.defenseRole = r.defenseRole;
    z.traits = { ...(r.traits ?? {}) };
    z.baseTraits = { ...z.traits };
    z.pm = ['dlp', 'bpd', 'regista', 'ap', 'roaming'].includes(person.role);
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
      const s = (this.instr[k] ?? INSTR_MID[k]) - INSTR_MID[k];
      if (!s) continue;
      for (const [key, f] of Object.entries(keys)) z.traits[key] = (z.traits[key] ?? 0) + s * INSTR_STEP[k] * f;
    }
  }

  // 주인공 역할 교체(역할이 기본 성향을 정하고, 지침은 그 위에 얹힌다)
  setHeroRole(id) {
    const z = this.hero;
    if (!z) return;
    const r = roleFor(id, z.role);
    z.roleName = r.name;
    z.roleId = r.id;
    z.attackRole = r.attackRole;
    z.defenseRole = r.defenseRole;
    z.baseTraits = { ...(r.traits ?? {}) };
    z.pm = ['dlp', 'bpd', 'regista', 'ap', 'roaming'].includes(r.id);
    this.setInstr(this.instr);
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
    const n = m.events.length, prior = m.owner;
    this.takeOns.before(prior);
    m.step();
    this.takeOns.after(prior, m.events.slice(n));
    { const o = m.ball.owner != null ? this.byId[m.ball.owner] : null; if (o) this.poss[o.team] += DT; }
    this._collect(m.events.slice(n));
    if (this._cursor++ % 20 === 0) for (const z of this.p) {   // 이동 거리(초당 1회 표본)
      if (z.out) continue;
      const l = this._last[z.id];
      this._dist[z.id] += Math.hypot(z.x - l[0], z.y - l[1]);
      l[0] = z.x; l[1] = z.y;
    }
    { const sl = this._shotLog; if (sl && !sl.res && m.t - sl.t > .08 && m.t - sl.t < 2.5) { const lz = this.byId[m.ball.last]; if (lz && lz.team !== sl.team && lz.role !== 'GK') sl.res = 'block'; } }
    this.coach.slack();
    this.coach.tick();
    this._hazard();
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
    if (this.takeOns.active?.id === slotId) this.takeOns.reset();
    if (this.pendingPass?.from === slotId) this.pendingPass = null;
    if (this.takeOns.loose?.id === slotId) this.takeOns.loose = null;
    oc.to = min; oc.stats = this.stats[slotId]; oc.dist = this._dist[slotId];
    this.archive.push(oc);
    this.stats[slotId] = newStats(); this._dist[slotId] = 0;
    this._wear(z, b);
    physique43(z);
    z.stam43 = 100; z.fat43 = 0; z.isHero = !!b.hero;
    this.occ.push({ slot: slotId, side: z.team, idx: oc.idx, person: b.id, name: b.name, call: b.callName, from: min, to: null, stats: null });
    if (this.hero === z && !b.hero) this.hero = null;
  }

  // 분석 화면용: 지금까지의 누적 기록(시간 동기화에 쓰는 스냅샷)
  snapshot() {
    const K = ['goals', 'assists', 'shots', 'shotsOn', 'passes', 'passesOk', 'keyPasses', 'tackles', 'tackleFails', 'interceptions', 'fouls', 'yellows', 'reds', 'saves', 'dribbles', 'dribbleSuccess', 'dribbleFailed', 'dribbleFouled', 'dribbleLost', 'possessionLost', 'clearances', 'fouled', 'xg', 'xa', 'corners'];
    const sm = this.summary(), stats = {};
    for (const [id, st] of Object.entries(sm.stats)) { const o = {}; for (const k of K) o[k] = st[k] ?? 0; o.distance = st.distance ?? 0; stats[id] = o; }
    const sig = this.archive.length + ':' + this.occ.length;
    let occ = null;
    if (sig !== this._occSig) {   // 선수 구성이 바뀐 때만 명단을 같이 보낸다
      this._occSig = sig;
      occ = sm.occupants.map(o => ({ side: o.side, idx: o.idx, slot: o.slot, person: o.person, name: o.name, call: o.call, from: o.from, to: o.cur ? null : o.to, stats: o.cur ? null : Object.fromEntries(K.concat('distance').map(k => [k, o.stats?.[k] ?? 0])) }));
    }
    return { t: +this.m.t.toFixed(1), stats, teams: sm.teams, occ };
  }

  _rand() { this._rs = (Math.imul(this._rs, 1664525) + 1013904223) >>> 0; return this._rs / 4294967296; }

  // 파울 → 경고/퇴장. 골키퍼는 제외. 경고 2장이면 퇴장.
  _discipline(z, e, min) {
    if (z.role === 'GK') return;
    const pen = !!e.penalty, r = this._rand();
    const pRed = pen ? 0.03 : 0.004, pYel = pen ? 0.5 : 0.10;
    if (r < pRed) return this._card(z, 'red', min, false);
    if (r < pRed + pYel) {
      const n = this.cards[z.id] = (this.cards[z.id] ?? 0) + 1;
      this.stats[z.id].yellows++;
      this._card(z, n >= 2 ? 'red' : 'yellow', min, n >= 2);
    }
  }
  _card(z, kind, min, second) {
    this.timeline.push({ type: 'card', kind, second, minute: min, id: z.id, team: z.team, call: z.callName, hero: !!z.isHero });
    if (kind === 'red') { this.stats[z.id].reds++; this._leave(z, min, 'red'); }
  }
  // 교체 없이 그라운드를 떠난다(퇴장, 교체 불가 부상). 엔진 선수 목록에서 빼면 남은 10명으로 경기가 이어진다.
  _leave(z, min, why) {
    const oc = this.occ.find(o => o.slot === z.id && o.to == null);
    if (this.takeOns.active?.id === z.id) this.takeOns.reset();
    if (this.pendingPass?.from === z.id) this.pendingPass = null;
    if (this.takeOns.loose?.id === z.id) this.takeOns.loose = null;
    oc.to = Math.min(90, this.minute); oc.stats = this.stats[z.id]; oc.dist = this._dist[z.id];
    this.archive.push(oc);
    z.out = true; this.men[z.team]--;
    const i = this.m.p.indexOf(z); if (i >= 0) this.m.p.splice(i, 1);
    if (this.m.ball.owner === z.id) this.m.ball.owner = null;
    Object.assign(z, { x: -200, y: -200, vx: 0, vy: 0 });
    if (z.isHero || this.hero === z) { this.heroOut = { minute: min, why }; this.hero = null; z.isHero = false; }
  }
  _injure(z, min) {
    if (z.out || this.over) return;
    const t = z.team, wasHero = !!z.isHero, call = z.callName;
    if (this.coach.forceSub(z, '부상')) { this.timeline.push({ type: 'injury', minute: min, id: z.id, team: t, call, sub: true, hero: wasHero }); }
    else if (z.role !== 'GK') { this.timeline.push({ type: 'injury', minute: min, id: z.id, team: t, call, sub: false, hero: wasHero }); this._leave(z, min, 'injury'); }
    else return;
    if (wasHero) this.heroInjury = { minute: min };
  }
  // 접촉 없는 부상: 1경기시간 분마다 한 번, 선수별 아주 작은 확률(체력이 낮으면 ×3)
  _hazard() {
    if (this.m.t - this._injT < 60) return;
    this._injT = this.m.t;
    for (const z of [...this.p]) {
      if (z.out || z.role === 'GK') continue;
      if (this._rand() < 1e-4 * ((z.stam43 ?? 100) < 35 ? 3 : 1)) this._injure(z, +this.minute.toFixed(1));
    }
  }

  _endHalf() {
    this.takeOns.reset();
    this.pendingPass = null;
    const m = this.m;
    if (this.half === 1) {
      this.timeline.push({ type: 'halftime', minute: 45, t: +m.t.toFixed(1), score: [...m.score] });
      this.half = 2;
      this.halfStart = m.t;
      // 후반 킥오프: 팀 1 이 시작
      Object.assign(m.ball, { owner: null, vx: 0, vy: 0, z: 0, vz: 0, x: 52.5, y: 34 });
      m.intent = null;
      m.restart = { team: 1, x: 52.5, y: 34, kind: 'kickoff', until: m.t + 20 };
      this.halftimeAt = m.t;
    } else {
      this.timeline.push({ type: 'fulltime', minute: 90, t: +m.t.toFixed(1), score: [...m.score] });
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
          } else if (pp) this.pendingPass = null;
          break;
        }
        case 'shot': {
          if (!S) break;
          S.shots++;
          (m.shotN ??= {})[z.id] = (m.shotN[z.id] ?? 0) + 1; (m.shotT ??= [0, 0])[z.team]++;
          this._shot = { id: z.id, t: e.t, onTarget: false, x: z.x, y: z.y, team: z.team, min };
          const lp = this.lastPass[z.team];
          this._shot.assist = lp && lp.to === z.id && e.t - lp.t < 8 ? lp.from : null;
          if (this._shot.assist) this.stats[lp.from].keyPasses++;
          this._shotLog = { k: 'shot', t: e.t, m: min, id: z.id, x: z.x, y: z.y, team: z.team, on: false, xg: xgOf(z.x, z.y, z.team) };
          S.xg += this._shotLog.xg;
          if (this._shot.assist) this.stats[this._shot.assist].xa += this._shotLog.xg;
          this.log.push(this._shotLog);
          this._shotTl = { type: 'shot', minute: min, id: z.id, team: z.team, onTarget: false };
          this.timeline.push(this._shotTl);
          break;
        }
        case 'goal': {
          let gz = this.byId[e.last], own = !!e.own;
          const scoringTeam = own ? 1 - gz.team : gz.team;
          const sh = this._shot;
          // 슈팅이 골키퍼·수비수 몸에 맞고 들어간 경우는 자책골이 아니라 슈팅한 선수의 골 (직전 슈팅 2.5초 이내 또는 골키퍼 터치)
          if (own && sh && sh.team === scoringTeam && (gz?.role === 'GK' || e.t - sh.t < 2.5) && e.t - sh.t < 6) { own = false; gz = this.byId[sh.id]; this._deflected = (this._deflected ?? 0) + 1; }
          if (sh && e.t - sh.t < 6) this._markOn();
          if (!own && gz) {
            this.stats[gz.id].goals++;
            if (sh && sh.id === gz.id && sh.assist) this.stats[sh.assist].assists++;
            if (this.log.length) { const l = this.log.findLast(x => x.k === 'shot' && x.id === gz.id); if (l) { l.goal = true; l.res = 'goal'; } }
          } else if (gz) this.stats[gz.id].ownGoals++;
          this.timeline.push({ type: 'goal', minute: min, id: gz?.id, team: scoringTeam, own, assist: !own && sh?.assist || null, score: [...m.score] });
          break;
        }
        case 'save': {
          if (this._shotLog && !this._shotLog.res && e.t - this._shotLog.t < 5) this._shotLog.res = 'save';
          if (this._shot && e.t - this._shot.t < 4 && !this._shot.onTarget) { this._markOn(); if (S) S.saves++; if (z) this.timeline.push({ type: 'save', minute: min, id: z.id, team: z.team }); }
          break;
        }
        case 'out': {
          if (this.pendingPass) { this._passResult(this.pendingPass, false); this.pendingPass = null; }
          const sl = this._shotLog; if (sl && !sl.res && e.t - sl.t < 8) sl.res = 'miss';
          break;
        }
        case 'restart': {
          const k = e.kind;
          if (!z || !['kickoff', 'goalKick', 'corner', 'throw', 'freeKick', 'penalty'].includes(k)) break;
          const lr = this._lastRs;
          if (lr && lr.kind === k && Math.abs(lr.t - m.t) < 1.5) break;
          this._lastRs = { kind: k, t: m.t };
          if (k === 'corner' && S) S.corners++;
          this.timeline.push({ type: 'restart', kind: k, minute: min, id: z.id, team: z.team });
          break;
        }
        case 'poke': if (S) S.tackles++; break;
        case 'tackleFail': if (S) S.tackleFails++; break;
        case 'footMiss': case 'slideMiss': break;
        case 'foul': {
          if (S) S.fouls++;
          this.timeline.push({ type: 'foul', minute: min, id: z?.id, team: z?.team });
          if (z && !z.out) this._discipline(z, e, min);
          const v = e.on ? this.byId[e.on] : null;
          if (v) this.stats[v.id].fouled++;
          if (v && !v.out && this._rand() < INJ_FOUL) this._injure(v, min);
          break;
        }
        case 'clear': if (S) S.clearances++; break;
        case 'badTouch': if (S) S.badTouches++; break;
        case 'header': if (S && !e.def) S.headers++; break;
        default: break;
      }
    }
    for (let i = tl0; i < this.timeline.length; i++) this.timeline[i].t ??= +m.t.toFixed(1);
  }

  _passResult(pp, ok, rz) {
    if (ok) this.stats[pp.from].passesOk++;
    else this.stats[pp.from].possessionLost++;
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
      ...this.occ.filter(o => o.to == null).map(o => ({ ...o, cur: true, to: Math.min(90, this.minute), stats: { ...this.stats[o.slot], distance: Math.round(this._dist[o.slot]) } }))];
    const out = { occupants, score: [...this.m.score], minutes: Math.round(this.minute), stats: {}, timeline: this.timeline, teams: [{}, {}] };
    for (const z of this.p) out.stats[z.id] = { ...this.stats[z.id], distance: Math.round(this._dist[z.id]) };
    // 팀 합계는 교체로 나간 선수까지 포함한다
    for (const o of occupants) {
      const T = out.teams[o.side], s = o.stats ?? {};
      for (const k of ['shots', 'shotsOn', 'passes', 'passesOk', 'tackles', 'tackleFails', 'fouls', 'goals', 'saves', 'dribbles', 'dribbleSuccess', 'dribbleFailed', 'dribbleFouled', 'dribbleLost', 'possessionLost', 'fouled', 'clearances', 'xg', 'xa', 'corners', 'keyPasses', 'interceptions']) T[k] = (T[k] ?? 0) + (s[k] ?? 0);
    }
    for (const T of out.teams) for (const k of ['shots', 'shotsOn', 'passes', 'passesOk', 'tackles', 'tackleFails', 'fouls', 'goals', 'saves', 'dribbles', 'dribbleSuccess', 'dribbleFailed', 'dribbleFouled', 'dribbleLost', 'possessionLost', 'fouled', 'clearances', 'xg', 'xa', 'corners', 'keyPasses', 'interceptions']) T[k] ??= 0;
    out.men = [...this.men]; if (this.heroOut) out.heroOut = this.heroOut; if (this.heroInjury) out.heroInjury = this.heroInjury;
    out.teams[0].preset = this.preset[0].name; out.teams[1].preset = this.preset[1].name;
    out.teams[0].poss = Math.round(this.poss[0]); out.teams[1].poss = Math.round(this.poss[1]);
    return out;
  }
}

export function newStats() {
  return { passes: 0, passesOk: 0, keyPasses: 0, touches: 0, shots: 0, shotsOn: 0, goals: 0, assists: 0, ownGoals: 0, tackles: 0, tackleFails: 0, interceptions: 0, fouls: 0, yellows: 0, reds: 0, clearances: 0, saves: 0, badTouches: 0, headers: 0, dribbles: 0, dribbleSuccess: 0, dribbleFailed: 0, dribbleFouled: 0, dribbleLost: 0, possessionLost: 0, fouled: 0, xg: 0, xa: 0, corners: 0 };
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
