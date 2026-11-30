import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsPage } from './Settings.jsx';
import { SettingsProvider } from '../hooks/useSettings.jsx';

describe('quiz accommodations', () => {
  beforeEach(() => { localStorage.clear(); });

  it('saves the selected extra quiz time with the account', async () => {
    const onExtraTimeChange = vi.fn().mockResolvedValue();
    render(<SettingsProvider userId="settings-test"><SettingsPage extraTimePercent={0} onExtraTimeChange={onExtraTimeChange} /></SettingsProvider>);

    fireEvent.change(screen.getByLabelText('Extra quiz time'), { target: { value: '50' } });
    await waitFor(() => expect(onExtraTimeChange).toHaveBeenCalledWith(50));
  });
});
