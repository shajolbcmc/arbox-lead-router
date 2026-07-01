// app/leads/new/page.tsx
'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import FormInput from '@/components/ui/FormInput';
import Select from '@/components/ui/Select';
import TextArea from '@/components/ui/TextArea';
import Button from '@/components/ui/Button';
import ToastContainer, { useToast } from '@/components/ui/ToastContainer';
import { useI18n } from '@/lib/i18n/useI18n';

const INITIAL = {
  fullName: '', phone: '', email: '', source: 'manual',
  campaignName: '', formName: '', city: '', selectedBranch: '', message: '',
};

export default function NewLeadPage() {
  const router = useRouter();
  const { toasts, addToast, removeToast } = useToast();
  const { t, formatStatus } = useI18n();
  const [form, setForm] = useState(INITIAL);
  const [loading, setLoading] = useState(false);

  const SOURCE_OPTIONS = useMemo(() => [
    { value: 'manual',       label: t('sourceManual') },
    { value: 'facebook',     label: t('sourceFacebook') },
    { value: 'website',      label: t('sourceWebsite') },
    { value: 'landing_page', label: t('sourceLandingPage') },
    { value: 'unknown',      label: t('sourceUnknown') },
  ], [t]);

  const set = (key: string) => (val: string) => setForm(f => ({ ...f, [key]: val }));

  const handleSubmit = async () => {
    if (!form.fullName || !form.phone || !form.email) {
      addToast(t('namePhoneEmailRequired'), 'error');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/leads/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();

      if (data.leadId) {
        addToast(
          data.status === 'sent'
            ? t('leadSubmittedAndSent')
            : t('leadSavedWithStatus', { status: formatStatus(data.status), message: data.message ?? '' }),
          data.status === 'sent' ? 'success' : 'warning'
        );
        setTimeout(() => router.push(`/leads/${data.leadId}`), 1200);
      } else {
        addToast(data.error || t('submissionFailed'), 'error');
      }
    } catch {
      addToast(t('networkErrorTryAgain'), 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-8 max-w-2xl">
      <ToastContainer toasts={toasts} removeToast={removeToast} />

      <div className="mb-6">
        <Link href="/leads" className="text-sm text-slate-500 hover:text-slate-700">{t('backToLeads')}</Link>
        <h1 className="text-2xl font-bold text-slate-900 mt-3">{t('newLead')}</h1>
        <p className="text-slate-500 text-sm mt-0.5">
          {t('manualLeadDescription')}
        </p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200">
        <div className="px-6 py-5 border-b border-slate-100">
          <h2 className="font-semibold text-slate-900">{t('leadInformation')}</h2>
        </div>
        <div className="px-6 py-5 space-y-4">

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <FormInput label={t('fullName')} name="fullName" value={form.fullName} onChange={set('fullName')} required placeholder="Jane Smith" />
            </div>
            <FormInput label={t('phone')} name="phone" value={form.phone} onChange={set('phone')} required placeholder="+972501234567" hint={t('includeCountryCode')} />
            <FormInput label={t('email')} name="email" type="email" value={form.email} onChange={set('email')} required placeholder="jane@example.com" />
          </div>

          <Select label={t('source')} name="source" value={form.source} onChange={set('source')} options={SOURCE_OPTIONS} />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormInput label={t('campaignName')} name="campaignName" value={form.campaignName} onChange={set('campaignName')} placeholder="Summer 2025" />
            <FormInput label={t('formName')}     name="formName"     value={form.formName}     onChange={set('formName')}     placeholder="Main Contact Form" />
            <FormInput label={t('city')}         name="city"         value={form.city}          onChange={set('city')}          placeholder="Tel Aviv" />
            <FormInput label={t('selectedBranch')} name="selectedBranch" value={form.selectedBranch} onChange={set('selectedBranch')} placeholder="Tel Aviv Branch" hint={t('usersOwnSelection')} />
          </div>

          <TextArea label={t('message')} name="message" value={form.message} onChange={set('message')} placeholder={t('optionalNotesPlaceholder')} rows={3} />

          <div className="pt-2 flex gap-3">
            <Button onClick={handleSubmit} loading={loading} size="md">
              {t('submitLead')}
            </Button>
            <Button variant="secondary" onClick={() => router.push('/leads')} disabled={loading}>
              {t('cancel')}
            </Button>
          </div>

          <p className="text-xs text-slate-400">
            {t('leadPipelineNote')}
          </p>
        </div>
      </div>
    </div>
  );
}
