import { Code2, Play, Star } from 'lucide-react';
import type { LessonProgress, LessonSummary } from '../types/content';
import { resolveContentUrl } from '../services/contentService';

interface LessonCardProps {
  lesson: LessonSummary;
  progress: LessonProgress | null;
  onOpen: (lesson: LessonSummary) => void;
}

export function LessonCard({ lesson, progress, onOpen }: LessonCardProps) {
  const isCompleted = Boolean(progress?.completed);
  const currentStep = progress ? Math.min(progress.currentIndex + 1, lesson.slideCount) : 0;
  const pct =
    isCompleted
      ? 100
      : currentStep > 0 && lesson.slideCount > 0
        ? Math.round((currentStep / lesson.slideCount) * 100)
        : 0;

  return (
    <button
      type="button"
      onClick={() => onOpen(lesson)}
      className="group text-left bg-white rounded-3xl border-2 border-slate-200 hover:border-[#006cb7] shadow-sm hover:shadow-xl transition-all duration-200 overflow-hidden flex flex-col cursor-pointer active:scale-[0.985]"
    >
      <div className="relative aspect-[16/10] bg-slate-50 overflow-hidden border-b border-slate-100">
        <img
          src={resolveContentUrl(lesson.cover)}
          alt={lesson.title}
          loading="lazy"
          className="w-full h-full object-contain p-3 group-hover:scale-105 transition-transform duration-300"
        />

        {isCompleted ? (
          <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold bg-amber-400 text-amber-950 shadow">
            <Star className="w-3.5 h-3.5 fill-amber-950" />
            Đã xong
          </span>
        ) : currentStep > 1 ? (
          <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold bg-emerald-500 text-white shadow">
            Đang lắp: {currentStep}/{lesson.slideCount}
          </span>
        ) : null}

        {lesson.hasProgramSlide && (
          <span className="absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold bg-violet-600 text-white shadow">
            <Code2 className="w-3.5 h-3.5" />
            Lập trình
          </span>
        )}
      </div>

      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3">
        <div>
          <h3 className="text-base sm:text-lg font-extrabold text-slate-900 leading-snug line-clamp-2 group-hover:text-[#006cb7] transition-colors">
            {lesson.title}
          </h3>
          <div className="mt-1 text-xs font-bold text-slate-500">
            {lesson.slideCount} trang hướng dẫn
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex-1">
            <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isCompleted ? 'bg-amber-400' : 'bg-[#006cb7]'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
          <span className="w-10 h-10 rounded-full bg-[#e0f0fb] text-[#006cb7] group-hover:bg-[#006cb7] group-hover:text-white flex items-center justify-center transition-colors shrink-0">
            <Play className="w-5 h-5 fill-current ml-0.5" />
          </span>
        </div>
      </div>
    </button>
  );
}
