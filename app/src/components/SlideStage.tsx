import { useEffect, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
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

  // Gesture refs (mutable to avoid laggy re-renders during drag/pinch)
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragStartRef = useRef<{ x: number; y: number; tx: number; ty: number; scale: number } | null>(null);
  const pinchStartRef = useRef<{ dist: number; scale: number } | null>(null);
  const lastTapRef = useRef<number>(0);

  const clampScale = (s: number) => Math.max(MIN_SCALE, Math.min(MAX_SCALE, s));

  const clampTranslate = (nextTx: number, nextTy: number, nextScale: number) => {
    if (nextScale <= 1.01) return { x: 0, y: 0 };
    const el = containerRef.current;
    if (!el) return { x: nextTx, y: nextTy };
    const maxX = (el.clientWidth * (nextScale - 1)) * 0.52;
    const maxY = (el.clientHeight * (nextScale - 1)) * 0.52;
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

  // Reset zoom when changing slide or receiving Back/reset signal
  useEffect(() => {
    resetZoom();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentIndex, resetSignal]);

  // Preload slide N+2 in the background for instant navigation
  useEffect(() => {
    const ahead = slides[currentIndex + 2];
    if (!ahead) return;
    const img = new Image();
    img.src = resolveLessonAssetUrl(courseId, lessonId, ahead.image);
  }, [courseId, lessonId, slides, currentIndex]);

  const applyScale = (nextScale: number) => {
    const s = clampScale(nextScale);
    const clamped = clampTranslate(tx, ty, s);
    setScale(s);
    setTx(clamped.x);
    setTy(clamped.y);
    onScaleChange?.(s);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 1) {
      // Double-tap / double-click detection
      const now = Date.now();
      if (now - lastTapRef.current < 270) {
        lastTapRef.current = 0;
        if (scale > 1.05) {
          resetZoom();
        } else {
          applyScale(2.2);
        }
        return;
      }
      lastTapRef.current = now;
      dragStartRef.current = { x: e.clientX, y: e.clientY, tx, ty, scale };
      pinchStartRef.current = null;
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStartRef.current = { dist: Math.max(dist, 1), scale };
      dragStartRef.current = null;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const nextScale = clampScale(pinchStartRef.current.scale * (dist / pinchStartRef.current.dist));
      const clamped = clampTranslate(tx, ty, nextScale);
      setScale(nextScale);
      setTx(clamped.x);
      setTy(clamped.y);
      onScaleChange?.(nextScale);
      return;
    }

    if (pointersRef.current.size === 1 && dragStartRef.current && scale > 1.02) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      const clamped = clampTranslate(dragStartRef.current.tx + dx, dragStartRef.current.ty + dy, scale);
      setTx(clamped.x);
      setTy(clamped.y);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    pointersRef.current.delete(e.pointerId);

    // Swipe left/right ONLY activates when zoom scale === 1 (never conflicts with panning!)
    if (pointersRef.current.size === 0 && start && start.scale <= 1.02 && scale <= 1.02) {
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (Math.abs(dx) >= 60 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        if (dx < 0) onNext();
        else onPrev();
      }
    }

    if (pointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      dragStartRef.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && Math.abs(e.deltaY) < 4) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.25 : -0.25;
    applyScale(scale + delta);
  };

  // Mount ONLY a 3-slide window (N-1, N, N+1) for low RAM usage on tablets
  const windowIndices = [currentIndex - 1, currentIndex, currentIndex + 1].filter(
    (idx) => idx >= 0 && idx < slides.length,
  );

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
      {windowIndices.map((idx) => {
        const slide = slides[idx];
        const isCurrent = idx === currentIndex;
        const src = resolveLessonAssetUrl(courseId, lessonId, slide.image);
        return (
          <img
            key={slide.index}
            src={src}
            alt={slide.caption || `Trang ${slide.index}`}
            draggable={false}
            className={`max-w-full max-h-full object-contain select-none will-change-transform ${
              isCurrent
                ? 'relative z-10 opacity-100 pointer-events-auto'
                : 'absolute inset-0 m-auto opacity-0 pointer-events-none'
            }`}
            style={
              isCurrent
                ? {
                    transform: `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`,
                    transition: dragStartRef.current || pinchStartRef.current ? 'none' : 'transform 160ms ease-out',
                  }
                : undefined
            }
          />
        );
      })}

      {/* Compact floating zoom controls */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
        className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 z-20 flex items-center gap-1 bg-white/95 backdrop-blur border border-slate-200 rounded-full p-1 shadow-md"
      >
        <button
          type="button"
          onClick={() => applyScale(scale - 0.5)}
          disabled={scale <= MIN_SCALE}
          aria-label="Thu nhỏ"
          className="w-9 h-9 rounded-full flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={resetZoom}
          aria-label="Đặt lại phóng to"
          className="min-w-[52px] h-9 px-2 rounded-full text-xs font-extrabold text-slate-700 hover:bg-slate-100 cursor-pointer flex items-center justify-center gap-1"
        >
          {scale > 1.02 ? (
            <>
              <RotateCcw className="w-3.5 h-3.5" />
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
          className="w-9 h-9 rounded-full flex items-center justify-center text-slate-700 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
