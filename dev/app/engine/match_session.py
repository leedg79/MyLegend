"""Transient weekly match interaction. Replay from the committed week; never save partial matches."""
from contextvars import ContextVar
from match_intervention import Intervention, ChoiceRequired, LIMITS
from coach_match import Coach

current = ContextVar('match_session', default=None)
watch = ContextVar('match_watch', default=None)
watch_fixture = ContextVar('match_watch_fixture', default=False)

class Session:
    def __init__(self, mode, answers):
        if mode not in LIMITS: raise ValueError('invalid match mode')
        self.initial_mode, self.mode, self.answers, self.index = mode, mode, answers, 0
        self.last_checkpoint = 0.0
        self.mode_changed_at, self.mode_revision = 0.0, 0
        self.last_answer = {}
    def ask(self, kind, fixture, payload, count=1):
        if kind == 'briefing':
            self.mode = self.initial_mode
            self.last_checkpoint = 0.0
            self.mode_changed_at, self.mode_revision = 0.0, 0
        i = self.index
        key = f'{fixture}:{kind}:{i}'
        if i >= len(self.answers):
            raise ChoiceRequired(dict(payload, kind=kind, key=key, count=count, match_mode=self.mode))
        answer = self.answers[i]
        choice = answer.get('choice')
        valid = type(choice) is int and (0 <= choice < count or (kind == 'choice' and choice == -1))
        next_mode = answer.get('next_mode', self.mode)
        if answer.get('key') != key or not valid or next_mode not in LIMITS:
            raise ValueError('invalid match response')
        self.index += 1
        self.last_answer = answer
        self.last_checkpoint = float(payload.get('minute', self.last_checkpoint))
        if next_mode != self.mode:
            self.mode_changed_at = self.last_checkpoint
            self.mode_revision += 1
            self.mode = next_mode
        return choice

class InteractiveCoach(Coach):
    def __init__(self, instructions, session, fixture, opponent, lineup=None, formation=None, fixture_info=None):
        super().__init__(instructions)
        self.session, self.fixture, self.opponent = session, fixture, opponent
        self.lineup, self.formation = lineup or [], formation
        session.ask('briefing', fixture, dict(instructions=self.initial, opponent=opponent, lineup=self.lineup, formation=formation, minute=0, score=[0,0], **(fixture_info or {})))
    def broadcast(self, minute, score, stats, energy, snapshot, zone, lane):
        # Periodic replay boundaries also exist in automatic mode and while the hero
        # has no possession. No RNG use and no changes to the simulated actions.
        if minute - self.session.last_checkpoint < 10:
            return
        self.session.ask('broadcast', self.fixture, dict(
            minute=minute, score=list(score), stats=dict(stats), energy=energy, zone=zone, lane=lane,
            opponent=self.opponent, lineup=self.lineup, formation=self.formation,
            **snapshot))

    def half(self, score, stats=None):
        if self.second is not None: return
        super().half(score)
        self.session.ask('halftime', self.fixture, dict(instructions=self.second, score=list(score), opponent=self.opponent, lineup=self.lineup, formation=self.formation, minute=45, stats=stats or {}, **getattr(self, "live_stats", {})))

class LiveChoices(Intervention):
    def __init__(self, session, fixture, coach, big_match=False):
        super().__init__(session.mode, (), big_match)
        self.session, self.fixture, self.coach = session, fixture, coach
        self.active_mode = session.mode
        self.mode_revision = session.mode_revision
        self.segment_start = session.mode_changed_at

    def __call__(self, scene):
        if self.mode_revision != self.session.mode_revision:
            self.mode_revision = self.session.mode_revision
            self.active_mode = self.session.mode
            self.limit = LIMITS[self.active_mode]
            self.scenes = []
            self.segment_start = self.session.mode_changed_at
        # Recompute a proportional budget for the remaining match on mode changes.
        if self.limit == 0:
            return None
        if self.limit is not None:
            from math import ceil
            if len(self.scenes) >= ceil(self.limit * max(0, 90-self.segment_start)/90):
                return None
        if not self.eligible(scene):
            return None
        choice = self.session.ask('choice', self.fixture, dict(
            scene, instructions=self.coach.second or self.coach.initial,
            opponent=self.coach.opponent, lineup=self.coach.lineup,
            formation=self.coach.formation), len(scene['options']))
        if choice == -1:
            return None
        self.scenes.append({'minute': scene['minute']})
        return choice
