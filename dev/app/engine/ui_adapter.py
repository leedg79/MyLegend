"""data.ui_v4 for the GPT UI10 screens (V35). Read-only; built from the real engine state.

Fields the engine does not have stay None (the UI then shows its own "연동 대기" text, never sample data):
match_heatmap, average_position, agent_contacts, agent_work, partner (UI finds it from relationships).
"""
from statistics import mean

import body_week as bw
import injury_engine as ie
import query_v35 as qv
import career_market as cm
import player_stats as ps

GROUPS = {'기술': ('touch', 'dribble', 'kick', 'shooting', 'heading', 'tackle', 'step'),
          '정신': ('vision', 'decisions', 'concentration', 'composure', 'creativity', 'leadership'),
          '신체': ('pace', 'acceleration', 'agility', 'strength', 'stamina', 'recovery', 'jump')}
STATUS_KO = {'complete': '완료', 'failed': '실패', 'expired': '만료', 'missed': '불이행', 'declined': '거절'}
_rank_cache = {}


def _fmt_form(f):
    return '-'.join(f) if f and f.isdigit() else f


def record_month(d, c, hero_value=None):
    """One snapshot per calendar month: attribute group averages and the hero's market value."""
    pub=(d.get('career_market') or {}).get('publicity') or {}
    series=d.setdefault('ui_hist',dict(months=[])).setdefault('commercial',[])
    if not series or c.week-series[-1]['week']>=4:
        series.append(dict(week=c.week,value=hero_value,recognition=pub.get('recognition'),fans=pub.get('fans')))
        del series[:-66]
    key = c.social_state().day[:7]
    h = d.setdefault('ui_hist', dict(months=[]))
    if h['months'] and h['months'][-1]['month'] == key:
        h['months'][-1].update(groups={g: round(mean(c.attributes[k] for k in ks), 2) for g, ks in GROUPS.items()},
                               value=hero_value)
        return
    h['months'].append(dict(month=key, groups={g: round(mean(c.attributes[k] for k in ks), 2) for g, ks in GROUPS.items()},
                            value=hero_value))
    del h['months'][:-36]


def _rank_history(d, code_league, tier, club):
    w = d.get('competitions') or {}
    try:
        st = qv.standings(d, code_league, tier)
    except Exception:
        return []
    key = (st['code'], st['season'], len(st['dates']), club)
    if key in _rank_cache:
        return _rank_cache[key]
    out = []
    for day in st['dates']:
        t = qv.standings(d, code_league, tier, day)['table']
        pos = next((r['position'] for r in t if r['team'] == club), None)
        if pos:
            out.append(pos)
    if len(_rank_cache) > 50:
        _rank_cache.clear()
    _rank_cache[key] = out
    return out


def _league_players(d, c, code, names):
    hl = code
    seasons = [k for k, comps in ps.state(d)['seasons'].items() if hl in comps]
    if not seasons:
        return []
    rows = ps.state(d)['seasons'][max(seasons, key=int)][hl]
    clubs = {k: x['name'] for k, x in cm.clubs().items()}
    top = sorted(rows.items(), key=lambda kv: (-kv[1][ps.GOALS], -kv[1][ps.ASSISTS], -kv[1][ps.APPS]))[:40]
    return [dict(id=pid, name=names(pid, r[ps.CLUB]), club=r[ps.CLUB], club_name=clubs.get(r[ps.CLUB], r[ps.CLUB]),
                 apps=r[ps.APPS], goals=r[ps.GOALS], assists=r[ps.ASSISTS], dribbles=r[ps.DRIB], tackles=None, saves=None,
                 rating=round(r[ps.RATING] / 10 / r[ps.APPS], 2) if r[ps.APPS] else None) for pid, r in top]


def build(d, c, v, player_name, hero_league):
    out = {}
    # ---- training
    try:
        fc = bw.forecast(d, c)
    except Exception:
        fc = None
    if fc:
        sched = []
        for day in sorted(fc['schedule']['days'], key=lambda x: x['weekday']):
            if day['match']:
                sched.append(['match', None, None])
                continue
            slot = {s['slot']: s for s in day['slots']}
            am, pm, eve = slot.get('am'), slot.get('pm'), slot.get('eve')
            sched.append([am['type'] if am else 'rest', pm['type'] if pm else None, eve['type'] if eve else None])
        out['training_schedule'] = sched
        out['coaches'] = [dict(id=s['id'], name=s['name'], role=s['job'], advice=s['text']) for s in fc['staff']]
        df = round(fc['fatigue_end'] - fc['fatigue_start'], 1) if fc['fatigue_end'] is not None else None
        out['training_forecast'] = dict(axp=fc['axp_total'], fatigue=None if df is None else (f'+{df:g}' if df > 0 else f'{df:g}'),
                                        injury=fc['week_injury_p'], sessions=fc['sessions'])
        v['hero_sys']['injury_risk'] = fc['week_injury_p']
    lw = bw.last_week(d)
    if lw:
        fam = lw.get('familiarity') or {}
        gain = None if not fam else round((fam['after'] - fam['before']) * 100, 1)
        out['training_result'] = dict(axp=round(sum((lw.get('axp') or {}).values()), 1), sessions=lw.get('sessions'),
                                      familiarity=None if gain is None else f'+{gain:g}%')
    b = ie.state(d)
    v['hero_sys']['fatigue'] = round(b['fatigue'], 1)
    risk = bw.risk_now(d, c)
    v['hero_sys']['fixed_injury_risk'] = risk['fixed']
    v['hero_sys']['dynamic_injury_risk'] = risk['floating']
    out['injury_regions'] = [min(100, round(risk['fixed'] * p['weight'] * 8)) for p in risk['parts']]
    hist = list(b['history']) + ([b['current']] if b['current'] else [])
    out['injury_history'] = [dict(region=x.get('part_ko'), date=x.get('date'), diagnosis=f"{x.get('detail')} ({x.get('severity_ko')})",
                                  days=x.get('days'), current=x is b['current']) for x in reversed(hist)]
    out['commercial_history']=(d.get('ui_hist') or {}).get('commercial',[])
    # ---- months
    h = (d.get('ui_hist') or {}).get('months', [])[-12:]
    out['attribute_history'] = {g: [m['groups'][g] for m in h] for g in GROUPS} if h else None
    vals = [m['value'] for m in h if m.get('value') is not None]
    out['market_value_history'] = [round(x / 1e6, 2) for x in vals] if vals else None
    nw = (d.get('assets_v35') or {}).get('months', [])[-12:]
    out['net_worth_history'] = [round(m['net_worth'] / 1e6, 3) for m in nw] if nw else None
    # ---- league
    tables_key = (v.get('competitions') or {}).get('league')
    tier = (d.get('career_market') or {}).get('tier', 0)
    league = cm.clubs()[c.social_club_id]['league']
    if tables_key:
        out['rank_history'] = {tables_key: _rank_history(d, league, tier, c.social_club_id)}
    if hero_league:
        out['league_players'] = {hero_league: _league_players(d, c, hero_league, player_name)}
    # ---- next / previous match
    try:
        nm = qv.next_match(d, c)
    except Exception:
        nm = dict(match=None)
    if nm.get('match'):
        own = c.social_club_id
        opp = nm['match']['away']['id'] if nm['match']['home']['id'] == own else nm['match']['home']['id']
        out['next_formation'] = _fmt_form(nm['formations'][own])
        out['opponent_formation'] = _fmt_form(nm['formations'][opp])
        out['head_to_head'] = _h2h_text(nm, own)
        out['next_analysis'] = dict(own_formation=out['next_formation'], opp_formation=out['opponent_formation'],
                                    own_tactics=None, opp_tactics=None, head_to_head=out['head_to_head'], own_recent=nm['recent'][own], opp_recent=nm['recent'][opp], meetings=nm['head_to_head'])
    last = (c.history or [])[-1] if c.history else None
    if last:
        st = last.get('stats') or {}
        out['match_position'] = c.position
        out['previous_analysis'] = dict(position=c.position, average=None,
                                        review=f"{last.get('minutes', 0):g}분 출전 · 슈팅 {st.get('shots', 0)} · 키패스 {st.get('key_pass', 0)} · "
                                               f"드리블 {st.get('dribbles', 0)} · 태클 {st.get('tackles', 0)} · 평점 {st.get('rating_sum', '—')}")
    out['match_heatmap'] = last.get('touch_heatmap') if last else None
    out['average_position'] = None
    # ---- life
    try:
        stf = qv.personal_staff(d, c)
        eff = {s['label']: s['effect'] for s in stf['staff'] if s['hired']}
        out['staff_effects'] = eff or None
    except Exception:
        out['staff_effects'] = None
    import social_world as sw
    w = sw.state(d)
    mh = [dict(title=m['title'], status=STATUS_KO.get(m['status'], m['status']), reward=f"SP +{m['reward']}" if m['status'] == 'complete' else '—')
          for m in w['missions'] if m['status'] in STATUS_KO]
    mh += [dict(title=sw.TOPICS.get(a.get('topic'), ('약속',))[0] + ' 약속', status=STATUS_KO.get(a['status'], a['status']),
                reward='친밀도 −3 · 신뢰도 −5' if a['status'] == 'missed' else '—')
           for a in w['appointments'] if a['status'] in ('missed', 'complete')]
    out['mission_history'] = list(reversed(mh[-30:])) or None
    out['appointment_effect'] = '만나면 대화 결과에 따라 친밀도·신뢰도 변화'
    out['appointment_penalty'] = '친밀도 −3 · 신뢰도 −5'
    out['capabilities'] = dict(agent_intro=False, partial_withdraw=True, training_plan=True)
    out['agent_contacts'] = None
    out['agent_work'] = None
    return out


def _h2h_text(nm, own):
    own_name = nm['match']['home']['name'] if nm['match']['home']['id'] == own else nm['match']['away']['name']
    w = dr = l = 0
    for x in nm['head_to_head']:
        home = x['home'] == own_name
        gf, ga = (x['score'][0], x['score'][1]) if home else (x['score'][1], x['score'][0])
        if gf > ga:
            w += 1
        elif gf < ga:
            l += 1
        else:
            dr += 1
    return f'{w}승 {dr}무 {l}패' if (w + dr + l) else '맞대결 기록 없음'
