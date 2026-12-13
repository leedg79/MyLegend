"""V35 injury validation report: python3 tests35/validate.py > report.md"""
import sys, os, math, random, time
from collections import Counter
sys.path[:0] = [os.path.dirname(os.path.abspath(__file__)), os.path.dirname(os.path.dirname(os.path.abspath(__file__)))]
import injury_engine as ie
import injury_sim as sim

N = 20000
acts = sim.activities()
print('# V35 부상 엔진 검증\n')
print(f'표준 시즌: 40주 × 구단 훈련 10회(400회), 그중 38주 토요일 90분 경기, 매일 휴식. 첫 부상만 집계(부상 뒤 결장으로 노출이 줄어드는 효과와 분리). 각 {N:,}시즌.\n')
print('## 1. 목표 4개\n')
print('| 조건 | 목표 | 함수값 | 정확 계산 | 몬테카를로 | 95% 신뢰구간 |')
print('|---|---|---|---|---|---|')
for i, (age, ab, tgt) in enumerate(((20, 50, 20), (20, 100, 5), (35, 50, 70), (35, 100, 30))):
    ps, _ = sim.path_probs(age, ab, ab, acts)
    k = sim.monte_carlo(ps, N, 1000 + i)
    lo, hi = sim.wilson(k, N)
    print(f'| {age}세 능력 {ab} | {tgt}% | {ie.season_p(age, ab, ab) * 100:.1f}% | {sim.exact(ps) * 100:.1f}% | {k / N * 100:.1f}% | {lo * 100:.1f}~{hi * 100:.1f}% |')

print('\n## 2. 단조성 (정확 계산, %)\n')
ages = (18, 20, 23, 26, 29, 32, 35, 38, 41)
abil = (0, 25, 50, 75, 100)
print('| 나이 \\ 능력 | ' + ' | '.join(map(str, abil)) + ' |')
print('|---' * (len(abil) + 1) + '|')
grid = {}
for a in ages:
    row = []
    for x in abil:
        grid[a, x] = sim.exact(sim.path_probs(a, x, x, acts)[0])
        row.append(f'{grid[a, x] * 100:.1f}')
    print(f'| {a} | ' + ' | '.join(row) + ' |')
mono_age = all(grid[ages[i], x] <= grid[ages[i + 1], x] + 1e-12 for i in range(len(ages) - 1) for x in abil)
mono_ab = all(grid[a, abil[j]] >= grid[a, abil[j + 1]] - 1e-12 for a in ages for j in range(len(abil) - 1))
print(f'\n나이가 많을수록 높아짐: {mono_age} · 능력이 높을수록 낮아짐: {mono_ab}')
print(f'경계: 18세 능력 0 {grid[18, 0] * 100:.1f}%, 41세 능력 0 {grid[41, 0] * 100:.1f}%, 41세 능력 100 {grid[41, 100] * 100:.1f}% (A 상한 1.6, H 상한 5로 폭주 방지)')

print('\n## 3. 관리 효과 (25세, 능력 60, 정확 계산)\n')
base = sim.exact(sim.path_probs(25, 60, 60, acts)[0])
rows = [('기준', base)]
rows.append(('매일 저녁 추가 훈련 5회/주', sim.exact(sim.path_probs(25, 60, 60, sim.activities(extras=1))[0])))
rows.append(('매일 저녁 추가 훈련 2회씩(10회/주)', sim.exact(sim.path_probs(25, 60, 60, sim.activities(extras=2))[0])))
rows.append(('구단 훈련 10회 중 1회를 예방 훈련', sim.exact(sim.path_probs(25, 60, 60, sim.activities(prevention_every=10))[0])))
rows.append(('예방 아이템 전설(10점)', sim.exact(sim.path_probs(25, 60, 60, acts, prevention=10)[0])))
rows.append(('예방 점수 상한(30점)', sim.exact(sim.path_probs(25, 60, 60, acts, prevention=30)[0])))
rows.append(('자기관리 스킬 5레벨', sim.exact(sim.path_probs(25, 60, 60, acts, discipline=5)[0])))
rows.append(('전담 의료진 A', sim.exact(sim.path_probs(25, 60, 60, acts, medical='A')[0])))
rows.append(('예방 30 + 자기관리 5 + 의료진 A', sim.exact(sim.path_probs(25, 60, 60, acts, prevention=30, discipline=5, medical='A')[0])))
print('| 조건 | 시즌 부상 확률 | 기준 대비 |\n|---|---|---|')
for name, p in rows:
    print(f'| {name} | {p * 100:.1f}% | {p / base:.2f}배 |')

print('\n## 4. 강도·부위·종류 분포 (부상 100,000건 추출)\n')
r = random.Random(7)
M = 100000
sev, part, typ, days = Counter(), Counter(), Counter(), Counter()
combo_ok = True
for i in range(M):
    kind = 'match' if r.random() < .8 else 'training'
    inj = ie.draw(r, kind, 10, {}, 25, 50)
    sev[inj['severity']] += 1; part[inj['part']] += 1; typ[inj['type']] += 1
    lo_, hi_ = ie.TYPE_RANGE[inj['type']]
    si = ie.SEVERITY.index(inj['severity'])
    if not lo_ <= si <= hi_ or inj['type'] not in ie.PART_TYPES[inj['part']]:
        combo_ok = False
    days[inj['severity']] += inj['days']
print('| 강도 | 설정 | 추출(경기 80%·훈련 20%, 피로 10) | 평균 결장일 |\n|---|---|---|---|')
for i, s in enumerate(ie.SEVERITY):
    print(f'| {ie.SEVERITY_KO[s]} | {ie.SEVERITY_P[i] * 100:.0f}% | {sev[s] / M * 100:.1f}% | {days[s] / max(1, sev[s]):.1f} |')
print(f'\n부상 1건당 평균 결장: {sum(days.values()) / M:.1f}일 · 부위·종류·강도 조합 위반: {"없음" if combo_ok else "있음"}')
print('\n부위 분포: ' + ', '.join(f'{ie.PART_KO[p]} {part[p] / M * 100:.1f}%' for p in ie.PARTS))
print('\n종류 분포: ' + ', '.join(f'{ie.TYPE_KO[t]} {typ[t] / M * 100:.1f}%' for t in ie.TYPES))

print('\n## 5. 부위 이력 가중치 적용 전후\n')
hist = dict(thigh=4, knee=2)
r1, r2 = random.Random(11), random.Random(11)
p_before = sim.exact(sim.path_probs(25, 60, 60, acts)[0])
p_after = p_before  # history never enters the occurrence probability (code path has no parts input)
pc1, pc2 = Counter(), Counter()
for _ in range(50000):
    pc1[ie.draw(r1, 'match', 10, {}, 25, 50)['part']] += 1
    pc2[ie.draw(r2, 'match', 10, hist, 25, 50)['part']] += 1
print(f'전체 발생률: 이력 없음 {p_before * 100:.2f}% / 허벅지 4회·무릎 2회 {p_after * 100:.2f}% (발생 확률 함수에 부위 이력 입력 없음)')
print('\n| 부위 | 이력 없음 | 허벅지 4회·무릎 2회 |\n|---|---|---|')
for p in ie.PARTS:
    print(f'| {ie.PART_KO[p]} | {pc1[p] / 500:.1f}% | {pc2[p] / 500:.1f}% |')

print('\n## 6. 고령 은퇴 권유\n')
for age in (34, 35, 36, 38, 40):
    print(f'- {age}세: 중상 {ie.retire_chance(age, "major") * 100:.0f}%, 심각 {ie.retire_chance(age, "severe") * 100:.0f}%')
