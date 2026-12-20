import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { truncateHash } from '../utils/format';
import { useToast } from '../app/ToastContext';

export function HashDisplay({
  value,
  label,
  full = false,
}: {
  value: string;
  label?: string;
  full?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const { pushToast } = useToast();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      pushToast('Hash Copied', `${label || 'Digest'} copied to clipboard.`, 'info');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      pushToast('Copy Unavailable', 'Clipboard write permission denied in this browser.', 'warning');
    }
  };

  return (
    <div className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-1 text-xs">
      {label && <span className="text-[var(--text-muted)] font-sans">{label}:</span>}
      <code className="font-mono text-[var(--text-primary)] break-all">
        {full ? value : truncateHash(value)}
      </code>
      <button
        type="button"
        onClick={handleCopy}
        title={`Copy ${label || 'digest'}`}
        aria-label={`Copy ${label || 'digest'}`}
        className="ml-0.5 rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] transition-colors"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-[var(--accent-primary-text)]" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
}
