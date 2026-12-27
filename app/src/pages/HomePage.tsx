import { useMemo, useState } from 'react';
import { Blocks, Search, Star } from 'lucide-react';
import type { Catalog, CourseSummary, LessonSummary, ProgressMap } from '../types/content';
import { countTotalStars, getCourseCompletion, progressKey } from '../services/progressStore';
import { CourseCard } from '../components/CourseCard';
import { LessonCard } from '../components/LessonCard';
import { ApkDownloadSection } from '../components/ApkDownloadSection';

interface HomePageProps {
  catalog: Catalog;
  progress: ProgressMap;
  onSelectCourse: (course: CourseSummary) => void;
  onSelectLesson: (course: CourseSummary, lesson: LessonSummary) => void;
}

export function HomePage({ catalog, progress, onSelectCourse, onSelectLesson }: HomePageProps) {
  const [query, setQuery] = useState('');
  const totalStars = useMemo(() => countTotalStars(progress), [progress]);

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

  return (
    <div className="min-h-full bg-[#f4f7fb] flex flex-col">
      {/* Header */}
      <header className="bg-gradient-to-r from-[#005c9e] via-[#006cb7] to-[#0284c7] text-white shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <Blocks className="w-7 h-7 sm:w-8 sm:h-8 text-amber-300" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight leading-tight">
                WeDo Builder
              </h1>
              <p className="text-xs sm:text-sm text-sky-100 font-medium">
                Thư viện hướng dẫn lắp ráp · {catalog.stats.lessons} bài học
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-72">
              <Search className="w-4 h-4 text-sky-200 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm tên mô hình hoặc khóa học..."
                className="w-full h-11 pl-10 pr-4 rounded-full bg-white/18 border border-white/30 text-white placeholder:text-sky-100 text-sm font-semibold focus:outline-none focus:bg-white focus:text-slate-900 focus:placeholder:text-slate-400 transition"
              />
            </div>

            <div className="h-11 px-4 rounded-full bg-amber-400 text-amber-950 font-black text-sm flex items-center gap-1.5 shadow shrink-0">
              <Star className="w-4 h-4 fill-amber-950" />
              <span>{totalStars}</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex-1">
        {trimmed ? (
          <>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 mb-4">
              Kết quả tìm kiếm cho “{query.trim()}” ({searchResults.length})
            </h2>
            {searchResults.length === 0 ? (
              <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center text-slate-500 font-semibold">
                Chưa tìm thấy bài học phù hợp. Con thử gõ từ khóa khác nhé!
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
                <h2 className="text-lg sm:text-2xl font-black text-slate-900">
                  Chọn khóa học để bắt đầu
                </h2>
                <p className="text-sm text-slate-500 mt-0.5">
                  Chạm vào một bộ mô hình bên dưới để xem các bài lắp ráp
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
              {catalog.courses.map((course) => {
                const { completed } = getCourseCompletion(course, progress);
                return (
                  <CourseCard
                    key={course.id}
                    course={course}
                    completedCount={completed}
                    onOpen={onSelectCourse}
                  />
                );
              })}
            </div>

            <ApkDownloadSection />
          </>
        )}
      </main>
    </div>
  );
}
