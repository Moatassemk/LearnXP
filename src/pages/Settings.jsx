import React, { useRef, useState } from 'react';
import { BellRing, Trophy, CalendarDays, RotateCcw, ShieldCheck, Moon, Download, Upload, GraduationCap, Timer, KeyRound, Trash2, Target, Type, Contrast, Wind, BookOpen } from 'lucide-react';
import { PageHeading } from '../components/Common.jsx';
import { parseImport } from '../utils/progress.js';
import { useSettings } from '../hooks/useSettings.jsx';
import { requestEmailVerification } from '../services/auth.js';

export function SettingsPage({ role = 'learner', emailVerified = false, extraTimePercent = 0, weeklyGoalLessons = 0, weeklyGoalXp = 0, onExtraTimeChange, onGoalChange, onResetProgress, onImportProgress, getExportData, onChangePassword, onDeleteAccount }) {
  const fileInput = useRef(null);
  const [message, setMessage] = useState('');
  const [extraBusy, setExtraBusy] = useState(false);
  const [extraError, setExtraError] = useState('');
  const [goalBusy, setGoalBusy] = useState(false);
  const [goalError, setGoalError] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [securityBusy, setSecurityBusy] = useState(false);
  const [securityError, setSecurityError] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [verifyMessage, setVerifyMessage] = useState('');
  const { settings: preferences, update } = useSettings();
  const toggle = (key) => update({ [key]: !preferences[key] });
  const changeExtraTime = async (value) => {
    if (extraBusy) return;
    setExtraBusy(true); setExtraError('');
    try { await onExtraTimeChange?.(Number(value)); }
    catch { setExtraError('Extra quiz time could not be saved. Please try again.'); }
    finally { setExtraBusy(false); }
  };
  const changeGoal = async (patch) => {
    if (goalBusy) return;
    setGoalBusy(true); setGoalError('');
    try { await onGoalChange?.(patch); }
    catch { setGoalError('Your weekly goal could not be saved. Please try again.'); }
    finally { setGoalBusy(false); }
  };
  const rows = [
    { key: 'dailyReminder', title: 'Daily learning reminder', description: 'Enable a local preference for daily learning reminders.', icon: BellRing },
    { key: 'achievementNotifications', title: 'Achievement notifications', description: 'Choose whether LearnXP should highlight newly unlocked achievements.', icon: Trophy },
    { key: 'weeklySummary', title: 'Weekly progress summary', description: 'Keep the weekly progress summary preference enabled or disabled.', icon: CalendarDays },
    { key: 'darkMode', title: 'Dark mode', description: 'Switch LearnXP to a darker colour scheme. The default look stays the same when this is off.', icon: Moon },
  ];

  const handleReset = async () => {
    if (!window.confirm('Reset your LearnXP progress? Your XP, completed lessons, quizzes, and courses will be cleared.')) return;
    try { await onResetProgress?.(); } catch { /* the shell reports a failed reset and keeps this page open */ }
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(getExportData(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = `learnxp-progress-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
    setMessage('Progress exported.');
  };
  const handleImport = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 2_000_000) { setMessage('This file is too large to be a LearnXP export.'); return; }
    const result = parseImport(await file.text());
    if (result.error) { setMessage(result.error); return; }
    if (!window.confirm('Merge this backup into your account? Notes, bookmarks and your course list are copied in. XP, quiz passes and course completions are kept from your account.')) return;
    onImportProgress(result.progress, result.settings);
  };

  const submitPassword = async (event) => {
    event.preventDefault();
    setSecurityError('');
    if (newPassword.length < 8) { setSecurityError('Use a password with at least 8 characters.'); return; }
    if (newPassword !== confirmPassword) { setSecurityError('The new passwords do not match.'); return; }
    setSecurityBusy(true);
    try { await onChangePassword?.(currentPassword, newPassword); }
    catch (failure) { setSecurityError(failure?.message || 'Could not change your password.'); }
    finally { setSecurityBusy(false); }
  };

  const submitDelete = async (event) => {
    event.preventDefault();
    setDeleteError('');
    if (!window.confirm('Delete your account permanently? Your progress, enrollments and instructor courses will be removed. This cannot be undone.')) return;
    setDeleteBusy(true);
    try { await onDeleteAccount?.(deletePassword); }
    catch (failure) { setDeleteError(failure?.message || 'Could not delete your account.'); }
    finally { setDeleteBusy(false); }
  };

  return <>
    <PageHeading eyebrow="PREFERENCES" title="Settings" subtitle="Manage your learning preferences and progress." />
    <section className="panel settings-panel" aria-labelledby="preferences-title">
      <h2 id="preferences-title">Preferences</h2>
      {rows.map(({ key, title, description, icon: Icon }) => (
        <div className="settings-row" key={key}>
          <div className="settings-row-icon"><Icon size={17} /></div>
          <div className="settings-row-copy"><strong>{title}</strong><p>{description}</p></div>
          <button type="button" role="switch" aria-checked={preferences[key]} aria-label={title}
            className={`toggle-button ${preferences[key] ? 'toggle-button-on' : ''}`} onClick={() => toggle(key)}>
            <span />
          </button>
        </div>
      ))}
      <div className="settings-row">
        <div className="settings-row-icon"><Timer size={17} /></div>
        <div className="settings-row-copy"><strong>Extra quiz time</strong><p>Extra time on timed attempts, saved to your account and applied by the server.</p></div>
        <select aria-label="Extra quiz time" value={extraTimePercent} disabled={extraBusy} onChange={event => changeExtraTime(event.target.value)}>
          {[0, 25, 50, 100].map(value => <option key={value} value={value}>{value ? `+${value}%` : 'Standard'}</option>)}
        </select>
      </div>
      {extraError && <p role="alert"><strong>{extraError}</strong></p>}
      <div className="settings-row">
        <div className="settings-row-icon"><Target size={17} /></div>
        <div className="settings-row-copy"><strong>Weekly lesson goal</strong><p>How many lessons you aim to finish each week.</p></div>
        <select aria-label="Weekly lesson goal" value={weeklyGoalLessons} disabled={goalBusy} onChange={event => changeGoal({ weeklyGoalLessons: Number(event.target.value) })}>
          {[0, 1, 2, 3, 5, 7].map(value => <option key={value} value={value}>{value ? `${value} a week` : 'No goal'}</option>)}
        </select>
      </div>
      <div className="settings-row">
        <div className="settings-row-icon"><Target size={17} /></div>
        <div className="settings-row-copy"><strong>Weekly XP goal</strong><p>A weekly XP target, shown next to your streak.</p></div>
        <select aria-label="Weekly XP goal" value={weeklyGoalXp} disabled={goalBusy} onChange={event => changeGoal({ weeklyGoalXp: Number(event.target.value) })}>
          {[0, 100, 300, 500, 1000].map(value => <option key={value} value={value}>{value ? `${value.toLocaleString()} XP` : 'No goal'}</option>)}
        </select>
      </div>
      {goalError && <p role="alert"><strong>{goalError}</strong></p>}
    </section>
    <section className="panel settings-panel" aria-labelledby="accessibility-title">
      <h2 id="accessibility-title">Reading &amp; accessibility</h2>
      <div className="settings-row">
        <div className="settings-row-icon"><Type size={17} /></div>
        <div className="settings-row-copy"><strong>Text size</strong><p>Make every page easier to read on this device.</p></div>
        <select aria-label="Text size" value={preferences.fontScale} onChange={event => update({ fontScale: event.target.value })}>
          <option value="standard">Standard</option><option value="large">Large</option><option value="xlarge">Extra large</option>
        </select>
      </div>
      <div className="settings-row">
        <div className="settings-row-icon"><Contrast size={17} /></div>
        <div className="settings-row-copy"><strong>High contrast</strong><p>Stronger borders and darker text for low-vision use.</p></div>
        <button type="button" role="switch" aria-checked={preferences.highContrast} aria-label="High contrast" className={`toggle-button ${preferences.highContrast ? 'toggle-button-on' : ''}`} onClick={() => toggle('highContrast')}><span /></button>
      </div>
      <div className="settings-row">
        <div className="settings-row-icon"><BookOpen size={17} /></div>
        <div className="settings-row-copy"><strong>Dyslexia-friendly font</strong><p>Use a rounder, more widely spaced typeface.</p></div>
        <button type="button" role="switch" aria-checked={preferences.dyslexiaFont} aria-label="Dyslexia-friendly font" className={`toggle-button ${preferences.dyslexiaFont ? 'toggle-button-on' : ''}`} onClick={() => toggle('dyslexiaFont')}><span /></button>
      </div>
      <div className="settings-row">
        <div className="settings-row-icon"><Wind size={17} /></div>
        <div className="settings-row-copy"><strong>Reduce motion</strong><p>Turn off animations and transitions across the app.</p></div>
        <button type="button" role="switch" aria-checked={preferences.reduceMotion} aria-label="Reduce motion" className={`toggle-button ${preferences.reduceMotion ? 'toggle-button-on' : ''}`} onClick={() => toggle('reduceMotion')}><span /></button>
      </div>
    </section>
    <section className="panel settings-panel settings-data-panel" aria-labelledby="data-title">
      <div className="settings-data-icon"><ShieldCheck size={19} /></div>
      <div className="settings-data-copy"><h2 id="data-title">Your learning data</h2><p>Your account, courses and progress are stored in the LearnXP database. A local copy of your progress keeps the app responsive and works offline; it syncs back to your account.</p></div>
      <button type="button" className="button button-secondary reset-button" onClick={handleReset}><RotateCcw size={15} /> Reset progress</button>
    </section>
    <section className="panel settings-panel settings-data-panel" aria-labelledby="role-title">
      <div className="settings-data-icon"><GraduationCap size={19} /></div>
      <div className="settings-data-copy"><h2 id="role-title">Account type: {role === 'admin' ? 'Moderator' : role === 'instructor' ? 'Instructor' : 'Learner'}</h2><p>{role === 'admin' ? 'You can review platform reports and manage account access. Moderation controls are in Reports.' : role === 'instructor' ? 'You can create and publish courses from the Teach page, and also learn from other courses.' : 'You can take courses, earn XP and certificates. Teacher accounts are created at sign-up with an instructor access code.'} The account type is fixed when the account is created.</p></div>
    </section>
    <section className="panel settings-panel settings-data-panel settings-security" aria-labelledby="security-title">
      <div className="settings-data-icon"><KeyRound size={19} /></div>
              <div className="settings-data-copy"><h2 id="security-title">Password &amp; recovery</h2><p>Changing your password signs out every device. Your email is {emailVerified ? 'verified' : 'not verified yet'}; verification makes account recovery possible.</p>{verifyMessage && <p role="status"><strong>{verifyMessage}</strong></p>}
          {!emailVerified && <button type="button" className="text-button" onClick={async () => { try { const result = await requestEmailVerification(); setVerifyMessage(result.message || 'Verification link sent.'); } catch { setVerifyMessage('Verification could not be sent.'); } }}>Send email verification link</button>}
        <form className="settings-security-form" onSubmit={submitPassword}>
          <input type="password" autoComplete="current-password" aria-label="Current password" placeholder="Current password" value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} required/>
          <input type="password" autoComplete="new-password" aria-label="New password" placeholder="New password (8+ characters)" value={newPassword} onChange={event => setNewPassword(event.target.value)} required/>
          <input type="password" autoComplete="new-password" aria-label="Confirm new password" placeholder="Repeat new password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} required/>
          <button className="button button-secondary" type="submit" disabled={securityBusy}>{securityBusy ? 'Saving…' : 'Change password'}</button>
        </form>
        {securityError && <p role="alert" className="settings-error">{securityError}</p>}
      </div>
    </section>
    <section className="panel settings-panel settings-data-panel settings-danger" aria-labelledby="delete-title">
      <div className="settings-data-icon"><Trash2 size={19} /></div>
      <div className="settings-data-copy"><h2 id="delete-title">Delete account</h2><p>This permanently removes your account, progress, notifications, enrollments and any courses you teach.</p>
        <form className="settings-security-form" onSubmit={submitDelete}>
          <input type="password" autoComplete="current-password" aria-label="Password to delete account" placeholder="Confirm your password" value={deletePassword} onChange={event => setDeletePassword(event.target.value)} required/>
          <button className="button button-secondary danger-button" type="submit" disabled={deleteBusy}>{deleteBusy ? 'Deleting…' : 'Delete my account'}</button>
        </form>
        {deleteError && <p role="alert" className="settings-error">{deleteError}</p>}
      </div>
    </section>
    <section className="panel settings-panel settings-data-panel" aria-labelledby="backup-title">
      <div className="settings-data-icon"><Download size={19} /></div>
      <div className="settings-data-copy"><h2 id="backup-title">Back up your notes and preferences</h2><p>Export your notes, bookmarks and preferences to a file, or import a backup into this account. XP, quiz passes and course completions always come from your account, so importing cannot change them.</p>{message && <p role="status"><strong>{message}</strong></p>}</div>
      <div className="backup-actions"><button type="button" className="button button-secondary" onClick={handleExport}><Download size={15} /> Export</button><button type="button" className="button button-secondary" onClick={() => fileInput.current?.click()}><Upload size={15} /> Import</button><input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={handleImport} /></div>
    </section>
  </>;
}
