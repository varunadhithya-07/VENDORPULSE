import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  ShieldAlert,
  Star,
  X,
  XCircle,
} from 'lucide-react';

export function StatusIndicator({ status }: { status: string }) {
  const s = status.toLowerCase();

  let colorClass = 'text-slate-700';
  let Icon = Info;

  if (
    s.includes('completed') ||
    s.includes('fully paid') ||
    s.includes('active') ||
    s.includes('accepted') ||
    s.includes('low risk') ||
    s.includes('valid') ||
    s.includes('resolved')
  ) {
    colorClass = 'text-emerald-700';
    Icon = CheckCircle2;
  } else if (
    s.includes('expiring') ||
    s.includes('partially') ||
    s.includes('medium risk') ||
    s.includes('under review') ||
    s.includes('pending') ||
    s.includes('applications received')
  ) {
    colorClass = 'text-amber-700';
    Icon = Clock;
  } else if (
    s.includes('expired') ||
    s.includes('high risk') ||
    s.includes('delayed') ||
    s.includes('terminated') ||
    s.includes('rejected') ||
    s.includes('cancelled') ||
    s.includes('suspended') ||
    s.includes('critical') ||
    s.includes('open')
  ) {
    if (s === 'open') {
      colorClass = 'text-blue-700';
      Icon = Info;
    } else {
      colorClass = 'text-rose-700';
      Icon = s.includes('risk') || s.includes('expired') ? ShieldAlert : XCircle;
    }
  }

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${colorClass}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{status}</span>
    </span>
  );
}

export function ProgressBar({ percentage, status }: { percentage: number; status?: string }) {
  const pct = Math.min(100, Math.max(0, percentage));
  const barColor =
    status === 'Delayed'
      ? 'bg-rose-600'
      : status === 'Completed' || pct === 100
        ? 'bg-emerald-600'
        : 'bg-blue-700';

  return (
    <div className="flex items-center gap-2.5 w-full">
      <div className="flex-1 h-2 bg-slate-200 rounded-sm overflow-hidden">
        <div
          className={`h-full ${barColor} transition-all duration-200`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-xs font-mono-num text-slate-700 w-9 text-right shrink-0">{pct}%</span>
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full ${maxWidth} bg-white border border-slate-200 rounded-2xl shadow-2xl my-8`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200">
          <div>
            <h3 className="text-base font-semibold text-slate-900">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 max-h-[80vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl p-6">
        <div className="flex items-start gap-3">
          <div className={`p-2 rounded-md ${danger ? 'bg-rose-50 text-rose-700' : 'bg-blue-50 text-blue-700'}`}>
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <h3 className="text-base font-semibold text-slate-900">{title}</h3>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{message}</p>
          </div>
        </div>
        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 text-sm font-medium text-white rounded-md transition-colors whitespace-nowrap ${
              danger ? 'bg-rose-700 hover:bg-rose-800' : 'bg-blue-700 hover:bg-blue-800'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function StarRatingInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (val: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-1.5">
      <span className="text-sm text-slate-700">{label}</span>
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => onChange(star)}
            className="p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
            aria-label={`Rate ${label} ${star} out of 5`}
          >
            <Star
              className={`w-4 h-4 ${
                star <= value ? 'fill-amber-500 text-amber-500' : 'text-slate-300'
              }`}
            />
          </button>
        ))}
        <span className="ml-1.5 text-xs font-mono-num text-slate-600 w-6">{value}/5</span>
      </div>
    </div>
  );
}

export function StarRatingDisplay({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-1 text-sm font-mono-num text-slate-800">
      <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500 shrink-0" />
      <span>{rating > 0 ? rating.toFixed(1) : 'New'}</span>
    </span>
  );
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackTitle,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}) {
  const [failed, setFailed] = React.useState(false);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br from-slate-900 to-slate-800 text-slate-200 p-6 ${className}`}
      >
        <span className="text-sm font-medium">{fallbackTitle || alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function ToastBanner({
  toast,
  onDismiss,
}: {
  toast: { type: 'success' | 'error'; message: string } | null;
  onDismiss: () => void;
}) {
  if (!toast) return null;
  const isError = toast.type === 'error';
  return (
    <div
      className={`fixed bottom-5 right-5 z-50 max-w-md flex items-center gap-3 px-4 py-3 rounded-xl border shadow-xl text-sm ${
        isError
          ? 'bg-rose-50 border-rose-200 text-rose-900'
          : 'bg-slate-900 border-slate-800 text-white'
      }`}
    >
      {isError ? (
        <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
      ) : (
        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
      )}
      <span className="flex-1">{toast.message}</span>
      <button
        type="button"
        onClick={onDismiss}
        className="opacity-70 hover:opacity-100 p-0.5"
        aria-label="Dismiss notification"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
