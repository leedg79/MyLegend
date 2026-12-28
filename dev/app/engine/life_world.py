"""V19 protagonist life bridge; original V44 economy remains authoritative."""
import math
from economy import state,save,staff_fee,HOUSE,CITY,CARS,eur,post,spend
import encounter_world as encounters
from social import EVENTS
from npc_catalogue import matches_job
import social_world as sw

ACTIVITIES={'cafe':'카페','shopping':'쇼핑','hobby':'취미 활동','spectator':'경기 관람','club_event':'구단 행사','travel':'여행','coach':'트레이너 탐색','injury':'의료진 탐색','legal':'법률 전문가 탐색','finance':'자산관리사 탐색','language':'언어 교사 탐색','nutrition':'영양 상담'}
PASSIVE={'interview':'인터뷰','broadcast':'방송','party':'파티','charity':'자선 행사','advert':'광고 촬영','investment_offer':'투자 상담','coach_offer':'코치 제안','contact':'유명인 연락'}
ROLE_GROUP = {'coach':'DOC','medical':'DOC','legal':'LAW','manager':'LAW','mentor':'CLUB','tutor':'TUT'}
ROLE_PURPOSE = {'medical':'injury','manager':'finance'}
def eligible(p,role):
    return (p.get('age',0) >= 18 and p['group'] == ROLE_GROUP[role]
            and matches_job(p,ROLE_PURPOSE.get(role,role)))
def grade(p):
    skill = p.get('skill')
    return None if skill is None else 'A' if skill>=85 else 'B' if skill>=72 else 'C'
def person_options(s,role):
    return [dict(id=i,name=p['name'],job=p['job'],grade=grade(p))
            for i,r in s.relationships.items() if r.get('active')
            and eligible(p:=s.profile(i),role) and (role in ('tutor','manager') or grade(p) is not None)]
def public(d,c):
    s=c.social_state();e=state(s);w=sw.state(d);reserved=sum(sw.TOPICS[a['topic']][1] for a in w['appointments'] if a['week']==c.week and a['status']=='booked')
    return dict(visitors=encounters.visitors(d,c,s),encounter=encounters.pending(d,c),hours_left=max(0,6-s.hours_used-reserved),happiness=round(e.happiness,1),stress=round(e.stress,1),status=round(e.status,1),arrears=round(e.arrears,2),staff=e.staff,tutor=e.tutor,training_multiplier=e.training_multiplier(),medical_effect=e.medical_effect(),staff_options={r:person_options(s,r) for r in ('coach','medical','legal','manager','tutor')},manager=d.get('life_manager'),activities=[dict(key=k,name=v,cost=EVENTS[k][4],hours=EVENTS[k][5],visit_allowed=k in encounters.PLACES) for k,v in ACTIVITIES.items()],offers=[dict(activity=k,label=ACTIVITIES.get(k,PASSIVE.get(k,k)),id=i,name=s.profile(i)['name'],job=s.profile(i)['job']) for k,ids in s.offers.items() if k in ACTIVITIES or k in PASSIVE for i in ids],referrals=[dict(id=i,name=s.profile(i)['name'],job=s.profile(i)['job'],purpose=a['purpose']) for i,a in s.referral_offers.items()],homes=[dict(grade=g,price=eur(p),monthly=eur(m)) for g,(p,m) in HOUSE.items()],cities=CITY,cars=[dict(model=k,grade=g,price=eur(p)) for k,(g,p) in CARS.items()],staff_fees={g:staff_fee(e.annual_salary,g) for g in 'ABC'},languages=s.languages)
def money_amount(raw):
    if isinstance(raw,bool):raise ValueError('금액 오류')
    try:amount=float(raw)
    except (ValueError,TypeError):raise ValueError('금액 오류')
    if not math.isfinite(amount) or amount<=0 or round(amount,2)!=amount:raise ValueError('유효한 센트 단위 금액을 입력하세요')
    return amount

def act(d,c,action,b):
    s=c.social_state();e=state(s);i=b.get('id');role=b.get('role');reserved=sum(sw.TOPICS[a['topic']][1] for a in sw.state(d)['appointments'] if a['week']==c.week and a['status']=='booked');available=6-s.hours_used-reserved
    if action=='life_search':
        k=b.get('activity')
        if k not in ACTIVITIES:raise ValueError('활동 오류')
        if EVENTS[k][5]>available:raise ValueError('약속을 제외한 여유 시간 부족')
        # A search is not a meeting; prevent unlimited chance rerolls per week.
        searches=d.setdefault('life_searches',{})
        if searches.get(k)==c.week:raise ValueError('이번 주 이미 탐색했습니다')
        searches[k]=c.week;s.offer(k,location=s.location or s.country)
    elif action=='life_visit':
        encounters.visit(d,c,s,b.get('activity'),available,b.get('person'))
    elif action=='life_encounter':
        encounters.finish(d,c,s,b)
    elif action=='life_respond':
        k=b.get('activity');decision=b.get('decision')
        if k not in ACTIVITIES and k not in PASSIVE:raise ValueError('활동 오류')
        if decision not in ('accept','decline'):raise ValueError('선택 오류')
        if decision=='accept' and EVENTS[k][5]>available:raise ValueError('시간 부족')
        if s.respond(k,i,decision):
            sw.record(sw.state(d),s,i,'activity',ACTIVITIES.get(k,PASSIVE.get(k,k))+' 만남')
            e.happiness=min(100,e.happiness+2);e.stress=max(0,e.stress-2)
    elif action=='life_referral':
        decision=b.get('decision')
        if decision not in ('accept','decline'):raise ValueError('선택 오류')
        if decision=='accept' and available<1:raise ValueError('시간 부족')
        if s.respond_referral(i,decision):sw.record(sw.state(d),s,i,'introduction','지인의 소개로 만났다.')
    elif action=='life_hire':
        if role not in ('coach','medical','legal','manager','tutor') or i not in {p['id'] for p in person_options(s,role)}:raise ValueError('고용 조건 오류')
        p=s.profile(i);g=grade(p)
        if role=='manager':d['life_manager']=i
        elif role=='tutor':
            if e.tutor:raise ValueError('기존 교사 계약 종료 필요')
            e.hire_tutor(s,i,p['job'])
        else:
            if role in e.staff:raise ValueError('기존 계약 종료 필요')
            if s.cash<staff_fee(e.annual_salary,g)/12:raise ValueError('첫 달 급여 부족')
            e.hire(s,role,i,g)
    elif action=='life_release':
        if role=='manager':d.pop('life_manager',None)
        elif role=='tutor':e.tutor={}
        elif role in e.staff:del e.staff[role]
        else:raise ValueError('계약 없음')
    elif action=='life_home':
        g,city,rent=b.get('grade'),b.get('city'),b.get('rent')
        if g not in HOUSE or city not in CITY or type(rent) is not bool:raise ValueError('주택 조건 오류')
        if rent and s.cash<eur(HOUSE[g][1]*CITY[city]):raise ValueError('월세 지급 여력 부족')
        e.home(s,g,city,rent)
    elif action=='life_car':e.buy_car(s,b.get('model'))
    elif action=='life_sell':e.sell_asset(s,b.get('model'))
    elif action=='life_withdraw':
        if b.get('kind') not in e.investments:raise ValueError('투자 없음')
        kind=b['kind']
        if kind=='bank' and b.get('amount') is not None:
            amount=money_amount(b['amount']);a=e.investments[kind]
            balance=round(a['value'],2)
            if amount>balance:raise ValueError('예금 잔액 부족')
            if amount==balance:e.withdraw(s,kind)
            else:
                ratio=1-amount/a['value']
                for key in ('principal','year_start'):a[key]*=ratio
                a['value']-=amount
                post(s,'investment_withdrawal:bank',amount)
        elif b.get('amount') is None or money_amount(b['amount'])==round(e.investments[kind]['value'],2):e.withdraw(s,kind)
        else:raise ValueError('이 투자 유형은 전액 정산만 가능합니다')
    elif action=='life_invest':
        amount=money_amount(b.get('amount',0));kind=b.get('kind')
        if not math.isfinite(amount) or amount<=0:raise ValueError('금액 오류')
        manager=d.get('life_manager') if kind in ('property','business') else None
        if manager and manager not in {p['id'] for p in person_options(s,'manager')}:raise ValueError('활성 자산관리사 필요')
        if kind=='bank' and kind in e.investments:
            spend(s,'investment:bank',amount)
            a=e.investments[kind]
            for key in ('principal','value','year_start'):a[key]+=amount
        else:e.invest(s,kind,amount,manager)
    else:raise ValueError('생활 기능 오류')
    save(s,e);c.update_social(s)
