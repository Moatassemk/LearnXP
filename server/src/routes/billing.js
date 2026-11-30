import crypto from 'node:crypto';
import { Router } from 'express';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { User } from '../models/User.js';
import { BillingEvent } from '../models/BillingEvent.js';
import { HttpError } from '../lib/errors.js';

const router = Router();
const configured = () => Boolean(config.billing.stripeKey && config.billing.priceId && config.billing.webhookSecret);
const origin = () => String(process.env.APP_ORIGIN || process.env.CLIENT_ORIGIN?.split(',')[0] || 'http://localhost:5173').replace(/\/$/, '');

export async function billingWebhook(req, res) {
  if (!config.billing.webhookSecret) return res.status(503).json({ error: { code: 'BILLING_SETUP', message: 'Stripe webhooks are not configured.' } });
  const signature = String(req.get('stripe-signature') || '');
  const parts = Object.fromEntries(signature.split(',').map(part => part.split('=')).filter(pair => pair.length === 2));
  const timestamp = Number(parts.t);
  if (!timestamp || Math.abs(Date.now() / 1000 - timestamp) > 300) return res.status(400).json({ error: { code: 'BAD_SIGNATURE', message: 'Stripe signature expired.' } });
  const expected = crypto.createHmac('sha256', config.billing.webhookSecret).update(`${parts.t}.${req.body.toString()}`).digest('hex');
  const received = String(parts.v1 || '');
  if (received.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received))) {
    return res.status(400).json({ error: { code: 'BAD_SIGNATURE', message: 'Stripe signature did not match.' } });
  }

  let event;
  try { event = JSON.parse(req.body.toString()); } catch { return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'Stripe event was not valid JSON.' } }); }
  const eventId = event.id || crypto.createHash('sha256').update(req.body.toString()).digest('hex');
  let claim;
  try {
    claim = await BillingEvent.updateOne({ eventId }, { $setOnInsert: { eventId, type: event.type || '' } }, { upsert: true });
  } catch (error) {
    if (error?.code === 11000) return res.json({ received: true, duplicate: true });
    throw error;
  }
  if (claim.upsertedCount === 0) return res.json({ received: true, duplicate: true });
  try {
    if (event.type === 'checkout.session.completed' && event.data?.object?.payment_status === 'paid') {
      const session = event.data.object;
      const userId = session.metadata?.userId || session.client_reference_id;
      if (userId) {
        const user = await User.findById(userId);
        if (user) {
          const base = user.premiumUntil && user.premiumUntil > new Date() ? user.premiumUntil.getTime() : Date.now();
          user.premiumUntil = new Date(base + config.billing.premiumDays * 24 * 60 * 60 * 1000);
          if (session.customer) user.stripeCustomerId = String(session.customer);
          await user.save();
        }
      }
    }
  } catch (error) {
    // Let Stripe retry a transient failure instead of permanently dropping the event.
    await BillingEvent.deleteOne({ eventId });
    throw error;
  }
  res.json({ received: true });
}

router.get('/billing/status', requireAuth, (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({
    configured: configured(),
    premium: Boolean(req.user.premiumUntil && req.user.premiumUntil > new Date()),
    premiumUntil: req.user.premiumUntil,
    canManage: Boolean(req.user.stripeCustomerId && config.billing.stripeKey),
    priceLabel: 'Supporter membership',
    days: config.billing.premiumDays,
  });
});

// Stripe's customer portal lets a supporter update the card or see receipts without LearnXP handling either.
router.post('/billing/portal', requireAuth, async (req, res) => {
  if (!config.billing.stripeKey) throw new HttpError(503, 'BILLING_SETUP', 'Payments are not configured yet.', { setup: 'STRIPE_SECRET_KEY' });
  if (!req.user.stripeCustomerId) throw new HttpError(400, 'NO_CUSTOMER', 'There is no payment record for this account yet. Complete a checkout first.');
  const form = new URLSearchParams();
  form.set('customer', req.user.stripeCustomerId);
  form.set('return_url', `${origin()}/#/premium`);
  const response = await fetch('https://api.stripe.com/v1/billing_portal/sessions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.billing.stripeKey}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.url) throw new HttpError(502, 'BILLING_ERROR', payload?.error?.message || 'The subscription portal could not be opened.');
  res.json({ url: payload.url });
});

router.post('/billing/checkout', requireAuth, async (req, res) => {
  if (!configured()) throw new HttpError(503, 'BILLING_SETUP', 'Payments are not configured yet. Ask the site owner to set STRIPE_SECRET_KEY, STRIPE_PRICE_ID and STRIPE_WEBHOOK_SECRET.', { setup: 'STRIPE_SECRET_KEY, STRIPE_PRICE_ID, STRIPE_WEBHOOK_SECRET' });
  const form = new URLSearchParams();
  form.set('mode', 'payment');
  form.set('success_url', `${origin()}/#/pricing?checkout=success`);
  form.set('cancel_url', `${origin()}/#/pricing?checkout=cancelled`);
  form.set('customer_email', req.user.email);
  form.set('client_reference_id', String(req.user._id));
  form.set('metadata[userId]', String(req.user._id));
  form.set('line_items[0][price]', config.billing.priceId);
  form.set('line_items[0][quantity]', '1');
  const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.billing.stripeKey}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.url) throw new HttpError(502, 'BILLING_ERROR', payload?.error?.message || 'Checkout could not be opened. Please try again.');
  res.json({ url: payload.url });
});

export default router;
