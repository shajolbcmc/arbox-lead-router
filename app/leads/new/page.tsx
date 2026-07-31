'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import FormInput from '@/components/ui/FormInput';
import Select from '@/components/ui/Select';
import TextArea from '@/components/ui/TextArea';
import Button from '@/components/ui/Button';
import ToastContainer, { useToast } from '@/components/ui/ToastContainer';
import { useI18n } from '@/lib/i18n/useI18n';

interface ArboxAccount {
  id: string;
  name: string;
  isActive: boolean;
  isDefault: boolean;
}

interface Branch {
  id: string;
  name: string;
  arboxBranchId: string;
  arboxAccountId: string;
  isActive: boolean;
}

interface Course {
  id: string;
  name: string;
  isActive: boolean;
}

interface LookupItem {
  id: string;
  name: string;
  locationId?: string;
  active?: string;
  raw?: Record<string, unknown>;
}

interface LookupSection {
  key: string;
  success: boolean;
  message?: string;
  items: LookupItem[];
}

const INITIAL = {
  fullName: '',
  phone: '',
  email: '',
  source: 'manual',
  campaignName: '',
  formName: '',
  city: '',
  selectedBranch: '',
  message: '',
  arboxAccountId: '',
  branchId: '',
  assigneeId: '',
  sourceId: '',
  statusId: '',
  courseId: '',
};

export default function NewLeadPage() {
  const router = useRouter();
  const { toasts, addToast, removeToast } = useToast();
  const { t, formatStatus, formatOperationalMessage } = useI18n();
  const [form, setForm] = useState(INITIAL);
  const [accounts, setAccounts] = useState<ArboxAccount[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [lookups, setLookups] = useState<LookupSection[]>([]);
  const [loading, setLoading] = useState(false);
  const [destinationLoading, setDestinationLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const lookupRequestRef = useRef(0);

  const sourceOptions = useMemo(() => [
    { value: 'manual',       label: t('sourceManual') },
    { value: 'facebook',     label: t('sourceFacebook') },
    { value: 'website',      label: t('sourceWebsite') },
    { value: 'landing_page', label: t('sourceLandingPage') },
    { value: 'unknown',      label: t('sourceUnknown') },
  ], [t]);

  const activeAccounts = accounts.filter(account => account.isActive);
  const accountOptions = [
    { value: '', label: t('selectArboxAccount') },
    ...activeAccounts.map(account => ({
      value: account.id,
      label: account.isDefault ? `${account.name} — ${t('defaultAccount')}` : account.name,
    })),
  ];

  const accountBranches = branches.filter(
    branch => branch.isActive && branch.arboxAccountId === form.arboxAccountId
  );
  const branchOptions = [
    { value: '', label: t('selectArboxBranch') },
    ...accountBranches.map(branch => ({
      value: branch.id,
      label: `${branch.name} — ${branch.arboxBranchId}`,
    })),
  ];

  const selectedBranch = branches.find(branch => branch.id === form.branchId);
  const selectedLocationId = selectedBranch?.arboxBranchId || '';
  const users = lookups.find(section => section.key === 'users')?.items ?? [];
  const arboxSources = lookups.find(section => section.key === 'sources')?.items ?? [];
  const statuses = lookups.find(section => section.key === 'statuses')?.items ?? [];

  const staffOptions = [
    {
      value: '',
      label: !form.branchId
        ? t('selectBranchFirst')
        : destinationLoading
          ? t('loadingArboxOptions')
          : t('selectTeamMember'),
    },
    ...users
      .filter(user => {
        const locationId = user.locationId || String(user.raw?.location_id ?? '');
        const active = String(user.active ?? user.raw?.active ?? '').toLowerCase();
        return locationId === selectedLocationId
          && !['0', 'false', 'inactive'].includes(active);
      })
      .map(user => ({ value: user.id, label: `${user.name} — ${user.id}` })),
  ];

  const arboxSourceOptions = [
    { value: '', label: t('useAccountDefault') },
    ...arboxSources.map(source => ({ value: source.id, label: `${source.name} — ${source.id}` })),
  ];
  const statusOptions = [
    { value: '', label: t('useAccountDefault') },
    ...statuses.map(status => ({ value: status.id, label: `${status.name} — ${status.id}` })),
  ];
  const courseOptions = [
    { value: '', label: t('automaticCourseFromCampaign') },
    ...courses.filter(course => course.isActive).map(course => ({ value: course.id, label: course.name })),
  ];

  useEffect(() => {
    const fetchInitialData = async () => {
      setInitialLoading(true);
      try {
        const [accountsResponse, branchesResponse, coursesResponse] = await Promise.all([
          fetch('/api/arbox-accounts', { cache: 'no-store' }),
          fetch('/api/branches', { cache: 'no-store' }),
          fetch('/api/courses', { cache: 'no-store' }),
        ]);
        const [accountsData, branchesData, coursesData] = await Promise.all([
          accountsResponse.json(),
          branchesResponse.json(),
          coursesResponse.json(),
        ]);

        if (!accountsResponse.ok || !accountsData.success || !branchesResponse.ok || !branchesData.success || !coursesResponse.ok || !coursesData.success) {
          throw new Error('load-failed');
        }

        setAccounts(accountsData.data ?? []);
        setBranches(branchesData.data ?? []);
        setCourses(coursesData.data ?? []);
      } catch {
        addToast(t('failedToLoadManualDestination'), 'error');
      } finally {
        setInitialLoading(false);
      }
    };

    fetchInitialData();
  }, [addToast, t]);

  const fetchLookups = async (accountId: string) => {
    const requestId = ++lookupRequestRef.current;
    if (!accountId) {
      setLookups([]);
      setDestinationLoading(false);
      return;
    }

    setDestinationLoading(true);
    setLookups([]);
    try {
      const response = await fetch('/api/arbox/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId, scope: 'destination' }),
      });
      const data = await response.json();
      if (requestId !== lookupRequestRef.current) return;
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'lookup-failed');
      }
      setLookups(data.sections ?? []);
    } catch {
      if (requestId === lookupRequestRef.current) {
        addToast(t('failedToLoadArboxOptions'), 'error');
      }
    } finally {
      if (requestId === lookupRequestRef.current) {
        setDestinationLoading(false);
      }
    }
  };

  const set = (key: keyof typeof INITIAL) => (value: string) => {
    setForm(current => ({ ...current, [key]: value }));
  };

  const handleAccountChange = (accountId: string) => {
    setForm(current => ({
      ...current,
      arboxAccountId: accountId,
      branchId: '',
      assigneeId: '',
      sourceId: '',
      statusId: '',
    }));
    fetchLookups(accountId);
  };

  const handleBranchChange = (branchId: string) => {
    setForm(current => ({ ...current, branchId, assigneeId: '' }));
  };

  const handleSubmit = async () => {
    if (!form.fullName || !form.phone || !form.email) {
      addToast(t('namePhoneEmailRequired'), 'error');
      return;
    }
    if (!form.arboxAccountId || !form.branchId || !form.assigneeId) {
      addToast(t('manualDestinationRequired'), 'error');
      return;
    }
    if (destinationLoading) {
      addToast(t('waitForArboxOptions'), 'warning');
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
        addToast(formatOperationalMessage(data.error || t('submissionFailed')), 'error');
      }
    } catch {
      addToast(t('networkErrorTryAgain'), 'error');
    } finally {
      setLoading(false);
    }
  };

  const selectedStaffCount = staffOptions.length - 1;
  const staffHint = !form.branchId
    ? t('selectBranchFirst')
    : !destinationLoading && selectedStaffCount === 0
      ? t('noStaffForSelectedBranch')
      : t('staffFilteredByBranch');

  return (
    <div className="p-8 max-w-2xl">
      <ToastContainer toasts={toasts} removeToast={removeToast} />

      <div className="mb-6">
        <Link href="/leads" className="text-sm text-slate-500 hover:text-slate-700">{t('backToLeads')}</Link>
        <h1 className="text-2xl font-bold text-slate-900 mt-3">{t('newLead')}</h1>
        <p className="text-slate-500 text-sm mt-0.5">{t('manualLeadDescription')}</p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200">
        <div className="px-6 py-5 border-b border-slate-100">
          <h2 className="font-semibold text-slate-900">{t('leadInformation')}</h2>
        </div>
        <div className="px-6 py-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <FormInput label={t('fullName')} name="fullName" value={form.fullName} onChange={set('fullName')} required placeholder="ישראל ישראלי" />
            </div>
            <FormInput label={t('phone')} name="phone" value={form.phone} onChange={set('phone')} required placeholder="+972501234567" hint={t('includeCountryCode')} />
            <FormInput label={t('email')} name="email" type="email" value={form.email} onChange={set('email')} required placeholder="name@example.com" />
          </div>

          <Select label={t('source')} name="source" value={form.source} onChange={set('source')} options={sourceOptions} />

          <Select
            label={t('course')}
            name="courseId"
            value={form.courseId}
            onChange={set('courseId')}
            options={courseOptions}
            hint={t('manualCourseHint')}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormInput label={t('campaignName')} name="campaignName" value={form.campaignName} onChange={set('campaignName')} placeholder="קמפיין קיץ" />
            <FormInput label={t('formName')} name="formName" value={form.formName} onChange={set('formName')} placeholder="טופס יצירת קשר ראשי" />
            <FormInput label={t('city')} name="city" value={form.city} onChange={set('city')} placeholder="תל אביב" />
            <FormInput label={t('selectedBranch')} name="selectedBranch" value={form.selectedBranch} onChange={set('selectedBranch')} placeholder="סניף תל אביב" hint={t('usersOwnSelection')} />
          </div>

          <TextArea label={t('message')} name="message" value={form.message} onChange={set('message')} placeholder={t('optionalNotesPlaceholder')} rows={3} />
        </div>

        <div className="px-6 py-5 border-t border-slate-100 space-y-4">
          <div>
            <h2 className="font-semibold text-slate-900">{t('arboxDestination')}</h2>
            <p className="text-xs text-slate-500 mt-1">{t('manualDestinationHint')}</p>
          </div>

          <Select
            label={t('arboxAccount')}
            name="arboxAccountId"
            value={form.arboxAccountId}
            onChange={handleAccountChange}
            options={initialLoading ? [{ value: '', label: t('loadingArboxAccounts') }] : accountOptions}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label={t('branch')}
              name="branchId"
              value={form.branchId}
              onChange={handleBranchChange}
              options={form.arboxAccountId ? branchOptions : [{ value: '', label: t('selectArboxAccountFirst') }]}
              required
            />
            <Select
              label={t('targetTeamMember')}
              name="assigneeId"
              value={form.assigneeId}
              onChange={set('assigneeId')}
              options={staffOptions}
              hint={staffHint}
              required
            />
            <Select
              label={t('leadSource')}
              name="sourceId"
              value={form.sourceId}
              onChange={set('sourceId')}
              options={destinationLoading ? [{ value: '', label: t('loadingArboxOptions') }] : arboxSourceOptions}
              hint={t('optionalAccountDefaultHint')}
            />
            <Select
              label={t('initialLeadStatus')}
              name="statusId"
              value={form.statusId}
              onChange={set('statusId')}
              options={destinationLoading ? [{ value: '', label: t('loadingArboxOptions') }] : statusOptions}
              hint={t('optionalAccountDefaultHint')}
            />
          </div>

          {form.arboxAccountId && accountBranches.length === 0 && (
            <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              {t('noBranchesForSelectedAccount')}
            </p>
          )}

          <div className="pt-2 flex gap-3">
            <Button onClick={handleSubmit} loading={loading} disabled={initialLoading || destinationLoading} size="md">
              {t('submitLead')}
            </Button>
            <Button variant="secondary" onClick={() => router.push('/leads')} disabled={loading}>
              {t('cancel')}
            </Button>
          </div>

          <p className="text-xs text-slate-400">{t('manualLeadPipelineNote')}</p>
        </div>
      </div>
    </div>
  );
}
