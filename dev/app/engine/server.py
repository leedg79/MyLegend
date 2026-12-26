"""Local single-player HTTP bridge; V44 source is read-only."""
import json, sys, math, threading, argparse
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from dataclasses import asdict
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT/'v44'/'engine'))
from weekly import WeeklyCareer
from role_growth import profile
from economy import state as economy_state, save as economy_save
from view_model import player_view, records_view, relationship_view, asset_view, roster_view
from performance import summary
import career_market as cm
import competitions as comp
import skill_progress as sp
import social_world as sw
import life_world as lw
import media_world as mw
import portraits
import reward_growth as rg
from scheduled_growth import advance_week as scheduled_week
from datetime import timedelta
from scouting_bridge import refresh as refresh_scouting, public_view as scouting_view
from world_db import DB
CLUB='club-09c58af5e0ed'
SAVE=ROOT/'save.json'
LOCK=threading.RLock()
def fresh(name='이동규'):
    c=WeeklyCareer(name=name,position='AM',slot=7,attributes=profile('hero-demo',['AM'],58),social_club_id=CLUB,booster_enabled=False)
    s=c.social_state(); economy_save(s,economy_state(s)); c.update_social(s)
    d=dict(career=asdict(c),season_start=c.attributes.copy(),tp_gains={},last=None)
    refresh_scouting(d,c);cm.tick(d,c)
    comp.advance(d,c,0,False,c.social_state().date)
    return d
def load():
    return json.loads(SAVE.read_text(encoding='utf-8')) if SAVE.exists() else fresh()
def save(d):
    tmp=SAVE.with_suffix('.tmp');tmp.write_text(json.dumps(d,ensure_ascii=False),encoding='utf-8');tmp.replace(SAVE)
def view(d, light=False):
    c=WeeklyCareer(**d['career']); p=player_view(c,season_start=d['season_start'],tp_gains=d['tp_gains'],item_effects=rg.effects(d))
    for rows in p['groups'].values():
        for r in rows:r['tp_cost']=rg.tp_cost(r['base']) if r['base']<100 else None
    if not light:
        rec=records_view(c); year=c.social_state().date.year if cm.clubs()[c.social_club_id]['league']=='KOR1' else comp.year_for(c.social_state().date)
        from national_team import category,record_groups
        rec['career']=summary([r['stats'] for r in c.history if category(r)=='FIRST'])
        rec['season']=summary([r['stats'] for r in c.history if r.get('season')==year and category(r)=='FIRST'])
        rec['groups']=record_groups(c.history)
        rec['season_totals']=[dict(season=y,**summary([r['stats'] for r in c.history if r.get('season')==y and category(r)=='FIRST'])) for y in sorted({r['season'] for r in c.history if r.get('season') is not None})]
        rec['national']={k:summary([r['stats'] for r in c.history if category(r)==k]) for k in ('NT','U23')}
        rec['callups']=d.get('national_callups',{})
        rec['matches']=[dict(r) for r in c.history]
    from hero32 import view32
    h32=view32(c,d.get('season_start32'))
    for rows in h32.values():
        for r in rows:r['tp_cost']=rg.tp_cost(r['base']) if r['key'] in __import__('hero32').FIELDS32 and r['base']<100 else None
    social=sw.public(d,c.social_state(),c.week)
    relationships=relationship_view(c)
    for r in relationships:r.update({k:social["people"][r["id"]][k] for k in ("respect","conflict")})
    view = dict(life_world=lw.public(d,c),media_world=mw.public(d),social_world=social,reward_growth=rg.public(d,c),skill_progress=sp.public(d),career_market=cm.public(d,c),scouting=scouting_view(d,c),player=p,relationships=relationships,assets=asset_view(c),week=c.week,season=c.season,date=c.social_state().day,last=d['last'],club=cm.clubs()[c.social_club_id]['name'],weekly_history=[{k:w[k] for k in ('week','sessions','minutes','score','gains')} for w in c.weekly_history[-12:]])
    if not light:
        view.update(competitions=comp.public(d,c), records=rec)
    view['hero32']=h32
    return view

def mutate(d,action,b):
    if action=='new':return fresh(str(b.get('name','이동규'))[:24] or '이동규')
    c=WeeklyCareer(**d['career'])
    if action=='advance':
        # V35: club training Mon-Fri AM/PM (10 sessions) + personal extras; legacy 'sessions'/'session_types' are ignored.
        import training_plan as tplan, body_week as bw
        tier,selected=cm.selection(d,c)
        if 'extras' in b:tplan.plan_state(d)['extras']=tplan.validate_extras(b['extras'])
        extras=tplan.plan_state(d)['extras']
        mult=rg.multiplier(d,c.social_state().date)
        old_season=comp.year_for(c.social_state().date)
        run=bw.begin(d,c,tier,extras)
        bw.apply_injury_to_social(c,dict(injury_days=(d['body']['current'] or {}).get('remaining',0)))
        play=b.get('play_match',True) is True and not c.social_state().injured
        if not play:cm.market_state(d,c)['selected']=False
        from story_engine.positions import secondary_available
        match_c = c
        if not selected and secondary_available(d) and not c.social_state().injured and b.get('play_match', True) is True:
            from copy import deepcopy
            alt = deepcopy(c)
            alt.position, alt.slot = 'ST', 9
            # Reuse existing selection on a trial state; do not overwrite primary scouting or tier.
            trial = deepcopy(d)
            trial['career_market']['scout_cache'] = {}
            alt_tier, alt_selected = cm.selection(trial, alt)
            if alt_selected and alt_tier == tier:
                match_c, play = alt, True
                cm.market_state(d,c)['selected'] = True
        matches=comp.advance(d,match_c,tier,play,c.social_state().date+timedelta(days=7),item_effects=rg.effects(d),body_run=run)
        run=bw.finish(d,c,run,matches)
        types=run['attended']
        d['last']=scheduled_week(c,matches,training_sessions=len(types),roster_tier=tier,session_types=types,shop_multiplier=mult,injury_days=run['injury_days'],session_scale=tplan.SESSION_SCALE)
        run['axp']={k:round(v,2) for k,v in d['last']['axp_earned'].items()};run['gains']=d['last']['gains']
        d['body']['last_week']=run
        rg.weekly(d,c,len(types),matches)
        s=c.social_state();sw.weekly(d,s,c.week,len(types),sum(1 for m in matches if m.get('minutes',0)>0),c.growth_seed,career=c);c.update_social(s)
        mw.advance(d,c,matches)
        year=comp.year_for(c.social_state().date);c.season=f'{year}/{(year+1)%100:02d}'
        if year!=old_season:d['season_start']=c.attributes.copy();d['tp_gains']={};d['season_start32']=__import__('hero32').attrs32(c)
    elif action=='training_plan':
        import training_plan as tplan
        tplan.plan_state(d)['extras']=tplan.validate_extras(b.get('extras'))
    elif action=='retire_advice':
        import injury_engine as ie
        o=ie.state(d)['retire_offer']
        if not o or o.get('status')!='pending':raise ValueError('은퇴 권유 없음')
        if type(b.get('retire')) is not bool:raise ValueError('선택 오류')
        o['status']='retire' if b['retire'] else 'rehab'
    elif action.startswith('life_'):lw.act(d,c,action,b)
    elif action.startswith('social_'):
        s=c.social_state();sw.act(d,s,c.week,action,dict(b,_career=c));c.update_social(s)
    elif action=='bond_resolve':
        if type(b.get('accept')) is not bool:raise ValueError('선택 오류')
        s=c.social_state();sw.act(d,s,c.week,'social_bond',b);c.update_social(s)
    elif action=='skill_upgrade':sp.upgrade(d,b.get('key'))
    elif action=='shop_buy':rg.buy(d,c,b.get('key'))
    elif action=='shop_use':rg.use(d,c,b.get('key'))
    elif action=='shop_unequip':rg.unequip(d,b.get('slot'))
    elif action=='tp' and b.get('key') in __import__('hero32').FIELDS32:
        import hero32 as h32
        k=b['key'];st=h32.state(c);a=st['attrs'];v=int(round(a[k]))
        if v>=100:raise ValueError('능력치 오류')
        cost=rg.tp_cost(v)
        if c.training_points<cost:raise ValueError('TP 부족')
        old=h32.to20(a);a[k]=float(v+1);new=h32.to20(a)
        for f in c.attributes:c.attributes[f]=max(c.attributes[f],min(100,int(round(c.attributes[f]+new[f]-old[f]))))
        c.training_points-=cost
    elif action=='tp':
        k=b.get('key'); a=c.attributes.get(k)
        if a is None or a>=100:raise ValueError('능력치 오류')
        cost=rg.tp_cost(a)
        if c.training_points<cost:raise ValueError('TP 부족')
        c.training_points-=cost;c.attributes[k]+=1;d['tp_gains'][k]=d['tp_gains'].get(k,0)+1
    elif action=='talk':
        s=c.social_state();ident=b.get('id')
        if not s.relationships.get(ident,{}).get('active'):raise ValueError('활성 인물만 가능')
        sw.act(d,s,c.week,'social_text',b);c.update_social(s)
    elif action=='invest':
        s=c.social_state();e=economy_state(s);amount=float(b.get('amount',0))
        if not math.isfinite(amount) or amount<=0:raise ValueError('금액 오류')
        e.invest(s,b.get('kind'),amount);economy_save(s,e);c.update_social(s)
    elif action in ('agent_accept','renew','sponsor_accept','transfer_accept','transfer_counter'):cm.action(d,c,action,b)
    else:raise ValueError('지원하지 않는 기능')
    d['career']=asdict(c);refresh_scouting(d,c);cm.tick(d,c);d['career']=asdict(c);return d
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*a,**kw):super().__init__(*a,directory=str(ROOT/'legend-v04'),**kw)
    def reply(self,obj,status=200):
        data=json.dumps(obj,ensure_ascii=False,allow_nan=False).encode();self.send_response(status);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
    def do_GET(self):
        if self.path=='/api/face-export':
            with LOCK: payload=portraits.export_custom()
            self.send_response(200);self.send_header('Content-Type','application/zip');self.send_header('Content-Disposition','attachment; filename=LEGEND-custom-faces.zip');self.send_header('Content-Length',str(len(payload)));self.end_headers();self.wfile.write(payload);return
        if self.path.startswith('/api/portrait/'):
            ident=self.path.split('?',1)[0].removeprefix('/api/portrait/')
            if not portraits.ID.fullmatch(ident):return self.reply({'error':'Invalid portrait ID'},400)
            payload,ctype=portraits.read(ident)
            self.send_response(200);self.send_header('Content-Type',ctype);self.send_header('Content-Length',str(len(payload)));self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(payload);return
        if not self.path.startswith('/api/'):return super().do_GET()
        with LOCK:
            try:
                if self.path=='/api/state':self.reply(view(load()))
                elif self.path=='/api/roster':self.reply(roster_view(DB,load()['career']['social_club_id']))
                elif self.path=='/api/save':self.reply(load())
                else:self.reply({'error':'Not found'},404)
            except Exception as e:self.reply({'error':str(e)},400)
    def do_POST(self):
        with LOCK:
            try:
                n=int(self.headers.get('Content-Length',0))
                if self.path.startswith('/api/face-set/'):
                    if not 0<n<=portraits.MAX_IMAGE:raise ValueError('이미지 크기 오류')
                    portraits.register(self.path.removeprefix('/api/face-set/'),self.rfile.read(n));return self.reply({'ok':True})
                if self.path.startswith('/api/face-reset/'):
                    portraits.reset(self.path.removeprefix('/api/face-reset/'));return self.reply({'ok':True})
                if self.path=='/api/face-import':
                    if not 0<n<=portraits.MAX_ARCHIVE:raise ValueError('ZIP 크기 오류')
                    return self.reply({'count':portraits.import_custom(self.rfile.read(n))})
                if not 0<n<100000:raise ValueError('요청 크기 오류')
                b=json.loads(self.rfile.read(n));d=mutate(load(),self.path.removeprefix('/api/'),b);v=view(d);save(d);self.reply(v)
            except Exception as e:self.reply({'error':str(e)},400)
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--port',type=int,default=8765);p.add_argument('--host',default='127.0.0.1');a=p.parse_args();print(f'LEGEND: http://{a.host}:{a.port}',flush=True);ThreadingHTTPServer((a.host,a.port),Handler).serve_forever()
