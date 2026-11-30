import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { agent, resetDatabase, setupDatabase, signedIn, teardownDatabase } from './helpers.js';
import { config } from '../src/config.js';

beforeAll(setupDatabase);
beforeEach(resetDatabase);
afterAll(teardownDatabase);

describe('optional integrations', () => {
  it('reports billing as unconfigured instead of inventing a payment', async () => {
    const { client } = await signedIn();
    const status = await client.get('/api/billing/status');
    expect(status.status).toBe(200);
    expect(status.body.premium).toBe(false);
    expect(status.body.configured).toBe(Boolean(config.billing.stripeKey && config.billing.priceId && config.billing.webhookSecret));
    if (!status.body.configured) {
      const checkout = await client.post('/api/billing/checkout').send({});
      expect(checkout.status).toBe(503);
      expect(checkout.body.error.code).toBe('BILLING_SETUP');
    }
  });

  it('rejects unsigned webhook calls before any entitlement can change', async () => {
    const response = await agent().post('/api/billing/webhook').set('Content-Type', 'application/json').send({ type: 'checkout.session.completed' });
    expect([400, 503]).toContain(response.status);
  });

  it('validates AI questions and returns a setup state without a provider key', async () => {
    const { client } = await signedIn();
    expect((await client.post('/api/ai/tutor').send({ question: 'x' })).status).toBe(400);
    if (!config.ai.apiKey) {
      const response = await client.post('/api/ai/tutor').send({ courseId: 'python-basics', lessonTitle: 'Loops', question: 'Why does this loop stop?' });
      expect(response.status).toBe(503);
      expect(response.body.error.code).toBe('AI_SETUP');
      expect(response.body.error.setup).toBe('OPENAI_API_KEY');
    }
  });
});
