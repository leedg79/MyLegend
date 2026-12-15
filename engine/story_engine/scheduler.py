"""Story scheduler: one state per event, saved in d['story']['events'].

States: locked, eligible, deferred, completed, skipped, dormant, expired.
- completed  the scene was actually played (once per event; completion_key)
- skipped    will not be played; NOT the same as completed. Dependents continue only through an explicit
             factual alternative (story_ext/progression.json) or a duplicate-incident record.
- expired    its time window or its unique fixture passed without it being played
- deferred   temporarily held (injury, waiting for promotion, transfer retry)
- dormant    paused because a relationship/route ended or the hero is at another club; may wake later
Facts (debut, promotion, NPC careers) live outside these states, so a missed scene never erases them.
"""
from datetime import date

from . import world as W

TERMINAL = ('completed', 'skipped', 'expired')
MATCH_TYPES = ('match', 'hero_match')


def month(d):
    return d.isoformat()[:7]


class Scheduler:
    def __init__(self, cat, w, st):
        self.cat, self.w, self.st = cat, w, st
        self.events = st.setdefault('events', {})
        self.last = st.get('window_from')     # previous week's tick (not today's repeat)
        self.rules = {}
        for r in cat.progression.get('rules', []):
            for root in r['roots']:
                self.rules[root] = r
        self._cache = {}

    # ------------------------------------------------------------ helpers
    def state(self, eid):
        return (self.events.get(eid) or {}).get('state', 'locked')

    def set(self, eid, state, reason=None, **extra):
        cur = self.events.get(eid) or {}
        if cur.get('state') == state and cur.get('reason') == reason:
            return False
        rec = dict(state=state, reason=reason, since=self.w.today.isoformat())
        if 'at' in cur:
            rec['at'] = cur['at']
        rec.update(extra)
        self.events[eid] = rec
        log = self.st.setdefault('log', [])
        if cur or state != 'locked':       # the first 'locked' of every event is not worth a log line
            log.append([self.w.today.isoformat(), eid, state, reason])
        del log[:-80]
        return True

    def cond(self, c):
        key = repr(sorted(c.items()))
        if key not in self._cache:
            self._cache[key] = W.evaluate(c, self.w)
        return self._cache[key]

    def alternative_ok(self, p):
        alt = (self.cat.progression.get('alternatives') or {}).get(p)
        if not alt:
            return False
        return all(self.cond(c).ok for c in alt.get('all_of', []))

    def incident_ok(self, p):
        rec = self.events.get(p) or {}
        return rec.get('state') == 'skipped' and str(rec.get('reason', '')).startswith('duplicate_of:') \
            and bool((self.st.get('incidents') or {}).get(rec.get('incident')))

    def mode_for(self, p):
        """How a dependent reacts when prerequisite p ended without completion."""
        rec = self.events.get(p) or {}
        if rec.get('mode'):
            return rec['mode']
        r = self.rules.get(p)
        return r['dependents'] if r else 'wait'

    def signals(self, eid):
        """required_signals: bound (covers=full) → evaluated, otherwise false (fail closed)."""
        out = []
        for sig in (self.cat.adapter.get(eid) or {}).get('required_signals', []):
            b = self.cat.bindings.get(sig['signal_id'])
            if not b or b.get('covers') != 'full':
                out.append((sig, W.Result(None, None, '미매핑: ' + sig['requirement'])))
                continue
            rs = [self.cond(c) for c in b['all_of']]
            ok = all(r.ok for r in rs)
            when = max((r.when for r in rs if r.when), default=None)
            out.append((sig, W.Result(ok, when, '; '.join(r.why for r in rs))))
        return out

    def romance(self, eid):
        return self.cat._romance(eid)

    # ------------------------------------------------------------ evaluation of one event
    def diagnose(self, eid):
        """Every check for one event without changing state (review screen)."""
        a = self.cat.adapter.get(eid) or {}
        rows = []
        for c in a.get('all_of', []):
            r = self.cond(c)
            rows.append(dict(kind='condition', cond=c, ok=r.ok, when=r.when, why=r.why))
        for sig, r in self.signals(eid):
            rows.append(dict(kind='signal', cond=dict(signal=sig['signal_id'], requirement=sig['requirement']),
                             ok=r.ok, when=r.when, why=r.why, bound=sig['signal_id'] in self.cat.bindings))
        return rows

    def evaluate(self, eid):
        """Returns (state, reason, extra). Does not write."""
        cat, w = self.cat, self.w
        cur = self.events.get(eid) or {}
        if cur.get('state') == 'completed':
            return 'completed', cur.get('reason'), {}
        if cur.get('state') == 'skipped' and cur.get('final'):
            return 'skipped', cur.get('reason'), {}
        if not cat.enabled(eid):
            a = cat.adapter.get(eid)
            why = 'excluded' if a and a.get('resolution') == 'excluded' else 'no_trigger_entry' if a is None else 'runtime_disabled'
            return 'locked', why, {}
        ev = cat.events[eid]
        a = cat.adapter[eid]

        # 1. prerequisites (completed, explicit factual alternative, or same-incident record)
        for p in cat.prerequisites(eid):
            ps = self.state(p)
            if ps == 'completed' or self.alternative_ok(p) or self.incident_ok(p):
                continue
            if ps in ('skipped', 'expired'):
                mode = self.mode_for(p)
                if mode == 'skip':
                    return 'skipped', f'선행 {p} {ps}', dict(mode='skip')
                if mode == 'dormant':
                    return 'dormant', f'선행 {p} {ps}', dict(mode='dormant')
                return 'locked', f'선행 {p} {ps} — 대체 사실 대기', {}
            if ps == 'dormant' or (ps == 'deferred' and (self.events.get(p) or {}).get('mode') == 'dormant'):
                return 'dormant', f'선행 {p} 휴면', dict(mode='dormant')
            return 'locked', f'선행 {p} 대기', {}

        # 2a. scenario detectors (roots)
        r = self.rules.get(eid)
        det = (r or {}).get('detect', {}).get('type')
        if det == 'promotion_missed':
            missed = [y for y, _, ok, _ in w.promotions(r['detect']['club_id']) if not ok]
            if missed and not self.cond(dict(type='promoted', club_id=r['detect']['club_id'])).ok:
                return 'deferred', f'승격 대기 ({missed[-1]} 시즌 미승격)', {}
        if det == 'route_declined':
            route = (self.st.get('route') or {}).get(r['detect']['route']) or {}
            if route.get('state') == 'declined':
                return 'deferred', '이적 거절 — 다음 여름 재제안 대기', dict(mode='dormant')
        if det == 'npc_moved_on':
            v = ((self.st.get('npc') or {}).get(r['detect']['person']) or {}).get(r['detect']['key'])
            if v is not None:
                return 'skipped', f'{r["detect"]["person"]} 진로 진행 — 장면 불참', dict(mode=r['dependents'], final=True)

        # 2. hero at another club than the event's club → dormant (independent calendar continues)
        clubs = [c['club_id'] for c in a.get('all_of', []) if c.get('type') == 'club']
        if clubs and w.club not in clubs:
            if any(w.joined(cl) for cl in clubs):
                return 'dormant', '다른 구단 소속', dict(mode='dormant')
            return 'locked', '해당 구단 소속 아님', {}

        # 3. duplicate incident already played by another event; a notice waits while a scene of the same incident can still run
        for g in cat.group_of.get(eid, []):
            if g.get('mode') != 'exclusive':
                continue
            if (cat.story_rules or {}).get('scene_before_notice') and ev.get('mode') == 'notice':
                scenes = [m for m in g['members'] if m != eid and cat.events.get(m, {}).get('mode') == 'scene' and cat.enabled(m)]
                live = [m for m in scenes if self.state(m) in ('locked', 'eligible', 'deferred') and self.state(m) != 'completed']
                if live and not (self.st.get('incidents') or {}).get(g['key']):
                    return 'locked', f'같은 사건 장면 우선({live[0]})', {}
            inc = (self.st.get('incidents') or {}).get(g['key'])
            if inc and inc.get('event') != eid:
                return 'skipped', f'duplicate_of:{inc["event"]}', dict(incident=g['key'], final=True)

        # 4. time window
        win = ev.get('window') or {}
        if win.get('to') and month(w.today) > win['to']:
            return 'expired', f'기간 {win["to"]} 지남', dict(final=True)
        if win.get('from') and month(w.today) < win['from']:
            return 'locked', f'기간 {win["from"]} 전', {}

        # 6. conditions and signals
        results = [(c, self.cond(c)) for c in a.get('all_of', []) if c.get('type') != 'event_done']
        sigs = self.signals(eid)
        absent = [c for c, x in results if c.get('type') == 'person_at_club' and not x.ok]
        others_ok = all(x.ok for c, x in results if c not in absent) and all(x.ok for _, x in sigs)
        if det in ('person_absent', 'person_absent_from_condition'):
            if det == 'person_absent':
                d2 = r['detect']
                gone = not self.cond(dict(type='person_at_club', person=d2['person'], club_id=d2['club_id'])).ok
                if gone and all(x.ok for _, x in results):
                    return 'skipped', f'{d2["person"]} 부재', dict(mode=r['dependents'], final=True)
            elif absent and others_ok:
                return 'skipped', f'{absent[0]["person"]} 부재', dict(mode=r['dependents'], final=True)
        bad = [x.why for _, x in results if not x.ok] + [x.why for _, x in sigs if not x.ok]
        # unique fixture: the first-time match happened before this tick and the scene was not played then
        firsts = [x for c, x in results if c.get('type') in MATCH_TYPES and c.get('first_time') and x.ok and x.when]
        for sig, x in sigs:
            b = self.cat.bindings.get(sig['signal_id']) or {}
            if x.ok and x.when and any(c.get('first_time') for c in b.get('all_of', [])):
                firsts.append(x)
        if self.last and any(x.when <= self.last for x in firsts):
            return 'expired', '해당 경기 주에 발동하지 못함', dict(final=True, mode=(r or {}).get('dependents'))
        if bad:
            return 'locked', '; '.join(bad[:3]), {}

        # 7. adult romance guard (both adults; unknown age blocks)
        if self.romance(eid):
            people = {c.get('person') for c in a.get('all_of', []) if c.get('type') == 'relation_status'}
            ages = [w.person_age(p) for p in people]
            if w.hero_age < 18 or any(x is None or x < 18 for x in ages):
                return 'locked', '성인 조건 미충족', {}

        # 8. injury: hold match-related scenes until available
        defer = set(cat.runtime.get('defer_on_injury') or [])
        uses_match = any(c.get('type') in MATCH_TYPES for c in a.get('all_of', [])) and 'match' in defer
        fixed = 'fixed_match' in defer and any(f.get('event_id') == eid for f in cat.fixed)
        if w.s.injured and (uses_match or fixed):
            return 'deferred', '부상 — 회복까지 연기', {}
        return 'eligible', None, {}

    # ------------------------------------------------------------ tick
    def run(self):
        order = topo(self.cat)
        changed = []
        for _ in range(3):          # a few passes so new completions/skips propagate in one tick
            moved = False
            for eid in order:
                state, reason, extra = self.evaluate(eid)
                if self.set(eid, state, reason, **extra):
                    changed.append((eid, state, reason))
                    moved = True
            if not moved:
                break
        pending = [e for e in order if self.state(e) == 'eligible']
        pending.sort(key=lambda e: -(self.cat.events[e].get('priority') or 0))
        self.st['pending'] = pending
        return changed


def topo(cat):
    seen, out = set(), []
    deps = {e: cat.prerequisites(e) for e in cat.events}

    def visit(e, stack=()):
        if e in seen or e in stack:
            return
        for p in deps.get(e, []):
            if p in cat.events:
                visit(p, stack + (e,))
        seen.add(e)
        out.append(e)
    for e in sorted(cat.events):
        visit(e)
    return out
