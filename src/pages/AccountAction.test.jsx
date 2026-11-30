import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AuthPage } from './Auth.jsx';
import { ResetPassword, VerifyEmail } from './AccountAction.jsx';
import { fakeState, signInFake } from '../test/fakeApi.js';
import { requestEmailVerification } from '../services/auth.js';

const seededLearner = () => signInFake({ id: 'sam@example.com', name: 'Sam Learner', role: 'learner' });

describe('account recovery', () => {
  it('requests a reset link from the signed-out form', async () => {
    seededLearner();
    const onModeChange = vi.fn();
    render(<AuthPage mode="forgot" onModeChange={onModeChange} onAuthenticated={() => {}}/>);

    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'sam@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /Send reset link/ }));

    expect(await screen.findByText(/one-time reset link has been created/i)).toBeTruthy();
    expect(fakeState.resetEmail).toBe('sam@example.com');
    expect(onModeChange).not.toHaveBeenCalled();
  });

  it('validates and submits a one-time password reset', async () => {
    seededLearner();
    fakeState.resetEmail = 'sam@example.com';
    render(<ResetPassword token="reset-token"/>);

    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'new-secret-123' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'different-123' } });
    fireEvent.click(screen.getByRole('button', { name: /Update password/ }));
    expect(await screen.findByText('The passwords do not match.')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'new-secret-123' } });
    fireEvent.click(screen.getByRole('button', { name: /Update password/ }));
    expect(await screen.findByRole('heading', { name: 'Password updated' })).toBeTruthy();
    expect(fakeState.users.find(user => user.email === 'sam@example.com').password).toBe('new-secret-123');
  });

  it('verifies an email token once and exposes a usable error for a bad token', async () => {
    seededLearner();
    fakeState.verifyEmail = 'sam@example.com';
    const view = render(<VerifyEmail token="verify-token"/>);
    expect(await screen.findByText(/Your email is verified/)).toBeTruthy();
    expect(fakeState.users.find(user => user.email === 'sam@example.com').emailVerified).toBe(true);
    view.unmount();

    render(<VerifyEmail token="expired-token"/>);
    expect(await screen.findByText(/invalid or has expired/i)).toBeTruthy();
  });

  it('requests a verification link for the signed-in account', async () => {
    seededLearner();
    const result = await requestEmailVerification();
    expect(result.message).toMatch(/Verification link added to your notifications/);
    expect(fakeState.verifyEmail).toBe('sam@example.com');
  });
});
