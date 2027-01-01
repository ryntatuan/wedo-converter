import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Download,
  FolderKanban,
  Heart,
  LayoutGrid,
  Pause,
  Play,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { Catalog, CourseSummary, LessonSummary, ProgressMap } from '../types/content';
import {
  isLessonCompleted,
  isLessonInProgress,
  progressKey,
} from '../services/progressStore';
import { isR2Configured, resolveContentUrl } from '../services/contentService';
import { isNativeApp } from '../services/nativeBridge';
import { offlineKey } from '../services/offlineStore';
import { useOfflineLessons } from '../hooks/useOfflineLessons';
import { favoriteKey, useFavorites } from '../services/favoritesStore';
import { CourseCard } from '../components/CourseCard';
import { LessonCard } from '../components/LessonCard';
import { SafeCoverImg } from '../components/SafeCoverImg';
import { ApkDownloadSection } from '../components/ApkDownloadSection';

interface HomePageProps {
  catalog: Catalog;
  topicCourses: CourseSummary[];
  progress: ProgressMap;
  onSelectCourse: (course: CourseSummary) => void;
  onSelectLesson: (course: CourseSummary, lesson: LessonSummary) => void;
  onMarkLessonCompleted: (course: CourseSummary, lesson: LessonSummary) => void;
}

type HomeFilter = 'all' | 'in-progress' | 'favorites';
type GroupMode = 'topics' | 'courses';

/** Cohesive WeDo Builder logo mark (matches favicon & Android launcher icon) */
function BrickMascotSvg() {
  return (
    <img
      src="./favicon.svg"
      alt=""
      aria-hidden="true"
      className="w-13 h-13 sm:w-14 sm:h-14 animate-bob shrink-0 drop-shadow-sm"
    />
  );
}

function normalizeVietnamese(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

const SEARCH_PAGE_SIZE = isNativeApp() ? 16 : 24;
const FAVORITES_PAGE_SIZE = 24;

export function HomePage({
  catalog,
  topicCourses,
  progress,
  onSelectCourse,
  onSelectLesson,
  onMarkLessonCompleted,
}: HomePageProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<HomeFilter>('all');
  const [groupMode, setGroupMode] = useState<GroupMode>('courses');
  const [showBulkPanel, setShowBulkPanel] = useState(false);
  const [searchVisibleCount, setSearchVisibleCount] = useState(SEARCH_PAGE_SIZE);
  const searchSentinelRef = useRef<HTMLDivElement | null>(null);
  const [favoritesVisibleCount, setFavoritesVisibleCount] = useState(FAVORITES_PAGE_SIZE);
  const favoritesSentinelRef = useRef<HTMLDivElement | null>(null);
  const r2Ready = isR2Configured();

  const {
    downloadedMap,
    progressMap,
    errorMap,
    bulk,
    totalDownloadedBytes,
    downloadLesson,
    startBulkDownload,
    stopBulkDownload,
  } = useOfflineLessons();
  const { favoritesMap, toggleFavorite } = useFavorites();

  const { allLessons, pendingRemoteLessons, pendingSizeMB, downloadedRemoteCount } = useMemo(() => {
    const all: LessonSummary[] = [];
    const pending: LessonSummary[] = [];
    let pBytes = 0;
    let dlCount = 0;
    for (const c of catalog.courses) {
      for (const l of c.lessons) {
        const cid = l.courseId ?? c.id;
        const enriched: LessonSummary = { ...l, courseId: cid };
        all.push(enriched);
        if (l.source === 'remote') {
          if (downloadedMap[offlineKey(cid, l.id)]) {
            dlCount += 1;
          } else {
            pending.push(enriched);
            pBytes += l.sizeBytes ?? Math.round((l.sizeMB ?? 0) * 1024 * 1024);
          }
        }
      }
    }
    return {
      allLessons: all,
      pendingRemoteLessons: pending,
      pendingSizeMB: pBytes / (1024 * 1024),
      downloadedRemoteCount: dlCount,
    };
  }, [catalog.courses, downloadedMap]);

  const completedTotal = useMemo(() => {
    let done = 0;
    for (const l of allLessons) {
      const p = progress[progressKey(l.courseId ?? '', l.id)];
      if (isLessonCompleted(p, l.slideCount)) {
        done += 1;
      }
    }
    return done;
  }, [allLessons, progress]);

  const offlineCount = useMemo(
    () =>
      allLessons.filter(
        (l) => l.source !== 'remote' || Boolean(downloadedMap[offlineKey(l.courseId ?? '', l.id)]),
      ).length,
    [allLessons, downloadedMap],
  );

  const activeGroups = groupMode === 'topics' ? topicCourses : catalog.courses;

  const resumeItem = useMemo(() => {
    let best: {
      course: CourseSummary;
      lesson: LessonSummary;
      progress: ProgressMap[string];
    } | null = null;
    for (const course of catalog.courses) {
      for (const lesson of course.lessons) {
        const cid = lesson.courseId ?? course.id;
        const p = progress[progressKey(cid, lesson.id)];
        if (!p || !isLessonInProgress(p, lesson.slideCount)) continue;
        if (!best || p.updatedAt > best.progress.updatedAt) {
          best = { course, lesson, progress: p };
        }
      }
    }
    return best;
  }, [catalog, progress]);

  const trimmed = query.trim();
  const normalizedQuery = normalizeVietnamese(trimmed);

  // Auto-open panel once per failure transition, not on every HomePage remount
  const prevFailedRef = useRef(bulk.failed);
  useEffect(() => {
    if (bulk.failed > prevFailedRef.current) {
      setShowBulkPanel(true);
    }
    prevFailedRef.current = bulk.failed;
  }, [bulk.failed]);

  const searchIndex = useMemo(
    () =>
      catalog.courses.flatMap((course) => {
        const normCourse = normalizeVietnamese(course.title);
        return course.lessons.map((lesson) => ({
          course,
          lesson,
          normCourse,
          normLesson: normalizeVietnamese(lesson.title),
        }));
      }),
    [catalog.courses],
  );

  const searchResults = useMemo(() => {
    if (!normalizedQuery) return [];
    return searchIndex.filter(
      (item) =>
        item.normCourse.includes(normalizedQuery) || item.normLesson.includes(normalizedQuery),
    );
  }, [searchIndex, normalizedQuery]);

  useEffect(() => {
    if (!normalizedQuery || searchVisibleCount >= searchResults.length) return;
    const el = searchSentinelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSearchVisibleCount((n) => Math.min(searchResults.length, n + SEARCH_PAGE_SIZE));
        }
      },
      { rootMargin: '400px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [normalizedQuery, searchVisibleCount, searchResults.length]);

  const getGroupCompleted = (group: CourseSummary) =>
    group.lessons.filter((l) =>
      isLessonCompleted(progress[progressKey(l.courseId ?? group.id, l.id)], l.slideCount),
    ).length;

  const favoriteItems = useMemo(() => {
    const items: Array<{ course: CourseSummary; lesson: LessonSummary; favoritedAt: number }> = [];
    const seen = new Set<string>();
    for (const course of catalog.courses) {
      for (const lesson of course.lessons) {
        const cid = lesson.courseId ?? course.id;
        const fKey = favoriteKey(cid, lesson.id);
        const ts = favoritesMap[fKey];
        if (!ts || seen.has(fKey)) continue;
        seen.add(fKey);
        items.push({ course, lesson, favoritedAt: ts });
      }
    }
    items.sort((a, b) => b.favoritedAt - a.favoritedAt);
    return items;
  }, [catalog.courses, favoritesMap]);

  useEffect(() => {
    setFavoritesVisibleCount(FAVORITES_PAGE_SIZE);
  }, [filter]);

  useEffect(() => {
    if (filter !== 'favorites' || trimmed || favoritesVisibleCount >= favoriteItems.length) return;
    const el = favoritesSentinelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setFavoritesVisibleCount((n) => Math.min(favoriteItems.length, n + FAVORITES_PAGE_SIZE));
        }
      },
      { rootMargin: '400px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [filter, trimmed, favoritesVisibleCount, favoriteItems.length]);

  const filteredGroups = useMemo(() => {
    if (filter === 'all' || filter === 'favorites') return activeGroups;
    return activeGroups.filter((group) =>
      group.lessons.some((l) =>
        isLessonInProgress(progress[progressKey(l.courseId ?? group.id, l.id)], l.slideCount),
      ),
    );
  }, [activeGroups, filter, progress]);

  return (
    <div className="min-h-full bg-stud-pattern flex flex-col">
      {/* Playful Kids Hero Banner */}
      <header className="bg-gradient-to-br from-[#00589b] via-[#006cb7] to-[#0ea5e9] text-white shadow-lg border-b-4 border-[#00467a] pt-[env(safe-area-inset-top)]">
        <div className="max-w-7xl mx-auto pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] lg:pl-[max(2rem,env(safe-area-inset-left))] lg:pr-[max(2rem,env(safe-area-inset-right))] py-5 sm:py-6 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setFilter('all');
                setSearchVisibleCount(SEARCH_PAGE_SIZE);
                setFavoritesVisibleCount(FAVORITES_PAGE_SIZE);
                window.scrollTo(0, 0);
              }}
              aria-label="Về trang chủ WeDo Builder"
              className="flex items-center gap-3.5 text-left cursor-pointer rounded-2xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
            >
              <div className="w-15 h-15 sm:w-16 sm:h-16 rounded-2xl bg-white/15 border-2 border-white/30 flex items-center justify-center shadow-inner shrink-0">
                <BrickMascotSvg />
              </div>
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-xs font-extrabold text-amber-200 mb-1">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  Xưởng lắp ráp Robotics nhí
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight leading-none">
                  WeDo Builder
                </h1>
                <p className="text-xs sm:text-sm text-sky-100 font-bold mt-1">
                  {topicCourses.length} chủ đề · {catalog.stats.lessons} mô hình ({offlineCount} sẵn offline)
                </p>
              </div>
            </button>

            {/* Achievement Pills & Bulk Offline Download */}
            <div className="flex items-center gap-2.5 flex-wrap">
              {r2Ready && catalog.remoteStats && catalog.remoteStats.lessons > 0 && (
                <button
                  type="button"
                  onClick={() => setShowBulkPanel((v) => !v)}
                  className={`brick-btn min-h-[44px] px-4 rounded-2xl border-b-4 font-extrabold text-xs sm:text-sm flex items-center gap-2 shadow cursor-pointer transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300 ${
                    bulk.active
                      ? 'bg-emerald-400 border-emerald-600 text-emerald-950'
                      : pendingRemoteLessons.length === 0
                        ? 'bg-emerald-300 border-emerald-500 text-emerald-950'
                        : 'bg-white hover:bg-sky-50 border-slate-300 text-[#00528c]'
                  }`}
                >
                  {bulk.active ? (
                    <>
                      <Download className="w-4 h-4 animate-bounce" aria-hidden="true" />
                      <span>
                        Đang tải {bulk.completed}/{bulk.total}
                      </span>
                    </>
                  ) : pendingRemoteLessons.length === 0 ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>Đã tải đủ offline</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" aria-hidden="true" />
                      <span>Tải toàn bộ ({pendingRemoteLessons.length})</span>
                    </>
                  )}
                </button>
              )}

              <div
                className="min-h-[44px] px-4 rounded-2xl bg-white/18 border-2 border-white/30 text-white font-extrabold text-sm flex items-center gap-2"
                title="Số mô hình con đã lắp xong"
              >
                <Award className="w-5 h-5 text-emerald-300" aria-hidden="true" />
                <span>
                  {completedTotal}/{catalog.stats.lessons} xong
                </span>
              </div>
            </div>
          </div>

          {/* Search bar + Filter chips */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-xl">
              <Search
                className="w-5 h-5 text-[#006cb7] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSearchVisibleCount(SEARCH_PAGE_SIZE);
                }}
                aria-label="Tìm tên mô hình hoặc chủ đề"
                placeholder="Tìm khủng long, Milo, xe đua, cần cẩu..."
                className="w-full h-12 pl-12 pr-13 rounded-2xl bg-white border-[3px] border-white/60 text-slate-900 placeholder:text-slate-500 text-sm sm:text-base font-bold shadow-sm focus:outline-none focus:ring-4 focus:ring-amber-300 transition"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setSearchVisibleCount(SEARCH_PAGE_SIZE);
                  }}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-11 h-11 rounded-xl hover:bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {!trimmed && (
              <div className="flex items-center gap-2 flex-wrap" role="group" aria-label="Lọc danh mục">
                {(
                  [
                    { id: 'all', label: 'Tất cả' },
                    { id: 'in-progress', label: 'Đang lắp dở' },
                    {
                      id: 'favorites',
                      label:
                        favoriteItems.length > 0
                          ? `Yêu thích (${favoriteItems.length})`
                          : 'Yêu thích',
                    },
                  ] as const
                ).map((tab) => {
                  const active = filter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setFilter(tab.id)}
                      className={`brick-btn min-h-[44px] px-4 rounded-2xl font-extrabold text-xs sm:text-sm cursor-pointer border-b-4 transition flex items-center gap-1.5 ${
                        active
                          ? 'bg-amber-300 border-amber-500 text-amber-950 shadow'
                          : 'bg-white/15 hover:bg-white/25 border-white/20 text-white'
                      }`}
                    >
                      {tab.id === 'favorites' && (
                        <Heart
                          className={`w-4 h-4 ${active ? 'fill-rose-600 text-rose-600' : 'text-rose-200'}`}
                          aria-hidden="true"
                        />
                      )}
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-[max(2rem,env(safe-area-inset-bottom))] flex-1">
        {/* Bulk Offline Download Manager / Progress Panel */}
        {r2Ready && (bulk.active || showBulkPanel) && (
          <section
            aria-label="Tải toàn bộ bài học offline"
            className="mb-6 rounded-[24px] bg-white border-[3px] border-[#006cb7]/30 shadow-md p-4 sm:p-5 flex flex-col gap-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-[#e0f0fb] text-[#006cb7] flex items-center justify-center shrink-0">
                  <Download className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900">
                    {bulk.active
                      ? `Đang tải về máy: ${bulk.completed}/${bulk.total} bài (${Math.round((bulk.completed / Math.max(1, bulk.total)) * 100)}%)`
                      : pendingRemoteLessons.length === 0
                        ? `Đã lưu offline toàn bộ ${catalog.stats.lessons} bài học!`
                        : `Tải toàn bộ ${pendingRemoteLessons.length} bài còn lại (~${
                            pendingSizeMB >= 1024
                              ? `${(pendingSizeMB / 1024).toFixed(2)} GB`
                              : `${Math.round(pendingSizeMB)} MB`
                          })`}
                  </h2>
                  <p className="text-xs font-semibold text-slate-600 truncate">
                    {bulk.active
                      ? `Đang tải bài: ${bulk.currentTitle}`
                      : bulk.failed > 0
                        ? `Hoàn tất lượt tải (${bulk.failed} bài gặp lỗi kết nối — bấm "Tải tiếp phần còn lại" để thử lại).`
                        : bulk.lastError
                          ? bulk.lastError
                          : pendingRemoteLessons.length === 0
                            ? `Bộ nhớ offline đang giữ ${downloadedRemoteCount} bài tải về (~${(totalDownloadedBytes / (1024 * 1024)).toFixed(1)} MB).`
                            : 'Lưu toàn bộ slide về bộ nhớ máy để bé lắp mọi lúc không cần Wi-Fi.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {bulk.active ? (
                  <button
                    type="button"
                    disabled={bulk.stopping}
                    onClick={stopBulkDownload}
                    className="brick-btn min-h-[44px] px-4 rounded-2xl bg-amber-300 hover:bg-amber-400 border-b-4 border-amber-500 text-amber-950 font-extrabold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Pause className="w-4 h-4" aria-hidden="true" />
                    {bulk.stopping ? 'Đang dừng...' : 'Tạm dừng'}
                  </button>
                ) : (
                  <>
                    {pendingRemoteLessons.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void startBulkDownload(allLessons)}
                        className="brick-btn min-h-[44px] px-4 rounded-2xl bg-emerald-700 hover:bg-emerald-800 border-b-4 border-emerald-900 text-white font-extrabold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-4 h-4" aria-hidden="true" />
                        {downloadedRemoteCount > 0 ? 'Tải tiếp phần còn lại' : 'Bắt đầu tải ngay'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setShowBulkPanel(false)}
                      aria-label="Đóng bảng tải offline"
                      className="min-h-[44px] px-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-extrabold text-xs cursor-pointer"
                    >
                      Đóng
                    </button>
                  </>
                )}
              </div>
            </div>

            {bulk.active && (
              <div className="h-3 rounded-full bg-slate-100 border border-slate-200 overflow-hidden p-0.5">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#006cb7] to-emerald-500 transition-all duration-300"
                  style={{
                    width: `${Math.max(3, Math.round((bulk.completed / Math.max(1, bulk.total)) * 100))}%`,
                  }}
                />
              </div>
            )}
          </section>
        )}

        {/* Quick Resume Banner when child paused mid-build */}
        {!trimmed && resumeItem && (
          <section
            aria-label="Tiếp tục bài đang lắp"
            className="mb-7 rounded-[24px] bg-gradient-to-r from-emerald-700 to-teal-700 border-[3px] border-emerald-900/30 shadow-md p-4 sm:p-5 text-white flex flex-col sm:flex-row items-center justify-between gap-4"
          >
            <div className="flex items-center gap-4 min-w-0 w-full sm:w-auto">
              <SafeCoverImg
                src={resolveContentUrl(resumeItem.lesson.cover)}
                alt={resumeItem.lesson.title}
                offlineCourseId={resumeItem.lesson.courseId ?? resumeItem.course.id}
                offlineLessonId={resumeItem.lesson.id}
                offlineAssetRel="cover.webp"
                className="w-20 h-14 sm:w-24 sm:h-16 object-contain rounded-2xl bg-white p-1.5 border-2 border-white/60 shrink-0"
              />
              <div className="min-w-0">
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-white/20 text-xs font-extrabold mb-1">
                  Đang lắp dở · Bước {resumeItem.progress.currentIndex + 1}/{resumeItem.lesson.slideCount}
                </span>
                <h2 className="font-display text-lg sm:text-xl font-extrabold truncate">
                  {resumeItem.lesson.title}
                </h2>
                <p className="text-xs font-bold text-emerald-50 truncate">
                  {resumeItem.course.title}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto shrink-0">
              <button
                type="button"
                onClick={() => onMarkLessonCompleted(resumeItem.course, resumeItem.lesson)}
                className="brick-btn min-h-[48px] px-4 rounded-2xl bg-white/20 hover:bg-white/30 border-2 border-white/45 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white"
              >
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                Đã lắp xong
              </button>
              <button
                type="button"
                onClick={() => onSelectLesson(resumeItem.course, resumeItem.lesson)}
                className="brick-btn min-h-[48px] px-6 rounded-2xl bg-amber-300 hover:bg-amber-400 border-b-4 border-amber-600 text-amber-950 font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white"
              >
                <Play className="w-5 h-5 fill-current" aria-hidden="true" />
                Lắp tiếp ngay
              </button>
            </div>
          </section>
        )}

        {trimmed ? (
          <>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 mb-4">
              Kết quả tìm kiếm cho “{query.trim()}” ({searchResults.length})
            </h2>
            {searchResults.length === 0 ? (
              <div className="bg-white rounded-[24px] border-[3px] border-slate-200 p-10 text-center text-slate-600 font-bold">
                Chưa tìm thấy mô hình phù hợp. Con thử gõ từ khóa khác (như “khủng long”, “xe”, “robot”) nhé!
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                  {searchResults.slice(0, searchVisibleCount).map(({ course, lesson }) => {
                    const realCourseId = lesson.courseId ?? course.id;
                    const oKey = offlineKey(realCourseId, lesson.id);
                    return (
                      <LessonCard
                        key={oKey}
                        lesson={lesson}
                        courseId={course.id}
                        progress={progress[progressKey(realCourseId, lesson.id)] ?? null}
                        isDownloaded={Boolean(downloadedMap[oKey])}
                        isFavorite={Boolean(favoritesMap[oKey])}
                        downloadProgress={progressMap[oKey]}
                        downloadError={errorMap[oKey]}
                        onOpen={(l) => onSelectLesson(course, l)}
                        onDownloadOffline={downloadLesson}
                        onToggleFavorite={toggleFavorite}
                      />
                    );
                  })}
                </div>
                {searchVisibleCount < searchResults.length && (
                  <div ref={searchSentinelRef} className="h-12 flex items-center justify-center mt-4">
                    <span className="text-xs font-bold text-slate-500">
                      Đang hiển thị {searchVisibleCount}/{searchResults.length} kết quả...
                    </span>
                  </div>
                )}
              </>
            )}
          </>
        ) : filter === 'favorites' ? (
          <>
            <div className="mb-5">
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center gap-2">
                <Heart className="w-6 h-6 text-rose-500 fill-rose-500" aria-hidden="true" />
                Mô hình yêu thích ({favoriteItems.length})
              </h2>
              <p className="text-sm font-semibold text-slate-600 mt-0.5">
                Danh sách tất cả bài học bạn đã bấm thả tim, xếp theo bài mới lưu gần đây nhất.
              </p>
            </div>

            {favoriteItems.length === 0 ? (
              <div className="bg-white rounded-[24px] border-[3px] border-slate-200 p-10 text-center">
                <Heart className="w-10 h-10 text-rose-300 mx-auto mb-3" aria-hidden="true" />
                <p className="text-base font-bold text-slate-700 mb-4">
                  Chưa có bài học yêu thích nào. Hãy bấm nút trái tim trên mô hình bé thích để lưu vào đây nhé!
                </p>
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className="brick-btn min-h-[48px] px-6 rounded-2xl bg-[#006cb7] border-b-4 border-[#00467a] text-white font-extrabold text-sm cursor-pointer"
                >
                  Khám phá bài học
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                  {favoriteItems.slice(0, favoritesVisibleCount).map(({ course, lesson }) => {
                    const realCourseId = lesson.courseId ?? course.id;
                    const oKey = offlineKey(realCourseId, lesson.id);
                    return (
                      <LessonCard
                        key={oKey}
                        lesson={lesson}
                        courseId={course.id}
                        progress={progress[progressKey(realCourseId, lesson.id)] ?? null}
                        isDownloaded={Boolean(downloadedMap[oKey])}
                        isFavorite
                        downloadProgress={progressMap[oKey]}
                        downloadError={errorMap[oKey]}
                        onOpen={(l) => onSelectLesson(course, l)}
                        onDownloadOffline={downloadLesson}
                        onToggleFavorite={toggleFavorite}
                      />
                    );
                  })}
                </div>
                {favoritesVisibleCount < favoriteItems.length && (
                  <div ref={favoritesSentinelRef} className="h-12 flex items-center justify-center mt-4">
                    <span className="text-xs font-bold text-slate-500">
                      Đang hiển thị {favoritesVisibleCount}/{favoriteItems.length} mô hình yêu thích...
                    </span>
                  </div>
                )}
              </>
            )}

            <ApkDownloadSection />
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900">
                  {groupMode === 'topics'
                    ? 'Học lắp ráp theo Chủ đề'
                    : 'Xem theo Bộ giáo trình gốc'}
                </h2>
                <p className="text-sm font-semibold text-slate-600 mt-0.5">
                  {groupMode === 'topics'
                    ? 'Các bài học được xếp theo chủ đề quen thuộc, bài đặc sắc luôn sẵn offline.'
                    : `Toàn bộ ${catalog.courses.length} bộ sưu tập đã được chuyển đổi và đặt tên tiếng Việt.`}
                </p>
              </div>

              {/* View Mode Switcher: Original Courses (default) vs Topics */}
              <div
                className="inline-flex bg-white p-1 rounded-2xl border-2 border-slate-200 shadow-sm"
                role="group"
                aria-label="Cách sắp xếp bài học"
              >
                <button
                  type="button"
                  aria-pressed={groupMode === 'courses'}
                  onClick={() => setGroupMode('courses')}
                  className={`min-h-[44px] px-3.5 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer transition ${
                    groupMode === 'courses'
                      ? 'bg-[#006cb7] text-white shadow'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  <FolderKanban className="w-4 h-4" aria-hidden="true" />
                  Theo Khóa gốc ({catalog.courses.length})
                </button>
                <button
                  type="button"
                  aria-pressed={groupMode === 'topics'}
                  onClick={() => setGroupMode('topics')}
                  className={`min-h-[44px] px-3.5 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer transition ${
                    groupMode === 'topics'
                      ? 'bg-[#006cb7] text-white shadow'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  <LayoutGrid className="w-4 h-4" aria-hidden="true" />
                  Theo Chủ đề ({topicCourses.length})
                </button>
              </div>
            </div>

            {filteredGroups.length === 0 ? (
              <div className="bg-white rounded-[24px] border-[3px] border-slate-200 p-10 text-center">
                <p className="text-base font-bold text-slate-600 mb-4">
                  Chưa có mô hình nào đang lắp dở.
                </p>
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className="brick-btn min-h-[48px] px-6 rounded-2xl bg-[#006cb7] border-b-4 border-[#00467a] text-white font-extrabold text-sm cursor-pointer"
                >
                  Xem tất cả
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredGroups.map((group, idx) => (
                  <CourseCard
                    key={group.id}
                    course={group}
                    index={idx}
                    completedCount={getGroupCompleted(group)}
                    onOpen={onSelectCourse}
                  />
                ))}
              </div>
            )}

            <ApkDownloadSection />
          </>
        )}
      </main>
    </div>
  );
}
