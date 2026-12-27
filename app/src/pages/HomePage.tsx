import { useMemo, useState } from 'react';
import { Award, Play, Search, Sparkles, Star, X } from 'lucide-react';
import type { Catalog, CourseSummary, LessonSummary, ProgressMap } from '../types/content';
import {
  countCompletedLessons,
  countTotalStars,
  getCourseCompletion,
  getLatestInProgress,
  progressKey,
} from '../services/progressStore';
import { resolveContentUrl } from '../services/contentService';
import { CourseCard } from '../components/CourseCard';
import { LessonCard } from '../components/LessonCard';
import { ApkDownloadSection } from '../components/ApkDownloadSection';

interface HomePageProps {
  catalog: Catalog;
  progress: ProgressMap;
  onSelectCourse: (course: CourseSummary) => void;
  onSelectLesson: (course: CourseSummary, lesson: LessonSummary) => void;
}

type HomeFilter = 'all' | 'in-progress' | 'completed';

/** Custom friendly LEGO brick mascot SVG (no emoji, scales crisply) */
function BrickMascotSvg() {
  return (
    <svg
      viewBox="0 0 64 64"
      className="w-12 h-12 sm:w-14 sm:h-14 animate-bob shrink-0"
      aria-hidden="true"
    >
      <rect x="14" y="8" width="14" height="10" rx="3" fill="#fbbf24" stroke="#92400e" strokeWidth="2.5" />
      <rect x="36" y="8" width="14" height="10" rx="3" fill="#fbbf24" stroke="#92400e" strokeWidth="2.5" />
      <rect x="8" y="16" width="48" height="38" rx="10" fill="#f59e0b" stroke="#92400e" strokeWidth="2.5" />
      <circle cx="24" cy="33" r="4.2" fill="#0f172a" />
      <circle cx="40" cy="33" r="4.2" fill="#0f172a" />
      <circle cx="25.2" cy="31.7" r="1.3" fill="#ffffff" />
      <circle cx="41.2" cy="31.7" r="1.3" fill="#ffffff" />
      <path d="M24 42 Q32 48 40 42" fill="none" stroke="#0f172a" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function HomePage({ catalog, progress, onSelectCourse, onSelectLesson }: HomePageProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<HomeFilter>('all');

  const totalStars = useMemo(() => countTotalStars(progress), [progress]);
  const completedTotal = useMemo(() => countCompletedLessons(progress), [progress]);

  const resumeItem = useMemo(() => {
    const latest = getLatestInProgress(progress);
    if (!latest) return null;
    const course = catalog.courses.find((c) => c.id === latest.courseId);
    const lesson = course?.lessons.find((l) => l.id === latest.lessonId);
    if (!course || !lesson) return null;
    return { course, lesson, progress: latest.progress };
  }, [catalog, progress]);

  const trimmed = query.trim().toLowerCase();

  const searchResults = useMemo(() => {
    if (!trimmed) return [];
    const hits: Array<{ course: CourseSummary; lesson: LessonSummary }> = [];
    for (const course of catalog.courses) {
      for (const lesson of course.lessons) {
        if (
          lesson.title.toLowerCase().includes(trimmed) ||
          course.title.toLowerCase().includes(trimmed)
        ) {
          hits.push({ course, lesson });
        }
      }
    }
    return hits;
  }, [catalog, trimmed]);

  const filteredCourses = useMemo(() => {
    if (filter === 'all') return catalog.courses;
    return catalog.courses.filter((course) => {
      const hasInProgress = course.lessons.some((l) => {
        const p = progress[progressKey(course.id, l.id)];
        return p && !p.completed && p.currentIndex > 0;
      });
      const hasCompleted = course.lessons.some(
        (l) => progress[progressKey(course.id, l.id)]?.completed,
      );
      return filter === 'in-progress' ? hasInProgress : hasCompleted;
    });
  }, [catalog.courses, filter, progress]);

  return (
    <div className="min-h-full bg-stud-pattern flex flex-col">
      {/* Playful Kids Hero Banner */}
      <header className="bg-gradient-to-br from-[#00589b] via-[#006cb7] to-[#0ea5e9] text-white shadow-lg border-b-4 border-[#00467a] pt-[env(safe-area-inset-top)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-15 h-15 sm:w-16 sm:h-16 rounded-2xl bg-white/15 border-2 border-white/30 flex items-center justify-center shadow-inner shrink-0">
                <BrickMascotSvg />
              </div>
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-xs font-extrabold text-amber-200 mb-1">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  Xưởng lắp ráp Robotics nhí
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight leading-none">
                  WeDo Builder
                </h1>
                <p className="text-xs sm:text-sm text-sky-100 font-bold mt-1">
                  {catalog.stats.courses} khóa học · {catalog.stats.lessons} mô hình lắp ráp
                </p>
              </div>
            </div>

            {/* Achievement Pills */}
            <div className="flex items-center gap-2.5">
              <div
                className="min-h-[44px] px-4 rounded-2xl bg-amber-300 border-b-4 border-amber-500 text-amber-950 font-extrabold text-sm flex items-center gap-2 shadow"
                title="Số ngôi sao con đã thu thập"
              >
                <Star className="w-5 h-5 fill-amber-950" aria-hidden="true" />
                <span>{totalStars} sao</span>
              </div>
              <div
                className="min-h-[44px] px-4 rounded-2xl bg-white/18 border-2 border-white/30 text-white font-extrabold text-sm flex items-center gap-2"
                title="Số mô hình con đã lắp xong"
              >
                <Award className="w-5 h-5 text-emerald-300" aria-hidden="true" />
                <span>
                  {completedTotal}/{catalog.stats.lessons} xong
                </span>
              </div>
            </div>
          </div>

          {/* Search bar + Filter chips */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-xl">
              <Search
                className="w-5 h-5 text-[#006cb7] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Tìm tên mô hình hoặc khóa học"
                placeholder="Tìm khủng long, robot, xe cần cẩu..."
                className="w-full h-12 pl-12 pr-11 rounded-2xl bg-white border-[3px] border-white/60 text-slate-900 placeholder:text-slate-400 text-sm sm:text-base font-bold shadow-sm focus:outline-none focus:ring-4 focus:ring-amber-300 transition"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {!trimmed && (
              <div className="flex items-center gap-2 flex-wrap" role="group" aria-label="Lọc khóa học">
                {(
                  [
                    { id: 'all', label: 'Tất cả khóa' },
                    { id: 'in-progress', label: 'Đang lắp dở' },
                    { id: 'completed', label: 'Đã có sao' },
                  ] as const
                ).map((tab) => {
                  const active = filter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setFilter(tab.id)}
                      className={`brick-btn min-h-[44px] px-4 rounded-2xl font-extrabold text-xs sm:text-sm cursor-pointer border-b-4 transition ${
                        active
                          ? 'bg-amber-300 border-amber-500 text-amber-950 shadow'
                          : 'bg-white/15 hover:bg-white/25 border-white/20 text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-[max(2rem,env(safe-area-inset-bottom))] flex-1">
        {/* Quick Resume Banner when child paused mid-build */}
        {!trimmed && resumeItem && (
          <section
            aria-label="Tiếp tục bài đang lắp"
            className="mb-7 rounded-[24px] bg-gradient-to-r from-emerald-500 to-teal-500 border-[3px] border-emerald-700/30 shadow-md p-4 sm:p-5 text-white flex flex-col sm:flex-row items-center justify-between gap-4"
          >
            <div className="flex items-center gap-4 min-w-0 w-full sm:w-auto">
              <img
                src={resolveContentUrl(resumeItem.lesson.cover)}
                alt={resumeItem.lesson.title}
                className="w-20 h-14 sm:w-24 sm:h-16 object-contain rounded-2xl bg-white p-1.5 border-2 border-white/60 shrink-0"
              />
              <div className="min-w-0">
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-white/20 text-xs font-extrabold mb-1">
                  Đang lắp dở · Bước {resumeItem.progress.currentIndex + 1}/{resumeItem.lesson.slideCount}
                </span>
                <h2 className="font-display text-lg sm:text-xl font-extrabold truncate">
                  {resumeItem.lesson.title}
                </h2>
                <p className="text-xs font-bold text-emerald-50 truncate">
                  {resumeItem.course.title}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onSelectLesson(resumeItem.course, resumeItem.lesson)}
              className="brick-btn w-full sm:w-auto min-h-[48px] px-6 rounded-2xl bg-amber-300 hover:bg-amber-400 border-b-4 border-amber-600 text-amber-950 font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white"
            >
              <Play className="w-5 h-5 fill-current" aria-hidden="true" />
              Lắp tiếp ngay
            </button>
          </section>
        )}

        {trimmed ? (
          <>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 mb-4">
              Kết quả tìm kiếm cho “{query.trim()}” ({searchResults.length})
            </h2>
            {searchResults.length === 0 ? (
              <div className="bg-white rounded-[24px] border-[3px] border-slate-200 p-10 text-center text-slate-600 font-bold">
                Chưa tìm thấy mô hình phù hợp. Con thử gõ từ khóa khác (như “khủng long”, “xe”, “robot”) nhé!
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {searchResults.map(({ course, lesson }) => (
                  <LessonCard
                    key={`${course.id}/${lesson.id}`}
                    lesson={lesson}
                    progress={progress[progressKey(course.id, lesson.id)] ?? null}
                    onOpen={(l) => onSelectLesson(course, l)}
                  />
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <div className="flex items-end justify-between gap-4 mb-5">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900">
                  Chọn bộ lắp ráp để bắt đầu
                </h2>
                <p className="text-sm font-semibold text-slate-600 mt-0.5">
                  Chạm vào một hộp mô hình nhiều màu bên dưới để xem từng bài học nhé!
                </p>
              </div>
            </div>

            {filteredCourses.length === 0 ? (
              <div className="bg-white rounded-[24px] border-[3px] border-slate-200 p-10 text-center">
                <p className="text-base font-bold text-slate-600 mb-4">
                  {filter === 'in-progress'
                    ? 'Chưa có mô hình nào đang lắp dở.'
                    : 'Con chưa hoàn thành mô hình nào — hãy chọn một khóa và bắt đầu nhé!'}
                </p>
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className="brick-btn min-h-[48px] px-6 rounded-2xl bg-[#006cb7] border-b-4 border-[#00467a] text-white font-extrabold text-sm cursor-pointer"
                >
                  Xem tất cả khóa học
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredCourses.map((course, idx) => {
                  const { completed } = getCourseCompletion(course, progress);
                  return (
                    <CourseCard
                      key={course.id}
                      course={course}
                      index={idx}
                      completedCount={completed}
                      onOpen={onSelectCourse}
                    />
                  );
                })}
              </div>
            )}

            <ApkDownloadSection />
          </>
        )}
      </main>
    </div>
  );
}
