"""Agents for every player in the world (V36).

- 10 contractable agents from the social catalogue (AGT01-10) + 500 NPC agents that cannot be signed.
  Grades: S 5+1, A 30+3, B 200+4, C 265+2.
- Higher grade = more clients. Players are ranked by market value; the top band goes to S agents, then A, B, C.
- Every grade keeps one free slot for the hero: the contractable agents take one client fewer than their capacity.
- B/C agents mostly represent players of their own nationality; S/A agents are international.
- Each season the world is re-ranked. A player whose grade band did not change keeps his agent; a player who moved
  to another band gets a new agent of that grade (same nationality first). Only the differences are saved.
- The hero can sign an agent whose grade is at or below the hero's own band. An existing contract is kept
  when the hero's band changes (no forced change).
- Grade only changes the size of the agent's network and the success of introductions; it never touches NPC transfers.
Read-only queries do not change the save or any game RNG (all randomness here is seeded from fixed strings).
"""
from random import Random

GRADES = ('S', 'A', 'B', 'C')
COUNT = {'S': 5, 'A': 30, 'B': 200, 'C': 265}
CAP = {'S': 120, 'A': 80, 'B': 45, 'C': 31}
NETWORK = {'S': 40, 'A': 25, 'B': 15, 'C': 8}
INTRO = {'S': .75, 'A': .62, 'B': .50, 'C': .38}       # base success of an introduction through this agent
CATALOGUE_GRADE = {'Daniel Morgan': 'S', 'Miguel Pereira': 'A', 'Marco Bellini': 'A', 'Víctor Martínez': 'A',
                   'Katharina Braun': 'B', 'Antoine Perret': 'B', 'Robin Bakker': 'B', '박현우': 'B',
                   'David Fraser': 'C', '다나카 켄': 'C'}
CATALOGUE_GRADE_BY_ID = dict(zip((f'AGT{i:02d}' for i in range(1,11)), ('S','A','A','B','B','A','B','B','C','C')))
NATION_KO = {'England': '잉글랜드', 'Spain': '스페인', 'France': '프랑스', 'Italy': '이탈리아', 'Germany': '독일',
             'Netherlands': '네덜란드', 'Portugal': '포르투갈', 'Turkey': '튀르키예', 'Korea Republic': '대한민국',
             'Scotland': '스코틀랜드', 'Brazil': '브라질', 'Argentina': '아르헨티나', 'Belgium': '벨기에', 'Japan': '일본'}
CODE_NATION = {'EN': 'England', 'ES': 'Spain', 'FR': 'France', 'IT': 'Italy', 'DE': 'Germany', 'NL': 'Netherlands',
               'PT': 'Portugal', 'TR': 'Turkey', 'KR': 'Korea Republic', 'JP': 'Japan', 'SC': 'Scotland', 'BR': 'Brazil'}

NAMES = {
    'England': (['James', 'Oliver', 'Harry', 'George', 'Thomas', 'William', 'Jack', 'Daniel', 'Matthew', 'Samuel', 'Ben', 'Luke', 'Adam', 'Ryan', 'Paul', 'Mark', 'Chris', 'Simon', 'Andrew', 'Richard'],
                ['Smith', 'Taylor', 'Brown', 'Wilson', 'Evans', 'Walker', 'Wright', 'Hughes', 'Green', 'Hall', 'Wood', 'Clarke', 'Turner', 'Hill', 'Cooper', 'Ward', 'Parker', 'Bennett', 'Shaw', 'Mills']),
    'Scotland': (['Callum', 'Fraser', 'Euan', 'Craig', 'Ross', 'Stuart', 'Gavin', 'Ewan', 'Scott', 'Graeme'],
                 ['MacDonald', 'Campbell', 'Stewart', 'Robertson', 'Murray', 'Reid', 'Ferguson', 'Grant', 'Kerr', 'Hamilton']),
    'Spain': (['Javier', 'Carlos', 'Alejandro', 'Pablo', 'Sergio', 'Diego', 'Raúl', 'Iván', 'Jorge', 'Álvaro', 'Rubén', 'Óscar', 'Manuel', 'Fernando', 'Luis', 'Adrián', 'David', 'Miguel', 'Hugo', 'Andrés'],
              ['García', 'Fernández', 'López', 'Sánchez', 'Romero', 'Navarro', 'Torres', 'Ruiz', 'Moreno', 'Jiménez', 'Herrera', 'Castro', 'Ortega', 'Delgado', 'Molina', 'Vidal', 'Serrano', 'Blanco', 'Domínguez', 'Gil']),
    'France': (['Julien', 'Nicolas', 'Thomas', 'Mathieu', 'Hugo', 'Romain', 'Florian', 'Maxime', 'Pierre', 'Olivier', 'Laurent', 'Sébastien', 'Benoît', 'Alexandre', 'Yann', 'Cédric', 'Damien', 'Fabien', 'Jérôme', 'Lucas'],
               ['Martin', 'Bernard', 'Dubois', 'Laurent', 'Lefèvre', 'Moreau', 'Girard', 'Roux', 'Fournier', 'Mercier', 'Blanc', 'Garnier', 'Faure', 'Rousseau', 'Chevalier', 'Lambert', 'Bonnet', 'Fontaine', 'Gauthier', 'Perrin']),
    'Italy': (['Luca', 'Alessandro', 'Matteo', 'Giovanni', 'Francesco', 'Andrea', 'Stefano', 'Davide', 'Roberto', 'Paolo', 'Simone', 'Federico', 'Giorgio', 'Lorenzo', 'Riccardo', 'Fabio', 'Massimo', 'Claudio', 'Enrico', 'Pietro'],
              ['Rossi', 'Russo', 'Ferrari', 'Esposito', 'Romano', 'Colombo', 'Ricci', 'Marino', 'Greco', 'Conti', 'De Luca', 'Mancini', 'Costa', 'Giordano', 'Rizzo', 'Lombardi', 'Moretti', 'Barbieri', 'Fontana', 'Galli']),
    'Germany': (['Lukas', 'Jonas', 'Maximilian', 'Felix', 'Tobias', 'Florian', 'Stefan', 'Michael', 'Sebastian', 'Markus', 'Jan', 'Niklas', 'Matthias', 'Philipp', 'Thomas', 'Dominik', 'Christian', 'Andreas', 'Moritz', 'Kai'],
                ['Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner', 'Becker', 'Hoffmann', 'Schulz', 'Koch', 'Richter', 'Klein', 'Wolf', 'Neumann', 'Schwarz', 'Zimmermann', 'Krüger', 'Hartmann', 'Lange']),
    'Netherlands': (['Daan', 'Bram', 'Sem', 'Thijs', 'Jeroen', 'Ruud', 'Wouter', 'Stijn', 'Joost', 'Bas', 'Niels', 'Pieter', 'Martijn', 'Sander', 'Koen'],
                    ['de Jong', 'Jansen', 'de Vries', 'van Dijk', 'Visser', 'Smit', 'Mulder', 'de Boer', 'Bos', 'Vos', 'Peters', 'Hendriks', 'van Leeuwen', 'Dekker', 'Brouwer']),
    'Portugal': (['João', 'Rui', 'Tiago', 'Nuno', 'Pedro', 'Bruno', 'Ricardo', 'Hugo', 'Diogo', 'Fábio', 'André', 'Sérgio', 'Paulo', 'Vítor', 'Filipe'],
                 ['Silva', 'Santos', 'Ferreira', 'Oliveira', 'Costa', 'Rodrigues', 'Martins', 'Sousa', 'Fernandes', 'Gonçalves', 'Gomes', 'Lopes', 'Marques', 'Almeida', 'Ribeiro']),
    'Brazil': (['Rafael', 'Thiago', 'Gustavo', 'Felipe', 'Rodrigo', 'Marcelo', 'Leandro', 'Eduardo', 'Caio', 'Renato'],
               ['Souza', 'Lima', 'Carvalho', 'Pereira', 'Barbosa', 'Rocha', 'Dias', 'Teixeira', 'Moura', 'Cardoso']),
    'Turkey': (['Mehmet', 'Mustafa', 'Ahmet', 'Emre', 'Burak', 'Can', 'Murat', 'Hakan', 'Serkan', 'Oğuz', 'Kerem', 'Volkan', 'Cem', 'Onur', 'Selim'],
               ['Yılmaz', 'Kaya', 'Demir', 'Şahin', 'Çelik', 'Yıldız', 'Aydın', 'Öztürk', 'Arslan', 'Doğan', 'Koç', 'Kurt', 'Özdemir', 'Polat', 'Aksoy']),
    'Korea Republic': (['민준', '서준', '도윤', '현우', '지훈', '성민', '준호', '재원', '태현', '승현', '동현', '영수', '진우', '상훈', '경민'],
                       ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권']),
}
SUFFIX = ['Sports Management', 'Football Agency', 'Sports Group', 'Athletes', 'Partners', 'Talent', 'Sports & Media', 'Football Consulting']
KO_SUFFIX = ['스포츠', '스포츠 매니지먼트', '풋볼 에이전시', '스포츠 그룹']
BIG_AGENCIES = ['Atlas Global Sports', 'Meridian Football Group', 'Northstar Sports Management', 'Crown Athletes International',
                'Vanguard Football Partners', 'Pinnacle Sports Group', 'Sterling Football Agency', 'Horizon Athletes Group']

_cache = {}


def _person_name(nation, rng, used):
    first, last = NAMES.get(nation) or NAMES['England']
    for _ in range(200):
        f, l = rng.choice(first), rng.choice(last)
        name = f'{l}{f}' if nation == 'Korea Republic' else f'{f} {l}'
        if name not in used:
            used.add(name)
            return name, l
    name = f'{f} {l} {len(used)}'
    used.add(name)
    return name, l


def _agency(nation, last, grade, rng):
    if grade in ('S', 'A'):
        return rng.choice(BIG_AGENCIES)
    if nation == 'Korea Republic':
        return f'{rng.choice(["한빛", "새봄", "다온", "푸른", "제일", "하나", "엘리트", "골든"])} {rng.choice(KO_SUFFIX)}'
    return f'{last} {rng.choice(SUFFIX)}'


def _build(world, initial_ids=None):
    """Static agent list and base assignment for the untouched world (cached)."""
    from social import catalogue
    from collections import Counter
    rng = Random('agents-v36')
    used = set()
    nations = Counter(p.nation for p in world.players.values() if initial_ids is None or p.id in initial_ids)
    big = [n for n, _ in nations.most_common() if n in NAMES]
    weights = [nations[n] for n in big]
    agents = {}
    for ident, p in sorted(catalogue().items()):
        if p['group'] != 'AGT':
            continue
        g = CATALOGUE_GRADE_BY_ID.get(ident, 'C')
        nat = CODE_NATION.get(p.get('country'), 'England')
        used.add(p['name'])
        agents[ident] = dict(id=ident, name=p['name'], grade=g, nation=nat, specialty=p['job'], contractable=True,
                             agency=_agency(nat, p['name'].split()[-1], g, Random(f'agency:{ident}')),
                             age=None, cap=CAP[g] - 1)
    n = 0
    for g in GRADES:
        for _ in range(COUNT[g]):
            n += 1
            ident = f'NAG{n:03d}'
            # S/A: international mix; B/C: weighted by player nationality
            nat = rng.choice(big[:9]) if g in ('S', 'A') else rng.choices(big, weights)[0]
            name, last = _person_name(nat, rng, used)
            agents[ident] = dict(id=ident, name=name, grade=g, nation=nat, contractable=False,
                                 agency=_agency(nat, last, g, rng), age=rng.randint(32, 68),
                                 specialty=rng.choice(['국제 이적', '계약 협상', '유망주 육성', '광고·스폰서', '중소구단 이적', '국내 이적', '장기계약']),
                                 cap=CAP[g])
    for a in agents.values():
        a['sex'] = 'M' if Random(f'sex:{a["id"]}').random() < .85 else 'F'
    # networks: other agents this agent knows (same nationality first)
    ids = sorted(agents)
    for ident in ids:
        a = agents[ident]
        r = Random(f'net:{ident}')
        same = [x for x in ids if x != ident and agents[x]['nation'] == a['nation']]
        other = [x for x in ids if x != ident and agents[x]['nation'] != a['nation']]
        k = NETWORK[a['grade']]
        pick = r.sample(same, min(len(same), k // 2))
        pick += r.sample(other, k - len(pick))
        a['network'] = sorted(pick)
    return agents


def _bands():
    out, start = {}, 0
    for g in GRADES:
        size = sum(1 for _ in range(COUNT[g])) * CAP[g] + (sum(1 for v in CATALOGUE_GRADE.values() if v == g)) * (CAP[g] - 1)
        out[g] = (start, start + size)
        start += size
    return out


def band_of(rank):
    for g, (lo, hi) in _bands().items():
        if rank < hi:
            return g
    return 'C'


def _assign(agents, players, keep=None):
    """players: list of (pid, nation) sorted by value. keep: {pid: agent} kept when the grade did not change."""
    load = {a: 0 for a in agents}
    out = {}
    keep = keep or {}
    todo = []
    for rank, (pid, nation) in enumerate(players):
        g = band_of(rank)
        k = keep.get(pid)
        if k in agents and agents[k]['grade'] == g and load[k] < agents[k]['cap']:
            out[pid] = k
            load[k] += 1
        else:
            todo.append((pid, nation, g))
    free = {g: [a for a in sorted(agents) if agents[a]['grade'] == g and load[a] < agents[a]['cap']] for g in GRADES}
    for pid, nation, g in todo:
        r = Random(f'assign:{pid}:{g}')
        gi = GRADES.index(g)
        while gi < len(GRADES) - 1 and not free[GRADES[gi]]:
            gi += 1                         # band overflow: next grade down
        pool = free[GRADES[gi]] or sorted(agents)
        prefer = .25 if g in ('S', 'A') else .85
        same = [a for a in pool if agents[a]['nation'] == nation]
        cands = same if same and r.random() < prefer else pool
        a = min(cands, key=lambda x: (load[x] / agents[x]['cap'], r.random()))
        out[pid] = a
        load[a] += 1
        if load[a] >= agents[a]['cap'] and a in free[agents[a]['grade']]:
            free[agents[a]['grade']].remove(a)
    return out


def _ranked(world):
    return [(p.id, p.nation) for p in sorted(world.players.values(), key=lambda p: (-p.value, p.id))]


def base():
    """Agents and the base assignment for the untouched 2018 world (built once per session)."""
    if 'agents' not in _cache:
        import npc_market
        # reuse whatever world npc_market already holds; its snapshot keeps the untouched 2018 values
        w = npc_market._cache['world'] or npc_market.world()
        snap, vi = npc_market._cache['base'], npc_market.DYNAMIC.index('value')
        ranked = [(p.id, p.nation) for p in sorted(w.players.values(), key=lambda p: (-snap[p.id][vi], p.id))
                  if snap[p.id][npc_market.DYNAMIC.index('club')] is not None]
        agents = _build(w, {pid for pid, _ in ranked})
        _cache.update(agents=agents, base=_assign(agents, ranked), nation=dict(ranked))
    return _cache['agents'], _cache['base']


def state(d):
    return d.setdefault('agents_world', dict(season=None, moved={}))


def assignment(d):
    agents, b = base()
    st = state(d)
    if not st['moved']:
        return b
    out = dict(b)
    out.update(st['moved'])
    return out


def rerank(d, season):
    """Season start: re-rank by current value. Same grade keeps the agent, a changed grade gets a new one."""
    import npc_market
    st = state(d)
    if st['season'] == season:
        return 0
    w = npc_market.world(state_seed(d), d)
    agents, b = base()
    cur = assignment(d)
    new = _assign(agents, _ranked(w), keep=cur)
    st['moved'] = {pid: a for pid, a in new.items() if b.get(pid) != a}
    changed = sum(1 for pid, a in new.items() if cur.get(pid) != a)
    st['season'] = season
    return changed


def state_seed(d):
    return (d.get('npc_market') or {}).get('seed', 44)


def agent_of(d, pid):
    agents, _ = base()
    a = assignment(d).get(pid)
    return agents.get(a) if a else None


def clients(d, agent_id):
    return [pid for pid, a in assignment(d).items() if a == agent_id]


def info(ident):
    agents, _ = base()
    return agents.get(ident)


def grade_of(d, ident):
    if ident.startswith('AGT'):            # contractable agents: no need to build the world
        from social import catalogue
        p = catalogue().get(ident)
        return CATALOGUE_GRADE_BY_ID.get(ident, 'C') if p else None
    a = info(ident)
    return a['grade'] if a else None


# ---------------------------------------------------------------- hero
def _values(d):
    """Current NPC values, highest first, without rebuilding the save's world."""
    import npc_market
    base()
    st = npc_market.state(d)
    key = (st['rev'], len(st['players']))
    if _cache.get('vkey') != key:
        snap, vi = npc_market._cache['base'], npc_market.DYNAMIC.index('value')
        vals = {pid: t[vi] for pid, t in snap.items()}
        for pid, cur in st['players'].items():
            if pid in vals:
                vals[pid] = cur[vi]
        _cache.update(vkey=key, values=sorted(vals.values(), reverse=True), vmap=vals)
    return _cache['values']


def player_rank(d, pid):
    vals = _values(d)
    v = _cache['vmap'].get(pid, 0)
    return sum(1 for x in vals if x > v)


def hero_rank(d, c):
    import career_market as cm
    from bisect import bisect_left
    m = cm.market_state(d, c)
    v = cm.hero_value(d, c, cm.scouting_for(m, c, c.social_club_id)[0])
    neg = [-x for x in _values(d)]
    return bisect_left(neg, -v), v


def hero_band(d, c):
    rank, _ = hero_rank(d, c)
    return band_of(rank)


def can_sign(d, c, ident):
    a = info(ident)
    if not a or not a['contractable']:
        return False
    return GRADES.index(a['grade']) >= GRADES.index(hero_band(d, c))


def public_agent(d, c, ident):
    a = info(ident)
    if not a:
        return None
    return dict(id=a['id'], name=a['name'], grade=a['grade'], nation=NATION_KO.get(a['nation'], a['nation']), agency=a['agency'],
                specialty=a['specialty'], contractable=a['contractable'], clients=len(clients(d, ident)),
                network=len(a['network']), intro=INTRO[a['grade']])
