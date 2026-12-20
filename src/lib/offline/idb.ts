/**
 * Petit accès à IndexedDB, sans dépendance.
 * - `kv`     : caches (catalogue, contexte de la boutique, session de caisse…)
 * - `outbox` : ventes enregistrées sur l'appareil et pas encore envoyées au serveur
 */
const DB_NAME = "comptable-offline";
const VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Le stockage hors ligne n'est pas disponible sur ce navigateur."));
      return;
    }
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("kv")) db.createObjectStore("kv");
      if (!db.objectStoreNames.contains("outbox")) db.createObjectStore("outbox", { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error("Ouverture du stockage local impossible."));
    };
  });
  return dbPromise;
}

function run<T>(store: "kv" | "outbox", mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const req = fn(tx.objectStore(store));
        tx.oncomplete = () => resolve(req.result);
        tx.onerror = () => reject(tx.error ?? req.error);
        tx.onabort = () => reject(tx.error ?? new Error("Écriture locale annulée (espace de stockage plein ?)."));
      }),
  );
}

export function kvGet<T>(key: string): Promise<T | undefined> {
  return run("kv", "readonly", (s) => s.get(key) as IDBRequest<T | undefined>);
}
export function kvSet(key: string, value: unknown): Promise<void> {
  return run("kv", "readwrite", (s) => s.put(value, key)).then(() => undefined);
}
export function kvDel(key: string): Promise<void> {
  return run("kv", "readwrite", (s) => s.delete(key)).then(() => undefined);
}

export function outboxGetAll<T>(): Promise<T[]> {
  return run("outbox", "readonly", (s) => s.getAll() as IDBRequest<T[]>);
}
export function outboxGet<T>(id: string): Promise<T | undefined> {
  return run("outbox", "readonly", (s) => s.get(id) as IDBRequest<T | undefined>);
}
export function outboxPut(value: unknown): Promise<void> {
  return run("outbox", "readwrite", (s) => s.put(value)).then(() => undefined);
}
export function outboxDelete(id: string): Promise<void> {
  return run("outbox", "readwrite", (s) => s.delete(id)).then(() => undefined);
}
