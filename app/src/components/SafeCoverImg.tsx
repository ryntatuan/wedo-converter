import { useEffect, useState } from 'react';
import { Blocks } from 'lucide-react';

interface SafeCoverImgProps {
  src: string;
  alt: string;
  className?: string;
  loading?: 'lazy' | 'eager';
}

export function SafeCoverImg({ src, alt, className = '', loading = 'lazy' }: SafeCoverImgProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-1.5 text-slate-400 select-none ${className}`}
        aria-label={alt}
      >
        <Blocks className="w-10 h-10 text-sky-300" aria-hidden="true" />
        <span className="text-[11px] font-bold text-slate-400">Xem trên Cloud</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
