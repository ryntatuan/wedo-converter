import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Blocks,
  ChevronLeft,
  ChevronRight,
  Code2,
  Download,
  Grid2x2,
  Heart,
  Maximize2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { SlideItem } from '../types/content';
import { resolveLessonAssetUrl } from '../services/contentService';
import {
  getOfflineAssetUrl,
  isLessonDownloaded,
  loadOfflineAssetUrl,
} from '../services/offlineStore';

interface TopBarProps {
  title: string;
  slide: SlideItem;
  muted: boolean;
  offlineState?: 'bundled' | 'downloaded' | 'downloading' | 'remote' | 'unconfigured';
  downloadPct?: number;
  downloadError?: string;
  hasProgramSlide?: boolean;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  onGoToProgram?: () => void;
  onToggleFocusMode?: () => void;
  onSaveOffline?: () => void;
  onBack: () => void;
  onGoHome?: () => void;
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
  hasProgramSlide,
  isFavorite = false,
  onToggleFavorite,
  onGoToProgram,
  onToggleFocusMode,
  onSaveOffline,
  onBack,
  onGoHome,
  onToggleMuted,
  onToggleDrawer,
}: TopBarProps) {
  const badge = getKindBadge(slide);
  return (
    <header className="min-h-[60px] sm:min-h-[68px] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:pl-[max(1.25rem,env(safe-area-inset-left))] sm:pr-[max(1.25rem,env(safe-area-inset-right))] pt-[env(safe-area-inset-top)] bg-[#f8fbff] border-b-2 border-slate-200 flex items-center justify-between gap-2.5 shrink-0 z-30">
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

        {onGoHome && (
          <button
            type="button"
            onClick={onGoHome}
            aria-label="Về trang chủ WeDo Builder"
            title="Trang chủ"
            className="brick-btn w-11 h-11 rounded-2xl bg-white hover:bg-sky-50 border-2 border-slate-200 border-b-4 border-b-slate-300 flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
          >
            <img src="./favicon.svg" alt="" aria-hidden="true" className="w-7 h-7" />
          </button>
        )}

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
        {hasProgramSlide && onGoToProgram && (
          <button
            type="button"
            onClick={onGoToProgram}
            aria-label="Mở sơ đồ lập trình"
            className="brick-btn min-h-[46px] px-3.5 rounded-2xl bg-violet-100 hover:bg-violet-200 border-2 border-violet-300 border-b-4 border-b-violet-400 text-violet-900 font-extrabold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
          >
            <Code2 className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
            <span className="hidden lg:inline">Lập trình</span>
          </button>
        )}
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
            <span className="hidden lg:inline">{downloadError ? 'Thử tải lại' : 'Lưu offline'}</span>
          </button>
        )}
        {offlineState === 'downloading' && (
          <span className="min-h-[46px] px-3.5 rounded-2xl bg-sky-100 border-2 border-sky-200 text-[#00528c] font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5">
            Đang lưu {downloadPct ?? 0}%
          </span>
        )}
        {onToggleFavorite && (
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-pressed={isFavorite}
            aria-label={isFavorite ? 'Bỏ yêu thích bài học' : 'Thêm vào yêu thích'}
            title={isFavorite ? 'Bỏ yêu thích' : 'Yêu thích'}
            className={`brick-btn w-12 h-12 rounded-2xl border-2 border-b-4 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300 ${
              isFavorite
                ? 'bg-rose-50 hover:bg-rose-100 border-rose-300 border-b-rose-400 text-rose-600'
                : 'bg-white hover:bg-rose-50 border-slate-200 border-b-slate-300 text-slate-600 hover:text-rose-500'
            }`}
          >
            <Heart
              className={`w-5 h-5 ${isFavorite ? 'fill-rose-500 text-rose-500' : ''}`}
              aria-hidden="true"
            />
          </button>
        )}
        <button
          type="button"
          onClick={onToggleDrawer}
          aria-label="Chọn nhanh bước lắp ráp"
          className="brick-btn min-h-[46px] px-3.5 sm:px-4 rounded-2xl bg-[#e0f0fb] hover:bg-[#cde7fa] border-2 border-[#bae6fd] border-b-4 border-b-[#7dd3fc] text-[#00528c] font-extrabold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
        >
          <Grid2x2 className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
          <span className="hidden lg:inline">Chọn bước</span>
        </button>
        {onToggleFocusMode && (
          <button
            type="button"
            onClick={onToggleFocusMode}
            title="Xem toàn màn hình"
            aria-label="Xem toàn màn hình"
            className="brick-btn w-12 h-12 rounded-2xl bg-white hover:bg-slate-50 border-2 border-slate-200 border-b-4 border-b-slate-300 text-slate-700 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
          >
            <Maximize2 className="w-5 h-5 text-[#006cb7]" aria-hidden="true" />
          </button>
        )}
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
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
}

export function PlayerNavArrows({ canPrev, canNext, onPrev, onNext }: NavArrowsProps) {
  return (
    <>
      <button
        type="button"
        onClick={onPrev}
        disabled={!canPrev}
        aria-label="Bước trước"
        className="brick-btn absolute left-2.5 sm:left-4 top-1/2 -translate-y-1/2 z-20 w-13 h-13 sm:w-[68px] sm:h-[68px] rounded-full bg-white/95 hover:bg-[#e0f0fb] text-[#006cb7] border-2 border-[#006cb7]/35 border-b-4 border-b-[#006cb7]/50 shadow-xl flex items-center justify-center disabled:opacity-25 disabled:pointer-events-none cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
      >
        <ChevronLeft className="w-8 h-8 sm:w-9 sm:h-9 stroke-[2.8]" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={onNext}
        disabled={!canNext}
        aria-label={canNext ? 'Bước tiếp theo' : 'Đã đến bước cuối cùng'}
        className="brick-btn absolute right-2.5 sm:right-4 top-1/2 -translate-y-1/2 z-20 w-13 h-13 sm:w-[68px] sm:h-[68px] rounded-full bg-[#006cb7] hover:bg-[#00589b] text-white border-2 border-[#00589b] border-b-4 border-b-[#003c6b] shadow-xl flex items-center justify-center disabled:opacity-25 disabled:pointer-events-none cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
      >
        <ChevronRight className="w-8 h-8 sm:w-9 sm:h-9 stroke-[2.8]" aria-hidden="true" />
      </button>
    </>
  );
}

interface BottomBarProps {
  currentIndex: number;
  total: number;
  onOpenDrawer: () => void;
  onSeek: (index: number) => void;
}

export function PlayerBottomBar({ currentIndex, total, onOpenDrawer, onSeek }: BottomBarProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [scrubIndex, setScrubIndex] = useState<number | null>(null);

  const indexFromClientX = (clientX: number): number => {
    const el = trackRef.current;
    if (!el || total <= 1) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return Math.round(ratio * (total - 1));
  };

  const displayIndex = scrubIndex ?? currentIndex;
  const pct = total > 1 ? Math.round((displayIndex / (total - 1)) * 100) : 100;
  const fillPct = total > 1 ? Math.round(((displayIndex + 1) / total) * 100) : 100;

  return (
    <footer className="min-h-[60px] sm:min-h-[66px] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] pb-[env(safe-area-inset-bottom)] bg-[#f8fbff] border-t-2 border-slate-200 flex items-center gap-3 sm:gap-4 shrink-0 z-30">
      <button
        type="button"
        onClick={onOpenDrawer}
        aria-label={`Đang ở trang ${currentIndex + 1} trên ${total}. Bấm để chọn nhanh bước`}
        className="brick-btn min-h-[44px] px-4 rounded-2xl bg-amber-300 hover:bg-amber-400 border-b-4 border-amber-500 text-amber-950 font-extrabold text-sm sm:text-base tabular-nums shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#006cb7]"
      >
        {displayIndex + 1} / {total}
      </button>

      {/* Scrubbable progress bar */}
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="Kéo để chuyển nhanh bước lắp ráp"
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={displayIndex + 1}
        onPointerDown={(e) => {
          if (total <= 1) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          setScrubIndex(indexFromClientX(e.clientX));
        }}
        onPointerMove={(e) => {
          if (scrubIndex === null) return;
          setScrubIndex(indexFromClientX(e.clientX));
        }}
        onPointerUp={(e) => {
          if (scrubIndex === null) return;
          const target = indexFromClientX(e.clientX);
          setScrubIndex(null);
          if (target !== currentIndex) onSeek(target);
        }}
        onPointerCancel={() => setScrubIndex(null)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            onSeek(Math.min(total - 1, currentIndex + 1));
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            onSeek(Math.max(0, currentIndex - 1));
          }
        }}
        className="relative flex-1 h-10 flex items-center touch-none cursor-pointer select-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300 rounded-xl"
      >
        {scrubIndex !== null && (
          <div
            className="absolute -top-9 -translate-x-1/2 px-2.5 py-1 rounded-xl bg-slate-900 text-white text-xs font-extrabold shadow-lg whitespace-nowrap pointer-events-none tabular-nums"
            style={{ left: `${Math.max(6, Math.min(94, pct))}%` }}
          >
            Bước {scrubIndex + 1} / {total}
          </div>
        )}

        <div className="w-full h-4 sm:h-5 rounded-full bg-white border-2 border-slate-200 p-0.5 overflow-hidden shadow-inner">
          <div
            className={`h-full rounded-full bg-gradient-to-r from-[#006cb7] via-[#0ea5e9] to-emerald-500 ${
              scrubIndex === null ? 'transition-all duration-200' : ''
            }`}
            style={{ width: `${fillPct}%` }}
          />
        </div>

        {total > 1 && (
          <span
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-white border-[3px] border-[#006cb7] shadow-md pointer-events-none"
            style={{ left: `${pct}%` }}
            aria-hidden="true"
          />
        )}
      </div>

      <span className="min-w-[46px] text-center px-2.5 py-1 rounded-xl bg-[#e0f0fb] text-xs sm:text-sm font-extrabold text-[#00528c] tabular-nums shrink-0">
        {fillPct}%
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

function DrawerThumbImg({
  courseId,
  lessonId,
  relPath,
  alt,
  observe,
}: {
  courseId: string;
  lessonId: string;
  relPath: string;
  alt: string;
  observe: (el: Element, cb: () => void) => () => void;
}) {
  const initialOffline = getOfflineAssetUrl(courseId, lessonId, relPath);
  const downloaded = isLessonDownloaded(courseId, lessonId);
  const [offlineUrl, setOfflineUrl] = useState<string | null>(initialOffline);
  const [failed, setFailed] = useState(false);
  const holderRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setFailed(false);
    if (!downloaded) {
      setOfflineUrl(null);
      return;
    }
    const existing = getOfflineAssetUrl(courseId, lessonId, relPath);
    if (existing) {
      setOfflineUrl(existing);
      return;
    }
    let active = true;
    const loadNow = () => {
      void loadOfflineAssetUrl(courseId, lessonId, relPath).then((u) => {
        if (active && u) setOfflineUrl(u);
      });
    };
    const el = holderRef.current;
    if (!el) {
      loadNow();
      return () => {
        active = false;
      };
    }
    const unobserve = observe(el, loadNow);
    return () => {
      active = false;
      unobserve();
    };
  }, [courseId, lessonId, relPath, downloaded, observe]);

  const src = offlineUrl ?? (downloaded ? '' : resolveLessonAssetUrl(courseId, lessonId, relPath));

  if (downloaded && !offlineUrl) {
    return (
      <div
        ref={holderRef}
        className="w-full h-20 rounded-xl bg-slate-50 flex items-center justify-center text-slate-200"
      >
        <Blocks className="w-6 h-6" aria-hidden="true" />
      </div>
    );
  }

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
      decoding="async"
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
  const observerRef = useRef<IntersectionObserver | null>(null);
  const callbacksRef = useRef<Map<Element, () => void>>(new Map());

  const observeThumb = (el: Element, cb: () => void) => {
    if (typeof IntersectionObserver === 'undefined') {
      cb();
      return () => {};
    }
    if (!observerRef.current) {
      observerRef.current = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const fn = callbacksRef.current.get(entry.target);
            if (fn) {
              callbacksRef.current.delete(entry.target);
              observerRef.current?.unobserve(entry.target);
              fn();
            }
          }
        },
        { rootMargin: '200px' },
      );
    }
    callbacksRef.current.set(el, cb);
    observerRef.current.observe(el);
    return () => {
      callbacksRef.current.delete(el);
      observerRef.current?.unobserve(el);
    };
  };

  useEffect(() => {
    return () => {
      observerRef.current?.disconnect();
      observerRef.current = null;
      callbacksRef.current.clear();
    };
  }, [open]);

  useEffect(() => {
    if (open && activeRef.current) {
      activeRef.current.scrollIntoView({ behavior: 'auto', inline: 'center', block: 'nearest' });
    }
  }, [open, currentIndex]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col justify-end bg-slate-900/50"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        className="bg-white rounded-t-[28px] border-t-4 border-[#006cb7] shadow-2xl max-h-[75vh] max-h-[75dvh] flex flex-col pt-4 sm:pt-5 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(1.5rem,env(safe-area-inset-bottom))]"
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
                  courseId={courseId}
                  lessonId={lessonId}
                  relPath={s.thumb}
                  alt={label}
                  observe={observeThumb}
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
