"""V44 weekly growth formula adapted to actual scheduled match records. Original source unchanged.
V35: training sessions 0-21 with per-session scale (0.5 = half AXP per session, 10 club sessions/week);
growth_core() is the shared pure calculation used by the real week and the read-only forecast."""
from weekly import *


def _training(self, session_types, tier, session_scale, boost_on=True):
    potential,talent,boost=PROFILES[self.profile]
    boost=boost if (self.booster_enabled and boost_on) else 1.
    from reward_growth import training_raw
    training=training_raw(session_types,COACHING[tier]*session_scale)
    training={k:v*boost for k,v in training.items()}
    from economy import state as economy_state
    social = self.social_state()
    if social.economy is not None:
        multiplier = economy_state(social).training_multiplier()
        training = {k:v*multiplier for k,v in training.items()}
    return training


def growth_core(self, minutes_list, session_types, tier, shop_multiplier=1., session_scale=1., match_stats=None):
    """Pure: AXP earned and attribute gains for the given sessions and match minutes (no state change)."""
    potential,talent,boost=PROFILES[self.profile]
    training=_training(self,session_types,tier,session_scale)
    raw_match=dict.fromkeys(FIELDS,0.)
    for minutes in minutes_list:
        for k in FIELDS:
            raw_match[k]+=(95 if k in MENTAL else 0)*MATCH_LEVEL[tier]*minutes/90
    from role_growth import allocate
    from tactics import SHAPES
    role=self.position or SHAPES['433'][self.slot][1]
    training=allocate(training,self.attributes,role,potential,threshold)
    attrs=dict(self.attributes);axp=dict(self.axp)
    earned={};gains={};agefactor=max(.35,1-.05*(self.age-16))
    for k in FIELDS:
        headroom=max(0,min(1,(potential-attrs[k])/15))
        value=(training[k]+raw_match[k])*.22*talent*agefactor*headroom*shop_multiplier
        earned[k]=value;axp[k]+=value
        while attrs[k]<potential and axp[k]>=threshold(attrs[k]):
            axp[k]-=threshold(attrs[k]);attrs[k]+=1;gains[k]=gains.get(k,0)+1
        if attrs[k]>=potential:axp[k]=0.
    return dict(training=training,match_raw=raw_match,earned=earned,gains=gains,attributes=attrs,axp=axp)


def advance_week(self, records, *,training_sessions=5,roster_tier=None,injury_days=None,session_types=None,shop_multiplier=1.,session_scale=1.):
    if not isinstance(training_sessions,int) or not 0<=training_sessions<=21:raise ValueError('0–21 sessions')
    tier=self.tier if roster_tier is None else roster_tier
    if tier not in (0,1,2): raise ValueError('팀 단계 오류')
    from reward_growth import DEFAULT
    types=session_types if session_types is not None else DEFAULT[:training_sessions]
    raw_match=dict.fromkeys(FIELDS,0.);stats={};score=None
    from collections import Counter
    stats=Counter()
    for rec in records:
        match=rec['stats'];score=rec['score'];minutes=rec['minutes'];stats.update(match)
        self.played+=1;self.history.append(rec)
    if records:stats['rating_sum']/=len(records)
    g=growth_core(self,[rec['minutes'] for rec in records],types,tier,shop_multiplier,session_scale)
    if self.profile=='hero':
        import hero32
        _pot,_tal,_b=PROFILES[self.profile]
        g=hero32.override(self,g,_pot,_tal,[rec['minutes'] for rec in records],tier)
    training,raw_match,earned,gains=g['training'],g['match_raw'],g['earned'],g['gains']
    self.attributes=g['attributes'];self.axp=g['axp']
    row={'week':self.week+1,'tier':tier,'sessions':training_sessions,'minutes':stats.get('minutes',0),'score':score,'training_raw':training,'match_raw':raw_match,'axp_earned':earned,'gains':gains,'mean':mean(self.attributes.values())}
    self.week+=1;self.age=16+self.week//52;year=2018+self.week//52;self.season=f'{year}/{(year+1)%100:02d}'
    from social_bridge import connect_week
    from league import NAMES
    row['matches']=len(records)
    from national_team import category
    club_records=[r for r in records if category(r) not in ('NT','U23')]
    club_stats=Counter()
    for r in club_records:club_stats.update(r['stats'])
    if club_records:club_stats['rating_sum']/=len(club_records)
    row['social_offers']=connect_week(self,row,club_stats,club_id=self.social_club_id or NAMES[self.club],country=self.social_country,tier=tier,injury_days=injury_days)
    # V44 pays fixed wage once weekly and appearance/clean-sheet bonuses once per call.
    # Add extra per-match bonuses only, preserving weekly wage and economic state.
    if club_records:
        from economy import state as economy_state,save as economy_save,post
        social=self.social_state();e=economy_state(social);b=e.contract.get('bonuses',{})
        clean=sum(int(r['stats'].get('clean_sheets',0)>0) for r in club_records)
        extra=b.get('appearance',0)*(len(club_records)-1)+b.get('clean_sheet',0)*clean
        if extra:post(social,'performance_bonus',extra);e.month_income+=extra;economy_save(social,e);self.update_social(social)
    self.weekly_history.append(row);return row
