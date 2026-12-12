"""Career/social boundary: deterministic weekly income and event dispatch."""
from datetime import timedelta
from social import START, club_staff, EVENTS, LANG

WAGES = (0, 150, 750)  # provisional weekly euros; explicit contract overrides
COUNTRY = {'ENG':'EN','ESP':'ES','GER':'DE','ITA':'IT','FRA':'FR','NED':'NL','POR':'PT','SCO':'SC','TUR':'TR','KOR':'KR'}

def connect_week(career, row, stats, *, club_id, country, tier, injury_days=None):
    """Called once per completed week. Actual roster data can override tier/injury."""
    s = career.social_state()
    week = row['week']
    if week <= s.processed_week:
        return []
    previous = s.first_team
    target = START + timedelta(days=7*week)
    if target > s.date:
        s.advance((target-s.date).days)
    s.location = country
    if s.current_club != str(club_id):
        s.set_club(club_staff(club_id, country))
        s.current_club = str(club_id)
    s.first_team = tier == 2
    s.injury_days = max(0, s.injury_days-7) if injury_days is None else max(0, int(injury_days))
    s.injured = s.injury_days > 0
    wage = s.weekly_wage if s.weekly_wage is not None else WAGES[tier]
    from economy import state as economy_state, save as save_economy
    if s.economy is not None:
        economy = economy_state(s)
        if not economy.last_month: economy.last_month=s.day[:7]
        elif economy.last_month!=s.day[:7]: economy.settle_month(s,**economy.market_for(s))
        if not economy.weekly_pay(s,stats):
            wage = s.weekly_wage if s.weekly_wage is not None else WAGES[tier]
            s.cash += wage
            s.ledger.append({'day':s.day,'kind':'wage','amount':wage})
            economy.month_income += wage
        save_economy(s,economy)
    else:
        s.cash += wage
        s.ledger.append({'day':s.day,'kind':'wage','amount':wage})
    activities = []
    if stats.get('minutes',0)>0 and s.first_team:
        gain = .2 + .5*stats.get('goals',0)+.3*stats.get('assists',0)+.5*stats.get('mom',0)
        s.fame = min(100,round(s.fame+gain,2))
        if stats.get('rating_sum',0)>=7.5 or stats.get('mom',0): activities.append('interview')
    if s.first_team and not previous:
        activities.append('agent_offer')
        s.log.append({'day':s.day,'activity':'first_team_promotion'})
    if s.injured: activities.append('injury')
    if s.first_team:
        activities += ['advert','broadcast','party']
    if 'agent' not in s.contracts and 'agent_offer' not in activities: activities.append('agent_offer')
    for event in activities:
        s.offer(event,location=country)
    from referrals import weekly_offer
    referrals = weekly_offer(s)
    s.processed_week = week
    career.update_social(s)
    return [event for event in activities if s.offers.get(event)] + (["referral"] if referrals else [])
