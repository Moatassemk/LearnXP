import { AiUsage } from '../models/AiUsage.js';

// Reserve a slot before the provider call. The increment is atomic; if it crosses the limit we put it back,
// so two simultaneous requests cannot both observe the last free slot.
export async function reserveAiQuota(userId, day, limit) {
  try {
    await AiUsage.updateOne({ user: userId, day }, { $setOnInsert: { user: userId, day, count: 0 } }, { upsert: true });
  } catch (error) {
    if (error?.code !== 11000) throw error; // another request created the same counter; continue with the increment
  }

  let usage;
  try {
    usage = await AiUsage.findOneAndUpdate({ user: userId, day }, { $inc: { count: 1 } }, { new: true, upsert: true });
  } catch (error) {
    if (error?.code !== 11000) throw error; // an upsert race is safe to retry against the now-existing document
    usage = await AiUsage.findOneAndUpdate({ user: userId, day }, { $inc: { count: 1 } }, { new: true });
  }
  if (!usage) return null;
  if (usage.count > limit) {
    await AiUsage.updateOne({ _id: usage._id, count: { $gt: limit } }, { $inc: { count: -1 } });
    return null;
  }
  return usage;
}

// A provider failure must not consume the learner's allowance.
export async function releaseAiQuota(usage) {
  if (!usage?._id) return;
  await AiUsage.updateOne({ _id: usage._id, count: { $gt: 0 } }, { $inc: { count: -1 } });
}
