import { Maximize2 } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from './Dialog';
import { StatusBadge } from './StatusBadge';

export function ImagePreview({
  src,
  alt,
  caption,
  status,
}: {
  src: string;
  alt: string;
  caption?: string;
  status?: string;
}) {
  const [zoomOpen, setZoomOpen] = useState(false);

  return (
    <>
      <div className="group relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]">
        <img src={src} alt={alt} className="h-36 w-full object-cover" />
        <button
          type="button"
          onClick={() => setZoomOpen(true)}
          aria-label={`Inspect ${alt}`}
          className="absolute right-2 top-2 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)]/90 p-1.5 text-[var(--text-primary)] opacity-85 hover:opacity-100"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
        {(caption || status) && (
          <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
            <span className="truncate font-medium text-[var(--text-primary)]">{caption || alt}</span>
            {status && <StatusBadge status={status} />}
          </div>
        )}
      </div>

      <Dialog open={zoomOpen} title={caption || alt} onClose={() => setZoomOpen(false)}>
        <img
          src={src}
          alt={alt}
          className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]"
        />
      </Dialog>
    </>
  );
}
