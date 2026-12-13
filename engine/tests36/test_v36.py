"""V36 tests (CPython): python3 -m unittest tests36.test_v36 (run from engine/)."""
import sys, os, json, unittest
from collections import Counter
from dataclasses import asdict
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path[:0] = [HERE, os.path.join(HERE, 'v44', 'engine')]
import web_bridge as wb
import agents_world as aw
import talk_rich as tr
import roles
from weekly import WeeklyCareer

NEW = dict(name='테스트', pos1='ST', pos2='AM', nation='대한민국', club='club-09c58af5e0ed', birthday='2002-03-04',
           seed='t36', height=180, weight=75, foot_right=5, foot_left=3)


def fresh():
    st, txt, _ = wb.post('new', json.dumps(NEW))
    assert st == 200, txt
    return json.loads(txt)


def register(*ids):
    d = wb._state
    c = WeeklyCareer(**d['career'])
    s = c.social_state()
    for i in ids:
        s.register(i, 'basic')
    c.update_social(s)
    d['career'] = asdict(c)
    wb._text = wb._dump(d)


class Labels(unittest.TestCase):
    def test_agent_title(self):
        self.assertEqual(roles.label(dict(group='AGT', job='스페인 시장'), 'A'), ('에이전트', 'A급 · 스페인 시장 전문'))
        self.assertEqual(roles.label(dict(group='DOC', job='영양관리'))[0], '영양사')
        self.assertEqual(roles.label(dict(group='TUT', job='영어'))[0], '영어 교사')

    def test_view_titles(self):
        fresh()
        register('AGT03', 'DOC01')
        v = json.loads(wb.get('state')[1])
        self.assertEqual(v['people_info']['AGT03']['title'], '에이전트')
        self.assertIn('스페인 시장', v['people_info']['AGT03']['sub'])
        self.assertEqual(next(x for x in v['relationships'] if x['id'] == 'AGT03')['job'], '에이전트')


class Voices(unittest.TestCase):
    def test_younger_sibling(self):
        self.assertEqual(tr.voice(dict(group='FAM', age=13), 16, 50)[0], 'sibling_young')
        self.assertEqual(tr.voice(dict(group='FAM', age=19), 16, 50)[0], 'sibling')
        self.assertEqual(tr.voice(dict(group='PLY', age=15), 17, 20)[0], 'teammate_junior')

    def test_no_elder_lines_for_young(self):
        for tbl in (tr.OPEN, tr.REACT, tr.CLOSE, tr.CONTEXT, tr.FOLLOW):
            for styles in tbl.values():
                for line in styles.get('sibling_young', []):
                    self.assertNotIn('{me}', line)
                    self.assertNotIn('누나가', line)

    def test_variety(self):
        for name in ('OPEN', 'REACT', 'FOLLOW', 'CLOSE', 'CONTEXT'):
            for key, styles in getattr(tr, name).items():
                for st, lines in styles.items():
                    if st != 'grand':
                        self.assertGreaterEqual(len(lines), 5, (name, key, st))

    def test_sibling_result_lines(self):
        fresh()
        st, txt, _ = wb.post('people', json.dumps(dict(id='FAM04', kind='counsel')))
        text = json.loads(txt)['people_world']['last']['text']
        self.assertNotIn('누나', text)
        self.assertNotIn('{', text)


class Invite(unittest.TestCase):
    def test_acquaintance_can_be_invited(self):
        fresh()
        register('CIV01')
        v = json.loads(wb.get('state')[1])
        self.assertIn('invite', [x['kind'] for x in v['people_world']['menus']['CIV01']])
        st, txt, _ = wb.post('people', json.dumps(dict(id='CIV01', kind='invite')))
        self.assertEqual(st, 200, txt)
        self.assertIn(json.loads(txt)['people_world']['last']['outcome'], ('수락', '거절'))


class Agents(unittest.TestCase):
    def test_counts_and_capacity(self):
        agents, base = aw.base()
        self.assertEqual(Counter(a['grade'] for a in agents.values()), Counter(S=6, A=33, B=204, C=267))
        load = Counter(base.values())
        for a in agents.values():
            self.assertLessEqual(load[a['id']], a['cap'])
            if a['contractable']:
                self.assertEqual(a['cap'], aw.CAP[a['grade']] - 1)      # one slot kept for the hero
        self.assertEqual(len(base), len(aw._cache['nation']))           # every player has an agent

    def test_grade_by_rank(self):
        agents, base = aw.base()
        self.assertEqual(aw.band_of(0), 'S')
        self.assertEqual(aw.band_of(800), 'A')
        self.assertEqual(aw.band_of(20000), 'C')

    def test_hero_cannot_sign_above_band(self):
        fresh()
        register('AGT01')
        st, txt, _ = wb.post('people', json.dumps(dict(id='AGT01', kind='agent_sign')))
        self.assertEqual(st, 400)
        self.assertIn('S급', json.loads(txt)['error'])


class Time(unittest.TestCase):
    def test_free_hours(self):
        v = fresh()
        days = v['time']['days']
        for x in days:
            exp = {'club': 8, 'match': 8, 'weekend': 16, 'injured': 12}[x['kind']] - 2 * x['personal']
            self.assertEqual(x['free'], max(0, exp))
        self.assertEqual(v['time']['free'], sum(x['free'] for x in days))
        self.assertEqual(v['life_world']['hours_left'], v['time']['left'])

    def test_training_reduces_free_time(self):
        v = fresh()
        st, txt, _ = wb.post('training_plan', json.dumps(dict(extras=[dict(day=1, slot='eve', type='technique')])))
        self.assertEqual(st, 200, txt)
        self.assertEqual(json.loads(txt)['time']['free'], v['time']['free'] - 2)

    def test_no_text_sending(self):
        fresh()
        st, txt, _ = wb.post('social_text', json.dumps(dict(id='FAM01')))
        self.assertEqual(st, 400)

    def test_same_week_half(self):
        fresh()
        r0 = wb._state['career']['social']['relationships']['FAM01']
        before = r0['intimacy']
        wb.post('people', json.dumps(dict(id='FAM01', kind='counsel')))
        r = wb._state['career']['social']['relationships']['FAM01']
        self.assertEqual(r['wk_n'], 1)
        self.assertLessEqual(r['wk_g'], 7.0)


class Players(unittest.TestCase):
    def test_teammates_registered(self):
        v = fresh()
        ply = [x for x in v['relationships'] if x['group'] == 'PLY']
        self.assertGreater(len(ply), 10)
        for x in ply:
            self.assertEqual(x['status'], '안면')
            self.assertTrue(10 <= x['intimacy'] <= 25)
            self.assertEqual(v['people_info'][x['id']]['category'], '선수')

    def test_intro(self):
        v = fresh()
        import career_market as cm
        first = [r for r in cm.roster('club-09c58af5e0ed') if r[4] == 'first']
        rel = json.loads(wb.get('player/' + first[0][0])[1])['relation']
        self.assertFalse(rel['known'])
        self.assertTrue(rel['connectors'])
        st, txt, _ = wb.post('player_people', json.dumps(dict(kind='intro', target=first[0][0], via=rel['connectors'][0]['id'])))
        self.assertEqual(st, 200, txt)
        self.assertEqual(json.loads(txt)['player_people']['last']['target'], first[0][0])
        st, txt, _ = wb.post('player_people', json.dumps(dict(kind='intro', target=first[0][0], via=rel['connectors'][0]['id'])))
        self.assertEqual(st, 400)       # cooldown or already known


if __name__ == '__main__':
    unittest.main()


class Quests(unittest.TestCase):
    def setUp(self):
        import quest_world as qw
        from random import Random
        self.qw = qw
        fresh()
        d = wb._state
        c = WeeklyCareer(**d['career'])
        s = c.social_state()
        s.cash = 50000
        for i in ('LAW04', 'BIZ01', 'AGT05'):
            s.register(i, 'basic')
        s.contracts['agent'] = 'AGT05'
        c.update_social(s)
        d['career'] = asdict(c)
        got = qw._trigger_D(d, c, s, Random('t'))
        self.q = qw.start(d, c, 'D', **got)
        d['career'] = asdict(c)
        wb._text = wb._dump(d)

    def post(self, **body):
        st, txt, _ = wb.post('quest', json.dumps(body))
        return st, json.loads(txt)

    def test_flow(self):
        qid = self.q['id']
        st, v = self.post(kind='act', id=qid, action='plan')
        self.assertEqual(st, 400)                       # must accept first
        st, v = self.post(kind='accept', id=qid, accept=True)
        self.assertEqual(st, 200)
        st, v = self.post(kind='act', id=qid, action='plan')
        self.assertEqual(st, 200)
        st, v = self.post(kind='act', id=qid, action='plan')
        self.assertEqual(st, 400)                       # once
        q = next(x for x in v['quests']['quests'] if x['id'] == qid) if st == 200 else None
        v = json.loads(wb.get('state')[1])
        q = next(x for x in v['quests']['quests'] if x['id'] == qid)
        self.assertEqual(len(q['clues']), 1)
        self.assertFalse(next(c for c in q['choices'] if c['id'] == 'conditional')['available'])
        facts = json.dumps(wb._state['quest_world']['quests'][-1]['facts'], sort_keys=True)
        wb.import_save(wb._text)
        self.assertEqual(json.dumps(wb._state['quest_world']['quests'][-1]['facts'], sort_keys=True), facts)
        cash = wb._state['career']['social']['cash']
        st, v = self.post(kind='choose', id=qid, choice='invest')
        self.assertEqual(st, 200)
        self.assertLess(wb._state['career']['social']['cash'], cash)
        self.assertEqual(len(wb._state['quest_world']['payouts']), 1)
        st, v = self.post(kind='choose', id=qid, choice='invest')
        self.assertEqual(st, 400)                       # no double result

    def test_hint_when_nobody(self):
        qid = self.q['id']
        self.post(kind='accept', id=qid, accept=True)
        v = json.loads(wb.get('state')[1])
        q = next(x for x in v['quests']['quests'] if x['id'] == qid)
        fin = next(a for a in q['actions'] if a['id'] == 'finance')
        self.assertFalse(fin['available'])
        self.assertTrue(fin['hint'])

    def test_expire(self):
        d = wb._state
        c = WeeklyCareer(**d['career'])
        c.week += 10
        self.qw.weekly(d, c)
        self.assertEqual(d['quest_world']['quests'][-1]['status'], 'declined')
