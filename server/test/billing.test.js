import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetDatabase, setupDatabase, signedIn, teardownDatabase } from './helpers.js';
import { User } from '../src/models/User.js';
import { config } from '../src/config.js';

beforeAll(setupDatabase);
beforeEach(resetDatabase);
afterAll(teardownDatabase);

describe('billing portal', () => {
  it('explains that payments are not configured', async () => {
    const { client } = await signedIn('learner');
    const status = await client.get('/api/billing/status');
    expect(status.body).toMatchObject({ configured: false, canManage: false });

    const portal = await client.post('/api/billing/portal');
    expect(portal.status).toBe(503);
    expect(portal.body.error.code).toBe('BILLING_SETUP');
  });

  it('refuses an account without a payment record', async () => {
    const key = config.billing.stripeKey;
    config.billing.stripeKey = 'sk_test_dummy';
    try {
      const { client } = await signedIn('learner');
      const portal = await client.post('/api/billing/portal');
      expect(portal.status).toBe(400);
      expect(portal.body.error.code).toBe('NO_CUSTOMER');
    } finally { config.billing.stripeKey = key; }
  });

  it('returns the Stripe portal URL for a supporter with a customer id', async () => {
    const key = config.billing.stripeKey;
    config.billing.stripeKey = 'sk_test_dummy';
    const originalFetch = globalThis.fetch;
    let requested;
    globalThis.fetch = async (url, options) => {
      requested = { url, body: String(options?.body) };
      return { ok: true, json: async () => ({ url: 'https://billing.stripe.test/session' }) };
    };
    try {
      const { client, user } = await signedIn('learner');
      await User.updateOne({ email: user.email }, { stripeCustomerId: 'cus_123' });

      const status = await client.get('/api/billing/status');
      expect(status.body.canManage).toBe(true);

      const portal = await client.post('/api/billing/portal');
      expect(portal.status).toBe(200);
      expect(portal.body.url).toBe('https://billing.stripe.test/session');
      expect(requested.url).toContain('/v1/billing_portal/sessions');
      expect(requested.body).toContain('customer=cus_123');
    } finally {
      globalThis.fetch = originalFetch;
      config.billing.stripeKey = key;
    }
  });
});
