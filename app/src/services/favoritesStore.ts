import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'wedo_builder_favorites_v1';

export type FavoritesMap = Record<string, number>;

let memoryMap: FavoritesMap | null = null;
const listeners = new Set<() => void>();

export function favoriteKey(courseId: string, lessonId: string): string {
  return `${courseId}/${lessonId}`;
}

function readMap(): FavoritesMap {
  if (memoryMap) return memoryMap;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    memoryMap = raw ? (JSON.parse(raw) as FavoritesMap) : {};
  } catch {
    memoryMap = {};
  }
  return memoryMap;
}

function writeMap(next: FavoritesMap): void {
  memoryMap = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors cleanly
  }
  for (const cb of listeners) {
    try {
      cb();
    } catch {
      // ignore subscriber errors
    }
  }
}

export function subscribeFavorites(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function getFavoritesMap(): FavoritesMap {
  return { ...readMap() };
}

export function isLessonFavorite(courseId: string, lessonId: string): boolean {
  return Boolean(readMap()[favoriteKey(courseId, lessonId)]);
}

export function toggleFavoriteLesson(courseId: string, lessonId: string): boolean {
  const map = { ...readMap() };
  const key = favoriteKey(courseId, lessonId);
  let nowFavorite = false;
  if (map[key]) {
    delete map[key];
  } else {
    map[key] = Date.now();
    nowFavorite = true;
  }
  writeMap(map);
  return nowFavorite;
}

export function useFavorites() {
  const [favoritesMap, setFavoritesMap] = useState<FavoritesMap>(() => getFavoritesMap());

  useEffect(() => {
    return subscribeFavorites(() => {
      setFavoritesMap(getFavoritesMap());
    });
  }, []);

  const isFavorite = useCallback(
    (courseId: string, lessonId: string) => Boolean(favoritesMap[favoriteKey(courseId, lessonId)]),
    [favoritesMap],
  );

  const toggleFavorite = useCallback((courseId: string, lessonId: string) => {
    return toggleFavoriteLesson(courseId, lessonId);
  }, []);

  return { favoritesMap, isFavorite, toggleFavorite };
}
