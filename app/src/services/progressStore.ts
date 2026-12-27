import type { CourseSummary, LessonProgress, ProgressMap } from '../types/content';

const STORAGE_KEY = 'wedo_builder_progress_v1';

function readMap(): ProgressMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as ProgressMap;
  } catch {
    return {};
  }
}

function writeMap(map: ProgressMap): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function progressKey(courseId: string, lessonId: string): string {
  return `${courseId}/${lessonId}`;
}

export function loadAllProgress(): ProgressMap {
  return readMap();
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
  writeMap(map);
  return next;
}

export function resetLessonProgress(courseId: string, lessonId: string): void {
  const map = readMap();
  delete map[progressKey(courseId, lessonId)];
  writeMap(map);
}

export function countTotalStars(map: ProgressMap): number {
  return Object.values(map).reduce((sum, item) => sum + (item.stars || 0), 0);
}

export function getCourseCompletion(
  course: CourseSummary,
  map: ProgressMap,
): { completed: number; total: number } {
  const total = course.lessons.length;
  const completed = course.lessons.filter(
    (l) => map[progressKey(course.id, l.id)]?.completed,
  ).length;
  return { completed, total };
}
