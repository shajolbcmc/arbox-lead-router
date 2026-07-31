'use client';

import { useMemo } from 'react';
import { useI18n } from '@/lib/i18n/useI18n';

interface Props {
  status: string;
  source: string;
  courseId: string;
  disabled?: boolean;
}

const actionClass = `inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white
  px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50
  focus:outline-none focus:ring-2 focus:ring-indigo-300 aria-disabled:pointer-events-none aria-disabled:opacity-50`;

export default function LeadExportActions({ status, source, courseId, disabled = false }: Props) {
  const { t } = useI18n();

  const exportBase = useMemo(() => {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (source) params.set('source', source);
    if (courseId) params.set('courseId', courseId);
    return params;
  }, [status, source, courseId]);

  const exportUrl = (format: 'csv' | 'xlsx') => {
    const params = new URLSearchParams(exportBase);
    params.set('format', format);
    return `/api/leads/export?${params.toString()}`;
  };

  return (
    <div className="flex items-center gap-2">
      <a
        href={exportUrl('csv')}
        className={actionClass}
        aria-disabled={disabled}
        tabIndex={disabled ? -1 : undefined}
      >
        {t('exportCsv')}
      </a>
      <a
        href={exportUrl('xlsx')}
        className={actionClass}
        aria-disabled={disabled}
        tabIndex={disabled ? -1 : undefined}
      >
        {t('exportExcel')}
      </a>
    </div>
  );
}
