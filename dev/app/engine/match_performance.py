"""Player-facing statistics; ratings are a provisional RPG model, not a vendor formula."""
from collections import Counter


FIELDS = ('goals assists xg xa shots on_target passes completed key_pass long_passes long_completed crosses cross_completed big_chances big_chances_missed big_chances_created dribbles dribble_success dribble_failed dribble_fouled dribble_lost possession_lost tackles tackle_success interceptions clearances blocks recoveries ground_duels ground_wins aerial_duels aerial_wins fouls fouled saves conceded clean_sheets goals_prevented minutes appearances starts mom').split()
UNAVAILABLE = ('clearances','aerial_duels','aerial_wins','yellow_cards','red_cards','offsides','goals_prevented')

def rating(s, group):
    attack = 0.8*s['goals'] + .65*s['assists'] + .045*s['key_pass'] + .04*s['dribble_success'] - .12*s['big_chances_missed']
    defense = .07*s['tackle_success'] + .065*s['interceptions'] + .08*s['blocks'] + .025*s['recoveries']
    passing = .012*s['completed'] - .025*(s['passes']-s['completed'])
    loss = .025*s['possession_lost'] + .04*s['fouls']
    if group=='GK': value=6.5+.13*s['saves']-.32*s['conceded']+.35*s['clean_sheets']+passing-loss
    else:
        weight = 1.35 if group in ('CB','FB','DM') else .85 if group=='ST' else 1
        value=6.25+attack+weight*defense+passing-loss+.15*s['clean_sheets']*(group in ('CB','FB','DM'))
    return round(max(3,min(10,value)),2)

def finalize(teams, totals, groups, minutes, event):
    for k, players in enumerate(teams):
        for p in players:
            for key in FIELDS:
                if key not in UNAVAILABLE: p.stats.setdefault(key,0)
            event(p,'minutes',minutes);event(p,'appearances');event(p,'starts')
            if minutes>=90 and not totals[1-k]['goals'] and groups[k][p.slot] in ('GK','CB','FB','DM'):event(p,'clean_sheets')
            event(p,'rating_sum',rating(p.stats,groups[k][p.slot]))
    winner=max((p for team in teams for p in team),key=lambda p:(p.stats['rating_sum'],p.stats['goals'],p.stats['assists'],-p.team,-p.slot))
    event(winner,'mom')

def summary(records):
    s=Counter()
    for r in records:s.update(r)
    n=s['appearances']; m=s['minutes']
    ratios={k:round(100*s[a]/s[b],1) if s[b] else None for k,a,b in [('pass_pct','completed','passes'),('long_pct','long_completed','long_passes'),('cross_pct','cross_completed','crosses'),('dribble_pct','dribble_success','dribbles'),('tackle_pct','tackle_success','tackles'),('ground_pct','ground_wins','ground_duels'),('shot_pct','on_target','shots'),('conversion_pct','goals','shots'),('save_pct','saves','saves_plus_conceded')]}
    shots=s['saves']+s['conceded'];ratios['save_pct']=round(100*s['saves']/shots,1) if shots else None
    counts={k:s[k] for k in FIELDS if k not in UNAVAILABLE or k in s}
    # Old 2D records did not collect these; don't invent data. A partial total stays a measured subtotal.
    for k in ('dribbles','dribble_success','dribble_failed','dribble_fouled','dribble_lost','possession_lost'):
        if not any(k in r for r in records): counts.pop(k, None)
    if not any('dribbles' in r for r in records): ratios['dribble_pct']=None
    rates=[k for k in counts if k not in ('minutes','appearances','starts')]
    return {'totals':counts,'per90':{k:round(s[k]*90/m,2) for k in rates} if m else {},'per_match':{k:round(s[k]/n,2) for k in rates} if n else {},'average_rating':round(s['rating_sum']/n,2) if n else None,'percentages':ratios,'unavailable':[k for k in UNAVAILABLE if k not in s], 'dribble_coverage':sum('dribbles' in r for r in records)}
