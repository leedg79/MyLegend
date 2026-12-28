// 포지션별 롤 정의. 사람이 읽는 값은 -5..+5 정수(0 = 그 포지션 기본), 엔진에는 /5 로 바꿔 -1..+1 가산(traits)으로 들어간다.
//   zone: 왼쪽(또는 중앙) 기준. lane = 세로 위치별 중심 레인 [내 진영, 중원, 상대 진영 중간, 박스 근처] (1=왼쪽 터치라인 … 10=오른쪽, 5·6 = 중앙),
//         tol = 좌우 허용 폭(레인), x = 내 골대에서 뛰는 세로 범위(m, 0=우리 골라인 · 52=하프라인 · 105=상대 골라인), 오른쪽은 좌우만 뒤집는다.
//   key: AI 감독용 핵심 능력 3개, plan: 상대 진영 돌파 뒤 계획(cross | shot | free | none).
// 전부 이 파일에서만 정의·변환하고, 범위를 벗어나면 로드할 때 오류로 막는다.
const KEY = { attack: 1, boxRun: 1, behind: 1, drop: 1, overlap: 1, carry: 1, takeOn: 1, shot: 1, passLength: 1, forward: 1, passRisk: 1, switch: 1, spacePass: 1, cross: 1, side: 1, halfspace: 1, defWork: 1, press: 1, tackle: 1, hold: 1 };
const SC = 5;
const z = (lane, tol, x0, x1) => ({ lane, tol, x: [x0, x1] });
const R = (name, zone, t = {}, key = [], extra = {}) => ({ name, zone, h: t, key, ...extra });

const DEF = {
  GK: {
    gk: R('골키퍼', z([1, 1, 1, 1], 0, 0, 20), {}, ['reflexes', 'handling', 'gkPositioning']),
    sweeper: R('스위퍼 키퍼', z([1, 1, 1, 1], 0, 0, 35), { forward: 1, passLength: -1 }, ['distribution', 'rushing', 'composure']),
  },
  CB: {
    cb: R('센터백', z([4, 4, 4, 4], 1, 8, 50), {}, ['tackling', 'marking', 'positioning']),
    bpd: R('볼 플레잉 센터백', z([4, 4, 4, 4], 1.5, 10, 58), { forward: 3, passLength: 2, passRisk: 2, carry: 2, switch: 2, hold: -1 }, ['passing', 'composure', 'vision'], { attackRole: 'BPD' }),
    wcb: R('와이드 센터백', z([3, 3, 3, 3], 2, 12, 60), { overlap: 2, carry: 2, forward: 1, side: 2 }, ['speed', 'stamina', 'tackling'], { backs: 3 }),
  },
  FB: {
    fb: R('풀백', z([2, 2, 2, 2], 1, 15, 75), {}, ['tackling', 'stamina', 'positioning']),
    wb: R('윙백', z([2, 2, 1, 1], 1.5, 25, 95), { attack: 2, overlap: 3, cross: 3, carry: 1, behind: 1, defWork: -1 }, ['stamina', 'crossing', 'speed'], { attackRole: 'WB' }),
    ifb: R('인버티드 풀백', z([2, 3, 4, 4], 1, 15, 65), { halfspace: 2, hold: 1, forward: 1, side: -3, overlap: -2, attack: -1 }, ['passing', 'positioning', 'composure']),
    iwb: R('인버티드 윙백', z([2, 3, 4, 4], 1.5, 20, 85), { halfspace: 3, attack: 2, forward: 2, carry: 1, side: -2, cross: -1 }, ['passing', 'stamina', 'vision']),
  },
  DM: {
    dm: R('디펜시브 MF', z([5, 5, 5, 5], 1.5, 30, 60), { defWork: 2, tackle: 2, passLength: -2, passRisk: -2, shot: -2, carry: -2 }, ['tackling', 'positioning', 'interception']),
    dlp: R('딥라잉 플레이메이커', z([5, 5, 5, 5], 1.5, 25, 55), { passLength: 3, switch: 3, drop: 2, forward: 1, defWork: -1, press: -1 }, ['passing', 'vision', 'composure'], { attackRole: 'DLP' }),
    anchor: R('앵커', z([5, 5, 5, 5], 1, 28, 50), { hold: 4, defWork: 3, attack: -3, passRisk: -3, forward: -4 }, ['positioning', 'marking', 'interception']),
    ballwinner: R('볼 위닝 MF', z([5, 5, 4, 4], 2.5, 30, 70), { press: 4, tackle: 3, defWork: 2, passRisk: -2, carry: -1 }, ['tackling', 'pressing', 'stamina'], { defenseRole: 'BWM' }),
  },
  CM: {
    cm: R('중앙 MF', z([4, 4, 4, 4], 1.5, 35, 75), {}, ['passing', 'judgment', 'stamina']),
    ap: R('전진형 플레이메이커', z([4, 5, 5, 5], 1.5, 45, 85), { forward: 3, passRisk: 2, spacePass: 2, shot: 1, defWork: -2, press: -1 }, ['vision', 'creativity', 'passing'], { plan: 'free' }),
    mezzala: R('메짤라', z([4, 3, 3, 3], 1, 40, 90), { behind: 2, boxRun: 2, carry: 2, forward: 1, defWork: -1 }, ['dribbling', 'accel', 'finishing']),
    carrilero: R('카릴레로', z([4, 3, 3, 3], 1, 30, 65), { hold: 3, defWork: 3, attack: -2, shot: -3, passRisk: -2, forward: -2 }, ['positioning', 'passing', 'stamina']),
    bbm: R('박스투박스', z([4, 4, 5, 5], 2, 25, 90), { boxRun: 3, attack: 2, defWork: 2, press: 2, carry: 1, shot: 1, tackle: 1 }, ['stamina', 'speed', 'pressing'], { attackRole: 'BBM' }),
    ballwinner: R('볼 위닝 MF', z([4, 4, 4, 4], 2, 30, 70), { press: 4, tackle: 3, defWork: 3, attack: -2, carry: -2, passRisk: -2, shot: -2, passLength: -1 }, ['tackling', 'pressing', 'stamina'], { defenseRole: 'BWM' }),
  },
  AM: {
    am: R('공격형 MF', z([5, 5, 5, 5], 1.5, 55, 95), { forward: 2, shot: 1, spacePass: 1, defWork: -2 }, ['passing', 'technique', 'vision']),
    shadow: R('섀도 스트라이커', z([5, 5, 5, 5], 1.5, 65, 102), { boxRun: 4, shot: 3, behind: 3, attack: 3, defWork: -3, press: -1 }, ['finishing', 'speed', 'positioning']),
    treq: R('트레콰르티스타', z([5, 5, 5, 5], 3, 55, 95), { spacePass: 3, forward: 3, passRisk: 3, carry: 1, defWork: -4, press: -3, hold: -3 }, ['creativity', 'vision', 'passing'], { plan: 'none' }),
  },
  W: {
    w: R('윙어', z([2, 2, 1, 1], 1, 50, 102), { takeOn: 3, cross: 3, side: 3, carry: 2, shot: -1 }, ['dribbling', 'crossing', 'speed'], { plan: 'cross' }),
    ifwd: R('인사이드 포워드', z([2, 3, 4, 4], 1, 55, 102), { shot: 4, carry: 2, takeOn: 2, boxRun: 2, behind: 2, halfspace: 3, cross: -2, defWork: -1 }, ['finishing', 'dribbling', 'technique'], { plan: 'shot' }),
    iw: R('인버티드 윙어', z([2, 3, 3, 3], 1, 45, 95), { carry: 3, takeOn: 2, shot: 1, forward: 1, passRisk: 1, halfspace: 2, cross: -1 }, ['dribbling', 'technique', 'vision'], { plan: 'shot' }),
    wp: R('와이드 플레이메이커', z([2, 3, 3, 2], 1.5, 40, 90), { spacePass: 3, forward: 2, passRisk: 2, drop: 2, carry: 1, cross: 1, shot: -1, defWork: -1 }, ['vision', 'creativity', 'passing'], { plan: 'free' }),
    dw: R('디펜시브 윙어', z([2, 2, 2, 2], 1, 30, 80), { defWork: 4, press: 3, tackle: 2, hold: 2, attack: -3, shot: -3, takeOn: -2, carry: -1, cross: 1 }, ['stamina', 'tackling', 'pressing'], { plan: 'none' }),
  },
  ST: {
    st: R('스트라이커', z([5, 5, 5, 5], 2, 60, 103), {}, ['finishing', 'positioning', 'composure']),
    target: R('타깃맨', z([5, 5, 5, 5], 1.5, 70, 103), { cross: 3, boxRun: 2, hold: 2, shot: 1, carry: -2, takeOn: -2, defWork: -1 }, ['heading', 'strength', 'finishing']),
    dlf: R('딥라잉 스트라이커', z([5, 5, 5, 5], 3, 45, 92), { drop: 4, spacePass: 2, forward: 2, carry: 1, boxRun: -1, behind: -1, shot: -1 }, ['passing', 'firstTouch', 'vision']),
    pf: R('프레싱 스트라이커', z([5, 5, 5, 5], 3, 55, 100), { press: 4, defWork: 3, tackle: 1, attack: 1, carry: -1, hold: -1 }, ['pressing', 'stamina', 'workRate']),
    runner: R('침투형 스트라이커', z([5, 5, 5, 5], 3, 65, 104), { behind: 4, boxRun: 3, shot: 2, drop: -3, hold: -2, defWork: -2 }, ['speed', 'finishing', 'positioning']),
  },
};
// 엔진 DLP 자리는 DM 과 같은 목록을 쓰되 기본(첫 번째)만 딥라잉 플레이메이커.
DEF.DLP = { dlp: DEF.DM.dlp, dm: DEF.DM.dm, anchor: DEF.DM.anchor, ballwinner: DEF.DM.ballwinner };

export const ROLES = {};
for (const [g, rs] of Object.entries(DEF)) {
  ROLES[g] = {};
  for (const [id, r] of Object.entries(rs)) {
    const traits = {};
    for (const [k, v] of Object.entries(r.h)) {
      if (!KEY[k]) throw new Error(`roles: ${g}.${id} 알 수 없는 항목 ${k}`);
      if (!Number.isInteger(v) || v < -SC || v > SC) throw new Error(`roles: ${g}.${id}.${k}=${v} 는 -5..+5 정수여야 함`);
      traits[k] = v / SC;
    }
    if (r.zone.lane.some(l => l < 1 || l > 10) || r.zone.x[0] >= r.zone.x[1] || r.zone.tol < 0) throw new Error(`roles: ${g}.${id} 구역 값 오류`);
    ROLES[g][id] = { ...r, traits, human: r.h };
  }
}

// 게임에서 고른 역할 id → 역할. 없거나 엔진 역할에 안 맞으면 그 자리의 기본 역할.
export function roleFor(id, engineRole) {
  const group = ROLES[engineRole] ?? {};
  const first = Object.values(group)[0] ?? { name: engineRole, traits: {} };
  const r = (id && group[id]) || first;
  return { id: id && group[id] ? id : Object.keys(group)[0], ...r };
}

// 포지션 그룹 → 선택 가능한 역할 목록(화면용). 3백 전용 롤은 backs 로 거른다.
export function rolesOf(engineRole, backs = 4) {
  return Object.entries(ROLES[engineRole] ?? {}).filter(([, r]) => !r.backs || r.backs === backs).map(([id, r]) => ({ id, name: r.name }));
}
