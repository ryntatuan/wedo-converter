import { CheckCircle2, Layers } from 'lucide-react';
import type { CourseSummary } from '../types/content';
import { resolveContentUrl } from '../services/contentService';

interface CourseCardProps {
  course: CourseSummary;
  completedCount: number;
  onOpen: (course: CourseSummary) => void;
}

export function CourseCard({ course, completedCount, onOpen }: CourseCardProps) {
  const total = course.lessonCount;
  const pct = total > 0 ? Math.round((completedCount / total) * 100) : 0;

  return (
    <button
      type="button"
      onClick={() => onOpen(course)}
      className="group text-left bg-white rounded-3xl border-2 border-slate-200 hover:border-[#006cb7] shadow-sm hover:shadow-xl transition-all duration-200 overflow-hidden flex flex-col cursor-pointer active:scale-[0.985]"
    >
      <div className="relative aspect-[16/10] bg-slate-50 overflow-hidden border-b border-slate-100">
        <img
          src={resolveContentUrl(course.cover)}
          alt={course.title}
          loading="lazy"
          className="w-full h-full object-contain p-3 group-hover:scale-105 transition-transform duration-300"
        />
        <span className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-[#006cb7] text-white shadow">
          <Layers className="w-3.5 h-3.5" />
          {total} bài
        </span>
        {completedCount > 0 && completedCount === total && (
          <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold bg-emerald-500 text-white shadow">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Hoàn thành
          </span>
        )}
      </div>

      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3">
        <h3 className="text-base sm:text-lg font-extrabold text-slate-900 leading-snug line-clamp-2 group-hover:text-[#006cb7] transition-colors">
          {course.title}
        </h3>

        <div>
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 mb-1.5">
            <span>Đã xong {completedCount}/{total} bài</span>
            <span className="text-[#006cb7]">{pct}%</span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#006cb7] to-emerald-500 transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>
    </button>
  );
}
