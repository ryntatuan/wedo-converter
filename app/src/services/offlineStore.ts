import type { LessonManifest } from '../types/content';

const DB_NAME = 'wedo_offline_v1';
const DB_VERSION = 1;
const STORE_LESSONS = 'lessons';
const STORE_ASSETS = 'assets';

export interface OfflineLessonRecord {
  key: string;
  courseId: string;
  lessonId: string;
  title: string;
  slideCount: number;
  sizeBytes: number;
  downloadedAt: number;
}

const MAX_CACHED_COVERS = 48;

const memoryLessons = new Map<string, OfflineLessonRecord>();
const memoryAssetUrls = new Map<string, string>();
const coverKeysLru = new Set<string>();
const pendingAssetLoads = new Map<string, Promise<string | null>>();
const listeners = new Set<() => void>();

let dbPromise: Promise<IDBDatabase> | null = null;
let initPromise: Promise<void> | null = null;

export function offlineKey(courseId: string, lessonId: string): string {
  return `${courseId}/${lessonId}`;
}

function assetKey(courseId: string, lessonId: string, relPath: string): string {
  const clean = relPath.replace(/^\/+/, '');
  return `${courseId}/${lessonId}/${clean}`;
}

function notifyListeners(): void {
  for (const cb of listeners) {
    try {
      cb();
    } catch {
      // ignore subscriber errors
    }
  }
}

export function subscribeOfflineStore(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      dbPromise = null;
      reject(new Error('IndexedDB không khả dụng trên trình duyệt này.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_LESSONS)) {
        db.createObjectStore(STORE_LESSONS, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_ASSETS)) {
        db.createObjectStore(STORE_ASSETS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('Không mở được kho lưu trữ offline.'));
    };
  });
  return dbPromise;
}

function idbReq<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Lỗi thao tác IndexedDB.'));
  });
}

function evictCoversTo(maxKeep: number): void {
  while (coverKeysLru.size > maxKeep) {
    const oldest = coverKeysLru.values().next().value;
    if (!oldest) break;
    coverKeysLru.delete(oldest);
    const url = memoryAssetUrls.get(oldest);
    if (url) {
      URL.revokeObjectURL(url);
      memoryAssetUrls.delete(oldest);
    }
  }
}

function cacheObjectUrl(fullAssetKey: string, blob: Blob): string {
  const existing = memoryAssetUrls.get(fullAssetKey);
  if (existing) {
    memoryAssetUrls.delete(fullAssetKey);
    memoryAssetUrls.set(fullAssetKey, existing);
    if (fullAssetKey.endsWith('/cover.webp')) {
      coverKeysLru.delete(fullAssetKey);
      coverKeysLru.add(fullAssetKey);
    }
    return existing;
  }
  const url = URL.createObjectURL(blob);
  memoryAssetUrls.set(fullAssetKey, url);
  if (fullAssetKey.endsWith('/cover.webp')) {
    coverKeysLru.add(fullAssetKey);
    evictCoversTo(MAX_CACHED_COVERS);
  }
  return url;
}

export async function initOfflineStore(): Promise<void> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    try {
      const db = await openDb();
      const lessonTx = db.transaction(STORE_LESSONS, 'readonly');
      const lessonRows = await idbReq<OfflineLessonRecord[]>(
        lessonTx.objectStore(STORE_LESSONS).getAll(),
      );

      memoryLessons.clear();
      for (const rec of lessonRows) {
        memoryLessons.set(rec.key, rec);
      }
      // Covers and slide assets are now loaded lazily on demand to keep startup fast
      notifyListeners();
    } catch {
      // Allow retry if IndexedDB failed transiently
      initPromise = null;
    }
  })();
  return initPromise;
}

export function isLessonDownloaded(courseId: string, lessonId: string): boolean {
  return memoryLessons.has(offlineKey(courseId, lessonId));
}

export function getDownloadedLessonMap(): Record<string, OfflineLessonRecord> {
  const out: Record<string, OfflineLessonRecord> = {};
  for (const [k, v] of memoryLessons.entries()) {
    out[k] = v;
  }
  return out;
}

export function getDownloadedTotalBytes(): number {
  let sum = 0;
  for (const rec of memoryLessons.values()) {
    sum += rec.sizeBytes || 0;
  }
  return sum;
}

export function getOfflineAssetUrl(courseId: string, lessonId: string, relPath: string): string | null {
  const fullKey = assetKey(courseId, lessonId, relPath);
  const url = memoryAssetUrls.get(fullKey);
  if (!url) return null;
  // Refresh LRU recency
  memoryAssetUrls.delete(fullKey);
  memoryAssetUrls.set(fullKey, url);
  if (fullKey.endsWith('/cover.webp')) {
    coverKeysLru.delete(fullKey);
    coverKeysLru.add(fullKey);
  }
  return url;
}

export async function loadOfflineAssetUrl(
  courseId: string,
  lessonId: string,
  relPath: string,
): Promise<string | null> {
  const fullKey = assetKey(courseId, lessonId, relPath);
  const cached = memoryAssetUrls.get(fullKey);
  if (cached) return cached;

  const inflight = pendingAssetLoads.get(fullKey);
  if (inflight) return inflight;

  const promise = (async () => {
    await initOfflineStore();
    if (!memoryLessons.has(offlineKey(courseId, lessonId))) return null;
    const db = await openDb();
    const tx = db.transaction(STORE_ASSETS, 'readonly');
    const blob = await idbReq<Blob | undefined>(tx.objectStore(STORE_ASSETS).get(fullKey));
    if (blob instanceof Blob) {
      return cacheObjectUrl(fullKey, blob);
    }
    return null;
  })().finally(() => {
    pendingAssetLoads.delete(fullKey);
  });

  pendingAssetLoads.set(fullKey, promise);
  return promise;
}

export async function ensureOfflineAssets(
  courseId: string,
  lessonId: string,
  relPaths: string[],
): Promise<void> {
  await initOfflineStore();
  if (!memoryLessons.has(offlineKey(courseId, lessonId))) return;

  const missingKeys = Array.from(new Set(relPaths))
    .map((rel) => assetKey(courseId, lessonId, rel))
    .filter((k) => !memoryAssetUrls.has(k) && !pendingAssetLoads.has(k));

  if (missingKeys.length === 0) {
    const waiting = relPaths
      .map((rel) => pendingAssetLoads.get(assetKey(courseId, lessonId, rel)))
      .filter((p): p is Promise<string | null> => Boolean(p));
    if (waiting.length > 0) await Promise.all(waiting);
    return;
  }

  let resolveBatch!: () => void;
  const batchPromise = new Promise<void>((res) => {
    resolveBatch = res;
  });

  for (const k of missingKeys) {
    pendingAssetLoads.set(
      k,
      batchPromise.then(() => memoryAssetUrls.get(k) ?? null),
    );
  }

  try {
    const db = await openDb();
    const assetsTx = db.transaction(STORE_ASSETS, 'readonly');
    const assetsStore = assetsTx.objectStore(STORE_ASSETS);
    const results = await Promise.all(
      missingKeys.map((k) =>
        idbReq<Blob | undefined>(assetsStore.get(k)).then((b) => ({ k, b })),
      ),
    );
    for (const { k, b } of results) {
      if (b instanceof Blob) {
        cacheObjectUrl(k, b);
      }
    }
  } finally {
    resolveBatch();
    for (const k of missingKeys) {
      pendingAssetLoads.delete(k);
    }
  }
}

export async function loadOfflineLessonManifest(
  courseId: string,
  lessonId: string,
): Promise<LessonManifest | null> {
  await initOfflineStore();
  const lKey = offlineKey(courseId, lessonId);
  if (!memoryLessons.has(lKey)) return null;

  const db = await openDb();
  const manifestTx = db.transaction(STORE_ASSETS, 'readonly');
  const mBlob = await idbReq<Blob | undefined>(
    manifestTx.objectStore(STORE_ASSETS).get(assetKey(courseId, lessonId, 'manifest.json')),
  );
  if (!(mBlob instanceof Blob)) return null;

  // Return manifest immediately; slides and thumbnails are loaded lazily per visible window
  return JSON.parse(await mBlob.text()) as LessonManifest;
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  attempts = 3,
  timeoutMs = 15000,
  externalSignal?: AbortSignal,
): Promise<Response> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i += 1) {
    if (externalSignal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const controller = new AbortController();
    const onExternalAbort = () => controller.abort();
    externalSignal?.addEventListener('abort', onExternalAbort, { once: true });
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      if (res.ok || (res.status < 500 && res.status !== 429)) {
        return res;
      }
      lastError = new Error(`HTTP ${res.status}`);
    } catch (err) {
      if (externalSignal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      lastError = err;
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }
    if (i < attempts - 1) {
      const delay = 400 * (i + 1) * (i + 1);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Lỗi kết nối mạng');
}

export async function downloadLessonOffline(
  courseId: string,
  lessonId: string,
  baseLessonUrl: string,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal,
): Promise<OfflineLessonRecord> {
  await initOfflineStore();
  const cleanBase = baseLessonUrl.replace(/\/+$/, '');

  onProgress?.(2);
  const manifestRes = await fetchWithRetry(
    `${cleanBase}/manifest.json`,
    { mode: 'cors', cache: 'no-store' },
    3,
    15000,
    signal,
  );
  if (!manifestRes.ok) {
    throw new Error(`Không tải được thông tin bài học (HTTP ${manifestRes.status}).`);
  }
  const manifestText = await manifestRes.text();
  const manifest = JSON.parse(manifestText) as LessonManifest;
  const manifestBlob = new Blob([manifestText], { type: 'application/json' });

  const relAssets = new Set<string>(['cover.webp']);
  for (const s of manifest.slides) {
    relAssets.add(s.image.replace(/^\/+/, ''));
    relAssets.add(s.thumb.replace(/^\/+/, ''));
  }
  const queue = Array.from(relAssets);
  const downloadedBlobs = new Map<string, Blob>();
  downloadedBlobs.set('manifest.json', manifestBlob);

  let totalBytes = manifestBlob.size;
  let completed = 0;
  const totalCount = queue.length;
  const concurrency = 3;
  let cursor = 0;

  async function worker(): Promise<void> {
    while (cursor < queue.length) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const idx = cursor++;
      const rel = queue[idx];
      const res = await fetchWithRetry(`${cleanBase}/${rel}`, { mode: 'cors' }, 3, 15000, signal);
      if (!res.ok) {
        throw new Error(`Lỗi tải tệp ${rel} (HTTP ${res.status}).`);
      }
      const blob = await res.blob();
      downloadedBlobs.set(rel, blob);
      totalBytes += blob.size;
      completed += 1;
      onProgress?.(Math.min(95, Math.max(5, Math.round((completed / totalCount) * 90) + 5)));
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, totalCount) }, () => worker()));

  if (signal?.aborted) {
    downloadedBlobs.clear();
    throw new DOMException('Aborted', 'AbortError');
  }

  const db = await openDb();
  const record: OfflineLessonRecord = {
    key: offlineKey(courseId, lessonId),
    courseId,
    lessonId,
    title: manifest.title,
    slideCount: manifest.slides.length,
    sizeBytes: totalBytes,
    downloadedAt: Date.now(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_ASSETS, STORE_LESSONS], 'readwrite');
    const assetsStore = tx.objectStore(STORE_ASSETS);
    const lessonsStore = tx.objectStore(STORE_LESSONS);

    for (const [rel, blob] of downloadedBlobs.entries()) {
      const fullKey = assetKey(courseId, lessonId, rel);
      assetsStore.put(blob, fullKey);
      if (rel === 'cover.webp') {
        cacheObjectUrl(fullKey, blob);
      }
    }
    lessonsStore.put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Không thể lưu bài học vào bộ nhớ máy.'));
    tx.onabort = () => reject(tx.error ?? new Error('Giao dịch lưu bài học bị hủy.'));
  });

  memoryLessons.set(record.key, record);
  downloadedBlobs.clear();
  onProgress?.(100);
  notifyListeners();
  return record;
}

export async function removeOfflineLesson(courseId: string, lessonId: string): Promise<void> {
  await initOfflineStore();
  const db = await openDb();
  const prefix = `${courseId}/${lessonId}/`;
  const lKey = offlineKey(courseId, lessonId);

  // Collect keys to remove from assets store
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_ASSETS, STORE_LESSONS], 'readwrite');
    const assetsStore = tx.objectStore(STORE_ASSETS);
    const lessonsStore = tx.objectStore(STORE_LESSONS);

    const range = IDBKeyRange.bound(prefix, `${prefix}\uffff`);
    const curReq = assetsStore.openKeyCursor(range);
    curReq.onsuccess = () => {
      const cursor = curReq.result;
      if (cursor) {
        assetsStore.delete(cursor.key);
        cursor.continue();
      }
    };
    lessonsStore.delete(lKey);

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Không thể xóa dữ liệu offline.'));
    tx.onabort = () => reject(tx.error ?? new Error('Giao dịch xóa dữ liệu offline bị hủy.'));
  });

  for (const [k, url] of Array.from(memoryAssetUrls.entries())) {
    if (k.startsWith(prefix)) {
      URL.revokeObjectURL(url);
      memoryAssetUrls.delete(k);
      coverKeysLru.delete(k);
    }
  }
  memoryLessons.delete(lKey);
  notifyListeners();
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // ignore unsupported environments
  }
  return false;
}

export function releaseLessonAssetUrls(courseId: string, lessonId: string): void {
  const prefix = `${courseId}/${lessonId}/`;
  const coverKey = assetKey(courseId, lessonId, 'cover.webp');
  for (const [k, url] of Array.from(memoryAssetUrls.entries())) {
    if (k.startsWith(prefix) && k !== coverKey) {
      URL.revokeObjectURL(url);
      memoryAssetUrls.delete(k);
    }
  }
}

export function pruneLessonAssetUrls(
  courseId: string,
  lessonId: string,
  keepRelPaths: Set<string>,
): void {
  const prefix = `${courseId}/${lessonId}/`;
  const coverKey = assetKey(courseId, lessonId, 'cover.webp');
  for (const [k, url] of Array.from(memoryAssetUrls.entries())) {
    if (!k.startsWith(prefix) || k === coverKey) continue;
    const rel = k.slice(prefix.length);
    if (!keepRelPaths.has(rel)) {
      URL.revokeObjectURL(url);
      memoryAssetUrls.delete(k);
    }
  }
}

export function trimCoverAssetCache(maxKeep = 12): void {
  evictCoversTo(maxKeep);
}

export async function checkStorageQuota(
  minBytes = 32 * 1024 * 1024,
): Promise<{ ok: boolean; availableBytes?: number }> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      if (est.quota && est.quota > 0) {
        const available = est.quota - (est.usage ?? 0);
        return {
          ok: available >= minBytes,
          availableBytes: available,
        };
      }
    }
  } catch {
    // ignore unsupported environments
  }
  return { ok: true };
}

export async function clearAllOfflineLessons(): Promise<void> {
  await initOfflineStore();
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_ASSETS, STORE_LESSONS], 'readwrite');
    tx.objectStore(STORE_ASSETS).clear();
    tx.objectStore(STORE_LESSONS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Không thể xóa toàn bộ dữ liệu offline.'));
    tx.onabort = () => reject(tx.error ?? new Error('Giao dịch xóa toàn bộ dữ liệu offline bị hủy.'));
  });

  for (const url of memoryAssetUrls.values()) {
    URL.revokeObjectURL(url);
  }
  memoryAssetUrls.clear();
  coverKeysLru.clear();
  memoryLessons.clear();
  notifyListeners();
}

/** Remove downloaded lessons no longer listed in remote-catalog.json without lagging UI. */
export async function pruneStaleOfflineLessons(validRemoteKeys: Set<string>): Promise<number> {
  if (validRemoteKeys.size === 0) return 0;
  await initOfflineStore();
  const stale = Array.from(memoryLessons.values()).filter((rec) => !validRemoteKeys.has(rec.key));
  if (stale.length === 0) return 0;

  let removed = 0;
  for (const rec of stale) {
    try {
      await removeOfflineLesson(rec.courseId, rec.lessonId);
      removed += 1;
    } catch {
      // ignore individual failures and continue
    }
    await new Promise((r) => setTimeout(r, 80));
  }
  return removed;
}
