import { Course } from '../models/Course.js';

export function slugify(title) {
  const base = String(title || '')
    .toLowerCase()
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return base || 'course';
}

// Slugs must be unique per instructor (they appear in /courses/<slug>).
export async function uniqueSlug(instructorId, title, ignoreId = null) {
  const base = slugify(title);
  let candidate = base;
  for (let suffix = 2; suffix < 200; suffix += 1) {
    const clash = await Course.exists({ instructor: instructorId, slug: candidate, ...(ignoreId ? { _id: { $ne: ignoreId } } : {}) });
    if (!clash) return candidate;
    candidate = `${base}-${suffix}`;
  }
  return `${base}-${Date.now().toString(36)}`;
}
