import React, { useRef, useState } from 'react';
import { BellRing, Trophy, CalendarDays, RotateCcw, ShieldCheck, Timer, Moon, Download, Upload, GraduationCap } from 'lucide-react';
import { PageHeading } from '../components/Common.jsx';
import { parseImport } from '../utils/progress.js';
import { useSettings } from '../hooks/useSettings.jsx';

export function SettingsPage({ role = 'learner', onResetProgress, onImportProgress, getExportData }) {
  const fileInput = useRef(null);
  const [message, setMessage] = useState('');
  const { settings: preferences, update } = useSettings();
  const toggle = (key) => update({ [key]: !preferences[key] });
  const rows = [
    { key: 'dailyReminder', title: 'Daily learning reminder', description: 'Enable a local preference for daily learning reminders.', icon: BellRing },
    { key: 'achievementNotifications', title: 'Achievement notifications', description: 'Choose whether LearnXP should highlight newly unlocked achievements.', icon: Trophy },
    { key: 'weeklySummary', title: 'Weekly progress summary', description: 'Keep the weekly progress summary preference enabled or disabled.', icon: CalendarDays },
    { key: 'quizTimer', title: 'Quiz timer', description: 'Give yourself 30 seconds per question in quizzes.', icon: Timer },
    { key: 'darkMode', title: 'Dark mode', description: 'Switch LearnXP to a darker colour scheme. The default look stays the same when this is off.', icon: Moon },
  ];

  const handleReset = () => {
    if (window.confirm('Reset your LearnXP progress? Your XP, completed lessons, quizzes, and courses will be cleared.')) {
      onResetProgress?.();
    }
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
    </section>
    <section className="panel settings-panel settings-data-panel" aria-labelledby="data-title">
      <div className="settings-data-icon"><ShieldCheck size={19} /></div>
      <div className="settings-data-copy"><h2 id="data-title">Your learning data</h2><p>Your account, courses and progress are stored in the LearnXP database. A local copy of your progress keeps the app responsive and works offline; it syncs back to your account.</p></div>
      <button type="button" className="button button-secondary reset-button" onClick={handleReset}><RotateCcw size={15} /> Reset progress</button>
    </section>
    <section className="panel settings-panel settings-data-panel" aria-labelledby="role-title">
      <div className="settings-data-icon"><GraduationCap size={19} /></div>
      <div className="settings-data-copy"><h2 id="role-title">Account type: {role === 'instructor' ? 'Instructor' : 'Learner'}</h2><p>{role === 'instructor' ? 'You can create and publish courses from the Teach page, and also learn from other courses.' : 'You can take courses, earn XP and certificates. Teacher accounts are created at sign-up with an instructor access code.'} The account type is fixed when the account is created.</p></div>
    </section>
    <section className="panel settings-panel settings-data-panel" aria-labelledby="backup-title">
      <div className="settings-data-icon"><Download size={19} /></div>
      <div className="settings-data-copy"><h2 id="backup-title">Back up your notes and preferences</h2><p>Export your notes, bookmarks and preferences to a file, or import a backup into this account. XP, quiz passes and course completions always come from your account, so importing cannot change them.</p>{message && <p role="status"><strong>{message}</strong></p>}</div>
      <div className="backup-actions"><button type="button" className="button button-secondary" onClick={handleExport}><Download size={15} /> Export</button><button type="button" className="button button-secondary" onClick={() => fileInput.current?.click()}><Upload size={15} /> Import</button><input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={handleImport} /></div>
    </section>
  </>;
}
