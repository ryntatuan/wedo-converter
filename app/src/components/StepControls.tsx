import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Blocks,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Grid2x2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { SlideItem } from '../types/content';
import { resolveLessonAssetUrl } from '../services/contentService';

interface TopBarProps {
  title: string;
  slide: SlideItem;
  muted: boolean;
  offlineState?: 'bundled' | 'downloaded' | 'downloading' | 'remote' | 'unconfigured';
  downloadPct?: number;
  downloadError?: string;
  onSaveOffline?: () => void;
  onBack: () => void;
  onToggleMuted: () => void;
  onToggleDrawer: () => void;
}

function getKindBadge(slide: SlideItem): { label: string; className: string } {
  switch (slide.kind) {
    case 'cover':
      return { label: 'Trang bìa', className: 'bg-[#e0f0fb] text-[#00528c] border-[#bae6fd]' };
    case 'intro':
      return { label: 'Giới thiệu', className: 'bg-sky-100 text-sky-900 border-sky-200' };
    case 'program':
      return { label: 'Sơ đồ lập trình', className: 'bg-violet-100 text-violet-900 border-violet-200' };
    default:
      return {
        label: slide.stepNumber > 0 ? `Bước ${slide.stepNumber}` : 'Lắp ráp',
        className: 'bg-emerald-100 text-emerald-900 border-emerald-200',
      };
  }
}

export function PlayerTopBar({
  title,
  slide,
  muted,
  offlineState,
  downloadPct,
  downloadError,
  onSaveOffline,
  onBack,
  onToggleMuted,
  onToggleDrawer,
}: TopBarProps) {
  const badge = getKindBadge(slide);
  return (
    <header className="min-h-[60px] sm:min-h-[68px] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:px-5 pt-[env(safe-area-inset-top)] bg-[#f8fbff] border-b-2 border-slate-200 flex items-center justify-between gap-2.5 shrink-0 z-30">
      <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Quay lại danh sách"
          className="brick-btn min-h-[46px] px-3.5 sm:px-4 rounded-2xl bg-white hover:bg-slate-50 border-2 border-slate-200 border-b-4 border-b-slate-300 text-slate-800 font-extrabold text-sm flex items-center gap-1.5 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
        >
          <ArrowLeft className="w-5 h-5 text-[#006cb7]" aria-hidden="true" />
          <span className="hidden sm:inline">Danh sách</span>
        </button>

        <div className="min-w-0 flex items-center gap-2.5 flex-wrap">
          <h1 className="font-display text-base sm:text-xl font-extrabold text-slate-900 truncate leading-tight">
            {title}
          </h1>
          <span
            className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${badge.className}`}
          >
            {badge.label}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {offlineState === 'remote' && onSaveOffline && (
          <button
            type="button"
            onClick={onSaveOffline}
            title={downloadError || 'Tải bài học về máy xem offline'}
            aria-label={downloadError ? `Thử tải lại offline (${downloadError})` : 'Tải bài học về máy xem offline'}
            className={`brick-btn min-h-[46px] px-3.5 rounded-2xl border-2 border-b-4 font-extrabold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300 ${
              downloadError
                ? 'bg-rose-100 hover:bg-rose-200 border-rose-300 border-b-rose-400 text-rose-800'
                : 'bg-amber-300 hover:bg-amber-400 border-amber-400 border-b-amber-500 text-amber-950'
            }`}
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">{downloadError ? 'Thử tải lại' : 'Lưu offline'}</span>
          </button>
        )}
        {offlineState === 'downloading' && (
          <span className="min-h-[46px] px-3.5 rounded-2xl bg-sky-100 border-2 border-sky-200 text-[#00528c] font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5">
            Đang lưu {downloadPct ?? 0}%
          </span>
        )}
        {offlineState === 'downloaded' && (
          <span
            title="Bài học đã được lưu offline trên máy"
            className="min-h-[46px] px-3 rounded-2xl bg-emerald-50 border-2 border-emerald-200 text-emerald-800 font-extrabold text-xs hidden sm:inline-flex items-center gap-1"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
            Đã lưu offline
          </span>
        )}
        <button
          type="button"
          onClick={onToggleDrawer}
          className="brick-btn min-h-[46px] px-3.5 sm:px-4 rounded-2xl bg-[#e0f0fb] hover:bg-[#cde7fa] border-2 border-[#bae6fd] border-b-4 border-b-[#7dd3fc] text-[#00528c] font-extrabold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
        >
          <Grid2x2 className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
          <span className="hidden sm:inline">Chọn bước</span>
        </button>
        <button
          type="button"
          onClick={onToggleMuted}
          aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          aria-pressed={!muted}
          className="brick-btn w-12 h-12 rounded-2xl bg-white hover:bg-slate-50 border-2 border-slate-200 border-b-4 border-b-slate-300 text-slate-700 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
        >
          {muted ? (
            <VolumeX className="w-5 h-5 text-slate-400" aria-hidden="true" />
          ) : (
            <Volume2 className="w-5 h-5 text-[#006cb7]" aria-hidden="true" />
          )}
        </button>
      </div>
    </header>
  );
}

interface NavArrowsProps {
  canPrev: boolean;
  isLast: boolean;
  onPrev: () => void;
  onNext: () => void;
}

export function PlayerNavArrows({ canPrev, isLast, onPrev, onNext }: NavArrowsProps) {
  return (
    <>
      <button
        type="button"
        onClick={onPrev}
        disabled={!canPrev}
        aria-label="Bước trước"
        className="brick-btn absolute left-2.5 sm:left-4 top-1/2 -translate-y-1/2 z-20 w-14 h-14 sm:w-[74px] sm:h-[74px] rounded-full bg-white/95 hover:bg-[#e0f0fb] text-[#006cb7] border-2 border-[#006cb7]/35 border-b-4 border-b-[#006cb7]/50 shadow-xl flex items-center justify-center disabled:opacity-25 disabled:pointer-events-none cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
      >
        <ChevronLeft className="w-9 h-9 sm:w-10 sm:h-10 stroke-[2.8]" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={onNext}
        aria-label={isLast ? 'Hoàn thành bài học' : 'Bước tiếp theo'}
        className={`brick-btn absolute right-2.5 sm:right-4 top-1/2 -translate-y-1/2 z-20 w-14 h-14 sm:w-[74px] sm:h-[74px] rounded-full border-2 border-b-4 shadow-xl flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300 ${
          isLast
            ? 'bg-emerald-500 hover:bg-emerald-600 text-white border-emerald-600 border-b-emerald-800'
            : 'bg-[#006cb7] hover:bg-[#00589b] text-white border-[#00589b] border-b-[#003c6b]'
        }`}
      >
        {isLast ? (
          <Check className="w-8 h-8 sm:w-10 sm:h-10 stroke-[3]" aria-hidden="true" />
        ) : (
          <ChevronRight className="w-9 h-9 sm:w-10 sm:h-10 stroke-[2.8]" aria-hidden="true" />
        )}
      </button>
    </>
  );
}

interface BottomBarProps {
  currentIndex: number;
  total: number;
  onOpenDrawer: () => void;
}

export function PlayerBottomBar({ currentIndex, total, onOpenDrawer }: BottomBarProps) {
  const pct = total > 1 ? Math.round(((currentIndex + 1) / total) * 100) : 100;
  return (
    <footer className="min-h-[60px] sm:min-h-[66px] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:px-6 pb-[env(safe-area-inset-bottom)] bg-[#f8fbff] border-t-2 border-slate-200 flex items-center gap-3 sm:gap-4 shrink-0 z-30">
      <button
        type="button"
        onClick={onOpenDrawer}
        aria-label={`Đang ở trang ${currentIndex + 1} trên ${total}. Bấm để chọn nhanh bước`}
        className="brick-btn min-h-[44px] px-4 rounded-2xl bg-amber-300 hover:bg-amber-400 border-b-4 border-amber-500 text-amber-950 font-extrabold text-sm sm:text-base tabular-nums shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#006cb7]"
      >
        {currentIndex + 1} / {total}
      </button>

      <div
        className="flex-1 h-4 sm:h-5 rounded-full bg-white border-2 border-slate-200 p-0.5 overflow-hidden shadow-inner"
        role="progressbar"
        aria-valuenow={currentIndex + 1}
        aria-valuemin={1}
        aria-valuemax={total}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#006cb7] via-[#0ea5e9] to-emerald-500 transition-all duration-200"
          style={{ width: `${pct}%` }}
        />
      </div>

      <span className="min-w-[46px] text-center px-2.5 py-1 rounded-xl bg-[#e0f0fb] text-xs sm:text-sm font-extrabold text-[#00528c] tabular-nums shrink-0">
        {pct}%
      </span>
    </footer>
  );
}

interface ThumbnailDrawerProps {
  open: boolean;
  courseId: string;
  lessonId: string;
  slides: SlideItem[];
  currentIndex: number;
  onSelect: (index: number) => void;
  onClose: () => void;
}

function DrawerThumbImg({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div className="w-full h-20 rounded-xl bg-slate-50 flex items-center justify-center text-slate-300">
        <Blocks className="w-7 h-7" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className="w-full h-20 object-contain rounded-xl bg-slate-50"
    />
  );
}

export function ThumbnailDrawer({
  open,
  courseId,
  lessonId,
  slides,
  currentIndex,
  onSelect,
  onClose,
}: ThumbnailDrawerProps) {
  const activeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (open && activeRef.current) {
      activeRef.current.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [open, currentIndex]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col justify-end bg-slate-900/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        className="bg-white rounded-t-[28px] border-t-4 border-[#006cb7] shadow-2xl max-h-[75dvh] flex flex-col pt-4 sm:pt-5 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3.5 shrink-0">
          <h2 id="drawer-title" className="font-display text-lg font-extrabold text-slate-900">
            Chọn nhanh bước lắp ráp ({slides.length} trang)
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng danh sách bước"
            className="brick-btn w-11 h-11 rounded-2xl bg-slate-100 hover:bg-slate-200 border-b-2 border-slate-300 text-slate-700 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#006cb7]"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="thumb-scroll flex gap-3 overflow-x-auto pb-2">
          {slides.map((s, idx) => {
            const isActive = idx === currentIndex;
            const label =
              s.kind === 'cover'
                ? 'Bìa'
                : s.kind === 'intro'
                  ? 'Mở đầu'
                  : s.kind === 'program'
                    ? 'Lập trình'
                    : s.stepNumber > 0
                      ? `Bước ${s.stepNumber}`
                      : `Trang ${idx + 1}`;
            return (
              <button
                key={s.index}
                ref={isActive ? activeRef : null}
                type="button"
                aria-current={isActive ? 'step' : undefined}
                onClick={() => {
                  onSelect(idx);
                  onClose();
                }}
                className={`shrink-0 w-32 sm:w-36 rounded-2xl border-[3px] p-2 bg-white transition cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300 ${
                  isActive
                    ? 'border-[#006cb7] bg-[#f0f9ff] shadow-md'
                    : s.kind === 'program'
                      ? 'border-violet-300 hover:border-violet-500'
                      : 'border-slate-200 hover:border-[#006cb7]/60'
                }`}
              >
                <DrawerThumbImg
                  src={resolveLessonAssetUrl(courseId, lessonId, s.thumb)}
                  alt={label}
                />
                <div
                  className={`mt-1.5 text-xs font-extrabold truncate ${
                    isActive
                      ? 'text-[#006cb7]'
                      : s.kind === 'program'
                        ? 'text-violet-700'
                        : 'text-slate-700'
                  }`}
                >
                  #{idx + 1} · {label}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
