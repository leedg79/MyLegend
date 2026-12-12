import unittest
from datetime import date
from calendar33 import ExtendedWorld, slots

class Calendar33Tests(unittest.TestCase):
    def test_tournament(self):
        w=ExtendedWorld();w.tournament(2022,'WORLD',[f'NT-{i}' for i in range(32)],date(2022,6,1),date(2022,7,15))
        self.assertEqual(len(w.rows),63)
        self.assertEqual(w.validate()['team_gap_violations'],0)
    def test_callup_exclusion(self):
        w=ExtendedWorld();d=slots(date(2022,6,1),date(2022,6,5))[0]
        for i in range(32):w.match(2022,'CLUB',d,f'C-{i:02}A',f'C-{i:02}B')
        w.match(2022,'A',d,'NT-0','NT-1');r=w.player_check()
        self.assertGreater(r['excluded_player_fixture_slots'],0)
        self.assertEqual(r['player_gap_violations'],0)
        self.assertEqual(r['club_selection_shortages'],0)
