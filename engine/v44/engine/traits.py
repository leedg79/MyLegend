PROFILES={'normal':(), 'inside':('cut_inside','shoot','dribble'), 'wide':('stay_wide','cross','dribble')}
def route_bias(traits,x,y,tx,ty):
    inward=abs(y-34)-abs(ty-34)
    return (0.95*inward if 'cut_inside' in traits else 0) - (0.75*inward if 'stay_wide' in traits else 0)
def action_bias(traits,action):
    if action=='shot' and 'shoot' in traits:return 10
    if action.startswith('cross_'):return (8 if 'cross' in traits else 0)-(5 if 'cut_inside' in traits else 0)
    if action=='dribble' and 'dribble' in traits:return 3
    return 0
