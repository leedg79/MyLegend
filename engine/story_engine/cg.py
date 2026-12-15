"""CG and portrait resolution (cg/resource_policy.json).

Only approved, available entries are returned. Unapproved candidates are never shown. A missing CG means the
scene continues without an image; a missing portrait means the default silhouette. Images live in the story
asset pack on the device (assets/cg/..., assets/portraits/...), not in the public repository.
"""


def _ok(x):
    return x.get('approved') is True and x.get('available') is True and bool(x.get('files'))


def _path(f):
    return f if f.startswith('assets/') else 'assets/cg/' + f


def event_cg(cat, eid):
    """Event-level mapping only (policy: do not infer scene_id)."""
    out = []
    for x in cat.cg_manifest:
        if x.get('event_id') == eid and _ok(x):
            out.append(dict(cg_id=x['cg_id'], files=[_path(f) for f in x['files']], aspect=x.get('aspect'), scene_id=x.get('scene_id')))
    return out


def portrait(cat, person, age=None):
    best = None
    for x in cat.portraits:
        if x.get('character') != person or not _ok(x):
            continue
        lo, hi = x.get('age_from'), x.get('age_to')
        if age is not None and ((lo is not None and age < lo) or (hi is not None and age > hi)):
            continue
        best = x
    if best:
        return dict(portrait_id=best['portrait_id'], file=best['files'][0], silhouette=False)
    return dict(portrait_id=None, file=None, silhouette=True)


def approved_files(cat):
    files = set()
    for x in list(cat.cg_manifest) + list(cat.portraits):
        if _ok(x):
            files.update(_path(f) for f in x['files'])
    return sorted(files)


def report(cat):
    import collections
    cg = collections.Counter('표시' if _ok(x) else ('파일 있음·미승인' if x.get('files') else '계획') for x in cat.cg_manifest)
    pt = collections.Counter('표시' if _ok(x) else '미승인/없음' for x in cat.portraits)
    cand = collections.Counter('승인' if x.get('approved') is True else '후보(표시 안 함)' for x in cat.portrait_candidates)
    return dict(cg=dict(cg), portraits=dict(pt), candidates=dict(cand), files=approved_files(cat))
