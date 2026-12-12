// LEGEND 웹 실행용 보조 스크립트
// 1) 엔진 워커와의 통신(legendApi)  2) 얼굴 DB(IndexedDB) 불러오기·수정·내보내기  3) 파일 저장(공유 시트)
'use strict';
(function () {
  const DB_NAME = 'legend-db', DB_VER = 2;
  const STORES = ['save', 'faces', 'packfiles', 'worlddb'];
  const FACE_ID = /^[A-Za-z0-9_-]{1,80}$/;
  const IMG_EXT = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
  const FALLBACK = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#293747"/><circle cx="60" cy="42" r="23" fill="#8494a5"/><path d="M14 120v-12a46 46 0 0 1 92 0v12z" fill="#8494a5"/></svg>');

  // ---------- 엔진 워커 ----------
  let worker, seq = 0;
  const waiting = new Map();
  const readyHooks = { progress: () => {}, ready: () => {}, fatal: () => {}, needDb: () => {} };
  function startWorker() {
    worker = new Worker('app/worker.mjs', { type: 'module' });
    worker.onmessage = ev => {
      const m = ev.data;
      if (m.type === 'reply') { const w = waiting.get(m.id); waiting.delete(m.id); w && w(m); }
      else if (m.type === 'progress') readyHooks.progress(m.msg);
      else if (m.type === 'ready') readyHooks.ready();
      else if (m.type === 'fatal') readyHooks.fatal(m.msg);
      else if (m.type === 'need-db') readyHooks.needDb();
    };
    worker.onerror = e => readyHooks.fatal(e.message || '엔진 실행 오류');
  }
  function call(op, path, body) {
    return new Promise((res, rej) => {
      const id = ++seq;
      waiting.set(id, m => {
        let j;
        try { j = JSON.parse(m.text); } catch { return rej(new Error('엔진 응답 오류')); }
        m.status === 200 ? res(j) : rej(new Error(j.error || m.status));
      });
      worker.postMessage({ id, op, path, body });
    });
  }
  window.legendApi = (path, body) => body === undefined ? call('get', path) : call('post', path, JSON.stringify(body));
  window.legendImportSave = text => call('import', 'import', text);
  window.legendBoot = hooks => { Object.assign(readyHooks, hooks); startWorker(); };

  // ---------- IndexedDB ----------
  let dbp = null;
  function db() {
    return dbp ??= new Promise((res, rej) => {
      const r = indexedDB.open(DB_NAME, DB_VER);
      r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  async function tx(store, mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode), req = fn(t.objectStore(store));
      t.oncomplete = () => res(req?.result);
      t.onerror = t.onabort = () => rej(t.error || new Error('저장소 오류'));
    });
  }

  // ---------- 얼굴 ----------
  let faceIds = new Set();
  const urls = new Map();
  let names = new Map();

  async function loadIndex() {
    faceIds = new Set(await tx('faces', 'readonly', s => s.getAllKeys()));
    const man = await tx('packfiles', 'readonly', s => s.get('manifest.csv'));
    names = man ? parseNames(await man.text()) : new Map();
  }
  function parseNames(csv) {
    const m = new Map();
    for (const line of csv.replace(/^﻿/, '').split(/\r?\n/).slice(1)) {
      const i = line.indexOf(','), id = line.slice(0, i);
      if (i < 1) continue;
      let rest = line.slice(i + 1), name;
      if (rest[0] === '"') { const e = rest.indexOf('"', 1); name = rest.slice(1, e); } else name = rest.split(',')[0];
      m.set(id, name);
    }
    return m;
  }
  async function faceURL(id) {
    if (!faceIds.has(id)) return FALLBACK;
    if (urls.has(id)) return urls.get(id);
    const rec = await tx('faces', 'readonly', s => s.get(id));
    if (!rec) { faceIds.delete(id); return FALLBACK; }
    const u = URL.createObjectURL(rec.blob);
    urls.set(id, u);
    return u;
  }
  function forget(id) { const u = urls.get(id); if (u) URL.revokeObjectURL(u); urls.delete(id); }
  function refreshFace(id) {
    document.querySelectorAll('img[data-face]').forEach(img => { if (img.dataset.face === id) { delete img.dataset.loaded; hydrate(img); } });
  }
  async function hydrate(img) {
    if (img.dataset.loaded) return;
    img.dataset.loaded = '1';
    img.src = await faceURL(img.dataset.face);
  }
  function hydrateAll(root = document) { root.querySelectorAll?.('img[data-face]:not([data-loaded])').forEach(hydrate); }
  new MutationObserver(list => { for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1) { n.matches?.('img[data-face]') ? hydrate(n) : hydrateAll(n); } })
    .observe(document.documentElement, { childList: true, subtree: true });

  window.facePortrait = (id, cls = 'face-thumb', name = '') =>
    `<img class="${cls} face" data-face="${encodeURIComponent(id)}" data-name="${String(name).replace(/[&<>"']/g, '')}" src="${FALLBACK}" alt="" loading="lazy">`;
  document.addEventListener('click', ev => {
    const img = ev.target.closest?.('img[data-face]');
    if (!img || img.closest('.bubble')) return;
    ev.preventDefault(); ev.stopPropagation();
    editFace(decodeURIComponent(img.dataset.face), img.dataset.name);
  }, true);

  // 사진을 512px 이내로 줄여 저장(투명 PNG는 PNG 유지)
  async function shrink(file) {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 512 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close?.();
    const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const blob = await new Promise(r => c.toBlob(r, type, 0.9));
    return { blob, ext: type === 'image/png' ? 'png' : 'jpg' };
  }
  async function putFace(id, blob, ext) {
    await tx('faces', 'readwrite', s => s.put({ blob, ext, updated: Date.now() }, id));
    faceIds.add(id); forget(id); refreshFace(id);
  }
  async function deleteFace(id) {
    await tx('faces', 'readwrite', s => s.delete(id));
    faceIds.delete(id); forget(id); refreshFace(id);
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

  function editFace(id, name) {
    const modal = document.getElementById('modal');
    const title = name || names.get(id) || id;
    const has = faceIds.has(id);
    modal.innerHTML = `<div class="face-edit"><img class="face-large" data-face="${encodeURIComponent(id)}" src="${FALLBACK}" alt="">
      <div><h2>얼굴 수정</h2><p>${title.replace(/[&<>]/g, '')}<br><small>ID ${id}</small></p>
      <p class="smalltext">사진을 고르면 이 기기의 얼굴 DB에 바로 저장됩니다.</p>
      <div class="actions"><button class="primary" id="faceNew">사진 선택</button>${has ? '<button id="faceDel">실루엣으로</button>' : ''}<button id="faceClose">닫기</button></div></div></div>`;
    modal.querySelector('#faceClose').onclick = () => modal.close();
    modal.querySelector('#faceNew').onclick = async () => {
      const [f] = await pickFiles('image/*');
      if (!f) return;
      try { const { blob, ext } = await shrink(f); await putFace(id, blob, ext); modal.close(); }
      catch (e) { alert('사진을 읽지 못했습니다: ' + e.message); }
    };
    const del = modal.querySelector('#faceDel');
    if (del) del.onclick = async () => { if (confirm('이 얼굴 사진을 지울까요?')) { await deleteFace(id); modal.close(); } };
    if (!modal.open) modal.showModal();
  }

  // 페이스팩 불러오기: zip(LEGEND-facepack 구조) 또는 사진 여러 장(파일 이름 = ID)
  async function importFacepack() {
    const files = await pickFiles('.zip,application/zip,image/*', true);
    if (!files.length) return null;
    const imgs = new Map(), extra = new Map();
    for (const f of files) {
      if (/\.zip$/i.test(f.name) || f.type.includes('zip')) {
        const entries = fflate.unzipSync(new Uint8Array(await f.arrayBuffer()));
        for (const [path, bytes] of Object.entries(entries)) {
          if (path.endsWith('/') || /(^|\/)(__MACOSX|\.)/.test(path)) continue;
          const base = path.split('/').pop(), m = base.match(/^(.+)\.(webp|png|jpe?g)$/i);
          if (m && FACE_ID.test(m[1])) imgs.set(m[1], { blob: new Blob([bytes], { type: IMG_EXT[m[2].toLowerCase()] }), ext: m[2].toLowerCase() });
          else if (!m && !path.includes('/portraits/')) extra.set(base, new Blob([bytes]));
        }
      } else {
        const m = f.name.match(/^(.+)\.(webp|png|jpe?g)$/i);
        if (m && FACE_ID.test(m[1])) imgs.set(m[1], { blob: f, ext: m[2].toLowerCase() });
      }
    }
    if (!imgs.size && !extra.size) { alert('불러올 얼굴 사진이 없습니다. 파일 이름이 선수 ID여야 합니다(예: fifa-158023.webp).'); return null; }
    const dup = [...imgs.keys()].filter(k => faceIds.has(k)).length;
    const overwrite = dup ? confirm(`이미 있는 얼굴 ${dup}개와 겹칩니다.\n확인: 새 사진으로 덮어쓰기\n취소: 기존(수정한) 사진 유지`) : true;
    let added = 0;
    const d = await db();
    await new Promise((res, rej) => {
      const t = d.transaction(['faces', 'packfiles'], 'readwrite'), fs = t.objectStore('faces'), ps = t.objectStore('packfiles');
      for (const [id, v] of imgs) if (overwrite || !faceIds.has(id)) { fs.put({ blob: v.blob, ext: v.ext, updated: Date.now() }, id); added++; }
      for (const [name, b] of extra) ps.put(b, name);
      t.oncomplete = res; t.onerror = t.onabort = () => rej(t.error);
    });
    for (const u of urls.values()) URL.revokeObjectURL(u);
    urls.clear();
    await loadIndex();
    document.querySelectorAll('img[data-face]').forEach(i => { delete i.dataset.loaded; hydrate(i); });
    return { added, total: faceIds.size };
  }

  async function exportFacepack() {
    const d = await db();
    const [keys, recs, pkKeys, pkVals] = await new Promise((res, rej) => {
      const t = d.transaction(['faces', 'packfiles'], 'readonly'), out = [];
      const a = t.objectStore('faces').getAllKeys(), b = t.objectStore('faces').getAll(), c = t.objectStore('packfiles').getAllKeys(), e = t.objectStore('packfiles').getAll();
      t.oncomplete = () => res([a.result, b.result, c.result, e.result]);
      t.onerror = () => rej(t.error);
    });
    const files = {};
    for (let i = 0; i < pkKeys.length; i++) files['LEGEND-facepack/' + pkKeys[i]] = [new Uint8Array(await pkVals[i].arrayBuffer()), { level: 6 }];
    for (let i = 0; i < keys.length; i++) files[`LEGEND-facepack/portraits/${keys[i]}.${recs[i].ext}`] = [new Uint8Array(await recs[i].blob.arrayBuffer()), { level: 0 }];
    const zip = fflate.zipSync(files);
    return new File([zip], 'LEGEND-facepack.zip', { type: 'application/zip' });
  }

  async function clearFaces() {
    await tx('faces', 'readwrite', s => s.clear());
    for (const u of urls.values()) URL.revokeObjectURL(u);
    urls.clear(); faceIds.clear();
    document.querySelectorAll('img[data-face]').forEach(i => { delete i.dataset.loaded; hydrate(i); });
  }

  // 만든 파일을 아이폰 '파일' 앱 등에 저장: 공유 시트(가능하면) 또는 다운로드
  function offerFile(file, note = '') {
    const modal = document.getElementById('modal');
    const url = URL.createObjectURL(file);
    const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    modal.innerHTML = `<h2>파일 준비 완료</h2><p>${file.name} · ${(file.size / 1048576).toFixed(1)}MB</p>${note ? `<p class="smalltext">${note}</p>` : ''}
      <div class="actions">${canShare ? '<button class="primary" id="fileShare">공유 / 파일에 저장</button>' : ''}<a class="button" id="fileDl" href="${url}" download="${file.name}">다운로드</a><button id="fileClose">닫기</button></div>`;
    const close = () => { modal.close(); setTimeout(() => URL.revokeObjectURL(url), 60000); };
    modal.querySelector('#fileClose').onclick = close;
    const sh = modal.querySelector('#fileShare');
    if (sh) sh.onclick = () => navigator.share({ files: [file] }).catch(e => { if (e.name !== 'AbortError') alert('공유 실패: ' + e.message + '\n다운로드 버튼을 써 주세요.'); });
    if (!modal.open) modal.showModal();
  }

  // ---------- 선수 DB (world_real.sqlite) ----------
  // .sqlite 파일 또는 그 파일이 든 zip을 받아 SQLite 파일인지 확인한 뒤 기기에 저장한다.
  const SQLITE_MAGIC = 'SQLite format 3';
  async function readWorldDbFile(file) {
    let bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
      const entries = fflate.unzipSync(bytes, { filter: f => /\.sqlite$/i.test(f.name) });
      const name = Object.keys(entries).find(n => /world_real\.sqlite$/i.test(n)) || Object.keys(entries)[0];
      if (!name) throw new Error('zip 안에 world_real.sqlite가 없습니다');
      bytes = entries[name];
    }
    if (new TextDecoder().decode(bytes.subarray(0, 15)) !== SQLITE_MAGIC) throw new Error('SQLite DB 파일이 아닙니다');
    return bytes;
  }
  async function importWorldDb() {
    const [f] = await pickFiles('');
    if (!f) return false;
    const bytes = await readWorldDbFile(f);
    await tx('worlddb', 'readwrite', s => s.put(new Blob([bytes]), 'world_real.sqlite'));
    if (worker) worker.postMessage({ op: 'db-ready' });
    return true;
  }
  window.legendWorldDb = {
    import: importWorldDb,
    has: async () => !!(await tx('worlddb', 'readonly', s => s.getKey('world_real.sqlite'))),
  };

  window.legendFaces = {
    init: loadIndex,
    count: () => faceIds.size,
    edit: editFace,
    importPack: importFacepack,
    exportPack: async () => offerFile(await exportFacepack(), '수정한 얼굴까지 모두 들어 있습니다. 다른 기기나 새로 설치한 뒤에는 이 파일을 다시 불러오면 됩니다.'),
    clear: clearFaces,
    offerFile,
    pickFiles,
  };
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
})();
