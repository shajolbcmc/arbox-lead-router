'use client';

import { useEffect, useRef, useState } from 'react';
import Button from '@/components/ui/Button';
import type { ToastType } from '@/components/ui/ToastContainer';
import { useI18n } from '@/lib/i18n/useI18n';

interface Props {
  onImported: () => void;
  addToast: (message: string, type?: ToastType) => void;
}

type ImportSummary = Record<string, number> & { total?: number };

const TEMPLATE_HEADERS = [
  'fullName',
  'firstName',
  'lastName',
  'phone',
  'email',
  'source',
  'campaignName',
  'formName',
  'city',
  'selectedBranch',
  'message',
];

export default function LeadImportExport({ onImported, addToast }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [sendToArbox, setSendToArbox] = useState(false);
  const [importing, setImporting] = useState(false);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const { t, formatStatus } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !importing) setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, importing]);

  const resetDialog = () => {
    setFile(null);
    setSummary(null);
    setSendToArbox(false);
    if (fileRef.current) fileRef.current.value = '';
  };

  const closeDialog = () => {
    if (importing) return;
    setOpen(false);
    resetDialog();
  };

  const downloadTemplate = () => {
    const csv = `\uFEFF${TEMPLATE_HEADERS.join(',')}\r\n`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'arbox-leads-import-template.csv';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const importFile = async () => {
    if (!file) {
      addToast(t('csvFileRequired'), 'error');
      return;
    }

    setImporting(true);
    setSummary(null);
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

      const nextSummary = (data.data?.summary ?? {}) as ImportSummary;
      setSummary(nextSummary);
      const parts = [
        t('csvRowsTotal', { count: nextSummary.total ?? 0 }),
        nextSummary.pending ? `${nextSummary.pending} ${formatStatus('pending')}` : '',
        nextSummary.sent ? `${nextSummary.sent} ${formatStatus('sent')}` : '',
        nextSummary.duplicate ? `${nextSummary.duplicate} ${formatStatus('duplicate')}` : '',
        nextSummary.invalid ? `${nextSummary.invalid} ${formatStatus('invalid')}` : '',
        nextSummary.failed ? `${nextSummary.failed} ${formatStatus('failed')}` : '',
      ].filter(Boolean);

      addToast(t('csvImportComplete', { summary: parts.join(', ') }), 'success');
      onImported();
      setFile(null);
      if (fileRef.current) fileRef.current.value = '';
    } catch {
      addToast(t('csvImportTryAgain'), 'error');
    } finally {
      setImporting(false);
    }
  };

  const summaryRows = summary
    ? [
        [t('csvRowsTotalLabel'), summary.total ?? 0],
        [formatStatus('sent'), summary.sent ?? 0],
        [formatStatus('pending'), summary.pending ?? 0],
        [formatStatus('duplicate'), summary.duplicate ?? 0],
        [formatStatus('invalid'), summary.invalid ?? 0],
        [formatStatus('failed'), summary.failed ?? 0],
      ]
    : [];

  return (
    <>
      <Button type="button" variant="secondary" onClick={() => setOpen(true)}>
        {t('bulkImport')}
      </Button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) closeDialog();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="bulk-import-title"
            className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
              <div>
                <h2 id="bulk-import-title" className="text-lg font-semibold text-slate-900">
                  {t('bulkImport')}
                </h2>
                <p className="mt-1 text-sm text-slate-500">{t('bulkImportDescription')}</p>
              </div>
              <button
                type="button"
                onClick={closeDialog}
                disabled={importing}
                aria-label={t('cancel')}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
              >
                ×
              </button>
            </div>

            <div className="space-y-5 px-5 py-5">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-slate-800">{t('csvImportFile')}</div>
                    <div className="mt-1 text-xs text-slate-500">{t('csvImportLimit', { count: 500 })}</div>
                  </div>
                  <Button type="button" variant="secondary" size="sm" onClick={downloadTemplate}>
                    {t('downloadCsvTemplate')}
                  </Button>
                </div>

                <input
                  ref={fileRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="mt-4 block w-full text-sm text-slate-600 file:me-3 file:rounded-lg file:border-0 file:bg-white file:px-3 file:py-2 file:text-sm file:font-medium file:text-slate-700 hover:file:bg-slate-100"
                  onChange={event => {
                    setFile(event.target.files?.[0] ?? null);
                    setSummary(null);
                  }}
                />
                <div className="mt-2 text-xs text-slate-500">
                  {file ? t('csvSelectedFile', { name: file.name }) : t('csvNoFileSelected')}
                </div>
              </div>

              <fieldset className="space-y-2">
                <legend className="mb-2 text-sm font-medium text-slate-800">{t('csvImportMode')}</legend>
                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3 hover:bg-slate-50">
                  <input
                    type="radio"
                    name="csv-import-mode"
                    checked={!sendToArbox}
                    onChange={() => setSendToArbox(false)}
                    className="mt-0.5"
                  />
                  <span>
                    <span className="block text-sm font-medium text-slate-800">{t('importDashboardOnly')}</span>
                    <span className="block text-xs text-slate-500">{t('importDashboardOnlyHint')}</span>
                  </span>
                </label>
                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3 hover:bg-slate-50">
                  <input
                    type="radio"
                    name="csv-import-mode"
                    checked={sendToArbox}
                    onChange={() => setSendToArbox(true)}
                    className="mt-0.5"
                  />
                  <span>
                    <span className="block text-sm font-medium text-slate-800">{t('importAndSendToArbox')}</span>
                    <span className="block text-xs text-slate-500">{t('importAndSendToArboxHint')}</span>
                  </span>
                </label>
              </fieldset>

              {summary && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
                  <div className="mb-3 text-sm font-medium text-emerald-900">{t('csvImportSummary')}</div>
                  <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                    {summaryRows.map(([label, value]) => (
                      <div key={String(label)} className="flex items-center justify-between gap-3">
                        <span className="text-emerald-800">{label}</span>
                        <span className="font-semibold tabular-nums text-emerald-950">{value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-4">
              <Button type="button" variant="secondary" onClick={closeDialog} disabled={importing}>
                {t('cancel')}
              </Button>
              <Button type="button" loading={importing} disabled={!file} onClick={importFile}>
                {t('importLeads')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
