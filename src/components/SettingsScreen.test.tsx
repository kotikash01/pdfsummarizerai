// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SettingsScreen } from './SettingsScreen';
import { BYOK_DISCLOSURE } from '../lib/providers/byokProvider';
import type { AiSettings } from '../lib/aiConfig';

afterEach(cleanup);

function renderSettings(onComplete: (settings: AiSettings) => void, webGpuAvailable = true): void {
  render(<SettingsScreen onComplete={onComplete} webGpuAvailable={webGpuAvailable} />);
}

describe('SettingsScreen', () => {
  it('completes immediately in local mode when WebGPU is available', async () => {
    const onComplete = vi.fn();
    renderSettings(onComplete);
    await userEvent.click(screen.getByRole('radio', { name: /Local — private/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Start summarizing' }));
    expect(onComplete).toHaveBeenCalledWith({ mode: 'local' });
  });

  it('shows the no-WebGPU warning and blocks local mode without WebGPU', async () => {
    const onComplete = vi.fn();
    renderSettings(onComplete, false);
    await userEvent.click(screen.getByRole('radio', { name: /Local — private/ }));
    expect(screen.getByText(/WebGPU was not detected/)).toBeTruthy();
    const start = screen.getByRole('button', { name: 'Start summarizing' });
    expect((start as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(start);
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('renders the BYOK disclosure BEFORE any key input or request exists', async () => {
    renderSettings(vi.fn());
    await userEvent.click(screen.getByRole('radio', { name: /API key — higher quality/ }));

    // Disclosure is visible...
    const disclosure = screen.getByTestId('byok-disclosure');
    expect(disclosure.textContent).toBe(BYOK_DISCLOSURE);
    // ...and names exactly what leaves the browser.
    expect(disclosure.textContent).toContain('text chunks');
    expect(disclosure.textContent).toContain('API key');

    // The key form does not exist until the user consents.
    expect(screen.queryByLabelText(/API key/)).toBeNull();
    expect(screen.queryByLabelText(/Provider/)).toBeNull();
  });

  it('only allows entering a key after explicit consent, then completes in BYOK mode', async () => {
    const onComplete = vi.fn();
    renderSettings(onComplete);
    await userEvent.click(screen.getByRole('radio', { name: /API key — higher quality/ }));

    // Without consent there is no key input, so no request can be configured.
    expect(screen.queryByLabelText(/API key/)).toBeNull();

    await userEvent.click(screen.getByRole('checkbox', { name: /I understand what will be sent/ }));
    await userEvent.type(screen.getByLabelText(/API key/), 'sk-test-key');
    await userEvent.click(screen.getByRole('button', { name: 'Start summarizing' }));

    expect(onComplete).toHaveBeenCalledWith({ mode: 'byok', provider: 'openai', apiKey: 'sk-test-key' });
  });

  it('cannot complete in BYOK mode without consent even if a key were typed first', async () => {
    const onComplete = vi.fn();
    renderSettings(onComplete);
    await userEvent.click(screen.getByRole('radio', { name: /API key — higher quality/ }));
    await userEvent.click(screen.getByRole('checkbox', { name: /I understand what will be sent/ }));
    // Un-consent again: the key form disappears and completion stays blocked.
    await userEvent.click(screen.getByRole('checkbox', { name: /I understand what will be sent/ }));
    expect(screen.queryByLabelText(/API key/)).toBeNull();
    const start = screen.getByRole('button', { name: 'Start summarizing' });
    expect((start as HTMLButtonElement).disabled).toBe(true);
  });
});
