// components/leads/LeadImportExport.tsx
'use client';

import { useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Button from '@/components/ui/Button';
import type { ToastType } from '@/components/ui/ToastContainer';
import { useI18n } from '@/lib/i18n/useI18n';

interface Props {
  onImported: () => void;
  addToast: (message: string, type?: ToastType) => void;
}

export default function LeadImportExport({ onImported, addToast }: Props) {
  const searchParams = useSearchParams();
  const fileRef = useRef<HTMLInputElement>(null);
  const [sendToArbox, setSendToArbox] = useState(false);
  const [importing, setImporting] = useState(false);
  const { t, formatStatus } = useI18n();

  const exportLeads = () => {
    const params = new URLSearchParams();
    const status = searchParams.get('status');
    const source = searchParams.get('source');
    if (status) params.set('status', status);
    if (source) params.set('source', source);
    window.location.href = `/api/leads/export${params.toString() ? `?${params}` : ''}`;
  };

  const importFile = async (file: File) => {
    setImporting(true);
    try {
      const formData = new FormData();
      formData.set('file', file);
      formData.set('sendToArbox', String(sendToArbox));

      const response = await fetch('/api/leads/import', {
        method: 'POST',
        body: formData,
      });
      const data = await response.json();

      if (!response.ok || !data.success) {
        addToast(data.error || t('csvImportFailed'), 'error');
        return;
      }

      const summary = data.data?.summary ?? {};
      const parts = [
        t('csvRowsTotal', { count: summary.total ?? 0 }),
        summary.pending ? `${summary.pending} ${formatStatus('pending')}` : '',
        summary.sent ? `${summary.sent} ${formatStatus('sent')}` : '',
        summary.duplicate ? `${summary.duplicate} ${formatStatus('duplicate')}` : '',
        summary.invalid ? `${summary.invalid} ${formatStatus('invalid')}` : '',
        summary.failed ? `${summary.failed} ${formatStatus('failed')}` : '',
      ].filter(Boolean);

      addToast(t('csvImportComplete', { summary: parts.join(', ') }), 'success');
      onImported();
    } catch {
      addToast(t('csvImportTryAgain'), 'error');
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="flex flex-col items-end gap-2 sm:flex-row sm:items-center">
      <label className="flex items-center gap-2 text-xs text-slate-500 whitespace-nowrap">
        <input
          type="checkbox"
          checked={sendToArbox}
          onChange={event => setSendToArbox(event.target.checked)}
          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
        />
        {t('sendImportedToArbox')}
      </label>

      <input
        ref={fileRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={event => {
          const file = event.target.files?.[0];
          if (file) importFile(file);
        }}
      />

      <Button
        type="button"
        variant="secondary"
        loading={importing}
        onClick={() => fileRef.current?.click()}
      >
        {t('importCsv')}
      </Button>

      <Button type="button" variant="secondary" onClick={exportLeads}>
        {t('exportCsv')}
      </Button>
    </div>
  );
}
