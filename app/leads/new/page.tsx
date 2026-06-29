// app/leads/new/page.tsx
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import FormInput from '@/components/ui/FormInput';
import Select from '@/components/ui/Select';
import TextArea from '@/components/ui/TextArea';
import Button from '@/components/ui/Button';
import ToastContainer, { useToast } from '@/components/ui/ToastContainer';

const SOURCE_OPTIONS = [
  { value: 'manual',       label: 'Manual' },
  { value: 'facebook',     label: 'Facebook' },
  { value: 'website',      label: 'Website' },
  { value: 'landing_page', label: 'Landing Page' },
  { value: 'unknown',      label: 'Unknown' },
];

const INITIAL = {
  fullName: '', phone: '', email: '', source: 'manual',
  campaignName: '', formName: '', city: '', selectedBranch: '', message: '',
};

export default function NewLeadPage() {
  const router = useRouter();
  const { toasts, addToast, removeToast } = useToast();
  const [form, setForm] = useState(INITIAL);
  const [loading, setLoading] = useState(false);

  const set = (key: string) => (val: string) => setForm(f => ({ ...f, [key]: val }));

  const handleSubmit = async () => {
    if (!form.fullName || !form.phone || !form.email) {
      addToast('Name, phone, and email are required.', 'error');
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
            ? 'Lead submitted and sent to Arbox.'
            : `Lead saved with status: ${data.status}. ${data.message}`,
          data.status === 'sent' ? 'success' : 'warning'
        );
        setTimeout(() => router.push(`/leads/${data.leadId}`), 1200);
      } else {
        addToast(data.error || 'Submission failed.', 'error');
      }
    } catch {
      addToast('Network error. Please try again.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-8 max-w-2xl">
      <ToastContainer toasts={toasts} removeToast={removeToast} />

      <div className="mb-6">
        <Link href="/leads" className="text-sm text-slate-500 hover:text-slate-700">← Back to Leads</Link>
        <h1 className="text-2xl font-bold text-slate-900 mt-3">New Lead</h1>
        <p className="text-slate-500 text-sm mt-0.5">
          Submit a lead manually. It will go through the same normalizer, validator, and routing pipeline.
        </p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200">
        <div className="px-6 py-5 border-b border-slate-100">
          <h2 className="font-semibold text-slate-900">Lead Information</h2>
        </div>
        <div className="px-6 py-5 space-y-4">

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <FormInput label="Full Name" name="fullName" value={form.fullName} onChange={set('fullName')} required placeholder="Jane Smith" />
            </div>
            <FormInput label="Phone" name="phone" value={form.phone} onChange={set('phone')} required placeholder="+972501234567" hint="Include country code" />
            <FormInput label="Email" name="email" type="email" value={form.email} onChange={set('email')} required placeholder="jane@example.com" />
          </div>

          <Select label="Source" name="source" value={form.source} onChange={set('source')} options={SOURCE_OPTIONS} />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormInput label="Campaign Name" name="campaignName" value={form.campaignName} onChange={set('campaignName')} placeholder="Summer 2025" />
            <FormInput label="Form Name"     name="formName"     value={form.formName}     onChange={set('formName')}     placeholder="Main Contact Form" />
            <FormInput label="City"          name="city"         value={form.city}          onChange={set('city')}          placeholder="Tel Aviv" />
            <FormInput label="Selected Branch" name="selectedBranch" value={form.selectedBranch} onChange={set('selectedBranch')} placeholder="Tel Aviv Branch" hint="User's own selection, if any" />
          </div>

          <TextArea label="Message" name="message" value={form.message} onChange={set('message')} placeholder="Optional notes or message from lead..." rows={3} />

          <div className="pt-2 flex gap-3">
            <Button onClick={handleSubmit} loading={loading} size="md">
              Submit Lead
            </Button>
            <Button variant="secondary" onClick={() => router.push('/leads')} disabled={loading}>
              Cancel
            </Button>
          </div>

          <p className="text-xs text-slate-400">
            This lead will be validated, checked for duplicates, routed to the correct Arbox branch, and sent via the Arbox API.
          </p>
        </div>
      </div>
    </div>
  );
}
