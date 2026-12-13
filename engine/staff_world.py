"""Club staff interactions (V23 web build).

Talk to people of your own club by role: manager meetings and demands, director/owner
contract and transfer talks, coach lessons/analysis, medical checkups and rehab.
Results feed existing engine state (selection tier, AXP, injury days, renewal offers,
transfer scanning) and the relationship metrics. Provisional numbers, approved by the user
on 2026-12-12; tune after real play.

State lives in d['staff_world'].
"""
from random import Random
from statistics import mean

import career_market as cm
import social_world as sw
from economy import state as economy_state

ROLE_BY_JOB = {
    '감독': 'manager', '수석코치': 'assistant', '공격코치': 'attack', '수비코치': 'defence',
    '골키퍼코치': 'gk', '체력코치': 'fitness', '팀 의료진': 'medical', '단장': 'director', '구단주': 'owner',
}
COACHES = ('assistant', 'attack', 'defence', 'gk', 'fitness')
MENUS = {
    'manager': ['meeting', 'minutes', 'callup', 'transfer'],
    'director': ['renewal', 'transfer'],
    'owner': ['renewal'],
    'medical': ['checkup', 'rehab'],
    **{k: ['lesson', 'analysis'] for k in COACHES},
}
LABELS = {
    'meeting': '면담 (평가·폼·장래)', 'minutes': '출전 시간 요구', 'callup': '상위 팀 콜업 요구',
    'transfer': '이적 요청', 'renewal': '재계약 요구', 'lesson': '개인 지도 요청 (2시간)',
    'analysis': '약점 분석', 'checkup': '컨디션 점검', 'rehab': '재활 프로그램',
}
COOLDOWN = {'meeting': 1, 'minutes': 4, 'callup': 8, 'transfer': 8, 'renewal': 8, 'lesson': 1, 'analysis': 1, 'checkup': 1, 'rehab': 2}
DOMAIN = {
    'assistant': ('decisions', 'vision', 'composure', 'creativity'),
    'attack': ('shooting', 'dribble', 'touch', 'kick'),
    'defence': ('tackle', 'heading', 'concentration', 'decisions'),
    'gk': ('concentration', 'agility', 'jump', 'decisions'),
    'fitness': ('pace', 'acceleration', 'stamina', 'recovery'),
}
AREA_OF = {'assistant': 'mental', 'attack': 'attack', 'defence': 'defence', 'gk': 'defence', 'fitness': 'physical'}
SESSION_OF = {'assistant': '전술', 'attack': '마무리', 'defence': '수비', 'gk': '포지션', 'fitness': '스피드·근력'}
AREA_NAMES = {'attack': '공격', 'technique': '기술', 'passing': '패스', 'defence': '수비', 'mental': '정신', 'physical': '신체'}
GRADE_ORDER = 'S+ S A+ A A- B+ B B- C+ C C- D+ D D- E+ E E- F'.split()
LESSON_AXP = 6.0
LESSON_HOURS = 2
PROMISE_WEEKS = 4
REQUEST_WEEKS = 26
TIERS = ('유소년', '리저브', '1군')
ATTR_KO = dict(touch='퍼스트터치', dribble='드리블', kick='킥', shooting='슈팅', heading='헤딩', tackle='태클', step='스텝',
               vision='시야', decisions='판단력', concentration='집중력', composure='침착성', creativity='창의성', leadership='리더십',
               pace='주력', acceleration='가속력', agility='민첩성', strength='힘', stamina='지구력', recovery='회복력', jump='탄력')


def state(d):
    return d.setdefault('staff_world', dict(cool={}, promise=None, transfer_request=None, last=None))


def role_of(s, ident, club_id):
    if not ident.startswith(f'CLUB:{club_id}:'):
        return None
    try:
        return ROLE_BY_JOB.get(s.profile(ident)['job'])
    except KeyError:
        return None


def _grade_rank(g):
    return GRADE_ORDER.index(g) if g in GRADE_ORDER else len(GRADE_ORDER)


def _recent_form(c, n=5):
    ratings = [m['stats'].get('rating_sum') for m in c.history[-n:] if m.get('stats', {}).get('rating_sum')]
    return (round(mean(ratings), 2), len(ratings)) if ratings else (None, 0)


def _cool_left(w, ident, kind, week):
    last = w['cool'].get(f'{ident}:{kind}')
    return 0 if last is None else max(0, last + COOLDOWN[kind] - week)


def promise_active(d, c):
    p = state(d)['promise']
    return bool(p) and c.week <= p['until']


def request_active(d, c):
    r = state(d)['transfer_request']
    return r is not None and c.week - r <= REQUEST_WEEKS


def public(d, c):
    """Menus for each staff member of the current club and the last result."""
    w, s = state(d), c.social_state()
    menus = {}
    for ident in s.relationships:
        role = role_of(s, ident, c.social_club_id)
        if role:
            menus[ident] = dict(role=role, items=[dict(kind=k, label=LABELS[k], wait=_cool_left(w, ident, k, c.week)) for k in MENUS[role]])
    p = w['promise']
    return dict(menus=menus, last=w['last'],
                promise=p if p and c.week <= p['until'] else None,
                transfer_request=w['transfer_request'] if request_active(d, c) else None)


def act(d, c, body, scouting):
    """Run one staff interaction. `scouting` is the public scouting view of the hero."""
    w, s = state(d), c.social_state()
    ident, kind = body.get('id'), body.get('kind')
    role = role_of(s, ident, c.social_club_id)
    if not role:
        raise ValueError('현재 소속 구단 인물이 아닙니다')
    if kind not in MENUS[role]:
        raise ValueError('이 인물에게 할 수 없는 요청입니다')
    wait = _cool_left(w, ident, kind, c.week)
    if wait:
        raise ValueError(f'{wait}주 뒤에 다시 요청할 수 있습니다')
    sw_state = sw.state(d)
    r, _ = sw.person(sw_state, s, ident)
    name = s.profile(ident)['name']
    rng = Random(f'{c.growth_seed}:{c.week}:{ident}:{kind}')
    consume, outcome, text = HANDLERS[kind](d, c, s, r, role, scouting, rng)
    if consume:
        w['cool'][f'{ident}:{kind}'] = c.week
    sw.record(sw_state, s, ident, 'staff', f'{LABELS[kind].split(" (")[0]}: {outcome}')
    c.update_social(s)
    w['last'] = dict(person=ident, name=name, kind=kind, label=LABELS[kind], outcome=outcome, text=text, week=c.week)
    return w['last']


# ---------------------------------------------------------------- handlers
# Each returns (consume_cooldown, outcome_word, text). They may change s (social state) and c.

def _meeting(d, c, s, r, role, sc, rng):
    club = sc['club']
    areas = sorted(club['areas'].items(), key=lambda kv: _grade_rank(kv[1]))
    best, worst = areas[0], areas[-1]
    form, n = _recent_form(c)
    m = cm.market_state(d, c)
    future = '~'.join(club['future']) if club.get('future') else '아직 판단하기 이르다'
    lines = [
        f'지금 우리 평가로는 {club["current"]}등급이다.',
        f'{AREA_NAMES[best[0]]} 쪽({best[1]})이 장점이고, {AREA_NAMES[worst[0]]} 쪽({worst[1]})은 보완이 필요해.',
        f'장래성은 {future} 정도로 본다.',
        f'최근 {n}경기 평균 평점은 {form}이다.' if form else '아직 실전 기록이 부족하다.',
        f'지금은 {TIERS[m["tier"]]} 소속이고 ' + ('출전 후보에 들어 있다.' if m['selected'] else '선발 경쟁에서 밀려 있다.'),
    ]
    if club.get('opinions'):
        lines.append('그리고 ' + ', '.join(club['opinions']) + '라는 얘기도 들린다.')
    sw.change(r, intimacy=1, trust=1)
    return True, '면담', ' '.join(lines)


def _minutes(d, c, s, r, role, sc, rng):
    m = cm.market_state(d, c)
    if m['selected'] and not s.injured:
        sw.change(r, respect=-1)
        return True, '이미 출전 후보', '넌 이미 내 계획 안에 있다. 경기에서 보여줘.'
    if s.injured:
        return False, '부상 중', '먼저 몸부터 만들어라. 부상이 낫고 다시 얘기하자.'
    form, _ = _recent_form(c)
    p = .20 + (r['trust'] - 20) / 150 + (r.get('respect', 20) - 20) / 200 - r.get('conflict', 0) / 120
    if form:
        p += max(-.15, min(.2, (form - 6.6) * .2))
    p = max(.05, min(.75, p))
    if rng.random() < p:
        state(d)['promise'] = dict(until=c.week + PROMISE_WEEKS)
        sw.change(r, trust=2)
        return True, '수락', f'좋다. 앞으로 {PROMISE_WEEKS}주 동안 기회를 주겠다. 그 기회를 살리는 건 네 몫이다.'
    sw.change(r, conflict=8, trust=-2)
    return True, '거절', '지금은 안 된다. 훈련에서 먼저 증명해라.'


def _callup(d, c, s, r, role, sc, rng):
    m = cm.market_state(d, c)
    tier = m['tier']
    if tier >= 2:
        return False, '이미 1군', '넌 이미 1군 선수다.'
    rep, _, q = cm.scouting_for(m, c, c.social_club_id)
    scores = cm.competitor_scores(c.social_club_id, c.position, ('youth', 'reserve', 'first')[tier + 1], q)
    threshold = scores[min(1, len(scores) - 1)] if scores else 60 + 7 * tier
    call = cm.decision_score(rep, rep.form, 50, 85, 65, 40, 'callup')
    bonus = max(-3, min(3, (r['trust'] - 30) / 10))
    if call + bonus >= threshold:
        m['tier'] = tier + 1
        m['events'].append({'week': c.week, 'text': f'{TIERS[tier + 1]} 콜업 (감독 면담)'})
        sw.change(r, trust=2, respect=1)
        return True, '승인', f'좋다. 이번 주부터 {TIERS[tier + 1]} 훈련에 합류해라.'
    areas = sorted(sc['club']['areas'].items(), key=lambda kv: _grade_rank(kv[1]))
    weak = ', '.join(AREA_NAMES[k] for k, _ in areas[-2:])
    sw.change(r, conflict=4)
    return True, '보류', f'아직은 {TIERS[tier + 1]} 경쟁자들보다 부족하다. 특히 {weak} 쪽을 끌어올려라.'


def _transfer(d, c, s, r, role, sc, rng):
    if c.age < 18:
        return False, '불가', '만 18세가 되기 전에는 이적 얘기를 할 수 없다.'
    state(d)['transfer_request'] = c.week
    if role == 'manager':
        sw.change(r, conflict=10, trust=-3)
        return True, '접수', '실망스럽군. 구단에 전달은 하겠다.'
    sw.change(r, conflict=6, trust=-2)
    return True, '접수', '요청은 알겠다. 적당한 제안이 오면 검토하겠다.'


def _renewal(d, c, s, r, role, sc, rng):
    if 'agent' not in s.contracts:
        return False, '에이전트 필요', '계약 얘기는 에이전트를 통해서 하자.'
    m = cm.market_state(d, c)
    e = economy_state(s)
    rep, _, _ = cm.scouting_for(m, c, c.social_club_id)
    base = m.get('signed_baseline')
    reasons = []
    if e.contract and base:
        reasons = cm.renewal_reasons(cm.true_score(c.attributes, c.position), base['ovr'], cm.hero_value(d, c, rep), base['value'],
                                     e.annual_salary, 0, 0, m['tier'] > base['tier'])
    if not e.contract or e.contract['end_year'] - s.date.year <= 1 or reasons:
        m['renewal'] = {'club': c.social_club_id, 'options': [cm.terms_for(c, c.social_club_id, rep, 0, x) for x in (.6, .75, .9)]}
        sw.change(r, trust=1)
        return True, '제안', '알겠다. 조건을 준비했으니 축구 > 계약에서 확인해라.'
    sw.change(r, conflict=3)
    return True, '보류', '지금 계약은 아직 충분하다. 성과를 더 보여주면 다시 얘기하자.'


def _lesson(d, c, s, r, role, sc, rng):
    if s.hours_used + LESSON_HOURS > 6:
        return False, '시간 부족', '이번 주는 여유 시간이 없다.'
    s.hours_used += LESSON_HOURS
    k = 1 + max(0, r['trust']) / 200
    for key in DOMAIN[role]:
        c.axp[key] += LESSON_AXP * k
    sw.change(r, intimacy=1, respect=1)
    labels = ', '.join(ATTR_KO[k] for k in DOMAIN[role])
    return True, '완료', f'개인 지도를 받았다. ({labels}) 성장 경험치 +{LESSON_AXP * k:.1f}씩.'


def _analysis(d, c, s, r, role, sc, rng):
    area = AREA_OF[role]
    grade = sc['club']['areas'].get(area, '—')
    keys = sorted(DOMAIN[role], key=lambda k: c.attributes[k])[:2]
    return True, '분석', f'{AREA_NAMES[area]} 평가는 {grade}등급이다. 담당 분야에서는 {ATTR_KO[keys[0]]}({c.attributes[keys[0]]})와 {ATTR_KO[keys[1]]}({c.attributes[keys[1]]})가 가장 약하다. {SESSION_OF[role]} 훈련 비중을 늘려라.'


def _checkup(d, c, s, r, role, sc, rng):
    if s.injured:
        return True, '부상', f'부상 회복까지 약 {s.injury_days}일 남았다. 재활 프로그램을 받을 수 있다.'
    b = d.get('body') or {}
    fat = b.get('fatigue', 0)
    if fat > 40:
        return True, '피로', f'피로가 {fat:.0f}까지 쌓였다. 부상 위험이 올라가니 추가 훈련을 줄이고 회복 훈련을 넣어라.'
    return True, '정상', f'몸 상태는 정상이다(피로 {fat:.0f}). 무리한 훈련만 피해라.'


def _rehab(d, c, s, r, role, sc, rng):
    if not s.injured or s.injury_days <= 0:
        return False, '해당 없음', '지금은 재활이 필요 없다.'
    cut = max(1, round(s.injury_days * .3))
    s.injury_days -= cut
    if s.injury_days <= 0:
        s.injury_days = 0
        s.injured = False
    sw.change(r, trust=1)
    return True, '진행', f'재활 프로그램으로 회복 기간이 {cut}일 줄었다.'


HANDLERS = dict(meeting=_meeting, minutes=_minutes, callup=_callup, transfer=_transfer, renewal=_renewal,
                lesson=_lesson, analysis=_analysis, checkup=_checkup, rehab=_rehab)
