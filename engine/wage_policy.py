def clamp(x,lo=0,hi=1):return max(lo,min(hi,x))
WAGE_SHARE=.60
BUFFER=.10
def wage_pressure(payroll,revenue):
    ratio=payroll/max(1,revenue*WAGE_SHARE)
    return ratio,clamp((ratio-1-BUFFER)/.30)
def disposal_bonus(salary,apps,peer_cost,age,score,peer_score,pressure):
    ratio=(salary/max(5,apps))/max(1,peer_cost)
    return 35*clamp((ratio-1.25)/2.75)+18*clamp((age-29)/5)*clamp((peer_score-score+5)/15)+30*pressure*clamp(ratio/2)
def consent(old_pay,new_pay,old_rep,new_rep,old_league,new_league,old_cup,new_cup,ambition,playing,loyalty,apps,request):
    a=clamp(ambition); weights=(.50-.30*a,.20+.10*a,.15+.10*a,.15+.10*a)
    changes=(clamp((new_pay/max(1,old_pay)-1)/.5,-1,1),clamp((new_rep-old_rep)/20,-1,1),clamp((new_league-old_league)/20,-1,1),(new_cup-old_cup)/3)
    return 100*sum(w*d for w,d in zip(weights,changes))+18*playing*clamp((20-apps)/20)+12*request-8*loyalty

def renewal_reasons(ovr,old_ovr,value,old_value,salary,apps,peer_cost,role_up=False):
    """Private player-side trigger; never passed to a club's appraisal."""
    reasons=[]
    if old_ovr>0 and ovr>=1.2*old_ovr-1e-9:reasons.append('growth')
    if old_value>0 and value>=1.5*old_value:reasons.append('market')
    if apps>=10 and peer_cost>0 and salary/max(1,apps)<.7*peer_cost:reasons.append('underpaid')
    if role_up:reasons.append('promotion')
    return reasons

def renewal_quote(salary,value,scout,peer_salary,room):
    """Club-side offer, based on perceived skill, market and comparable wages."""
    target=max(value*.065,peer_salary*(.65+.55*scout/100))
    return max(0,min(target,salary+max(0,room)))
