// IndexedDB 공용 함수 (워커용 모듈). 화면 쪽 web.js에도 같은 스키마가 있다 — 바꿀 때 둘 다 고칠 것.
export const DB_NAME = 'legend-db-dev';
export const DB_VER = 5;
export const STORES = ['save', 'slots', 'archive', 'faces', 'faceCustom', 'faceBackup', 'packfiles', 'worlddb', 'logos', 'logoCustom', 'logofiles', 'facepool', 'faceAssign', 'dialoguePacks'];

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
export function openDB() {
  return dbp ??= open_(DB_NAME, STORES).then(d => { d.onversionchange = () => { d.close(); dbp = null; }; return d; }, e => { dbp = null; throw e; });
}

// fn(store, transaction) → 요청 하나를 돌려주면 트랜잭션 완료 후 그 결과를 돌려준다.
export async function idb(stores, mode, fn) {
  const d = await openDB();
  const list = Array.isArray(stores) ? stores : [stores];
  return new Promise((res, rej) => {
    const t = d.transaction(list, mode);
    let req;
    try { req = fn(t.objectStore(list[0]), t); }
    catch (error) { t.abort(); rej(error); return; }
    t.oncomplete = () => res(req?.result);
    t.onerror = t.onabort = () => rej(t.error || new Error('저장소 오류'));
  });
}

export const idbAll = store => idb(store, 'readonly', s => s.getAll());
