import { memo } from 'react';
import { CheckCircle2, ChevronRight, Layers } from 'lucide-react';
import type { CourseSummary } from '../types/content';
import { parseCourseAssetPath, resolveContentUrl } from '../services/contentService';
import { getCourseTheme } from '../services/courseTheme';
import { SafeCoverImg } from './SafeCoverImg';

interface CourseCardProps {
  course: CourseSummary;
  index?: number;
  completedCount: number;
  onOpen: (course: CourseSummary) => void;
}

export const CourseCard = memo(function CourseCard({ course, index = 0, completedCount, onOpen }: CourseCardProps) {
  const total = course.lessonCount;
  const pct = total > 0 ? Math.round((completedCount / total) * 100) : 0;
  const isFinished = total > 0 && completedCount === total;
  const theme = getCourseTheme(course.id, index);
  const parsedCover = parseCourseAssetPath(course.cover);

  return (
    <button
      type="button"
      onClick={() => onOpen(course)}
      className={`clay-card group text-left bg-white rounded-[24px] border-[3px] border-slate-200 ${theme.borderHover} overflow-hidden flex flex-col cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300`}
    >
      {/* Tactile LEGO brick top strip with 4 studs */}
      <div className={`${theme.stripBg} px-4 py-2 flex items-center justify-between`}>
        <div className="flex items-center gap-2" aria-hidden="true">
          {[0, 1, 2, 3].map((stud) => (
            <span
              key={stud}
              className={`w-3.5 h-2.5 rounded-t-md ${theme.studBg} border border-white/30 shadow-inner`}
            />
          ))}
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-white/95 text-slate-900 shadow-sm">
          <Layers className="w-3.5 h-3.5 text-[#006cb7]" aria-hidden="true" />
          {total} bài
        </span>
      </div>

      {/* Model cover preview */}
      <div className="relative aspect-[16/10] bg-gradient-to-b from-slate-50 to-white overflow-hidden border-b-2 border-slate-100">
        <SafeCoverImg
          src={resolveContentUrl(course.cover)}
          alt={course.title}
          loading="lazy"
          offlineCourseId={parsedCover?.courseId}
          offlineLessonId={parsedCover?.lessonId}
          offlineAssetRel={parsedCover?.assetRel}
          className="w-full h-full object-contain p-3.5 group-hover:scale-105 transition-transform duration-300"
        />
        {isFinished && (
          <span className="absolute bottom-2.5 left-3 inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-700 text-white shadow">
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            Hoàn thành!
          </span>
        )}
      </div>

      {/* Card body */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3.5">
        <div>
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-lg sm:text-[19px] font-extrabold text-slate-900 leading-snug line-clamp-2 group-hover:text-[#006cb7] transition-colors">
              {course.title}
            </h3>
            <span
              className={`w-9 h-9 rounded-2xl ${theme.badgeBg} ${theme.badgeText} flex items-center justify-center shrink-0 mt-0.5 group-hover:translate-x-0.5 transition-transform`}
              aria-hidden="true"
            >
              <ChevronRight className="w-5 h-5 stroke-[2.6]" />
            </span>
          </div>
          {course.description && (
            <p className="mt-1.5 text-xs font-semibold text-slate-500 line-clamp-2 leading-relaxed">
              {course.description}
            </p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between text-xs font-extrabold text-slate-600 mb-1.5">
            <span>
              Đã lắp {completedCount}/{total} mô hình
            </span>
            <span className={theme.badgeText}>{pct}%</span>
          </div>
          <div className="h-3 rounded-full bg-slate-100 border border-slate-200/80 overflow-hidden p-0.5">
            <div
              className={`h-full rounded-full bg-gradient-to-r ${theme.progressBar} transition-all duration-300`}
              style={{ width: `${Math.max(pct, completedCount > 0 ? 8 : 0)}%` }}
            />
          </div>
        </div>
      </div>
    </button>
  );
});
