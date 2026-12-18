// LEGEND 엔진 워커: 브라우저 안에서 파이썬(Pyodide)으로 V44 엔진을 돌린다.
// 화면은 api('state') 등을 부르고, 이 워커가 server.py 대신 응답한다.
// 세이브: IndexedDB legend-db / save (slot-1 ~ slot-10), 슬롯 요약 / slots, 은퇴 기록 / archive
// 선수 DB(world_real.sqlite)는 공개 저장소에 없고, 사용자가 기기에서 불러온 파일(legend-db / worlddb)을 쓴다.
import { loadPyodide } from '../vendor/pyodide/pyodide.mjs';
import { idb, idbAll } from './idb.mjs?v=9e8351ae68';

const SLOT_COUNT = 10;
const slotKey = n => 'slot-' + n;

const progress = msg => postMessage({ type: 'progress', msg });
let wb = null;
let active = null;          // 현재 불러온 슬롯 번호
let dbArrived = null;

// ---------- 저장소 ----------
const readSave = n => idb('save', 'readonly', s => s.get(slotKey(n)));
async function writeSlot(n, text) {
  const meta = JSON.parse(wb.summary());
  meta.slot = n;
  meta.updated = Date.now();
  await idb(['save', 'slots'], 'readwrite', (s, t) => {
    t.objectStore('save').put(text, slotKey(n));
    return t.objectStore('slots').put(meta, n);
  });
}
async function commitSlot(n, text) {
  try { await writeSlot(n, text); }
  catch (e) {
    try { wb.boot(active == null ? null : (await readSave(active)) || null); }
    catch (restoreError) { active = null; postMessage({type:'fatal',msg:'저장 복구 실패: '+String(restoreError)}); }
    throw new Error('저장 실패: 마지막 정상 저장으로 복구합니다. '+String(e));
  }
}
async function migrateOldSave() {
  // 이전 웹 시험판은 save/current 한 개만 썼다 → 1번 슬롯으로 옮긴다.
  const old = await idb('save', 'readonly', s => s.get('current'));
  if (!old) return;
  if (!(await readSave(1))) {
    wb.boot(old);
    await writeSlot(1, old);
    wb.boot(null);
  }
  await idb('save', 'readwrite', s => s.delete('current'));
}

// ---------- 선수 DB ----------
async function waitForWorldDb() {
  for (;;) {
    const blob = await idb('worlddb', 'readonly', s => s.get('world_real.sqlite'));
    if (blob) return new Uint8Array(await blob.arrayBuffer());
    postMessage({ type: 'need-db' });
    await new Promise(res => { dbArrived = res; });
  }
}

// ---------- 시작 ----------
async function boot() {
  progress('엔진 파일 확인 중…');
  const ver = (await (await fetch('engine-version.txt', { cache: 'no-store' })).text()).trim();
  progress('파이썬 실행기 준비 중…');
  const [py, zip] = await Promise.all([
    loadPyodide({ indexURL: new URL('../vendor/pyodide/', import.meta.url).href }),
    fetch('engine.zip?v=' + encodeURIComponent(ver)).then(r => {
      if (!r.ok) throw new Error('엔진 파일을 받지 못했습니다 (' + r.status + ')');
      return r.arrayBuffer();
    }),
  ]);
  py.unpackArchive(new Uint8Array(zip), 'zip', { extractDir: '/app' });
  progress('선수 DB 확인 중…');
  const world = await waitForWorldDb();
  progress('엔진 설치 중…');
  py.FS.writeFile('/app/v44/world_real.sqlite', world);
  await installStoryData(py);
  py.runPython("import sys, os; os.chdir('/app'); sys.path.insert(0, '/app')");
  py.runPython('import web_bridge');
  wb = py.pyimport('web_bridge');
  await migrateOldSave();
}

// ---------- 스토리 데이터 (V37) ----------
// 대본·이벤트 JSON은 공개 저장소에 없고, 사용자가 기기에 불러온 스토리 팩(packfiles 'storydata/…')을 /app/story_data에 푼다.
async function installStoryData(py) {
  const keys = (await idb('packfiles', 'readonly', s => s.getAllKeys())).filter(k => typeof k === 'string' && k.startsWith('storydata/'));
  if (!keys.length) return;
  progress('스토리 데이터 준비 중…');
  for (const k of keys) {
    const rel = k.slice('storydata/'.length);
    if (!rel || rel.includes('..')) continue;
    const blob = await idb('packfiles', 'readonly', s => s.get(k));
    if (!blob) continue;
    const path = '/app/story_data/' + rel;
    py.FS.mkdirTree(path.slice(0, path.lastIndexOf('/')));
    py.FS.writeFile(path, new Uint8Array(await blob.arrayBuffer()));
  }
}

function unpack(res) {
  try { return res.toJs(); } finally { res.destroy?.(); }
}
const fail = msg => [400, JSON.stringify({ error: msg })];

// ---------- 요청 처리 ----------
const handlers = {
  async get({ path }) {
    return unpack(wb.get(path));
  },
  async post({ path, body }) {
    if (active == null) return fail('불러온 커리어가 없습니다');
    const [status, text, save] = unpack(wb.post(path, body ?? '{}'));
    if (save) await commitSlot(active, save);
    return [status, text];
  },
  async slots() {
    const metas = await idbAll('slots');
    const list = Array.from({ length: SLOT_COUNT }, (_, i) => metas.find(m => m.slot === i + 1) || { slot: i + 1, empty: true });
    return [200, JSON.stringify(list)];
  },
  async load({ slot }) {
    const text = await readSave(slot);
    if (!text) return fail('빈 슬롯입니다');
    wb.boot(text);
    active = slot;
    return unpack(wb.get('state'));
  },
  async create({ slot, body }) {
    const [status, text, save] = unpack(wb.post('new', body));
    if (save) {
      await commitSlot(slot, save);
      active = slot;
    }
    return [status, text];
  },
  async remove({ slot }) {
    await idb(['save', 'slots'], 'readwrite', (s, t) => {
      t.objectStore('save').delete(slotKey(slot));
      return t.objectStore('slots').delete(slot);
    });
    if (active === slot) { active = null; wb.boot(null); }
    return [200, '{}'];
  },
  async import({ body, slot }) {
    const target = slot ?? active;
    if (target == null) return fail('저장할 슬롯이 없습니다');
    const [status, text, save] = unpack(wb.import_save(body));
    if (save) { await commitSlot(target, save); active = target; }
    return [status, text];
  },
  async retire() {
    if (active == null) return fail('불러온 커리어가 없습니다');
    const record = JSON.parse(wb.retire());
    record.id = record.hero_id + '-' + record.retired_on;
    record.archived = Date.now();
    const slot = active;
    await idb(['archive', 'save', 'slots'], 'readwrite', (s, t) => {
      t.objectStore('save').delete(slotKey(slot));
      t.objectStore('slots').delete(slot);
      return t.objectStore('archive').put(record, record.id);
    });
    active = null;
    wb.boot(null);
    return [200, JSON.stringify(record)];
  },
  async archive() {
    const list = await idbAll('archive');
    list.sort((a, b) => b.archived - a.archived);
    return [200, JSON.stringify(list)];
  },
  async archiveDelete({ id }) {
    await idb('archive', 'readwrite', s => s.delete(id));
    return [200, '{}'];
  },
};

const ready = boot();
ready.then(() => postMessage({ type: 'ready' }), e => postMessage({ type: 'fatal', msg: String(e?.message || e) }));

// 요청은 하나씩 차례로 처리한다. 처리 중 오류가 나면 세이브는 바뀌지 않는다.
let queue = Promise.resolve();
onmessage = ev => {
  const msg = ev.data;
  if (msg.op === 'db-ready') { dbArrived?.(); dbArrived = null; return; }
  queue = queue.then(async () => {
    let status, text;
    try {
      await ready;
      const fn = handlers[msg.op];
      if (!fn) throw new Error('알 수 없는 요청');
      [status, text] = await fn(msg);
    } catch (e) {
      status = 500; text = JSON.stringify({ error: String(e?.message || e) });
    }
    postMessage({ type: 'reply', id: msg.id, status, text });
  });
};
