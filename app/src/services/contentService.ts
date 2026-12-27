import type { Catalog, LessonManifest } from '../types/content';

const CONTENT_ROOT = './content';

export function resolveContentUrl(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, '');
  return `${CONTENT_ROOT}/${clean}`;
}

export function resolveLessonAssetUrl(courseId: string, lessonId: string, assetRel: string): string {
  const clean = assetRel.replace(/^\/+/, '');
  return `${CONTENT_ROOT}/courses/${courseId}/${lessonId}/${clean}`;
}

let cachedCatalog: Catalog | null = null;

export async function fetchCatalog(force = false): Promise<Catalog> {
  if (cachedCatalog && !force) return cachedCatalog;
  const res = await fetch(`${CONTENT_ROOT}/catalog.json`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Không tải được danh mục bài học (HTTP ${res.status}).`);
  }
  const data = (await res.json()) as Catalog;
  cachedCatalog = data;
  return data;
}

export async function fetchLessonManifest(manifestRelPath: string): Promise<LessonManifest> {
  const url = resolveContentUrl(manifestRelPath);
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Không tải được bài học (HTTP ${res.status}).`);
  }
  return (await res.json()) as LessonManifest;
}
