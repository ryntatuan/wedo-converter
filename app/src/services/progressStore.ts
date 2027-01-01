import type { CourseSummary, LessonProgress, ProgressMap } from '../types/content';

const STORAGE_KEY = 'wedo_builder_progress_v1';

let memoryMap: ProgressMap | null = null;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let flushListenersAttached = false;

function commitToStorage(): void {
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (!memoryMap) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(memoryMap));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function flushProgress(): void {
  if (flushTimer !== null) {
    commitToStorage();
  }
}

function attachFlushListeners(): void {
  if (flushListenersAttached || typeof window === 'undefined') return;
  flushListenersAttached = true;
  window.addEventListener('pagehide', flushProgress);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushProgress();
  });
}

function readMap(): ProgressMap {
  if (memoryMap) return memoryMap;
  attachFlushListeners();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    memoryMap = raw ? (JSON.parse(raw) as ProgressMap) : {};
  } catch {
    memoryMap = {};
  }
  return memoryMap;
}

function writeMap(map: ProgressMap, immediate = false): void {
  memoryMap = map;
  attachFlushListeners();
  if (immediate) {
    commitToStorage();
    return;
  }
  if (flushTimer !== null) return;
  flushTimer = setTimeout(() => {
    commitToStorage();
  }, 300);
}

export function progressKey(courseId: string, lessonId: string): string {
  return `${courseId}/${lessonId}`;
}

export function loadAllProgress(): ProgressMap {
  return { ...readMap() };
}

export function getLessonProgress(courseId: string, lessonId: string): LessonProgress | null {
  const map = readMap();
  return map[progressKey(courseId, lessonId)] ?? null;
}

export function saveLessonProgress(
  courseId: string,
  lessonId: string,
  patch: Partial<LessonProgress>,
): LessonProgress {
  const map = readMap();
  const key = progressKey(courseId, lessonId);
  const prev = map[key] ?? {
    currentIndex: 0,
    completed: false,
    stars: 0,
    updatedAt: Date.now(),
  };
  const next: LessonProgress = {
    ...prev,
    ...patch,
    updatedAt: Date.now(),
  };
  map[key] = next;
  writeMap(map, Boolean(patch.completed));
  return next;
}

export function resetLessonProgress(courseId: string, lessonId: string): void {
  const map = readMap();
  delete map[progressKey(courseId, lessonId)];
  writeMap(map, true);
}

export function countTotalStars(map: ProgressMap): number {
  return Object.values(map).reduce((sum, item) => sum + (item.stars || 0), 0);
}

export function countCompletedLessons(map: ProgressMap): number {
  return Object.values(map).filter((item) => item.completed).length;
}

export function getLatestInProgress(
  map: ProgressMap,
): { courseId: string; lessonId: string; progress: LessonProgress } | null {
  let best: { courseId: string; lessonId: string; progress: LessonProgress } | null = null;
  for (const [key, prog] of Object.entries(map)) {
    if (prog.completed || prog.currentIndex <= 0) continue;
    const slash = key.indexOf('/');
    if (slash <= 0) continue;
    if (!best || prog.updatedAt > best.progress.updatedAt) {
      best = {
        courseId: key.slice(0, slash),
        lessonId: key.slice(slash + 1),
        progress: prog,
      };
    }
  }
  return best;
}

/** Treat a lesson as completed either via explicit flag or when saved at the last slide. */
export function isLessonCompleted(
  prog: LessonProgress | null | undefined,
  slideCount: number,
): boolean {
  if (!prog) return false;
  if (prog.completed) return true;
  return slideCount > 0 && prog.currentIndex >= slideCount - 1;
}

/** True only when a lesson was started (> step 1) and is not yet completed. */
export function isLessonInProgress(
  prog: LessonProgress | null | undefined,
  slideCount: number,
): boolean {
  if (!prog || isLessonCompleted(prog, slideCount)) return false;
  return prog.currentIndex > 0;
}

export function getCourseCompletion(
  course: CourseSummary,
  map: ProgressMap,
): { completed: number; total: number } {
  const total = course.lessons.length;
  const completed = course.lessons.filter((l) =>
    isLessonCompleted(map[progressKey(l.courseId ?? course.id, l.id)], l.slideCount),
  ).length;
  return { completed, total };
}
