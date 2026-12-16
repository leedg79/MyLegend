"""Deterministic choice replay; no save mutation while collecting scenes."""
from copy import deepcopy

LIMITS = {'auto': 0, 'highlights': 5, 'normal': 10, 'detailed': 20, 'all': None}

class ChoiceRequired(Exception):
    def __init__(self, scene):
        self.scene = scene

class Intervention:
    def __init__(self, mode='normal', choices=(), big_match=False):
        self.limit = LIMITS[mode]
        self.choices = tuple(choices)
        self.big_match = big_match
        self.scenes = []

    def __call__(self, scene):
        if self.limit == 0 or (self.limit is not None and len(self.scenes) >= self.limit):
            return None
        minute = scene['minute']
        zone = scene['zone']
        actions = {o['action'] for o in scene['options']}
        close = minute >= 75 and abs(scene['score'][0]-scene['score'][1]) <= 1
        if self.limit is not None:
            if zone < 2 and not (close or self.big_match): return None
            if not actions.intersection(('shot','cross','dribble')): return None
            if self.scenes and minute-self.scenes[-1]['minute'] < 90/self.limit: return None
        i = len(self.scenes)
        self.scenes.append(deepcopy(scene))
        if i >= len(self.choices): raise ChoiceRequired(dict(scene, index=i))
        return self.choices[i]


def replay(simulate, mode='normal', choices=(), **kwargs):
    controller = Intervention(mode, choices, kwargs.get('big_match', False))
    trace = []
    try:
        result = simulate(mode='choice', chooser=controller, trace=trace, **kwargs)
    except ChoiceRequired as e:
        return {'pending': e.scene, 'choices': list(choices)}
    if len(choices) != len(controller.scenes): raise ValueError('unused choices')
    return {'result': result, 'trace': trace, 'scenes': controller.scenes}
