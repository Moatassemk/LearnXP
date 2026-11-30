import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetDatabase, setupDatabase, teardownDatabase } from './helpers.js';
import { AiUsage } from '../src/models/AiUsage.js';
import { releaseAiQuota, reserveAiQuota } from '../src/lib/aiQuota.js';

beforeAll(setupDatabase);
beforeEach(resetDatabase);
afterAll(teardownDatabase);

const userId = () => new mongoose.Types.ObjectId();

describe('AI quota', () => {
  it('never reserves more than the daily limit across concurrent requests', async () => {
    const user = userId();
    const day = '2026-11-29';
    const reservations = await Promise.all(Array.from({ length: 12 }, () => reserveAiQuota(user, day, 3)));
    expect(reservations.filter(Boolean)).toHaveLength(3);
    expect((await AiUsage.findOne({ user, day })).count).toBe(3);
  });

  it('releases a reservation when the provider fails and allows the slot again', async () => {
    const user = userId();
    const day = '2026-11-29';
    const first = await reserveAiQuota(user, day, 1);
    expect(first).not.toBeNull();
    expect(await reserveAiQuota(user, day, 1)).toBeNull();

    await releaseAiQuota(first);
    expect((await AiUsage.findOne({ user, day })).count).toBe(0);
    expect(await reserveAiQuota(user, day, 1)).not.toBeNull();
  });
});
