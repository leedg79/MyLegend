"""Offline, stateful dialogue. Only the game engine changes relationships."""
import random
from collections import Counter

# Each scene contains a concern, three contrasting spoken choices and response variants.
SCENES={
'care':('요즘 서로 연락이 뜸한 것 같아. 어떻게 지내?', [('요즘 네 이야기도 듣고 싶었어.','empathy'),('서로 바쁠 때도 있는 거지.','autonomy'),('내 일정이 더 중요해.','dismiss')]),
'promise':('전에 이야기했던 약속, 기억하고 있어?', [('기억하고 있어. 일정을 같이 맞춰보자.','stability'),('지금은 확답하기 어려워.','autonomy'),('그 얘기는 이제 그만하자.','dismiss')]),
'career':('앞으로 어떤 선수로 성장하고 싶어?', [('더 높은 무대에 도전하고 싶어.','achievement'),('꾸준히 실력을 쌓는 게 우선이야.','stability'),('축구 말고도 내 생활이 중요해.','autonomy')]),
'feedback':('요즘 네가 하는 선택에 대해 이야기하고 싶어.', [('솔직한 조언을 듣고 싶어.','respect'),('내 방식대로 해보고 싶어.','autonomy'),('그건 네가 신경 쓸 일이 아니야.','dismiss')]),
'work':('이번에는 현실적인 계획을 세워보는 게 어때?', [('구체적인 목표부터 정해보자.','achievement'),('무리하지 않고 차근차근 가자.','stability'),('계획보다 자유롭게 하는 게 좋아.','autonomy')]),
'conflict':('지난번 이야기가 아직 마음에 걸려.', [('네가 왜 속상했는지 듣고 싶어.','empathy'),('서로 생각이 다를 수도 있잖아.','autonomy'),('아직도 그 일로 그러는 거야?','dismiss')]),
'leisure':('오늘은 어떤 이야기를 하고 싶어?', [('네가 좋아하는 것부터 이야기하자.','empathy'),('새로운 경험을 해보고 싶어.','autonomy'),('앞으로의 목표를 이야기해 보자.','achievement')]),
'pressure':('부담이 쌓이면 어떻게 풀어내는 편이야?', [('믿을 만한 사람과 이야기해.','empathy'),('혼자 시간을 가지는 편이야.','autonomy'),('결과를 내는 데 집중해.','achievement')]),
}
ROLE={'CLUB':['career','feedback','work'],'AGT':['career','work'],'DOC':['pressure','work'],'LAW':['work','promise'],'BIZ':['work','career'],'MED':['feedback','career'],'WFC':['career','feedback'],'FAM':['care','promise','pressure'],'FRD':['leisure','care','promise']}
REPLIES={'warm':['그렇게 생각해 줘서 고마워.','그 말은 마음에 와닿네.','우리 생각이 꽤 잘 맞는 것 같아.'], 'neutral':['그럴 수도 있겠네.','네 생각은 알겠어.','조금 더 생각해 볼게.'], 'upset':['그 말은 좀 서운하네.','내 입장도 생각해 줬으면 좋겠어.','우리가 생각하는 방향이 다른 것 같아.'], 'angry':['지금은 더 이야기하고 싶지 않아.','그런 식으로 말하면 나도 화가 나.','오늘은 여기까지 하자.']}
def clamp(x,lo=0,hi=100):return max(lo,min(hi,x))
def mood(m):return m.setdefault('emotion',{'anger':0.,'hurt':0.,'positive':0.,'offenses':0})
def cool(m):
 e=mood(m);e['anger']*=.75;e['hurt']*=.85;e['positive']*=.85

def prompt(p,r,m,seed):
 rng=random.Random(str(seed));e=mood(m);keys=ROLE.get(p.get('group'),['leisure','care','career']);keys=list(keys)+['leisure']
 if e['hurt']>15 or r.get('conflict',0)>25:keys=['conflict','care']
 if any(x.get('kind')=='appointment' for x in m.get('events',[])[-5:]):keys+=['promise']
 recent=[x.get('scene') for x in m.get('events',[])[-3:]];pool=[x for x in keys if x not in recent] or keys
 k=rng.choice(pool);line,choices=SCENES[k];return {'scene':k,'line':line,'choices':[{'id':str(i),'label':v[0]} for i,v in enumerate(choices)]}

def resolve(p,r,m,scene,choice,seed,meeting=False):
 if scene not in SCENES or str(choice) not in ('0','1','2'):raise ValueError('대화 선택 오류')
 line,options=SCENES[scene];spoken,tag=options[int(choice)];v=p.get('values') or {};e=mood(m);rng=random.Random(str(seed));mbti=p.get('mbti') or ''
 val={'empathy':v.get('공감',60),'autonomy':v.get('자율',60),'stability':v.get('안정',60),'achievement':v.get('성취',60),'respect':max(v.get('성취',60),v.get('공감',60))}.get(tag,0)
 score=(val-60)/13+(r.get('trust',30)-50)/75-e['anger']/23-e['hurt']/40+rng.uniform(-.65,.65)
 if tag=='dismiss':score=-2.1-e['offenses']*.35-v.get('공감',60)/100
 if tag=='empathy' and 'F' in mbti:score+=.35
 if tag=='autonomy' and v.get('안정',60)>80:score-=.7
 if scene=='conflict' and tag=='empathy':score+=1.2
 if scene=='conflict' and tag=='dismiss':score-=1.2
 factor=1.6 if meeting else 1
 if score>=.5:kind='warm';delta=dict(intimacy=min(3,1+score*.65)*factor,trust=.9*factor,respect=.5*factor,conflict=-1.3*factor);e['anger']*=.65;e['hurt']*=.7;e['positive']=clamp(e['positive']+7)
 elif score>=-.65:kind='neutral';delta=dict(intimacy=.15,trust=.1);e['hurt']*=.95
 elif score>=-2.5:kind='upset';delta=dict(intimacy=-1.5*factor,trust=-.8*factor,conflict=2*factor);e['hurt']=clamp(e['hurt']+9)
 else:kind='angry';delta=dict(intimacy=-3.5*factor,trust=-2*factor,respect=-1*factor,conflict=5*factor);e['anger']=clamp(e['anger']+14);e['hurt']=clamp(e['hurt']+10)
 if tag=='dismiss':e['offenses']+=1
 elif kind=='warm':e['offenses']=max(0,e['offenses']-1)
 return rng.choice(REPLIES[kind]),delta,dict(scene=scene,choice=str(choice),user=spoken,reaction=kind)
