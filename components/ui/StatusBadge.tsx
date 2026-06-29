// components/ui/StatusBadge.tsx
'use client';

const STATUS_STYLES: Record<string, string> = {
  sent:      'bg-emerald-100 text-emerald-800 border border-emerald-200',
  failed:    'bg-red-100 text-red-800 border border-red-200',
  duplicate: 'bg-amber-100 text-amber-800 border border-amber-200',
  invalid:   'bg-slate-100 text-slate-700 border border-slate-200',
  pending:   'bg-blue-100 text-blue-800 border border-blue-200',
};

const STATUS_LABELS: Record<string, string> = {
  sent:      'Sent',
  failed:    'Failed',
  duplicate: 'Duplicate',
  invalid:   'Invalid',
  pending:   'Pending',
};

interface Props {
  status: string;
  size?: 'sm' | 'md';
}

export default function StatusBadge({ status, size = 'sm' }: Props) {
  const styles = STATUS_STYLES[status] ?? 'bg-gray-100 text-gray-700';
  const label = STATUS_LABELS[status] ?? status;
  const sizeClass = size === 'sm' ? 'text-xs px-2 py-0.5' : 'text-sm px-2.5 py-1';

  return (
    <span className={`inline-flex items-center rounded-full font-medium ${styles} ${sizeClass}`}>
      {label}
    </span>
  );
}
