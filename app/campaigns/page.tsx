'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Button from '@/components/ui/Button';
import FormInput from '@/components/ui/FormInput';
import Select from '@/components/ui/Select';
import ToastContainer, { useToast } from '@/components/ui/ToastContainer';
import { useI18n } from '@/lib/i18n/useI18n';

interface Course {
  id: string;
  name: string;
  isActive: boolean;
}

interface ArboxAccount {
  id: string;
  name: string;
  isActive: boolean;
}

interface Campaign {
  id: string;
  name: string;
  campaignId: string;
  source: string;
  courseId: string | null;
  arboxAccountId: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  leadCount: number;
  course: Course | null;
  arboxAccount: ArboxAccount | null;
}

const EMPTY_FORM = {
  id: '',
  name: '',
  campaignId: '',
  source: 'facebook',
  courseId: '',
  arboxAccountId: '',
  isActive: true,
};

export default function CampaignsPage() {
  const { t, formatSource, dateLocale } = useI18n();
  const { toasts, addToast, removeToast } = useToast();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [accounts, setAccounts] = useState<ArboxAccount[]>([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState('');

  const sourceOptions = useMemo(() => [
    { value: '', label: t('allLeadSources') },
    ...['facebook', 'website', 'manual', 'landing_page', 'rav_messer', 'other', 'unknown'].map(source => ({
      value: source,
      label: formatSource(source),
    })),
  ], [formatSource, t]);

  const courseOptions = useMemo(() => [
    { value: '', label: t('noCourse') },
    ...courses.map(course => ({
      value: course.id,
      label: course.isActive ? course.name : `${course.name} — ${t('inactive')}`,
    })),
  ], [courses, t]);

  const accountOptions = useMemo(() => [
    { value: '', label: t('noArboxAccountAssociation') },
    ...accounts.map(account => ({
      value: account.id,
      label: account.isActive ? account.name : `${account.name} — ${t('inactive')}`,
    })),
  ], [accounts, t]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const responses = await Promise.all([
        fetch('/api/campaigns', { cache: 'no-store' }),
        fetch('/api/courses', { cache: 'no-store' }),
        fetch('/api/arbox-accounts', { cache: 'no-store' }),
      ]);
      const [campaignResult, courseResult, accountResult] = await Promise.all(
        responses.map(response => response.json())
      );

      if (!responses[0].ok || !campaignResult.success) throw new Error('campaigns');
      setCampaigns(campaignResult.data ?? []);
      setCourses(courseResult.data ?? []);
      setAccounts(accountResult.data ?? []);
    } catch {
      addToast(t('failedToLoadCampaigns'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const resetForm = () => setForm(EMPTY_FORM);

  const editCampaign = (campaign: Campaign) => {
    setForm({
      id: campaign.id,
      name: campaign.name,
      campaignId: campaign.campaignId,
      source: campaign.source,
      courseId: campaign.courseId ?? '',
      arboxAccountId: campaign.arboxAccountId ?? '',
      isActive: campaign.isActive,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const saveCampaign = async () => {
    if (form.name.trim().length < 2) {
      addToast(t('campaignNameRequired'), 'error');
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(form.id ? `/api/campaigns/${form.id}` : '/api/campaigns', {
        method: form.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name,
          campaignId: form.campaignId,
          source: form.source,
          courseId: form.courseId || null,
          arboxAccountId: form.arboxAccountId || null,
          isActive: form.isActive,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        addToast(result.error || t('failedToSaveCampaign'), 'error');
        return;
      }

      addToast(form.id ? t('campaignUpdated') : t('campaignCreated'), 'success');
      resetForm();
      await fetchData();
    } catch {
      addToast(t('failedToSaveCampaign'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleCampaign = async (campaign: Campaign) => {
    try {
      const response = await fetch(`/api/campaigns/${campaign.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !campaign.isActive }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        addToast(result.error || t('failedToSaveCampaign'), 'error');
        return;
      }
      addToast(t('campaignStatusUpdated'), 'success');
      await fetchData();
    } catch {
      addToast(t('failedToSaveCampaign'), 'error');
    }
  };

  const deleteCampaign = async (campaign: Campaign) => {
    if (!window.confirm(t('confirmDeleteCampaign'))) return;
    setDeletingId(campaign.id);
    try {
      const response = await fetch(`/api/campaigns/${campaign.id}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok || !result.success) {
        addToast(result.error || t('failedToDeleteCampaign'), 'error');
        return;
      }
      if (form.id === campaign.id) resetForm();
      addToast(t('campaignDeleted'), 'success');
      await fetchData();
    } catch {
      addToast(t('failedToDeleteCampaign'), 'error');
    } finally {
      setDeletingId('');
    }
  };

  if (loading) return <div className="p-8 text-slate-400 text-sm">{t('loadingCampaigns')}</div>;

  return (
    <div className="p-8 max-w-7xl">
      <ToastContainer toasts={toasts} removeToast={removeToast} />

      <div className="mb-7">
        <h1 className="text-2xl font-bold text-slate-900">{t('campaignManagement')}</h1>
        <p className="text-sm text-slate-500 mt-1">{t('campaignManagementDescription')}</p>
      </div>

      <div className="space-y-7">
        <section className="bg-white rounded-xl border border-slate-200">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="font-semibold text-slate-900">
              {form.id ? t('editCampaign') : t('addCampaign')}
            </h2>
            <p className="text-xs text-slate-500 mt-1">{t('campaignFormDescription')}</p>
          </div>

          <div className="px-5 py-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            <FormInput
              label={t('campaignName')}
              name="managedCampaignName"
              value={form.name}
              onChange={name => setForm(current => ({ ...current, name }))}
              placeholder={t('managedCampaignNamePlaceholder')}
              required
            />
            <FormInput
              label={t('campaignId')}
              name="managedCampaignId"
              value={form.campaignId}
              onChange={campaignId => setForm(current => ({ ...current, campaignId }))}
              placeholder={t('campaignIdPlaceholder')}
              hint={t('managedCampaignIdHint')}
            />
            <Select
              label={t('source')}
              name="managedCampaignSource"
              value={form.source}
              onChange={source => setForm(current => ({ ...current, source }))}
              options={sourceOptions}
              required
            />
            <Select
              label={t('course')}
              name="managedCampaignCourse"
              value={form.courseId}
              onChange={courseId => setForm(current => ({ ...current, courseId }))}
              options={courseOptions}
              hint={t('managedCampaignCourseHint')}
            />
            <Select
              label={t('arboxAccount')}
              name="managedCampaignAccount"
              value={form.arboxAccountId}
              onChange={arboxAccountId => setForm(current => ({ ...current, arboxAccountId }))}
              options={accountOptions}
              hint={t('campaignArboxAccountHint')}
            />
            <Select
              label={t('status')}
              name="managedCampaignStatus"
              value={form.isActive ? 'active' : 'inactive'}
              onChange={value => setForm(current => ({ ...current, isActive: value === 'active' }))}
              options={[
                { value: 'active', label: t('active') },
                { value: 'inactive', label: t('inactive') },
              ]}
            />
          </div>

          <div className="px-5 pb-5 flex items-center gap-2">
            <Button onClick={saveCampaign} loading={saving}>
              {form.id ? t('save') : t('addCampaign')}
            </Button>
            {form.id && (
              <Button variant="secondary" onClick={resetForm}>{t('cancel')}</Button>
            )}
          </div>

          <div className="px-5 pb-5">
            <div className="rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-xs text-blue-800">
              {t('campaignRoutingUnaffectedHint')}
            </div>
          </div>
        </section>

        <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="font-semibold text-slate-900">{t('campaigns')}</h2>
            <p className="text-xs text-slate-500 mt-1">{t('campaignListDescription')}</p>
          </div>

          {campaigns.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-slate-400">{t('noCampaigns')}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100">
                    {[t('campaignName'), t('campaignId'), t('source'), t('course'), t('arboxAccount'), t('leads'), t('status'), t('created'), t('actions')].map(label => (
                      <th key={label} className="text-right px-4 py-2.5 text-xs font-medium text-slate-500 whitespace-nowrap">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {campaigns.map(campaign => (
                    <tr key={campaign.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">{campaign.name}</td>
                      <td className="px-4 py-3 text-slate-500 whitespace-nowrap" dir="ltr">{campaign.campaignId || '—'}</td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{formatSource(campaign.source)}</td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{campaign.course?.name || '—'}</td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{campaign.arboxAccount?.name || '—'}</td>
                      <td className="px-4 py-3">
                        <Link href={`/leads?managedCampaignId=${encodeURIComponent(campaign.id)}`} className="text-indigo-600 hover:underline">
                          {campaign.leadCount.toLocaleString()}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${campaign.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                          {campaign.isActive ? t('active') : t('inactive')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">
                        {new Date(campaign.createdAt).toLocaleDateString(dateLocale)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 whitespace-nowrap">
                          <Button size="sm" variant="secondary" onClick={() => editCampaign(campaign)}>
                            {t('edit')}
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => toggleCampaign(campaign)}>
                            {campaign.isActive ? t('deactivate') : t('activate')}
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            loading={deletingId === campaign.id}
                            onClick={() => deleteCampaign(campaign)}
                          >
                            {t('delete')}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
