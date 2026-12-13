"""Protagonist-only weekly challenges, RP missions and consumable shop."""
from random import Random
from math import ceil
from hashlib import sha256
from datetime import date,timedelta
from role_growth import score
from weekly import FIELDS, MENTAL, TECH
# Same price at 95; slightly gentler lower tiers. Integer base attributes only.
def tp_cost(a):return max(18,ceil(5+395*(a/95)**7.5))
SESSIONS={
 'recovery':{'recovery':3,'stamina':2,'agility':1},
 'technique':{'touch':3,'dribble':3,'kick':2,'step':2,'shooting':1},
 'tactics':{'kick':2,'tackle':2,'step':2,'touch':1},
 'position':{'shooting':3,'heading':2,'tackle':2,'kick':1,'jump':1},
 'team':{'touch':2,'kick':2,'pace':2,'acceleration':2,'strength':2,'stamina':2},
 'speed':{'pace':3,'acceleration':3,'agility':2},
 'strength':{'strength':3,'jump':2,'stamina':2},
 'finishing':{'shooting':3,'heading':2,'kick':1},
 'defending':{'tackle':3,'step':2,'strength':1},
 'prevention':{'agility':2,'strength':1,'recovery':1},
 'analysis':{'decisions':2,'vision':2,'concentration':1}}
DEFAULT=list(SESSIONS)[:5]
from item_shop import CATALOG
SHOP={k:(v['name'],v.get('multiplier'),v['price']) for k,v in CATALOG.items()}
def state(d):
 s=d.setdefault('reward_growth',dict(last_week=0,history=[],tp_earned=0,rp_earned=0,inventory={},active=None))
 s.setdefault('equipped',{});s.setdefault('claimed',[])
 return s

def effects(d):
 out=dict.fromkeys(FIELDS,0)
 for key in state(d)['equipped'].values():
  for k,v in CATALOG.get(key,{}).get('effects',{}).items():out[k]+=v
 return out

def award(d,c,ident,label,rp):
 s=state(d)
 if ident in s['claimed']:return False
 s['claimed'].append(ident);s['rp_earned']+=rp;c.reward_points+=rp
 s['history'].append(dict(week=c.week,type=label,rp=rp))
 return True

def training_raw(sessions,coaching):
 out=dict.fromkeys(FIELDS,0.)
 for s in sessions:
  weights=SESSIONS[s]; total=sum(weights.values())
  for k,w in weights.items():out[k]+=238*coaching*w/total
 return out

def multiplier(d,start,days=7):
 a=state(d)['active']
 if not a:return 1.
 end=date.fromisoformat(a['end']);begin=date.fromisoformat(a['start']);overlap=max(0,(min(start+timedelta(days=days),end)-max(start,begin)).days)
 return 1+(a['multiplier']-1)*overlap/days

def buy(d,c,key):
 item=CATALOG.get(key)
 if not item or not item['enabled']:raise ValueError('구매 불가 상품')
 price=item['price']
 if c.reward_points<price:raise ValueError('RP 부족')
 s=state(d);c.reward_points-=price;s['inventory'][key]=s['inventory'].get(key,0)+1

def use(d,c,key):
 s=state(d);today=c.social_state().date;item=CATALOG.get(key)
 if not item or not item['enabled'] or not s['inventory'].get(key,0):raise ValueError('사용할 아이템 없음')
 if 'slot' in item:
  slot=item['slot'];old=s['equipped'].get(slot)
  if old:s['inventory'][old]=s['inventory'].get(old,0)+1
  s['equipped'][slot]=key
 elif 'injury' in item:
  social=c.social_state()
  if social.injury_days<=0:raise ValueError('부상 상태 아님')
  social.injury_days=ceil(social.injury_days*(1-item['injury']));social.injured=social.injury_days>0;c.update_social(social)
 elif 'fatigue' in item:
  import injury_engine as ie
  b=ie.state(d)
  if b['fatigue']<=0:raise ValueError('피로 없음')
  b['fatigue']=round(b['fatigue']*(1-item['fatigue']),1)
 elif 'prevention' in item:
  import injury_engine as ie
  b=ie.state(d)
  if b['prevention']>=ie.PREVENTION_CAP*100:raise ValueError('예방 효과 최대')
  b['prevention']=round(b['prevention']+item['prevention'],2)
 elif 'multiplier' in item:
  if s['active'] and date.fromisoformat(s['active']['end'])>today:raise ValueError('부스터 사용 중')
  s['active']=dict(key=key,start=today.isoformat(),end=(today+timedelta(days=30)).isoformat(),multiplier=item['multiplier'])
 else:raise ValueError('효과 미연동')
 s['inventory'][key]-=1

def unequip(d,slot):
 s=state(d);key=s['equipped'].pop(slot,None)
 if key:s['inventory'][key]=s['inventory'].get(key,0)+1

def weekly(d,c,sessions,records):
 s=state(d);week=c.week
 if week<=s['last_week']:return
 s['last_week']=week
 rng=Random(int.from_bytes(sha256(f'{c.growth_seed}:{week}:tp'.encode()).digest()[:8],'big'))
 minutes=sum(r['minutes'] for r in records); rating=max((r['stats'].get('rating_sum',0) for r in records),default=0)
 # Auto-evaluated challenge from actual training/match performance, at most one per week.
 if rng.random()<25/52 and (sessions or minutes):
  i=rng.choices(range(4),[.30,.50,.15,.05])[0]; reward=[50,100,150,250][i]
  match=minutes>0 and rng.random()<.5
  target=([20,45,70,90] if match else [2,6,8,10])[i]
  success=(minutes>=target and rating>=[0,6,6.5,7.5][i]) if match else sessions>=target
  # Training assessment has stochastic evaluation even when attendance is sufficient.
  if not match:success=success and rng.random()<[.99,.92,.75,.55][i]
  if success:c.training_points+=reward;s['tp_earned']+=reward
  s['history'].append(dict(week=week,type='경기' if match else '훈련',target=target,success=success,tp=reward if success else 0))
 # Career milestones only; no weekly attendance RP. Cup titles handled separately.
 first=[r for r in c.history if r.get('tier')==2 and r.get('minutes',0)>0]
 for stat,label,steps in [('apps','1군 출전',[(1,1000),(25,2000),(50,3000),(100,5000),(200,7000),(400,10000)]),('goals','1군 득점',[(1,500),(10,1500),(25,2500),(50,4000),(100,7000)]),('assists','1군 도움',[(1,500),(10,1500),(25,2500),(50,4000),(100,7000)])]:
  count=len(first) if stat=='apps' else sum(r['stats'].get(stat,0) for r in first)
  for target,rp in steps:
   if count>=target:award(d,c,f'{stat}:{target}',f'{label} {target} 달성',rp)
 for season_key,season in d.get('competitions',{}).get('seasons',{}).items():
  for code,cup in season.get('cups',{}).items():
   winner=cup.get('winner')
   if winner and any(str(r.get('season'))==str(season.get('year')) and r.get('competition')==code and r.get('club')==winner for r in first):
    award(d,c,f'title:{season_key}:{code}',f'{code} 우승',6000 if code in ('UCL','UEL','UECL','ACL','CWC') else 3000)

def public(d,c):
 s=state(d);active=s['active'];today=c.social_state().date
 if active and date.fromisoformat(active['end'])<=today:active=None
 return dict(tp_earned=s['tp_earned'],rp_earned=s['rp_earned'],active=active,inventory=s['inventory'],history=s['history'][-30:],shop=list(CATALOG.values()),equipped=s['equipped'],sessions=list(SESSIONS))
