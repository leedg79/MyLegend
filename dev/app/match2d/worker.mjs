// 2D 경기 계산 워커: 경기를 앞서 계산해 프레임(10fps)과 기록을 화면으로 보낸다.
import { Match2D } from './api.mjs?v=m2d38';
import { rolesOf } from './roles.mjs?v=m2d38';

let g = null, lead = 20, playT = 0, running = false, sentEv = 0, sentLog = 0, finished = false;
const FR = 5 + 44 + 3;                 // t, ball(x,y,z,owner), 22명(x,y), score a,b, half
const EVERY = 1;                       // 1스텝(0.05초)마다 한 프레임 (드리블 부드럽게)
let buf = [], bufT0 = 0, k = 0, snaps = [], snapT = -1e9;

function pack() {
  if (!buf.length) return;
  const data = new Float32Array(buf.length * FR);
  buf.forEach((f, i) => data.set(f, i * FR));
  // 슈팅 결과(유효슈팅 표시)는 몇 초 뒤에 정해지므로, 6초가 지나기 전의 슈팅 이벤트(와 그 뒤)는 다음 묶음으로 미룬다
  let endEv = g.timeline.length;
  if (!finished) for (let i = sentEv; i < endEv; i++) { const e = g.timeline[i]; if (e.type === 'shot' && (e.t == null || e.t > g.t - 6)) { endEv = i; break; } }
  const evs = g.timeline.slice(sentEv, endEv), logs = g.log.slice(sentLog);
  sentEv = endEv; sentLog = g.log.length;
  postMessage({ type: 'chunk', data, n: buf.length, ev: evs, log: logs, snaps, done: finished }, [data.buffer]);
  buf = []; snaps = [];
}

function frame() {
  const m = g.m, b = m.ball, f = new Float32Array(FR);
  f[0] = m.t; f[1] = b.x; f[2] = b.y; f[3] = b.z ?? 0;
  f[4] = b.owner != null ? g.p.findIndex(z => z.id === b.owner) : -1;
  g.p.forEach((z, i) => { f[5 + i * 2] = z.x; f[6 + i * 2] = z.y; });
  f[49] = m.score[0]; f[50] = m.score[1]; f[51] = g.half;
  return f;
}

function loop() {
  if (!g || finished) return;
  running = true;
  const t0 = performance.now();
  while (!finished && g.t - playT < lead && performance.now() - t0 < 60) {
    for (let i = 0; i < 20 && !finished; i++) {
      if (!g.step()) finished = true;
      if (g.m.t - snapT >= 10 || finished) { snapT = g.m.t; snaps.push(g.snapshot()); }
      if (++k % EVERY === 0) buf.push(frame());
    }
  }
  if (finished || buf.length >= 20) pack();
  if (finished) { postMessage({ type: 'end', summary: g.summary() }); running = false; return; }
  if (g.t - playT < lead) setTimeout(loop, 0); else { running = false; setTimeout(wake, 100); }
}
function wake() { if (!running && g && !finished) loop(); }

onmessage = ev => {
  const d = ev.data;
  if (d.cmd === 'start') {
    g = new Match2D(d.cfg);
    postMessage({ type: 'ready', presets: g.preset.map(p => p.name), info: g.preset.map(p => ({ name: p.name, tactic: p.tactic })), people: g.p.map(z => ({ id: z.id, team: z.team, slot: z.id, call: z.callName, role: z.roleName, hero: !!z.isHero })), heroRoles: g.hero ? rolesOf(g.hero.role) : [], heroRole: g.hero?.roleId ?? null });
    loop();
  } else if (d.cmd === 'play') { playT = d.t; if (d.lead != null) lead = d.lead; wake(); }
  else if (d.cmd === 'instr' && g) g.setInstr(d.instr);
  else if (d.cmd === 'role' && g) g.setHeroRole(d.id);
};
