import {
  CheckCircle2,
  Cloud,
  Code2,
  Download,
  FileStack,
  Play,
  Star,
  Trash2,
} from 'lucide-react';
import type { LessonProgress, LessonSummary } from '../types/content';
import { isLessonBundled, isR2Configured, resolveContentUrl } from '../services/contentService';
import { SafeCoverImg } from './SafeCoverImg';

interface LessonCardProps {
  lesson: LessonSummary;
  courseId: string;
  progress: LessonProgress | null;
  isDownloaded?: boolean;
  downloadProgress?: number;
  downloadError?: string;
  onOpen: (lesson: LessonSummary) => void;
  onDownloadOffline?: (courseId: string, lessonId: string) => void;
  onRemoveOffline?: (courseId: string, lessonId: string) => void;
}

export function LessonCard({
  lesson,
  courseId,
  progress,
  isDownloaded = false,
  downloadProgress,
  downloadError,
  onOpen,
  onDownloadOffline,
  onRemoveOffline,
}: LessonCardProps) {
  const realCourseId = lesson.courseId ?? courseId;
  const bundled = isLessonBundled(realCourseId, lesson.id);
  const isDownloading = typeof downloadProgress === 'number';
  const r2Ready = isR2Configured();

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
    <div className="clay-card group bg-white rounded-[24px] border-[3px] border-slate-200 hover:border-[#006cb7] overflow-hidden flex flex-col">
      {/* Clickable cover + title area */}
      <button
        type="button"
        onClick={() => onOpen(lesson)}
        className="text-left flex-1 flex flex-col cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-amber-300"
      >
        <div className="relative w-full aspect-[16/10] bg-gradient-to-b from-sky-50/70 to-white overflow-hidden border-b-2 border-slate-100">
          <SafeCoverImg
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

          {/* Availability badge (Bundled / Downloaded Offline / Cloud MB) */}
          {bundled ? (
            <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-xs">
              <CheckCircle2 className="w-3 h-3 text-emerald-600" aria-hidden="true" />
              Có sẵn
            </span>
          ) : isDownloaded ? (
            <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-sky-50 text-sky-800 border border-sky-200 shadow-xs">
              <CheckCircle2 className="w-3 h-3 text-sky-600" aria-hidden="true" />
              Đã tải offline
            </span>
          ) : (
            <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-slate-100/95 text-slate-700 border border-slate-200 shadow-xs">
              <Cloud className="w-3 h-3 text-[#006cb7]" aria-hidden="true" />
              {lesson.sizeMB ? `Cloud · ${lesson.sizeMB.toFixed(1)} MB` : 'Cloud'}
            </span>
          )}
        </div>

        <div className="p-4 sm:p-5 pb-2 flex-1 flex flex-col justify-between">
          <div>
            <h3 className="font-display text-lg font-extrabold text-slate-900 leading-snug line-clamp-2 group-hover:text-[#006cb7] transition-colors">
              {lesson.title}
            </h3>
            <div className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-500">
              <FileStack className="w-3.5 h-3.5 text-[#006cb7]" aria-hidden="true" />
              <span>{lesson.slideCount} bước hướng dẫn</span>
            </div>
          </div>
        </div>
      </button>

      {/* Progress bar & Actions */}
      <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-2 space-y-2.5">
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

        {isDownloading && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-extrabold text-[#006cb7]">
              <span>Đang tải về máy...</span>
              <span>{downloadProgress}%</span>
            </div>
            <div className="h-2 rounded-full bg-sky-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#006cb7] transition-all duration-200"
                style={{ width: `${Math.max(8, downloadProgress)}%` }}
              />
            </div>
          </div>
        )}

        {downloadError && !isDownloading && (
          <p className="text-[11px] font-bold text-rose-600 line-clamp-2">{downloadError}</p>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onOpen(lesson)}
            className={`brick-btn flex-1 min-h-[44px] px-4 rounded-2xl border-b-4 font-extrabold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300 ${
              isCompleted
                ? 'bg-amber-300 border-amber-500 text-amber-950 hover:bg-amber-400'
                : isInProgress
                  ? 'bg-emerald-500 border-emerald-700 text-white hover:bg-emerald-600'
                  : 'bg-[#e0f0fb] border-[#93c5fd] text-[#00528c] hover:bg-[#006cb7] hover:border-[#00467a] hover:text-white'
            }`}
          >
            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            <span>{isCompleted ? 'Lắp lại' : isInProgress ? 'Lắp tiếp' : 'Lắp ngay'}</span>
          </button>

          {!bundled && !isDownloaded && onDownloadOffline && r2Ready && (
            <button
              type="button"
              disabled={isDownloading}
              onClick={() => onDownloadOffline(realCourseId, lesson.id)}
              title="Tải bài học về máy để xem không cần mạng"
              aria-label={`Tải offline bài ${lesson.title}`}
              className="brick-btn w-11 h-11 rounded-2xl bg-slate-100 hover:bg-sky-100 border-2 border-slate-200 border-b-4 border-b-slate-300 text-[#006cb7] flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
            >
              <Download className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
            </button>
          )}

          {!bundled && isDownloaded && onRemoveOffline && (
            <button
              type="button"
              onClick={() => onRemoveOffline(realCourseId, lesson.id)}
              title="Xóa bản tải offline để tiết kiệm dung lượng"
              aria-label={`Xóa dữ liệu offline bài ${lesson.title}`}
              className="brick-btn w-11 h-11 rounded-2xl bg-rose-50 hover:bg-rose-100 border-2 border-rose-200 border-b-4 border-b-rose-300 text-rose-600 flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
            >
              <Trash2 className="w-4 h-4 stroke-[2.4]" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
