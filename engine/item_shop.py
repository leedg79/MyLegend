"""Approved V17 item catalogue. Unsupported effects cannot be purchased."""
CATALOG={}
def add(key,name,grade,category,price,description,**kw):
    CATALOG[key]=dict(key=key,name=name,grade=grade,category=category,price=price,description=description,enabled=kw.pop('enabled',True),**kw)
for i,(key,m,price,grade) in enumerate(zip(('boost125','boost150','boost200','boost300'),(1.25,1.5,2,3),(1500,2500,4000,6000),('일반','희귀','영웅','전설')),1):
    add(key,f'성장 부스터 {i}',grade,'성장',price,f'30일 AXP {m}배',multiplier=m)
for key,name,slot,grade,price,effects in [
 ('basic_boot','훈련용 축구화','축구화','일반',2000,{'touch':1,'kick':1}),
 ('rare_boot','정교한 축구화','축구화','희귀',5000,{'touch':2,'dribble':2}),
 ('maestro','마에스트로의 축구화','축구화','전설',20000,{'dribble':5,'touch':4,'agility':3}),
 ('scorer','득점왕의 축구화','축구화','영웅',10000,{'shooting':3,'kick':2,'composure':2}),
 ('captain','위대한 주장의 완장','완장','전설',20000,{'leadership':6,'composure':3,'decisions':3}),
 ('shield','강철의 보호대','보호대','영웅',10000,{'tackle':3,'strength':2,'stamina':2}),
 ('shirt','활동량의 유니폼','유니폼','희귀',5000,{'stamina':2,'recovery':2})]:
    add(key,name,grade,'장착',price,' / '.join(f'{k} +{v}' for k,v in effects.items()),slot=slot,effects=effects)
for key,name,grade,price,ratio in [('injury25','하급 부상 포션','일반',5000,.25),('injury50','중급 부상 포션','희귀',10000,.5),('injury75','상급 부상 포션','영웅',15000,.75),('injury100','기적의 회복 포션','전설',22000,1)]:
    add(key,name,grade,'회복',price,f'남은 부상 기간 {ratio:.0%} 단축',injury=ratio)
for key,name,grade,category,price,desc in [
 ('young','젊음의 포션','희귀','노쇠화',8000,'6개월 감소율 50% 완화'),('prime','전성기의 포션','영웅','노쇠화',15000,'1년 감소율 50% 완화'),('immortal','불로의 포션','전설','노쇠화',22000,'노쇠화 시작 1년 연장'),('secondprime','제2의 전성기','전설','노쇠화',25000,'1년 노쇠화 방지'),
 ('luck','행운의 일주일','희귀','이벤트',3000,'7일 긍정 이벤트 확률 증가'),('destiny','운명의 만남','영웅','이벤트',8000,'특별 인연 이벤트'),('legend','전설의 초대장','전설','이벤트',15000,'레전드 인연 이벤트')]:
    add(key,name,grade,category,price,desc,enabled=False)

# V35: fatigue exists now, so the fatigue potions are enabled; prevention items lower injury risk
# (1 prevention point = -1% injury risk, at most -30% from all prevention). Prices provisional.
add('fatigue50','피로 회복 포션','일반','회복',1000,'피로 50% 제거',fatigue=.5)
add('fatigue100','완전 회복 포션','희귀','회복',2500,'피로 100% 제거',fatigue=1.)
for key,name,grade,price,pts in [('prevent1','부상 예방 밴드','일반',3000,1),('prevent3','부상 예방 키트','희귀',7000,3),('prevent5','맞춤 깔창','영웅',12000,5),('prevent10','전신 예방 프로그램','전설',20000,10)]:
    add(key,name,grade,'예방',price,f'부상 위험 -{pts}% (예방 점수 +{pts}, 예방 효과 최대 -30%)',prevention=pts)
