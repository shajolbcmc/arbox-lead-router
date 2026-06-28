'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { FormInput } from '@/components/ui/FormInput';
import { Select } from '@/components/ui/Select';
import { TextArea } from '@/components/ui/TextArea';

type BranchOption = { id: string; name: string; arboxBranchId: string | null };

const emptyForm = {
  fullName: '',
  phone: '',
  email: '',
  source: 'manual',
  campaignName: '',
  formName: '',
  city: '',
  selectedBranch: '',
  message: ''
};

export function NewLeadForm({ branches }: { branches: BranchOption[] }) {
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  function update(key: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setMessage('');

    try {
      const response = await fetch('/api/leads/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      });
      const json = await response.json();
      if (!response.ok || !json.ok) throw new Error(json.error ?? 'Lead submit failed.');
      setMessage(`Lead saved with status: ${json.data.status}`);
      setForm(emptyForm);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Lead submit failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="grid gap-4 md:grid-cols-2">
        <FormInput label="Full Name" value={form.fullName} onChange={(e) => update('fullName', e.target.value)} />
        <FormInput label="Phone" value={form.phone} onChange={(e) => update('phone', e.target.value)} />
        <FormInput label="Email" value={form.email} onChange={(e) => update('email', e.target.value)} />
        <Select label="Source" value={form.source} onChange={(e) => update('source', e.target.value)}>
          <option value="manual">Manual</option>
          <option value="facebook">Facebook</option>
          <option value="website">Website</option>
          <option value="landing_page">Landing Page</option>
          <option value="other">Other</option>
        </Select>
        <FormInput label="Campaign Name" value={form.campaignName} onChange={(e) => update('campaignName', e.target.value)} />
        <FormInput label="Form Name" value={form.formName} onChange={(e) => update('formName', e.target.value)} />
        <FormInput label="City" value={form.city} onChange={(e) => update('city', e.target.value)} />
        <Select label="Selected Branch" value={form.selectedBranch} onChange={(e) => update('selectedBranch', e.target.value)}>
          <option value="">Auto-route by rule</option>
          {branches.map((branch) => (
            <option key={branch.id} value={branch.name}>
              {branch.name}
            </option>
          ))}
        </Select>
      </div>
      <div className="mt-4">
        <TextArea label="Message / Notes" value={form.message} onChange={(e) => update('message', e.target.value)} />
      </div>
      <div className="mt-5 flex items-center gap-3">
        <Button disabled={loading}>{loading ? 'Submitting…' : 'Submit Lead'}</Button>
        {message ? <p className="text-sm text-slate-600">{message}</p> : null}
      </div>
    </form>
  );
}
