import type { Catalog, CourseSummary, LessonManifest, LessonSummary } from '../types/content';
import {
  getOfflineAssetUrl,
  initOfflineStore,
  isLessonDownloaded,
  loadOfflineAssetUrl,
  loadOfflineLessonManifest,
  pruneStaleOfflineLessons,
} from './offlineStore';

const CONTENT_ROOT = './content';

const bundledLessonKeys = new Set<string>();
const remoteLessonKeys = new Set<string>();
let cachedCatalog: Catalog | null = null;

function sanitizeR2Url(raw: string | undefined | null): string {
  if (!raw) return '';
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed || trimmed.includes('your-bucket-id') || !/^https?:\/\//i.test(trimmed)) {
    return '';
  }
  return trimmed;
}

export function getR2PublicUrl(): string {
  return sanitizeR2Url(import.meta.env.VITE_R2_PUBLIC_URL as string | undefined);
}

export function isR2Configured(): boolean {
  return Boolean(getR2PublicUrl());
}

/** Parse `courses/<courseId>/<lessonId>/<assetRel>` into parts when present */
export function parseCourseAssetPath(relativePath: string): {
  courseId: string;
  lessonId: string;
  assetRel: string;
} | null {
  const clean = relativePath.replace(/^\/+/, '');
  const parts = clean.split('/');
  if (parts.length >= 4 && parts[0] === 'courses') {
    return {
      courseId: parts[1],
      lessonId: parts[2],
      assetRel: parts.slice(3).join('/'),
    };
  }
  return null;
}

export function isLessonBundled(courseId: string, lessonId: string): boolean {
  const key = `${courseId}/${lessonId}`;
  if (bundledLessonKeys.has(key)) return true;
  if (remoteLessonKeys.has(key)) return false;
  return !courseId.startsWith('lib-');
}

export function resolveRemoteLessonBaseUrl(courseId: string, lessonId: string): string | null {
  const base = getR2PublicUrl();
  if (!base) return null;
  return `${base}/courses/${courseId}/${lessonId}`;
}

export function resolveContentUrl(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, '');
  const parsed = parseCourseAssetPath(clean);
  if (parsed) {
    return resolveLessonAssetUrl(parsed.courseId, parsed.lessonId, parsed.assetRel);
  }
  return `${CONTENT_ROOT}/${clean}`;
}

export function resolveLessonAssetUrl(
  courseId: string,
  lessonId: string,
  assetRel: string,
): string {
  const clean = assetRel.replace(/^\/+/, '');
  const offlineUrl = getOfflineAssetUrl(courseId, lessonId, clean);
  if (offlineUrl) return offlineUrl;

  if (isLessonBundled(courseId, lessonId)) {
    return `${CONTENT_ROOT}/courses/${courseId}/${lessonId}/${clean}`;
  }

  const r2 = getR2PublicUrl();
  if (r2) {
    return `${r2}/courses/${courseId}/${lessonId}/${clean}`;
  }
  return '';
}

export async function resolveLessonAssetUrlAsync(
  courseId: string,
  lessonId: string,
  assetRel: string,
): Promise<string> {
  const clean = assetRel.replace(/^\/+/, '');
  const offlineUrl = getOfflineAssetUrl(courseId, lessonId, clean);
  if (offlineUrl) return offlineUrl;

  if (isLessonDownloaded(courseId, lessonId)) {
    const loaded = await loadOfflineAssetUrl(courseId, lessonId, clean);
    if (loaded) return loaded;
  }

  return resolveLessonAssetUrl(courseId, lessonId, clean);
}

export async function fetchCatalog(force = false): Promise<Catalog> {
  if (cachedCatalog && !force) return cachedCatalog;
  await initOfflineStore();

  const [bundledRes, remoteRes] = await Promise.all([
    fetch(`${CONTENT_ROOT}/catalog.json`, { cache: 'no-store' }),
    fetch(`${CONTENT_ROOT}/remote-catalog.json`, { cache: 'no-store' }).catch(() => null),
  ]);

  if (!bundledRes.ok) {
    throw new Error(`Không tải được danh mục bài học (HTTP ${bundledRes.status}).`);
  }
  const bundled = (await bundledRes.json()) as Catalog;

  bundledLessonKeys.clear();
  remoteLessonKeys.clear();

  const courseMap = new Map<string, CourseSummary>();
  for (const c of bundled.courses) {
    const lessons: LessonSummary[] = c.lessons.map((l) => {
      const cid = l.courseId ?? c.id;
      bundledLessonKeys.add(`${cid}/${l.id}`);
      return {
        ...l,
        courseId: cid,
        source: 'bundled',
      };
    });
    courseMap.set(c.id, {
      ...c,
      lessons,
      lessonCount: lessons.length,
    });
  }

  let remoteStats: Catalog['stats'] | undefined;
  try {
    if (remoteRes && remoteRes.ok) {
      const remote = (await remoteRes.json()) as Catalog;
      remoteStats = remote.stats;
      for (const rc of remote.courses) {
        let target = courseMap.get(rc.id);
        if (!target) {
          target = {
            ...rc,
            lessons: [],
            lessonCount: 0,
          };
          courseMap.set(rc.id, target);
        }
        const existingIds = new Set(target.lessons.map((l) => l.id));
        for (const rl of rc.lessons) {
          const cid = rl.courseId ?? rc.id;
          const k = `${cid}/${rl.id}`;
          if (bundledLessonKeys.has(k) || existingIds.has(rl.id)) continue;
          remoteLessonKeys.add(k);
          existingIds.add(rl.id);
          target.lessons.push({
            ...rl,
            courseId: cid,
            source: 'remote',
          });
        }
        target.lessonCount = target.lessons.length;
        if (!target.cover && target.lessons[0]) {
          target.cover = target.lessons[0].cover;
        }
      }
    }
  } catch {
    // remote-catalog.json is optional; bundled catalog alone remains fully functional
  }

  // Defer cleanup of removed remote lessons so app startup stays instant
  if (remoteLessonKeys.size > 0) {
    const validKeys = new Set(remoteLessonKeys);
    setTimeout(() => {
      void pruneStaleOfflineLessons(validKeys);
    }, 2500);
  }

  const courses = Array.from(courseMap.values()).filter((c) => c.lessons.length > 0);
  const totalLessons = courses.reduce((sum, c) => sum + c.lessons.length, 0);
  const totalSlides = courses.reduce(
    (sum, c) => sum + c.lessons.reduce((s, l) => s + l.slideCount, 0),
    0,
  );

  cachedCatalog = {
    version: bundled.version,
    generatedAt: bundled.generatedAt,
    stats: {
      courses: courses.length,
      lessons: totalLessons,
      slides: totalSlides,
      totalSizeMB: bundled.stats.totalSizeMB,
    },
    remoteStats,
    courses,
  };
  return cachedCatalog;
}

export async function fetchLessonManifest(manifestRelPath: string): Promise<LessonManifest> {
  const parsed = parseCourseAssetPath(manifestRelPath);
  if (parsed) {
    const offlineManifest = await loadOfflineLessonManifest(parsed.courseId, parsed.lessonId);
    if (offlineManifest) return offlineManifest;

    if (!isLessonBundled(parsed.courseId, parsed.lessonId) && !getR2PublicUrl()) {
      throw new Error(
        'Thư viện bài học trực tuyến hiện chưa sẵn sàng. Bé hãy thử lại sau hoặc chọn các bài Có sẵn nhé!',
      );
    }
  }

  const url = resolveContentUrl(manifestRelPath);
  const isRemote = url.startsWith('http://') || url.startsWith('https://');
  let res: Response;
  try {
    res = await fetch(url, {
      cache: 'no-store',
      mode: isRemote ? 'cors' : 'same-origin',
    });
  } catch {
    throw new Error(
      'Không có kết nối mạng để mở bài học từ Cloud. Hãy bật Wi-Fi hoặc chọn bài Có sẵn / Đã tải offline.',
    );
  }
  if (!res.ok) {
    throw new Error(`Không tải được bài học (HTTP ${res.status}).`);
  }
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('text/html')) {
    throw new Error('Không tìm thấy dữ liệu bài học trên máy chủ.');
  }
  return (await res.json()) as LessonManifest;
}
