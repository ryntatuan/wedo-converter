export type SlideKind = 'cover' | 'intro' | 'step' | 'program';

export type LessonSource = 'bundled' | 'remote';

export interface CatalogStats {
  courses: number;
  lessons: number;
  slides: number;
  totalSizeMB: number;
}

export interface LessonSummary {
  id: string;
  courseId?: string;
  title: string;
  cover: string;
  slideCount: number;
  hasProgramSlide: boolean;
  manifest: string;
  topicId?: string;
  sizeBytes?: number;
  sizeMB?: number;
  source?: LessonSource;
}

export interface CourseSummary {
  id: string;
  title: string;
  description?: string;
  cover: string;
  topicId?: string;
  lessonCount: number;
  lessons: LessonSummary[];
}

export interface Catalog {
  version: string;
  generatedAt: string;
  stats: CatalogStats;
  remoteStats?: CatalogStats;
  courses: CourseSummary[];
}

export interface SlideItem {
  index: number;
  stepNumber: number;
  kind: SlideKind;
  image: string;
  thumb: string;
  width: number;
  height: number;
  caption?: string;
}

export interface LessonManifest {
  id: string;
  courseId: string;
  title: string;
  sourceFile: string;
  splitMode: string;
  needsReview?: boolean;
  slides: SlideItem[];
}

export interface LessonProgress {
  currentIndex: number; // 0-based index in slides[]
  completed: boolean;
  stars: number;
  updatedAt: number;
}

export type ProgressMap = Record<string, LessonProgress>;
