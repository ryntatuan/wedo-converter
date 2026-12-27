import { ArrowLeft, Star } from 'lucide-react';
import type { CourseSummary, LessonSummary, ProgressMap } from '../types/content';
import { getCourseCompletion, progressKey } from '../services/progressStore';
import { LessonCard } from '../components/LessonCard';

interface CoursePageProps {
  course: CourseSummary;
  progress: ProgressMap;
  onBack: () => void;
  onSelectLesson: (lesson: LessonSummary) => void;
}

export function CoursePage({ course, progress, onBack, onSelectLesson }: CoursePageProps) {
  const { completed, total } = getCourseCompletion(course, progress);

  return (
    <div className="min-h-full bg-[#f4f7fb] flex flex-col">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-18 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="h-10 sm:h-11 px-3.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-sm flex items-center gap-1.5 cursor-pointer shrink-0 active:scale-95 transition"
            >
              <ArrowLeft className="w-5 h-5" />
              <span>Khóa học</span>
            </button>
            <h1 className="text-base sm:text-xl font-black text-slate-900 truncate">
              {course.title}
            </h1>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-amber-100 text-amber-900 text-xs sm:text-sm font-extrabold shrink-0">
            <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
            <span>
              {completed}/{total} bài
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex-1">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {course.lessons.map((lesson) => (
            <LessonCard
              key={lesson.id}
              lesson={lesson}
              progress={progress[progressKey(course.id, lesson.id)] ?? null}
              onOpen={onSelectLesson}
            />
          ))}
        </div>
      </main>
    </div>
  );
}
