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
  // Reading preferences are body-level attributes, so every page picks them up without prop drilling.
  useEffect(() => {
    const root = document.documentElement;
    const set = (name, value, on) => { if (on) root.setAttribute(name, value); else root.removeAttribute(name); };
    set('data-font', settings.fontScale, settings.fontScale !== 'standard');
    set('data-contrast', 'high', settings.highContrast);
    set('data-dyslexia', 'true', settings.dyslexiaFont);
    set('data-motion', 'reduce', settings.reduceMotion);
    return () => { ['data-font', 'data-contrast', 'data-dyslexia', 'data-motion'].forEach(name => root.removeAttribute(name)); };
  }, [settings.fontScale, settings.highContrast, settings.dyslexiaFont, settings.reduceMotion]);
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
