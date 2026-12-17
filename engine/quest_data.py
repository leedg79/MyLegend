"""Quest templates (V36 stage 1): D 친구 사업 검증, E 악성 언론 보도, A 사라진 이적 제안.

Texts and numbers only; the rules live in quest_world.py.
Each action: who (selector), hours, cost, clue it can give, and the hint shown when nobody fits.
Each choice: required clues (any of), and the result is computed from the hidden facts in quest_world.
"""

TEMPLATES = {
    'D': dict(
        title='친구의 사업 제안', kind='탐색형', weeks=4, cooldown=16, offered=True,
        intro='{giver_ga} 새 사업을 시작한다며 €{amount} 투자를 부탁했다. 8주 후 정산할 예정이라고 한다.',
        actions=[
            dict(id='plan', label='사업계획과 투자 조건 자세히 듣기', who='giver', hours=1, clue='plan'),
            dict(id='finance', label='자산관리 전문가에게 사업성 물어보기', who='finance', hours=1, cost=300, clue='finance',
                 hint='세무·투자·회계 쪽 전문가를 알거나 전담 변호사가 있어야 합니다. 에이전트에게 대신 물어볼 수도 있습니다.'),
            dict(id='agent_check', label='에이전트에게 대신 알아봐 달라고 하기', who='agent', hours=1, clue='finance_rough',
                 hint='계약한 에이전트가 있어야 합니다.'),
            dict(id='industry', label='같은 업계 사람에게 시장 분위기 듣기', who='biz', hours=1, clue='industry',
                 hint='사업가 지인이 있어야 합니다. 친구들에게 소개를 부탁해 보세요.'),
            dict(id='legal', label='변호사에게 계약서 검토 받기', who='legal', hours=1, cost=500, clue='contract',
                 hint='법률 자문·스포츠 계약 변호사를 알거나 전담 변호사가 있어야 합니다.'),
        ],
        choices=[
            dict(id='invest', label='전액 투자', needs=['plan']),
            dict(id='conditional', label='지분·손실 보호 조항을 넣고 절반만 투자', needs=['contract']),
            dict(id='decline', label='정중히 거절', needs=[]),
        ],
    ),
    'E': dict(
        title='악성 언론 보도', kind='탐색형', weeks=2, cooldown=20, offered=False,
        intro='부정적인 기사가 났다 — {headline} 누가, 왜 흘린 이야기일까?',
        actions=[
            dict(id='reporter', label='친한 기자에게 기사 배경 묻기', who='media', hours=1, clue='source',
                 hint='언론인 지인이 있어야 합니다. 신뢰도가 낮으면 말을 아낍니다.'),
            dict(id='club', label='구단 관계자·동료에게 분위기 묻기', who='club', hours=1, clue='inside',
                 hint='구단 코칭스태프나 친한 팀 동료가 있어야 합니다.'),
            dict(id='agent', label='에이전트와 대응 전략 논의', who='agent', hours=1, clue='strategy',
                 hint='계약한 에이전트가 있어야 합니다.'),
            dict(id='lawyer', label='변호사에게 법적 대응 상담', who='legal', hours=1, cost=500, clue='legal',
                 hint='법률 자문·스포츠 계약 변호사를 알거나 전담 변호사가 있어야 합니다.'),
        ],
        choices=[
            dict(id='statement', label='공식 해명문 발표', needs=[]),
            dict(id='interview', label='단독 인터뷰로 직접 이야기하기', needs=['strategy', 'source']),
            dict(id='direct', label='당사자와 직접 대화하기', needs=['source_known']),
            dict(id='correction', label='정정보도 요청', needs=['legal']),
            dict(id='ignore', label='무대응', needs=[]),
        ],
        headlines={
            'misquote': '{name}, "지금 팀은 내 수준이 아니다"?',
            'insider': '훈련장 태도 논란… 코칭스태프와 불화설',
            'rival': '몸값 거품 논란, "벌써 이적만 생각한다"',
        },
    ),
    'A': dict(
        title='사라진 이적 제안', kind='탐색형', weeks=3, cooldown=26, offered=False,
        intro='{giver}: "{club}에서 관심을 보였는데 갑자기 연락이 끊겼습니다. 안에서 반대가 있었던 것 같아요."',
        actions=[
            dict(id='agent', label='에이전트에게 자세히 듣기', who='agent', hours=1, clue='internal'),
            dict(id='insider', label='{club} 사정을 아는 선수에게 물어보기', who='insider', hours=1, clue='cause',
                 hint='{club}에서 뛰고 있거나 뛰었던 선수와 아는 사이여야 합니다. 선수 화면에서 소개를 부탁해 보세요.'),
            dict(id='network', label='에이전트 인맥에 수소문 부탁하기', who='agent', hours=1, clue='cause_rough', retry=True,
                 hint='계약한 에이전트가 있어야 합니다.'),
            dict(id='coach', label='우리 구단 코치에게 그 구단 이야기 듣기', who='coach', hours=1, clue='coach_view',
                 hint='우리 구단 코칭스태프와 친해져야 합니다.'),
        ],
        choices=[
            dict(id='clear', label='오해를 풀 자료를 보내 다시 설득', needs=['cause']),
            dict(id='terms', label='연봉 요구를 낮춰 다시 제안', needs=['cause', 'cause_rough']),
            dict(id='other', label='다른 구단을 알아봐 달라고 하기', needs=[]),
            dict(id='drop', label='이번 건은 접기', needs=[]),
        ],
        causes={
            'evaluation': '스카우트 보고서에 "압박 상황에서 판단이 느리다"는 평가가 올라가 감독이 반대했다',
            'finance': '구단이 이번 여름 예산을 줄이면서 연봉 조건이 맞지 않았다',
            'rival': '같은 포지션의 다른 선수를 먼저 영입하기로 했다',
            'tactics': '감독이 전술을 바꾸면서 우리 포지션 우선순위가 내려갔다',
        },
    ),
}

CLUE_TEXT = {
    'D': {
        'plan': '사업계획: {plan}',
        'finance': '전문가 의견: {finance}',
        'finance_rough': '에이전트 의견: {finance_rough}',
        'industry': '업계 분위기: {industry}',
        'contract': '계약서 검토: {contract}',
    },
    'E': {
        'source': '기자의 귀띔: {source}',
        'inside': '구단 분위기: {inside}',
        'strategy': '에이전트 조언: {strategy}',
        'legal': '변호사 의견: {legal}',
    },
    'A': {
        'internal': '에이전트: {internal}',
        'cause': '확인한 이유: {cause}',
        'cause_rough': '수소문 결과: {cause_rough}',
        'coach_view': '코치 의견: {coach_view}',
    },
}

# hidden facts -> clue texts
D_TEXT = {
    'sound': dict(plan='매장 두 곳, 이미 단골이 있고 3년 수익 계획이 꼼꼼하다',
                  finance='수익성은 무난합니다. 큰돈은 아니어도 손해 볼 구조는 아닙니다',
                  finance_rough='들어 보니 꽤 탄탄한 사업 같습니다',
                  industry='그 업종은 요즘 괜찮다. 자리만 좋으면 버틴다',
                  contract='지분과 배당 조항이 제대로 들어가 있다'),
    'risky': dict(plan='온라인 브랜드를 새로 만든다. 광고비 계획이 크다',
                  finance='경쟁이 심해서 절반은 1년 안에 접습니다. 잃을 수도 있습니다',
                  finance_rough='위험해 보입니다. 감당할 수 있는 만큼만 하시죠',
                  industry='요즘 그 시장은 포화다. 광고비 싸움이라 쉽지 않다',
                  contract='지분은 있지만 손실이 나도 추가 출자 의무가 있다 — 보호 조항이 필요하다'),
    'scam': dict(plan='"확실한 투자처"라는 말뿐, 숫자는 대충이다. 돈을 빨리 보내 달라고 한다',
                 finance='재무 자료 숫자가 서로 맞지 않습니다. 매우 위험합니다',
                 finance_rough='뭔가 이상합니다. 서두르는 게 마음에 걸려요',
                 industry='그런 회사 이름은 처음 들어 본다. 업계에서 아는 사람이 없다',
                 contract='지분 조항이 아예 없다. 돈을 빌려주는 것과 다를 바 없다'),
}
E_TEXT = {
    'misquote': dict(source='인터뷰 한 문장을 앞뒤 잘라서 쓴 겁니다. 악의라기보다 조회수 욕심이죠',
                     inside='구단 안에서는 별 얘기 없다. 다들 기사가 이상하다고 한다',
                     strategy='말이 잘린 거라면 원문을 공개하고 정정을 요청하는 게 제일 깔끔합니다',
                     legal='원문 녹취가 있으면 정정보도 청구가 가능합니다'),
    'insider': dict(source='구단 안쪽 사람이 흘린 이야기라고 들었어요. 코칭스태프 쪽입니다',
                    inside='훈련 때 지적받고 표정 굳은 걸 누가 크게 만든 것 같다. 코치 한 분이 서운해한다',
                    strategy='구단 내부 문제면 언론보다 당사자와 먼저 푸는 게 맞습니다',
                    legal='사실 관계가 애매해서 법적 대응은 실익이 적습니다'),
    'rival': dict(source='경쟁 선수 쪽 에이전시에서 나온 말이라는 소문이 있어요',
                  inside='구단은 오히려 감싸는 분위기다. 기사 출처가 밖인 것 같다',
                  strategy='밖에서 흘린 거면 인터뷰로 우리 이야기를 직접 하는 게 효과적입니다',
                  legal='출처를 특정하기 어려워 소송은 권하지 않습니다'),
}
A_TEXT = dict(
    internal='구단 안에서 반대 의견이 있었던 건 확실합니다. 이유는 저도 정확히는 모르겠어요',
    rough={'evaluation': '경기력 평가 쪽 문제였다는 말이 있습니다',
           'finance': '돈 문제였다는 얘기가 들립니다',
           'rival': '다른 선수 영입과 관련 있다고 합니다',
           'tactics': '감독 쪽 사정이라는 말이 있습니다'},
    coach={'evaluation': '그 구단 감독은 압박 상황 대처를 유독 중시한다. 영상을 잘 골라 보내 봐라',
           'finance': '그 구단 요즘 돈 문제로 시끄럽다는 얘기가 있다',
           'rival': '그 구단은 원래 한 포지션에 한 명만 크게 쓴다',
           'tactics': '그 감독은 시즌 중에도 전술을 자주 바꾸는 사람이다'},
)
