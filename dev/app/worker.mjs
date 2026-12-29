// LEGEND 엔진 워커: 브라우저 안에서 파이썬(Pyodide)으로 V44 엔진을 돌린다.
// 화면은 api('state') 등을 부르고, 이 워커가 server.py 대신 응답한다.
// 세이브: IndexedDB legend-db / save (slot-1 ~ slot-10), 슬롯 요약 / slots, 은퇴 기록 / archive
// 선수 DB(world_real.sqlite)는 공개 저장소에 없고, 사용자가 기기에서 불러온 파일(legend-db / worlddb)을 쓴다.
import { loadPyodide } from '../vendor/pyodide/pyodide.mjs';
import { idb, idbAll } from './idb.mjs?v=career1220a';
import {nextDialogue,clearDialogueCache,workScript} from './dialogue-store.mjs?v=strict1228';

const SLOT_COUNT = 10;
const slotKey = n => 'slot-' + n;

const progress = msg => postMessage({ type: 'progress', msg });
let wb = null;
let active = null;          // 현재 불러온 슬롯 번호
let dbArrived = null;

// ---------- 저장소 ----------
// A slot consists of a header, JSON sections and one menu card. All writes
// share one transaction, including the first conversion of a legacy slot.
const partKey = (n, name) => slotKey(n) + '/' + name;
let names, revision = null, dirty = false, full = false;
const conflict = '다른 창에서 이 슬롯이 변경되었습니다. 현재 진행을 파일로 내보낸 뒤 다시 불러오세요.';
const token = h => typeof h === 'string' ? 'legacy' : h?.revision ?? null;
function erase(s, n) {
  s.delete(slotKey(n));
  for (const k of names) s.delete(partKey(n,k));
}
async function readSave(n) {
  let header, parts = [];
  await idb('save', 'readonly', s => {
    const req = s.get(slotKey(n));
    req.onsuccess = () => {
      header = req.result;
      if (header?.format === 2) parts = names.map(k => s.get(partKey(n,k)));
    };
  });
  if (!header || typeof header === 'string') return {header};
  if (header.format !== 2 || !header.revision || parts.some(r => !(r.result instanceof Uint8Array)))
    throw new Error('저장 데이터 일부를 읽지 못했습니다. 슬롯을 그대로 보존합니다.');
  return {header, parts:parts.map(r => r.result)};
}
async function writeSlot(n, all, expected) {
  const next = crypto.randomUUID();
  const meta = {...JSON.parse(wb.summary()), slot:n, updated:Date.now()};
  // Finish all Python conversions before the transaction can auto-commit.
  const changes = (all ? names : ['core']).map(k => [partKey(n,k),unpack(wb.binary_part(k))]);
  let stale = false;
  try {
    await idb(['save','slots'], 'readwrite', (s,t) => {
      const req = s.get(slotKey(n));
      req.onsuccess = () => {
        if (expected !== undefined && token(req.result) !== expected) {
          stale = true;
          t.abort();
          return;
        }
        for (const [key,text] of changes) s.put(text,key);
        s.put({format:2,revision:next},slotKey(n));
        t.objectStore('slots').put(meta,n);
      };
    });
  } catch (e) {
    throw new Error(stale ? conflict : '저장 실패 · ' + (e?.message || e));
  }
  return next;
}
async function finish(n, result, persist) {
  const [status,text,scope] = unpack(result);
  if (!scope) return [status,text];
  const all = full || scope !== 'core';
  try {
    if (persist) revision = await writeSlot(n,all,n===active ? revision : undefined);
  } catch (e) {
    wb.rollback();
    throw new Error(e.message + ' 이번 행동을 취소했습니다.');
  }
  wb.accept();
  active = n;
  dirty = !persist;
  full = !persist && all;
  return [status,text];
}
async function migrateOldSave() {
  const old = await idb('save','readonly',s => s.get('current'));
  if (!old || (await idb('save','readonly',s => s.getKey(slotKey(1))))) return;
  const [status] = unpack(wb.import_save(old));
  if (status !== 200) return;
  try {
    await writeSlot(1,true,null);
    await idb('save','readwrite',s => s.delete('current'));
  } finally { wb.boot(null); }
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
  const manifest = await fetch('engine-version.txt', { cache: 'no-store' });
  if (!manifest.ok) throw new Error('엔진 버전 파일을 받지 못했습니다 (' + manifest.status + ')');
  const ver = (await manifest.text()).trim();
  progress('파이썬 실행기 준비 중…');
  const [py, zip] = await Promise.all([
    loadPyodide({ indexURL: new URL('../vendor/pyodide/', import.meta.url).href }),
    fetch('engine.zip?v=' + encodeURIComponent(ver)).then(r => {
      if (!r.ok) throw new Error('엔진 파일을 받지 못했습니다 (' + r.status + ')');
      return r.arrayBuffer();
    }),
  ]);
  py.unpackArchive(new Uint8Array(zip), 'zip', { extractDir: '/app' });
  // Report the version attached to the archive loaded by this worker.
  postMessage({ type: 'version', version: ver });
  // Install the DEV source modules before the first Python import.
  await Promise.all(['life_world','encounter_world','editorial_dialogue','editorial_reactions','editorial_data','ui_adapter','server','social_world','save_compact','web_bridge','social_progress','dialogue_pack','professional_dialogue','adult_relationships','talk_variety','query_v35','people_world','unified_inbox','match_session','competitions','match2d_bridge','player_stats','hero32','body_week','scheduled_growth','player_people','national_team','media_rich','market','finance_cycle','career_market'].map(async name => {
    const response = await fetch('engine/' + name + '.py?v=' + encodeURIComponent(ver));
    if (!response.ok) throw new Error('엔진 모듈을 불러오지 못했습니다 · ' + name);
    py.FS.writeFile('/app/' + name + '.py', new Uint8Array(await response.arrayBuffer()));
  }));
  const editorial = await fetch('engine/editorial_data.json?v=' + encodeURIComponent(ver));
  if (!editorial.ok) throw new Error('교열 대화 데이터를 불러오지 못했습니다');
  py.FS.writeFile('/app/editorial_data.json', new Uint8Array(await editorial.arrayBuffer()));
  const matchEngine = await fetch('engine/possession_engine.py?v=' + encodeURIComponent(ver));
  if (!matchEngine.ok) throw new Error('경기 엔진을 불러오지 못했습니다');
  py.FS.writeFile('/app/v44/engine/engine.py', new Uint8Array(await matchEngine.arrayBuffer()));
  const perf = await fetch('engine/match_performance.py?v=' + encodeURIComponent(ver));
  if (!perf.ok) throw new Error('경기 통계 모듈을 불러오지 못했습니다');
  py.FS.writeFile('/app/v44/engine/performance.py', new Uint8Array(await perf.arrayBuffer()));
  progress('선수 DB 확인 중…');
  const world = await waitForWorldDb();
  progress('엔진 설치 중…');
  py.FS.writeFile('/app/v44/world_real.sqlite', world);
  await installStoryData(py);
  py.runPython("import sys, os; os.chdir('/app'); sys.path.insert(0, '/app')");
  py.runPython('import web_bridge');
  wb = py.pyimport('web_bridge');
  names = unpack(wb.part_names());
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
    if (path === 'save' && active != null) {
      const decoder = new TextDecoder();
      const content = names.map(k => decoder.decode(unpack(wb.binary_part(k))).slice(1,-1)).filter(Boolean);
      return [200,'{' + content.join(',') + '}'];
    }
    if (path.startsWith('dialogue/')) {
      try {
        const ctx=JSON.parse(wb.pack_context(path));
        const record=await nextDialogue(ctx,idb);
        if(record)return unpack(wb.pack_dialogue(path,record));
      } catch(e) { console.warn('대화팩 대신 기본 대화 사용:',e.message); }
    }
    if(path.startsWith('work/')){
      const res=unpack(wb.get(path));
      if(res[0]===200)try{
        const q=JSON.parse(res[1]);const authored=q.kind==='invite'||q.beats?.length?null:await workScript(q.kind,idb);
        if(authored)q.text=authored+' '+q.text;res[1]=JSON.stringify(q);
      }catch(e){console.warn('기본 업무 대사 사용:',e.message);}
      return res;
    }
    return unpack(wb.get(path));
  },
  async post({path,body,mode}) {
    if (active == null) return fail('불러온 커리어가 없습니다');
    const persist = mode === 'realtime' || (mode !== 'manual' && path === 'advance');
    return finish(active, wb.post(path, body ?? '{}'), persist);
  },
  async saveNow() {
    if (active == null) return fail('불러온 커리어가 없습니다');
    if (dirty || full) revision = await writeSlot(active, full, revision);
    dirty = full = false;
    return [200,'{}'];
  },
  async close() {
    wb.boot(null);
    clearDialogueCache();
    active = revision = null;
    dirty = full = false;
    return [200,'{}'];
  },
  async slots() {
    const metas = await idbAll('slots');
    const list = Array.from({ length: SLOT_COUNT }, (_, i) => metas.find(m => m.slot === i + 1) || { slot: i + 1, empty: true });
    return [200, JSON.stringify(list)];
  },
  async load({slot}) {
    const {header,parts} = await readSave(slot);
    if (!header) return fail('빈 슬롯입니다');
    const [status,text] = unpack(parts ? wb.load_parts(parts) : wb.import_save(header));
    if (status === 200) {
      wb.accept();
      active = slot;
      revision = token(header);
      dirty = false;
      full = !parts;
    }
    return [status,text];
  },
  async create({slot,body}) {
    return finish(slot, wb.post('new',body), true);
  },
  async remove({slot}) {
    await idb(['save','slots'],'readwrite',(s,t) => {
      erase(s,slot);
      t.objectStore('slots').delete(slot);
    });
    if (active === slot) await handlers.close();
    return [200,'{}'];
  },
  async import({body,slot}) {
    const target = slot ?? active;
    if (target == null) return fail('저장할 슬롯이 없습니다');
    return finish(target, wb.import_save(body), true);
  },
  async retire() {
    if (active == null) return fail('불러온 커리어가 없습니다');
    const record = JSON.parse(wb.retire());
    record.id = record.hero_id + '-' + record.retired_on;
    record.archived = Date.now();
    const slot = active;
    await idb(['archive', 'save', 'slots'], 'readwrite', (s, t) => {
      const saves = t.objectStore('save');
      const r = saves.get(slotKey(slot));
      r.onsuccess = () => {
        if (token(r.result) !== revision) return t.abort();
        erase(saves,slot);
        t.objectStore('slots').delete(slot);
        s.put(record,record.id);
      };
    });
    await handlers.close();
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
  if (msg.op === 'ping') { postMessage({type:'pong'}); return; }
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
    postMessage({ type: 'reply', id: msg.id, status, text, dirty });
  });
};
