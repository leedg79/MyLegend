"""Read-only screen data adapter for V44. No simulation or save mutation."""
from copy import deepcopy
from pathlib import Path
import csv, sqlite3
from dataclasses import asdict
from performance import summary
from role_growth import score
from legacy_engine import FIELDS
from economy import state as economy_state, KRW_PER_EUR
from social import SocialState

GROUPS = {
    '기술': dict(touch='퍼스트터치', dribble='드리블', kick='킥 테크닉', shooting='슈팅', heading='헤딩', tackle='태클', step='스텝'),
    '정신': dict(vision='시야', decisions='판단력', concentration='집중력', composure='침착성', creativity='창의성', leadership='리더십'),
    '신체': dict(pace='주력', acceleration='가속력', agility='민첩성', strength='힘', stamina='지구력', recovery='회복력', jump='탄력')}

def player_view(career, *, season_start=None, tp_gains=None, item_effects=None):
    from growth import threshold
    from tactics import SHAPES
    role = career.position or SHAPES['433'][career.slot][1]
    groups = {}
    for group, labels in GROUPS.items():
        rows=[]
        for key, label in labels.items():
            base=career.attributes[key]
            start=season_start.get(key) if season_start is not None else None
            invested=tp_gains.get(key,0) if tp_gains is not None else None
            effect=item_effects.get(key,0) if item_effects is not None else None
            natural=base-start-invested if start is not None and invested is not None else None
            rows.append(dict(key=key,label=label,base=base,season_start=start,natural_gain=natural,tp_gain=invested,item_effect=effect,effective=base+effect if effect is not None else None,axp=career.axp[key],axp_threshold=threshold(base) if base<100 else None))
        groups[group]=rows
    return dict(name=career.name,age=career.age,role=role,ovr=round(score(career.attributes,role)),groups=groups,points=dict(TP=career.training_points,SP=career.skill_points,RP=career.reward_points))

def records_view(career):
    records=[r['stats'] for r in career.history if 'rating_sum' in r.get('stats',{})]
    return dict(career=summary(records),season=None,matches=[{k:deepcopy(r[k]) for k in ('score','stats','minutes','opponent') if k in r} for r in career.history],season_note='V44 경기 기록에 일자·시즌 식별자가 없는 경우 시즌별 집계 불가')

def relationship_view(career):
    s=career.social_state(); contacts=[]
    for ident, rel in s.relationships.items():
        if not rel.get('active'):continue
        p=s.profile(ident)
        contacts.append(dict(id=ident,name=p['name'],group=p['group'],job=p['job'],photo_id=p['photo_id'],intimacy=rel.get('intimacy'),trust=rel.get('trust'),respect=rel.get('respect'),conflict=rel.get('conflict'),affinity=rel.get('affinity'),status=rel.get('status')))
    return contacts

def asset_view(career):
    s=career.social_state(); e=economy_state(s)
    return dict(currency='EUR',krw_per_eur=KRW_PER_EUR,cash=s.cash,economy_enabled=s.economy is not None,annual_salary=e.annual_salary,contract=deepcopy(e.contract),investments=deepcopy(e.investments),house=deepcopy(e.house),cars=deepcopy(e.cars),staff=deepcopy(e.staff),ads=deepcopy(e.ads),ledger=deepcopy(s.ledger))

def roster_view(db,club_id):
    with sqlite3.connect(Path(db).resolve().as_uri()+'?mode=ro',uri=True) as c:
        c.row_factory=sqlite3.Row
        return [dict(r) for r in c.execute('SELECT id,name,nation,start_age,club_id,tier,positions,ovr FROM initial_player WHERE club_id=? ORDER BY tier,ovr DESC,id',(club_id,))]

def photo_index(manifest):
    with open(manifest,encoding='utf-8-sig',newline='') as f:
        return {r['id']:{k:r[k] for k in ('status','source_url','local_file','fallback')} for r in csv.DictReader(f)}
