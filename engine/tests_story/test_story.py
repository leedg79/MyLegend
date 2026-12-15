"""Story engine unit tests (CPython, fast): python3 -m unittest tests_story.test_story (run from engine/).

The long acceptance cases (real seasons) are in tools/story_acceptance.py.
"""
import json
import os
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path[:0] = [HERE, os.path.join(HERE, 'v44', 'engine')]
import web_bridge as wb                     # noqa: E402
from weekly import WeeklyCareer            # noqa: E402
from story_engine import loader, runtime as rt, cg, world as W, quests, roster as sr   # noqa: E402

LP = 'club-69347063ef05'
NEW = dict(name='테스트', pos1='ST', pos2='AM', nation='대한민국', club=LP, birthday='2002-03-04', seed='st', height=175,
           weight=68, foot_right=5, foot_left=3)


def new(**kw):
    st, txt, _ = wb.post('new', json.dumps(dict(NEW, **kw)))
    assert st == 200, txt
    return wb._state


class Catalogue(unittest.TestCase):
    def setUp(self):
        loader.reset(None)

    def test_counts_and_no_errors(self):
        c = loader.catalog()
        s = c.summary()
        self.assertEqual((s['events'], s['adapter'], s['quests'], s['fixed_matches']), (171, 158, 6, 8))
        self.assertEqual(s['errors'], 0, [i for i in c.issues if i['level'] == 'error'])
        self.assertEqual(s['enabled'], [])          # nothing runs until enabled one by one

    def test_data_untouched(self):
        m = Path(loader.DATA) / 'stories' / 'cc' / 'CC01.json'
        self.assertIn('runtime_enabled', m.read_text(encoding='utf-8'))
        for eid, ev in loader.catalog().events.items():
            self.assertFalse(ev['trigger_review'].get('runtime_enabled'), eid)

    def test_duplicate_id_and_bad_reference(self):
        tmp = Path(tempfile.mkdtemp())
        shutil.copytree(loader.DATA, tmp / 'd')
        p = tmp / 'd' / 'stories' / 'cc' / 'CC01.json'
        ev = json.loads(p.read_text(encoding='utf-8'))
        ev['prerequisites'] = ['NOPE']
        (tmp / 'd' / 'stories' / 'cc' / 'CC01b.json').write_text(json.dumps(ev, ensure_ascii=False), encoding='utf-8')
        c = loader.Catalog(tmp / 'd', loader.EXT)
        codes = {i['code'] for i in c.issues if i['level'] == 'error'}
        self.assertIn('duplicate_event_id', codes)
        shutil.rmtree(tmp)

    def test_romance_guard_reported(self):
        codes = [(i['code'], i['where']) for i in loader.catalog().issues]
        self.assertIn(('romance_without_age_check', 'stories/vv/VV09.json'), codes)

    def test_display_names(self):
        c = loader.catalog()
        self.assertEqual(c.display_name('cici'), 'Cici')
        self.assertEqual(c.display_name('father'), '김정우')
        self.assertEqual(c.display_name('ply:fifa-158023'), 'Lionel Messi')
        self.assertEqual(c.display_name('hero', '김경헌'), '김경헌')
        self.assertEqual(c.characters['real_7']['db_player_id'], 'fifa-152729')


class CG(unittest.TestCase):
    def test_only_approved(self):
        c = loader.catalog()
        self.assertEqual(len(cg.event_cg(c, 'VV01')), 1)
        self.assertEqual(cg.event_cg(c, 'VV09'), [])           # file exists but not approved
        self.assertEqual(cg.event_cg(c, 'AR03'), [])           # hold
        self.assertTrue(cg.portrait(c, 'cici', 16)['silhouette'])
        self.assertFalse(cg.portrait(c, 'miyu', 20)['silhouette'])
        self.assertEqual(len(cg.approved_files(c)), 9)


class FeatureFlag(unittest.TestCase):
    def setUp(self):
        loader.reset(None)

    def test_normal_career_has_no_story(self):
        d = new()
        self.assertNotIn('story', d)
        st, txt, _ = wb.post('advance', '{}')
        self.assertEqual(st, 200)
        self.assertNotIn('story', wb._state)
        self.assertNotIn('story', json.loads(txt))

    def test_story_mode_only_at_its_club(self):
        st, txt, _ = wb.post('new', json.dumps(dict(NEW, club='club-09c58af5e0ed', story_mode='las_palmas')))
        self.assertEqual(st, 400)
        st, txt, _ = wb.post('new', json.dumps(dict(NEW, story_mode='nope')))
        self.assertEqual(st, 400)

    def test_story_start(self):
        d = new(story_mode='las_palmas')
        s = d['story']
        self.assertEqual((s['mode'], s['started'], s['v']), ('las_palmas', '2018-07-01', rt.STORY_VERSION))
        groups = {wb.WeeklyCareer(**d['career']).social_state().profile(i).get('group') for i in d['career']['social']['relationships']}
        self.assertFalse(groups & {'FAM', 'FRD'})                # disable_random_groups
        self.assertEqual(s['people']['father'], dict(intimacy=None, trust=None, respect=None, status='가족'))
        self.assertTrue(all(r['state'] == 'locked' for r in s['events'].values()))
        st, txt, _ = wb.post('story', json.dumps(dict(action='complete', event='F01')))
        self.assertEqual(st, 400)                                # disabled events never run

    def test_review_and_preview_do_not_change_save(self):
        new(story_mode='las_palmas')
        before = wb._text
        st, txt = wb.get('story/review')
        self.assertEqual(st, 200)
        r = json.loads(txt)
        self.assertEqual(len(r['mapping']) + len(r['unmapped']), 152)
        st, txt = wb.get('story/event/CC17?preview=1')
        self.assertEqual(st, 200)
        v = json.loads(txt)
        self.assertTrue(v['preview'])
        st, txt = wb.get('story/event/CC17')
        self.assertEqual(st, 400)                                # not eligible → no play
        self.assertEqual(before, wb._text)

    def test_migrate_keeps_old_and_fills_story(self):
        d = new(story_mode='las_palmas')
        st = d['story']
        for k in ('claims', 'incidents', 'route'):
            st.pop(k)
        st['v'] = 0
        rt.migrate(d)
        self.assertEqual(st['v'], rt.STORY_VERSION)
        self.assertEqual(st['claims'], {})


class Facts(unittest.TestCase):
    def test_unsupported_and_unknown_fail_closed(self):
        d = new(story_mode='las_palmas')
        c = WeeklyCareer(**d['career'])
        w = W.World(d, c, loader.catalog())
        self.assertIsNone(W.evaluate(dict(type='unsupported', note='x'), w).ok)
        self.assertIsNone(W.evaluate(dict(type='made_up'), w).ok)
        self.assertFalse(W.evaluate(dict(type='promoted', club_id=LP), w).ok)
        self.assertIsNone(W.evaluate(dict(type='person_age_at_least', person='werner', value=18), w).ok)   # no birth data
        self.assertTrue(W.evaluate(dict(type='story_started', date='2018-07'), w).ok)

    def test_quest_atomic_claim(self):
        d = new(story_mode='las_palmas')
        c = WeeklyCareer(**d['career'])
        cat = loader.catalog()
        st = d['story']
        st['events']['LP01b'] = dict(state='completed', at='2018-07-01')
        w = W.World(d, c, cat, st)
        orig = W.HANDLERS['appearance_count']
        W.HANDLERS['appearance_count'] = lambda cond, w: W.Result(True, '2018-07-01', 'test')
        try:
            tp = c.training_points
            p1 = quests.tick(cat, w, st, c)
            p2 = quests.tick(cat, w, st, c)
        finally:
            W.HANDLERS['appearance_count'] = orig
        self.assertEqual(p1, [('Q_LP01c', 100)])
        self.assertEqual(p2, [])
        self.assertEqual(c.training_points, tp + 100)


class Decisions(unittest.TestCase):
    """User decisions 2026-12-16 (story_ext/overrides.json)."""
    def setUp(self):
        loader.reset(None)

    def test_overrides(self):
        c = loader.catalog()
        fx = {f['fixed_id']: f for f in c.fixed}
        self.assertEqual((fx['LP03b']['hero']['dribbles'], fx['LP03b']['hero']['shots_on_target']), (4, 5))
        self.assertEqual(fx['copa_final']['event_id'], 'LP17')
        self.assertEqual(fx['copa_final']['title']['name'], '어린왕자')
        self.assertNotIn('은퇴', c.adapter['T01']['required_signals'][0]['requirement'])
        self.assertEqual(c.routes['barcelona']['first_offer']['conditions'][0]['type'], 'seasons_completed')
        self.assertTrue(c.runtime['routes']['barcelona']['enabled'])
        self.assertTrue(c.runtime['fixed_matches']['apply'])

    def test_story_players(self):
        ps = sr.players(loader.catalog())
        self.assertEqual(round(ps['story-david-miku']['ovr']), 83)
        for k in ('story-new-st', 'story-new-mf', 'story-new-df'):
            self.assertEqual(round(ps[k]['ovr']), 82)
        self.assertEqual(ps['story-david-miku']['name'], 'David Micu')

    def test_roster_join_and_retire(self):
        d = new(story_mode='las_palmas', attrs={k: 85 for k in sr.FIELDS})
        st = d['story']
        self.assertEqual(st['roster']['david_miku']['status'], 'active')
        self.assertTrue(any(r[0] == 'story-david-miku' for r in wb.cm.roster(LP)))
        c = WeeklyCareer(**d['career'])
        cat = loader.catalog()
        w = W.World(d, c, cat, st)
        w.promotions = lambda club: [(2017, '2018-05-30', True, 1)]      # promoted last season (test)
        sr.tick(cat, w, st)
        self.assertEqual({k for k, v in st['roster'].items() if v['status'] == 'active'}, {'david_miku', 'new_st', 'new_mf', 'new_df'})
        st['npc']['david_miku'] = {'retired': True}
        sr.tick(cat, W.World(d, c, cat, st), st)
        self.assertEqual(st['roster']['david_miku']['status'], 'coach')
        self.assertNotIn('story-david-miku', [r[0] for rows in sr.rows(cat, st).values() for r in rows])

    def test_story_people_and_no_choices(self):
        d = new(story_mode='las_palmas')
        v = json.loads(wb.get('state')[1])
        names = {p['character'] for p in v['story']['people']}
        self.assertEqual(names, {'father', 'david_miku'})            # family from the start, David as teammate
        self.assertFalse(v['story']['choices'])
        groups = {wb.WeeklyCareer(**d['career']).social_state().profile(i).get('group') for i in d['career']['social']['relationships']}
        self.assertNotIn('PLY:story-david-miku', d['career']['social']['relationships'])

    def test_title_needs_win(self):
        d = new(story_mode='las_palmas')
        st = d['story']
        cat = loader.catalog()
        fxid = '2019:ESPCUP:2020-04-18:club-69347063ef05:club-x:2'
        st['fixed']['copa_final'] = dict(fixture=fxid, date='2020-04-18', applied=True, tries=5)
        d['competitions']['seasons'].setdefault('E2019', {'cups': {}, 'fixtures': [], 'members': {}})['cups']['ESPCUP'] = dict(winner='club-x', teams=['club-x'])
        rt._titles(cat, W.World(d, WeeklyCareer(**d['career']), cat, st), st)
        self.assertEqual(st['fixed']['copa_final']['title_result'], 'failed:not_won')
        self.assertEqual(st.get('titles', []), [])
        st['fixed']['copa_final'].pop('title_result')
        d['competitions']['seasons']['E2019']['cups']['ESPCUP']['winner'] = LP
        rt._titles(cat, W.World(d, WeeklyCareer(**d['career']), cat, st), st)
        self.assertEqual([x['name'] for x in st['titles']], ['어린왕자'])


if __name__ == '__main__':
    unittest.main()
