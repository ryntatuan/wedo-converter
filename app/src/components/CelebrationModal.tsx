import { useEffect, useRef } from 'react';
import { Code2, Home, RotateCcw, Star } from 'lucide-react';

interface CelebrationModalProps {
  open: boolean;
  lessonTitle: string;
  hasProgramSlide: boolean;
  onViewProgram: () => void;
  onRestart: () => void;
  onGoHome: () => void;
}

const CONFETTI_COLORS = ['#006cb7', '#f59e0b', '#16a34a', '#ef4444', '#8b5cf6', '#06b6d4'];

export function CelebrationModal({
  open,
  lessonTitle,
  hasProgramSlide,
  onViewProgram,
  onRestart,
  onGoHome,
}: CelebrationModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open || !canvasRef.current) return;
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]">
      <canvas ref={canvasRef} className="fixed inset-0 pointer-events-none" />
      <div className="relative z-10 w-full max-w-md bg-white rounded-3xl shadow-2xl border-4 border-amber-300 p-6 sm:p-8 text-center">
        <div className="mx-auto w-20 h-20 rounded-full bg-amber-100 flex items-center justify-center mb-4 shadow-inner">
          <Star className="w-12 h-12 text-amber-400 fill-amber-400" />
        </div>
        <h2 className="text-2xl sm:text-3xl font-black text-slate-900 leading-tight">
          Tuyệt vời!
        </h2>
        <p className="mt-2 text-base sm:text-lg font-bold text-[#006cb7]">
          Con đã lắp xong “{lessonTitle}”
        </p>
        <p className="mt-1 text-sm text-slate-500">
          Con nhận được 1 ngôi sao vàng vào bộ sưu tập!
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          {hasProgramSlide && (
            <button
              type="button"
              onClick={onViewProgram}
              className="w-full h-12 rounded-2xl bg-violet-600 hover:bg-violet-700 text-white font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition"
            >
              <Code2 className="w-5 h-5" />
              Xem sơ đồ lập trình
            </button>
          )}
          <button
            type="button"
            onClick={onGoHome}
            className="w-full h-12 rounded-2xl bg-[#006cb7] hover:bg-[#00528c] text-white font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition"
          >
            <Home className="w-5 h-5" />
            Về danh sách bài học
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full h-11 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition"
          >
            <RotateCcw className="w-4 h-4" />
            Lắp lại từ đầu
          </button>
        </div>
      </div>
    </div>
  );
}
