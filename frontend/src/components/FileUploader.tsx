import { FileCheck2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { formatBytes } from '../utils/format';

export interface SelectedFilePreview {
  name: string;
  size: number;
  type: string;
  sha256Preview?: string;
  imagePreviewUrl?: string;
}

async function computeBrowserSha256(file: File): Promise<string> {
  if (!window.crypto?.subtle) return 'browser-crypto-unavailable';
  const buf = await file.arrayBuffer();
  const digest = await window.crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function FileUploader({
  accept,
  label,
  helperText,
  onSelect,
}: {
  accept?: string;
  label: string;
  helperText?: string;
  onSelect: (preview: SelectedFilePreview, file: File) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<SelectedFilePreview | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (file.size === 0) {
      setError('Selected file is empty (0 bytes). Choose a valid archive, image, or model file.');
      return;
    }
    const sha = await computeBrowserSha256(file);
    const isImg = file.type.startsWith('image/');
    const previewUrl = isImg ? URL.createObjectURL(file) : undefined;
    const info: SelectedFilePreview = {
      name: file.name,
      size: file.size,
      type: file.type || 'application/octet-stream',
      sha256Preview: sha,
      imagePreviewUrl: previewUrl,
    };
    setSelected(info);
    onSelect(info, file);
  };

  return (
    <div className="space-y-2">
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void handleFile(e.dataTransfer.files?.[0]);
        }}
        className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-5 py-7 text-center transition-colors hover:bg-[var(--bg-surface-hover)]"
      >
        <Upload className="h-5 w-5 text-[var(--accent-primary-text)]" />
        <span className="mt-2 text-sm font-medium text-[var(--text-primary)]">{label}</span>
        {helperText && <span className="mt-1 text-xs text-[var(--text-muted)]">{helperText}</span>}
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          onChange={(e) => void handleFile(e.target.files?.[0])}
          className="hidden"
        />
      </div>

      {error && <p className="text-xs font-medium text-[var(--status-quarantine-fg)]">{error}</p>}

      {selected && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2.5">
            <FileCheck2 className="h-4 w-4 text-[var(--accent-primary-text)]" />
            <div>
              <div className="font-semibold text-[var(--text-primary)]">{selected.name}</div>
              <div className="text-[var(--text-muted)]">
                {formatBytes(selected.size)} · SHA-256:{' '}
                <code className="font-mono">{selected.sha256Preview?.slice(0, 16)}...</code>
              </div>
            </div>
          </div>
          {selected.imagePreviewUrl && (
            <img
              src={selected.imagePreviewUrl}
              alt={selected.name}
              className="h-12 w-16 rounded border border-[var(--border-subtle)] object-cover"
            />
          )}
        </div>
      )}
    </div>
  );
}
