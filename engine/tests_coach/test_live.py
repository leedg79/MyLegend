import unittest
from match_session import Session, InteractiveCoach, LiveChoices
from match_intervention import ChoiceRequired
from engine import simulate

class LiveTest(unittest.TestCase):
    def run_match(self, mode):
        answers=[]; kinds=[]
        for _ in range(1000):
            s=Session(mode,answers)
            try:
                c=InteractiveCoach(['shoot','dribble'],s,'fixture','Opponent')
                result=simulate(seed=42,mode='choice',chooser=LiveChoices(s,'fixture',c),coach=c)
                s.ask('result','fixture',dict(report=c.report(result[1][0][9].stats)))
                self.assertEqual(s.index,len(answers));return result,kinds
            except ChoiceRequired as e:
                p=e.scene;kinds.append(p['kind']);answers.append(dict(key=p['key'],choice=0))
        self.fail('did not finish')
    def test_auto(self):
        r,k=self.run_match('auto');self.assertEqual(k,['briefing','halftime','result']);self.assertEqual(r[0],simulate(seed=42)[0])
    def test_normal(self):
        r,k=self.run_match('normal');self.assertGreater(k.count('choice'),0);self.assertLessEqual(k.count('choice'),10);self.assertEqual(k[0],'briefing');self.assertEqual(k[-1],'result');self.assertEqual(k.count('halftime'),1)
    def test_invalid(self):
        s=Session('normal',[dict(key='wrong',choice=0)])
        with self.assertRaises(ValueError):s.ask('briefing','fixture',{})
