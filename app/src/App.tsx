import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Catalog, CourseSummary, LessonSummary, ProgressMap } from './types/content';
import { fetchCatalog } from './services/contentService';
import { buildTopicCourses } from './services/topicCatalog';
import { loadAllProgress, saveLessonProgress } from './services/progressStore';
import { enableKeepScreenAwake, registerAndroidBackHandler } from './services/nativeBridge';
import { trimCoverAssetCache } from './services/offlineStore';
import { HomePage } from './pages/HomePage';
import { CoursePage } from './pages/CoursePage';
import { PlayerPage } from './pages/PlayerPage';

type RouteState =
  | { view: 'home' }
  | { view: 'course'; courseId: string }
  | { view: 'player'; courseId: string; lessonId: string; returnTo: 'home' | 'course' };

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return '';
  }
}

function parseHash(): RouteState {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [pathPart, queryPart] = raw.split('?');
  const parts = (pathPart ?? '').split('/').filter(Boolean);
  if (parts[0] === 'course' && parts[1]) {
    const courseId = safeDecode(parts[1]);
    if (courseId) return { view: 'course', courseId };
  }
  if (parts[0] === 'player' && parts[1] && parts[2]) {
    const courseId = safeDecode(parts[1]);
    const lessonId = safeDecode(parts[2]);
    if (courseId && lessonId) {
      const params = new URLSearchParams(queryPart ?? '');
      const from = params.get('from') === 'home' ? 'home' : 'course';
      return {
        view: 'player',
        courseId,
        lessonId,
        returnTo: from,
      };
    }
  }
  return { view: 'home' };
}

function setHash(path: string) {
  window.location.hash = path;
}

export function App() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<ProgressMap>(() => loadAllProgress());
  const [route, setRoute] = useState<RouteState>(() => parseHash());
  const navDepthRef = useRef(0);

  useEffect(() => {
    fetchCatalog()
      .then(setCatalog)
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Lỗi tải danh mục bài học');
      });
  }, []);

  useEffect(() => {
    return enableKeepScreenAwake();
  }, []);

  // Trim cached cover ObjectURLs when the app moves to background to avoid OOM kills
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        trimCoverAssetCache(12);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  useEffect(() => {
    const onHashChange = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Android hardware back handler for Home & Course screens (Player handles its own)
  useEffect(() => {
    if (route.view === 'player') return;
    return registerAndroidBackHandler(() => {
      if (route.view === 'course') {
        setHash('/');
        return true;
      }
      return false; // Exit app on Home screen
    });
  }, [route.view]);

  const refreshProgress = useCallback(() => {
    setProgress(loadAllProgress());
  }, []);

  const topicCourses = useMemo(() => (catalog ? buildTopicCourses(catalog) : []), [catalog]);

  // Keep browser/tab title synced with active route
  useEffect(() => {
    if (!catalog) {
      document.title = 'WeDo Builder — Vui học lắp ráp Robotics';
      return;
    }
    if (route.view === 'course') {
      const c =
        topicCourses.find((x) => x.id === route.courseId) ??
        catalog.courses.find((x) => x.id === route.courseId);
      document.title = c ? `${c.title} — WeDo Builder` : 'WeDo Builder';
      return;
    }
    if (route.view === 'player') {
      const c =
        topicCourses.find((x) => x.id === route.courseId) ??
        catalog.courses.find((x) => x.id === route.courseId);
      const l = c?.lessons.find((x) => x.id === route.lessonId);
      document.title = l ? `${l.title} — WeDo Builder` : 'WeDo Builder';
      return;
    }
    document.title = 'WeDo Builder — Vui học lắp ráp Robotics';
  }, [catalog, route, topicCourses]);

  const navigateForward = useCallback((path: string) => {
    navDepthRef.current += 1;
    setHash(path);
  }, []);

  const goBackOrReplace = useCallback((fallbackPath: string) => {
    if (navDepthRef.current > 0) {
      navDepthRef.current -= 1;
      window.history.back();
    } else {
      window.location.replace(`#${fallbackPath}`);
      setRoute(parseHash());
    }
  }, []);

  const openCourse = useCallback(
    (course: CourseSummary) => {
      navigateForward(`/course/${encodeURIComponent(course.id)}`);
    },
    [navigateForward],
  );

  const openLesson = useCallback(
    (course: CourseSummary, lesson: LessonSummary, from: 'home' | 'course') => {
      const suffix = from === 'home' ? '?from=home' : '';
      navigateForward(`/player/${encodeURIComponent(course.id)}/${encodeURIComponent(lesson.id)}${suffix}`);
    },
    [navigateForward],
  );

  const handleCourseBack = useCallback(() => goBackOrReplace('/'), [goBackOrReplace]);
  const handleGoHome = useCallback(() => {
    navDepthRef.current = 0;
    setHash('/');
  }, []);
  const handlePlayerBack = useCallback(() => {
    if (route.view === 'player' && route.returnTo === 'home') {
      goBackOrReplace('/');
    } else if (route.view === 'player') {
      goBackOrReplace(`/course/${encodeURIComponent(route.courseId)}`);
    } else {
      goBackOrReplace('/');
    }
  }, [route, goBackOrReplace]);

  if (error) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center bg-[#f4f7fb]">
        <h1 className="text-xl font-black text-red-600 mb-2">Chưa tải được thư viện bài học</h1>
        <p className="text-sm text-slate-600 max-w-md mb-5">{error}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="brick-btn min-h-[44px] px-5 rounded-2xl bg-[#006cb7] border-b-4 border-[#00467a] text-white font-extrabold text-sm cursor-pointer"
        >
          Thử tải lại
        </button>
      </div>
    );
  }

  if (!catalog) {
    return (
      <div className="h-full flex flex-col items-center justify-center bg-[#f4f7fb] gap-3">
        <div className="w-12 h-12 rounded-full border-4 border-[#006cb7]/25 border-t-[#006cb7] animate-spin" />
        <p className="text-sm font-bold text-slate-600">Đang chuẩn bị thư viện WeDo...</p>
      </div>
    );
  }

  if (route.view === 'course') {
    const course =
      topicCourses.find((c) => c.id === route.courseId) ??
      catalog.courses.find((c) => c.id === route.courseId);
    if (course) {
      return (
        <CoursePage
          key={course.id}
          course={course}
          progress={progress}
          onBack={handleCourseBack}
          onSelectLesson={(lesson) => openLesson(course, lesson, 'course')}
        />
      );
    }
  }

  if (route.view === 'player') {
    const course =
      topicCourses.find((c) => c.id === route.courseId) ??
      catalog.courses.find((c) => c.id === route.courseId);
    const lesson = course?.lessons.find((l) => l.id === route.lessonId);
    if (course && lesson) {
      return (
        <PlayerPage
          key={`${course.id}/${lesson.id}`}
          course={course}
          lesson={lesson}
          onBack={handlePlayerBack}
          onGoHome={handleGoHome}
          onProgressUpdated={refreshProgress}
        />
      );
    }
  }

  return (
    <HomePage
      catalog={catalog}
      topicCourses={topicCourses}
      progress={progress}
      onSelectCourse={openCourse}
      onSelectLesson={(course, lesson) => openLesson(course, lesson, 'home')}
      onMarkLessonCompleted={(course, lesson) => {
        const realCourseId = lesson.courseId ?? course.id;
        saveLessonProgress(realCourseId, lesson.id, {
          currentIndex: Math.max(0, lesson.slideCount - 1),
          completed: true,
        });
        refreshProgress();
      }}
    />
  );
}
