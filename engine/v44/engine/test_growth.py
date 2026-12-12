import unittest
from career import Career
from growth import threshold, apply_awards
class GrowthTest(unittest.TestCase):
    def test_automatic(self):
        c=Career();c.axp['touch']=threshold(60)-1;c.train('touch');self.assertEqual(c.attributes['touch'],61)
    def test_boost(self):
        a=Career(training_points=2);b=Career(training_points=2);a.train('kick');b.train('kick',boost=True);self.assertEqual(b.axp['kick'],a.axp['kick']*1.5);self.assertEqual(a.training_points,2);self.assertEqual(b.training_points,1)
    def test_cap(self):
        c=Career();c.attributes['kick']=99;apply_awards(c.attributes,c.axp,{'kick':10000});self.assertEqual(c.attributes['kick'],100);self.assertEqual(c.axp['kick'],0)
    def test_match(self):
        c=Career();r,_=c.play(1,seed=701);self.assertEqual(c.played,1);self.assertEqual(c.training_points,1);self.assertGreater(sum(r['axp_earned'].values()),0);self.assertEqual(len(c.history),1)
    def test_invalid(self):
        c=Career(training_points=1)
        with self.assertRaises(ValueError):c.training({'kick':-1},boost=True)
        self.assertEqual(c.training_points,1)
