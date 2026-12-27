import { useEffect, useRef } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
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
  onBack: () => void;
  onToggleMuted: () => void;
  onToggleDrawer: () => void;
}

function getKindBadge(slide: SlideItem): { label: string; className: string } {
  switch (slide.kind) {
    case 'cover':
      return { label: 'Trang bìa', className: 'bg-[#e0f0fb] text-[#00528c]' };
    case 'intro':
      return { label: 'Giới thiệu', className: 'bg-sky-100 text-sky-800' };
    case 'program':
      return { label: 'Sơ đồ lập trình', className: 'bg-violet-100 text-violet-800' };
    default:
      return {
        label: slide.stepNumber > 0 ? `Bước ${slide.stepNumber}` : 'Lắp ráp',
        className: 'bg-emerald-100 text-emerald-800',
      };
  }
}

export function PlayerTopBar({
  title,
  slide,
  muted,
  onBack,
  onToggleMuted,
  onToggleDrawer,
}: TopBarProps) {
  const badge = getKindBadge(slide);
  return (
    <header className="h-14 sm:h-16 px-3 sm:px-5 bg-white border-b border-slate-200 flex items-center justify-between gap-2 shrink-0 z-30">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Quay lại"
          className="h-10 sm:h-11 px-3 sm:px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-sm flex items-center gap-1.5 cursor-pointer shrink-0 active:scale-95 transition"
        >
          <ArrowLeft className="w-5 h-5" />
          <span className="hidden sm:inline">Danh sách</span>
        </button>
        <div className="min-w-0">
          <h1 className="text-sm sm:text-lg font-extrabold text-slate-900 truncate leading-tight">
            {title}
          </h1>
          <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[11px] font-extrabold ${badge.className}`}>
            {badge.label}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onToggleDrawer}
          className="h-10 sm:h-11 px-3 sm:px-3.5 rounded-2xl bg-[#e0f0fb] hover:bg-[#cde7fa] text-[#00528c] font-bold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer active:scale-95 transition"
        >
          <Grid2x2 className="w-4 h-4 sm:w-5 sm:h-5" />
          <span className="hidden sm:inline">Các bước</span>
        </button>
        <button
          type="button"
          onClick={onToggleMuted}
          aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer active:scale-95 transition"
        >
          {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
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
        className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 z-20 w-14 h-14 sm:w-[70px] sm:h-[70px] rounded-full bg-white/95 hover:bg-[#006cb7] text-[#006cb7] hover:text-white border-2 border-[#006cb7]/30 hover:border-[#006cb7] shadow-lg flex items-center justify-center disabled:opacity-25 disabled:pointer-events-none active:scale-90 transition cursor-pointer"
      >
        <ChevronLeft className="w-9 h-9 sm:w-10 sm:h-10 stroke-[2.8]" />
      </button>

      <button
        type="button"
        onClick={onNext}
        aria-label={isLast ? 'Hoàn thành bài học' : 'Bước tiếp theo'}
        className={`absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 z-20 w-14 h-14 sm:w-[70px] sm:h-[70px] rounded-full border-2 shadow-lg flex items-center justify-center active:scale-90 transition cursor-pointer ${
          isLast
            ? 'bg-emerald-500 hover:bg-emerald-600 text-white border-emerald-600'
            : 'bg-[#006cb7] hover:bg-[#00528c] text-white border-[#006cb7]'
        }`}
      >
        <ChevronRight className="w-9 h-9 sm:w-10 sm:h-10 stroke-[2.8]" />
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
    <footer className="h-14 sm:h-16 px-4 sm:px-6 bg-white border-t border-slate-200 flex items-center gap-4 shrink-0 z-30">
      <button
        type="button"
        onClick={onOpenDrawer}
        className="px-3.5 py-1.5 rounded-full bg-slate-100 hover:bg-[#e0f0fb] text-slate-900 hover:text-[#00528c] font-extrabold text-sm sm:text-base tabular-nums shrink-0 cursor-pointer transition"
      >
        {currentIndex + 1} / {total}
      </button>
      <div className="flex-1 h-3.5 sm:h-4 rounded-full bg-slate-100 overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#006cb7] via-sky-500 to-emerald-500 transition-all duration-200"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-xs sm:text-sm font-extrabold text-[#006cb7] w-11 text-right tabular-nums shrink-0">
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
    <div className="fixed inset-0 z-40 flex flex-col justify-end bg-slate-900/35 backdrop-blur-[1px]" onClick={onClose}>
      <div
        className="bg-white rounded-t-3xl border-t border-slate-200 shadow-2xl p-4 sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-extrabold text-slate-900">
            Chọn nhanh bước lắp ráp ({slides.length} trang)
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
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
                    ? 'Code'
                    : s.stepNumber > 0
                      ? `B${s.stepNumber}`
                      : `${idx + 1}`;
            return (
              <button
                key={s.index}
                ref={isActive ? activeRef : null}
                type="button"
                onClick={() => {
                  onSelect(idx);
                  onClose();
                }}
                className={`shrink-0 w-28 sm:w-32 rounded-2xl border-2 p-1.5 bg-white transition cursor-pointer ${
                  isActive
                    ? 'border-[#006cb7] ring-4 ring-[#006cb7]/20'
                    : s.kind === 'program'
                      ? 'border-violet-300 hover:border-violet-500'
                      : 'border-slate-200 hover:border-slate-400'
                }`}
              >
                <img
                  src={resolveLessonAssetUrl(courseId, lessonId, s.thumb)}
                  alt={label}
                  loading="lazy"
                  className="w-full h-18 sm:h-20 object-contain rounded-lg bg-slate-50"
                />
                <div
                  className={`mt-1 text-xs font-extrabold ${
                    isActive
                      ? 'text-[#006cb7]'
                      : s.kind === 'program'
                        ? 'text-violet-700'
                        : 'text-slate-600'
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
