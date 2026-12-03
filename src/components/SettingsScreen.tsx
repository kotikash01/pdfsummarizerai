import { useMemo, useState } from 'react';
import type { AiMode, AiSettings } from '../lib/aiConfig';
import { BYOK_DISCLOSURE, BYOK_PROVIDERS, type ByokProviderName } from '../lib/providers/byokProvider';
import { isWebGpuAvailable } from '../lib/providers/webllmProvider';

interface SettingsScreenProps {
  readonly onComplete: (settings: AiSettings) => void;
  readonly webGpuAvailable?: boolean;
}

/**
 * First-run AI mode choice. The BYOK path must show the disclosure of
 * exactly what leaves the browser BEFORE the user can enter a key or any
 * request can exist — the consent checkbox gates the key form, and the key
 * form gates completion.
 */
export function SettingsScreen({ onComplete, webGpuAvailable = isWebGpuAvailable() }: SettingsScreenProps) {
  const [mode, setMode] = useState<AiMode | null>(null);
  const [consented, setConsented] = useState(false);
  const [provider, setProvider] = useState<ByokProviderName>('openai');
  const [apiKey, setApiKey] = useState('');

  const canFinish = useMemo(() => {
    if (mode === 'local') return webGpuAvailable;
    if (mode === 'byok') return consented && apiKey.trim().length > 0;
    return false;
  }, [mode, webGpuAvailable, consented, apiKey]);

  const finish = (): void => {
    if (!canFinish || mode === null) return;
    onComplete(mode === 'local' ? { mode: 'local' } : { mode: 'byok', provider, apiKey: apiKey.trim() });
  };

  return (
    <section className="settings" aria-labelledby="settings-heading">
      <h2 id="settings-heading">Choose how summaries are generated</h2>
      <p className="settings__intro">
        Both options run extraction in your browser. Pick where the AI step happens.
      </p>

      <label className="settings__option">
        <input
          type="radio"
          name="ai-mode"
          value="local"
          checked={mode === 'local'}
          onChange={() => setMode('local')}
        />
        <span>
          <strong>Local — private</strong>
          <br />
          Runs a small AI model on this device’s GPU (WebGPU). Nothing about your document
          ever touches the network after the one-time model download.
          {!webGpuAvailable && (
            <em className="settings__warning">
              {' '}
              WebGPU was not detected in this browser — this option needs a recent Chrome or Edge.
            </em>
          )}
        </span>
      </label>

      <label className="settings__option">
        <input
          type="radio"
          name="ai-mode"
          value="byok"
          checked={mode === 'byok'}
          onChange={() => setMode('byok')}
        />
        <span>
          <strong>API key — higher quality</strong>
          <br />
          Use your own OpenAI, Anthropic, or Google Gemini key. What this means for your
          privacy is shown below before anything is sent.
        </span>
      </label>

      {mode === 'byok' && (
        <div className="settings__byok">
          <h3>Before you continue: what leaves your browser</h3>
          <p className="settings__disclosure" data-testid="byok-disclosure">
            {BYOK_DISCLOSURE}
          </p>
          <label className="settings__consent">
            <input
              type="checkbox"
              checked={consented}
              onChange={(event) => setConsented(event.target.checked)}
            />
            I understand what will be sent to my chosen provider.
          </label>

          {consented && (
            <div className="settings__keyform">
              <label>
                Provider{' '}
                <select
                  value={provider}
                  onChange={(event) => setProvider(event.target.value as ByokProviderName)}
                >
                  {BYOK_PROVIDERS.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                API key{' '}
                <input
                  type="password"
                  value={apiKey}
                  onChange={(event) => setApiKey(event.target.value)}
                  placeholder="Paste your key"
                  autoComplete="off"
                />
              </label>
              <p className="settings__keynote">The key stays in this tab’s memory only.</p>
            </div>
          )}
        </div>
      )}

      <button type="button" className="primary" disabled={!canFinish} onClick={finish}>
        Start summarizing
      </button>
    </section>
  );
}
