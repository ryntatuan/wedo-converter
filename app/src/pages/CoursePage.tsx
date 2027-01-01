import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, Code2, HardDriveDownload } from 'lucide-react';
import type { CourseSummary, LessonSummary, ProgressMap } from '../types/content';
import { isLessonCompleted, progressKey } from '../services/progressStore';
import { getCourseTheme } from '../services/courseTheme';
import { isLessonBundled } from '../services/contentService';
import { isNativeApp } from '../services/nativeBridge';
import { offlineKey } from '../services/offlineStore';
import { useOfflineLessons } from '../hooks/useOfflineLessons';
import { useFavorites } from '../services/favoritesStore';
import { LessonCard } from '../components/LessonCard';

interface CoursePageProps {
  course: CourseSummary;
  progress: ProgressMap;
  onBack: () => void;
  onSelectLesson: (lesson: LessonSummary) => void;
}

type LessonFilter = 'all' | 'offline' | 'todo' | 'done' | 'program';

const PAGE_SIZE = isNativeApp() ? 16 : 24;
const courseViewStateMap = new Map<
  string,
  { filter: LessonFilter; scrollY: number; visibleCount: number }
>();

export function CoursePage({ course, progress, onBack, onSelectLesson }: CoursePageProps) {
  const saved = courseViewStateMap.get(course.id);
  const [filter, setFilter] = useState<LessonFilter>(() => saved?.filter ?? 'all');
  const [visibleCount, setVisibleCount] = useState<number>(() => saved?.visibleCount ?? PAGE_SIZE);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<{ filter: LessonFilter; visibleCount: number }>({
    filter,
    visibleCount,
  });
  stateRef.current = { filter, visibleCount };

  const saveViewState = useCallback(() => {
    courseViewStateMap.set(course.id, {
      filter: stateRef.current.filter,
      scrollY: window.scrollY || 0,
      visibleCount: stateRef.current.visibleCount,
    });
  }, [course.id]);

  // Restore filter, visibleCount, and scroll position when returning to the course
  useLayoutEffect(() => {
    const prev = courseViewStateMap.get(course.id);
    if (prev && prev.scrollY > 0) {
      const targetY = prev.scrollY;
      const raf = requestAnimationFrame(() => {
        window.scrollTo(0, targetY);
      });
      return () => cancelAnimationFrame(raf);
    }
    window.scrollTo(0, 0);
  }, [course.id]);

  useEffect(() => {
    return () => {
      saveViewState();
    };
  }, [saveViewState]);

  const { downloadedMap, progressMap, errorMap, downloadLesson } = useOfflineLessons();
  const { favoritesMap, toggleFavorite } = useFavorites();

  const total = course.lessons.length;
  const completed = course.lessons.filter((l) =>
    isLessonCompleted(progress[progressKey(l.courseId ?? course.id, l.id)], l.slideCount),
  ).length;
  const offlineReadyCount = useMemo(
    () =>
      course.lessons.filter((l) => {
        const cid = l.courseId ?? course.id;
        return isLessonBundled(cid, l.id) || Boolean(downloadedMap[offlineKey(cid, l.id)]);
      }).length,
    [course.id, course.lessons, downloadedMap],
  );

  const theme = getCourseTheme(course.id);
  const hasAnyProgram = useMemo(
    () => course.lessons.some((l) => l.hasProgramSlide),
    [course.lessons],
  );

  const visibleLessons = useMemo(() => {
    if (filter === 'all') return course.lessons;
    return course.lessons.filter((lesson) => {
      const cid = lesson.courseId ?? course.id;
      const done = isLessonCompleted(progress[progressKey(cid, lesson.id)], lesson.slideCount);
      const isOff = isLessonBundled(cid, lesson.id) || Boolean(downloadedMap[offlineKey(cid, lesson.id)]);
      if (filter === 'offline') return isOff;
      if (filter === 'done') return done;
      if (filter === 'todo') return !done;
      if (filter === 'program') return lesson.hasProgramSlide;
      return true;
    });
  }, [course.id, course.lessons, downloadedMap, filter, progress]);

  const handleFilterChange = (nextFilter: LessonFilter) => {
    setFilter(nextFilter);
    setVisibleCount(PAGE_SIZE);
    window.scrollTo(0, 0);
  };

  useEffect(() => {
    if (visibleCount >= visibleLessons.length) return;
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleCount((n) => Math.min(visibleLessons.length, n + PAGE_SIZE));
        }
      },
      { rootMargin: '400px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visibleCount, visibleLessons.length]);

  const renderedLessons = useMemo(
    () => visibleLessons.slice(0, visibleCount),
    [visibleLessons, visibleCount],
  );

  return (
    <div className="min-h-full bg-stud-pattern flex flex-col">
      <header
        className={`bg-gradient-to-r ${theme.headerGradient} text-white shadow-md sticky top-0 z-20 pt-[env(safe-area-inset-top)]`}
      >
        <div className="max-w-7xl mx-auto pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] lg:pl-[max(2rem,env(safe-area-inset-left))] lg:pr-[max(2rem,env(safe-area-inset-right))] py-3.5 sm:py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                saveViewState();
                onBack();
              }}
              aria-label="Về trang chủ WeDo Builder"
              className="brick-btn w-11 h-11 rounded-2xl bg-white/20 hover:bg-white/30 border-2 border-white/35 flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
            >
              <img src="./favicon.svg" alt="" aria-hidden="true" className="w-8 h-8" />
            </button>
            <button
              type="button"
              onClick={() => {
                saveViewState();
                onBack();
              }}
              className="brick-btn min-h-[46px] px-4 rounded-2xl bg-white/95 hover:bg-white border-b-4 border-slate-300 text-slate-900 font-extrabold text-sm flex items-center gap-1.5 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              <span>Khóa học</span>
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-2xl font-extrabold truncate leading-tight">
                {course.title}
              </h1>
              <p className="text-xs font-bold text-white/90 truncate">
                {course.description ? `${course.description} · ${total} bài` : `${total} mô hình lắp ráp`}
              </p>
            </div>
          </div>

          <div className="min-h-[42px] inline-flex items-center gap-2 px-4 rounded-2xl bg-amber-300 border-b-4 border-amber-500 text-amber-950 text-sm font-extrabold shrink-0 shadow-sm">
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            <span>
              {completed}/{total} xong
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-[max(2rem,env(safe-area-inset-bottom))] flex-1">
        {/* Filter chips */}
        <div className="flex items-center gap-2 flex-wrap mb-6" role="group" aria-label="Lọc bài học">
          {(
            [
              { id: 'all', label: `Tất cả (${total})` },
              { id: 'offline', label: `Đã tải sẵn (${offlineReadyCount})` },
              { id: 'todo', label: 'Chưa xong' },
              { id: 'done', label: `Đã xong (${completed})` },
              ...(hasAnyProgram ? [{ id: 'program' as const, label: 'Có lập trình' }] : []),
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleFilterChange(tab.id)}
                className={`brick-btn min-h-[44px] px-4 rounded-2xl font-extrabold text-xs sm:text-sm cursor-pointer border-b-4 flex items-center gap-1.5 transition ${
                  active
                    ? 'bg-[#006cb7] border-[#00467a] text-white shadow'
                    : 'bg-white border-slate-300 text-slate-700 hover:border-[#006cb7]'
                }`}
              >
                {tab.id === 'program' && <Code2 className="w-4 h-4" aria-hidden="true" />}
                {tab.id === 'offline' && <HardDriveDownload className="w-4 h-4" aria-hidden="true" />}
                {tab.label}
              </button>
            );
          })}
        </div>

        {visibleLessons.length === 0 ? (
          <div className="bg-white rounded-[24px] border-[3px] border-slate-200 p-10 text-center">
            <p className="text-base font-bold text-slate-600 mb-4">
              Không có bài học nào trong mục này.
            </p>
            <button
              type="button"
              onClick={() => handleFilterChange('all')}
              className="brick-btn min-h-[48px] px-6 rounded-2xl bg-[#006cb7] border-b-4 border-[#00467a] text-white font-extrabold text-sm cursor-pointer"
            >
              Hiện tất cả bài học
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {renderedLessons.map((lesson) => {
                const realCourseId = lesson.courseId ?? course.id;
                const oKey = offlineKey(realCourseId, lesson.id);
                return (
                  <LessonCard
                    key={oKey}
                    lesson={lesson}
                    courseId={course.id}
                    progress={progress[progressKey(realCourseId, lesson.id)] ?? null}
                    isDownloaded={Boolean(downloadedMap[oKey])}
                    isFavorite={Boolean(favoritesMap[oKey])}
                    downloadProgress={progressMap[oKey]}
                    downloadError={errorMap[oKey]}
                    onOpen={(l) => {
                      saveViewState();
                      onSelectLesson(l);
                    }}
                    onDownloadOffline={downloadLesson}
                    onToggleFavorite={toggleFavorite}
                  />
                );
              })}
            </div>
            {visibleCount < visibleLessons.length && (
              <div ref={sentinelRef} className="h-12 flex items-center justify-center mt-4">
                <span className="text-xs font-bold text-slate-500">
                  Đang hiển thị {renderedLessons.length}/{visibleLessons.length} mô hình...
                </span>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
