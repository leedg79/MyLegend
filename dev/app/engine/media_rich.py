"""News articles and fan SNS reactions from what happened this week (V34 web build). Templates only, no external AI.
Replaces media_world.advance; batches keep the old fields (week, article, comments, mode) and add
type, outlet, headline, comments_rich [{user, text, likes, tone}].
"""
import re
from hashlib import sha256
from random import Random

import media_world as mw
from media_text import ARTICLES, COMMENTS, EVENT_COMMENTS, OUTLETS, NICK_A, NICK_B

POS = ('praise', 'hype', 'joke')
NEG = ('critic', 'mock', 'rival')
NEU = ('analysis', 'worry')
BASE = {0: 6.3, 1: 6.5, 2: 6.8}
comp_name = lambda code: code   # set by web_bridge

# 국가대표 소집·선발 기사 (media_text 의 문장 풀에 더한다)
ARTICLES.setdefault('nt_start', [
    ('{name}, {team} 대표팀 선발 출전', '{team} 대표팀이 {comp} {opp}전 선발 명단을 확정했다. {name}이(가) 선발 11명에 이름을 올렸다는 소식이다.'),
    ('{name}, 태극마크 달고 선발 낙점', '{name}이(가) {opp}전에서 {team} 대표팀의 선발로 나선다. 감독은 최근 소속팀에서의 활약을 높이 평가했다.')])
ARTICLES.setdefault('nt_bench', [
    ('{name}, {team} 대표팀 소집', '{team} 대표팀이 {opp}전을 앞두고 {name}을(를) 소집 명단에 포함했다. 이번 경기에서는 교체 대기 자원으로 분류된다.'),
    ('{name}, 대표팀 합류했지만 벤치', '{name}이(가) {comp} {opp}전 소집 명단에 들었지만 선발에서는 제외됐다. 출전 기회를 기다린다.')])
EVENT_COMMENTS.setdefault('nt_start', {'praise': ['대표팀 선발이라니 대단하다', '국가대표 선발 축하해!!'], 'hype': ['나라를 대표해서 뛰는 날이다', '오늘 경기 기대된다'], 'critic': ['선발은 아직 이르지 않나'], 'worry': ['큰 경기 압박감이 걱정']})
EVENT_COMMENTS.setdefault('nt_bench', {'praise': ['대표팀 소집 축하해!', '그 자리에 있는 것만으로 대단하다'], 'hype': ['교체로라도 나오면 좋겠다'], 'critic': ['벤치만 지키다 오는 거 아닌가'], 'worry': ['출전 시간이 걱정된다']})
CITY = {'ESP': '바르셀로나', 'ENG': '런던', 'GER': '뮌헨', 'ITA': '밀라노', 'FRA': '파리', 'NED': '암스테르담', 'POR': '리스본',
        'TUR': '이스탄불', 'SCO': '글래스고', 'KOR': '서울'}


def _rng(d, *parts):
    hero = (d.get('profile') or {}).get('hero_id', 'hero')
    return Random(int.from_bytes(sha256(repr((hero,) + parts).encode()).digest()[:8], 'big'))


def _batchim(word):
    if not word:
        return False
    ch = word[-1]
    code = ord(ch) - 0xAC00
    if 0 <= code <= 11171:
        return code % 28 != 0
    if ch.isdigit():
        return ch in '0136789'
    if ch.isupper():                 # 약자는 알파벳 이름으로 읽음: L·M·N·R만 받침
        return ch in 'LMNR'
    return ch.lower() not in 'aeiouy'


JOSA = {'이(가)': ('이', '가'), '은(는)': ('은', '는'), '을(를)': ('을', '를'), '과(와)': ('과', '와')}


def _josa(text):
    def sub(m):
        word, j = m.group(1), m.group(2)
        a, b = JOSA[j]
        return word + (a if _batchim(word) else b)
    return re.sub(r'([^\s\'"(]+?)(이\(가\)|은\(는\)|을\(를\)|과\(와\))', sub, text)


def _fill(text, ctx):
    try:
        out = text.format(**ctx)
    except (KeyError, IndexError, ValueError):
        out = text
    return _josa(out)


def state(d):
    w = mw.state(d)
    w.setdefault('n', len(w.get('batches', [])))
    w.setdefault('recent', [])
    return w


# ---------------------------------------------------------------- what happened

def _events(d, c, info):
    """Returns [(type, extra)] in priority order."""
    ev = []
    m = info['matches']
    played = [x for x in m if (x.get('stats') or {}).get('appearances')]
    for x in info.get('nt') or []:
        ev.append((x['kind'], dict(team=x['team'], opp=x['opponent'], comp=comp_name(x['competition']))))
    if info.get('injury_days'):
        ev.append(('injury', dict(days=info['injury_days'])))
    if info.get('offers_new'):
        ev.append(('rumor', {}))
    if info.get('tier_after') is not None and info.get('tier_before') is not None and info['tier_after'] != info['tier_before']:
        ev.append(('callup' if info['tier_after'] > info['tier_before'] else 'demotion', {}))
    if info.get('debut'):
        ev.append(('debut', {}))
    if any((x['stats'].get('goals') or 0) >= 3 for x in played):
        ev.append(('hattrick', {}))
    elif info.get('first_goal'):
        ev.append(('first_goal', {}))
    hist = [x for x in (c.history or []) if (x.get('stats') or {}).get('appearances')]
    streak = 0
    for x in reversed(hist):
        if x['stats'].get('goals'):
            streak += 1
        else:
            break
    if played and streak >= 3:
        ev.append(('streak', dict(n=streak)))
    slump = 0
    for x in reversed(hist):
        r = x['stats'].get('rating_sum', 0) / max(1, x['stats'].get('appearances', 1))
        if r < BASE.get(x.get('tier'), 6.8) - .3:
            slump += 1
        else:
            break
    if played and slump >= 3:
        ev.append(('slump', dict(n=slump)))
    if info.get('contract_new'):
        ev.append(('contract', {}))
    if info.get('sponsor_new'):
        ev.append(('sponsor', {}))
    return ev, played


def _match_ctx(c, x, club_name):
    st = x['stats']
    us, them = (x.get('score') or [0, 0])[:2]
    res = '승' if us > them else '패' if us < them else '무'
    r = st.get('rating_sum', 0) / max(1, st.get('appearances', 1))
    return dict(opp=x.get('opponent', '상대'), comp=comp_name(x.get('competition', '')), g=st.get('goals', 0), a=st.get('assists', 0),
                ga=st.get('goals', 0) + st.get('assists', 0), r=f'{r:.1f}', rating=r, min=int(st.get('minutes', x.get('minutes', 0)) or 0),
                score=f'{us}-{them} {res}', base=BASE.get(x.get('tier'), 6.8), club=club_name)


def _match_type(mc):
    diff = mc['rating'] - mc['base']
    if mc['ga'] >= 2 or diff >= 1.0:
        return 'great'
    if mc['ga'] >= 1 or diff >= .4:
        return 'good'
    if diff <= -.6:
        return 'poor'
    return 'average'


def _sentiment(kind, mc):
    if kind in ('great', 'hattrick', 'streak', 'first_goal', 'callup', 'contract', 'debut', 'nt_start'):
        return 1
    if kind in ('poor', 'slump', 'demotion'):
        return -1
    if kind == 'injury':
        return -.3
    if kind in ('good', 'nt_bench'):
        return .5
    if mc:
        return max(-1, min(1, (mc['rating'] - mc['base']) / .8))
    return 0


def _outlet(rng, kind, tier, league):
    if kind in ('poor', 'slump', 'rumor', 'sponsor') and rng.random() < .55:
        key = 'gossip'
    elif tier < 2 and rng.random() < .5:
        key = 'youth'
    elif kind in ('great', 'good', 'average', 'streak') and rng.random() < .25:
        key = 'data'
    else:
        key = rng.choice(['daily', 'weekly', 'local', 'daily'])
    name, style = OUTLETS[key]
    return name.format(city=CITY.get((league or '')[:3], '지역')), style


def _comments(d, rng, kind, sentiment, fame, ctx):
    w = state(d)
    recent = set(w['recent'])
    n = rng.randint(3, 4) + (1 if fame > 15 else 0) + (1 if fame > 40 else 0)
    if sentiment >= .5:
        neg = rng.uniform(.15, .25)
    elif sentiment <= -.5:
        neg = rng.uniform(.4, .6)
    else:
        neg = rng.uniform(.25, .4)
    if kind == 'injury':
        weights = dict(worry=.55, praise=.05, hype=.05, joke=.0, analysis=.05, critic=.12, mock=.08, rival=.10)
    else:
        pos_w = (1 - neg) * .8
        weights = dict(praise=pos_w * .45, hype=pos_w * .3, joke=pos_w * .25, analysis=(1 - neg) * .12, worry=(1 - neg) * .08,
                       critic=neg * .5, mock=neg * .3, rival=neg * .2)
    tones = list(weights)
    out, used = [], set()
    for _ in range(n):
        tone = rng.choices(tones, [weights[t] for t in tones])[0]
        pool = []
        ev = EVENT_COMMENTS.get(kind, {}).get(tone)
        if ev and rng.random() < .55:
            pool = ev
        if not pool:
            pool = COMMENTS[tone]
        choices = [t for t in pool if t not in used and t not in recent] or [t for t in pool if t not in used] or pool
        text = _fill(rng.choice(choices), ctx)
        used.add(text)
        nick = f'{rng.choice(NICK_A)}{rng.choice(NICK_B)}{rng.randint(1, 999)}'
        likes = int(rng.expovariate(1 / (40 + fame * 6)) * (1.4 if tone in POS else 1.0 if tone in NEU else 1.2))
        out.append(dict(user=nick, text=text, likes=likes, tone=tone))
    w['recent'] = (w['recent'] + [x['text'] for x in out])[-120:]
    out.sort(key=lambda x: -x['likes'])
    return out


def weekly(d, c, info, club_name, league):
    """info: matches (this week's hero history), tier_before/after, injury_days, offers_new, contract_new,
    sponsor_new, debut, first_goal."""
    w = state(d)
    events, played = _events(d, c, info)
    rng = _rng(d, 'media', c.week)
    s = c.social_state()
    fame = getattr(s, 'fame', 0) or 0
    short = c.name.split()[-1] if ' ' in c.name else c.name
    last = played[-1] if played else None
    mc = _match_ctx(c, last, club_name) if last else None
    items = []
    match_kinds = {'hattrick', 'first_goal', 'debut', 'streak', 'slump'}
    if events:
        kind, extra = events[0]
        items.append((kind, extra))
    if mc and not any(k in match_kinds for k, _ in items):
        mk = _match_type(mc)
        if mk != 'average' or rng.random() < .5:
            items.append((mk, {}))
    out = []
    tier = info.get('tier_after', 0) or 0
    for kind, extra in items[:2]:
        ctx = dict(name=c.name, short=short, club=club_name, opp='상대', comp='', g=0, a=0, ga=0, r='-', min=0, score='', n=0, days=0)
        if mc:
            ctx.update({k: v for k, v in mc.items() if k not in ('rating', 'base')})
        ctx.update(extra)
        headline, body = rng.choice(ARTICLES[kind])
        outlet, style = _outlet(rng, kind, tier, league)
        sent = _sentiment(kind, mc)
        comments = _comments(d, rng, kind, sent, fame, ctx)
        batch = dict(week=c.week, type=kind, outlet=outlet, style=style, headline=_fill(headline, ctx), article=_fill(body, ctx),
                     comments=[x['text'] for x in comments], comments_rich=comments, mode='template',
                     facts=[dict(opponent=mc['opp'], competition=mc['comp'], goals=mc['g'], assists=mc['a'], rating=round(mc['rating'], 2))] if mc else [])
        w['batches'].append(batch)
        w['n'] += 1
        out.append(batch)
    # Separate deterministic social feed; never consume the match/news RNG.
    social=w.setdefault('instagram',[])
    sr=_rng(d,'instagram',c.week)
    pub=(d.get('career_market') or {}).get('publicity') or {}
    if out or sr.random()<.25:
        kind=out[0]['type'] if out else 'routine'
        pool={'injury':[('gym','회복에 집중하는 중입니다.')], 'rumor':[('locker','오늘도 훈련에 집중합니다.')], 'routine':[('cafe','잠시 여유를.'),('gym','꾸준히 준비 중입니다.'),('coast','잠시 쉬어가는 시간.') ]}.get(kind,[('stadium','오늘도 응원 감사합니다.'),('ball','다음 경기를 준비합니다.'),('locker','경기장에서 최선을 다하겠습니다.')])
        choices=[x for x in pool if not social or x[0]!=social[-1]['image']] or pool
        image,text=sr.choice(choices)
        audience=max(0,int(pub.get('followers',0)))
        likes=round(audience*sr.uniform(.04,.22))
        comments=[]
        for i in range(min(4,round(likes/8))):
            comments.append(dict(user=f'팬{sr.randint(1,9999)}',text=sr.choice(['응원합니다!','다음 경기도 기대할게요.','항상 건강하세요.','화이팅!']),likes=sr.randint(0,max(0,likes//10)),tone='praise'))
        social.append(dict(week=c.week,image=image,text=text,likes=likes,comments_rich=comments,type=kind))
        del social[:-80]
    w['batches'] = w['batches'][-80:]
    w['week'] = c.week
    return out


def public(d):
    w = state(d)
    return dict(batches=w['batches'], instagram=w.get('instagram',[]), configured=False, n=w['n'])
