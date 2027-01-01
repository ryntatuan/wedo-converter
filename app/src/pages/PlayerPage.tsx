import { useCallback, useEffect, useMemo, useState } from 'react';
import { Minimize2 } from 'lucide-react';
import type { CourseSummary, LessonManifest, LessonSummary } from '../types/content';
import {
  fetchLessonManifest,
  isLessonBundled,
  isR2Configured,
} from '../services/contentService';
import { offlineKey, releaseLessonAssetUrls } from '../services/offlineStore';
import { useOfflineLessons } from '../hooks/useOfflineLessons';
import { useFavorites } from '../services/favoritesStore';
import { getLessonProgress, saveLessonProgress } from '../services/progressStore';
import {
  isMuted,
  playStepClick,
  setMuted,
  triggerHaptic,
} from '../services/soundService';
import {
  enterPlayerMode,
  exitPlayerMode,
  registerAndroidBackHandler,
} from '../services/nativeBridge';
import { SlideStage } from '../components/SlideStage';
import {
  PlayerBottomBar,
  PlayerNavArrows,
  PlayerTopBar,
  ThumbnailDrawer,
} from '../components/StepControls';

interface PlayerPageProps {
  course: CourseSummary;
  lesson: LessonSummary;
  onBack: () => void;
  onGoHome: () => void;
  onProgressUpdated: () => void;
}

export function PlayerPage({
  course,
  lesson,
  onBack,
  onGoHome,
  onProgressUpdated,
}: PlayerPageProps) {
  const realCourseId = lesson.courseId ?? course.id;
  const { downloadedMap, progressMap, errorMap, downloadLesson } = useOfflineLessons();
  const { favoritesMap, toggleFavorite } = useFavorites();
  const oKey = offlineKey(realCourseId, lesson.id);
  const isFav = Boolean(favoritesMap[oKey]);
  const bundled = isLessonBundled(realCourseId, lesson.id);
  const isDownloaded = Boolean(downloadedMap[oKey]);
  const dlPct = progressMap[oKey];
  const dlErr = errorMap[oKey];
  const offlineState: 'bundled' | 'downloaded' | 'downloading' | 'remote' | 'unconfigured' = bundled
    ? 'bundled'
    : isDownloaded
      ? 'downloaded'
      : typeof dlPct === 'number'
        ? 'downloading'
        : isR2Configured()
          ? 'remote'
          : 'unconfigured';

  const [manifest, setManifest] = useState<LessonManifest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [slideDir, setSlideDir] = useState<'next' | 'prev' | 'jump'>('jump');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [muted, setMutedState] = useState(() => isMuted());
  const [zoomScale, setZoomScale] = useState(1);
  const [resetSignal, setResetSignal] = useState(0);

  useEffect(() => {
    let active = true;
    setError(null);
    setManifest(null);
    setDrawerOpen(false);
    setFocusMode(false);
    setSlideDir('jump');

    fetchLessonManifest(lesson.manifest)
      .then((data) => {
        if (!active) return;
        setManifest(data);
        const saved = getLessonProgress(realCourseId, lesson.id);
        // When reopening a completed lesson that stopped at the last page, restart from page 1
        const shouldRestart =
          Boolean(saved?.completed) && (saved?.currentIndex ?? 0) >= data.slides.length - 1;
        const nextIdx =
          saved &&
          !shouldRestart &&
          saved.currentIndex >= 0 &&
          saved.currentIndex < data.slides.length
            ? saved.currentIndex
            : 0;
        setCurrentIndex(nextIdx);
        // Auto-complete legacy progress that was already sitting at the final slide
        if (data.slides.length > 0 && nextIdx >= data.slides.length - 1 && !saved?.completed) {
          saveLessonProgress(realCourseId, lesson.id, {
            currentIndex: nextIdx,
            completed: true,
          });
          onProgressUpdated();
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Lỗi tải bài học');
      });

    return () => {
      active = false;
      releaseLessonAssetUrls(realCourseId, lesson.id);
    };
  }, [realCourseId, lesson.id, lesson.manifest]);

  const slides = manifest?.slides ?? [];
  const total = slides.length;
  const currentSlide = slides[currentIndex];

  const firstProgramIndex = useMemo(
    () => slides.findIndex((s) => s.kind === 'program'),
    [slides],
  );

  const goToIndex = useCallback(
    (idx: number, playSound = true) => {
      if (total === 0) return;
      const clamped = Math.max(0, Math.min(total - 1, idx));
      if (clamped !== currentIndex) {
        setSlideDir(clamped > currentIndex ? 'next' : 'prev');
        if (playSound) {
          playStepClick(clamped > currentIndex);
          triggerHaptic(10);
        }
      }
      setCurrentIndex(clamped);
      const reachedEnd = clamped >= total - 1;
      if (reachedEnd) {
        // Quietly mark completed when reaching the last slide (no modal/confetti)
        saveLessonProgress(realCourseId, lesson.id, {
          currentIndex: clamped,
          completed: true,
        });
        onProgressUpdated();
      } else if (clamped !== currentIndex) {
        saveLessonProgress(realCourseId, lesson.id, { currentIndex: clamped });
        onProgressUpdated();
      }
    },
    [realCourseId, lesson.id, currentIndex, total, onProgressUpdated],
  );

  const handleNext = useCallback(() => {
    if (total === 0 || currentIndex >= total - 1) return;
    goToIndex(currentIndex + 1, true);
  }, [total, currentIndex, goToIndex]);

  const handlePrev = useCallback(() => {
    if (currentIndex <= 0) return;
    goToIndex(currentIndex - 1, true);
  }, [currentIndex, goToIndex]);

  useEffect(() => {
    enterPlayerMode();
    return () => {
      exitPlayerMode();
    };
  }, []);

  useEffect(() => {
    return registerAndroidBackHandler(() => {
      if (drawerOpen) {
        setDrawerOpen(false);
        return true;
      }
      if (focusMode) {
        setFocusMode(false);
        return true;
      }
      if (zoomScale > 1.02) {
        setResetSignal((n) => n + 1);
        return true;
      }
      onBack();
      return true;
    });
  }, [drawerOpen, focusMode, zoomScale, onBack]);

  // Keyboard shortcuts for desktop/tablet keyboards
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (drawerOpen) {
        if (e.key === 'Escape') setDrawerOpen(false);
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === ' ') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT') return;
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (e.key === 'Escape') {
        if (focusMode) setFocusMode(false);
        else if (zoomScale > 1.02) setResetSignal((n) => n + 1);
        else onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNext, handlePrev, drawerOpen, focusMode, zoomScale, onBack]);

  const handleToggleMuted = () => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
  };

  if (error) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center bg-[#f4f7fb]">
        <p className="text-lg font-extrabold text-red-600 mb-3">Ôi! Không mở được bài học</p>
        <p className="text-sm text-slate-600 mb-6">{error}</p>
        <button
          type="button"
          onClick={onBack}
          className="h-12 px-6 rounded-2xl bg-[#006cb7] text-white font-extrabold cursor-pointer"
        >
          Quay lại danh sách
        </button>
      </div>
    );
  }

  if (!manifest) {
    return (
      <div className="h-full flex flex-col items-center justify-center bg-[#f4f7fb] gap-3">
        <div className="w-12 h-12 rounded-full border-4 border-[#006cb7]/25 border-t-[#006cb7] animate-spin" />
        <p className="text-sm font-bold text-slate-600">Đang mở hướng dẫn lắp ráp...</p>
      </div>
    );
  }

  if (!currentSlide) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center bg-[#f4f7fb]">
        <p className="text-lg font-extrabold text-red-600 mb-3">Bài học chưa có trang hướng dẫn</p>
        <button
          type="button"
          onClick={onBack}
          className="h-12 px-6 rounded-2xl bg-[#006cb7] text-white font-extrabold cursor-pointer"
        >
          Quay lại danh sách
        </button>
      </div>
    );
  }

  return (
    <div className="h-full w-full flex flex-col bg-white overflow-hidden">
      {!focusMode && (
        <PlayerTopBar
          title={manifest.title}
          slide={currentSlide}
          muted={muted}
          offlineState={offlineState}
          downloadPct={dlPct}
          downloadError={dlErr}
          hasProgramSlide={firstProgramIndex >= 0}
          isFavorite={isFav}
          onToggleFavorite={() => toggleFavorite(realCourseId, lesson.id)}
          onGoToProgram={() => {
            if (firstProgramIndex >= 0) goToIndex(firstProgramIndex, true);
          }}
          onToggleFocusMode={() => setFocusMode(true)}
          onSaveOffline={() => void downloadLesson(realCourseId, lesson.id)}
          onBack={onBack}
          onGoHome={onGoHome}
          onToggleMuted={handleToggleMuted}
          onToggleDrawer={() => setDrawerOpen((v) => !v)}
        />
      )}

      <main className="relative flex-1 min-h-0 w-full">
        {focusMode && (
          <button
            type="button"
            onClick={() => setFocusMode(false)}
            aria-label="Hiện lại thanh điều khiển"
            className="brick-btn absolute top-3 right-3 sm:top-4 sm:right-4 z-30 min-h-[44px] px-3.5 rounded-2xl bg-white/95 hover:bg-[#e0f0fb] border-2 border-slate-200 border-b-4 border-b-slate-300 text-slate-800 font-extrabold text-xs sm:text-sm flex items-center gap-1.5 shadow-md cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
          >
            <span className="tabular-nums text-[#00528c]">
              {currentIndex + 1}/{total}
            </span>
            <Minimize2 className="w-4 h-4 text-[#006cb7]" aria-hidden="true" />
            <span className="hidden sm:inline">Hiện thanh</span>
          </button>
        )}

        <SlideStage
          courseId={realCourseId}
          lessonId={lesson.id}
          slides={slides}
          currentIndex={currentIndex}
          direction={slideDir}
          onNext={handleNext}
          onPrev={handlePrev}
          onScaleChange={setZoomScale}
          resetSignal={resetSignal}
        />

        <PlayerNavArrows
          canPrev={currentIndex > 0}
          canNext={currentIndex < total - 1}
          onPrev={handlePrev}
          onNext={handleNext}
        />
      </main>

      {!focusMode && (
        <PlayerBottomBar
          currentIndex={currentIndex}
          total={total}
          onOpenDrawer={() => setDrawerOpen(true)}
          onSeek={(idx) => goToIndex(idx, false)}
        />
      )}

      <ThumbnailDrawer
        open={drawerOpen}
        courseId={realCourseId}
        lessonId={lesson.id}
        slides={slides}
        currentIndex={currentIndex}
        onSelect={(idx) => goToIndex(idx, true)}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  );
}
