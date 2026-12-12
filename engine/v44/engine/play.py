from pathlib import Path
from career import Career
from league import NAMES
from engine import ROLES
import argparse
p=argparse.ArgumentParser();p.add_argument('--auto',action='store_true');p.add_argument('--minutes',type=int,default=90);p.add_argument('--save',default='career.json');a=p.parse_args()
path=Path(a.save);c=Career.load(path) if path.exists() else Career()
labels={'pass':'패스','space':'공간 패스','carry':'운반','dribble':'돌파','shot':'슈팅','shoot':'슈팅'}
def choose(s):
    print(f"\n{int(s['minute'])}분 | {s['score'][0]}:{s['score'][1]}")
    for i,o in enumerate(s['options'],1):
        print(i,labels.get(o['action'],o['action']), ROLES[o['target']] if o['target'] is not None else '')
    while True:
        v=input('행동 번호 (Enter=자동): ').strip()
        if not v:return None
        if v.isdigit() and 1<=int(v)<=len(s['options']):return int(v)-1
opponents=[i for i in range(len(NAMES)) if i!=c.club];op=opponents[c.played%len(opponents)]
r,trace=c.play(op,None if a.auto else choose,limit=a.minutes*60)
print(NAMES[c.club],r['score'],r['opponent']);print('개인 기록:',r['stats']);print('선택 기회:',r['choices'])
if a.minutes==90:c.save(path);print('능력치 성장:',r['attribute_gains'],'훈련 포인트:',c.training_points)
