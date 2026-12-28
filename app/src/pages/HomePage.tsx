import { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Cloud,
  Download,
  FolderKanban,
  LayoutGrid,
  Pause,
  Play,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { Catalog, CourseSummary, LessonSummary, ProgressMap } from '../types/content';
import {
  countCompletedLessons,
  countTotalStars,
  getLatestInProgress,
  progressKey,
} from '../services/progressStore';
import {
  isR2Configured,
  resolveContentUrl,
  setCustomR2PublicUrl,
} from '../services/contentService';
import { offlineKey } from '../services/offlineStore';
import { useOfflineLessons } from '../hooks/useOfflineLessons';
import { buildTopicCourses } from '../services/topicCatalog';
import { CourseCard } from '../components/CourseCard';
import { LessonCard } from '../components/LessonCard';
import { SafeCoverImg } from '../components/SafeCoverImg';
import { ApkDownloadSection } from '../components/ApkDownloadSection';

interface HomePageProps {
  catalog: Catalog;
  progress: ProgressMap;
  onSelectCourse: (course: CourseSummary) => void;
  onSelectLesson: (course: CourseSummary, lesson: LessonSummary) => void;
}

type HomeFilter = 'all' | 'in-progress' | 'completed';
type GroupMode = 'topics' | 'courses';

/** Custom friendly LEGO brick mascot SVG (no emoji, scales crisply) */
function BrickMascotSvg() {
  return (
    <svg
      viewBox="0 0 64 64"
      className="w-12 h-12 sm:w-14 sm:h-14 animate-bob shrink-0"
      aria-hidden="true"
    >
      <rect x="14" y="8" width="14" height="10" rx="3" fill="#fbbf24" stroke="#92400e" strokeWidth="2.5" />
      <rect x="36" y="8" width="14" height="10" rx="3" fill="#fbbf24" stroke="#92400e" strokeWidth="2.5" />
      <rect x="8" y="16" width="48" height="38" rx="10" fill="#f59e0b" stroke="#92400e" strokeWidth="2.5" />
      <circle cx="24" cy="33" r="4.2" fill="#0f172a" />
      <circle cx="40" cy="33" r="4.2" fill="#0f172a" />
      <circle cx="25.2" cy="31.7" r="1.3" fill="#ffffff" />
      <circle cx="41.2" cy="31.7" r="1.3" fill="#ffffff" />
      <path d="M24 42 Q32 48 40 42" fill="none" stroke="#0f172a" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function HomePage({ catalog, progress, onSelectCourse, onSelectLesson }: HomePageProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<HomeFilter>('all');
  const [groupMode, setGroupMode] = useState<GroupMode>('topics');
  const [r2Input, setR2Input] = useState('');
  const [r2Ready, setR2Ready] = useState(() => isR2Configured());
  const [showBulkPanel, setShowBulkPanel] = useState(false);

  const {
    downloadedMap,
    progressMap,
    errorMap,
    bulk,
    totalDownloadedBytes,
    downloadLesson,
    startBulkDownload,
    stopBulkDownload,
    removeLesson,
    clearAllOffline,
  } = useOfflineLessons();

  const totalStars = useMemo(() => countTotalStars(progress), [progress]);
  const completedTotal = useMemo(() => countCompletedLessons(progress), [progress]);
  const topicCourses = useMemo(() => buildTopicCourses(catalog), [catalog]);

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

  const offlineCount = useMemo(
    () =>
      allLessons.filter(
        (l) => l.source !== 'remote' || Boolean(downloadedMap[offlineKey(l.courseId ?? '', l.id)]),
      ).length,
    [allLessons, downloadedMap],
  );

  const activeGroups = groupMode === 'topics' ? topicCourses : catalog.courses;

  const resumeItem = useMemo(() => {
    const latest = getLatestInProgress(progress);
    if (!latest) return null;
    const course = catalog.courses.find((c) => c.id === latest.courseId);
    const lesson = course?.lessons.find((l) => l.id === latest.lessonId);
    if (!course || !lesson) return null;
    return { course, lesson, progress: latest.progress };
  }, [catalog, progress]);

  const trimmed = query.trim().toLowerCase();

  const searchResults = useMemo(() => {
    if (!trimmed) return [];
    const hits: Array<{ course: CourseSummary; lesson: LessonSummary }> = [];
    for (const course of catalog.courses) {
      for (const lesson of course.lessons) {
        if (
          lesson.title.toLowerCase().includes(trimmed) ||
          course.title.toLowerCase().includes(trimmed)
        ) {
          hits.push({ course, lesson });
        }
      }
    }
    return hits;
  }, [catalog, trimmed]);

  const getGroupCompleted = (group: CourseSummary) =>
    group.lessons.filter((l) => progress[progressKey(l.courseId ?? group.id, l.id)]?.completed)
      .length;

  const filteredGroups = useMemo(() => {
    if (filter === 'all') return activeGroups;
    return activeGroups.filter((group) => {
      const hasInProgress = group.lessons.some((l) => {
        const p = progress[progressKey(l.courseId ?? group.id, l.id)];
        return p && !p.completed && p.currentIndex > 0;
      });
      const hasCompleted = group.lessons.some(
        (l) => progress[progressKey(l.courseId ?? group.id, l.id)]?.completed,
      );
      return filter === 'in-progress' ? hasInProgress : hasCompleted;
    });
  }, [activeGroups, filter, progress]);

  return (
    <div className="min-h-full bg-stud-pattern flex flex-col">
      {/* Playful Kids Hero Banner */}
      <header className="bg-gradient-to-br from-[#00589b] via-[#006cb7] to-[#0ea5e9] text-white shadow-lg border-b-4 border-[#00467a] pt-[env(safe-area-inset-top)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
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
            </div>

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
                className="min-h-[44px] px-4 rounded-2xl bg-amber-300 border-b-4 border-amber-500 text-amber-950 font-extrabold text-sm flex items-center gap-2 shadow"
                title="Số ngôi sao con đã thu thập"
              >
                <Star className="w-5 h-5 fill-amber-950" aria-hidden="true" />
                <span>{totalStars} sao</span>
              </div>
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
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Tìm tên mô hình hoặc chủ đề"
                placeholder="Tìm khủng long, Milo, xe đua, cần cẩu..."
                className="w-full h-12 pl-12 pr-11 rounded-2xl bg-white border-[3px] border-white/60 text-slate-900 placeholder:text-slate-400 text-sm sm:text-base font-bold shadow-sm focus:outline-none focus:ring-4 focus:ring-amber-300 transition"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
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
                    { id: 'completed', label: 'Đã có sao' },
                  ] as const
                ).map((tab) => {
                  const active = filter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setFilter(tab.id)}
                      className={`brick-btn min-h-[44px] px-4 rounded-2xl font-extrabold text-xs sm:text-sm cursor-pointer border-b-4 transition ${
                        active
                          ? 'bg-amber-300 border-amber-500 text-amber-950 shadow'
                          : 'bg-white/15 hover:bg-white/25 border-white/20 text-white'
                      }`}
                    >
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
        {r2Ready && (bulk.active || showBulkPanel || bulk.failed > 0) && (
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
                      ? `Đang xử lý: ${bulk.currentTitle}${bulk.failed > 0 ? ` · Lỗi tạm ${bulk.failed}` : ''}`
                      : bulk.failed > 0
                        ? `Hoàn tất lượt tải (${bulk.failed} bài gặp lỗi mạng — bấm Tải tiếp để thử lại).`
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
                        className="brick-btn min-h-[44px] px-4 rounded-2xl bg-emerald-500 hover:bg-emerald-600 border-b-4 border-emerald-700 text-white font-extrabold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-4 h-4" aria-hidden="true" />
                        {downloadedRemoteCount > 0 ? 'Tải tiếp phần còn lại' : 'Bắt đầu tải ngay'}
                      </button>
                    )}

                    {downloadedRemoteCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void clearAllOffline()}
                        className="brick-btn min-h-[44px] px-3.5 rounded-2xl bg-rose-50 hover:bg-rose-100 border-2 border-rose-200 border-b-4 border-b-rose-300 text-rose-700 font-extrabold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                        Xóa {downloadedRemoteCount} bài đã tải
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
            className="mb-7 rounded-[24px] bg-gradient-to-r from-emerald-500 to-teal-500 border-[3px] border-emerald-700/30 shadow-md p-4 sm:p-5 text-white flex flex-col sm:flex-row items-center justify-between gap-4"
          >
            <div className="flex items-center gap-4 min-w-0 w-full sm:w-auto">
              <SafeCoverImg
                src={resolveContentUrl(resumeItem.lesson.cover)}
                alt={resumeItem.lesson.title}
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

            <button
              type="button"
              onClick={() => onSelectLesson(resumeItem.course, resumeItem.lesson)}
              className="brick-btn w-full sm:w-auto min-h-[48px] px-6 rounded-2xl bg-amber-300 hover:bg-amber-400 border-b-4 border-amber-600 text-amber-950 font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white"
            >
              <Play className="w-5 h-5 fill-current" aria-hidden="true" />
              Lắp tiếp ngay
            </button>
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
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {searchResults.map(({ course, lesson }) => {
                  const realCourseId = lesson.courseId ?? course.id;
                  const oKey = offlineKey(realCourseId, lesson.id);
                  return (
                    <LessonCard
                      key={oKey}
                      lesson={lesson}
                      courseId={course.id}
                      progress={progress[progressKey(realCourseId, lesson.id)] ?? null}
                      isDownloaded={Boolean(downloadedMap[oKey])}
                      downloadProgress={progressMap[oKey]}
                      downloadError={errorMap[oKey]}
                      onOpen={(l) => onSelectLesson(course, l)}
                      onDownloadOffline={downloadLesson}
                      onRemoveOffline={removeLesson}
                    />
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <>
            {!r2Ready && catalog.remoteStats && catalog.remoteStats.lessons > 0 && (
              <section className="mb-6 rounded-[24px] bg-amber-50 border-[3px] border-amber-300 p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-amber-300 text-amber-950 flex items-center justify-center shrink-0">
                    <Cloud className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-extrabold text-amber-950">
                      Kết nối thư viện {catalog.remoteStats.lessons} bài trên Cloudflare R2
                    </h2>
                    <p className="text-xs font-semibold text-amber-900/90 mt-0.5">
                      {offlineCount} bài đặc sắc đã sẵn offline. Để xem & tải thêm bài từ R2, điền{' '}
                      <code className="bg-amber-200/70 px-1 rounded">VITE_R2_PUBLIC_URL</code> trong{' '}
                      <code className="bg-amber-200/70 px-1 rounded">.env</code> hoặc dán nhanh link R2 Public URL bên cạnh:
                    </p>
                  </div>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setCustomR2PublicUrl(r2Input);
                    setR2Ready(isR2Configured());
                  }}
                  className="flex items-center gap-2 w-full md:w-auto shrink-0"
                >
                  <input
                    type="url"
                    value={r2Input}
                    onChange={(e) => setR2Input(e.target.value)}
                    placeholder="https://pub-xxxx.r2.dev"
                    aria-label="Cloudflare R2 Public URL"
                    className="h-11 px-3.5 rounded-xl bg-white border-2 border-amber-300 text-sm font-bold text-slate-900 w-full md:w-64 focus:outline-none focus:ring-4 focus:ring-amber-300"
                  />
                  <button
                    type="submit"
                    className="brick-btn h-11 px-4 rounded-xl bg-amber-400 hover:bg-amber-500 border-b-4 border-amber-600 text-amber-950 font-extrabold text-xs sm:text-sm cursor-pointer shrink-0"
                  >
                    Kết nối
                  </button>
                </form>
              </section>
            )}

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

              {/* View Mode Switcher: Topics vs Original Courses */}
              <div
                className="inline-flex bg-white p-1 rounded-2xl border-2 border-slate-200 shadow-sm"
                role="group"
                aria-label="Cách sắp xếp bài học"
              >
                <button
                  type="button"
                  aria-pressed={groupMode === 'topics'}
                  onClick={() => setGroupMode('topics')}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer transition ${
                    groupMode === 'topics'
                      ? 'bg-[#006cb7] text-white shadow'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LayoutGrid className="w-4 h-4" aria-hidden="true" />
                  Theo Chủ đề ({topicCourses.length})
                </button>
                <button
                  type="button"
                  aria-pressed={groupMode === 'courses'}
                  onClick={() => setGroupMode('courses')}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer transition ${
                    groupMode === 'courses'
                      ? 'bg-[#006cb7] text-white shadow'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FolderKanban className="w-4 h-4" aria-hidden="true" />
                  Theo Khóa gốc ({catalog.courses.length})
                </button>
              </div>
            </div>

            {filteredGroups.length === 0 ? (
              <div className="bg-white rounded-[24px] border-[3px] border-slate-200 p-10 text-center">
                <p className="text-base font-bold text-slate-600 mb-4">
                  {filter === 'in-progress'
                    ? 'Chưa có mô hình nào đang lắp dở.'
                    : 'Con chưa hoàn thành mô hình nào — hãy chọn một chủ đề và bắt đầu nhé!'}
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
