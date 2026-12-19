"""Deterministic, matched conversation bundles; no external service."""
from random import Random
from social import romance_allowed
from talk_catalog import CATALOG
import dialogue_engine as de

PRIVATE={'연애','결혼','육아','사랑','질투','설렘'}
CLOSE={'비밀','외로움','슬픔','후회','가족','부모','형제','불안'}
PRO={'계약','이적','연봉','투자','사업','광고','업무','직장생활'}
FOOT={'경기','훈련','전술','기술','포지션','동료 선수','감독','상대팀','심판','국가대표'}
ROM={'썸','연인','동거','약혼','배우자','파트너'}
# Each tuple: question, three matched answers, three matched reactions.
SPECIAL=[
('인사','일상 인사','안녕하세요! 잘 지내셨어요?','안녕! 잘 지냈어?',('네, 잘 지냈어요.','덕분에 잘 지냈어요.','요즘 조금 바빴어요.'),('응, 잘 지냈어.','덕분에 잘 지냈지.','요즘 좀 바빴어.'),('다행이네요.','반가워요.','오늘은 조금 여유가 있으면 좋겠네요.')),
('안부','식사','요즘 식사는 잘 챙기세요?','밥은 잘 챙겨 먹어?',('네, 잘 챙기고 있어요.','가끔 거를 때가 있어요.','요즘은 식단에 신경 쓰고 있어요.'),('응, 잘 먹고 있어.','가끔 거르긴 해.','요즘 식단에 신경 써.'),('다행이네요.','끼니는 거르지 않았으면 좋겠어요.','꾸준히 챙기는 게 좋겠네요.')),
('안부','수면','요즘 잠은 잘 주무세요?','요즘 잠은 잘 자?',('네, 충분히 자요.','조금 부족해요.','일찍 자려고 노력해요.'),('응, 충분히 자.','조금 부족해.','일찍 자려고 해.'),('다행이네요.','쉴 시간도 챙기세요.','좋은 습관이네요.')),
('안부','근황','최근에 어떻게 지내셨어요?','요새 뭐 하고 지내?',('평소처럼 지내요.','요즘 꽤 바빠요.','새로운 일을 알아보고 있어요.'),('평소처럼 지내.','요즘 꽤 바빠.','새로운 일을 알아보고 있어.'),('평온한 것도 좋죠.','무리하지 마세요.','어떤 일인지 궁금하네요.')),
('인사','오랜만','오랜만이에요. 반가워요!','오랜만이다! 반갑네.',('저도 반가워요.','정말 오랜만이네요.','요즘 어떻게 지내셨어요?'),('나도 반가워.','진짜 오랜만이다.','요즘 어떻게 지냈어?'),('이렇게 이야기하니 좋네요.','그러게요.','저는 잘 지내고 있어요.')),
('관계','그리움','다음에 언제 볼 수 있을까요?','다음에 언제 볼까?',('시간을 맞춰 보고 싶어요.','일정을 확인해 볼게요.','당분간은 조금 어려워요.'),('시간 맞춰 보자.','일정 확인해 볼게.','당분간은 좀 어려워.'),('좋아요, 기대할게요.','편할 때 알려 주세요.','알겠어요. 무리하지 마세요.')),
('관계','애정','함께 있으면 마음이 편해요.','너랑 있으면 마음이 편해.',('저도 그래요.','그렇게 말해 줘서 고마워요.','서로 편하게 지냈으면 좋겠어요.'),('나도 그래.','그렇게 말해 줘서 고마워.','서로 편하게 지내자.'),('같은 마음이라 좋네요.','솔직하게 말하고 싶었어요.','저도 그렇게 생각해요.')),
]
CASUAL={'다행이네요.':'다행이다.','반가워요.':'반가워.','그러게요.':'그러게.','저는 잘 지내고 있어요.':'난 잘 지내.','무리하지 마세요.':'무리하지 마.','좋은 습관이네요.':'좋은 습관이네.','쉴 시간도 챙기세요.':'쉴 시간도 챙겨.','좋아요, 기대할게요.':'좋아, 기대할게.','편할 때 알려 주세요.':'편할 때 알려 줘.','알겠어요. 무리하지 마세요.':'알겠어. 무리하지 마.','같은 마음이라 좋네요.':'같은 마음이라 좋다.','솔직하게 말하고 싶었어요.':'솔직하게 말하고 싶었어.','저도 그렇게 생각해요.':'나도 그렇게 생각해.'}
CASUAL.update({'오늘은 조금 여유가 있으면 좋겠네요.':'오늘은 좀 여유가 있으면 좋겠다.','끼니는 거르지 않았으면 좋겠어요.':'끼니는 거르지 않았으면 좋겠어.','꾸준히 챙기는 게 좋겠네요.':'꾸준히 챙기는 게 좋겠다.','평온한 것도 좋죠.':'평온한 것도 좋지.','어떤 일인지 궁금하네요.':'어떤 일인지 궁금하네.','이렇게 이야기하니 좋네요.':'이렇게 이야기하니 좋네.'})
# Matched question/answer families; no unrelated generic career answers.
FORMS=[
('{x}에 대해서는 어떻게 생각하세요?','{x}에 대해서는 어떻게 생각해?',('긍정적으로 생각해요.','상황에 따라 다를 것 같아요.','아직 깊이 생각해 보지 않았어요.'),('긍정적으로 생각해.','상황에 따라 다를 것 같아.','아직 깊이 생각해 보진 않았어.'),('그런 생각이군요.','상황마다 다르긴 하죠.','천천히 생각해 봐도 좋겠네요.')),
('{x}, 평소에도 관심이 있으세요?','{x}, 평소에도 관심 있어?',('네, 관심이 많아요.','가끔 관심을 갖는 정도예요.','별로 관심은 없어요.'),('응, 관심 많아.','가끔 관심 갖는 정도야.','별로 관심은 없어.'),('관심사가 하나 더 있네요.','그 정도도 괜찮죠.','사람마다 관심사는 다르니까요.')),
('{x} 이야기를 한번 나눠 보고 싶었어요. 괜찮으세요?','{x} 얘기 한번 해 보고 싶었어. 괜찮아?',('좋아요. 이야기해 봐요.','짧게 이야기해 볼까요?','오늘은 다른 이야기가 좋겠어요.'),('좋아. 얘기해 보자.','짧게 얘기해 볼까?','오늘은 다른 얘기가 좋겠어.'),('좋아요.','부담 없이 이야기해요.','그럼 다음에 이야기해요.')),
('{x}에 관해 새로운 걸 알아보는 편이세요?','{x}에 관해 새로운 걸 알아보는 편이야?',('네, 알아보는 편이에요.','필요할 때만 알아봐요.','그다지 알아보지 않아요.'),('응, 알아보는 편이야.','필요할 때만 알아봐.','그다지 알아보진 않아.'),('새로운 걸 배우는 재미가 있죠.','필요할 때 알아보는 것도 좋죠.','그럴 수 있죠.')),
]
CASUAL.update(dict(zip([z for f in FORMS for z in f[4]],['그런 생각이구나.','상황마다 다르긴 하지.','천천히 생각해 봐도 좋겠다.','관심사가 하나 더 있네.','그 정도도 괜찮지.','사람마다 관심사는 다르니까.','좋아.','부담 없이 얘기하자.','그럼 다음에 얘기하자.','새로운 걸 배우는 재미가 있지.','필요할 때 알아보는 것도 좋지.','그럴 수 있지.'])))
def bundle(p,r,m,s,week,scene):
    from talk_rich import registers
    style,npc_reg,reg=registers(p,s.age,r.get('intimacy',0),r.get('status','')); casual=npc_reg=='casual'; hero_casual=reg=='casual'
    rng=Random(f'{s.seed}:{week}:{p["id"]}:variety:{m.get("event_count",len(m.get("events",[])))}:{scene}')
    intimacy=r.get('intimacy',0); status=r.get('status',''); adult=s.age>=18 and (p.get('age') or 0)>=18
    romantic=status in ROM and p.get('group')!='FAM' and romance_allowed(s,p) and not s.story_restricted
    recent={e.get('dialogue_topic') for e in m.get('events',[])[-24:]}
    if scene=='conflict': return None
    cats=[k for k in CATALOG if k not in PRIVATE and (k not in CLOSE or intimacy>=55) and (k not in PRO or p.get('group') in ('AGT','LAW','BIZ','CLUB','PLY','WFC'))]
    if (p.get('mbti') or '')[:1]=='I': cats+=['독서','음악','영화','일상생활'][:3]*2
    if (p.get('mbti') or '')[:1]=='E': cats+=['여행','친구','공연']*2
    if romantic: cats+=['연애','사랑','설렘']*3
    if romantic and status in ('연인','동거','약혼','배우자'): cats+=['결혼','육아','질투']
    if p.get('group') in ('PLY','WFC','CLUB','AGT','SPM','SPF'): cats+=list(sorted(FOOT))*2
    if p.get('group')=='DOC': cats+=['건강','수면','안부']*5
    if p.get('group')=='AGT': cats+=['계약','이적','진로']*5
    if p.get('group')=='LAW': cats+=['계약','책임','정의']*5
    if p.get('group')=='BIZ': cats+=['사업','저축','소비']*5
    special=[x for x in SPECIAL if (x[0]!='관계' or romantic) and f'{x[0]}:{x[1]}' not in recent]
    if special and rng.random()<.28:
        k,x,pol,cas,pa,ca,react=rng.choice(special); attitudes=['neutral','neutral','neutral']; q=cas if casual else pol; ans=ca if hero_casual else pa
    else:
        pool=[(k,x) for k in cats for x in CATALOG[k] if f'{k}:{x}' not in recent]
        if not pool: pool=[(k,x) for k in cats for x in CATALOG[k]]
        k,x=rng.choice(pool); form=rng.randrange(len(FORMS));pol,cas,pa,ca,react=FORMS[form];attitudes= ['respect','neutral','honesty'] if form==0 else ['neutral','neutral','honesty'] if form==1 else ['listen','neutral','boundary'] if form==2 else ['neutral','neutral','honesty']; q=(cas if casual else pol).format(x=x); ans=ca if hero_casual else pa
    if casual: react=tuple(CASUAL[z] for z in react)
    return dict(style=style,reg=reg,npc_reg=npc_reg,scene=scene,lines=[q],choices=[dict(id=str(i),label=a) for i,a in enumerate(ans)],reactions=list(react),attitudes=attitudes,topic=f'{k}:{x}')
