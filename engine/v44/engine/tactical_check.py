import json,csv
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from dataclasses import asdict
from tactics import cases,SHAPES,Tactic
from engine import simulate
from season_check import squad

def job(task):
    name,tactic,seed=task
    ts,ps=simulate(seed,fixed_rosters=(squad(),squad()),tactics=(tactic,Tactic()))
    return name,seed,dict(ts[0]),dict(ts[1]),[dict(p.stats) for p in ps[0]]
def run(n=100,start=50000):
    configs=cases(); total={k:[Counter(),Counter(),[Counter() for _ in range(11)]] for k in configs}; scores={k:Counter() for k in configs}
    from pathlib import Path
    prior=[json.loads(l) for l in Path('tactical_matches.jsonl').read_text().splitlines()] if Path('tactical_matches.jsonl').exists() else []
    done={(r[0],r[1]) for r in prior}
    from itertools import chain
    with ProcessPoolExecutor(max_workers=5) as pool,open('tactical_matches.jsonl','a') as raw:
        for name,seed,a,b,players in chain(prior,pool.map(job,((name,t,seed) for name,t in configs.items() for seed in range(start,start+n) if (name,seed) not in done),chunksize=5)):
            if (name,seed) not in done:raw.write(json.dumps([name,seed,a,b,players])+'\n')
            x,y,p=total[name];x.update(a);y.update(b)
            scores[name]['W' if a.get('goals',0)>b.get('goals',0) else 'D' if a.get('goals',0)==b.get('goals',0) else 'L']+=1
            for c,v in zip(p,players):c.update(v)
    result={}
    for name,t in configs.items():
        a,b,p=total[name];row={k:round(v/n,3) for k,v in a.items()};row.update(conceded=round(b['goals']/n,3),possession=round(100*a['possession_seconds']/(a['possession_seconds']+b['possession_seconds']),2),accuracy=round(100*a['completed']/max(1,a['passes']),2),opp_accuracy=round(100*b['completed']/max(1,b['passes']),2),forward_share=round(100*a['forward']/max(1,a['completed']),2))
        result[name]={'settings':asdict(t),'matches':n,'WDL':dict(scores[name]),'team':row,'players':{label:{k:round(v/n,3) for k,v in c.items()} for (label,_,_),c in zip(SHAPES[t.formation],p)}}
    with open('tactical_results.json','w') as f:json.dump(result,f,indent=2)
    keys=['goals','conceded','possession','passes','accuracy','shots','xg','dribbles','crosses','tackles','interceptions','long_passes','forward_share','final_third_entries','box_entries','opp_accuracy']
    with open('tactical_team.csv','w') as f:
        w=csv.writer(f);w.writerow(['case']+keys);w.writerows([name]+[r['team'].get(k,0) for k in keys] for name,r in result.items())
    keys=['goals','assists','passes','shots','dribbles','crosses','tackles','interceptions','key_pass','xg','xa']
    with open('tactical_players.csv','w') as f:
        w=csv.writer(f);w.writerow(['case','position']+keys);w.writerows([name,pos]+[p.get(k,0) for k in keys] for name,r in result.items() for pos,p in r['players'].items())
if __name__=='__main__':run()
