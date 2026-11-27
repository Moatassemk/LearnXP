import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { KEYS, loadSettings, saveSettings, subscribeToStorage } from '../services/storage.js';
import { normalizeSettings } from '../state/settings.js';
import { applyTheme } from '../utils/progress.js';

const SettingsContext = createContext(null);

// Preferences for the signed-in account. Dark mode is applied here, so it follows the account everywhere.
export function SettingsProvider({ userId, children }) {
  const [settings, setSettings] = useState(() => loadSettings(userId));
  useEffect(() => { saveSettings(userId, settings); }, [userId, settings]);
  useEffect(() => { applyTheme(settings.darkMode); return () => applyTheme(false); }, [settings.darkMode]);
  useEffect(() => subscribeToStorage((key) => { if (key === KEYS.settings(userId) || key === null) setSettings(loadSettings(userId)); }), [userId]);
  const update = useCallback((patch) => setSettings(prev => normalizeSettings({ ...prev, ...patch })), []);
  const replace = useCallback((next) => setSettings(normalizeSettings(next)), []);
  const value = useMemo(() => ({ settings, update, replace }), [settings, update, replace]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const context = useContext(SettingsContext);
  if (!context) throw new Error('useSettings must be used inside <SettingsProvider>');
  return context;
}
