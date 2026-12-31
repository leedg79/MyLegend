"""주인공 전용 32능력치 성장. 기존 20능력치 주간 성장(growth_core)이 만든 AXP를 32능력치로 옮겨 올리고,
결과를 20능력치로 되돌려 다른 시스템(화면·선발·기록)이 그대로 쓰게 한다. NPC는 기존 방식 그대로.
저장 위치: career.axp['_h32'] = {attrs, kind, ceil} (axp 딕셔너리의 추가 키, FIELDS 순회에는 걸리지 않는다)."""
from match2d_bridge import from20

TECH = 'crossing dribbling finishing longShots heading tackling marking interception passing longPass firstTouch technique'.split()
MENT = 'offBall creativity positioning anticipation pressing vision judgment composure determination patience'.split()
PHYS = 'speed accel agility stamina strength balance jump reaction'.split()
FIELDS32 = TECH + MENT + PHYS                      # leadership은 점수로만, weakFoot은 고정
SIDE = {}
for _s, _ks in dict(atk='crossing dribbling finishing longShots heading offBall creativity', neu='passing longPass firstTouch technique vision judgment composure determination patience',
                    dfn='tackling marking interception positioning anticipation pressing').items():
    for _k in _ks.split():
        SIDE[_k] = _s
ACT = dict(atk=dict(atk=1., neu=.6, dfn=.15), dfn=dict(dfn=1., neu=.6, atk=.15), neu=dict(neu=1., atk=.5, dfn=.5))
TECH_RATIO = .2
HEADROOM = 15.
# 32능력치가 어느 20능력치의 AXP를 받는지
FROM20 = dict(
    crossing={'kick': 1}, dribbling={'dribble': 1}, finishing={'shooting': 1}, longShots={'shooting': .8}, heading={'heading': 1},
    tackling={'tackle': 1}, marking={'concentration': .5, 'tackle': .5}, interception={'decisions': .5, 'concentration': .5},
    passing={'kick': 1}, longPass={'kick': .8}, firstTouch={'touch': 1}, technique={'touch': .5, 'dribble': .5},
    offBall={'decisions': .5, 'step': .5}, creativity={'creativity': 1}, positioning={'decisions': .5, 'concentration': .5},
    anticipation={'decisions': .5, 'step': .5}, pressing={'stamina': .5, 'tackle': .5}, vision={'vision': 1}, judgment={'decisions': 1},
    composure={'composure': 1}, determination={'recovery': .5, 'leadership': .5}, patience={'composure': .5, 'concentration': .5},
    speed={'pace': 1}, accel={'acceleration': 1}, agility={'agility': 1}, stamina={'stamina': 1}, strength={'strength': 1},
    balance={'agility': .5, 'strength': .5}, jump={'jump': 1}, reaction={'step': 1})
MIX = dict(ST=dict(atk=.6, neu=.3, dfn=.1), W=dict(atk=.6, neu=.3, dfn=.1), AM=dict(atk=.45, neu=.45, dfn=.1), CM=dict(atk=.25, neu=.5, dfn=.25),
           DM=dict(atk=.1, neu=.4, dfn=.5), CB=dict(atk=.05, neu=.25, dfn=.7), FB=dict(atk=.25, neu=.3, dfn=.45))
POS_ROLE = dict(ST='ST', CF='ST', LST='ST', RST='ST', LW='W', RW='W', W='W', LM='W', RM='W', AM='AM', CM='CM', LCM='CM', RCM='CM', DM='DM', LDM='DM', RDM='DM',
                CB='CB', LCB='CB', RCB='CB', LB='FB', RB='FB', WB='FB', FB='FB')


def to20(a):
    g = lambda k: a[k]
    return dict(touch=g('firstTouch') * .6 + g('technique') * .4, dribble=g('dribbling'), kick=(g('passing') + g('longPass') + g('crossing')) / 3,
                shooting=g('finishing') * .6 + g('longShots') * .4, heading=g('heading'), tackle=g('tackling') * .6 + g('marking') * .4,
                step=g('reaction') * .6 + g('anticipation') * .4, vision=g('vision'), decisions=g('judgment') * .5 + g('positioning') * .25 + g('anticipation') * .25,
                concentration=g('marking') * .3 + g('positioning') * .3 + g('interception') * .4, composure=g('composure'), creativity=g('creativity'),
                leadership=g('leadership'), pace=g('speed'), acceleration=g('accel'), agility=g('agility'), strength=g('strength'), stamina=g('stamina'),
                recovery=g('stamina') * .4 + g('determination') * .6, jump=g('jump'))


def state(c):
    st = c.axp.get('_h32')
    if st is None:
        a = from20(c.attributes)
        st = c.axp['_h32'] = dict(attrs=a, axp={k: 0. for k in FIELDS32})
    return st


def attrs32(c):
    """2D 경기에 쓸 32능력치(성장 상태가 있으면 그것, 없으면 20개에서 환산)."""
    st = c.axp.get('_h32')
    return dict(st['attrs']) if st else from20(c.attributes)


def threshold(v):
    return 45. + 1.1 * v


# 주인공 나이별 성장 상한(스킬로 더해지는 능력치는 제외한 기본 능력치 기준). 25세 이상은 100.
AGE_CAP = {16: 85, 17: 88, 18: 91, 19: 93, 20: 95, 21: 96, 22: 97, 23: 98, 24: 99}


def age_cap(age):
    return AGE_CAP.get(int(age), 100 if int(age) >= 25 else 85)


def override(c, g, potential, talent, minutes_list, tier_level):
    """growth_core 결과 g를 32능력치 성장으로 바꿔 돌려준다. g['earned']는 20능력치별 이번 주 AXP."""
    potential = min(float(potential), float(age_cap(c.age)))
    st = state(c)
    a, axp = st['attrs'], st['axp']
    old20 = to20(a)
    earned = g['earned']
    agef = max(.35, 1 - .05 * (c.age - 16))
    role = POS_ROLE.get(c.position or 'CM', 'CM')
    mix = MIX[role]
    side = {s: sum(mix[x] * ACT[x][s] for x in mix) for s in ('atk', 'neu', 'dfn')}
    # 경기로 얻는 정신 AXP(결정력 20필드 값)를 기술에도 일부 준다: 정신 100 : 기술 20
    match_ment = g['match_raw'].get('decisions', 0.) * .22 * talent * agef
    gains = {}
    for k in FIELDS32:
        src = FROM20[k]
        v = sum(w * earned.get(f, 0.) for f, w in src.items())
        if k in TECH:
            v += TECH_RATIO * match_ment * side[SIDE[k]]
        ceil = max(a[k], min(100., float(potential)))
        head = max(0., min(1., (ceil - a[k]) / HEADROOM))
        # earned는 이미 20능력치 여유분이 곱해져 있으므로 32능력치 여유가 더 작을 때만 줄인다
        axp[k] += v * head
        while a[k] < ceil and axp[k] >= threshold(a[k]):
            axp[k] -= threshold(a[k]); a[k] += 1; gains[k] = gains.get(k, 0) + 1
        if a[k] >= ceil:
            axp[k] = 0.
    cap = float(age_cap(c.age))
    for k in a:                                   # 상한을 넘은 능력치는 상한으로 내린다(성장 곡선 우선)
        if a[k] > cap:
            a[k] = cap; axp[k] = 0.
    new20 = to20(a)
    out = dict(g['attributes'])
    gains20 = {}
    for f in out:
        base = c.attributes[f] + (new20[f] - old20[f])
        v = min(cap, max(c.attributes[f], min(float(potential), round(base))))
        if v > c.attributes[f]:
            gains20[f] = int(v - c.attributes[f])
        out[f] = int(v) if isinstance(c.attributes[f], int) else v
    g = dict(g)
    g.update(attributes=out, gains=gains20, gains32=gains, axp={k: 0. for k in c.axp if k != '_h32'} | {'_h32': st})
    return g


LABEL32 = dict(
    기술=[('finishing', '골 결정력'), ('longShots', '중거리 슛'), ('heading', '헤딩'), ('dribbling', '드리블'), ('firstTouch', '퍼스트터치'), ('technique', '테크닉'),
        ('passing', '패스'), ('longPass', '롱패스'), ('crossing', '크로스'), ('tackling', '태클'), ('marking', '마킹'), ('interception', '인터셉트')],
    정신=[('offBall', '오프더볼'), ('positioning', '위치선정'), ('anticipation', '예측력'), ('vision', '시야'), ('judgment', '판단력'), ('composure', '침착성'),
        ('creativity', '창의성'), ('pressing', '압박'), ('determination', '투지'), ('patience', '인내심'), ('leadership', '리더십')],
    신체=[('speed', '주력'), ('accel', '가속력'), ('agility', '민첩성'), ('stamina', '지구력'), ('strength', '힘'), ('balance', '밸런스'), ('jump', '점프'), ('reaction', '반응속도'), ('weakFoot', '약발')])


def view32(c, start=None):
    """능력치 화면용 32능력치. start: 시즌 시작 시점 값(없으면 현재값)."""
    a = attrs32(c)
    st = c.axp.get('_h32') or {}
    ax = st.get('axp', {})
    out = {}
    for g, rows in LABEL32.items():
        out[g] = [dict(key=k, label=l, base=int(round(a.get(k, 0))), start=int(round((start or {}).get(k, a.get(k, 0)))),
                       axp=round(ax.get(k, 0.), 1), axp_threshold=round(threshold(a.get(k, 0)), 1) if k in FIELDS32 else None) for k, l in rows]
    return out
