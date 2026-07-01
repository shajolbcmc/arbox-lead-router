// components/ui/StatusBadge.tsx
'use client';

import { useI18n } from '@/lib/i18n/useI18n';

const STATUS_STYLES: Record<string, string> = {
  sent:      'bg-emerald-100 text-emerald-800 border border-emerald-200',
  failed:    'bg-red-100 text-red-800 border border-red-200',
  duplicate: 'bg-amber-100 text-amber-800 border border-amber-200',
  invalid:   'bg-slate-100 text-slate-700 border border-slate-200',
  pending:   'bg-blue-100 text-blue-800 border border-blue-200',
};

interface Props {
  status: string;
  size?: 'sm' | 'md';
}

export default function StatusBadge({ status, size = 'sm' }: Props) {
  const { formatStatus } = useI18n();
  const styles = STATUS_STYLES[status] ?? 'bg-gray-100 text-gray-700';
  const label = formatStatus(status);
  const sizeClass = size === 'sm' ? 'text-xs px-2 py-0.5' : 'text-sm px-2.5 py-1';

  return (
    <span className={`inline-flex items-center rounded-full font-medium ${styles} ${sizeClass}`}>
      {label}
    </span>
  );
}
