"""V44 weekly growth formula adapted to actual scheduled match records. Original source unchanged."""
from weekly import *

def advance_week(self, records, *,training_sessions=5,roster_tier=None,injury_days=None,session_types=None,shop_multiplier=1.):
    if not isinstance(training_sessions,int) or not 0<=training_sessions<=5:raise ValueError('0–5 sessions')
    potential,talent,boost=PROFILES[self.profile]
    rng=Random(self.growth_seed*1000003+self.week)
    tier=self.tier if roster_tier is None else roster_tier
    if tier not in (0,1,2): raise ValueError('팀 단계 오류')
    boost=boost if self.booster_enabled else 1.
    from reward_growth import training_raw, DEFAULT
    training=training_raw(session_types if session_types is not None else DEFAULT[:training_sessions],COACHING[tier])
    training={k:v*boost for k,v in training.items()}
    from economy import state as economy_state
    social = self.social_state()
    if social.economy is not None:
        multiplier = economy_state(social).training_multiplier()
        training = {k:v*multiplier for k,v in training.items()}
    raw_match=dict.fromkeys(FIELDS,0.);stats={};score=None
    from collections import Counter
    stats=Counter()
    for rec in records:
        match=rec['stats'];score=rec['score'];minutes=rec['minutes'];stats.update(match)
        for k in FIELDS:
            events=sum(match.get(s,0) for s in MENTAL_EVENTS.get(k,()))
            exposure=.9+.1*min(1,events/8) if MENTAL_EVENTS.get(k) else 1.
            raw_match[k]+=(95 if k in MENTAL else 0)*MATCH_LEVEL[tier]*minutes/90
        self.played+=1;self.history.append(rec)
    if records:stats['rating_sum']/=len(records)
    from role_growth import allocate
    from tactics import SHAPES
    role=self.position or SHAPES['433'][self.slot][1]
    training=allocate(training,self.attributes,role,potential,threshold)
    earned={};gains={};agefactor=max(.35,1-.05*(self.age-16))
    for k in FIELDS:
        headroom=max(0,min(1,(potential-self.attributes[k])/15))
        value=(training[k]+raw_match[k])*.22*talent*agefactor*headroom*shop_multiplier
        earned[k]=value;self.axp[k]+=value
        while self.attributes[k]<potential and self.axp[k]>=threshold(self.attributes[k]):
            self.axp[k]-=threshold(self.attributes[k]);self.attributes[k]+=1;gains[k]=gains.get(k,0)+1
        if self.attributes[k]>=potential:self.axp[k]=0.
    row={'week':self.week+1,'tier':tier,'sessions':training_sessions,'minutes':stats.get('minutes',0),'score':score,'training_raw':training,'match_raw':raw_match,'axp_earned':earned,'gains':gains,'mean':mean(self.attributes.values())}
    self.week+=1;self.age=16+self.week//52;year=2018+self.week//52;self.season=f'{year}/{(year+1)%100:02d}'
    from social_bridge import connect_week
    from league import NAMES
    row['matches']=len(records)
    row['social_offers']=connect_week(self,row,stats,club_id=self.social_club_id or NAMES[self.club],country=self.social_country,tier=tier,injury_days=injury_days)
    # V44 pays fixed wage once weekly and appearance/clean-sheet bonuses once per call.
    # Add extra per-match bonuses only, preserving weekly wage and economic state.
    if records:
        from economy import state as economy_state,save as economy_save,post
        social=self.social_state();e=economy_state(social);b=e.contract.get('bonuses',{})
        clean=sum(int(r['stats'].get('clean_sheets',0)>0) for r in records)
        extra=b.get('appearance',0)*(len(records)-1)+b.get('clean_sheet',0)*clean
        if extra:post(social,'performance_bonus',extra);e.month_income+=extra;economy_save(social,e);self.update_social(social)
    self.weekly_history.append(row);return row
