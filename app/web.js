// LEGEND 웹 실행용 보조 스크립트 (화면 쪽)
// 1) 엔진 워커 통신  2) 얼굴 DB  3) 선수 DB 불러오기  4) 파일 저장(공유 시트)
'use strict';
(function () {
  // IndexedDB 스키마: app/idb.mjs 와 같게 유지할 것
  const DB_NAME = 'legend-db', DB_VER = 3;
  const STORES = ['save', 'slots', 'archive', 'faces', 'faceCustom', 'faceBackup', 'packfiles', 'worlddb'];
  const FACE_ID = /^[A-Za-z0-9_-]{1,80}$/;
  const IMG_EXT = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
  const FACE_MAX = 768;
  const FALLBACK = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#293747"/><circle cx="60" cy="42" r="23" fill="#8494a5"/><path d="M14 120v-12a46 46 0 0 1 92 0v12z" fill="#8494a5"/></svg>');
  const escText = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ================= 엔진 워커 =================
  let worker, seq = 0, ready = false;
  const waiting = new Map();
  const hooks = { progress() {}, ready() {}, fatal() {}, needDb() {} };

  function startWorker() {
    worker = new Worker('app/worker.mjs', { type: 'module' });
    worker.onmessage = ev => {
      const m = ev.data;
      if (m.type === 'reply') { const w = waiting.get(m.id); waiting.delete(m.id); w && w(m); }
      else if (m.type === 'progress') hooks.progress(m.msg);
      else if (m.type === 'ready') { ready = true; hooks.ready(); }
      else if (m.type === 'fatal') hooks.fatal(m.msg);
      else if (m.type === 'need-db') hooks.needDb();
    };
    worker.onerror = e => hooks.fatal(e.message || '엔진 실행 오류');
  }
  function call(op, payload = {}) {
    return new Promise((res, rej) => {
      const id = ++seq;
      waiting.set(id, m => {
        let j;
        try { j = JSON.parse(m.text); } catch { return rej(new Error('엔진 응답 오류')); }
        m.status === 200 ? res(j) : rej(new Error(j.error || m.status));
      });
      worker.postMessage({ id, op, ...payload });
    });
  }
  window.legendApi = (path, body) => body === undefined ? call('get', { path }) : call('post', { path, body: JSON.stringify(body) });
  window.legendEngine = {
    boot(h) { Object.assign(hooks, h); startWorker(); },
    isReady: () => ready,
    slots: () => call('slots'),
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
  function db() {
    return dbp ??= new Promise((res, rej) => {
      const r = indexedDB.open(DB_NAME, DB_VER);
      r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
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

  async function loadIndex() {
    originals = new Set(await tx('faces', 'readonly', s => s.getAllKeys()));
    customs = new Set(await tx('faceCustom', 'readonly', s => s.getAllKeys()));
    const man = await tx('packfiles', 'readonly', s => s.get('manifest.csv'));
    names = man ? parseNames(await man.text()) : new Map();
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
  async function faceURL(id) {
    if (urls.has(id)) return urls.get(id);
    const store = customs.has(id) ? 'faceCustom' : originals.has(id) ? 'faces' : null;
    if (!store) return FALLBACK;
    const rec = await tx(store, 'readonly', s => s.get(id));
    if (!rec) return FALLBACK;
    const u = URL.createObjectURL(rec.blob);
    urls.set(id, u);
    return u;
  }
  function forget(id) { const u = urls.get(id); if (u) URL.revokeObjectURL(u); urls.delete(id); }
  function forgetAll() { for (const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); }
  async function hydrate(img) {
    if (img.dataset.loaded) return;
    img.dataset.loaded = '1';
    img.src = await faceURL(img.dataset.face);
  }
  function rehydrate(id) {
    document.querySelectorAll('img[data-face]').forEach(img => {
      if (id == null || img.dataset.face === id) { delete img.dataset.loaded; hydrate(img); }
    });
  }
  new MutationObserver(list => {
    for (const m of list) for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      if (n.matches('img[data-face]')) hydrate(n);
      else n.querySelectorAll?.('img[data-face]:not([data-loaded])').forEach(hydrate);
    }
  }).observe(document.documentElement, { childList: true, subtree: true });

  window.facePortrait = (id, cls = 'face-thumb', name = '') =>
    `<img class="${cls} face" data-face="${escText(id)}" data-name="${escText(name)}" src="${FALLBACK}" alt="">`;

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
    const prev = await tx('faceCustom', 'readonly', s => s.get(id));
    const now = Date.now();
    await tx(['faceCustom', 'faceBackup'], 'readwrite', (s, t) => {
      if (prev) t.objectStore('faceBackup').put({ id, blob: prev.blob, ext: prev.ext, ts: prev.updated || now }, `${id}:${prev.updated || now}`);
      return s.put({ blob, ext, updated: now }, id);
    });
    customs.add(id); forget(id); rehydrate(id);
  }
  async function resetCustom(id) {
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
    const title = name || names.get(id) || id;
    const modal = modalOpen(`<div class="face-edit"><img class="face-large no-face-edit" data-face="${escText(id)}" src="${FALLBACK}" alt="">
      <div><h2>얼굴 수정</h2><p>${escText(title)}<br><small>ID ${escText(id)} · ${customs.has(id) ? '사용자 사진' : originals.has(id) ? '원본 사진' : '기본 실루엣'}</small></p>
      <p class="smalltext">사진을 고르면 이 기기의 얼굴 DB에 바로 저장됩니다. 원본 사진은 그대로 두고, 바꾼 사진은 백업됩니다.</p>
      <div class="actions"><button class="primary" id="faceNew">사진 선택</button>${customs.has(id) ? `<button id="faceReset">${originals.has(id) ? '원본 복원' : '실루엣으로'}</button>` : ''}<button id="faceClose">닫기</button></div></div></div>`);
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
  async function importFacepack() {
    const files = await pickFiles('', true);
    if (!files.length) return null;
    const orig = new Map(), cust = new Map(), back = [], extra = new Map();
    for (const f of files) {
      if (f.size > 64 * 1048576) throw new Error('파일이 너무 큽니다 (64MB 이하)');
      const add = (path, blobOf, ext) => {
        const parts = path.split('/'), base = parts.pop(), m = base.match(/^(.+)\.(webp|png|jpe?g)$/i);
        const folder = parts.at(-1), parent = parts.at(-2);
        if (m && parent === 'backups' && FACE_ID.test(folder)) back.push({ id: folder, ts: Number(m[1]) || Date.now(), ext: m[2].toLowerCase(), blob: blobOf(m[2]) });
        else if (m && FACE_ID.test(m[1])) (folder === 'custom' ? cust : orig).set(m[1], { blob: blobOf(m[2]), ext: m[2].toLowerCase() });
        else if (!m && base && !parts.includes('portraits')) extra.set(base, blobOf(null));
      };
      if (/\.zip$/i.test(f.name) || f.type.includes('zip')) {
        const entries = fflate.unzipSync(new Uint8Array(await f.arrayBuffer()));
        for (const [path, bytes] of Object.entries(entries)) {
          if (path.endsWith('/') || /(^|\/)(__MACOSX|\.)/.test(path) || path.includes('..')) continue;
          add(path, ext => new Blob([bytes], ext ? { type: IMG_EXT[ext.toLowerCase()] } : {}));
        }
      } else add(f.name, () => f);
    }
    if (!orig.size && !cust.size && !extra.size) throw new Error('불러올 얼굴 사진이 없습니다. 파일 이름이 인물 ID여야 합니다(예: fifa-158023.webp).');
    const dup = [...cust.keys()].filter(k => customs.has(k)).length;
    const overwrite = dup ? confirm(`이미 바꾼 얼굴 ${dup}개와 겹칩니다.\n확인: 파일의 사진으로 바꾸기\n취소: 지금 쓰는 사진 유지`) : true;
    let added = 0;
    await tx(['faces', 'faceCustom', 'faceBackup', 'packfiles'], 'readwrite', (s, t) => {
      for (const [id, v] of orig) { t.objectStore('faces').put(v, id); added++; }
      for (const [id, v] of cust) if (overwrite || !customs.has(id)) { t.objectStore('faceCustom').put({ ...v, updated: Date.now() }, id); added++; }
      for (const b of back) t.objectStore('faceBackup').put(b, `${b.id}:${b.ts}`);
      for (const [name, b] of extra) t.objectStore('packfiles').put(b, name);
      return null;
    });
    forgetAll();
    await loadIndex();
    rehydrate();
    return { added, total: new Set([...originals, ...customs]).size };
  }

  async function exportFacepack() {
    const files = {};
    const put = async (path, blob, level) => { files['LEGEND-facepack/' + path] = [new Uint8Array(await blob.arrayBuffer()), { level }]; };
    for (const [name, b] of await getAllKV('packfiles')) await put(name, b, 6);
    for (const [id, r] of await getAllKV('faces')) await put(`portraits/${id}.${r.ext}`, r.blob, 0);
    for (const [id, r] of await getAllKV('faceCustom')) await put(`custom/${id}.${r.ext}`, r.blob, 0);
    for (const [, r] of await getAllKV('faceBackup')) await put(`backups/${r.id}/${r.ts}.${r.ext}`, r.blob, 0);
    return new File([fflate.zipSync(files)], 'LEGEND-facepack.zip', { type: 'application/zip' });
  }

  async function clearCustomFaces() {
    await tx('faceCustom', 'readwrite', s => s.clear());
    customs.clear(); forgetAll(); rehydrate();
  }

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
    const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    const modal = modalOpen(`<h2>파일 준비 완료</h2><p>${escText(file.name)} · ${(file.size / 1048576).toFixed(1)}MB</p>${note ? `<p class="smalltext">${escText(note)}</p>` : ''}
      <div class="actions">${canShare ? '<button class="primary" id="fileShare">공유 / 파일에 저장</button>' : ''}<a class="button" id="fileDl" href="${url}" download="${escText(file.name)}">다운로드</a><button id="fileClose">닫기</button></div>`);
    modal.querySelector('#fileClose').onclick = () => { modal.close(); setTimeout(() => URL.revokeObjectURL(url), 60000); };
    const sh = modal.querySelector('#fileShare');
    if (sh) sh.onclick = () => navigator.share({ files: [file] }).catch(e => { if (e.name !== 'AbortError') alert('공유 실패: ' + e.message + '\n다운로드 버튼을 써 주세요.'); });
  }

  window.legendFaces = {
    init: loadIndex,
    count: () => new Set([...originals, ...customs]).size,
    customCount: () => customs.size,
    edit: editFace,
    importPack: importFacepack,
    exportPack: async () => offerFile(await exportFacepack(), '원본·사용자 사진·백업이 모두 들어 있습니다. 새 기기나 다시 설치한 뒤 이 파일을 불러오면 됩니다.'),
    clearCustom: clearCustomFaces,
    offerFile,
    pickFiles,
  };
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
})();
