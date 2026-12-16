"""V35 P0 tests (CPython): python3 -m unittest tests35.test_v35 (run from engine/)."""
import sys, os, json, copy, unittest
from unittest.mock import patch
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path[:0] = [HERE, os.path.join(HERE, 'v44', 'engine')]
import web_bridge as wb
import injury_engine as ie
import training_plan as tp
from weekly import WeeklyCareer

NEW = dict(name='테스트', pos1='ST', pos2='AM', nation='대한민국', club='club-09c58af5e0ed', birthday='2002-03-04',
           seed='t35', height=180, weight=75, foot_right=5, foot_left=3)


def fresh():
    st, txt, _ = wb.post('new', json.dumps(NEW))
    assert st == 200, txt
    return json.loads(txt)


class Formula(unittest.TestCase):
    def test_targets(self):
        for age, ab, tgt in ((20, 50, .20), (20, 100, .05), (35, 50, .70), (35, 100, .30)):
            self.assertAlmostEqual(ie.season_p(age, ab, ab), tgt, delta=.005)

    def test_bounds(self):
        self.assertLess(ie.season_hazard(60, 0, 0), 5.0001)
        self.assertGreater(ie.season_p(18, 100, 100), 0)

    def test_fatigue_bands(self):
        self.assertEqual([ie.fatigue_mult(x) for x in (0, 20, 21, 40, 41, 60, 61, 80, 81, 100)], [1, 1, 1.2, 1.2, 1.5, 1.5, 2, 2, 3, 3])

    def test_rest_vs_training(self):
        b = dict(fatigue=50.0, floating=5.0, prevention=0.0)
        for _ in range(10):
            ie.apply(b, 'normal')
        for _ in range(5):
            ie.apply(b, 'rest')
        self.assertAlmostEqual(b['fatigue'], 45.0)          # spec: +20 -25 = -5
        b2 = dict(fatigue=50.0, floating=5.0, prevention=0.0)
        ie.apply(b2, 'prevention'); b3 = dict(fatigue=50.0, floating=5.0, prevention=0.0); ie.apply(b3, 'recovery')
        self.assertGreater(b2['fatigue'], b3['fatigue'])      # prevention lowers fatigue less than recovery
        self.assertAlmostEqual(b2['prevention'], .1)

    def test_retire_rule(self):
        self.assertEqual(ie.retire_chance(34, 'severe'), 0)
        self.assertAlmostEqual(ie.retire_chance(35, 'major'), .1)
        self.assertAlmostEqual(ie.retire_chance(37, 'severe'), .6)
        self.assertEqual(ie.retire_chance(40, 'minor'), 0)


class Schedule(unittest.TestCase):
    def test_extras_validation(self):
        with self.assertRaises(ValueError):
            tp.validate_extras([dict(day=0, slot='am', type='technique')])     # club slot
        with self.assertRaises(ValueError):
            tp.validate_extras([dict(day=5, slot='eve', type='x')])
        with self.assertRaises(ValueError):
            tp.validate_extras([dict(day=6, slot='am', type='team'), dict(day=6, slot='am', type='speed')])
        self.assertEqual(len(tp.validate_extras([dict(day=1, slot='eve', type='prevention')])), 1)

    def test_match_day_no_training(self):
        from datetime import date
        s = tp.build('ST', 0, date(2018, 7, 1), {'2018-07-04', '2018-07-07'}, [dict(day=5, slot='am', type='technique')])
        for day in s['days']:
            kinds = [x['kind'] for x in day['slots']]
            if day['match']:
                self.assertEqual(kinds, ['match'])
        wed, thu = s['days'][2], s['days'][3]
        self.assertTrue(wed['match'])
        self.assertEqual(thu['slots'][0]['type'], 'recovery')           # morning after a match
        self.assertEqual(sum(x['kind'] == 'club' for d in s['days'] for x in d['slots']), 8)


class Game(unittest.TestCase):
    def setUp(self):
        fresh()

    def test_readonly_queries(self):
        before = wb._text
        st, t = wb.get('training'); self.assertEqual(st, 200)
        st, t = wb.get('training?extras=' + json.dumps([dict(day=2, slot='eve', type='speed')])); self.assertEqual(st, 200)
        st, t = wb.get('injury'); self.assertEqual(st, 200)
        self.assertEqual(wb._text, before)
        self.assertEqual(json.dumps(wb._state, sort_keys=True), json.dumps(json.loads(before), sort_keys=True))

    def test_forecast_matches_real_axp_without_match(self):
        fc = json.loads(wb.get('training')[1])['forecast']
        st, txt, _ = wb.post('advance', '{}')
        lw = wb._state['body']['last_week']
        if not lw['injuries'] and fc['expected_minutes'] == 0 and not any(d['match'] for d in lw['schedule']['days']):
            self.assertAlmostEqual(sum(lw['axp'].values()), fc['axp_total'], delta=.5)
            self.assertEqual(fc['sessions'], lw['sessions'])

    def test_forced_injury_flow(self):
        # A long injury is required for the active-injury assertions below.
        # Random short injuries can legitimately heal before the week ends.
        injury = dict(severity='moderate', severity_ko='중간', part='knee', part_ko='무릎',
                      type='ligament', type_ko='인대 손상', detail='무릎 인대 손상', base_days=14, days=14)
        with patch.object(ie, 'activity_p', return_value=1.0), patch.object(ie, 'draw', return_value=injury):
            st, txt, _ = wb.post('advance', '{}')
        self.assertEqual(st, 200, txt)
        d = wb._state
        lw = d['body']['last_week']
        self.assertGreaterEqual(len(lw['injuries']), 1)     # a 1-day injury can heal and recur within the week
        inj = lw['injuries'][-1]
        for i in lw['injuries']:
            self.assertIn(i['part'], ie.PARTS)
            self.assertIn(i['type'], ie.PART_TYPES[i['part']])
        slots = [sl for day in lw['schedule']['days'] for sl in day['slots'] if sl['kind'] in ('club', 'extra')]
        self.assertFalse(any(sl.get('done') and sl.get('skipped') for sl in slots))
        if inj['days'] > 7:                                # every later session that week is skipped
            idx = next(i for i, sl in enumerate(slots) if sl.get('injury') == inj['id']) if any(sl.get('injury') == inj['id'] for sl in slots) else len(slots)
            self.assertTrue(all(sl.get('skipped') == 'injury' for sl in slots[idx + 1:]))
        self.assertEqual(sum(1 for sl in slots if sl.get('done')), lw['sessions'])
        s = WeeklyCareer(**d['career']).social_state()
        self.assertTrue(s.injured)
        self.assertEqual(s.injury_days, d['body']['current']['remaining'])
        self.assertEqual(sum(d['body']['parts'].values()), len(lw['injuries']))
        # heal: weeks pass, the injury closes and moves to history
        with patch.object(ie, 'activity_p', return_value=0.0):
            for _ in range(60):
                if not d['body']['current']:
                    break
                st, txt, _ = wb.post('advance', '{}')
                self.assertEqual(st, 200, txt)
                d = wb._state
        self.assertIsNone(d['body']['current'])
        self.assertEqual(d['body']['history'][-1]['id'], inj['id'])
        self.assertFalse(WeeklyCareer(**d['career']).social_state().injured)

    def test_retire_advice_action(self):
        d = wb._state
        b = ie.state(d)
        inj = dict(severity='severe', severity_ko='심각', part='knee', part_ko='무릎', type='ligament', type_ko='인대 손상',
                   detail='무릎 인대 손상', base_days=300, days=300)
        for i in range(30):
            b['retire_offer'] = None
            ie.start_injury(d, b, inj, kind='match', day='2030-01-01', week=1, age=39)
            if b['retire_offer']:
                break
        self.assertIsNotNone(b['retire_offer'])
        wb._text = json.dumps(d)
        st, txt, _ = wb.post('retire_advice', json.dumps(dict(retire=False)))
        self.assertEqual(st, 200, txt)
        self.assertEqual(wb._state['body']['retire_offer']['status'], 'rehab')

    def test_items(self):
        d = wb._state
        c = WeeklyCareer(**d['career']); c.reward_points = 100000
        from dataclasses import asdict
        d['career'] = asdict(c); d['body']['fatigue'] = 60.0; wb._text = json.dumps(d)
        for key in ('prevent10', 'fatigue50'):
            self.assertEqual(wb.post('shop_buy', json.dumps(dict(key=key)))[0], 200)
            st, txt, _ = wb.post('shop_use', json.dumps(dict(key=key)))
            self.assertEqual(st, 200, txt)
        self.assertEqual(wb._state['body']['prevention'], 10)
        self.assertEqual(wb._state['body']['fatigue'], 30.0)


class Queries(unittest.TestCase):
    def setUp(self):
        fresh()
        for _ in range(6):
            self.assertEqual(wb.post('advance', '{}')[0], 200)

    def test_readonly_and_ok(self):
        before = wb._text
        club = wb._state['career']['social_club_id']
        for p in (f'club/{club}', 'matches', 'matches?season=2018', 'standings', 'standings?tier=0', 'world', 'missions', 'assets',
                  'personal_staff', 'next_match', 'market?q=a&sort=age&order=asc&page=2&size=10', 'training', 'injury'):
            st, t = wb.get(p)
            self.assertEqual(st, 200, p + ' ' + t[:200])
        self.assertEqual(wb._text, before)

    def test_market_paging(self):
        r = json.loads(wb.get('market?role=ST&size=7&page=3')[1])
        self.assertEqual(len(r['rows']), 7)
        self.assertTrue(all(x[r['columns'].index('role')] == 'ST' for x in r['rows']))

    def test_missed_appointment_penalty(self):
        import social_world as sw
        d = wb._state
        c = WeeklyCareer(**d['career'])
        s = c.social_state()
        candidates = sorted(i for i, r in s.relationships.items()
                            if r.get('active') and s.profile(i).get('group') == 'FRD'
                            and r.get('trust', 0) >= 5 and r.get('intimacy', 0) >= 3)
        self.assertTrue(candidates, 'No active friend NPC in current catalogue')
        pid = candidates[0]
        before = dict(s.relationships[pid])
        sw.state(d)['appointments'].append(dict(id='test-ap', person=pid, topic='lunch', week=c.week, status='booked', bond=None))
        wb._text = json.dumps(d)
        self.assertEqual(wb.post('advance', '{}')[0], 200)
        self.assertEqual(wb.post('advance', '{}')[0], 200)
        d = wb._state
        a = next(x for x in sw.state(d)['appointments'] if x['id'] == 'test-ap')
        self.assertEqual(a['status'], 'missed')
        self.assertEqual(a['penalized'], dict(intimacy=-3, trust=-5))
        events = sw.state(d)['people'][pid]['events']
        self.assertEqual(sum(e['kind'] == 'appointment_missed' for e in events), 1)
        after = WeeklyCareer(**d['career']).social_state().relationships[pid]
        self.assertLess(after['trust'], before['trust'])


class Migration(unittest.TestCase):
    def test_v34_save(self):
        path = '/home/claude/test/save30.json'
        if not os.path.exists(path):
            self.skipTest('no V34 save')
        text = open(path).read()
        old = json.loads(text)
        st, txt, _ = wb.import_save(text)
        self.assertEqual(st, 200, txt)
        d = wb._state
        self.assertEqual(d['save_version'], 35)
        for k in old:
            if k not in ('hero_sys',):
                self.assertIn(k, d)
        self.assertEqual(d['career']['attributes'], old['career']['attributes'])
        self.assertEqual(d['body']['history'], [])               # nothing invented
        st, txt, _ = wb.post('advance', '{}')
        self.assertEqual(st, 200, txt)


if __name__ == '__main__':
    unittest.main()
