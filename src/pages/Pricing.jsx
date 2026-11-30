import React, { useEffect, useState } from 'react';
import { Check, HeartHandshake, Sparkles } from 'lucide-react';
import { PageHeading } from '../components/Common.jsx';
import { getBillingStatus, openBillingPortal, startCheckout } from '../services/billing.js';

const perks = ['Unlimited lesson practice and review', 'A larger daily AI tutor allowance', 'Support free, ad-free learning for everyone'];

export function Pricing({ user, onCheckout }) {
  const [status, setStatus] = useState({ loading: true, configured: false, premium: false, premiumUntil: null, days: 30 });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [portalBusy, setPortalBusy] = useState(false);

  useEffect(() => {
    let active = true;
    getBillingStatus().then(data => { if (active) setStatus({ ...data, loading: false }); })
      .catch(failure => { if (active) { setStatus(previous => ({ ...previous, loading: false })); setError(failure?.message || ''); } });
    return () => { active = false; };
  }, []);

  const checkout = async () => {
    setBusy(true); setError('');
    try { const url = await startCheckout(); (onCheckout || (next => window.location.assign(next)))(url); }
    catch (failure) { setError(failure?.code === 'BILLING_SETUP' ? 'Payments are not configured yet. The site owner needs to add Stripe keys.' : failure?.message || 'Checkout could not be opened.'); }
    finally { setBusy(false); }
  };

  const manage = async () => {
    setPortalBusy(true); setError('');
    try { window.location.assign(await openBillingPortal()); }
    catch (failure) { setError(failure?.message || 'The subscription portal could not be opened.'); }
    finally { setPortalBusy(false); }
  };

  return <div className="pricing-page">
    <PageHeading eyebrow="SUPPORT LEARNING" title="LearnXP Premium" subtitle="A small, optional membership that keeps the core courses free." />
    <section className="pricing-card panel">
      <div className="pricing-badge"><Sparkles size={16}/> SUPPORTER</div>
      <h2>{status.premium ? 'You’re a supporter' : `Support LearnXP for ${status.days} days`}</h2>
      <p className="pricing-lead">{status.premium ? `Your membership is active${status.premiumUntil ? ` until ${new Date(status.premiumUntil).toLocaleDateString()}` : ''}. Thank you for keeping LearnXP free.` : 'One straightforward payment. No surprise renewal. Every course stays free either way.'}</p>
      <ul className="pricing-perks">{perks.map(perk => <li key={perk}><Check size={16}/>{perk}</li>)}</ul>
      {error && <div className="auth-error" role="alert">{error}</div>}
      {!status.loading && !status.premium && <button type="button" className="button button-primary pricing-button" disabled={busy || !status.configured} onClick={checkout}>{busy ? 'Opening checkout…' : !status.configured ? 'Checkout not configured' : <><HeartHandshake size={16}/> Continue to secure checkout</>}</button>}
      {status.premium && <div className="pricing-actions">
        <button type="button" className="button button-secondary" onClick={checkout} disabled={busy || !status.configured}>{busy ? 'Opening checkout…' : 'Add another membership period'}</button>
        {status.canManage && <button type="button" className="button button-secondary" onClick={manage} disabled={portalBusy}>{portalBusy ? 'Opening portal…' : 'Manage subscription'}</button>}
      </div>}
      {!status.loading && !status.configured && <small className="pricing-setup">Checkout is not configured on this deployment yet. No payment will be taken.</small>}
      <small className="pricing-footnote">Signed in as {user?.email}. Payments are processed by Stripe; LearnXP never sees your card details.</small>
    </section>
  </div>;
}
