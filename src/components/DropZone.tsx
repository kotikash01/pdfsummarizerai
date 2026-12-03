import { useRef, useState } from 'react';

interface DropZoneProps {
  readonly disabled?: boolean;
  readonly onFile: (file: File) => void;
  readonly onError: (message: string) => void;
}

/** Drag-and-drop zone with a file-picker fallback. Accepts PDFs only. */
export function DropZone({ disabled = false, onFile, onError }: DropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const acceptFile = (file: File | undefined): void => {
    if (!file) return;
    if (!isPdf(file)) {
      onError('That is not a PDF file. Please choose a file ending in .pdf.');
      return;
    }
    onFile(file);
  };

  return (
    <div
      className={`dropzone${dragOver ? ' dropzone--over' : ''}${disabled ? ' dropzone--disabled' : ''}`}
      role="button"
      tabIndex={0}
      aria-label="Drop a PDF or browse for one"
      aria-disabled={disabled}
      onClick={() => {
        if (!disabled) inputRef.current?.click();
      }}
      onKeyDown={(event) => {
        if (!disabled && (event.key === 'Enter' || event.key === ' ')) inputRef.current?.click();
      }}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragOver(false);
        if (disabled) return;
        acceptFile(event.dataTransfer.files[0]);
      }}
    >
      <p className="dropzone__headline">Drop a PDF — it never leaves your device</p>
      <p className="dropzone__hint">
        Extraction and summarization run entirely in your browser. Or{' '}
        <span className="dropzone__browse">browse for a file</span>.
      </p>
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="dropzone__input"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(event) => {
          acceptFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
    </div>
  );
}

function isPdf(file: File): boolean {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
}
