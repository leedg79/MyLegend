"""Competition and match notices (story data config/notice_templates.json), story-mode saves only.

Built every week from what the game actually recorded for the hero's current club:
  league  LG01 opening · LG02 halfway · LG03 five left in a title race · LG05 final table
  UCL     CL01 draw · CL02 group over · CL03-06 knockout rounds / final reached · CL07 final · CL08 knocked out
  copa    CP01 first tie · CP03 semi-final · CP04 final · CP05 won · CP06 knocked out
  super   SC01 entered · SC02 over
  match   BM01 big club (reputation 85+) · BM02 S-grade (agent band S) player · BM04 personal rival (Mbappé, after MS202)
          BM09 hat-trick or rating 8.5+ · BM10 former club
Not built (no reliable data): LG04, CP02, BM03, BM05-08, BM11, BM12.
Template lines that only say "show the data" are replaced by the real numbers. Lines of a person who is not at the
club are dropped. Priority (decision document): fixed main > title/elimination > competition stage > personal rival
> S-grade player > big club. At most 3 notices per match and 20 lines per match; a notice id is shown once per
season (big club / S-grade: once per opponent per season; rival, former club, special performance: per match).
"""
import re
from datetime import date, timedelta

import competitions as comp
from . import world as W

PRIO = {'LG05': 90, 'CL07': 90, 'CP05': 90, 'CL08': 88, 'CP06': 88, 'CL02': 85, 'SC02': 80,
        'CL03': 70, 'CL04': 70, 'CL05': 70, 'CL06': 72, 'CP03': 70, 'CP04': 72, 'CL01': 65, 'CP01': 60, 'SC01': 60,
        'LG01': 60, 'LG02': 55, 'LG03': 75, 'BM04': 50, 'BM02': 40, 'BM01': 30, 'BM09': 45, 'BM10': 45}
NAME_IDS = {'메시': 'ply:fifa-158023', '부스케츠': 'real_8', '피케': 'real_7', '페드리': 'ply:fifa-251854'}
UCL_STAGE = {'16': 'CL03', '8': 'CL04', '4': 'CL05'}
TRAIT = {'ST': '마무리 능력', 'WG': '측면 돌파력', 'AM': '공격 전개력', 'CM': '중원 장악력', 'DM': '수비 조율력',
         'CB': '대인 수비력', 'FB': '측면 수비력', 'GK': '선방 능력'}
STAGE = lambda st: '결승' if st == '2' else '4강' if st == '4' else '조별리그' if st == 'group' else f'{st}강'
MBAPPE = 'fifa-231747'


def _tpl(cat):
    return (getattr(cat, 'notice_templates', None) or {}).get('templates') or {}


def _unused_club_name(cid):
    import transfer_world  # noqa: F401
    try:
        import npc_market as nm
        w = nm.world()
        c = w.clubs.get(cid)
        if c:
            return c.name
    except Exception:
        pass
    return cid


def _lines(cat, w, tid, data, result=None):
    t = _tpl(cat).get(tid)
    if not t:
        return []
    out = []
    for part in t['parts']:
        p = part
        if re.match(r'^(우승|실패|준우승|진출|탈락):', p):
            segs = re.split(r'\s+(?=(?:우승|실패|준우승|진출|탈락):)', p)
            pick = [x.split(':', 1)[1].strip() for x in segs if x.split(':', 1)[0] == result]
            if not pick:
                continue
            p = pick[0]
        if '(준우승 전용)' in p:
            if result != '준우승':
                continue
            p = p.replace('(준우승 전용)', '').strip()
        if re.search(r'표시|확인한다|분석한다\.?$|갱신한다|언급한다', p) and not re.search(r'\{hero|\{선수\}', p):
            if data.get('info'):
                out.append(dict(speaker='narration', text=data['info']))
            continue
        p = p.replace('{상대}', data.get('opp_name', '상대')).replace('{선수}', data.get('player', '')).replace('{특성}', data.get('trait', ''))
        m = re.match(r'^(\{hero\}|[가-힣]{1,5}):\s*(.+)$', p)
        if m:
            who = m.group(1)
            if who == '{hero}':
                out.append(dict(speaker='hero', text=m.group(2)))
                continue
            pid = NAME_IDS.get(who)
            if pid:
                if w.person_club(pid) != w.club:
                    continue
                out.append(dict(speaker=pid, text=m.group(2)))
            else:
                out.append(dict(speaker='extra', name=who, text=m.group(2)))
        else:
            out.append(dict(speaker='narration', text=p))
    return out


def _league(w):
    y = W.year_for(w.today)
    s = w.season_rows(f'E{y}') or w.season_rows(f'K{y}') or w.season_rows(f'N{y}')
    if not s:
        return None, None, []
    code = w.league_of(s, w.club)
    if not code:
        return s, None, []
    fs = [f for f in s['fixtures'] if f['competition'] == code and w.club in (f['home'], f['away'])]
    return s, code, fs


def build(cat, w, st, d):
    if not _tpl(cat):
        return []
    seen = st.setdefault('notice_ids', [])
    last = date.fromisoformat(st['window_from']) if st.get('window_from') else w.today - timedelta(days=7)
    y = W.year_for(w.today)
    out = []

    def add(tid, key, data=None, result=None, when=None, fixture=None):
        k = f'{tid}:{key}'
        if k in seen:
            return
        lines = _lines(cat, w, tid, data or {}, result)
        if not lines:
            return
        seen.append(k)
        out.append(dict(id=tid, key=k, date=(when or w.today.isoformat()), title=_tpl(cat)[tid]['title'], lines=lines,
                        prio=PRIO.get(tid, 10), fixture=fixture))
    # league
    s, code, fs = _league(w)
    if code:
        played = [f for f in fs if f['score'] is not None]
        new = [f for f in played if f['date'] > last.isoformat()]
        if new and len(played) >= 1:
            add('LG01', y, when=played[0]['date'])
        if fs and len(played) >= len(fs) // 2 and new:
            rows = comp.ranking(s, code, s['members'][code])
            pos = next((i + 1 for i, r in enumerate(rows) if r['team'] == w.club), None)
            pts = next((r.get('Pts', r.get('pts')) for r in rows if r['team'] == w.club), None)
            add('LG02', y, dict(info=f'현재 {pos}위 · 승점 {pts}' if pos else ''))
        if len(fs) - len(played) == 5:
            rows = comp.ranking(s, code, s['members'][code])
            pts = [r.get('Pts', r.get('pts')) for r in rows]
            mine = next((r.get('Pts', r.get('pts')) for r in rows if r['team'] == w.club), None)
            if pts and mine is not None and pts[0] - mine <= 6:
                add('LG03', y)
        done, lastday = w.league_done(s, code)
        if done:
            rank = w.final_rank(s, code, w.club)
            add('LG05', y, dict(info=f'최종 {rank}위'), result='우승' if rank == 1 else '실패', when=lastday)
    # cups (this season's E table)
    se = w.season_rows(f'E{y}') or {}
    for codes, tag in ((('UCL',), 'CL'), (w.comp_codes('copa') or {'ESPCUP'}, 'CP'), (w.comp_codes('supercopa') or {'ESPSC'}, 'SC')):
        for cc in codes:
            cup_fs = sorted((f for f in se.get('fixtures', []) if f['competition'] == cc and w.club in (f['home'], f['away'])),
                            key=lambda f: f['date'])
            if not cup_fs:
                continue
            cup = (se.get('cups') or {}).get(cc) or {}
            alive = w.club in (cup.get('teams') or []) or cup.get('winner') == w.club
            played = [f for f in cup_fs if f['score'] is not None]
            if tag == 'SC':
                add('SC01', f'{y}:{cc}')
                if cup.get('winner'):
                    add('SC02', f'{y}:{cc}', dict(info='우승' if cup['winner'] == w.club else '탈락'))
                continue
            if tag == 'CP':
                if played:
                    add('CP01', f'{y}:{cc}')
                for f in cup_fs:
                    if f['stage'] == '4':
                        add('CP03', f'{y}:{cc}')
                    if f['stage'] == '2':
                        add('CP04', f'{y}:{cc}')
                if cup.get('winner') == w.club:
                    add('CP05', f'{y}:{cc}')
                elif not alive and played and all(f['score'] is not None for f in cup_fs):
                    add('CP06', f'{y}:{cc}', dict(info=f'{STAGE(played[-1]["stage"])} 탈락 · {played[-1]["score"][0]}:{played[-1]["score"][1]}'))
                continue
            add('CL01', f'{y}:{cc}')
            grp = [f for f in cup_fs if f['stage'] == 'group']
            if grp and all(f['score'] is not None for f in grp):
                add('CL02', f'{y}:{cc}', result='진출' if any(f['stage'] != 'group' for f in cup_fs) or cup.get('winner') == w.club else '탈락')
            for f in cup_fs:
                tid = UCL_STAGE.get(f['stage'])
                if tid:
                    add(tid, f'{y}:{cc}')
                if f['stage'] == '2':
                    add('CL06', f'{y}:{cc}')
                    if f['score'] is not None and cup.get('winner'):
                        add('CL07', f'{y}:{cc}', result='우승' if cup['winner'] == w.club else '준우승')
            if not alive and played and all(f['score'] is not None for f in cup_fs) and cup_fs[-1]['stage'] not in ('2', 'group'):
                add('CL08', f'{y}:{cc}', dict(info=f'{STAGE(played[-1]["stage"])} 탈락'))
    # match notices: next week's fixtures (before) and this week's results (after)
    try:
        import npc_market as nm
        import agents_world as aw
        mw = nm.world(nm.state(d)['seed'], d)
    except Exception:
        mw = None
    upcoming = sorted((f for s2 in (w.d.get('competitions') or {}).get('seasons', {}).values() for f in s2.get('fixtures', [])
                       if w.club in (f['home'], f['away']) and f['score'] is None
                       and w.today.isoformat() <= f['date'] <= (w.today + timedelta(days=7)).isoformat()), key=lambda f: f['date'])
    former = {x['from'] for x in w.club_changes() if x.get('from')}
    rival_on = (st.get('events') or {}).get('MS202', {}).get('state') == 'completed'
    for f in upcoming[:1]:
        opp = f['away'] if f['home'] == w.club else f['home']
        oc = mw.clubs.get(opp) if mw else None
        name = oc.name if oc else opp
        fid = f['id']
        big = oc and (getattr(oc, 'rep', 0) or 0) >= 80
        if opp in former:
            add('BM10', fid, dict(opp_name=name), fixture=fid)
        if mw:
            squad = [mw.players[p] for p in mw.rosters.get(opp, ()) if mw.players[p].tier == 'first']
            if rival_on and any(p.id == MBAPPE for p in squad):
                add('BM04', fid, dict(player=mw.players[MBAPPE].name), fixture=fid)
            stars = [p for p in squad if ((aw.agent_of(d, p.id) or {}).get('grade') == 'S')] if big else []
            if stars:          # once per opponent per season (avoid a notice every week)
                star = max(stars, key=lambda p: p.value or 0)
                add('BM02', f'{y}:{opp}', dict(player=star.name, trait=TRAIT.get(star.roles[0] if star.roles else '', '장점')), fixture=fid)
        if oc and (getattr(oc, 'rep', 0) or 0) >= 85:
            add('BM01', f'{y}:{opp}', dict(opp_name=name), fixture=fid)
    for m in w.matches():
        if m['club'] != w.club or m['date'] <= last.isoformat():
            continue
        if m['goals'] >= 3 or (m.get('rating') or 0) >= 8.5:
            add('BM09', f'{m["date"]}:{m["competition"]}', dict(info=f'{m["goals"]}골 {m["assists"]}도움 · 평점 {m.get("rating")}'),
                when=m['date'])
    # caps: per fixture top 3 by priority, 20 lines
    keep, per = [], {}
    for n in sorted(out, key=lambda n: -n['prio']):
        k = n.get('fixture') or n['date']
        lst = per.setdefault(k, [])
        if len(lst) >= 3 or sum(len(x['lines']) for x in lst) + len(n['lines']) > 20:
            continue
        lst.append(n)
        keep.append(n)
    return keep
