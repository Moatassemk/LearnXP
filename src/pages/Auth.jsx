import React, { useState } from 'react';
import { BookOpen, Zap, Eye, EyeOff, ArrowRight, Sparkles, ShieldCheck } from 'lucide-react';
import { registerAccount, requestPasswordReset, signIn } from '../services/auth.js';

export function AuthPage({ mode, notice = '', onModeChange, onAuthenticated }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState('learner');
  const [instructorCode, setInstructorCode] = useState('');
  const [error, setError] = useState('');
  const isRegister = mode === 'register';
  const isForgot = mode === 'forgot';
  const [sent, setSent] = useState('');

  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      if (isForgot) {
        const result = await requestPasswordReset(email);
        setSent(result.message || 'If that email has an account, a reset link is on its way.');
        return;
      }
      const result = isRegister ? await registerAccount({ name, email, password, confirmPassword, role, instructorCode }) : await signIn({ email, password });
      if (result.error) setError(result.error); else onAuthenticated(result.user);
    } catch {
      setError('Something went wrong. Please try again.');
    } finally { setBusy(false); }
  };

  return <main className="auth-page">
    <section className="auth-showcase">
      <button className="auth-brand" type="button" onClick={() => onModeChange('login')}><span className="brand-mark"><Zap size={18} fill="currentColor" /></span><span>Learn<span className="brand-xp">XP</span></span></button>
      <div className="auth-showcase-copy"><span className="auth-pill"><Sparkles size={13}/> LEARN A LITTLE. LEVEL UP A LOT.</span><h1>Turn your learning<br/>into <span>your next level.</span></h1><p>Build a learning habit, earn XP, and celebrate every milestone — one lesson at a time.</p>
        <div className="auth-feature"><span><BookOpen size={17}/></span><div><strong>Your learning, in one place</strong><p>Courses, lessons, and quizzes in a focused workspace.</p></div></div>
        <div className="auth-feature"><span><Zap size={17}/></span><div><strong>Progress that feels rewarding</strong><p>Earn experience points and unlock achievements.</p></div></div>
      </div>
      <div className="auth-showcase-foot"><ShieldCheck size={14}/> A simple learning space made to keep you moving.</div>
      <div className="auth-orb auth-orb-one"/><div className="auth-orb auth-orb-two"/>
    </section>
    <section className="auth-form-side"><div className="auth-form-wrap">
      <div className="auth-mobile-brand"><span className="brand-mark"><Zap size={18} fill="currentColor" /></span><span>Learn<span className="brand-xp">XP</span></span></div>
      <span className="eyebrow">{isForgot ? 'ACCOUNT RECOVERY' : isRegister ? 'START YOUR JOURNEY' : 'WELCOME BACK'}</span>
      <h2>{isForgot ? 'Reset your password' : isRegister ? 'Create your account' : 'Sign in to LearnXP'}</h2>
      <p className="auth-subtitle">{isForgot ? 'Enter your account email and we will send a one-time reset link.' : isRegister ? 'Set up your personal learning space in a minute.' : 'Pick up where you left off and keep your streak going.'}</p>
      {notice && <div className="auth-notice" role="status">{notice}</div>}
      {sent && <div className="auth-notice" role="status">{sent}</div>}
      <form onSubmit={submit} className="auth-form">
        {isRegister && <label>Full name<input autoComplete="name" maxLength={60} value={name} onChange={(e)=>setName(e.target.value)} placeholder="e.g. Alex Johnson"/></label>}
        <label>Email address<input type="email" autoComplete="email" maxLength={120} value={email} onChange={(e)=>setEmail(e.target.value)} placeholder="you@example.com"/></label>
        {!isForgot && <label>Password<span className="auth-password"><input maxLength={128} type={showPassword ? 'text':'password'} autoComplete={isRegister ? 'new-password':'current-password'} value={password} onChange={(e)=>setPassword(e.target.value)} placeholder={isRegister ? 'At least 8 characters':'Enter your password'}/><button type="button" onClick={()=>setShowPassword(!showPassword)} aria-label={showPassword?'Hide password':'Show password'}>{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></span></label>}
        {isRegister && <fieldset className="role-picker"><legend>I want to</legend><button type="button" role="radio" aria-checked={role === 'learner'} className={role === 'learner' ? 'role-on' : ''} onClick={() => setRole('learner')}><strong>Learn</strong><small>Take courses, earn XP</small></button><button type="button" role="radio" aria-checked={role === 'instructor'} className={role === 'instructor' ? 'role-on' : ''} onClick={() => setRole('instructor')}><strong>Teach</strong><small>Create and publish courses</small></button></fieldset>}
        {isRegister && role === 'instructor' && <label>Instructor access code<input autoComplete="off" maxLength={40} value={instructorCode} onChange={(e)=>setInstructorCode(e.target.value)} placeholder="Given to you by your school"/></label>}
        {isRegister && <label>Confirm password<input maxLength={128} type={showPassword?'text':'password'} autoComplete="new-password" value={confirmPassword} onChange={(e)=>setConfirmPassword(e.target.value)} placeholder="Repeat your password"/></label>}
        {error && <div className="auth-error" role="alert">{error}</div>}
        <button className="button button-primary auth-submit" type="submit" disabled={busy}>{isForgot ? 'Send reset link' : isRegister ? 'Create account':'Sign in'} <ArrowRight size={16}/></button>
      </form>
      <p className="auth-switch">{isForgot ? 'Remembered your password?' : isRegister ? 'Already have an account?':'New to LearnXP?'} <button type="button" onClick={()=>{setError('');setSent('');onModeChange(isForgot || isRegister ? 'login' : 'register')}}>{isForgot || isRegister ? 'Sign in':'Create an account'}</button></p>
      {!isRegister && !isForgot && <p className="auth-switch"><button type="button" onClick={()=>{setError('');onModeChange('forgot')}}>Forgot your password?</button></p>}
      <p className="auth-demo-note">Accounts are stored on the LearnXP server with hashed passwords. Use a password you don’t reuse elsewhere.</p>
    </div></section>
  </main>;
}
