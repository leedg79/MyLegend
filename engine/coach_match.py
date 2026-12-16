"""Deterministic coach instructions and evidence-based match assessment."""

LABELS = {'width':'측면 활용','dribble':'과감한 돌파','cross':'크로스 중심','short_pass':'짧은 패스','shoot':'적극적인 슈팅','possession':'볼 소유 유지','defense':'수비 지원','free':'자유로운 플레이'}

def plan(fixture, position, quality):
    wide = position in ('LW','RW','LM','RM','LB','RB','LWB','RWB','WG','FB')
    defensive = position in ('GK','CB','DM','LB','RB','FB')
    primary = ['defense','short_pass'] if defensive else ['width','cross'] if wide else ['shoot','dribble'] if position in ('ST','CF') else ['short_pass','possession']
    extra = 'possession' if quality[0]>=quality[1] else 'defense'
    return list(dict.fromkeys(primary+[extra]))

def halftime(initial, score):
    extra = 'shoot' if score[0]<score[1] else 'possession' if score[0]>score[1] else 'free'
    return list(dict.fromkeys(initial[:2]+[extra]))

def fits(code, option, scene):
    a,z,l=option['action'],option['zone'],option['lane']; old=scene['zone']
    return {'width':l!=1,'dribble':a in ('dribble','carry'),'cross':a=='cross','short_pass':a=='pass' and abs(z-old)<=1,'shoot':a=='shot','possession':a=='pass' and z<=old+1,'defense':a=='pass' and z<=old,'free':True}[code]

class Coach:
    def __init__(self, instructions):
        self.initial=list(instructions); self.second=None; self.half_score=None; self.samples=[]
    def half(self, score, stats=None):
        if self.second is None:
            self.half_score=list(score); self.second=halftime(self.initial,score)
    def observe(self, scene, chosen, weights):
        if scene['minute']>=45:self.half(scene['score'])
        active=self.second or self.initial
        opts=scene['options']; applicable=[x for x in active if x!='free' and any(fits(x,o,scene) for o in opts)]
        # Defensive support is assessed separately from on-ball actions.
        applicable=[x for x in applicable if x!='defense']
        tactical=None if not applicable else float(any(fits(x,opts[chosen],scene) for x in applicable))
        judgment=weights[chosen]/max(weights) if max(weights)>0 else 0
        self.samples.append((tactical,judgment))
    def report(self, stats):
        tactical=[a for a,b in self.samples if a is not None]
        if 'defense' in self.initial or 'defense' in (self.second or []):
            attempts=stats.get('tackles',0); tactical += [min(1,attempts/3)] if attempts else []
        judgment=[b for a,b in self.samples]
        # No evidence is neutral, not a failed instruction.
        t=100*sum(tactical)/len(tactical) if tactical else 50
        j=100*sum(judgment)/len(judgment) if judgment else 50
        # Use observed execution rather than overall match rating; no attempts is neutral.
        pairs=[('completed','passes'),('dribble_success','dribbles'),('tackle_success','tackles'),('on_target','shots')]
        attempts=sum(stats.get(b,0) for a,b in pairs)
        successes=sum(min(stats.get(a,0),stats.get(b,0)) for a,b in pairs)
        e=100*successes/attempts if attempts else 50
        return dict(initial=self.initial,halftime=self.second,half_score=self.half_score,tactics=round(t,2),judgment=round(j,2),execution=round(e,2),score=round(.4*t+.4*j+.2*e,2),samples=len(judgment))

def trust(d, club):
    return d.get('coach_trust',{}).get(club,65)

def band(value):
    return 'adverse' if value<=20 else 'limited' if value<=40 else 'normal' if value<=60 else 'priority' if value<=80 else 'key'

def update(d,club,report):
    before=trust(d,club); after=round(max(0,min(100,before+(report['score']-50)/10)),2)
    d.setdefault('coach_trust',{})[club]=after
    report.update(trust_before=before,trust_after=after,trust_band=band(after))
