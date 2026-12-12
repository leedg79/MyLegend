// IndexedDB 공용 함수 (워커용 모듈). 화면 쪽 web.js에도 같은 스키마가 있다 — 바꿀 때 둘 다 고칠 것.
export const DB_NAME = 'legend-db';
export const DB_VER = 4;
export const STORES = ['save', 'slots', 'archive', 'faces', 'faceCustom', 'faceBackup', 'packfiles', 'worlddb', 'logos', 'logoCustom', 'logofiles'];

let dbp = null;
export function openDB() {
  return dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, DB_VER);
    r.onupgradeneeded = () => {
      for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s);
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

// fn(store, transaction) → 요청 하나를 돌려주면 트랜잭션 완료 후 그 결과를 돌려준다.
export async function idb(stores, mode, fn) {
  const d = await openDB();
  const list = Array.isArray(stores) ? stores : [stores];
  return new Promise((res, rej) => {
    const t = d.transaction(list, mode);
    const req = fn(t.objectStore(list[0]), t);
    t.oncomplete = () => res(req?.result);
    t.onerror = t.onabort = () => rej(t.error || new Error('저장소 오류'));
  });
}

export const idbAll = store => idb(store, 'readonly', s => s.getAll());
