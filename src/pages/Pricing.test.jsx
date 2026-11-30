import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Pricing } from './Pricing.jsx';
import { fakeState, signInFake } from '../test/fakeApi.js';

const learner = () => signInFake({ id: 'learner@example.com', name: 'Sam Learner', role: 'learner' });

describe('Pricing', () => {
  it('does not pretend checkout works when Stripe is not configured', async () => {
    const user = learner();
    render(<Pricing user={user}/>);

    expect((await screen.findByRole('button', { name: 'Checkout not configured' })).disabled).toBe(true);
    expect(screen.getByText(/No payment will be taken/i)).toBeTruthy();
  });

  it('offers secure checkout once the deployment is configured', async () => {
    const user = learner();
    fakeState.billing = { configured: true, premium: false, premiumUntil: null, days: 30 };
    render(<Pricing user={user}/>);

    const checkout = await screen.findByRole('button', { name: /Continue to secure checkout/ });
    expect(checkout.disabled).toBe(false);
    expect(screen.getByText(/30 days/)).toBeTruthy();
    expect(screen.queryByText(/No payment will be taken/i)).toBeNull();
  });

  it('opens the secure checkout session returned by the server', async () => {
    const user = learner();
    fakeState.billing = { configured: true, premium: false, premiumUntil: null, days: 30 };
    const assign = vi.fn();
    render(<Pricing user={user} onCheckout={assign}/>);

    fireEvent.click(await screen.findByRole('button', { name: /Continue to secure checkout/ }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://checkout.stripe.test/session'));
  });

  it('shows active supporter status and the expiry date', async () => {
    const user = learner();
    fakeState.billing = { configured: true, premium: true, premiumUntil: '2030-01-01T00:00:00.000Z', days: 30 };
    render(<Pricing user={user}/>);

    expect(await screen.findByRole('heading', { name: 'You’re a supporter' })).toBeTruthy();
    expect(screen.getByText(/your membership is active/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add another membership period' }).disabled).toBe(false);
  });
});
