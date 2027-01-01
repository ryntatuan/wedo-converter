import { memo } from 'react';
import {
  CheckCircle2,
  Code2,
  Download,
  FileStack,
  Heart,
  Play,
} from 'lucide-react';
import type { LessonProgress, LessonSummary } from '../types/content';
import { isLessonBundled, isR2Configured, resolveContentUrl } from '../services/contentService';
import { isLessonCompleted, isLessonInProgress } from '../services/progressStore';
import { SafeCoverImg } from './SafeCoverImg';

interface LessonCardProps {
  lesson: LessonSummary;
  courseId: string;
  progress: LessonProgress | null;
  isDownloaded?: boolean;
  isFavorite?: boolean;
  downloadProgress?: number;
  downloadError?: string;
  onOpen: (lesson: LessonSummary) => void;
  onDownloadOffline?: (courseId: string, lessonId: string) => void;
  onToggleFavorite?: (courseId: string, lessonId: string) => void;
}

export const LessonCard = memo(function LessonCard({
  lesson,
  courseId,
  progress,
  isDownloaded = false,
  isFavorite = false,
  downloadProgress,
  downloadError,
  onOpen,
  onDownloadOffline,
  onToggleFavorite,
}: LessonCardProps) {
  const realCourseId = lesson.courseId ?? courseId;
  const bundled = isLessonBundled(realCourseId, lesson.id);
  const isReady = bundled || isDownloaded;
  const isDownloading = typeof downloadProgress === 'number';
  const r2Ready = isR2Configured();
  const needsDownload = !isReady && r2Ready && Boolean(onDownloadOffline);

  const isCompleted = isLessonCompleted(progress, lesson.slideCount);
  const currentStep = progress ? Math.min(progress.currentIndex + 1, lesson.slideCount) : 0;
  const isInProgress = isLessonInProgress(progress, lesson.slideCount);
  const pct =
    isCompleted
      ? 100
      : isInProgress && lesson.slideCount > 0
        ? Math.round((currentStep / lesson.slideCount) * 100)
        : 0;

  const handlePrimaryAction = () => {
    if (needsDownload && onDownloadOffline) {
      if (!isDownloading) onDownloadOffline(realCourseId, lesson.id);
      return;
    }
    onOpen(lesson);
  };

  return (
    <div className="clay-card group bg-white rounded-[24px] border-[3px] border-slate-200 hover:border-[#006cb7] overflow-hidden flex flex-col">
      {/* Clickable cover + title area */}
      <button
        type="button"
        disabled={needsDownload && isDownloading}
        onClick={handlePrimaryAction}
        className="text-left flex-1 flex flex-col cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-amber-300"
      >
        <div className="relative w-full aspect-[16/10] bg-gradient-to-b from-sky-50/70 to-white overflow-hidden border-b-2 border-slate-100">
          <SafeCoverImg
            src={resolveContentUrl(lesson.cover)}
            alt={lesson.title}
            loading="lazy"
            offlineCourseId={realCourseId}
            offlineLessonId={lesson.id}
            offlineAssetRel="cover.webp"
            className={`w-full h-full object-contain p-3.5 transition-transform duration-300 ${
              isDownloading ? '' : 'group-hover:scale-105'
            }`}
          />

          {isCompleted ? (
            <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-extrabold bg-amber-300 text-amber-950 border-2 border-amber-400 shadow-sm">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              Đã xong
            </span>
          ) : isInProgress ? (
            <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-700 text-white shadow-sm">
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

        <div className="p-4 sm:p-5 pb-2 flex-1 flex flex-col justify-between">
          <div>
            <h3
              className={`font-display text-lg font-extrabold text-slate-900 leading-snug line-clamp-2 transition-colors ${
                isDownloading ? '' : 'group-hover:text-[#006cb7]'
              }`}
            >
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
          <div className="h-1.5 rounded-full bg-sky-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#006cb7] transition-all duration-200"
              style={{ width: `${Math.max(8, downloadProgress)}%` }}
            />
          </div>
        )}

        {downloadError && !isDownloading && (
          <p className="text-xs font-bold text-rose-700 line-clamp-2">{downloadError}</p>
        )}

        <div className="flex items-center gap-2">
          {needsDownload ? (
            <button
              type="button"
              disabled={isDownloading}
              onClick={handlePrimaryAction}
              title={
                lesson.sizeMB
                  ? `Tải bài học về máy (~${lesson.sizeMB.toFixed(1)} MB)`
                  : 'Tải bài học về máy'
              }
              className={`brick-btn flex-1 min-h-[44px] px-4 rounded-2xl border-b-4 font-extrabold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300 ${
                isDownloading
                  ? 'bg-sky-100 border-sky-300 text-[#00528c]'
                  : 'bg-[#006cb7] border-[#00467a] text-white hover:bg-[#00589b]'
              }`}
            >
              <Download
                className={`w-4 h-4 stroke-[2.5] ${isDownloading ? 'animate-bounce' : ''}`}
                aria-hidden="true"
              />
              <span>{isDownloading ? `Đang tải ${downloadProgress}%` : 'Tải bài học'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePrimaryAction}
              className={`brick-btn flex-1 min-h-[44px] px-4 rounded-2xl border-b-4 font-extrabold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300 ${
                isCompleted
                  ? 'bg-amber-300 border-amber-500 text-amber-950 hover:bg-amber-400'
                  : isInProgress
                    ? 'bg-emerald-700 border-emerald-900 text-white hover:bg-emerald-800'
                    : 'bg-[#e0f0fb] border-[#93c5fd] text-[#00528c] hover:bg-[#006cb7] hover:border-[#00467a] hover:text-white'
              }`}
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>{isCompleted ? 'Lắp lại' : isInProgress ? 'Lắp tiếp' : 'Lắp ngay'}</span>
            </button>
          )}

          {onToggleFavorite && (
            <button
              type="button"
              aria-pressed={isFavorite}
              aria-label={
                isFavorite
                  ? `Bỏ yêu thích bài ${lesson.title}`
                  : `Thêm bài ${lesson.title} vào yêu thích`
              }
              title={isFavorite ? 'Bỏ yêu thích' : 'Yêu thích'}
              onClick={() => onToggleFavorite(realCourseId, lesson.id)}
              className={`brick-btn w-11 h-11 rounded-2xl border-2 border-b-4 flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300 ${
                isFavorite
                  ? 'bg-rose-50 hover:bg-rose-100 border-rose-300 border-b-rose-400 text-rose-600'
                  : 'bg-slate-100 hover:bg-rose-50 border-slate-200 border-b-slate-300 text-slate-600 hover:text-rose-500'
              }`}
            >
              <Heart
                className={`w-4 h-4 ${isFavorite ? 'fill-rose-500 text-rose-500' : 'stroke-[2.4]'}`}
                aria-hidden="true"
              />
            </button>
          )}
        </div>
      </div>
    </div>
  );
});
