"""Role menus for people outside the club (V27 web build).

Agent, medical/rehab, lawyer, language teacher, media, business, celebrities and athletes,
family and friends. Each request succeeds or fails by the person's trust/intimacy, mood and
personality, has a cooldown, and feeds existing engine state (agent contract, renewal and
sponsor offers, injury days, life happiness/stress, cash, publicity, AXP).
Provisional numbers, approved by the user on 2026-12-12.

State lives in d['people_world'].
"""
from random import Random

import career_market as cm
import social_world as sw
import dialogue_engine as de
import life_world as lw
from economy import state as economy_state, save as economy_save
from market import sponsor_quote

MENUS = {
    'AGT': ['agent_sign', 'market_probe', 'renewal_talk', 'sponsor_search', 'image'],
    'DOC': ['rehab', 'condition', 'hire_medical'],
    'LAW': ['contract_review', 'hire_legal'],
    'TUT': ['tutor_enroll', 'language_check'],
    'MED': ['interview'],
    'BIZ': ['invest_talk', 'collab'],
    'ACT': ['promo', 'hangout'], 'MOD': ['promo', 'hangout'], 'SNG': ['promo', 'hangout'],
    'SPM': ['workout', 'promo'], 'SPF': ['workout', 'promo'], 'WFC': ['workout', 'hangout'],
    'CIV': ['hangout', 'counsel'],
    'FAM': ['counsel', 'invite', 'support'],
    'FRD': ['hangout', 'counsel', 'invite'],
}
LABELS = {
    'agent_sign': '에이전트 계약 요청', 'market_probe': '이적 시장 타진', 'renewal_talk': '재계약 협상 요청',
    'sponsor_search': '스폰서 찾아 달라고 하기', 'image': '이미지 관리 상담', 'rehab': '개인 재활 (2시간)',
    'condition': '컨디션 관리 (1시간)', 'hire_medical': '전담 의료진 계약', 'contract_review': '계약서 검토',
    'hire_legal': '전담 변호사 계약', 'tutor_enroll': '언어 수업 등록', 'language_check': '언어 진도 확인',
    'interview': '인터뷰 응하기', 'invest_talk': '투자 상담', 'collab': '광고·협업 제안',
    'promo': '홍보 협업', 'hangout': '같이 놀기 (2시간)', 'workout': '함께 운동 (2시간)',
    'counsel': '고민 상담', 'invite': '경기 초대', 'support': '생활 지원 요청',
}
COOLDOWN = {'agent_sign': 4, 'market_probe': 8, 'renewal_talk': 8, 'sponsor_search': 8, 'image': 4, 'rehab': 2,
            'condition': 1, 'hire_medical': 4, 'contract_review': 2, 'hire_legal': 4, 'tutor_enroll': 4,
            'language_check': 1, 'interview': 3, 'invest_talk': 4, 'collab': 8, 'promo': 6, 'hangout': 1,
            'workout': 1, 'counsel': 2, 'invite': 4, 'support': 12}
HOURS = {'rehab': 2, 'condition': 1, 'hangout': 2, 'workout': 2, 'counsel': 1, 'invite': 0}
PROBE_WEEKS = 8


def state(d):
    return d.setdefault('people_world', dict(cool={}, last=None, probe_until=None))


def group_of(s, ident):
    try:
        return s.profile(ident).get('group')
    except KeyError:
        return None


def _wait(w, ident, kind, week):
    last = w['cool'].get(f'{ident}:{kind}')
    return 0 if last is None else max(0, last + COOLDOWN[kind] - week)


def _cool_id(s, ident, kind):
    # 가족 생활 지원은 가족 전체가 하나의 대기 기간을 공유한다(가족마다 따로 받아 쌓지 못하게).
    return 'FAM' if kind == 'support' else ident


def family_role(s, p):
    diff = p['age'] - s.age
    return 'grand' if diff >= 40 else 'parent' if diff >= 18 else 'sibling'


def probe_active(d, c):
    u = state(d).get('probe_until')
    return u is not None and c.week <= u


def public(d, c):
    w, s = state(d), c.social_state()
    menus = {}
    for ident, rel in s.relationships.items():
        if not rel.get('active') or ident.startswith('CLUB:'):
            continue
        g = group_of(s, ident)
        if g in MENUS:
            items = MENUS[g]
            if g == 'AGT' and s.contracts.get('agent') != ident:
                items = ['agent_sign', 'image']      # 내 에이전트가 아니면 계약 요청과 상담만
            if g == 'FAM' and family_role(s, s.profile(ident)) == 'sibling':
                items = [k for k in items if k != 'support']
            menus[ident] = [dict(kind=k, label=LABELS[k], wait=_wait(w, _cool_id(s, ident, k), k, c.week)) for k in items]
    return dict(menus=menus, last=w['last'], probe=probe_active(d, c))


def _chance(r, mem, p, base, rng):
    e = de.mood(mem)
    x = base + (r['trust'] - 30) / 140 + (r['intimacy'] - 30) / 180 - e['anger'] / 60 - e['hurt'] / 90 - r.get('conflict', 0) / 150
    return rng.random() < max(.05, min(.9, x))


def _life(s):
    return economy_state(s)


def _use_hours(s, h):
    if s.hours_used + h > 6:
        raise _Fail('이번 주는 여유 시간이 부족합니다.')
    s.hours_used += h


class _Fail(Exception):
    pass


def act(d, c, body):
    w, s = state(d), c.social_state()
    ident, kind = body.get('id'), body.get('kind')
    g = group_of(s, ident)
    if g not in MENUS or kind not in MENUS[g]:
        raise ValueError('이 인물에게 할 수 없는 요청입니다')
    wait = _wait(w, _cool_id(s, ident, kind), kind, c.week)
    if wait:
        raise ValueError(f'{wait}주 뒤에 다시 요청할 수 있습니다')
    sws = sw.state(d)
    r, mem = sw.person(sws, s, ident)
    p = s.profile(ident)
    rng = Random(f'{c.growth_seed}:{c.week}:{ident}:{kind}')
    try:
        ok, outcome, text = HANDLERS[kind](d, c, s, r, mem, p, rng)
    except _Fail as f:
        ok, outcome, text = None, '불가', str(f)
    if ok is not None:
        w['cool'][f'{_cool_id(s, ident, kind)}:{kind}'] = c.week
    sw.record(sws, s, ident, 'people', f'{LABELS[kind].split(" (")[0]}: {outcome}')
    c.update_social(s)
    w['last'] = dict(person=ident, name=p['name'], kind=kind, label=LABELS[kind], outcome=outcome, text=text, week=c.week)
    return w['last']


# ------------------------------------------------------------------ handlers
# return (consume_cooldown_or_None, outcome, text). None = 쿨다운 없이 안내만.

def _agent_sign(d, c, s, r, mem, p, rng):
    cur = s.contracts.get('agent')
    if cur == p.get('id'):
        return None, '이미 계약', '이미 제가 선수님 에이전트입니다. 필요한 게 있으면 말씀하세요.'
    if cur:
        return None, '불가', '이미 다른 에이전트와 계약 중이시잖아요. 정리되면 다시 이야기하시죠.'
    if not _chance(r, mem, p, .30 + s.fame / 200, rng):
        sw.change(r, intimacy=-.5)
        return True, '거절', '아직은 함께하기 이르다고 봅니다. 조금 더 성장한 모습을 보여 주세요.'
    s.contracts['agent'] = p['id']
    m = cm.market_state(d, c)
    rep, _, _ = cm.scouting_for(m, c, c.social_club_id)
    m['renewal'] = {'club': c.social_club_id, 'options': [cm.terms_for(c, c.social_club_id, rep, 0, x) for x in (.6, .75, .9)]}
    sw.change(r, trust=3, intimacy=1)
    return True, '계약', '좋습니다. 오늘부터 제가 선수님 커리어를 맡겠습니다. 구단과 계약 조건부터 정리해 두었어요. 축구 > 계약에서 확인해 주세요.'


def _is_my_agent(s, p):
    return s.contracts.get('agent') == p.get('id')


def _market_probe(d, c, s, r, mem, p, rng):
    if c.age < 18:
        return None, '불가', '규정상 만 18세 전에는 이적 협상을 시작할 수 없습니다. 지금은 성장에 집중하시죠.'
    state(d)['probe_until'] = c.week + PROBE_WEEKS
    return True, '진행', f'관심 있는 구단들에 조용히 의사를 타진해 보겠습니다. 앞으로 {PROBE_WEEKS}주 동안 제안이 들어올 가능성이 높아집니다.'


def _renewal_talk(d, c, s, r, mem, p, rng):
    m = cm.market_state(d, c)
    e = economy_state(s)
    rep, _, _ = cm.scouting_for(m, c, c.social_club_id)
    base = m.get('signed_baseline')
    reasons = []
    if e.contract and base:
        reasons = cm.renewal_reasons(cm.true_score(c.attributes, c.position), base['ovr'], cm.hero_value(d, c, rep), base['value'], e.annual_salary, 0, 0, m['tier'] > base['tier'])
    if not e.contract or e.contract['end_year'] - s.date.year <= 1 or reasons:
        m['renewal'] = {'club': c.social_club_id, 'options': [cm.terms_for(c, c.social_club_id, rep, 0, x) for x in (.6, .75, .9)]}
        return True, '제안 확보', '구단과 이야기해서 새 조건 세 가지를 받아 왔습니다. 축구 > 계약에서 비교해 보세요.'
    return True, '보류', '지금 계약을 바꿀 명분이 약합니다. 성장이나 출전 기록이 더 쌓이면 다시 밀어붙이죠.'


def _sponsor_search(d, c, s, r, mem, p, rng):
    m = cm.market_state(d, c)
    e = economy_state(s)
    if m.get('sponsor') or e.ads:
        return None, '진행 중', '이미 검토 중인 스폰서가 있습니다. 그것부터 결정하시죠.'
    if s.fame < 10 and m['recognition'] < 10:
        return True, '보류', '아직 인지도가 부족해서 브랜드들이 관심을 보이지 않네요. 경기에서 이름을 알려 주세요.'
    if not _chance(r, mem, p, .25 + s.fame / 150, rng):
        return True, '실패', '몇 곳에 연락해 봤는데 이번에는 반응이 없었습니다.'
    m['sponsor'] = {'brand': rng.choice(['신생 스포츠웨어', '스포츠 음료 브랜드', '축구화 브랜드', '헬스케어 브랜드']), 'industry': 'sportswear',
                    'annual': sponsor_quote(s.fame, m['recognition'], m['fan_count'], 50, 70)}
    return True, '제안 확보', f'{m["sponsor"]["brand"]}에서 연 €{round(m["sponsor"]["annual"]):,} 조건을 제시했습니다. 축구 > 계약에서 확인하세요.'


def _image(d, c, s, r, mem, p, rng):
    m = cm.market_state(d, c)
    m['recognition'] = round(m['recognition'] + .5, 2)
    tips = ['SNS는 경기 이야기 위주로, 사생활은 아끼세요.', '인터뷰에서는 동료 이야기를 먼저 꺼내는 게 좋습니다.', '지금은 실력으로 이름을 알릴 때입니다. 과한 노출은 피하죠.']
    return True, '상담', rng.choice(tips)


def _rehab(d, c, s, r, mem, p, rng):
    if not s.injured or s.injury_days <= 0:
        return None, '해당 없음', '지금은 재활이 필요 없어요. 예방 차원의 스트레칭만 꾸준히 하세요.'
    _use_hours(s, 2)
    cut = max(1, round(s.injury_days * .2))
    s.injury_days -= cut
    if s.injury_days <= 0:
        s.injury_days, s.injured = 0, False
    return True, '진행', f'재활 세션으로 회복 기간이 {cut}일 줄었습니다.'


def _condition(d, c, s, r, mem, p, rng):
    _use_hours(s, 1)
    e = economy_state(s)
    e.stress = max(0, e.stress - 6)
    e.happiness = min(100, e.happiness + 2)
    economy_save(s, e)
    return True, '완료', '근육 긴장이 많이 풀렸네요. 수면 시간만 지켜 주세요.'


def _hire(role):
    def run(d, c, s, r, mem, p, rng):
        c.update_social(s)
        try:
            lw.act(d, c, 'life_hire', {'role': role, 'id': p['id']})
        except Exception as ex:
            return None, '불가', f'지금은 계약할 수 없습니다: {ex}'
        s.__dict__.update(c.social_state().__dict__)
        return True, '계약', '좋습니다. 오늘부터 전담으로 맡겠습니다.'
    return run


def _contract_review(d, c, s, r, mem, p, rng):
    e = economy_state(s)
    m = cm.market_state(d, c)
    lines = []
    if e.contract:
        t = e.contract
        lines.append(f'현재 계약은 {t.get("end_year", "—")}년까지, 연봉 €{round(e.annual_salary):,}입니다.')
    else:
        lines.append('아직 정식 프로 계약이 없습니다. 첫 계약은 기간보다 출전 조항을 먼저 보세요.')
    if m.get('renewal'):
        opts = m['renewal']['options']
        best = max(range(len(opts)), key=lambda i: opts[i]['guaranteed'])
        lines.append(f'받은 재계약안 중에서는 {["성과급형", "균형형", "고정급형"][best]}의 보장액이 가장 큽니다. 계약금과 연간 보장액을 함께 비교하세요.')
    if m.get('offers'):
        lines.append(f'이적 제안 {len(m["offers"])}건은 이적료보다 주급과 계약 기간을 먼저 확인하세요.')
    return True, '검토', ' '.join(lines)


def _tutor_enroll(d, c, s, r, mem, p, rng):
    return _hire('tutor')(d, c, s, r, mem, p, rng)


def _language_check(d, c, s, r, mem, p, rng):
    langs = ', '.join(f'{k} {v}' for k, v in s.languages.items())
    return True, '확인', f'지금 언어 숙련도는 {langs}입니다. 꾸준히 하면 생활 언어는 금방 늡니다.'


def _interview(d, c, s, r, mem, p, rng):
    m = cm.market_state(d, c)
    comp = c.attributes.get('composure', 50)
    pub = m.get('publicity') or {}
    if rng.random() < max(.05, .35 - comp / 300):
        m['recognition'] = round(m['recognition'] + 1, 2)
        e = economy_state(s)
        e.stress = min(100, e.stress + 5)
        economy_save(s, e)
        sw.change(r, trust=-1)
        return True, '말실수', '기사가 생각보다 자극적으로 나갔네요. 다음엔 표현을 조금 더 다듬어 보죠.'
    gain = 1.5 + s.fame / 40
    m['recognition'] = round(m['recognition'] + gain, 2)
    if pub:
        pub['recognition'] = m['recognition']
    sw.change(r, trust=1, intimacy=.5)
    return True, '좋은 반응', f'인터뷰 반응이 좋습니다. 인지도가 {gain:.1f} 올랐어요.'


def _invest_talk(d, c, s, r, mem, p, rng):
    cash = s.cash
    if cash < 20000:
        return True, '조언', '지금은 투자보다 비상금부터 모으세요. 수입의 일부를 예금에 넣는 습관이 먼저입니다.'
    return True, '조언', f'현금 €{cash:,} 중 생활비 6개월치는 예금에 두고, 나머지 일부만 장기 투자하세요. 자산 > 주식·부동산에서 시작할 수 있습니다.'


def _collab(d, c, s, r, mem, p, rng):
    m = cm.market_state(d, c)
    if m.get('sponsor'):
        return None, '진행 중', '이미 검토 중인 광고 건이 있다고 들었어요. 그 건이 끝나면 다시 이야기하죠.'
    if s.fame < 15 or not _chance(r, mem, p, .2 + s.fame / 150, rng):
        return True, '보류', '좋은 제안이지만 아직은 시기가 아닌 것 같아요. 조금 더 알려지면 꼭 같이 해요.'
    m['sponsor'] = {'brand': f'{p["name"]}의 브랜드', 'industry': 'business', 'annual': sponsor_quote(s.fame, m['recognition'], m['fan_count'], 45, 60) * .6}
    return True, '제안', f'제 브랜드 광고 모델을 맡아 주세요. 연 €{round(m["sponsor"]["annual"]):,}입니다. 축구 > 계약에서 승인할 수 있어요.'


def _promo(d, c, s, r, mem, p, rng):
    if not _chance(r, mem, p, .35, rng):
        return True, '거절', '이번에는 일정이 맞지 않네요. 다음에 기회가 되면 같이 해요.'
    m = cm.market_state(d, c)
    gain = 1 + p.get('fame', 0) / 40
    m['recognition'] = round(m['recognition'] + gain, 2)
    sw.change(r, intimacy=1)
    return True, '성공', f'같이 올린 게시물 반응이 좋아요. 인지도가 {gain:.1f} 올랐습니다.'


def _relax(stress, happy, hours, text):
    def run(d, c, s, r, mem, p, rng):
        _use_hours(s, hours)
        e = economy_state(s)
        e.stress = max(0, e.stress - stress)
        e.happiness = min(100, e.happiness + happy)
        economy_save(s, e)
        sw.change(r, intimacy=1.5, trust=.5)
        return True, '즐거운 시간', rng.choice(text)
    return run


def _workout(d, c, s, r, mem, p, rng):
    _use_hours(s, 2)
    for k in ('stamina', 'agility'):
        c.axp[k] += 3
    e = economy_state(s)
    e.stress = max(0, e.stress - 3)
    economy_save(s, e)
    sw.change(r, intimacy=1, respect=.5)
    return True, '완료', '같이 땀 흘리니까 확실히 다르네요. (지구력·민첩성 경험치 +3)'


def _counsel(d, c, s, r, mem, p, rng):
    _use_hours(s, 1)
    e = economy_state(s)
    calm = 8 if p.get('group') == 'FAM' else 5
    e.stress = max(0, e.stress - calm)
    e.happiness = min(100, e.happiness + 3)
    economy_save(s, e)
    sw.change(r, intimacy=1, trust=1)
    return True, '위로', rng.choice(_family_lines(s, p, 'counsel') or COUNSEL.get(p.get('group'), COUNSEL['other']))


def _invite(d, c, s, r, mem, p, rng):
    e = economy_state(s)
    e.happiness = min(100, e.happiness + 4)
    economy_save(s, e)
    sw.change(r, intimacy=2, trust=.5)
    return True, '수락', rng.choice(_family_lines(s, p, 'invite') or INVITE.get(p.get('group'), INVITE['other']))


FAMILY_LINES = {
    ('parent', 'counsel'): ['힘들 땐 언제든 집에 와. 엄마 아빠는 항상 네 편이야.', '결과보다 네가 다치지 않는 게 더 중요해.', '너무 혼자 짊어지지 마. 잘 먹고 잘 자는 게 먼저다.', '네 나이 때는 흔들리는 게 당연해. 천천히 가도 돼.'],
    ('grand', 'counsel'): ['허허, 우리 강아지 고생이 많구나. 할아버지는 네가 공 차는 것만 봐도 좋다.', '세상일 다 지나가게 돼 있어. 몸 상하지 않게 해라.', '이기고 지는 건 다 한때다. 사람이 먼저야.'],
    ('sibling', 'counsel'): ['야, 너 충분히 잘하고 있어. 누나가 보증한다.', '힘들면 그냥 나한테 다 말해. 엄마한테는 비밀로 해 줄게.', '너 요즘 얼굴 반쪽이야. 맛있는 거 사 줄 테니까 나와.', '그 정도면 누구라도 힘들지. 털어놔서 다행이다.'],
    ('parent', 'invite'): ['꼭 갈게! 관중석에서 제일 크게 응원할 거야.', '휴가 내서라도 간다. 다치지만 마라.', '네 유니폼 입고 갈게. 부끄러워하지 마라.'],
    ('grand', 'invite'): ['허허, 할아버지가 직접 가서 봐야지. 표 꼭 챙겨 놔라.', '동네 사람들한테 자랑 좀 해야겠다. 다 같이 가마.'],
    ('sibling', 'invite'): ['당연히 가지! 골 넣으면 세리머니 나한테 해라.', '친구들 데리고 갈게. 사인 유니폼 하나만 챙겨 줘.', '응원 피켓 만들어 갈 거야. 각오해.'],
}
COUNSEL = {
    'FRD': ['야, 너 충분히 잘하고 있어. 너무 조급해하지 마.', '그 정도면 누구라도 힘들지. 털어놔서 다행이다.', '다음 주에 바람 쐬러 가자. 머리 좀 식히게.', '너 원래 이런 거 잘 버티잖아. 이번에도 할 수 있어.'],
    'CIV': ['얘기해 줘서 고마워. 너무 혼자 끌어안지 마.', '가끔은 축구 말고 다른 얘기도 해. 그래야 숨 쉬지.'],
    'other': ['이야기해 줘서 고마워요. 조금씩 나아질 거예요.', '지금처럼 털어놓는 것만으로도 큰 도움이 돼요.'],
}
INVITE = {
    'FRD': ['당연히 가지! 골 넣으면 세리머니 나한테 해라.', '친구들 데리고 갈게. 유니폼 하나만 챙겨 줘.', '그날 반 애들 다 데리고 간다. 긴장하지 마라.'],
    'other': ['초대해 줘서 고마워요. 꼭 갈게요.', '좋아요. 경기 끝나고 밥이라도 같이 해요.'],
}


def _family_lines(s, p, kind):
    if p.get('group') != 'FAM':
        return None
    return FAMILY_LINES.get((family_role(s, p), kind))


def _support(d, c, s, r, mem, p, rng):
    e = economy_state(s)
    if e.annual_salary and e.annual_salary > 60000:
        sw.change(r, intimacy=-.5)
        return True, '거절', '이제 네가 우리보다 더 버는 것 같은데? 대신 밥은 사 줄게.'
    amount = rng.choice([500, 800, 1000, 1500])
    s.cash += amount
    s.ledger.append({'day': s.day, 'kind': 'family_support', 'amount': amount})
    return True, '지원', f'아껴 써. 필요한 데 쓰라고 €{amount} 보냈어.'


HANDLERS = dict(
    agent_sign=_agent_sign, market_probe=_market_probe, renewal_talk=_renewal_talk, sponsor_search=_sponsor_search, image=_image,
    rehab=_rehab, condition=_condition, hire_medical=_hire('medical'), contract_review=_contract_review, hire_legal=_hire('legal'),
    tutor_enroll=_tutor_enroll, language_check=_language_check, interview=_interview, invest_talk=_invest_talk, collab=_collab,
    promo=_promo, workout=_workout,
    hangout=_relax(6, 4, 2, ['오늘 진짜 재밌었다. 다음에 또 보자!', '덕분에 머리가 좀 맑아졌어.', '역시 너랑 놀면 시간 가는 줄 모르겠다.']),
    counsel=_counsel, invite=_invite, support=_support,
)
