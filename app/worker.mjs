// LEGEND 엔진 워커: 브라우저 안에서 파이썬(Pyodide)으로 V44 엔진을 돌린다.
// 화면(integration.js)은 예전처럼 api('state') 등을 부르고, 이 워커가 server.py 대신 응답한다.
// 세이브는 IndexedDB(legend-db / save / current)에 저장된다.
// 선수 DB(world_real.sqlite)는 공개 저장소에 없고, 사용자가 기기에서 한 번 불러온 파일(legend-db / worlddb)을 쓴다.
import { loadPyodide } from '../vendor/pyodide/pyodide.mjs';

const DB_NAME = 'legend-db', DB_VER = 2;
const STORES = ['save', 'faces', 'packfiles', 'worlddb'];
function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, DB_VER);
    r.onupgradeneeded = () => {
      const db = r.result;
      for (const s of STORES) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s);
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
let dbp = null;
const db = () => (dbp ??= openDB());
async function idb(store, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const tx = d.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => res(req?.result);
    tx.onerror = tx.onabort = () => rej(tx.error || new Error('저장소 오류'));
  });
}
const readSave = () => idb('save', 'readonly', s => s.get('current'));
const writeSave = text => idb('save', 'readwrite', s => s.put(text, 'current'));
const readWorldDb = () => idb('worlddb', 'readonly', s => s.get('world_real.sqlite'));

// 선수 DB가 아직 없으면 화면에 요청하고, 사용자가 불러오면 다시 확인한다.
let dbArrived = null;
async function waitForWorldDb() {
  for (;;) {
    const blob = await readWorldDb();
    if (blob) return new Uint8Array(await blob.arrayBuffer());
    postMessage({ type: 'need-db' });
    await new Promise(res => { dbArrived = res; });
  }
}

const progress = msg => postMessage({ type: 'progress', msg });
let wb = null;

async function boot() {
  progress('엔진 파일 확인 중…');
  const ver = (await (await fetch('engine-version.txt', { cache: 'no-store' })).text()).trim();
  progress('파이썬 실행기 준비 중… (처음 한 번은 15MB 정도 내려받습니다)');
  const [py, zip] = await Promise.all([
    loadPyodide({ indexURL: new URL('../vendor/pyodide/', import.meta.url).href }),
    fetch('engine.zip?v=' + encodeURIComponent(ver)).then(r => { if (!r.ok) throw new Error('엔진 파일을 받지 못했습니다 (' + r.status + ')'); return r.arrayBuffer(); }),
  ]);
  progress('엔진 설치 중…');
  py.unpackArchive(new Uint8Array(zip), 'zip', { extractDir: '/app' });
  progress('선수 DB 확인 중…');
  const world = await waitForWorldDb();
  progress('엔진 설치 중…');
  py.FS.writeFile('/app/v44/world_real.sqlite', world);
  py.runPython("import sys, os; os.chdir('/app'); sys.path.insert(0, '/app')");
  py.runPython('import web_bridge');
  wb = py.pyimport('web_bridge');
  progress('세이브 불러오는 중…');
  const saved = await readSave();
  const fresh = wb.boot(saved ?? null);
  if (fresh) await writeSave(fresh);
}

function unpack(res) {
  const out = res.toJs();
  res.destroy?.();
  return out;
}

const ready = boot();
ready.then(() => postMessage({ type: 'ready' }), e => postMessage({ type: 'fatal', msg: String(e?.message || e) }));

// 요청은 하나씩 차례로 처리한다.
let queue = Promise.resolve();
onmessage = ev => {
  const { id, op, path, body } = ev.data;
  if (op === 'db-ready') { dbArrived?.(); dbArrived = null; return; }
  queue = queue.then(async () => {
    let status, text;
    try {
      await ready;
      if (op === 'get') {
        [status, text] = unpack(wb.get(path));
      } else {
        const [s, t, save] = unpack(op === 'import' ? wb.import_save(body) : wb.post(path, body ?? '{}'));
        status = s; text = t;
        if (save) await writeSave(save);
      }
    } catch (e) {
      status = 500; text = JSON.stringify({ error: String(e?.message || e) });
    }
    postMessage({ type: 'reply', id, status, text });
  });
};
