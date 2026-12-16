"""S1 pack precedence. Unsupported facts deliberately remain closed."""
from . import world as W
CLUB='club-69347063ef05'
MERGED={'IN04','IN05','X01','X02'}

def configure(cat, schedule, quests):
    if not schedule: return
    cat.s1=schedule
    entries={e['id']:e for e in schedule['events']}
    enabled=set(cat.runtime.get('enabled_events',[]))-MERGED
    for eid,e in entries.items():
        if eid not in cat.events: continue
        enabled.add(eid)
        ev=cat.events[eid]; ev['prerequisites']=e['requires']; ev['priority']=e['priority']; ev['window']={'from':None,'to':None}
        cat.adapter[eid]={'event_id':eid,'resolution':'s1_v2','required_signals':[], 'all_of':[{'type':'story_mode'},{'type':'s1_trigger','event':eid,'rule':e}]}
    cat.runtime['enabled_events']=sorted(enabled)
    cat.duplicates['groups']=[g for g in cat.duplicates.get('groups',[]) if not set(g['members']) & MERGED]+[{'key':k,'members':v,'mode':'exclusive'} for k,v in schedule['exclusive_groups'].items()]
    cat.quests={k:q for k,q in cat.quests.items() if q.get('target_event') not in set(entries)|MERGED}
    for q in quests.get('quests',[]):
        eid=q['event']; cat.quests[q['id']]={'id':q['id'],'title':cat.events[eid]['title'],'target_event':eid,'reward_key':q['id'],'reward':q['reward'],'activation':{'story_mode':True,'club_id':CLUB,'events_done':entries[eid]['requires']},'objective':{'type':'s1_quest','metric':q['metric'],'min':q['target'],'event':eid},'s1':True}
    for f in cat.fixed:
        if f.get('event_id')=='LP03b': f['hero'].update(dribbles=5,shots_on_target=None)

def league_streak(w, after, exclude=()):
    if not after: return 0
    best=run=0
    for season in w.d.get('competitions',{}).get('seasons',{}).values():
        if season.get('year')!=2018: continue
        rows=sorted((f for f in season.get('fixtures',[]) if f.get('tier')==2 and f.get('stage')=='league' and CLUB in (f['home'],f['away']) and f['date']>after and f.get('score') is not None),key=lambda f:f['date'])
        for f in rows:
            a,b=f['score']; win=a>b if f['home']==CLUB else b>a
            run=run+1 if win and f.get("id") not in exclude else 0
            best=max(best,run)
    return best

def trigger(c,w):
    e=c['rule']; eid=e['id']; t=e['trigger']; today=w.today.isoformat(); done=lambda k:(w.story.get('events',{}).get(k) or {}).get('state')=='completed'
    rows=[m for m in w.matches() if m['season']==2018 and m['club']==CLUB]
    cups=[x for x in w.cup_status(w.comp_codes('copa'),CLUB) if x[0]==2018]; won=any(x[4] for x in cups); elim=any(x[2] for x in cups)
    ok=False
    if t in ('new_game','previous_complete'): ok=True
    elif t=='season_week_2_training': ok=today>='2018-07-08'
    elif t=='one_week_after_predecessor': return W.evaluate({'type':'event_done_days','event_id':e['requires'][0],'days':7},w)
    elif t=='first_school_day_after_predecessor_in_september_or_later': ok='2018-09-01'<=today<'2019-07-01' and w.today.weekday()<5
    elif t=='first_senior_appearance': ok=bool(rows)
    elif t=='senior_appearance_2_to_5': ok=len(rows)>=2 and any(m['date']<=today for m in rows[1:5])
    elif t=='first_home_match_after_CC06_with_player_available': ok=any(m['home'] and m['date']>(w.story['events']['CC06'].get('at') or '') for m in rows)
    elif t=='first_stamina_substitution_after_test': ok=bool((w.story.get('fixed',{}).get('LP02_fatigue') or {}).get('applied'))
    elif t=='midseason_ankle_pain': ok='2019-01-01'<=today<'2019-04-01'
    elif t=='eligible_cup_real_or_barcelona': ok=any(f.get('event')==eid and f.get('applied') for f in w.story.get('fixed',{}).values())
    elif t=='after_special_cup_match': ok=True
    elif t=='after_cup_elimination_and_loss_path': ok=elim and (done('LP03b') or done('LP03fallback')) and not won
    elif t=='late_season_after_LP03d_or_cup_win': ok=today>='2019-03-01' and (done('LP03d') or won)
    elif t=='march_april_school_day': ok='2019-03-01'<=today<'2019-05-01' and w.today.weekday()<5
    elif t=='actual_david_injury_late_season': ok=bool(w.story.get('david_health', {}).get('injured_on'))
    elif t=='actual_david_return_and_poor_performance':
        h=w.story.get('david_health', {}); ok=bool(h.get('returned_on') and h.get('return_rating', 10)<6.5)
    elif t=='actual_promotion_confirmed': ok=any(y==2018 and p for y,_,p,_ in w.promotions(CLUB))
    elif t=='season_promotion_failure_confirmed': ok=any(y==2018 and not p for y,_,p,_ in w.promotions(CLUB))
    elif t=='cup_win_or_five_consecutive_league_wins_after_cup_elimination': ok=won or any(league_streak(w,x[2])>=5 for x in cups if x[2])
    elif t=='callup_by_league_round_5': ok=w.tier==2
    elif t=='after_promotion': ok=True
    elif t=='post_season_contract_review': ok=any(y==2018 and p for y,_,p,_ in w.promotions(CLUB))
    else: return W.Result(None,None,'S1 실제 사실/경기 훅 미연결: '+t)
    return W.Result(ok,today if ok else None,t)

def objective(c,w):
    metric=c['metric']; n=c['min']; fixed={f.get('fixture') for f in w.story.get('fixed',{}).values() if f.get('applied', True)}; rows=[m for m in w.matches() if m['season']==2018 and m['club']==CLUB and m.get('fixture_id') and m['fixture_id'] not in fixed]
    events=w.story.get('events',{})
    def after(eid):
        return (events.get(eid) or {}).get('at')
    def following(eid, predicate=lambda m: True):
        day=after(eid)
        return [m for m in rows if day and m['date']>day and predicate(m)]
    league=lambda m:w.in_competition(m,'league')
    cup=lambda m:w.in_competition(m,'copa')
    win=lambda m:m['team'] is not None and m['opp'] is not None and m['team']>m['opp']
    if metric=='goal_plus_assist_watched_match':
        # Identify the watched match before excluding fixed results; never substitute a later match.
        day=after('CC06')
        watched=next((m for m in w.matches() if day and m['season']==2018 and m['club']==CLUB and m['home'] and m['date']>day),None)
        v=watched['goals']+watched['assists'] if watched and watched in rows else 0
    elif metric=='cup_win':
        first=following('LP01d',cup)[:1]; v=int(bool(first and win(first[0])))
    elif metric=='wins_in_next_five_league_matches':
        v=sum(win(m) for m in following('LP03d',league)[:5])
    elif metric=='cup_win_or_post_elimination_league_streak_5':
        cups=[x for x in w.cup_status(w.comp_codes('copa'),CLUB) if x[0]==2018]
        v=int(any(x[4] or (x[2] and league_streak(w,x[2],exclude=fixed)>=5) for x in cups))
    elif metric=='return_match_rating':
        day=after('LP03a')
        # Require a recorded recovery, not merely the next appearance after dialogue.
        history=getattr(w,'d',{}).get('body',{}).get('history',[])
        recovery=next((i.get('ended') for i in sorted(history,key=lambda i:i.get('ended') or '') if day and i.get('ended') and i.get('date') and i['date']<=day<=i['ended'] and i.get('part')=='ankle'),None)
        first=next((m for m in w.matches() if recovery and m['season']==2018 and m['club']==CLUB and m['date']>=recovery),None)
        v=(first.get('rating') or 0) if first and first in rows else 0
    elif metric=='official_appearances': v=len(rows)
    elif metric=='goal_plus_assist': v=sum(m['goals']+m['assists'] for m in rows)
    elif metric=='full_90_appearances': v=sum(m.get('minutes',0)>=90 for m in rows)
    elif metric=='key_passes_single_match': v=max([m['key_pass'] for m in rows]+[0])
    elif metric=='single_match_rating': v=max([m['rating'] or 0 for m in rows]+[0])
    elif metric=='promotion': v=int(any(y==2018 and p for y,_,p,_ in w.promotions(CLUB)))
    else: return W.Result(None,None,'S1 퀘스트 실제 기록 연결 대기: '+metric)
    return W.Result(v>=n,w.today.isoformat() if v>=n else None,f'{v}/{n}')


def callup_due(d, c):
    st=d.get('story') or {}
    if not st.get('mode') or st.get('freeplay') or c.social_club_id!=CLUB or W.year_for(c.social_state().date)!=2018:
        return False
    events=st.get('events',{})
    if (events.get('LP01a') or {}).get('state')!='completed' or (events.get('LP01b') or {}).get('state')=='completed':
        return False
    season=d.get('competitions',{}).get('seasons',{}).get('E2018',{})
    played=sum(f.get('score') is not None for f in season.get('fixtures',[]) if f.get('tier')==2 and f.get('stage')=='league' and CLUB in (f['home'],f['away']))
    # Weekly advance can contain two league fixtures: call up before round four.
    return played>=3
