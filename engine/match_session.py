"""Transient weekly match interaction. Replay from the committed week; never save partial matches."""
from contextvars import ContextVar
from match_intervention import Intervention, ChoiceRequired, LIMITS
from coach_match import Coach

current = ContextVar('match_session', default=None)

class Session:
    def __init__(self, mode, answers):
        if mode not in LIMITS: raise ValueError('invalid match mode')
        self.mode, self.answers, self.index = mode, answers, 0
    def ask(self, kind, fixture, payload, count=1):
        i = self.index
        key = f'{fixture}:{kind}:{i}'
        if i >= len(self.answers):
            raise ChoiceRequired(dict(payload, kind=kind, key=key, count=count))
        answer = self.answers[i]
        if answer.get('key') != key or type(answer.get('choice')) is not int or not 0 <= answer['choice'] < count:
            raise ValueError('invalid match response')
        self.index += 1
        return answer['choice']

class InteractiveCoach(Coach):
    def __init__(self, instructions, session, fixture, opponent, lineup=None, formation=None):
        super().__init__(instructions)
        self.session, self.fixture, self.opponent = session, fixture, opponent
        self.lineup, self.formation = lineup or [], formation
        session.ask('briefing', fixture, dict(instructions=self.initial, opponent=opponent, lineup=self.lineup, formation=formation, minute=0, score=[0,0]))
    def half(self, score, stats=None):
        if self.second is not None: return
        super().half(score)
        self.session.ask('halftime', self.fixture, dict(instructions=self.second, score=list(score), opponent=self.opponent, lineup=self.lineup, formation=self.formation, minute=45, stats=stats or {}))

class LiveChoices(Intervention):
    def __init__(self, session, fixture, coach, big_match=False):
        super().__init__(session.mode, (), big_match)
        self.session, self.fixture, self.coach = session, fixture, coach
    def __call__(self, scene):
        # Parent handles eligibility and per-match limits; replace its pending response.
        try: return super().__call__(scene)
        except ChoiceRequired:
            return self.session.ask('choice', self.fixture, dict(scene, instructions=self.coach.second or self.coach.initial, opponent=self.coach.opponent, lineup=self.coach.lineup, formation=self.coach.formation), len(scene['options']))
