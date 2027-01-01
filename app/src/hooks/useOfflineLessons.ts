import { useCallback, useEffect, useState } from 'react';
import type { LessonSummary } from '../types/content';
import {
  checkStorageQuota,
  clearAllOfflineLessons,
  downloadLessonOffline,
  getDownloadedLessonMap,
  getDownloadedTotalBytes,
  initOfflineStore,
  isLessonDownloaded,
  offlineKey,
  removeOfflineLesson,
  requestPersistentStorage,
  subscribeOfflineStore,
  type OfflineLessonRecord,
} from '../services/offlineStore';
import { isLessonBundled, resolveRemoteLessonBaseUrl } from '../services/contentService';

export interface BulkDownloadState {
  active: boolean;
  stopping: boolean;
  total: number;
  completed: number;
  failed: number;
  currentTitle: string;
  lastError: string | null;
}

// Shared download progress state across cards/pages during the session
const activeDownloads = new Map<string, number>();
const downloadErrors = new Map<string, string>();
let bulkCancelRequested = false;
let bulkAbortController: AbortController | null = null;
let bulkState: BulkDownloadState = {
  active: false,
  stopping: false,
  total: 0,
  completed: 0,
  failed: 0,
  currentTitle: '',
  lastError: null,
};

const dlListeners = new Set<() => void>();
let lastNotifyAt = 0;

function notifyDownloads(force = false) {
  const now = Date.now();
  if (!force && now - lastNotifyAt < 400) return;
  lastNotifyAt = now;
  for (const cb of dlListeners) cb();
}

export function useOfflineLessons() {
  const [downloadedMap, setDownloadedMap] = useState<Record<string, OfflineLessonRecord>>(() =>
    getDownloadedLessonMap(),
  );
  const [progressMap, setProgressMap] = useState<Record<string, number>>(() =>
    Object.fromEntries(activeDownloads),
  );
  const [errorMap, setErrorMap] = useState<Record<string, string>>(() =>
    Object.fromEntries(downloadErrors),
  );
  const [bulk, setBulk] = useState<BulkDownloadState>(() => ({ ...bulkState }));

  useEffect(() => {
    void initOfflineStore();
    const unsubStore = subscribeOfflineStore(() => {
      setDownloadedMap(getDownloadedLessonMap());
    });
    const syncDl = () => {
      setProgressMap(Object.fromEntries(activeDownloads));
      setErrorMap(Object.fromEntries(downloadErrors));
      setBulk({ ...bulkState });
    };
    dlListeners.add(syncDl);
    return () => {
      unsubStore();
      dlListeners.delete(syncDl);
    };
  }, []);

  const downloadLesson = useCallback(async (courseId: string, lessonId: string) => {
    const key = offlineKey(courseId, lessonId);
    if (activeDownloads.has(key)) return;

    const baseUrl = resolveRemoteLessonBaseUrl(courseId, lessonId);
    if (!baseUrl) {
      downloadErrors.set(key, 'Thư viện trực tuyến hiện chưa sẵn sàng để tải.');
      notifyDownloads(true);
      return;
    }

    downloadErrors.delete(key);
    activeDownloads.set(key, 1);
    notifyDownloads(true);
    void requestPersistentStorage();

    try {
      await downloadLessonOffline(courseId, lessonId, baseUrl, (pct) => {
        activeDownloads.set(key, pct);
        notifyDownloads(false);
      });
    } catch (err: unknown) {
      downloadErrors.set(key, err instanceof Error ? err.message : 'Lỗi tải bài học offline.');
    } finally {
      activeDownloads.delete(key);
      notifyDownloads(true);
    }
  }, []);

  const startBulkDownload = useCallback(async (allLessons: LessonSummary[]) => {
    if (bulkState.active) return;

    await initOfflineStore();
    await requestPersistentStorage();

    // Queue only remote lessons not yet downloaded
    const pending: Array<{ courseId: string; lesson: LessonSummary; baseUrl: string }> = [];
    for (const lesson of allLessons) {
      const cid = lesson.courseId ?? '';
      if (!cid || isLessonBundled(cid, lesson.id) || isLessonDownloaded(cid, lesson.id)) {
        continue;
      }
      const baseUrl = resolveRemoteLessonBaseUrl(cid, lesson.id);
      if (!baseUrl) {
        bulkState = {
          ...bulkState,
          active: false,
          lastError: 'Thư viện trực tuyến hiện chưa sẵn sàng để tải.',
        };
        notifyDownloads();
        return;
      }
      pending.push({ courseId: cid, lesson, baseUrl });
    }

    if (pending.length === 0) return;

    const quota = await checkStorageQuota();
    if (!quota.ok) {
      bulkState = {
        ...bulkState,
        active: false,
        lastError: 'Bộ nhớ trống trên máy không đủ để tiếp tục tải.',
      };
      notifyDownloads(true);
      return;
    }

    bulkCancelRequested = false;
    bulkAbortController = new AbortController();
    bulkState = {
      active: true,
      stopping: false,
      total: pending.length,
      completed: 0,
      failed: 0,
      currentTitle: pending[0].lesson.title,
      lastError: null,
    };
    notifyDownloads(true);

    // Download 1 lesson at a time to keep Android WebView memory/GC stable
    const retryQueue: typeof pending = [];

    const runOne = async (item: (typeof pending)[number], isRetry: boolean) => {
      const key = offlineKey(item.courseId, item.lesson.id);
      if (isLessonDownloaded(item.courseId, item.lesson.id)) {
        bulkState = { ...bulkState, completed: bulkState.completed + 1 };
        notifyDownloads(true);
        return;
      }
      if (activeDownloads.has(key)) {
        // Avoid duplicating a lesson already downloading individually
        return;
      }

      const neededBytes = Math.max(32 * 1024 * 1024, (item.lesson.sizeBytes ?? 0) + 16 * 1024 * 1024);
      const itemQuota = await checkStorageQuota(neededBytes);
      if (!itemQuota.ok) {
        bulkCancelRequested = true;
        bulkState = {
          ...bulkState,
          lastError: 'Bộ nhớ trống trên máy không đủ để tiếp tục tải.',
        };
        notifyDownloads(true);
        return;
      }

      bulkState = { ...bulkState, currentTitle: item.lesson.title };
      activeDownloads.set(key, 1);
      notifyDownloads(true);

      try {
        await downloadLessonOffline(
          item.courseId,
          item.lesson.id,
          item.baseUrl,
          (pct) => {
            activeDownloads.set(key, pct);
            notifyDownloads(false);
          },
          bulkAbortController?.signal,
        );
        downloadErrors.delete(key);
        bulkState = { ...bulkState, completed: bulkState.completed + 1 };
      } catch (err: unknown) {
        if (bulkCancelRequested || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        const msg = err instanceof Error ? err.message : 'Lỗi tải bài học';
        if (!isRetry) {
          retryQueue.push(item);
        } else {
          downloadErrors.set(key, msg);
          bulkState = {
            ...bulkState,
            failed: bulkState.failed + 1,
            lastError: msg,
          };
        }
      } finally {
        activeDownloads.delete(key);
        notifyDownloads(true);
      }
    };

    try {
      for (const item of pending) {
        if (bulkCancelRequested) break;
        await runOne(item, false);
      }
      if (!bulkCancelRequested && retryQueue.length > 0) {
        await new Promise((r) => setTimeout(r, 1500));
        for (const item of retryQueue) {
          if (bulkCancelRequested) break;
          await runOne(item, true);
        }
      }
    } finally {
      bulkAbortController = null;
      bulkState = {
        ...bulkState,
        active: false,
        stopping: false,
        currentTitle: '',
      };
      notifyDownloads(true);
    }
  }, []);

  const stopBulkDownload = useCallback(() => {
    if (!bulkState.active) return;
    bulkCancelRequested = true;
    bulkAbortController?.abort();
    bulkState = { ...bulkState, stopping: true };
    notifyDownloads(true);
  }, []);

  const removeLesson = useCallback(async (courseId: string, lessonId: string) => {
    await removeOfflineLesson(courseId, lessonId);
  }, []);

  const clearAllOffline = useCallback(async () => {
    if (bulkState.active) return;
    await clearAllOfflineLessons();
  }, []);

  return {
    downloadedMap,
    progressMap,
    errorMap,
    bulk,
    totalDownloadedBytes: getDownloadedTotalBytes(),
    downloadLesson,
    startBulkDownload,
    stopBulkDownload,
    removeLesson,
    clearAllOffline,
  };
}
