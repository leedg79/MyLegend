"""Retain exactly the preview sides needed by next_match; preserve all results."""
from collections import defaultdict, deque

def compact_previews(d):
    fixtures = [f for s in (d.get('competitions') or {}).get('seasons', {}).values() for f in s.get('fixtures', []) if f.get('score') is not None]
    recent = defaultdict(lambda: deque(maxlen=5))
    for f in sorted(fixtures, key=lambda f: f['date']):
        for club in (f['home'], f['away']):
            recent[(f.get('tier'), club)].append(id(f))
    keep = {k: set(v) for k,v in recent.items()}
    for f in fixtures:
        p = f.get('preview')
        if isinstance(p, dict):
            for club in list(p):
                if id(f) not in keep.get((f.get('tier'), club), ()):
                    del p[club]
            if not p: f.pop('preview', None)


def encode_world(value):
    """Keep temporary JSON encoder buffers small for large leagues in WASM."""
    import json
    from itertools import islice

    def dump(obj):
        return json.dumps(obj, ensure_ascii=False, separators=(',', ':'), allow_nan=False)

    def encode(obj, depth):
        if isinstance(obj, list) and len(obj) > 128:
            return '[' + ','.join(dump(obj[i:i+128])[1:-1] for i in range(0,len(obj),128)) + ']'
        if isinstance(obj, dict):
            if len(obj) > 128:
                pairs = iter(obj.items())
                return '{' + ','.join(dump(dict(islice(pairs,128)))[1:-1] for _ in range(0,len(obj),128)) + '}'
            if depth > 0:
                return '{' + ','.join(dump(str(k)) + ':' + encode(v,depth-1) for k,v in obj.items()) + '}'
        return dump(obj)
    return encode(value, 4)
