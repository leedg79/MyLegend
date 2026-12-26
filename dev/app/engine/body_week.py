"""Day-by-day week execution and read-only forecast for training, fatigue and injuries (V35).

Order inside a week (approved 2026-12-13): days before the first hero match are processed first
(training, rest, injury rolls), then the matches are simulated, then the remaining days in date order
(match-day injury rolls use the real minutes of that date). In weeks with two matches the second match
is already simulated when the first one is evaluated (approximation).
"""
from datetime import date, timedelta
import copy

import injury_engine as ie
import training_plan as tp
import hero_systems as hs

STAFF_ROLES = (('감독', 2, 'manager'), ('수석코치', 3, 'assistant'), ('체력코치', 7, 'fitness'), ('팀 의료진', 8, 'medical'))


def _attrs(c):
    a = c.attributes
    return a.get('stamina', 50), a.get('recovery', 50)


def _medical(c):
    from economy import state as economy_state
    return (economy_state(c.social_state()).staff.get('medical') or {}).get('grade')


def _ctx(d, c):
    st, rc = _attrs(c)
    return dict(H=ie.season_hazard(c.age, st, rc), stamina=st, recovery=rc,
                prot=ie.protection(ie.state(d)['prevention'], hs.level(d, 'discipline'), _medical(c)),
                res=hs.level(d, 'resilience'), medical=_medical(c))


def sync_current(d, c, day):
    """Keep d['body']['current'] in step with social.injury_days (rehab/potions change it elsewhere)."""
    b = ie.state(d)
    s = c.social_state()
    if b['current'] and (not s.injured or s.injury_days <= 0):
        ie.close_injury(b, day)
    elif b['current']:
        b['current']['remaining'] = s.injury_days
    elif s.injured and s.injury_days > 0:
        # V34 save or older injury: details unknown, never invented
        b['serial'] += 1
        b['current'] = dict(id=f'INJ{b["serial"]}', severity=None, severity_ko='기록 없음', part=None, part_ko='기록 없음',
                            type=None, type_ko='기록 없음', detail='이전 버전 부상(세부 기록 없음)', days=s.injury_days,
                            remaining=s.injury_days, activity=None, date=None, week=c.week, legacy=True)


def _session(d, b, ctx, r_parts, sl, day, week, age):
    """One training session; returns the injury if one happened."""
    p = ie.activity_p('training', ctx['H'], b['fatigue'], b['floating'], ctx['prot'])
    sl['risk'] = round(p, 6)
    eff = {'normal': 'normal', 'high': 'high', 'recovery': 'recovery', 'prevention': 'prevention'}[sl['intensity']]
    hit = ie.rng(d, 'train', week, day, sl['slot']).random() < p
    ie.apply(b, eff)
    if hit:
        inj = ie.draw(ie.rng(d, 'draw', week, day, sl['slot']), 'training', b['fatigue'], b['parts'], age,
                      ctx['recovery'], ctx['medical'])
        return ie.start_injury(d, b, inj, kind='training', day=day, week=week, age=age)
    return None


def _day(d, c, b, ctx, entry, week, minutes_by_date, out):
    day = entry['date']
    injured = b['current'] is not None
    for sl in entry['slots']:
        sl['done'] = False
        if sl['kind'] == 'match':
            mins = minutes_by_date.get(day, 0)
            sl['minutes'] = mins
            if mins > 0 and not injured:
                p = ie.activity_p('match', ctx['H'], b['fatigue'], b['floating'], ctx['prot'], mins)
                sl['risk'] = round(p, 6)
                sl['fatigue_before'] = round(b['fatigue'], 1)
                _h2d = d.get('_m2d_hurt', {})
                hit = bool(_h2d[str(day)]) if str(day) in _h2d else ie.rng(d, 'match', week, day).random() < p   # 2D 경기를 뛰었으면 경기 중 부상 여부가 그대로 결과
                ie.apply_match(b, mins, ctx['stamina'], ctx['recovery'])
                from fitness_rotation import activity, loss
                stats=out.get('_match_stats',{}).get(day,{})
                b['fatigue']=min(100,b['fatigue']+loss(mins,ctx['stamina'],activity(stats,mins))-loss(mins,ctx['stamina']))
                sl['done'] = True
                if hit:
                    inj = ie.draw(ie.rng(d, 'draw', week, day, 'match'), 'match', b['fatigue'], b['parts'], c.age,
                                  ctx['recovery'], ctx['medical'])
                    ie.start_injury(d, b, inj, kind='match', day=day, week=week, age=c.age)
                    out['injuries'].append(b['current'])
                    sl['injury'] = b['current']['id']
                    injured = True
            continue
        if sl['kind'] in ('club', 'extra'):
            if injured:
                sl['skipped'] = 'injury'
                if sl['kind'] == 'club':
                    sl['rehab'] = True
                continue
            inj = _session(d, b, ctx, None, sl, day, week, c.age)
            sl['done'] = True
            out['attended'].append(sl['type'])
            out['by_category'][sl['category']] = out['by_category'].get(sl['category'], 0) + 1
            if inj:
                out['injuries'].append(inj)
                sl['injury'] = inj['id']
                injured = True
    ie.apply(b, 'rest', scale=(3+.06*ctx['recovery'])/5, resilience_lv=ctx['res'])
    # injury countdown: the injury day itself does not count
    cur = b['current']
    if cur and cur.get('date') != day:
        cur['remaining'] = max(0, cur['remaining'] - 1)
        if cur['remaining'] <= 0:
            ie.close_injury(b, day)
    entry['fatigue_end'] = round(b['fatigue'], 1)
    entry['floating_end'] = round(b['floating'], 2)
    entry['injured'] = b['current'] is not None


def begin(d, c, tier, extras):
    """Build the week and run the days before the first hero match. Returns a run dict."""
    b = ie.state(d)
    start = c.social_state().date
    sync_current(d, c, str(start))
    dates = tp.hero_match_dates(d, c, start, start + timedelta(days=7), tier)
    sched = tp.build(c.position, c.week, start, dates, extras)
    run = dict(schedule=sched, attended=[], injuries=[], by_category={}, week=c.week + 1,
               fatigue_start=round(b['fatigue'], 1), floating_start=round(b['floating'], 2),
               prevention_start=round(b['prevention'], 2), next_index=0)
    ctx = _ctx(d, c)
    for i, entry in enumerate(sched['days']):
        dt = date.fromisoformat(entry['date'])
        if entry['match'] or (dt.day == 1 and dt.month in (1, 7)):
            break
        _day(d, c, b, ctx, entry, c.week + 1, {}, run)
        run['next_index'] = i + 1
    return run


def finish(d, c, run, records):
    b = ie.state(d)
    ctx = _ctx(d, c)
    minutes = {}
    for r in records:
        minutes[r['date']] = minutes.get(r['date'], 0) + r.get('minutes', 0)
    for entry in run['schedule']['days'][run['next_index']:]:
        if entry['date'] in minutes and not entry['match']:
            entry['match'] = True
            entry['slots'] = [dict(slot='pm', kind='match', type='match', name='경기', category='경기', intensity='match')]
        _day(d, c, b, ctx, entry, run['week'], minutes, run)
    run.pop('next_index', None)
    run.pop('_match_stats',None)
    cur = b['current']
    run.update(fatigue_end=round(b['fatigue'], 1), floating_end=round(b['floating'], 2),
               prevention_end=round(b['prevention'], 2), injury_days=cur['remaining'] if cur else 0,
               injuries=[dict(i) for i in run['injuries']], sessions=len(run['attended']))
    for inj in run['injuries']:
        text = f"{'경기' if inj['activity'] == 'match' else '훈련'} 중 부상 — {inj['detail']} ({inj['severity_ko']}, {inj['days']}일)"
        ie.log(b, run['week'], text, 'injury')
        hs._log(d, run['week'], text, 'injury')
    if b['retire_offer'] and b['retire_offer']['status'] == 'pending' and b['retire_offer'].get('week') == run['week']:
        ie.log(b, run['week'], '의료진이 큰 부상과 나이를 이유로 은퇴를 권유했다', 'retire')
        hs._log(d, run['week'], '의료진이 큰 부상과 나이를 이유로 은퇴를 권유했다', 'retire')
    return run


def apply_injury_to_social(c, run):
    s = c.social_state()
    s.injury_days = run['injury_days']
    s.injured = s.injury_days > 0
    c.update_social(s)


# ---------------------------------------------------------------- read-only views

def risk_now(d, c):
    b = ie.state(d)
    ctx = _ctx(d, c)
    st, rc = ctx['stamina'], ctx['recovery']
    fixed = 1 - __import__('math').exp(-ctx['H'] * ctx['prot'])
    parts = ie.part_weights('match', b['parts'])
    total = sum(parts.values())
    return dict(
        fixed=round(fixed * 100, 1), floating=round(b['floating'], 2), fatigue=round(b['fatigue'], 1),
        fatigue_band=ie.fatigue_band(b['fatigue']), fatigue_mult=ie.fatigue_mult(b['fatigue']),
        season_base=round(ie.season_p(c.age, st, rc) * 100, 1),
        match_p=round(ie.activity_p('match', ctx['H'], b['fatigue'], b['floating'], ctx['prot']) * 100, 3),
        training_p=round(ie.activity_p('training', ctx['H'], b['fatigue'], b['floating'], ctx['prot']) * 100, 4),
        protection=dict(prevention_points=round(b['prevention'], 2),
                        prevention=round(min(ie.PREVENTION_CAP, b['prevention'] * .01) * 100, 1),
                        discipline=round(ie.DISCIPLINE[hs.level(d, 'discipline')] * 100, 1),
                        medical=round(ie.MEDICAL.get(ctx['medical'], (0, 0))[1] * 100, 1),
                        medical_recovery=round(ie.MEDICAL.get(ctx['medical'], (0, 0))[0] * 100, 1)),
        parts=[dict(part=p, name=ie.PART_KO[p], count=b['parts'].get(p, 0), weight=round(parts[p] / total, 4))
               for p in ie.PARTS],
        note='부위 값은 부상이 났을 때 그 부위일 상대 비중이며 부위별 절대 확률이 아님')


def injury_view(d, c):
    b = ie.state(d)
    return dict(risk=risk_now(d, c), current=b['current'], history=list(reversed(b['history'][-30:])),
                counts={p: b['parts'].get(p, 0) for p in ie.PARTS}, retire_offer=b['retire_offer'],
                log=b['log'][-12:], log_n=b.get('log_n', 0),
                severity_table=[dict(id=s, name=ie.SEVERITY_KO[s], days=list(ie.SEVERITY_DAYS[i]), p=ie.SEVERITY_P[i])
                                for i, s in enumerate(ie.SEVERITY)])


def staff_advice(d, c, fc):
    """Short advice from the club's manager, assistant, fitness coach and medical staff (ids for faces)."""
    s = c.social_state()
    club = c.social_club_id
    out = []
    risk = fc['week_injury_p']
    fat = fc['fatigue_path'][-1] if fc['fatigue_path'] else 0
    for job, idx, role in STAFF_ROLES:
        ident = f'CLUB:{club}:{idx}'
        try:
            name = s.profile(ident)['name']
        except Exception:
            continue
        if role == 'manager':
            text = ('다음 경기 출전이 예상된다. 컨디션을 유지해라.' if fc['expected_minutes'] else
                    '지금은 훈련에서 보여줘야 한다. 기회는 온다.')
        elif role == 'assistant':
            top = max(fc['by_category'].items(), key=lambda kv: kv[1])[0] if fc['by_category'] else '전술'
            text = f'이번 주는 {top} 훈련 비중이 가장 크다. 전술 숙련도는 {fc["familiarity"]["after"] * 100:.0f}%까지 오를 전망이다.'
        elif role == 'fitness':
            text = ('피로가 많이 쌓였다. 추가 훈련을 줄이고 회복 훈련을 넣어라.' if fat > 40 else
                    '피로 관리는 양호하다. 개인 훈련을 조금 더 해도 된다.' if fat < 15 else '지금 부하를 유지하면 된다.')
        else:
            text = (f'이번 주 부상 위험이 {risk:.1f}%로 높은 편이다. 예방 훈련을 권한다.' if risk >= 3 else
                    f'이번 주 예상 부상 위험은 {risk:.1f}%다.')
        out.append(dict(id=ident, name=name, job=job, role=role, text=text))
    return out


def forecast(d, c, extras=None):
    """Next week's plan with expected AXP, gains, familiarity, fatigue and injury risk. Read-only:
    works on copies and never touches the save or any RNG stream."""
    import career_market as cm
    import reward_growth as rg
    from scheduled_growth import growth_core
    dd = copy.deepcopy({k: d[k] for k in ('body', 'training_plan', 'profile', 'skill_progress', 'hero_sys') if k in d})
    dd['competitions'] = d.get('competitions')
    b = ie.state(dd)
    m = cm.market_state(copy.deepcopy({'career_market': d.get('career_market')}) if d.get('career_market') else {}, c)
    tier, selected = m.get('tier', 0), m.get('selected', True)
    if extras is None:
        extras = tp.plan_state(dd)['extras']
    start = c.social_state().date
    dates = tp.hero_match_dates(d, c, start, start + timedelta(days=7), tier)
    sched = tp.build(c.position, c.week, start, dates, extras)
    recent = [r.get('minutes', 0) for r in (c.history or [])[-5:]]
    exp_min = round(sum(recent) / len(recent)) if (recent and selected and not c.social_state().injured) else 0
    ctx = _ctx(dd, c)
    if b['current'] is None and c.social_state().injured and c.social_state().injury_days > 0:
        b['current'] = dict(id='x', remaining=c.social_state().injury_days, date=None)
    none_p, attended, by_cat, path, rows = 1.0, [], {}, [], []
    for entry in sched['days']:
        day = entry['date']
        for sl in entry['slots']:
            if sl['kind'] == 'match':
                mins = exp_min if b['current'] is None else 0
                sl['expected_minutes'] = mins
                if mins:
                    p = ie.activity_p('match', ctx['H'], b['fatigue'], b['floating'], ctx['prot'], mins)
                    sl['risk'] = round(p * 100, 3)
                    none_p *= 1 - p
                    ie.apply_match(b, mins, ctx['stamina'], ctx['recovery'])
            elif sl['kind'] in ('club', 'extra'):
                if b['current'] is not None:
                    sl['skipped'] = 'injury'
                    continue
                p = ie.activity_p('training', ctx['H'], b['fatigue'], b['floating'], ctx['prot'])
                sl['risk'] = round(p * 100, 4)
                none_p *= 1 - p
                ie.apply(b, {'normal': 'normal', 'high': 'high', 'recovery': 'recovery', 'prevention': 'prevention'}[sl['intensity']])
                attended.append(sl['type'])
                by_cat[sl['category']] = by_cat.get(sl['category'], 0) + 1
        ie.apply(b, 'rest', scale=(3+.06*ctx['recovery'])/5, resilience_lv=ctx['res'])
        cur = b['current']
        if cur:
            cur['remaining'] -= 1
            if cur['remaining'] <= 0:
                b['current'] = None
        entry['fatigue_end'] = round(b['fatigue'], 1)
        path.append(entry['fatigue_end'])
    mult = rg.multiplier(d, start)
    g = growth_core(c, [exp_min] * len(dates) if exp_min else [], attended, tier, mult, tp.SESSION_SCALE)
    fam_now = hs.familiarity(d, c.social_club_id)
    gain = (.001 * len(attended) + .004 * (len(dates) if exp_min else 0)) * (1 + hs.ADAPT_SPEED[hs.level(d, 'adaptation')])
    fc = dict(schedule=sched, expected_minutes=exp_min, sessions=len(attended), by_category=by_cat,
              axp={k: round(v, 2) for k, v in g['earned'].items()}, axp_total=round(sum(g['earned'].values()), 1),
              gains=g['gains'], familiarity=dict(now=round(fam_now, 4), after=round(min(1.0, fam_now + gain), 4)),
              fatigue_start=round(ie.state(d)['fatigue'], 1), fatigue_path=path, fatigue_end=path[-1] if path else None,
              floating_end=round(b['floating'], 2), week_injury_p=round((1 - none_p) * 100, 2))
    fc['staff'] = staff_advice(d, c, fc)
    return fc


def last_week(d):
    return (d.get('body') or {}).get('last_week')
