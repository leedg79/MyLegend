// 포지션별 세부 역할. 값은 엔진의 개인 성향(traits, -1..+1 가산)과 attackRole/defenseRole 이름이다.
// 엔진 역할(CB, FB, DM, DLP, CM, AM, W, ST, GK) 안에서 고른다. 수치는 측정으로 계속 조정한다.
export const ROLES = {
  GK: {
    gk: { name: '골키퍼', traits: {} },
    sweeper: { name: '스위퍼 키퍼', traits: { forward: .2, passLength: -.2 } },
  },
  CB: {
    cb: { name: '센터백', traits: {} },
    bpd: { name: '볼 플레잉 디펜더', attackRole: 'BPD', traits: { forward: .35, carry: .3, passRisk: .2, passLength: .1 } },
    stopper: { name: '스토퍼', traits: { press: .5, tackle: .3, behind: -.2, defWork: .2 } },
    cover: { name: '커버', traits: { press: -.3, defWork: .4, tackle: -.1, hold: .3 } },
    nonsense: { name: '노 넌센스 CB', traits: { attack: -.4, carry: -.5, passRisk: -.5, forward: -.3, shot: -.4 } },
  },
  FB: {
    fb: { name: '풀백', traits: {} },
    wb: { name: '윙백', attackRole: 'WB', traits: { attack: .3, carry: .65, shot: .3, passRisk: .2, defWork: -.45, press: .1, hold: -.35, overlap: .4, cross: .3 } },
    nofb: { name: '노 넌센스 풀백', traits: { attack: -.5, carry: -.5, overlap: -.6, cross: -.3, defWork: .4, hold: .3 } },
    ifb: { name: '인버티드 풀백', traits: { halfspace: .6, side: -.5, overlap: -.4, forward: .1, passRisk: -.1 } },
  },
  DLP: {
    dlp: { name: '딥라잉 플레이메이커', attackRole: 'DLP', traits: { passLength: .3, passRisk: .2, forward: .2, hold: .1 } },
    regista: { name: '레지스타', attackRole: 'Regista', traits: { passLength: .45, passRisk: .35, switch: .4, defWork: -.3, press: -.2 } },
    anchor: { name: '앵커', traits: { forward: -.5, carry: -.4, press: -.2, defWork: .4, hold: .4, shot: -.5 } },
    ballwinner: { name: '볼 위닝 MF', defenseRole: 'BWM', traits: { press: .7, tackle: .5, attack: -.3, carry: -.2, passRisk: -.3 } },
  },
  DM: {
    dm: { name: '디펜시브 MF', traits: { defWork: .3, hold: .2, attack: -.2 } },
    anchor: { name: '앵커', traits: { forward: -.5, carry: -.4, press: -.2, defWork: .4, hold: .4, shot: -.5 } },
    ballwinner: { name: '볼 위닝 MF', defenseRole: 'BWM', traits: { press: .7, tackle: .5, attack: -.3, carry: -.2, passRisk: -.3 } },
    halfback: { name: '하프백', traits: { drop: .4, forward: -.2, passRisk: -.2, hold: .3 } },
  },
  CM: {
    cm: { name: '중앙 MF', traits: {} },
    bbm: { name: '박스투박스', attackRole: 'BBM', traits: { attack: .3, behind: .3, boxRun: .4, defWork: .3, press: .3, shot: .15 } },
    mezzala: { name: '메짤라', traits: { halfspace: .5, behind: .35, boxRun: .3, carry: .3, defWork: -.2 } },
    carrilero: { name: '카릴레로', traits: { side: .2, forward: -.2, defWork: .4, hold: .3, shot: -.4, attack: -.3 } },
    ballwinner: { name: '볼 위닝 MF', defenseRole: 'BWM', traits: { press: .7, tackle: .5, attack: -.3, carry: -.2 } },
    ap: { name: '공격형 플레이메이커', traits: { forward: .35, passRisk: .35, creativity: .3, defWork: -.3, press: -.1 } },
  },
  AM: {
    am: { name: '공격형 MF', traits: { shot: .2, forward: .2 } },
    ap: { name: '공격형 플레이메이커', traits: { forward: .35, passRisk: .4, defWork: -.4, press: -.2 } },
    shadow: { name: '섀도 스트라이커', traits: { boxRun: .6, behind: .5, shot: .45, carry: .1, defWork: -.4, hold: -.3 } },
    treq: { name: '트레콰르티스타', traits: { carry: .4, passRisk: .5, shot: .2, defWork: -.7, press: -.6, hold: -.5 } },
  },
  W: {
    w: { name: '윙어', traits: { carry: .3, cross: .4, side: .4 } },
    iw: { name: '인버티드 윙어', traits: { halfspace: .6, side: -.4, carry: .3, shot: .35, cross: -.3 } },
    ifwd: { name: '인사이드 포워드', traits: { halfspace: .7, boxRun: .5, shot: .55, side: -.5, cross: -.5, behind: .3 } },
    dw: { name: '디펜시브 윙어', traits: { defWork: .6, press: .3, carry: -.2, attack: -.3, shot: -.3 } },
  },
  ST: {
    st: { name: '스트라이커', traits: {} },
    af: { name: '어드밴스드 포워드', traits: { behind: .6, carry: .2, shot: .3, hold: -.4, drop: -.5 } },
    poacher: { name: '포처', traits: { boxRun: .6, shot: .6, hold: -.6, drop: -.7, defWork: -.5, press: -.4 } },
    target: { name: '타깃맨', traits: { hold: .6, drop: -.2, carry: -.4, passRisk: -.2, shot: .1 } },
    dlf: { name: '딥라잉 포워드', traits: { drop: .6, hold: .4, passRisk: .3, behind: -.3, shot: -.1 } },
    f9: { name: '펄스나인', traits: { drop: .8, passRisk: .4, carry: .2, shot: -.2, hold: .2, behind: -.5 } },
    pf: { name: '프레싱 포워드', traits: { press: .7, defWork: .5, tackle: .2, attack: -.1 } },
    cf: { name: '컴플리트 포워드', traits: { shot: .2, carry: .2, drop: .2, behind: .2 } },
  },
};

// 게임에서 고른 역할 id → 역할. 없거나 엔진 역할에 안 맞으면 그 자리의 기본 역할.
export function roleFor(id, engineRole) {
  const group = ROLES[engineRole] ?? {};
  const first = Object.values(group)[0] ?? { name: engineRole, traits: {} };
  const r = (id && group[id]) || first;
  return { id: id && group[id] ? id : Object.keys(group)[0], ...r };
}

// 포지션 그룹 → 선택 가능한 역할 목록(화면용)
export function rolesOf(engineRole) {
  return Object.entries(ROLES[engineRole] ?? {}).map(([id, r]) => ({ id, name: r.name }));
}
