import { useEffect, useRef } from 'react';
import { Code2, Home, RotateCcw, Star, X } from 'lucide-react';

interface CelebrationModalProps {
  open: boolean;
  lessonTitle: string;
  hasProgramSlide: boolean;
  onClose: () => void;
  onViewProgram: () => void;
  onRestart: () => void;
  onGoHome: () => void;
}

const CONFETTI_COLORS = ['#006cb7', '#f59e0b', '#16a34a', '#e11d48', '#7c3aed', '#0ea5e9'];

export function CelebrationModal({
  open,
  lessonTitle,
  hasProgramSlide,
  onClose,
  onViewProgram,
  onRestart,
  onGoHome,
}: CelebrationModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const primaryBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (open) {
      primaryBtnRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const pieces = Array.from({ length: 85 }, () => ({
      x: Math.random() * canvas.width,
      y: -Math.random() * canvas.height * 0.6,
      w: 8 + Math.random() * 7,
      h: 5 + Math.random() * 5,
      vy: 2.2 + Math.random() * 3.2,
      vx: (Math.random() - 0.5) * 1.8,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.14,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
    }));

    let rafId = 0;
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of pieces) {
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        if (p.y > canvas.height + 20) {
          p.y = -20;
          p.x = Math.random() * canvas.width;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      rafId = requestAnimationFrame(draw);
    };
    draw();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <canvas ref={canvasRef} className="fixed inset-0 pointer-events-none" aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="celebration-title"
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 w-full max-w-md bg-white rounded-[30px] shadow-2xl border-4 border-amber-400 p-6 sm:p-8 text-center"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng hộp thoại để xem tiếp"
          className="brick-btn absolute top-3.5 right-3.5 w-11 h-11 rounded-2xl bg-slate-100 hover:bg-slate-200 border-b-2 border-slate-300 text-slate-700 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#006cb7]"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
        <div className="mx-auto w-24 h-24 rounded-3xl bg-amber-100 border-2 border-amber-300 flex items-center justify-center mb-4 shadow-inner">
          <Star className="w-14 h-14 text-amber-400 fill-amber-400" aria-hidden="true" />
        </div>

        <h2 id="celebration-title" className="font-display text-3xl font-extrabold text-slate-900 leading-tight">
          Tuyệt vời quá!
        </h2>
        <p className="mt-2 text-base sm:text-lg font-extrabold text-[#006cb7]">
          Con đã lắp xong “{lessonTitle}”
        </p>
        <p className="mt-1 text-sm font-semibold text-slate-600">
          Con vừa nhận được thêm 1 ngôi sao vàng vào bộ sưu tập!
        </p>

        <div className="mt-6 flex flex-col gap-3">
          {hasProgramSlide && (
            <button
              ref={primaryBtnRef}
              type="button"
              onClick={onViewProgram}
              className="brick-btn w-full min-h-[50px] rounded-2xl bg-violet-600 hover:bg-violet-700 border-b-4 border-violet-900 text-white font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
            >
              <Code2 className="w-5 h-5" aria-hidden="true" />
              Xem sơ đồ lập trình
            </button>
          )}
          <button
            ref={hasProgramSlide ? undefined : primaryBtnRef}
            type="button"
            onClick={onGoHome}
            className="brick-btn w-full min-h-[50px] rounded-2xl bg-[#006cb7] hover:bg-[#00589b] border-b-4 border-[#004274] text-white font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
          >
            <Home className="w-5 h-5" aria-hidden="true" />
            Về danh sách bài học
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="brick-btn w-full min-h-[46px] rounded-2xl bg-slate-100 hover:bg-slate-200 border-b-4 border-slate-300 text-slate-800 font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#006cb7]"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Lắp lại từ đầu
          </button>
        </div>
      </div>
    </div>
  );
}
