import { Code2, FileStack, Play, Star } from 'lucide-react';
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
  const isInProgress = !isCompleted && currentStep > 1;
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
      className="clay-card group text-left bg-white rounded-[24px] border-[3px] border-slate-200 hover:border-[#006cb7] overflow-hidden flex flex-col cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
    >
      <div className="relative aspect-[16/10] bg-gradient-to-b from-sky-50/70 to-white overflow-hidden border-b-2 border-slate-100">
        <img
          src={resolveContentUrl(lesson.cover)}
          alt={lesson.title}
          loading="lazy"
          className="w-full h-full object-contain p-3.5 group-hover:scale-105 transition-transform duration-300"
        />

        {isCompleted ? (
          <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-extrabold bg-amber-300 text-amber-950 border-2 border-amber-400 shadow-sm">
            <Star className="w-3.5 h-3.5 fill-amber-950" aria-hidden="true" />
            Đã xong
          </span>
        ) : isInProgress ? (
          <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-500 text-white shadow-sm">
            Đang lắp: {currentStep}/{lesson.slideCount}
          </span>
        ) : null}

        {lesson.hasProgramSlide && (
          <span className="absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold bg-violet-600 text-white shadow-sm">
            <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
            Lập trình
          </span>
        )}
      </div>

      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3.5">
        <div>
          <h3 className="font-display text-lg font-extrabold text-slate-900 leading-snug line-clamp-2 group-hover:text-[#006cb7] transition-colors">
            {lesson.title}
          </h3>
          <div className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-500">
            <FileStack className="w-3.5 h-3.5 text-[#006cb7]" aria-hidden="true" />
            <span>{lesson.slideCount} bước hướng dẫn</span>
          </div>
        </div>

        <div className="space-y-2.5">
          {pct > 0 && (
            <div className="h-2.5 rounded-full bg-slate-100 border border-slate-200/70 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isCompleted ? 'bg-amber-400' : 'bg-emerald-500'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
          )}

          <div
            className={`brick-btn w-full min-h-[44px] px-4 rounded-2xl border-b-4 font-extrabold text-sm flex items-center justify-center gap-2 transition-colors ${
              isCompleted
                ? 'bg-amber-300 border-amber-500 text-amber-950 group-hover:bg-amber-400'
                : isInProgress
                  ? 'bg-emerald-500 border-emerald-700 text-white group-hover:bg-emerald-600'
                  : 'bg-[#e0f0fb] border-[#93c5fd] text-[#00528c] group-hover:bg-[#006cb7] group-hover:border-[#00467a] group-hover:text-white'
            }`}
          >
            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            <span>{isCompleted ? 'Lắp lại' : isInProgress ? 'Lắp tiếp' : 'Lắp ngay'}</span>
          </div>
        </div>
      </div>
    </button>
  );
}
