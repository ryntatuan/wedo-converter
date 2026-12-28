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

function notifyDownloads() {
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
      notifyDownloads();
      return;
    }

    downloadErrors.delete(key);
    activeDownloads.set(key, 1);
    notifyDownloads();

    try {
      await downloadLessonOffline(courseId, lessonId, baseUrl, (pct) => {
        activeDownloads.set(key, pct);
        notifyDownloads();
      });
    } catch (err: unknown) {
      downloadErrors.set(key, err instanceof Error ? err.message : 'Lỗi tải bài học offline.');
    } finally {
      activeDownloads.delete(key);
      notifyDownloads();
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

    const requiredBytes = pending.reduce(
      (sum, item) =>
        sum + (item.lesson.sizeBytes ?? Math.round((item.lesson.sizeMB ?? 0) * 1024 * 1024)),
      0,
    );
    const quota = await checkStorageQuota(requiredBytes);
    if (!quota.ok) {
      bulkState = {
        ...bulkState,
        active: false,
        lastError: 'Bộ nhớ trống trên máy không đủ để tải toàn bộ bài học.',
      };
      notifyDownloads();
      return;
    }

    bulkCancelRequested = false;
    bulkState = {
      active: true,
      stopping: false,
      total: pending.length,
      completed: 0,
      failed: 0,
      currentTitle: pending[0].lesson.title,
      lastError: null,
    };
    notifyDownloads();

    let cursor = 0;
    const workerCount = 2;

    async function worker() {
      while (cursor < pending.length && !bulkCancelRequested) {
        const item = pending[cursor++];
        const key = offlineKey(item.courseId, item.lesson.id);
        if (isLessonDownloaded(item.courseId, item.lesson.id)) {
          bulkState = { ...bulkState, completed: bulkState.completed + 1 };
          notifyDownloads();
          continue;
        }

        bulkState = { ...bulkState, currentTitle: item.lesson.title };
        activeDownloads.set(key, 1);
        notifyDownloads();

        try {
          await downloadLessonOffline(item.courseId, item.lesson.id, item.baseUrl, (pct) => {
            activeDownloads.set(key, pct);
            notifyDownloads();
          });
          downloadErrors.delete(key);
          bulkState = { ...bulkState, completed: bulkState.completed + 1 };
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Lỗi tải bài học';
          downloadErrors.set(key, msg);
          bulkState = {
            ...bulkState,
            failed: bulkState.failed + 1,
            lastError: msg,
          };
        } finally {
          activeDownloads.delete(key);
          notifyDownloads();
        }
      }
    }

    try {
      await Promise.all(Array.from({ length: Math.min(workerCount, pending.length) }, () => worker()));
    } finally {
      bulkState = {
        ...bulkState,
        active: false,
        stopping: false,
        currentTitle: '',
      };
      notifyDownloads();
    }
  }, []);

  const stopBulkDownload = useCallback(() => {
    if (!bulkState.active) return;
    bulkCancelRequested = true;
    bulkState = { ...bulkState, stopping: true };
    notifyDownloads();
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
