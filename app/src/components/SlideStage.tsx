import { useEffect, useRef, useState } from 'react';
import { Hand, Minus, Plus, RefreshCw, RotateCcw, WifiOff, X } from 'lucide-react';
import type { SlideItem } from '../types/content';
import { resolveLessonAssetUrl } from '../services/contentService';

interface SlideStageProps {
  courseId: string;
  lessonId: string;
  slides: SlideItem[];
  currentIndex: number;
  onNext: () => void;
  onPrev: () => void;
  onScaleChange?: (scale: number) => void;
  resetSignal?: number;
}

const MIN_SCALE = 1;
const MAX_SCALE = 3.5;
const HINT_DISMISSED_KEY = 'wedo_builder_hint_dismissed_v1';

export function SlideStage({
  courseId,
  lessonId,
  slides,
  currentIndex,
  onNext,
  onPrev,
  onScaleChange,
  resetSignal,
}: SlideStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);
  const [tx, setTx] = useState(0);
  const [ty, setTy] = useState(0);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const [showHint, setShowHint] = useState(() => {
    try {
      return localStorage.getItem(HINT_DISMISSED_KEY) !== '1';
    } catch {
      return false;
    }
  });

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragStartRef = useRef<{ x: number; y: number; tx: number; ty: number; scale: number } | null>(null);
  const pinchStartRef = useRef<{ dist: number; scale: number } | null>(null);
  const lastTapRef = useRef<number>(0);
  const movedRef = useRef<boolean>(false);
  const transformRef = useRef<{ scale: number; tx: number; ty: number }>({ scale: 1, tx: 0, ty: 0 });

  transformRef.current = { scale, tx, ty };

  const dismissHint = () => {
    if (!showHint) return;
    setShowHint(false);
    try {
      localStorage.setItem(HINT_DISMISSED_KEY, '1');
    } catch {
      // ignore
    }
  };

  const clampScale = (s: number) => Math.max(MIN_SCALE, Math.min(MAX_SCALE, s));

  const clampTranslate = (nextTx: number, nextTy: number, nextScale: number) => {
    if (nextScale <= 1.01) return { x: 0, y: 0 };
    const el = containerRef.current;
    if (!el) return { x: nextTx, y: nextTy };
    const maxX = el.clientWidth * (nextScale - 1) * 0.52;
    const maxY = el.clientHeight * (nextScale - 1) * 0.52;
    return {
      x: Math.max(-maxX, Math.min(maxX, nextTx)),
      y: Math.max(-maxY, Math.min(maxY, nextTy)),
    };
  };

  const resetZoom = () => {
    setScale(1);
    setTx(0);
    setTy(0);
    onScaleChange?.(1);
  };

  useEffect(() => {
    resetZoom();
    setFailedKey(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentIndex, resetSignal]);

  // Preload slide N+2 for instant navigation
  useEffect(() => {
    const ahead = slides[currentIndex + 2];
    if (!ahead) return;
    const img = new Image();
    img.src = resolveLessonAssetUrl(courseId, lessonId, ahead.image);
  }, [courseId, lessonId, slides, currentIndex]);

  const applyScale = (nextScale: number) => {
    const s = clampScale(nextScale);
    const cur = transformRef.current;
    const clamped = clampTranslate(cur.tx, cur.ty, s);
    setScale(s);
    setTx(clamped.x);
    setTy(clamped.y);
    onScaleChange?.(s);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const cur = transformRef.current;

    if (pointersRef.current.size === 1) {
      movedRef.current = false;
      const now = Date.now();
      if (now - lastTapRef.current < 270) {
        lastTapRef.current = 0;
        dismissHint();
        if (cur.scale > 1.05) resetZoom();
        else applyScale(2.2);
        return;
      }
      lastTapRef.current = now;
      dragStartRef.current = { x: e.clientX, y: e.clientY, tx: cur.tx, ty: cur.ty, scale: cur.scale };
      pinchStartRef.current = null;
    } else if (pointersRef.current.size === 2) {
      movedRef.current = true;
      lastTapRef.current = 0;
      dismissHint();
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStartRef.current = { dist: Math.max(dist, 1), scale: cur.scale };
      dragStartRef.current = null;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const cur = transformRef.current;

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const nextScale = clampScale(pinchStartRef.current.scale * (dist / pinchStartRef.current.dist));
      const clamped = clampTranslate(cur.tx, cur.ty, nextScale);
      setScale(nextScale);
      setTx(clamped.x);
      setTy(clamped.y);
      onScaleChange?.(nextScale);
      return;
    }

    if (pointersRef.current.size === 1 && dragStartRef.current) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      if (Math.hypot(dx, dy) > 10) {
        movedRef.current = true;
        lastTapRef.current = 0;
      }
      if (cur.scale > 1.02) {
        const clamped = clampTranslate(dragStartRef.current.tx + dx, dragStartRef.current.ty + dy, cur.scale);
        setTx(clamped.x);
        setTy(clamped.y);
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    const cur = transformRef.current;
    pointersRef.current.delete(e.pointerId);

    // Swipe ONLY when scale === 1 (zero conflict with zoom panning)
    if (pointersRef.current.size === 0 && start && start.scale <= 1.02 && cur.scale <= 1.02) {
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (Math.abs(dx) >= 60 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        dismissHint();
        if (dx < 0) onNext();
        else onPrev();
      }
    }

    if (pointersRef.current.size < 2) pinchStartRef.current = null;

    // Seamless transition from 2-finger pinch to 1-finger pan without lifting both fingers
    if (pointersRef.current.size === 1) {
      const [remaining] = Array.from(pointersRef.current.values());
      dragStartRef.current = {
        x: remaining.x,
        y: remaining.y,
        tx: cur.tx,
        ty: cur.ty,
        scale: cur.scale,
      };
    } else if (pointersRef.current.size === 0) {
      dragStartRef.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && Math.abs(e.deltaY) < 4) return;
    applyScale(transformRef.current.scale + (e.deltaY < 0 ? 0.25 : -0.25));
  };

  const windowIndices = [currentIndex - 1, currentIndex, currentIndex + 1].filter(
    (idx) => idx >= 0 && idx < slides.length,
  );
  const activeSlide = slides[currentIndex];
  const activeSlideKey = activeSlide ? `${courseId}/${lessonId}/${activeSlide.index}` : '';
  const isCurrentFailed = Boolean(activeSlideKey && failedKey === activeSlideKey);

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
      className={`relative w-full h-full overflow-hidden bg-white touch-none flex items-center justify-center ${
        scale > 1.02 ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
      }`}
    >
      {isCurrentFailed ? (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          className="relative z-10 flex flex-col items-center justify-center text-center p-6 max-w-sm"
        >
          <div className="w-16 h-16 rounded-3xl bg-sky-50 border-2 border-sky-200 text-[#006cb7] flex items-center justify-center mb-3">
            <WifiOff className="w-8 h-8" aria-hidden="true" />
          </div>
          <p className="font-display text-lg font-extrabold text-slate-900">
            Chưa tải được trang hướng dẫn này
          </p>
          <p className="text-xs font-semibold text-slate-600 mt-1 mb-4">
            Kiểm tra Wi-Fi hoặc bấm nút bên dưới để tải lại nhé.
          </p>
          <button
            type="button"
            onClick={() => {
              setFailedKey(null);
              setRetryToken((n) => n + 1);
            }}
            className="brick-btn min-h-[44px] px-5 rounded-2xl bg-[#006cb7] hover:bg-[#00589b] border-b-4 border-[#004274] text-white font-extrabold text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Thử tải lại
          </button>
        </div>
      ) : (
        windowIndices.map((idx) => {
          const slide = slides[idx];
          const isCurrent = idx === currentIndex;
          const baseUrl = resolveLessonAssetUrl(courseId, lessonId, slide.image);
          const src =
            retryToken > 0 && baseUrl.startsWith('http')
              ? `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}r=${retryToken}`
              : baseUrl;
          const keyId = `${courseId}/${lessonId}/${slide.index}`;
          return (
            <img
              key={`${slide.index}-${retryToken}`}
              src={src}
              alt={slide.caption || `Trang hướng dẫn ${slide.index}`}
              draggable={false}
              onError={() => {
                if (isCurrent) setFailedKey(keyId);
              }}
              className={`max-w-full max-h-full object-contain select-none will-change-transform ${
                isCurrent
                  ? 'relative z-10 opacity-100 pointer-events-auto'
                  : 'absolute inset-0 m-auto opacity-0 pointer-events-none'
              }`}
              style={
                isCurrent
                  ? {
                      transform: `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`,
                      transition:
                        dragStartRef.current || pinchStartRef.current ? 'none' : 'transform 160ms ease-out',
                    }
                  : undefined
              }
            />
          );
        })
      )}

      {/* Friendly swipe/zoom discovery hint on initial load */}
      {showHint && currentIndex === 0 && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          className="hidden sm:flex absolute bottom-4 left-4 z-20 items-center gap-2 bg-[#0f172a]/85 text-white px-3.5 py-2 rounded-2xl text-xs font-bold shadow-lg"
        >
          <Hand className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
          <span>Vuốt hoặc bấm mũi tên để chuyển bước · Chạm 2 lần để phóng to</span>
          <button
            type="button"
            onClick={dismissHint}
            aria-label="Ẩn gợi ý"
            className="w-6 h-6 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer ml-1"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Tactile 3D Zoom Pill */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
        className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 z-20 flex items-center gap-1.5 bg-white/95 backdrop-blur border-2 border-slate-200 rounded-2xl p-1 shadow-md"
      >
        <button
          type="button"
          onClick={() => applyScale(scale - 0.5)}
          disabled={scale <= MIN_SCALE}
          aria-label="Thu nhỏ"
          className="brick-btn w-11 h-11 rounded-xl flex items-center justify-center text-slate-700 hover:bg-[#e0f0fb] hover:text-[#006cb7] disabled:opacity-30 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#006cb7]"
        >
          <Minus className="w-5 h-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={resetZoom}
          aria-label="Đặt lại phóng to 100%"
          className="brick-btn min-w-[56px] h-11 px-2.5 rounded-xl text-xs font-extrabold text-slate-800 hover:bg-[#e0f0fb] hover:text-[#006cb7] cursor-pointer flex items-center justify-center gap-1 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#006cb7]"
        >
          {scale > 1.02 ? (
            <>
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              {Math.round(scale * 100)}%
            </>
          ) : (
            '100%'
          )}
        </button>
        <button
          type="button"
          onClick={() => applyScale(scale + 0.5)}
          disabled={scale >= MAX_SCALE}
          aria-label="Phóng to"
          className="brick-btn w-11 h-11 rounded-xl flex items-center justify-center text-slate-700 hover:bg-[#e0f0fb] hover:text-[#006cb7] disabled:opacity-30 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#006cb7]"
        >
          <Plus className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
