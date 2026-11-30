import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { resetPassword, verifyEmail } from '../services/auth.js';

const Shell = ({ title, subtitle, children }) => <main className="auth-page account-action-page">
  <section className="auth-form-side"><div className="auth-form-wrap">
    <span className="eyebrow">LEARNXP ACCOUNT</span><h2>{title}</h2><p className="auth-subtitle">{subtitle}</p>{children}
  </div></section>
</main>;

export function ResetPassword({ token }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (password.length < 8) { setError('Use a password with at least 8 characters.'); return; }
    if (password !== confirm) { setError('The passwords do not match.'); return; }
    setBusy(true);
    try { await resetPassword(token, password); setDone(true); }
    catch (failure) { setError(failure?.message || 'That reset link could not be used.'); }
    finally { setBusy(false); }
  };

  if (done) return <Shell title="Password updated" subtitle="Your old sessions have been signed out."><div className="account-action-success"><CheckCircle2 size={24}/><p>Sign in with your new password.</p><button className="button button-primary" onClick={() => { window.location.hash = ''; }}>Go to sign in <ArrowRight size={15}/></button></div></Shell>;
  return <Shell title="Choose a new password" subtitle="This link works once and expires after 30 minutes.">
    <form className="auth-form" onSubmit={submit}>
      <label>New password<input type="password" autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} maxLength={128} placeholder="At least 8 characters" required/></label>
      <label>Confirm password<input type="password" autoComplete="new-password" value={confirm} onChange={event => setConfirm(event.target.value)} maxLength={128} placeholder="Repeat your new password" required/></label>
      {error && <div className="auth-error" role="alert">{error}</div>}
      <button className="button button-primary auth-submit" type="submit" disabled={busy}>{busy ? 'Updating…' : 'Update password'} <ShieldCheck size={15}/></button>
    </form>
  </Shell>;
}

export function VerifyEmail({ token }) {
  const [state, setState] = useState({ loading: true, error: '', done: false });
  const attempted = useRef(false);
  useEffect(() => {
    if (attempted.current) return undefined;
    attempted.current = true;
    let active = true;
    verifyEmail(token)
      .then(() => { if (active) setState({ loading: false, error: '', done: true }); })
      .catch(failure => { if (active) setState({ loading: false, error: failure?.message || 'That verification link could not be used.', done: false }); });
    return () => { active = false; };
  }, [token]);
  return <Shell title="Email verification" subtitle="Confirm the email attached to your LearnXP account.">
    {state.loading && <p className="review-empty">Checking your link…</p>}
    {state.done && <div className="account-action-success"><CheckCircle2 size={24}/><p>Your email is verified. Account recovery is ready.</p><button className="button button-primary" onClick={() => { window.location.hash = ''; }}>Go to LearnXP <ArrowRight size={15}/></button></div>}
    {state.error && <div className="auth-error" role="alert">{state.error}<button className="text-button" type="button" onClick={() => { window.location.hash = ''; }}>Back to sign in</button></div>}
  </Shell>;
}
