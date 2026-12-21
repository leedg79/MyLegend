// LEGEND 웹 실행용 보조 스크립트 (화면 쪽)
// 1) 엔진 워커 통신  2) 얼굴 DB  3) 선수 DB 불러오기  4) 파일 저장(공유 시트)
'use strict';
(function () {
  // IndexedDB 스키마: app/idb.mjs 와 같게 유지할 것
  const DB_NAME = 'legend-db-dev', DB_VER = 5;
  const STORES = ['save', 'slots', 'archive', 'faces', 'faceCustom', 'faceBackup', 'packfiles', 'worlddb', 'logos', 'logoCustom', 'logofiles', 'facepool', 'faceAssign', 'dialoguePacks'];
  const FACE_ID = /^[A-Za-z0-9_-]{1,80}$/;
  const IMG_EXT = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
  const FACE_MAX = 768;
  const FALLBACK = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#293747"/><circle cx="60" cy="42" r="23" fill="#8494a5"/><path d="M14 120v-12a46 46 0 0 1 92 0v12z" fill="#8494a5"/></svg>');
  const escText = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ================= 엔진 워커 =================
  let worker, seq = 0, ready = false, dirty = false, saving = false;
  let paused = document.hidden, watchdog, pingTimer, recovering = false;
  const waiting = new Map();
  const hooks = { progress() {}, version() {}, ready() {}, fatal() {}, needDb() {} };
  const modeKey = 'legend-dev-autosave', logKey = 'legend-dev-diagnostics';
  const modes = {weekly:'주간 진행 후', realtime:'행동마다', manual:'끄기 · 수동 저장'};
  let mode = 'weekly', events = [];
  try {
    const saved = localStorage.getItem(modeKey);
    if (Object.hasOwn(modes,saved)) mode = saved;
    const previous = JSON.parse(localStorage.getItem(logKey) || '[]');
    if (Array.isArray(previous)) events = previous.slice(-24);
  } catch {}
  function note(phase, detail='') {
    events.push([new Date().toISOString(),'1219',phase,String(detail).slice(0,160)]);
    events = events.slice(-24);
    try { localStorage.setItem(logKey,JSON.stringify(events)); } catch {}
  }
  // Remember only operation names and times. A terminated tab may never
  // dispatch a JS error or send a reply to the last command.
  const flightKey = 'legend-dev-current-action';
  try {
    const interrupted = sessionStorage.getItem(flightKey);
    if (interrupted) note('이전 실행에서 응답 미확인',interrupted);
    sessionStorage.removeItem(flightKey);
  } catch {}
  function track() {
    try {
      const current = [...waiting.values()].find(w=>w.write || w.task === 'load');
      if (current) sessionStorage.setItem(flightKey,current.task + ' · ' + current.started);
      else sessionStorage.removeItem(flightKey);
    } catch {}
  }
  window.addEventListener('error', e => {
    if (e.message) note('화면',e.message + ' · ' + e.lineno);
  });
  window.addEventListener('unhandledrejection', e => note('비동기 처리',e.reason?.message || '오류'));
  function updateSaveUI() {
    const b = document.getElementById('quickSave');
    if (b) {
      b.textContent = saving ? '…' : dirty ? '저장*' : '저장';
      b.style.color = dirty ? '#ffd379' : '';
      b.disabled = saving || !ready;
      b.title = dirty ? '저장하지 않은 진행이 있습니다' : '지금 저장';
    }
    const s = document.getElementById('saveState');
    if (s) s.textContent = saving ? '저장 중…' : dirty ? '저장하지 않은 진행이 있습니다.' : '저장 완료';
  }
  function arm() {
    clearTimeout(watchdog);
    if (paused || !waiting.size) return;
    watchdog = setTimeout(() => {
      if (paused || document.hidden || !waiting.size) return;
      const task = waiting.values().next().value.task;
      note('timeout',task);
      if (confirm('엔진 응답이 5분 동안 없습니다. 마지막 저장부터 다시 열까요? 저장하지 않은 진행은 사라집니다. 취소하면 더 기다립니다.')) {
        failWorker('엔진 응답 시간 초과',true);
      } else arm();
    },300000);
  }
  function pause() {
    paused = true;
    clearTimeout(pingTimer);
    clearTimeout(watchdog);
  }
  function resume() {
    if (document.hidden) return;
    paused = false;
    arm();
    if (!worker || !ready) return;
    clearTimeout(pingTimer);
    // A busy synchronous Python call cannot answer a ping until it returns.
    pingTimer = setTimeout(() => {
      if (paused || document.hidden || waiting.size) return;
      note('ping-timeout');
      if (confirm('앱 복귀 후 엔진이 응답하지 않습니다. 마지막 저장부터 다시 열까요? 저장하지 않은 진행은 사라집니다.')) failWorker('엔진 연결 끊김',true);
    },30000);
    try { worker.postMessage({op:'ping'}); } catch (e) { failWorker(e.message); }
  }
  document.addEventListener('visibilitychange', () => document.hidden ? pause() : resume());
  window.addEventListener('pagehide',pause);
  window.addEventListener('pageshow',resume);
  window.addEventListener('beforeunload', e => {
    if (dirty || saving || [...waiting.values()].some(w=>w.write)) {
      e.preventDefault();
      e.returnValue = true;
    }
  });
  function failWorker(message, restart=false) {
    const canRecover = ready && !recovering && !document.body.classList.contains('in-start');
    note('worker',message);
    ready = false;
    clearTimeout(watchdog);
    clearTimeout(pingTimer);
    worker?.terminate();
    worker = null;
    const hadRequests = waiting.size > 0;
    for (const w of waiting.values()) w.reject(new Error(message));
    waiting.clear();
    track();
    if (canRecover && (restart || confirm(message + '\n마지막 저장부터 다시 열까요? 저장하지 않은 진행은 사라집니다.'))) {
      recovering = true;
      dirty = false;
      document.getElementById('modal')?.close();
      document.body.classList.add('working');
      updateSaveUI();
      startWorker();
    } else if (!hadRequests || !canRecover) hooks.fatal(message);
  }
  function startWorker() {
    const current = worker = new Worker('app/worker.mjs?v=finance1222-matchlive4-chat2-matchctl5', {type:'module'});
    worker.onmessage = ev => {
      if (worker !== current) return;
      const m = ev.data;
      clearTimeout(pingTimer);
      if (m.type === 'reply') {
        const w = waiting.get(m.id);
        if (!w) return;
        waiting.delete(m.id);
        track();
        dirty = m.dirty;
        arm();
        updateSaveUI();
        if (m.status !== 200) {
          let reason;
          try { reason = JSON.parse(m.text).error; } catch {}
          note(w.task, reason || m.status);
          w.reject(new Error(reason || '엔진 오류'));
          return;
        }
        try { w.resolve(w.raw ? m.text : JSON.parse(m.text)); }
        catch { note(w.task,'응답 파싱 실패'); w.reject(new Error('엔진 응답 오류')); }
      }
      else if (m.type === 'progress') hooks.progress(m.msg);
      else if (m.type === 'version') hooks.version(m.version);
      else if (m.type === 'matchprogress') {
        arm();
        window.dispatchEvent(new CustomEvent('legend-matchprogress', {detail:m}));
      }
      else if (m.type === 'ready') {
        ready = true;
        updateSaveUI();
        if (recovering) {
          hooks.recover().finally(() => {
            recovering = false;
            document.body.classList.remove('working');
          });
        } else hooks.ready();
      }
      else if (m.type === 'fatal') failWorker(m.msg);
      else if (m.type === 'need-db') hooks.needDb();
    };
    worker.onerror = e => { if (worker === current) failWorker(e.message || '엔진 실행 오류'); };
    worker.onmessageerror = () => { if (worker === current) failWorker('엔진 메시지 오류'); };
  }
  function call(op, payload = {}, raw=false) {
    return new Promise((resolve, reject) => {
      if (!worker || (recovering && op !== 'load' && op !== 'get')) return reject(new Error('엔진을 사용할 수 없습니다. 복구 후 다시 시도하세요.'));
      const id = ++seq, task = op === 'post' ? payload.path : op;
      waiting.set(id,{resolve,reject,task,raw,started:new Date().toISOString(),write:['post','import','create','saveNow','retire'].includes(op)});
      track();
      if (waiting.size === 1) arm();
      try { worker.postMessage({id, op, mode, ...payload}); }
      catch (e) { waiting.delete(id); track(); arm(); reject(e); }
    });
  }
  async function saveNow() {
    if (saving || document.body.classList.contains('working')) return false;
    saving = true;
    updateSaveUI();
    try {
      await call('saveNow');
      return true;
    } catch (e) {
      alert(e.message + '\n현재 진행은 유지됩니다. 다시 저장하거나 파일로 내보내세요.');
      return false;
    } finally { saving = false; updateSaveUI(); }
  }
  window.legendSave = {
    saveNow,
    dirty: () => dirty,
    async leave() {
      if (saving || [...waiting.values()].some(w=>w.write)) return false;
      return !dirty || confirm('저장하지 않은 진행을 버리고 나갈까요? 취소하면 게임으로 돌아갑니다.');
    },
    async change(next) {
      if (!Object.hasOwn(modes,next)) return;
      mode = next;
      try { localStorage.setItem(modeKey,next); } catch { alert('저장 방식은 이번 실행에만 적용됩니다.'); }
      if (mode === 'realtime' && dirty) await saveNow();
    },
    controls() {
      return '<label>자동 저장 <select id="autoSaveMode" onchange="legendSave.change(this.value)">' +
        Object.entries(modes).map(([k,v])=>`<option value="${k}" ${mode===k?'selected':''}>${v}</option>`).join('') +
        '</select></label><p id="saveState" aria-live="polite">' + (dirty?'저장하지 않은 진행이 있습니다.':'저장 완료') +
        '</p><p class="muted small">상단의 저장* 표시는 미저장 상태입니다. 앱 종료 전에 저장하세요.</p>';
    },
    diagnostics() { alert(events.map(([t,v,phase,msg])=>[new Date(t).toLocaleString(),v,phase,msg].join(' · ')).join('\n') || '기록된 오류가 없습니다.'); },
    note
  };
  let importingDialogue=false;
  window.legendDialoguePack = {async status(){const p=await tx('dialoguePacks','readonly',s=>s.get('dialogue-v1/active'));return p?{version:p.version,count:p.dialogue_count??p.record_count}:null;},async importFile(file) {
    if(importingDialogue)throw new Error('이미 대화팩을 설치 중입니다.');
    importingDialogue=true;
    try {const module=await import('./dialogue-store.mjs?v=finance1222-matchlive4-chat2');return await module.installDialogueFile(file,tx);}
    finally {importingDialogue=false;}
  }};
  window.legendApi = (path, body) => body === undefined ? call('get', { path }) : call('post', { path, body: JSON.stringify(body) });
  window.legendEngine = {
    boot(h) { Object.assign(hooks, h); startWorker(); },
    isReady: () => ready,
    slots: () => call('slots'),
    close: () => call('close'),
    exportText: () => call('get',{path:'save'},true),
    saveNow: () => call('saveNow'),
    load: slot => call('load', { slot }),
    create: (slot, body) => call('create', { slot, body: JSON.stringify(body) }),
    remove: slot => call('remove', { slot }),
    importSave: (text, slot) => call('import', { body: text, slot }),
    retire: () => call('retire'),
    archive: () => call('archive'),
    archiveDelete: id => call('archiveDelete', { id }),
  };

  // ================= IndexedDB =================
  let dbp = null;
  function open_(DB_NAME, STORES) {
    // 버전 숫자에 기대지 않고 연다: 필요한 저장소가 없을 때만 버전을 하나 올려 만든다.
    // 다른 탭·워커가 버전을 올리면 연결을 닫고 다음 요청 때 다시 연다(옛 캐시 파일과 섞여도 막히지 않게).
    const once = ver => new Promise((res, rej) => {
      const r = ver ? indexedDB.open(DB_NAME, ver) : indexedDB.open(DB_NAME);
      r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
      r.onblocked = () => {};
    });
    return (async () => {
      let d = await once();
      if (STORES.some(s => !d.objectStoreNames.contains(s))) { const v = d.version + 1; d.close(); d = await once(v); }
      return d;
    })();
  }
  function db() {
    return dbp ??= open_(DB_NAME, STORES).then(d => { d.onversionchange = () => { d.close(); dbp = null; }; return d; }, e => { dbp = null; throw e; });
  }
  async function tx(stores, mode, fn) {
    const d = await db();
    const list = Array.isArray(stores) ? stores : [stores];
    return new Promise((res, rej) => {
      const t = d.transaction(list, mode), req = fn(t.objectStore(list[0]), t);
      t.oncomplete = () => res(req?.result);
      t.onerror = t.onabort = () => rej(t.error || new Error('저장소 오류'));
    });
  }
  const getAllKV = store => tx(store, 'readonly', (s, t) => {
    const keys = s.getAllKeys(), vals = s.getAll();
    return { get result() { return keys.result.map((k, i) => [k, vals.result[i]]); } };
  });

  // ================= 얼굴 =================
  // 조회 순서: 사용자 사진(faceCustom) → 원본(faces) → 기본 실루엣
  let originals = new Set(), customs = new Set(), names = new Map();
  const urls = new Map();
  const urlAge = new Map();
  function touch(u) { urlAge.set(u, Date.now()); return u; }
  function pruneImages() {
    if (document.getElementById('storyPlayer')) return;
    const used = new Set(Array.from(document.images, img => img.src));
    for (const el of document.querySelectorAll('[style*="blob:"]')) {
      for (const m of el.getAttribute('style').matchAll(/blob:[^\s'"\)]+/g)) used.add(m[0]);
    }
    const now = Date.now();
    for (const [cache, limit] of [[urls, 160], [logoUrls, 100], [storyUrls, 12]]) {
      for (const [key,u] of cache) {
        if (!used.has(u) && now - (urlAge.get(u) || 0) > 30000 && (cache.size > limit || now - (urlAge.get(u) || 0) > 120000)) {
          URL.revokeObjectURL(u); cache.delete(key); urlAge.delete(u);
        }
      }
    }
    const live = new Set([...urls.values(), ...logoUrls.values(), ...storyUrls.values()]);
    for (const u of urlAge.keys()) if (!live.has(u)) urlAge.delete(u);
  }
  setInterval(pruneImages, 15000);

  async function loadIndex() {
    originals = new Set(await tx('faces', 'readonly', s => s.getAllKeys()));
    customs = new Set(await tx('faceCustom', 'readonly', s => s.getAllKeys()));
    const man = await tx('packfiles', 'readonly', s => s.get('manifest.csv'));
    names = man ? parseNames(await man.text()) : new Map();
    const npcMan = await tx('packfiles', 'readonly', s => s.get(NPC_MANIFEST));
    if (npcMan) for (const [k, v] of parseNames(await npcMan.text())) names.set(k, v);
    pool = (await tx('facepool', 'readonly', s => s.getAllKeys())).map(poolMeta).filter(Boolean).sort((a, b) => a.id < b.id ? -1 : 1);
    assigned = new Map(await getAllKV('faceAssign'));
  }

  // ---------- 생성 얼굴 풀 (LEGEND-generated-facepack: faces/{player|manager|coach}/{파일}.webp)
  // 파일 이름: player_{지역}NNN, coach_{지역}_{성별}_{나이대}NNN, manager_{지역}_{성별}_{나이대}NNN
  // 개인 국적의 지역 및 직책·성별을 일치시킨다. 기존 정상 배정은 유지한다.
  const NPC_MANIFEST = 'social-npc-manifest.csv', NPC_README = 'social-npc-README.txt';
  let pool = [], assigned = new Map();
  function poolMeta(id) {
    const m = String(id).match(/^(player|manager|coach)_([a-z]+)(?:_(male|female)_(young|middleage|old))?(\d+)$/);
    if (!m) return null;
    return { id, role: m[1], region: m[2], gender: m[3] || 'male', age: m[4] || 'young' };
  }
  function hashOf(str) { let h = 2166136261; for (const ch of String(str)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h; }
  function pick(list, key) { return list.length ? list[hashOf(key) % list.length].id : null; }
  function ageBand(age) { return age == null ? null : age < 40 ? 'young' : age < 60 ? 'middleage' : 'old'; }
  // 이 인물에게 어떤 풀 얼굴이 맞는가. 확정할 정보가 아직 없으면 { face, keep:false }
  const countryRegions = {"en": "europe", "sc": "europe", "es": "europe", "de": "europe", "it": "europe", "fr": "europe", "nl": "europe", "pt": "europe", "tr": "europe", "england": "europe", "scotland": "europe", "spain": "europe", "germany": "europe", "italy": "europe", "france": "europe", "netherlands": "europe", "portugal": "europe", "turkey": "europe", "albania": "europe", "armenia": "europe", "austria": "europe", "belgium": "europe", "bosnia herzegovina": "europe", "croatia": "europe", "cyprus": "europe", "czech republic": "europe", "denmark": "europe", "estonia": "europe", "fyr macedonia": "europe", "finland": "europe", "georgia": "europe", "greece": "europe", "hungary": "europe", "iceland": "europe", "ireland": "europe", "kosovo": "europe", "montenegro": "europe", "north macedonia": "europe", "northern ireland": "europe", "norway": "europe", "poland": "europe", "republic of ireland": "europe", "romania": "europe", "russia": "europe", "serbia": "europe", "slovakia": "europe", "slovenia": "europe", "sweden": "europe", "switzerland": "europe", "ukraine": "europe", "wales": "europe", "gb": "europe", "uk": "europe", "eng": "europe", "esp": "europe", "fra": "europe", "ger": "europe", "ita": "europe", "ned": "europe", "por": "europe", "sco": "europe", "tur": "europe", "kr": "asia", "jp": "asia", "cn": "asia", "th": "asia", "vn": "asia", "id": "asia", "my": "asia", "korea republic": "asia", "japan": "asia", "china": "asia", "thailand": "asia", "vietnam": "asia", "indonesia": "asia", "malaysia": "asia", "iran": "asia", "israel": "asia", "uzbekistan": "asia", "kor": "asia", "jpn": "asia", "chn": "asia", "in": "southasia", "pk": "southasia", "bd": "southasia", "lk": "southasia", "np": "southasia", "bt": "southasia", "mv": "southasia", "af": "southasia", "india": "southasia", "pakistan": "southasia", "bangladesh": "southasia", "sri lanka": "southasia", "nepal": "southasia", "bhutan": "southasia", "maldives": "southasia", "afghanistan": "southasia", "algeria": "africa", "burkina faso": "africa", "cameroon": "africa", "cape verde": "africa", "comoros": "africa", "dr congo": "africa", "egypt": "africa", "gabon": "africa", "gambia": "africa", "ghana": "africa", "guinea": "africa", "guinea bissau": "africa", "ivory coast": "africa", "kenya": "africa", "liberia": "africa", "mali": "africa", "morocco": "africa", "mozambique": "africa", "nigeria": "africa", "senegal": "africa", "sierra leone": "africa", "south africa": "africa", "togo": "africa", "tunisia": "africa", "zambia": "africa", "zimbabwe": "africa", "argentina": "latinamerica", "brazil": "latinamerica", "chile": "latinamerica", "colombia": "latinamerica", "costa rica": "latinamerica", "dominican republic": "latinamerica", "ecuador": "latinamerica", "honduras": "latinamerica", "jamaica": "latinamerica", "mexico": "latinamerica", "paraguay": "latinamerica", "uruguay": "latinamerica", "venezuela": "latinamerica", "ar": "latinamerica", "br": "latinamerica", "cl": "latinamerica", "co": "latinamerica", "mx": "latinamerica", "uy": "latinamerica", "cote d' ivoire": "africa", "côte d'ivoire": "africa"};
  function regionOf(nation) { return countryRegions[String(nation || '').trim().toLowerCase()] || null; }
  async function poolChoice(key) {
    if (!pool.length) return null;
    let info, role, gender, band;
    if (/^club-[0-9a-f]+-(youth|reserve|first)-\d+$/.test(key)) {
      info = typeof playerCache !== 'undefined' ? playerCache.get(key) : null;
      if (!info && typeof clubCache !== 'undefined') {
        const club = key.match(/^club-[0-9a-f]+/)[0];
        info = clubCache.get(club)?.roster?.find(p => p.id === key);
      }
      if (!info) { try { info = await api('player/' + key); } catch { return null; } }
      role = 'player'; gender = 'male';
    } else if (key.startsWith('CLUB_')) {
      info = data?.people_info?.[key.replace(/^CLUB_(club-[0-9a-f]+)_/, 'CLUB:$1:')];
      if (!info) return null;
      role = info.title === '감독' ? 'manager' : 'coach'; gender = info.sex === 'F' ? 'female' : 'male'; band = ageBand(info.age);
    } else return null;
    const region = regionOf(info.nation || info.country);
    if (!region) return null;
    const eligible = pool.filter(f => f.role === role && f.region === region && f.gender === gender);
    const old = assigned.get(key);
    if (eligible.some(f => f.id === old)) return old;
    const exact = eligible.filter(f => f.age === band);
    return pick(exact.length ? exact : eligible, key);
  }
  async function poolFace(key) {
    const face = await poolChoice(key);
    if (!face) return null;
    if (assigned.get(key) !== face) {
      assigned.set(key, face);
      await tx('faceAssign', 'readwrite', s => s.put(face, key));
    }
    return face;
  }
  function parseNames(csv) {
    const m = new Map();
    for (const line of csv.replace(/^﻿/, '').split(/\r?\n/).slice(1)) {
      const i = line.indexOf(',');
      if (i < 1) continue;
      const rest = line.slice(i + 1);
      const name = rest[0] === '"' ? rest.slice(1, rest.indexOf('"', 1)) : rest.split(',')[0];
      m.set(line.slice(0, i), name);
    }
    return m;
  }
  function lockedHero(id) {
    const state = typeof data !== 'undefined' ? data : null;
    return !!state?.story?.mode && (faceKey(id) === faceKey(state?.profile?.hero_id) || /^ST_PLAYER(?:_\d+)?$/.test(faceKey(id)));
  }
  // Avoid parallel decoding of the same portrait when multiple views use it.
  const inflight = new Map();
  const decodeQueue = [];
  let decoding = 0;
  function thumbnail(rec, max) {
    return new Promise(resolve => {
      const start = async () => {
        decoding++;
        try { resolve((await optimizePackImage(rec,max)).blob); }
        catch { resolve(rec.blob); }
        finally { decoding--; decodeQueue.shift()?.(); }
      };
      if (decoding < 2) start(); else decodeQueue.push(start);
    });
  }
  async function faceURL(id, age, canonical) {
    id = faceKey(id);
    const state = typeof data !== 'undefined' ? data : null;
    const info = state?.people_info?.[id] || Object.entries(state?.people_info || {}).find(([k]) => faceKey(k) === id)?.[1];
    if (id === faceKey(state?.profile?.hero_id) && state?.story?.mode) {
      canonical = 'ST_PLAYER'; age ??= state.player?.age;
    }
    age ??= info?.age ?? (typeof playerCache !== 'undefined' ? playerCache.get(id)?.age : undefined);
    canonical ??= info?.face_id !== id ? info?.face_id : undefined;
    const keys = legendFacePolicy.candidates(id, age, originals, canonical);
    let key = lockedHero(id) ? undefined : [id, ...keys].find(k => customs.has(k));
    let store = key ? 'faceCustom' : 'faces';
    if (!key) key = keys.find(k => originals.has(k));
    if (!key) {
      if (lockedHero(id)) return FALLBACK;
      key = await poolFace(id);
      if (!key) return FALLBACK;
      store = 'facepool';
    }
    const cacheKey = store + ':' + key;
    if (urls.has(cacheKey)) return touch(urls.get(cacheKey));
    if (inflight.has(cacheKey)) return inflight.get(cacheKey);
    const job = (async () => {
      const rec = await tx(store,'readonly',s=>s.get(key));
      if (!rec) return FALLBACK;
      const blob = await thumbnail(rec, store==='facepool' ? 384 : 512);
      if (inflight.get(cacheKey) !== job) return FALLBACK;
      const u = URL.createObjectURL(blob);
      urls.set(cacheKey,touch(u));
      return u;
    })();
    inflight.set(cacheKey,job);
    try { return await job; }
    finally { if (inflight.get(cacheKey) === job) inflight.delete(cacheKey); }
  }
  function forget(id) { forgetAll(); }
  function forgetAll() { inflight.clear(); for (const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); }
  async function hydrate(img) {
    if (img.dataset.loaded) return;
    img.dataset.loaded = '1';
    const key = img.dataset.face;
    try {
      const src = await faceURL(key);
      if (img.isConnected && img.dataset.face === key) img.src = src;
    } catch { img.src = FALLBACK; }
  }
  function rehydrate(id) {
    document.querySelectorAll('img[data-face]').forEach(img => {
      delete img.dataset.loaded; hydrate(img);
    });
  }
  new MutationObserver(list => {
    for (const m of list) for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      if (n.matches('img[data-face]')) hydrate(n);
      else n.querySelectorAll?.('img[data-face]:not([data-loaded])').forEach(hydrate);
    }
  }).observe(document.documentElement, { childList: true, subtree: true });

  const faceKey = legendFacePolicy.key;   // V36: real-player contacts use the player's own face
  window.faceKey = faceKey;
  window.facePortrait = (id, cls = 'face-thumb', name = '') =>
    `<img class="${cls} face" data-face="${escText(faceKey(id))}" data-name="${escText(name)}" src="${FALLBACK}" alt="">`;

  // 얼굴 사진을 누르면 수정 창 (관계 버블 안 사진은 버블 동작 우선)
  document.addEventListener('click', ev => {
    const img = ev.target.closest?.('img[data-face]');
    if (!img || img.closest('.bubble') || img.closest('.no-face-edit')) return;
    ev.preventDefault(); ev.stopPropagation();
    editFace(img.dataset.face, img.dataset.name);
  }, true);

  // 비율 유지, 768×768 안으로 축소, WebP 저장(기기가 WebP 저장을 못 하면 JPEG/PNG)
  async function shrink(file) {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, FACE_MAX / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close?.();
    let blob = await new Promise(r => c.toBlob(r, 'image/webp', 0.9));
    if (!blob || blob.type !== 'image/webp') blob = await new Promise(r => c.toBlob(r, file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.9));
    const ext = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg' }[blob.type] || 'jpg';
    return { blob, ext };
  }
  async function setCustom(id, blob, ext) {
    if (lockedHero(id)) return;
    const prev = await tx('faceCustom', 'readonly', s => s.get(id));
    const now = Date.now();
    await tx(['faceCustom', 'faceBackup'], 'readwrite', (s, t) => {
      if (prev) t.objectStore('faceBackup').put({ id, blob: prev.blob, ext: prev.ext, ts: prev.updated || now }, `${id}:${prev.updated || now}`);
      return s.put({ blob, ext, updated: now }, id);
    });
    customs.add(id); forget(id); rehydrate(id);
  }
  async function resetCustom(id) {
    if (lockedHero(id)) return;
    const prev = await tx('faceCustom', 'readonly', s => s.get(id));
    if (!prev) return;
    await tx(['faceCustom', 'faceBackup'], 'readwrite', (s, t) => {
      t.objectStore('faceBackup').put({ id, blob: prev.blob, ext: prev.ext, ts: prev.updated }, `${id}:${prev.updated}`);
      return s.delete(id);
    });
    customs.delete(id); forget(id); rehydrate(id);
  }
  function pickFiles(accept, multiple) {
    return new Promise(res => {
      const i = document.createElement('input');
      i.type = 'file'; if (accept) i.accept = accept; i.multiple = !!multiple;
      i.style.display = 'none';
      i.onchange = () => { res([...i.files]); i.remove(); };
      document.body.appendChild(i); i.click();
    });
  }
  function modalOpen(html) {
    const modal = document.getElementById('modal');
    modal.innerHTML = html;
    if (!modal.open) modal.showModal();
    return modal;
  }
  function editFace(id, name) {
    if (lockedHero(id)) return;
    id = faceKey(id);
    const title = name || names.get(id) || id;
    const modal = modalOpen(`<div class="face-edit"><img class="face-large no-face-edit" data-face="${escText(id)}" src="${FALLBACK}" alt="">
      <div><h2>얼굴 수정</h2><p>${escText(title)}<br><small>ID ${escText(id)} · ${customs.has(id) ? '사용자 사진' : originals.has(id) ? '원본 사진' : assigned.has(id) ? '랜덤 배정 얼굴' : '기본 실루엣'}</small></p>
      <p class="smalltext">사진을 고르면 이 기기의 얼굴 DB에 바로 저장됩니다. 원본 사진은 그대로 두고, 바꾼 사진은 백업됩니다.</p>
      <div class="actions"><button class="primary" id="faceNew">사진 선택</button>${customs.has(id) ? `<button id="faceReset">${originals.has(id) ? '원본 복원' : assigned.has(id) ? '배정 얼굴로' : '실루엣으로'}</button>` : ''}<button id="faceClose">닫기</button></div></div></div>`);
    modal.querySelector('#faceClose').onclick = () => modal.close();
    modal.querySelector('#faceNew').onclick = async () => {
      const [f] = await pickFiles('image/*');
      if (!f) return;
      if (f.size > 12 * 1048576) return alert('사진이 너무 큽니다 (12MB 이하)');
      try { const { blob, ext } = await shrink(f); await setCustom(id, blob, ext); modal.close(); }
      catch (e) { alert('사진을 읽지 못했습니다. HEIC 사진이면 JPEG로 바꿔 주세요.\n' + e.message); }
    };
    const reset = modal.querySelector('#faceReset');
    if (reset) reset.onclick = async () => { if (confirm('사용자 사진을 지우고 되돌릴까요? (지운 사진은 백업에 남습니다)')) { await resetCustom(id); modal.close(); } };
  }

  // 페이스팩 zip: LEGEND-facepack/portraits/{id}.* (원본), custom/{id}.* (사용자), backups/{id}/{ts}.* (백업), 그 외 파일
  async function optimizePackImage(rec, max, preserveType = false) {
    const bmp = await createImageBitmap(rec.blob);
    let canvas;
    try {
      const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
      if (scale === 1) return rec;
      canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bmp.width * scale));
      canvas.height = Math.max(1, Math.round(bmp.height * scale));
      canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
      const type = preserveType ? rec.blob.type : 'image/webp';
      if (!['image/webp','image/jpeg','image/png'].includes(type)) return rec;
      const blob = await new Promise(r => canvas.toBlob(r, type, 0.86));
      if (!blob || (preserveType && blob.type !== type)) return rec;
      if (!['image/webp','image/jpeg','image/png'].includes(blob.type)) return rec;
      return { ...rec, blob, ext: {'image/webp':'webp','image/jpeg':'jpg','image/png':'png'}[blob.type] };
    } finally { bmp.close?.(); if (canvas) canvas.width = canvas.height = 1; }
  }
  async function importFacepack() {
    const files = await pickFiles('', true);
    if (!files.length) return null;
    const orig = new Map(), cust = new Map(), back = [], extra = new Map(), pooled = new Map();
    for (const f of files) {
      if (f.size > 64 * 1048576) throw new Error('파일이 너무 큽니다 (64MB 이하)');
      const add = (path, blobOf) => {
        if (legendFacePolicy.storyPath(path)) return;
        const parts = path.split('/'), base = parts.pop(), m = base.match(/^(.+)\.(webp|png|jpe?g)$/i);
        const folder = parts.at(-1), parent = parts.at(-2);
        if (m && parent === 'faces' && poolMeta(m[1])) pooled.set(m[1], { blob: blobOf(m[2]), ext: m[2].toLowerCase() });
        else if (m && parent === 'backups' && FACE_ID.test(folder)) back.push({ id: folder, ts: Number(m[1]) || Date.now(), ext: m[2].toLowerCase(), blob: blobOf(m[2]) });
        else if (m && FACE_ID.test(m[1])) (folder === 'custom' ? cust : orig).set(m[1], { blob: blobOf(m[2]), ext: m[2].toLowerCase() });
        else if (!m && base && !parts.includes('portraits') && !/\.(sqlite|db|json)$/i.test(base)) extra.set(base, { blob: blobOf(null), parts });
      };
      if (/\.zip$/i.test(f.name) || f.type.includes('zip')) {
        const entries = fflate.unzipSync(new Uint8Array(await f.arrayBuffer()), { filter: e => !legendFacePolicy.storyPath(e.name) && !/\.(sqlite|db)$/i.test(e.name) });
        for (const [path, bytes] of Object.entries(entries)) {
          if (path.endsWith('/') || /(^|\/)(__MACOSX|\.)/.test(path) || path.includes('..')) continue;
          add(path, ext => new Blob([bytes], ext ? { type: IMG_EXT[ext.toLowerCase()] } : {}));
        }
      } else add(f.name, () => f);
    }
    if (!orig.size && !cust.size && !extra.size && !pooled.size) throw new Error('불러올 얼굴 사진이 없습니다. 파일 이름이 인물 ID여야 합니다(예: fifa-158023.webp).');
    // 생성 얼굴 풀 팩의 설명 파일은 따로 두지 않는다. 인간관계 NPC 팩의 manifest/README는 이름을 바꿔 보관(내보낼 때 다시 씀)
    const packExtra = new Map();
    if (!pooled.size) {
      const man = extra.get('manifest.csv');
      const head = man ? (await man.blob.text()).replace(/^\uFEFF/, '').split(/\r?\n/)[0].split(',') : [];
      const npc = ['job', 'path', 'appearance'].every(k => head.includes(k));  // 인간관계 NPC 팩 manifest
      for (const [name, v] of extra) packExtra.set(npc && name === 'manifest.csv' ? NPC_MANIFEST : npc && name === 'README.txt' ? NPC_README : name, v.blob);
    }
    for (const map of [orig, cust, pooled]) {
      for (const [id, rec] of map) {
        try { map.set(id, await optimizePackImage(rec, /^[A-Z]{3}\d{2}$/.test(id) ? 512 : 384)); } catch (_) { /* preserve original on unsupported decode */ }
      }
    }
    const dup = [...cust.keys()].filter(k => customs.has(k)).length;
    const overwrite = dup ? confirm(`이미 바꾼 얼굴 ${dup}개와 겹칩니다.\n확인: 파일의 사진으로 바꾸기\n취소: 지금 쓰는 사진 유지`) : true;
    let added = 0;
    await tx(['faces', 'faceCustom', 'faceBackup', 'packfiles', 'facepool'], 'readwrite', (s, t) => {
      for (const [id, v] of orig) { t.objectStore('faces').put(v, id); added++; }
      for (const [id, v] of cust) if (overwrite || !customs.has(id)) { t.objectStore('faceCustom').put({ ...v, updated: Date.now() }, id); added++; }
      for (const b of back) t.objectStore('faceBackup').put(b, `${b.id}:${b.ts}`);
      for (const [name, b] of packExtra) t.objectStore('packfiles').put(b, name);
      for (const [id, v] of pooled) { t.objectStore('facepool').put(v, id); added++; }
      return null;
    });
    forgetAll();
    await loadIndex();
    rehydrate();
    return { added, total: new Set([...originals, ...customs]).size, pool: pooled.size };
  }

  // 인간관계 NPC 페이스팩을 불러온 구조 그대로 내보낸다. 게임에서 바꾼 얼굴은 portraits/에 반영
  const NPC_ID = /^[A-Z]{3}\d{2}$/;
  async function exportNpcPack() {
    const man = await tx('packfiles', 'readonly', s => s.get(NPC_MANIFEST));
    const readme = await tx('packfiles', 'readonly', s => s.get(NPC_README));
    const ids = new Set([...originals, ...customs].filter(id => NPC_ID.test(id)));
    if (!ids.size) return null;
    const root = 'LEGEND-social-npc-facepack/', files = {}, ext = new Map();
    for (const id of [...ids].sort()) {
      const r = await tx(customs.has(id) ? 'faceCustom' : 'faces', 'readonly', s => s.get(id));
      if (!r) continue;
      ext.set(id, r.ext);
      files[`${root}portraits/${id}.${r.ext}`] = [new Uint8Array(await r.blob.arrayBuffer()), { level: 0 }];
    }
    if (man) {
      const lines = (await man.text()).replace(/^\uFEFF/, '').split(/\r?\n/);
      const head = lines[0].split(','), pi = head.indexOf('path'), si = head.indexOf('status');
      const out = [lines[0]];
      for (const line of lines.slice(1)) {
        if (!line.trim()) continue;
        const cells = line.split(','), id = cells[0];
        if (pi >= 0 && ext.has(id)) cells[pi] = `portraits/${id}.${ext.get(id)}`;
        if (si >= 0 && customs.has(id)) cells[si] = 'user_custom';
        out.push(cells.join(','));
      }
      files[root + 'manifest.csv'] = [new TextEncoder().encode('\uFEFF' + out.join('\n') + '\n'), { level: 6 }];
    }
    if (readme) files[root + 'README.txt'] = [new Uint8Array(await readme.arrayBuffer()), { level: 6 }];
    return new File([fflate.zipSync(files)], 'LEGEND-social-npc-facepack.zip', { type: 'application/zip' });
  }

  async function exportFacepack() {
    const files = {};
    const put = async (path, blob, level) => { files['LEGEND-facepack/' + path] = [new Uint8Array(await blob.arrayBuffer()), { level }]; };
    for (const [name, b] of await getAllKV('packfiles')) if (name !== NPC_MANIFEST && name !== NPC_README && !String(name).startsWith('dialogue-v1/') && !legendFacePolicy.storyPath(name)) await put(name, b, 6);
    for (const [id, r] of await getAllKV('faces')) await put(`portraits/${id}.${r.ext}`, r.blob, 0);
    for (const [id, r] of await getAllKV('faceCustom')) await put(`custom/${id}.${r.ext}`, r.blob, 0);
    for (const [, r] of await getAllKV('faceBackup')) await put(`backups/${r.id}/${r.ts}.${r.ext}`, r.blob, 0);
    return new File([fflate.zipSync(files)], 'LEGEND-facepack.zip', { type: 'application/zip' });
  }

  async function clearCustomFaces() {
    await tx('faceCustom', 'readwrite', s => s.clear());
    customs.clear(); forgetAll(); rehydrate();
  }

  // ================= 구단 로고 =================
  // 로고팩 zip: LEGEND-logopack/logos/{club_id}.(png|webp|jpg|svg), 사용자 변경분 custom/{club_id}.*
  let logoOrig = new Set(), logoCust = new Set();
  const logoUrls = new Map();
  const LOGO_EXT = { ...IMG_EXT, svg: 'image/svg+xml' };
  function shield(id, name) {
    let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const hue = h % 360, initials = String(name || '').replace(/^(FC|CF|AC|AS|SC|SL|SS|RCD|UD|CD|SD|RC|VfB|VfL|1\. ?FC|TSG|SV)\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 46"><path d="M20 1 38 7v15c0 12-8 19-18 23C10 41 2 34 2 22V7z" fill="hsl(${hue},28%,30%)" stroke="#d2ba91" stroke-width="1.6"/><text x="20" y="27" font-family="Arial,sans-serif" font-size="12" font-weight="700" fill="#efe3c8" text-anchor="middle">${escText(initials)}</text></svg>`;
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  }
  async function loadLogoIndex() {
    logoOrig = new Set(await tx('logos', 'readonly', s => s.getAllKeys()));
    logoCust = new Set(await tx('logoCustom', 'readonly', s => s.getAllKeys()));
  }
  async function logoURL(id, name) {
    if (logoUrls.has(id)) return touch(logoUrls.get(id));
    const store = logoCust.has(id) ? 'logoCustom' : logoOrig.has(id) ? 'logos' : null;
    if (!store) return shield(id, name);
    const rec = await tx(store, 'readonly', s => s.get(id));
    if (!rec) return shield(id, name);
    if (logoUrls.has(id)) return touch(logoUrls.get(id));
    const u = URL.createObjectURL(rec.blob);
    logoUrls.set(id, touch(u));
    return u;
  }
  async function hydrateLogo(img) {
    if (img.dataset.loaded) return;
    img.dataset.loaded = '1';
    img.src = await logoURL(img.dataset.logo, img.dataset.name);
  }
  function rehydrateLogos(id) {
    document.querySelectorAll('img[data-logo]').forEach(img => { if (id == null || img.dataset.logo === id) { delete img.dataset.loaded; hydrateLogo(img); } });
  }
  new MutationObserver(list => {
    for (const m of list) for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      if (n.matches('img[data-logo]')) hydrateLogo(n);
      else n.querySelectorAll?.('img[data-logo]:not([data-loaded])').forEach(hydrateLogo);
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
  window.clubLogo = (id, cls = 'logo-xs', name = '') =>
    `<img class="club-logo ${cls}" data-logo="${escText(id)}" data-name="${escText(name)}" src="${shield(id, name)}" alt="">`;
  // 큰 로고(구단 화면)를 누르면 로고 변경 창
  document.addEventListener('click', ev => {
    const img = ev.target.closest?.('img[data-logo].logo-edit');
    if (!img) return;
    ev.preventDefault(); ev.stopPropagation();
    editLogo(img.dataset.logo, img.dataset.name);
  }, true);
  function editLogo(id, name) {
    const modal = modalOpen(`<div class="face-edit"><img class="logo-large" data-logo="${escText(id)}" data-name="${escText(name)}" src="${shield(id, name)}" alt="">
      <div><h2>구단 로고</h2><p>${escText(name)}<br><small>ID ${escText(id)} · ${logoCust.has(id) ? '사용자 로고' : logoOrig.has(id) ? '로고팩' : '기본 문장'}</small></p>
      <p class="smalltext">이미지를 고르면 이 기기의 로고 DB에 바로 저장됩니다.</p>
      <div class="actions"><button class="primary" id="logoNew">이미지 선택</button>${logoCust.has(id) ? '<button id="logoReset">되돌리기</button>' : ''}<button id="logoClose">닫기</button></div></div></div>`);
    modal.querySelector('#logoClose').onclick = () => modal.close();
    modal.querySelector('#logoNew').onclick = async () => {
      const [f] = await pickFiles('image/*');
      if (!f) return;
      try {
        const keep = f.type === 'image/svg+xml' ? { blob: f, ext: 'svg' } : await shrinkTo(f, 256);
        await tx('logoCustom', 'readwrite', s => s.put({ ...keep, updated: Date.now() }, id));
        logoCust.add(id); revokeLogo(id); rehydrateLogos(id); modal.close();
      } catch (e) { alert('이미지를 읽지 못했습니다: ' + e.message); }
    };
    const reset = modal.querySelector('#logoReset');
    if (reset) reset.onclick = async () => { await tx('logoCustom', 'readwrite', s => s.delete(id)); logoCust.delete(id); revokeLogo(id); rehydrateLogos(id); modal.close(); };
  }
  function revokeLogo(id) { const u = logoUrls.get(id); if (u) URL.revokeObjectURL(u); logoUrls.delete(id); }
  async function shrinkTo(file, max) {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close?.();
    let blob = await new Promise(r => c.toBlob(r, 'image/webp', 0.92));
    if (!blob || blob.type !== 'image/webp') blob = await new Promise(r => c.toBlob(r, 'image/png'));
    return { blob, ext: blob.type === 'image/webp' ? 'webp' : 'png' };
  }
  async function importLogopack() {
    const files = await pickFiles('', true);
    if (!files.length) return null;
    const orig = new Map(), cust = new Map(), extra = new Map();
    const add = (path, blobOf) => {
      const parts = path.split('/'), base = parts.pop(), m = base.match(/^(.+)\.(webp|png|jpe?g|svg)$/i);
      if (m && FACE_ID.test(m[1])) (parts.at(-1) === 'custom' ? cust : orig).set(m[1], { blob: blobOf(m[2]), ext: m[2].toLowerCase() });
      else if (!m && base) extra.set(base, blobOf(null));
    };
    for (const f of files) {
      if (f.size > 64 * 1048576) throw new Error('파일이 너무 큽니다 (64MB 이하)');
      if (/\.zip$/i.test(f.name) || f.type.includes('zip')) {
        for (const [path, bytes] of Object.entries(fflate.unzipSync(new Uint8Array(await f.arrayBuffer())))) {
          if (path.endsWith('/') || /(^|\/)(__MACOSX|\.)/.test(path) || path.includes('..')) continue;
          add(path, ext => new Blob([bytes], ext ? { type: LOGO_EXT[ext.toLowerCase()] } : {}));
        }
      } else add(f.name, () => f);
    }
    if (!orig.size && !cust.size) throw new Error('불러올 로고가 없습니다. 파일 이름이 구단 ID여야 합니다(예: club-09c58af5e0ed.png).');
    await tx(['logos', 'logoCustom', 'logofiles'], 'readwrite', (s, t) => {
      for (const [id, v] of orig) t.objectStore('logos').put(v, id);
      for (const [id, v] of cust) t.objectStore('logoCustom').put({ ...v, updated: Date.now() }, id);
      for (const [name, b] of extra) t.objectStore('logofiles').put(b, name);
      return null;
    });
    for (const u of logoUrls.values()) URL.revokeObjectURL(u);
    logoUrls.clear();
    await loadLogoIndex();
    rehydrateLogos();
    return { added: orig.size + cust.size, total: new Set([...logoOrig, ...logoCust]).size };
  }
  async function exportLogopack() {
    const files = {};
    const put = async (path, blob, level) => { files['LEGEND-logopack/' + path] = [new Uint8Array(await blob.arrayBuffer()), { level }]; };
    for (const [name, b] of await getAllKV('logofiles')) await put(name, b, 6);
    for (const [id, r] of await getAllKV('logos')) await put(`logos/${id}.${r.ext}`, r.blob, 0);
    for (const [id, r] of await getAllKV('logoCustom')) await put(`custom/${id}.${r.ext}`, r.blob, 0);
    return new File([fflate.zipSync(files)], 'LEGEND-logopack.zip', { type: 'application/zip' });
  }
  window.legendLogos = {
    init: loadLogoIndex,
    count: () => new Set([...logoOrig, ...logoCust]).size,
    edit: editLogo,
    importPack: importLogopack,
    exportPack: async () => offerFile(await exportLogopack(), '로고팩 원본과 직접 바꾼 로고가 모두 들어 있습니다.'),
  };

  // ================= 선수 DB =================
  async function readWorldDbFile(file) {
    let bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
      const entries = fflate.unzipSync(bytes, { filter: f => /\.sqlite$/i.test(f.name) });
      const name = Object.keys(entries).find(n => /world_real\.sqlite$/i.test(n)) || Object.keys(entries)[0];
      if (!name) throw new Error('zip 안에 world_real.sqlite가 없습니다');
      bytes = entries[name];
    }
    if (new TextDecoder().decode(bytes.subarray(0, 15)) !== 'SQLite format 3') throw new Error('SQLite DB 파일이 아닙니다');
    return bytes;
  }
  window.legendWorldDb = {
    async import() {
      const [f] = await pickFiles('');
      if (!f) return false;
      const bytes = await readWorldDbFile(f);
      await tx('worlddb', 'readwrite', s => s.put(new Blob([bytes]), 'world_real.sqlite'));
      worker?.postMessage({ op: 'db-ready' });
      return true;
    },
  };

  // ================= 파일 저장 =================
  function offerFile(file, note = '') {
    const url = URL.createObjectURL(file);
    let canShare = false;
    try { canShare = !!navigator.canShare?.({ files: [file] }); } catch {}
    const modal = modalOpen(`<h2>파일 준비 완료</h2><p>${escText(file.name)} · ${(file.size / 1048576).toFixed(1)}MB</p>${note ? `<p class="smalltext">${escText(note)}</p>` : ''}
      <div class="actions">${canShare ? '<button class="primary" id="fileShare">공유 / 파일에 저장</button>' : ''}<a class="button" id="fileDl" href="${url}" download="${escText(file.name)}">다운로드</a><button id="fileClose">닫기</button></div>`);
    modal.querySelector('#fileClose').onclick = () => { modal.close(); setTimeout(() => URL.revokeObjectURL(url), 60000); };
    const sh = modal.querySelector('#fileShare');
    if (sh) sh.onclick = () => navigator.share({ files: [file] }).catch(e => { if (e.name !== 'AbortError') alert('공유 실패: ' + e.message + '\n다운로드 버튼을 써 주세요.'); });
  }

  // ================= 스토리 이미지 팩 (V37) =================
  // packfiles 저장소에 'story/assets/cg/파일', 'story/assets/portraits/파일' 키로 둔다(저장소 구조 변경 없음).
  // 공개 저장소에는 CG·프로필 사진을 올리지 않고, 이 기기에 불러온 팩에서만 읽는다.
  const STORY_KEY = /(?:^|\/)(assets\/(?:cg|portraits)\/[^/]+\.(?:webp|png|jpe?g))$/i;
  // 스토리 데이터(대본·이벤트·인물 JSON): zip 안 data/ 폴더 → 'storydata/<data 아래 경로>' (엔진이 다음 실행 때 읽음)
  const STORY_DATA = /(?:^|\/)data\/((?:[\w\-. ]+\/)*[\w\-. ]+\.(?:json|md))$/i;
  const storyUrls = new Map();
  async function storyKeys(prefix = 'story/') {
    return (await tx('packfiles', 'readonly', s => s.getAllKeys())).filter(k => typeof k === 'string' && k.startsWith(prefix));
  }
  window.legendStoryFiles = {
    async importPack() {
      const files = await pickFiles('', true);
      if (!files.length) return null;
      const found = new Map();
      for (const f of files) {
        if (f.size > 200 * 1048576) throw new Error('파일이 너무 큽니다 (200MB 이하)');
        const take = (path, blob) => {
          const m = path.match(STORY_KEY);
          if (m && !path.includes('..') && !/(^|\/)(__MACOSX|\.)/.test(path)) found.set('story/' + m[1].replace(/^Assets/i, 'assets'), blob);
        };
        if (/\.zip$/i.test(f.name) || f.type.includes('zip')) {
          const entries = fflate.unzipSync(new Uint8Array(await f.arrayBuffer()), { filter: e => STORY_KEY.test(e.name) || STORY_DATA.test(e.name) });
          for (const [path, bytes] of Object.entries(entries)) {
            const ext = path.split('.').pop().toLowerCase();
            const dm = path.match(STORY_DATA);
            if (dm && !STORY_KEY.test(path)) {
              if (!path.includes('..') && !/(^|\/)(__MACOSX|\.)/.test(path) && !dm[1].startsWith('review/')) found.set('storydata/' + dm[1], new Blob([bytes], { type: 'application/json' }));
              continue;
            }
            take(path, new Blob([bytes], { type: IMG_EXT[ext] || 'application/octet-stream' }));
          }
        } else take('assets/' + (/^(?:VV|AR|CC|IN|MY|LP|BC|LM|T|D|F|X)\d/i.test(f.name) ? 'cg/' : 'portraits/') + f.name, f);
      }
      if (!found.size) throw new Error('스토리 파일이 없습니다. zip 안에 data/(대본·이벤트) 또는 assets/cg/·assets/portraits/(그림) 폴더가 있어야 합니다.');
      for (const [key, blob] of found) {
        if (!key.startsWith('story/')) continue;
        try { found.set(key, (await optimizePackImage({blob}, /\/portraits\//i.test(key) ? 512 : 1280, true)).blob); } catch (_) {}
      }
      const dataFiles = [...found.keys()].filter(k => k.startsWith('storydata/')).length;
      await tx('packfiles', 'readwrite', s => {
        if (dataFiles) {   // 데이터는 한 묶음으로 바꾼다(이전 팩의 남은 파일이 섞이지 않게)
          const all = s.getAllKeys();
          all.onsuccess = () => { for (const k of all.result) if (typeof k === 'string' && k.startsWith('storydata/') && !found.has(k)) s.delete(k); };
        }
        for (const [k, b] of found) s.put(b, k);
        return null;
      });
      for (const u of storyUrls.values()) URL.revokeObjectURL(u);
      storyUrls.clear();
      return { added: found.size - dataFiles, data: dataFiles, total: (await storyKeys()).length };
    },
    async exportPack() {
      const files = {};
      for (const k of await storyKeys()) {
        const b = await tx('packfiles', 'readonly', s => s.get(k));
        if (b) files['LEGEND-story-pack/' + k.slice(6)] = [new Uint8Array(await b.arrayBuffer()), { level: 0 }];
      }
      for (const k of await storyKeys('storydata/')) {
        const b = await tx('packfiles', 'readonly', s => s.get(k));
        if (b) files['LEGEND-story-pack/data/' + k.slice(10)] = [new Uint8Array(await b.arrayBuffer()), { level: 6 }];
      }
      if (!Object.keys(files).length) return null;
      return new File([fflate.zipSync(files)], 'LEGEND-story-pack.zip', { type: 'application/zip' });
    },
    async url(path) {
      if (!path) return null;
      if (storyUrls.has(path)) return touch(storyUrls.get(path));
      const b = await tx('packfiles', 'readonly', s => s.get('story/' + path)).catch(() => null);
      if (!b) return null;
      if (storyUrls.has(path)) return touch(storyUrls.get(path));
      const u = URL.createObjectURL(b);
      storyUrls.set(path, touch(u));
      return u;
    },
    keys: async () => (await storyKeys()).map(k => k.slice(6)),
    dataCount: async () => (await storyKeys('storydata/')).length,
    async clear() {
      const keys = [...await storyKeys(), ...await storyKeys('storydata/')];
      await tx('packfiles', 'readwrite', s => { for (const k of keys) s.delete(k); return null; });
      for (const u of storyUrls.values()) URL.revokeObjectURL(u);
      storyUrls.clear();
      return keys.length;
    },
  };

  window.legendFaces = {
    init: loadIndex,
    url: faceURL,
    count: () => new Set([...originals, ...customs]).size,
    customCount: () => customs.size,
    poolCount: () => pool.length,
    rehydrate: () => rehydrate(),
    poolSummary: () => pool.reduce((m, f) => (m[f.role] = (m[f.role] || 0) + 1, m), {}),
    npcCount: () => new Set([...originals, ...customs].filter(id => NPC_ID.test(id))).size,
    npcCustomCount: () => [...customs].filter(id => NPC_ID.test(id)).length,
    exportNpcPack: async () => {
      const f = await exportNpcPack();
      if (!f) return alert('저장된 인간관계 NPC 얼굴이 없습니다.');
      offerFile(f, '인간관계 NPC 얼굴팩입니다. 게임에서 바꾼 얼굴이 portraits/에 들어 있습니다.');
    },
    clearPool: async () => { await tx(['facepool', 'faceAssign'], 'readwrite', (s, t) => { s.clear(); t.objectStore('faceAssign').clear(); return null; }); forgetAll(); await loadIndex(); rehydrate(); },
    edit: editFace,
    importPack: importFacepack,
    exportPack: async () => offerFile(await exportFacepack(), '원본·사용자 사진·백업이 모두 들어 있습니다. 새 기기나 다시 설치한 뒤 이 파일을 불러오면 됩니다.'),
    clearCustom: clearCustomFaces,
    offerFile,
    pickFiles,
  };
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
})();
