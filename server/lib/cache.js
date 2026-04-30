// AI cache using db.js
import { db } from './db.js';

function makeCacheKey(type, repo, filePath) {
  const raw = `${type}:${repo || ''}:${filePath || ''}`;
  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    hash = ((hash << 5) - hash + raw.charCodeAt(i)) | 0;
  }
  return `${type}_${Math.abs(hash).toString(36)}`;
}

export function getCache(type, repo, filePath) {
  try {
    const key = makeCacheKey(type, repo, filePath);
    return db.getAICache(key);
  } catch {
    return null;
  }
}

export function setCache(type, repo, filePath, result, ttlMs = 7 * 24 * 3600 * 1000) {
  try {
    const key = makeCacheKey(type, repo, filePath);
    const ttlDays = ttlMs > 0 ? ttlMs / (24 * 3600 * 1000) : 0;
    db.setAICache(key, type, repo, filePath, result, ttlDays);
  } catch (e) {
    console.error('Cache write failed:', e.message);
  }
}
