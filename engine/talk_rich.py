"""Multi-turn conversation layer over dialogue_engine (V27 web build).

Flow (2–3 exchanges):
  1) NPC opening: context line (recent match, injury, call-up, long silence, anger) + scene line
  2) Hero answer (3 choices) → dialogue_engine.resolve decides the relationship change (unchanged rules)
  3) NPC reaction to that result + follow-up question
  4) Hero second answer (warm / practical / light) → small adjustment only (±0.5~1)
  5) NPC closing line

Speech register depends on who is talking: family and coaches speak 반말 to a teenage player,
professionals speak 존댓말, friends of similar age use 반말 both ways. The hero answers elders
and professionals politely.
"""
from random import Random

import dialogue_engine as de

# ---------------------------------------------------------------- voices
# style: how the NPC talks / reg: how the hero answers ('polite' or 'casual')

def voice(p, hero_age, intimacy):
    g, diff = p.get('group'), (p.get('age') or hero_age) - hero_age
    if g == 'FAM':
        # V36: younger siblings have their own voice (they never talk like an elder)
        return ('grand', 'polite') if diff >= 40 else ('family', 'polite') if diff >= 18 else ('sibling', 'casual') if diff > 0 else ('sibling_young', 'casual')
    if g == 'PLY':
        return ('teammate', 'polite') if diff >= 2 else ('teammate', 'casual') if diff > -2 else ('teammate_junior', 'casual')
    if g == 'CLUB':
        return 'club', 'polite'
    if g in ('FRD', 'WFC') or (g in ('CIV', 'SPM', 'SPF', 'ACT', 'MOD', 'SNG') and abs(diff) <= 3):
        return ('celeb', 'polite') if intimacy < 30 or diff >= 5 else ('friend', 'casual')
    if g in ('AGT', 'LAW', 'DOC', 'TUT', 'MED', 'BIZ'):
        return 'pro', 'polite'
    return ('celeb', 'polite') if intimacy < 60 else ('celeb_close', 'polite')


def _has_batchim(w):
    c = ord(w[-1]) - 0xAC00
    return 0 <= c <= 11171 and c % 28 != 0


def _me(p, hero_age):
    diff, male = (p.get('age') or hero_age) - hero_age, p.get('sex') == 'M'
    if diff >= 40:
        return '할아버지' if male else '할머니'
    if diff >= 18:
        return '아빠' if male else '엄마'
    if diff > 0:
        return '형' if male else '누나'
    return '나'


def fill(text, p, hero_age):
    import re
    me = _me(p, hero_age)

    def sub(m):
        j = m.group(1) or ''
        if me == '나':
            return {'가': '내가', '는': '나는', '도': '나도', '한테': '나한테', '': '나'}[j]
        if j in ('가', '는'):
            j = {'가': '이', '는': '은'}[j] if _has_batchim(me) else j
        return me + j
    bro = '오빠' if p.get('sex') == 'F' else '형'
    return re.sub(r'\{me\}(가|는|도|한테)?', sub, text).replace('{son}', '아들').replace('{bro}', bro)


def recent_lines(mem, n=12):
    """Lines this person said recently (stored in their event log), so the next pick avoids them."""
    out = set()
    for ev in (mem or {}).get('events', [])[-n:]:
        for t in (ev.get('text'), (ev.get('follow') or {}).get('text')):
            if t:
                out.add(t)
        out.update(ev.get('open') or ())
    return out


def _pick(table, style, rng, avoid=None, p=None, hero_age=None):
    lines = table.get(style) or table.get({'grand': 'family'}.get(style, style))
    if not lines:
        return None
    if avoid and p is not None:
        fresh = [x for x in lines if fill(x, p, hero_age) not in avoid]
        if fresh:
            lines = fresh
    # Stable individual preferences; no change to relationship outcome or RNG state outside dialogue.
    mbti = (p or {}).get('mbti') or ''
    values = (p or {}).get('values') or {}
    def weight(line):
        w = 1.0
        if len(mbti) == 4:
            w *= 1.6 if (mbti[0] == 'I') == (len(line) < 25) else 1.0
            if mbti[2] == 'F' and any(x in line for x in ('마음','걱정','고마','기분')): w *= 2
            if mbti[2] == 'T' and any(x in line for x in ('판단','결과','계획','정리')): w *= 2
            if mbti[3] == 'J' and any(x in line for x in ('일정','계획','약속')): w *= 1.5
        if values.get('공감', 50) >= 70 and any(x in line for x in ('마음','걱정','고마')): w *= 1.5
        if (p or {}).get('age', 0) and p['age'] >= 40 and any(x in line for x in ('야,','오케이','진짜')): w *= .55
        return w
    return rng.choices(lines, weights=[weight(x) for x in lines], k=1)[0]


# ---------------------------------------------------------------- context lines (one at most)
CONTEXT = {
    'goal': {
        'family': ['지난 경기 골 넣는 거 봤어! 동네가 아주 난리가 났다.', '세상에, 네가 골을 넣다니. {me}는 소리 지르다가 목이 다 쉬었어.', '하이라이트만 열 번은 돌려 봤다.'],
        'sibling': ['야, 너 골 넣은 거 SNS에 다 돌더라.', '골 세리머니 그거 뭐야, 연습했지? 다 봤어.'],
        'club': ['지난 경기 골은 잘 봤다. 위치 선정이 좋았어.', '골 장면, 마무리까지 침착했다.'],
        'friend': ['야 너 골 넣은 거 하이라이트 떴더라!', '골 넣고 표정 관리 안 되던데? 다 봤다.'],
        'pro': ['지난 경기 득점 축하드려요.', '골 장면 봤어요. 반응이 꽤 좋습니다.'],
        'celeb': ['골 넣으셨다면서요? 축하해요!', '경기 하이라이트 봤어요. 멋있던데요.'],
        'celeb_close': ['골 넣은 거 봤어요! 진짜 축하해요.'],
    },
    'bad': {
        'family': ['지난 경기 힘들었지? 화면으로 보는데도 마음이 쓰이더라.', '경기 끝나고 표정이 안 좋더라. 괜찮아?'],
        'sibling': ['지난 경기 좀 꼬였더라. 기분 괜찮아?'],
        'club': ['지난 경기는 아쉬웠다. 영상은 봤겠지.', '지난 경기 내용, 너도 만족 못 하겠지.'],
        'friend': ['지난 경기 좀 안 풀리더라. 괜찮냐?', '야, 지난 경기는 그냥 잊어.'],
        'pro': ['지난 경기는 좀 아쉬웠죠.', '지난 경기 평점이 낮게 나왔더라고요.'],
        'celeb': ['지난 경기 힘드셨죠?'], 'celeb_close': ['지난 경기 보면서 마음 졸였어요.'],
    },
    'injury': {
        'family': ['다친 데는 좀 어때? 밥은 제대로 먹고 있지?', '아픈 건 좀 나아졌니? 무리하면 안 된다.'],
        'sibling': ['다리는 좀 어때? 집에서 다들 걱정 엄청 해.'],
        'club': ['몸 상태는 어떠냐. 의료진 말은 잘 듣고 있지?'],
        'friend': ['야, 다친 데는 괜찮아?'],
        'pro': ['부상 회복은 잘 되고 있어요?'], 'celeb': ['다치셨다고 들었어요. 괜찮아요?'], 'celeb_close': ['다친 데는 괜찮아요?'],
    },
    'callup': {
        'family': ['상위 팀으로 올라갔다며! {me}가 여기저기 자랑하고 다닌다.', '콜업 소식 들었어. 우리 {son} 장하다.'],
        'sibling': ['너 올라갔다며? 이제 연예인이네.'],
        'club': ['상위 팀 훈련 분위기는 다를 거다. 긴장 놓지 마라.'],
        'friend': ['너 콜업됐다며? 이제 사인 미리 받아 둬야겠다.'],
        'pro': ['콜업 축하드려요. 이제부터가 진짜 시작입니다.'], 'celeb': ['좋은 소식 들었어요. 축하해요!'], 'celeb_close': ['콜업 축하해요! 진짜 잘됐다.'],
    },
    'silence': {
        'family': ['연락이 통 없길래 무슨 일 있나 했다.', '요즘 얼굴 보기가 너무 힘들다.'],
        'sibling': ['살아 있었네? 연락 좀 해라.'],
        'club': ['요즘 통 얘기할 기회가 없었지.'],
        'friend': ['와, 연락 진짜 오랜만이다.', '너 요즘 바쁘다고 나 잊은 줄 알았다.'],
        'pro': ['오랜만에 연락드리네요.'], 'celeb': ['정말 오랜만이에요.'], 'celeb_close': ['오랜만이에요! 잘 지냈어요?'],
    },
    'angry': {
        'family': ['…무슨 일인데.'], 'sibling': ['…왜.'], 'club': ['용건만 말해라.'],
        'friend': ['…뭐.'], 'pro': ['말씀하세요.'], 'celeb': ['네, 무슨 일이세요.'], 'celeb_close': ['…네.'],
    },
}

# ---------------------------------------------------------------- scene openings
OPEN = {
    'care': {
        'family': ['요즘 숙소 생활은 어때? 밥은 잘 나오니?', '요즘 연락이 뜸해서 걱정했어. 어떻게 지내?', '감기 기운은 없고? 거기 날씨는 어때?', '요즘 잠은 잘 자? 목소리가 좀 피곤해 보인다.'],
        'sibling': ['요즘 어떻게 지내? 집에서 다들 네 얘기만 해.', '너 요즘 바쁘다고 집에 연락 안 하더라?', '{me}한테는 연락 좀 하고 살아라.', '숙소 생활 할 만해? 룸메이트는 착하고?'],
        'club': ['요즘 훈련 끝나고는 뭐 하고 지내나.', '팀 생활은 적응됐나. 불편한 건 없고.', '요즘 컨디션은 어떤지 직접 듣고 싶다.'],
        'friend': ['요즘 뭐 하고 지내? 연락이 뜸하더라.', '야, 요즘 축구 말고 사는 재미는 있냐?', '학교 애들이 너 요즘 어떻게 지내냐고 물어보더라.'],
        'pro': ['요즘 일정이 많이 바쁘시죠? 건강은 괜찮으세요?', '요즘 지내시는 건 어떠세요? 생활 쪽에 불편한 건 없고요?'],
        'celeb': ['요즘 잘 지내세요? 바쁘신 것 같던데.', '요즘 어떻게 지내세요? 소식이 궁금했어요.'],
        'celeb_close': ['요즘 잘 지내요? 얼굴 보기 힘드네요.'],
    },
    'promise': {
        'family': ['지난번에 집에 한번 온다고 했던 거, 기억하지?', '다음 휴가 때 같이 밥 먹기로 한 거 잊지 않았지?'],
        'sibling': ['너 저번에 나한테 밥 산다고 한 거 기억하냐?', '휴가 때 같이 가기로 한 데 있잖아. 그거 아직 유효하지?'],
        'club': ['지난번에 말한 개인 훈련 계획, 지키고 있나?', '나랑 약속한 거 기억하지. 행동으로 보여 줘야 한다.'],
        'friend': ['너 저번에 다음에 보자고 해 놓고 또 연락 없었지?', '우리 약속한 거 기억나? 이번엔 진짜 지켜라.'],
        'pro': ['지난번에 말씀드린 일정, 기억하고 계시죠?', '전에 약속하신 미팅 건, 아직 유효한가요?'],
        'celeb': ['저번에 다음에 보자고 했던 거, 기억하세요?'], 'celeb_close': ['우리 저번에 약속한 거 기억해요?'],
    },
    'career': {
        'family': ['앞으로 어떤 선수가 되고 싶은지, 요즘은 생각이 좀 정리됐니?', '이 길이 정말 네가 원하는 길인지, 가끔은 걱정된다.'],
        'sibling': ['너 진짜 유럽 빅클럽까지 갈 생각이야?', '나중에 국가대표 되면 나 경기장 VIP로 넣어 줘야 돼.'],
        'club': ['너는 3년 뒤에 어디에 있고 싶나.', '앞으로 어떤 선수로 성장하고 싶은지 말해 봐라.', '목표가 분명한 선수는 훈련할 때 눈빛부터 다르다. 네 목표는 뭐냐.'],
        'friend': ['너 진짜 프로로 끝까지 갈 거야? 대단하다.', '야, 너 나중에 TV 나오면 나 아는 척해 줘야 된다.'],
        'pro': ['장기적인 커리어 그림을 한번 같이 그려 보면 좋겠어요.', '어떤 무대에서 뛰고 싶은지가 정해져야 전략이 나옵니다.'],
        'celeb': ['운동선수는 목표를 어떻게 세워요? 궁금했어요.'], 'celeb_close': ['나중에 어디까지 가고 싶어요?'],
    },
    'feedback': {
        'family': ['요즘 네가 하는 선택들, {me}도 좀 듣고 싶다.', '네가 결정한 거 존중하지만, 한마디만 해도 될까?'],
        'sibling': ['솔직히 말해도 돼? 너 요즘 좀 변했어.', '{me}가 쓴소리 하나 해도 되냐?'],
        'club': ['요즘 네 플레이 선택에 대해 이야기 좀 하자.', '훈련 태도에 대해 한마디 하겠다. 들을 준비 됐나.', '영상 보면서 느낀 게 있다. 솔직하게 말해도 되겠지.'],
        'friend': ['야, 친구로서 하나만 말해도 되냐?', '너 요즘 좀 예민해진 것 같아. 괜찮아?'],
        'pro': ['최근 결정하신 것들에 대해 의견을 드려도 될까요?', '조금 냉정하게 말씀드려도 괜찮으시겠어요?'],
        'celeb': ['조언 하나 해도 될까요? 저도 비슷한 경험이 있어서요.'], 'celeb_close': ['솔직하게 말해도 돼요?'],
    },
    'work': {
        'family': ['이번 시즌은 계획을 좀 구체적으로 세워 보는 게 어떠니?', '돈 관리는 어떻게 하고 있어? 계획은 있니?'],
        'sibling': ['너 월급 들어오면 어디다 쓰는지 계획은 있냐?'],
        'club': ['이번 달 목표를 숫자로 정해 보자. 뭘로 하겠나.', '다음 경기까지 무엇을 고쳐 오겠나.'],
        'friend': ['너 시즌 끝나면 뭐 할 계획 있어?', '이번 방학에 뭐 할지 정했냐?'],
        'pro': ['이번 분기 계획을 현실적으로 세워 보시죠.', '숫자로 목표를 정해 두면 협상할 때도 유리합니다.'],
        'celeb': ['요즘 다음 계획 세우고 계세요?'], 'celeb_close': ['다음 시즌 계획은 세웠어요?'],
    },
    'conflict': {
        'family': ['지난번 일, 아직도 마음에 걸린다.', '그때 우리가 한 말들, 다시 이야기해 보고 싶어.'],
        'sibling': ['저번에 너 나한테 한 말, 아직도 좀 서운하다.', '우리 그때 왜 싸웠는지 기억은 나냐?'],
        'club': ['지난번 일로 서로 불편했다. 정리하고 가자.', '그때 네 태도는 이해가 안 됐다. 설명해 봐라.'],
        'friend': ['솔직히 그때 좀 서운했어.', '그때 일, 그냥 넘어가기엔 좀 걸리더라.'],
        'pro': ['지난번 일로 조금 서운했던 게 사실이에요.', '그때 일은 짚고 넘어가는 게 좋을 것 같습니다.'],
        'celeb': ['그때 일, 좀 마음에 걸렸어요.'], 'celeb_close': ['그때 일 아직 좀 서운해요.'],
    },
    'leisure': {
        'family': ['쉬는 날엔 뭐 하고 지내니? 축구만 하는 건 아니지?', '이번 주말엔 뭐 해? 시간 되면 {me}가 맛있는 거 해 줄게.'],
        'sibling': ['요즘 무슨 드라마 봐? 나 추천 좀 해 줘.', '주말에 영화 보러 갈래? 너 팝콘 사.'],
        'club': ['쉴 때는 제대로 쉬고 있나. 그것도 실력이다.', '휴식일에 뭐 하는지 궁금하군.'],
        'friend': ['주말에 뭐 하냐? 오랜만에 게임 한판 하자.', '요즘 재밌는 거 있으면 공유 좀 해.', '맛집 하나 찾았는데 같이 갈래?'],
        'pro': ['쉬는 날엔 주로 뭐 하세요?', '요즘 즐기시는 취미가 있으세요?'],
        'celeb': ['쉬는 날엔 뭐 하세요?', '요즘 빠져 있는 거 있어요?'], 'celeb_close': ['다음에 같이 놀러 갈래요?'],
    },
    'pressure': {
        'family': ['요즘 부담이 많지? 표정에서 다 보여.', '힘들면 힘들다고 말해도 된다. 그게 부끄러운 게 아니야.'],
        'sibling': ['너 요즘 스트레스 엄청 받는 것 같은데, 어떻게 풀어?'],
        'club': ['압박감이 생길 때 넌 어떻게 다스리나.', '큰 경기 앞두고 잠은 자나.'],
        'friend': ['너 요즘 좀 지쳐 보이는데 괜찮아?', '압박감 장난 아니지? 어떻게 버텨?'],
        'pro': ['요즘 받는 압박은 어떻게 관리하고 계세요?', '언론 관심이 늘면서 부담이 크시죠?'],
        'celeb': ['주목받는 거, 처음엔 진짜 힘들죠.'], 'celeb_close': ['요즘 많이 지쳐 보여요. 괜찮아요?'],
    },
}

# hero answers: same order and meaning as dialogue_engine.SCENES choices
ANSWERS = {
    'care': [
        {'polite': ['요즘 이야기 듣고 싶었어요. 연락 못 드려서 죄송해요.', '걱정해 주셔서 감사해요. 저도 보고 싶었어요.'], 'casual': ['요즘 네 얘기도 듣고 싶었어.', '연락 못 해서 미안. 나도 궁금했어.']},
        {'polite': ['서로 바쁠 때도 있는 거죠. 저는 잘 지내요.', '각자 할 일이 많잖아요. 너무 걱정 마세요.'], 'casual': ['서로 바쁠 때도 있는 거지.', '다들 바쁘잖아. 나는 잘 지내.']},
        {'polite': ['지금은 제 일정이 더 중요해요.', '요즘은 그런 거 신경 쓸 여유가 없어요.'], 'casual': ['내 일정이 더 중요해.', '요즘 그런 거 신경 쓸 시간 없어.']},
    ],
    'promise': [
        {'polite': ['기억하고 있어요. 일정 같이 맞춰 봐요.', '물론이죠. 이번엔 꼭 지킬게요.'], 'casual': ['기억하지. 일정 같이 맞춰 보자.', '당연하지. 이번엔 꼭 지킨다.']},
        {'polite': ['지금은 확답하기가 어려워요.', '일정이 유동적이라 조금만 기다려 주세요.'], 'casual': ['지금은 확답하기 어려워.', '일정이 계속 바뀌어서 좀 기다려 줘.']},
        {'polite': ['그 얘기는 그만했으면 좋겠어요.', '그건 지금 꺼낼 얘기가 아닌 것 같아요.'], 'casual': ['그 얘기는 이제 그만하자.', '지금 그 얘기 할 때 아니야.']},
    ],
    'career': [
        {'polite': ['더 높은 무대에 도전하고 싶어요.', '언젠가 최고의 리그에서 뛰고 싶어요.'], 'casual': ['더 높은 무대에 도전하고 싶어.', '언젠가 최고 리그에서 뛸 거야.']},
        {'polite': ['꾸준히 실력을 쌓는 게 먼저라고 생각해요.', '조급해하지 않고 한 단계씩 가고 싶어요.'], 'casual': ['꾸준히 실력 쌓는 게 먼저야.', '천천히, 한 단계씩 갈래.']},
        {'polite': ['축구도 중요하지만 제 삶도 중요해요.', '축구 말고도 지키고 싶은 게 있어요.'], 'casual': ['축구 말고도 내 생활이 중요해.', '축구가 전부는 아니잖아.']},
    ],
    'feedback': [
        {'polite': ['솔직한 조언 듣고 싶어요.', '부족한 점 있으면 말씀해 주세요.'], 'casual': ['솔직하게 말해 줘.', '부족한 거 있으면 그냥 말해.']},
        {'polite': ['일단은 제 방식대로 해 보고 싶어요.', '제가 판단해서 해 볼게요.'], 'casual': ['일단 내 방식대로 해 볼게.', '내가 알아서 해 볼게.']},
        {'polite': ['그건 제가 알아서 할 일이에요.', '그 부분은 신경 쓰지 않으셔도 돼요.'], 'casual': ['그건 네가 신경 쓸 일 아니야.', '그건 내 일이야.']},
    ],
    'work': [
        {'polite': ['구체적인 목표부터 정해 볼게요.', '숫자로 목표를 정해 보겠습니다.'], 'casual': ['구체적인 목표부터 정해 보자.', '숫자로 딱 정해 볼게.']},
        {'polite': ['무리하지 않고 차근차근 할게요.', '지금 할 수 있는 것부터 하겠습니다.'], 'casual': ['무리 안 하고 차근차근 갈래.', '할 수 있는 것부터 할게.']},
        {'polite': ['계획보다는 흐름대로 해 보고 싶어요.', '너무 정해 두면 오히려 답답해요.'], 'casual': ['계획보다는 그냥 자유롭게 할래.', '너무 정해 두면 답답해.']},
    ],
    'conflict': [
        {'polite': ['왜 서운하셨는지 듣고 싶어요.', '제가 놓친 게 있었다면 말씀해 주세요.'], 'casual': ['네가 왜 속상했는지 듣고 싶어.', '내가 뭘 놓쳤는지 말해 줘.']},
        {'polite': ['서로 생각이 다를 수도 있잖아요.', '저도 제 입장이 있었어요.'], 'casual': ['서로 생각이 다를 수도 있잖아.', '나도 내 입장이 있었어.']},
        {'polite': ['아직도 그 일로 그러세요?', '그 얘기는 이미 끝난 거 아니에요?'], 'casual': ['아직도 그 일로 그러는 거야?', '그거 이미 끝난 얘기잖아.']},
    ],
    'leisure': [
        {'polite': ['좋아하시는 것부터 이야기해 주세요.', '요즘 뭐에 빠져 계신지 궁금해요.'], 'casual': ['네가 좋아하는 것부터 얘기해 봐.', '요즘 뭐에 빠져 있는데?']},
        {'polite': ['새로운 걸 해 보고 싶어요.', '안 해 본 걸 해 보면 재밌을 것 같아요.'], 'casual': ['새로운 거 해 보고 싶어.', '안 해 본 거 해 보자.']},
        {'polite': ['앞으로 목표 얘기를 해 보고 싶어요.', '쉬는 것도 좋지만 목표 얘기가 더 재밌어요.'], 'casual': ['앞으로 목표 얘기나 하자.', '노는 것보다 목표 얘기가 더 재밌어.']},
    ],
    'pressure': [
        {'polite': ['믿을 만한 사람과 이야기하면서 풀어요.', '가족이나 친구한테 털어놓는 편이에요.'], 'casual': ['믿을 만한 사람한테 털어놔.', '친구들이랑 얘기하면서 풀지.']},
        {'polite': ['혼자 시간을 가지면서 정리해요.', '혼자 걷거나 음악 들으면서 풀어요.'], 'casual': ['혼자 시간 가지면서 정리해.', '혼자 걷거나 음악 들어.']},
        {'polite': ['결과를 내는 데만 집중해요.', '더 훈련하면서 잊어요.'], 'casual': ['결과 내는 데만 집중해.', '더 훈련하면서 잊어버려.']},
    ],
}

# NPC reaction to the engine result
REACT = {
    'warm': {
        'family': ['그렇게 말해 주니까 마음이 놓인다.', '우리 {son} 다 컸네. 그 말이 제일 듣고 싶었어.', '그래, {me}는 너 믿는다.'],
        'sibling': ['오, 웬일로 철든 소리를 하네.', '그 말 들으니까 좀 감동인데?', '그래, 그거면 됐어.'],
        'club': ['좋다. 그런 자세면 된다.', '그 말, 행동으로 보여 줄 거라 믿는다.', '마음에 드는 대답이다.'],
        'friend': ['역시 너다. 그렇게 말해 줄 줄 알았어.', '그 말 들으니까 기분 좋네.', '야, 오늘 좀 멋있다.'],
        'pro': ['좋습니다. 그 방향이면 저도 힘이 납니다.', '그 말씀 들으니 안심이 되네요.', '같은 생각이라 다행이에요.'],
        'celeb': ['그렇게 말해 주니까 고마워요.', '생각보다 훨씬 진지하시네요. 좋아요.'],
        'celeb_close': ['그 말 진짜 고마워요.', '역시, 그래서 내가 좋아하는 거예요.'],
    },
    'neutral': {
        'family': ['그래, 네 생각이 그렇다면.', '알았어. 그래도 {me}는 걱정이다.'],
        'sibling': ['음, 그래. 알겠어.', '그럴 수도 있지 뭐.'],
        'club': ['알겠다. 지켜보겠다.', '그렇군. 판단은 결과로 하자.'],
        'friend': ['그래, 그럴 수 있지.', '음… 알겠어.'],
        'pro': ['네, 무슨 말씀인지 알겠습니다.', '그렇게 생각하실 수 있죠.'],
        'celeb': ['그렇군요.', '네, 알겠어요.'], 'celeb_close': ['그래요, 무슨 말인지 알아요.'],
    },
    'upset': {
        'family': ['그 말은 좀 서운하다.', '{me} 마음도 좀 생각해 줘.'],
        'sibling': ['와, 말 좀 예쁘게 하지?', '그 말은 좀 서운하다.'],
        'club': ['실망스럽군.', '그런 태도로는 오래 못 간다.'],
        'friend': ['야, 그건 좀 서운하다.', '그렇게까지 말할 필요는 없잖아.'],
        'pro': ['솔직히 조금 당황스럽네요.', '그 말씀은 좀 아쉽습니다.'],
        'celeb': ['아… 그렇게 말씀하시니까 좀 서운하네요.'], 'celeb_close': ['그 말은 좀 상처예요.'],
    },
    'angry': {
        'family': ['너 지금 그게 무슨 말버릇이니.', '됐다. 그만하자.'],
        'sibling': ['됐어, 너랑 말 안 해.', '진짜 너무한다.'],
        'club': ['그만. 그 태도로 내 방에 다시 오지 마라.', '지금 그 말, 기억해 두겠다.'],
        'friend': ['너 진짜 변했다.', '됐다. 너랑 얘기하기 싫어.'],
        'pro': ['더 이야기하기 어렵겠네요.', '이런 식이면 저도 생각을 다시 해 봐야겠습니다.'],
        'celeb': ['…그만 끊을게요.'], 'celeb_close': ['그렇게 말할 줄은 몰랐어요.'],
    },
}

# follow-up question after the reaction (personal vs career themes)
THEME = {'care': 'personal', 'promise': 'personal', 'conflict': 'personal', 'leisure': 'personal', 'pressure': 'personal',
         'career': 'career', 'feedback': 'career', 'work': 'career'}
FOLLOW = {
    ('personal', 'good'): {
        'family': ['그럼 다음 휴가 때는 꼭 집에 들러라. 네가 좋아하는 거 해 놓을게.', '그럼 이번 주말엔 전화 한 통 꼭 해라. 알았지?', '그럼 다음에 집에 오면 같이 산책이나 하자.'],
        'grand': ['그럼 명절에는 꼭 얼굴 보여 다오. 할아버지 할머니는 그거면 된다.', '그럼 다음에 올 때는 하루 자고 가거라.'],
        'sibling': ['그럼 이번 주말에 시간 돼? 밥 사라.', '그럼 다음에 집에 올 때 나랑 영화 보러 가자.', '그럼 이번엔 진짜 약속 지켜라. 알았지?'],
        'club': ['그 마음가짐, 팀에도 좀 나눠 줘라. 할 수 있겠나.', '그럼 쉬는 날에도 생활 리듬은 지켜라. 알겠나.', '좋다. 그럼 어린 선수들한테도 본보기가 돼 줘라.'],
        'friend': ['그럼 우리 이번 주에 볼까?', '그럼 다음 휴가 때 애들 다 모아서 한번 보자.', '그럼 이번엔 네가 쏘는 거다?'],
        'pro': ['그럼 다음에 식사라도 하면서 더 이야기 나눌까요?', '그럼 다음 주쯤 한 번 더 시간 내 주실 수 있으세요?'],
        'celeb': ['그럼 다음에 시간 되면 커피 한잔해요.', '그럼 다음에 제 공연에 한번 와요.'],
        'celeb_close': ['다음엔 우리 진짜 같이 놀러 가요. 약속해요.', '그럼 이번 주 쉬는 날에 볼래요?'],
    },
    ('career', 'good'): {
        'family': ['그럼 그 목표를 위해서라도 몸 관리 잘해라. 약속하지?', '{me}가 도울 일 있으면 꼭 말해. 알았지?'],
        'grand': ['그래, 크게 되거라. 대신 몸은 꼭 아껴야 한다. 약속하자.'],
        'sibling': ['그럼 나중에 크게 되면 나 VIP석 줘라. 약속!', '그럼 SNS 관리는 내가 도와줄게. 콜?'],
        'club': ['그럼 이번 주 훈련에서 그걸 보여 줘라. 할 수 있겠나.', '좋다. 그 목표를 위한 개인 훈련 계획을 세워 와라.', '그럼 다음 경기에서 그 말 증명해 봐라.'],
        'friend': ['그럼 나중에 성공하면 나 잊지 마라. 약속해.', '그럼 다음 경기 끝나고 같이 밥 먹자. 축하 겸.'],
        'pro': ['그럼 그 방향으로 구체적인 일정부터 잡아 볼까요?', '그럼 단기 목표부터 같이 정리해 보시죠.'],
        'celeb': ['그럼 다음에 경기 보러 가도 돼요?'], 'celeb_close': ['그럼 나 경기 보러 가도 돼요?'],
    },
    ('personal', 'bad'): {
        'family': ['…그래도 밥은 챙겨 먹고 다니지? 무슨 일 있는 거 아니지?', '{me}가 뭐 서운하게 한 거 있니?'],
        'grand': ['허허, 무슨 일이 있는 게로구나. {me}한테는 말해 봐라.'],
        'sibling': ['너 요즘 무슨 일 있어? 솔직히 말해 봐.', '너 진짜 왜 그래? 무슨 일 있지?'],
        'club': ['요즘 무슨 일 있나. 평소 너답지 않다.'],
        'friend': ['너 요즘 무슨 일 있지? 그냥 말해.', '야, 나한테 서운한 거 있냐?'],
        'pro': ['혹시 제가 모르는 사정이 있으신 건가요?'],
        'celeb': ['혹시 무슨 일 있으세요?'], 'celeb_close': ['나한테 서운한 거 있어요?'],
    },
    ('career', 'bad'): {
        'family': ['그래도 {me}는 네가 다치지 않는 게 먼저다. 요즘 무슨 일 있니?'],
        'grand': ['허허, 마음이 많이 급한 게로구나. 무슨 일 있느냐.'],
        'sibling': ['너 그렇게 고집 부리다 후회한다? 무슨 일 있어?'],
        'club': ['그런 말이 나오는 데는 이유가 있겠지. 무슨 일 있나.'],
        'friend': ['너 요즘 좀 예민한 것 같아. 무슨 일 있어?'],
        'pro': ['요즘 고민이 있으신 것 같네요. 말씀해 주실 수 있어요?'],
        'celeb': ['제가 괜히 말 꺼냈나 봐요. 무슨 일 있어요?'], 'celeb_close': ['내가 괜히 말 꺼냈나 봐요. 무슨 일 있어요?'],
    },
}
TONE_ANSWERS = {
    'good': {
        'warm': {'polite': ['좋아요, 꼭 그렇게 해요. 신경 써 주셔서 감사해요.', '네, 꼭 그럴게요. 고맙습니다.'], 'casual': ['좋아, 꼭 그러자. 고마워.', '응, 꼭 그럴게. 진짜 고맙다.']},
        'practical': {'polite': ['네, 날짜랑 계획을 정해서 다시 말씀드릴게요.', '일정 확인해 보고 바로 연락드릴게요.'], 'casual': ['응, 날짜 정해서 다시 연락할게.', '일정 보고 바로 말해 줄게.']},
        'light': {'polite': ['하하, 그건 그때 가서 생각해 볼게요.', '너무 기대하진 마세요. 하하.'], 'casual': ['하하, 생각해 볼게.', '글쎄, 그때 봐서.']},
    },
    'bad': {
        'warm': {'polite': ['죄송해요. 요즘 제가 좀 예민했던 것 같아요.', '말이 심했어요. 사실 요즘 좀 힘들어요.'], 'casual': ['미안. 요즘 내가 좀 예민했나 봐.', '말이 심했다. 사실 요즘 좀 힘들어.']},
        'practical': {'polite': ['좀 정리가 되면 그때 차분히 말씀드릴게요.', '지금은 생각할 게 많아서요. 나중에 말씀드릴게요.'], 'casual': ['좀 정리되면 그때 얘기할게.', '지금은 생각할 게 많아서. 나중에 말할게.']},
        'light': {'polite': ['에이, 별일 아니에요.', '괜찮아요, 신경 쓰지 마세요.'], 'casual': ['별일 아니야, 신경 쓰지 마.', '아무것도 아니야.']},
    },
}
CLOSE = {
    ('warm', 'good'): {
        'family': ['그래, 그럼 됐다. 몸조심하고.', '그래 우리 {son}. 언제든 전화해.', '그 말 들으니까 {me}는 오늘 잠 잘 오겠다.'],
        'grand': ['허허, 그래그래. 그거면 됐다.', '그래, 우리 강아지. 건강이 제일이다.'],
        'sibling': ['오케이, 약속했다? 나중에 딴소리 하기 없기.', '그래, 기대한다?'],
        'club': ['좋다. 내일 훈련장에서 보자.', '그 말, 잊지 마라.'], 'friend': ['그래, 그럼 그때 보자!', '좋아, 기다린다!'],
        'pro': ['좋습니다. 그럼 또 연락드릴게요.', '그렇게 말씀해 주셔서 감사합니다.'],
        'celeb': ['좋아요. 그럼 또 연락해요.'], 'celeb_close': ['좋아요! 그럼 또 봐요.', '약속한 거예요!']},
    ('practical', 'good'): {
        'family': ['그래, 정해지면 {me}한테도 알려 줘.'], 'grand': ['그래, 네가 알아서 잘하겠지.'],
        'sibling': ['역시 계획형이네. 연락 기다린다.'],
        'club': ['좋다. 결과를 가지고 다시 와라.'], 'friend': ['오케이, 연락 기다린다.'], 'pro': ['좋습니다. 정리되면 바로 진행하죠.'],
        'celeb': ['좋아요. 연락 기다릴게요.'], 'celeb_close': ['좋아요, 연락 기다릴게요.']},
    ('light', 'good'): {
        'family': ['어휴, 너도 참. 그래도 웃으니까 좋다.'], 'grand': ['허허, 녀석 하고는.'],
        'sibling': ['하여튼 태평하다니까. 그래도 다행이다.'],
        'club': ['웃을 여유가 있다니 다행이군. 그래도 방심하지 마라.'], 'friend': ['하하, 너답다. 그래 나중에 봐.'],
        'pro': ['여유가 있으시네요. 좋습니다.'], 'celeb': ['하하, 재밌는 분이네요.'], 'celeb_close': ['하하, 진짜 못 말려요.']},
    ('warm', 'bad'): {
        'family': ['…그래, 그렇게 말해 주니 고맙다. 힘들면 언제든 말해.'], 'grand': ['그래, 다 지나간다. 힘들면 {me}한테 와라.'],
        'sibling': ['…뭐, 그렇게 말하니까 좀 풀린다. 힘들면 말해.'],
        'club': ['…솔직하게 말해 줘서 다행이다. 필요하면 내 방 문은 열려 있다.'], 'friend': ['…알았어. 힘들면 나한테 말해.'],
        'pro': ['…말씀해 주셔서 감사해요. 제가 도울 수 있는 건 돕겠습니다.'],
        'celeb': ['…네, 힘내요.'], 'celeb_close': ['…알았어요. 무리하지 마요.']},
    ('practical', 'bad'): {
        'family': ['그래, 정리되면 꼭 이야기해 줘. 기다릴게.'], 'grand': ['그래, 천천히 해라.'],
        'sibling': ['그래, 기다려 줄게. 대신 꼭 말해.'],
        'club': ['좋다. 대신 오래 끌지는 마라.'], 'friend': ['그래, 기다릴게.'], 'pro': ['네, 그럼 정리되시면 연락 주세요.'],
        'celeb': ['네, 그렇게 해요.'], 'celeb_close': ['그래요, 기다릴게요.']},
    ('light', 'bad'): {
        'family': ['별일 아닌 얼굴이 아닌데… 알았다. 나중에 이야기하자.'], 'grand': ['허허, 숨기는 게 있는 얼굴인데.'],
        'sibling': ['거짓말. 다 티 나거든?'],
        'club': ['별일 없는 선수 표정이 아니다. 됐다, 나가 봐라.'], 'friend': ['너 진짜 왜 그래? 됐어.'], 'pro': ['…네, 그렇게 말씀하시면 어쩔 수 없죠.'],
        'celeb': ['…네, 그만 끊을게요.'], 'celeb_close': ['그렇게 넘기지 마요.']},
}

TONES = ('warm', 'practical', 'light')


def _ctx(s, mem, career):
    import datetime as dt
    e = de.mood(mem)
    if e['anger'] >= 25:
        return 'angry'
    if s.injured:
        return 'injury'
    wh = career.get('weekly_history') or []
    if len(wh) >= 2 and wh[-1].get('tier', 0) > wh[-2].get('tier', 0):
        return 'callup'
    hist = career.get('history') or []
    if hist:
        last = hist[-1]
        if (s.date - dt.date.fromisoformat(last['date'])).days <= 10:
            st = last.get('stats', {})
            if st.get('goals'):
                return 'goal'
            if st.get('appearances') and st.get('rating_sum', 7) / st['appearances'] < 6.2:
                return 'bad'
    ev = [x for x in mem.get('events', []) if x.get('kind') in ('call', 'meeting', 'text')]
    if ev and (s.date - dt.date.fromisoformat(ev[-1]['day'])).days >= 42:
        return 'silence'
    return None


def opening(p, r, mem, s, week, career, scene):
    style, reg = voice(p, s.age, r.get('intimacy', 0))
    rng = Random(f'{s.seed}:{week}:{p["id"]}:open:{len(mem.get("events", []))}')
    lines = []
    ctx = _ctx(s, mem, career)
    avoid = recent_lines(mem)
    # 분노·부상은 항상, 그 밖의 최근 일은 일부 인물만 먼저 꺼낸다(모두가 같은 얘기를 하지 않도록).
    if ctx and (ctx in ('angry', 'injury') or rng.random() < .55):
        line = _pick(CONTEXT[ctx], style, rng, avoid, p, s.age)
        if line:
            lines.append(line)
    table = OPEN[scene]
    # Profession-specific questions, only where they match the actual conversation topic.
    job = p.get('job') or ''
    extra = []
    if scene == 'care':
        if p.get('group') == 'DOC': extra = ['요즘 몸 상태는 어떠세요? 불편한 곳은 없나요?', '훈련 뒤 회복은 잘 되고 있나요?', '수면이나 피로 상태는 어떠세요?']
        elif p.get('group') == 'LAW': extra = ['요즘 생활하면서 법률적으로 불편한 점은 없으세요?', '일정은 잘 소화하고 계신가요?']
        elif p.get('group') == 'WFC': extra = ['요즘 훈련은 어때요? 몸 상태는 괜찮아요?', '시즌 일정은 잘 소화하고 있어요?'] if reg == 'polite' else ['요즘 훈련 어때? 몸은 괜찮고?', '경기 많던데 회복은 잘하고 있어?']
    elif scene == 'career' and p.get('group') == 'AGT':
        extra = ['다음 계약에서 가장 중요하게 생각하는 조건은 뭔가요?', '장기적으로 어떤 리그에서 뛰고 싶으세요?', '출전 기회와 구단 수준 중 무엇을 우선하시나요?']
    if extra:
        table = dict(table, **{style: list(table.get(style, [])) + extra * 2})
    lines.append(_pick(table, style, rng, avoid, p, s.age))
    choices = [dict(id=str(i), label=rng.choice(ANSWERS[scene][i][reg])) for i in range(3)]
    return dict(style=style, reg=reg, scene=scene, lines=[fill(x, p, s.age) for x in lines], choices=choices)


def follow(p, r, mem, s, week, scene, reaction, event_id):
    style, reg = voice(p, s.age, r.get('intimacy', 0))
    rng = Random(f'{s.seed}:{week}:{p["id"]}:follow:{event_id}')
    good = 'good' if reaction in ('warm', 'neutral') else 'bad'
    avoid = recent_lines(mem)
    react = _pick(REACT[reaction], style, rng, avoid, p, s.age)
    question = _pick(FOLLOW[(THEME[scene], good)], style, rng, avoid, p, s.age)
    choices = [dict(id=t, label=rng.choice(TONE_ANSWERS[good][t][reg])) for t in TONES]
    return dict(style=style, reg=reg, react=fill(react, p, s.age), question=fill(question, p, s.age), choices=choices, good=good)


def close(p, r, mem, s, week, tone, good, event_id):
    """Closing line and the small relationship adjustment for the second answer."""
    style, _ = voice(p, s.age, r.get('intimacy', 0))
    rng = Random(f'{s.seed}:{week}:{p["id"]}:close:{event_id}:{tone}')
    v = p.get('values') or {}
    if tone == 'warm':
        delta = dict(intimacy=1.0, conflict=0) if good == 'good' else dict(intimacy=.6, conflict=-1)
    elif tone == 'practical':
        delta = dict(trust=.8 if v.get('성취', 60) >= 60 or v.get('안정', 60) >= 60 else .4)
    elif good == 'good':
        delta = dict(intimacy=.5) if v.get('자율', 60) >= 60 else {}
    else:
        delta = dict(conflict=1.5, trust=-.5)
    return fill(_pick(CLOSE[(tone, good)], style, rng, recent_lines(mem), p, s.age), p, s.age), delta


# ---------------------------------------------------------------- V36 extra lines
def _merge():
    import talk_lines as X
    for name in ('CONTEXT', 'OPEN', 'REACT', 'FOLLOW', 'CLOSE'):
        base, extra = globals()[name], getattr(X, name)
        for key, styles in extra.items():
            tbl = base.setdefault(key, {})
            for style, lines in styles.items():
                cur = tbl.setdefault(style, [])
                cur.extend(x for x in lines if x not in cur)
    for name, extra in list(X.TOPUP.items()) + list(X.TOPUP2.items()):
        base = globals()[name]
        for key, styles in extra.items():
            tbl = base.setdefault(key, {})
            for style, lines in styles.items():
                cur = tbl.setdefault(style, [])
                cur.extend(x for x in lines if x not in cur)
    for scene, opts in X.ANSWERS.items():
        for i, regs in enumerate(opts):
            for reg, lines in regs.items():
                cur = ANSWERS[scene][i][reg]
                cur.extend(x for x in lines if x not in cur)
    for good, tones in X.TONE_ANSWERS.items():
        for tone, regs in tones.items():
            for reg, lines in regs.items():
                cur = TONE_ANSWERS[good][tone][reg]
                cur.extend(x for x in lines if x not in cur)


_merge()
