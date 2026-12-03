import type { SummaryLength, SummaryTone } from '../lib/providers/provider';

interface SummaryControlsProps {
  readonly length: SummaryLength;
  readonly tone: SummaryTone;
  readonly disabled?: boolean;
  readonly onChange: (options: { length: SummaryLength; tone: SummaryTone }) => void;
}

const LENGTHS: readonly { readonly id: SummaryLength; readonly label: string }[] = [
  { id: 'brief', label: 'Brief' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'detailed', label: 'Detailed' },
];

const TONES: readonly { readonly id: SummaryTone; readonly label: string }[] = [
  { id: 'neutral', label: 'Neutral' },
  { id: 'executive', label: 'Executive' },
  { id: 'simple', label: 'Simple' },
];

/** Summary length and tone controls; a change re-summarizes the open document. */
export function SummaryControls({ length, tone, disabled = false, onChange }: SummaryControlsProps) {
  return (
    <div className="controls" aria-label="Summary length and tone">
      <label className="controls__field">
        Length
        <select
          value={length}
          disabled={disabled}
          onChange={(event) => onChange({ length: event.target.value as SummaryLength, tone })}
        >
          {LENGTHS.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label className="controls__field">
        Tone
        <select
          value={tone}
          disabled={disabled}
          onChange={(event) => onChange({ length, tone: event.target.value as SummaryTone })}
        >
          {TONES.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
