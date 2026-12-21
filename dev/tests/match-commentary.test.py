"""Run with the extracted DEV engine and v44/engine on PYTHONPATH."""
from engine import simulate
from match_session import Session, InteractiveCoach, LiveChoices
from match_intervention import ChoiceRequired

for seed in range(1, 11):
    plain, pp = simulate(seed=seed, hero=None)
    feed = {}
    observed, op = simulate(seed=seed, hero=None, commentary=feed)
    assert plain == observed
    assert [[p.stats for p in t] for t in pp] == [[p.stats for p in t] for t in op]
    events = feed['live_events']
    assert sum(e['action'] == 'shot' for e in events) == sum(t['shots'] for t in observed)
    assert sum(e['outcome'] == 'goal' for e in events) == sum(t['goals'] for t in observed)
    assert [e['minute'] for e in events] == sorted(e['minute'] for e in events)

for mode in ('normal', 'auto', 'highlights', 'detailed', 'all'):
    answers, previous = [], []
    for _ in range(150):
        session = Session(mode, answers)
        try:
            coach = InteractiveCoach(['shoot'], session, 'fixture', 'opponent')
            totals, _ = simulate(seed=2, coach=coach, mode='choice',
                                 chooser=LiveChoices(session, 'fixture', coach))
            events = coach.live_stats['live_events']
            assert events[:len(previous)] == previous
            break
        except ChoiceRequired as exc:
            p = exc.scene
            events = p.get('live_events', [])
            assert events[:len(previous)] == previous
            previous = events
            answers.append(dict(key=p['key'], choice=0))
    else:
        raise AssertionError('match failed to finish')
    assert any(e['manual'] for e in events) == (mode != 'auto')
    assert sum(e['outcome'] == 'goal' for e in events) == sum(t['goals'] for t in totals)
print('PASS: actual shots/goals, no simulation change, deterministic replay in all five modes')
