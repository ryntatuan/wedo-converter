import { useEffect, useRef, useState } from 'react';
import { Blocks } from 'lucide-react';
import {
  getOfflineAssetUrl,
  isLessonDownloaded,
  loadOfflineAssetUrl,
} from '../services/offlineStore';

interface SafeCoverImgProps {
  src: string;
  alt: string;
  className?: string;
  loading?: 'lazy' | 'eager';
  offlineCourseId?: string;
  offlineLessonId?: string;
  offlineAssetRel?: string;
}

export function SafeCoverImg({
  src,
  alt,
  className = '',
  loading = 'lazy',
  offlineCourseId,
  offlineLessonId,
  offlineAssetRel = 'cover.webp',
}: SafeCoverImgProps) {
  const cachedOffline =
    offlineCourseId && offlineLessonId
      ? getOfflineAssetUrl(offlineCourseId, offlineLessonId, offlineAssetRel)
      : null;
  const needsLazyOffline =
    Boolean(offlineCourseId && offlineLessonId) &&
    !cachedOffline &&
    isLessonDownloaded(offlineCourseId!, offlineLessonId!);

  const [lazyOfflineUrl, setLazyOfflineUrl] = useState<string | null>(cachedOffline);
  const [failed, setFailed] = useState(false);
  const holderRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setFailed(false);
  }, [src, lazyOfflineUrl]);

  useEffect(() => {
    if (!offlineCourseId || !offlineLessonId) {
      setLazyOfflineUrl(null);
      return;
    }
    const existing = getOfflineAssetUrl(offlineCourseId, offlineLessonId, offlineAssetRel);
    if (existing) {
      setLazyOfflineUrl(existing);
      return;
    }
    if (!isLessonDownloaded(offlineCourseId, offlineLessonId)) {
      setLazyOfflineUrl(null);
      return;
    }

    let active = true;
    const loadNow = () => {
      void loadOfflineAssetUrl(offlineCourseId, offlineLessonId, offlineAssetRel).then((url) => {
        if (active && url) setLazyOfflineUrl(url);
      });
    };

    const el = holderRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      loadNow();
      return () => {
        active = false;
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect();
          loadNow();
        }
      },
      { rootMargin: '200px' },
    );
    observer.observe(el);

    return () => {
      active = false;
      observer.disconnect();
    };
  }, [offlineCourseId, offlineLessonId, offlineAssetRel]);

  const effectiveSrc = lazyOfflineUrl ?? (needsLazyOffline ? '' : src);

  if (needsLazyOffline && !lazyOfflineUrl) {
    return (
      <div
        ref={holderRef}
        className={`flex items-center justify-center bg-slate-50/70 select-none ${className}`}
        aria-label={alt}
      >
        <Blocks className="w-8 h-8 text-sky-200" aria-hidden="true" />
      </div>
    );
  }

  if (failed || !effectiveSrc) {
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
      src={effectiveSrc}
      alt={alt}
      loading={loading}
      decoding="async"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
