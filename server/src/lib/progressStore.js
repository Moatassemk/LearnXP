// Reading and writing a learner's progress. Rewards are only ever computed here, from actions the server checked,
// so a client cannot send itself XP. Writes retry on a version clash instead of silently dropping an award.
import { Progress } from '../models/Progress.js';
import { emptyProgress, normalizeProgress, LEARNER_FIELDS } from './progressRules.js';

export const readProgress = (userId) => Progress.findOne({ user: userId });

// The learner's progress in the shape the app expects, even when nothing has been recorded yet.
export async function readOrEmpty(userId) {
  const doc = await readProgress(userId);
  return doc ? normalizeProgress(doc.data) : emptyProgress();
}

export async function updateProgress(userId, mutate) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const doc = await readProgress(userId);
    const next = mutate(doc ? normalizeProgress(doc.data) : emptyProgress());
    if (doc) {
      const updated = await Progress.findOneAndUpdate(
        { _id: doc._id, version: doc.version },
        { $set: { data: next }, $inc: { version: 1 } },
        { new: true },
      );
      if (updated) return next;
      continue;                                                     // another request won; re-read and re-apply
    }
    try {
      await Progress.create({ user: userId, data: next, version: 1 });
      return next;
    } catch {
      // The document appeared between the read and the create; the next pass updates it.
    }
  }
  const latest = await readProgress(userId);
  return latest ? normalizeProgress(latest.data) : emptyProgress();
}

// Notes, bookmarks, the achievements dot and enrolments are the learner's to edit; XP and passes are not.
export async function mergeLearnerFields(userId, incoming) {
  return updateProgress(userId, current => {
    const next = { ...current };
    for (const field of LEARNER_FIELDS) {
      if (incoming?.[field] !== undefined) next[field] = incoming[field];
    }
    return normalizeProgress(next);                   // one sanitiser for every write, not a second copy of the rules
  });
}
