// app/leads/[id]/page.tsx
'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import StatusBadge from '@/components/ui/StatusBadge';
import Button from '@/components/ui/Button';
import ToastContainer, { useToast } from '@/components/ui/ToastContainer';
import { useI18n } from '@/lib/i18n/useI18n';

interface LeadEvent {
  id: string;
  step: string;
  status: string;
  message: string;
  metadata: string;
  createdAt: string;
}

interface LeadNote {
  id: string;
  content: string;
  createdAt: string;
}

interface Lead {
  id: string;
  fullName: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  source: string;
  campaignId: string;
  campaignName: string;
  formId: string;
  formName: string;
  city: string;
  selectedBranch: string;
  resolvedArboxAccountName: string;
  resolvedBranchId: string;
  resolvedBranchName: string;
  resolvedAssigneeId: string;
  resolvedAssigneeName: string;
  resolvedSourceId: string;
  resolvedSourceName: string;
  resolvedStatusId: string;
  resolvedStatusName: string;
  routingRuleName: string;
  purchased: boolean;
  purchaseStatus: string;
  purchaseAmount: string | null;
  courseId: string | null;
  courseName: string;
  message: string;
  status: string;
  errorMessage: string;
  arboxResponse: string;
  rawPayload: string;
  createdAt: string;
  updatedAt: string;
  events: LeadEvent[];
  notes: LeadNote[];
}

interface Course {
  id: string;
  name: string;
  isActive: boolean;
}

const EVENT_COLORS: Record<string, string> = {
  passed: 'bg-emerald-100 text-emerald-700',
  sent: 'bg-emerald-100 text-emerald-700',
  success: 'bg-emerald-100 text-emerald-700',
  resolved: 'bg-blue-100 text-blue-700',
  failed: 'bg-red-100 text-red-700',
  invalid: 'bg-slate-100 text-slate-600',
  duplicate: 'bg-amber-100 text-amber-700',
  warn: 'bg-amber-100 text-amber-700',
};

export default function LeadDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [lead, setLead] = useState<Lead | null>(null);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [savingPurchase, setSavingPurchase] = useState(false);
  const [purchaseStatus, setPurchaseStatus] = useState('in_progress');
  const [purchaseAmount, setPurchaseAmount] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [savingCourse, setSavingCourse] = useState(false);
  const [showRaw, setShowRaw] = useState(false);
  const { toasts, addToast, removeToast } = useToast();
  const { t, formatSource, formatStatus, formatOperationalMessage, dateLocale } = useI18n();

  const STEP_LABELS: Record<string, string> = {
    validate: t('validation'),
    'duplicate-check': t('duplicateCheck'),
    routing: t('routing'),
    'arbox-send': t('arboxSubmission'),
    'sheets-log': t('sheetsLog'),
    'email-notification': t('emailNotification'),
    retry: t('retry'),
    course: t('course'),
  };

  const fetchLead = () => {
    fetch(`/api/leads/${id}`)
      .then(r => r.json())
      .then(d => {
        setLead(d.data);
        setPurchaseStatus(d.data?.purchaseStatus ?? (d.data?.purchased ? 'purchased' : 'in_progress'));
        setPurchaseAmount(d.data?.purchaseAmount ?? '');
        setSelectedCourseId(d.data?.courseId ?? '');
        setLoading(false);
      })
      .catch(() => setLoading(false));
  };

  useEffect(() => {
    fetchLead();
    fetch('/api/courses', { cache: 'no-store' })
      .then(response => response.json())
      .then(result => setCourses(result.data ?? []))
      .catch(() => setCourses([]));
  }, [id]);

  const handleRetry = async () => {
    setRetrying(true);
    const res = await fetch(`/api/leads/${id}/retry`, { method: 'POST' });
    const data = await res.json();
    if (data.success) {
      addToast(t('leadResent'), 'success');
      fetchLead();
    } else {
      addToast(formatOperationalMessage(data.message || t('retryFailed')), 'error');
    }
    setRetrying(false);
  };

  const handlePurchaseSave = async () => {
    const normalizedAmount = purchaseAmount.trim();
    if (purchaseStatus === 'purchased' && normalizedAmount && !/^\d{1,12}(?:\.\d{1,2})?$/.test(normalizedAmount)) {
      addToast(t('invalidPurchaseAmount'), 'error');
      return;
    }

    setSavingPurchase(true);
    try {
      const response = await fetch(`/api/leads/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purchaseStatus,
          purchaseAmount: purchaseStatus === 'purchased' ? normalizedAmount || null : null,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        addToast(result.error || t('purchaseUpdateFailed'), 'error');
        return;
      }

      setLead(current => current ? { ...current, ...result.data } : current);
      setPurchaseStatus(result.data.purchaseStatus ?? (result.data.purchased ? 'purchased' : 'in_progress'));
      setPurchaseAmount(result.data.purchaseAmount ?? '');
      addToast(t('purchaseUpdated'), 'success');
    } catch {
      addToast(t('purchaseUpdateFailed'), 'error');
    } finally {
      setSavingPurchase(false);
    }
  };

  const handleAddNote = async () => {
    const content = noteDraft.trim();
    if (!content) {
      addToast(t('noteRequired'), 'error');
      return;
    }

    setSavingNote(true);
    try {
      const response = await fetch(`/api/leads/${id}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        addToast(result.error || t('noteAddFailed'), 'error');
        return;
      }

      setLead(current => current ? {
        ...current,
        notes: [result.data, ...(current.notes ?? [])],
      } : current);
      setNoteDraft('');
      addToast(t('noteAdded'), 'success');
    } catch {
      addToast(t('noteAddFailed'), 'error');
    } finally {
      setSavingNote(false);
    }
  };

  const handleCourseSave = async () => {
    setSavingCourse(true);
    try {
      const response = await fetch(`/api/leads/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: selectedCourseId || null }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        addToast(result.error || t('courseUpdateFailed'), 'error');
        return;
      }
      setLead(current => current ? { ...current, ...result.data } : current);
      setSelectedCourseId(result.data.courseId ?? '');
      addToast(t('courseUpdatedForLead'), 'success');
    } catch {
      addToast(t('courseUpdateFailed'), 'error');
    } finally {
      setSavingCourse(false);
    }
  };

  if (loading) return <div className="p-8 text-slate-400 text-sm">{t('loadingLead')}</div>;
  if (!lead)   return <div className="p-8 text-red-500 text-sm">{t('leadNotFound')}</div>;

  const parseJson = (str: string) => {
    try { return JSON.stringify(JSON.parse(str), null, 2); }
    catch { return str; }
  };

  return (
    <div className="p-8">
      <ToastContainer toasts={toasts} removeToast={removeToast} />

      {/* Back + header */}
      <div className="mb-6">
        <Link href="/leads" className="text-sm text-slate-500 hover:text-slate-700">{t('backToLeads')}</Link>
        <div className="flex items-start justify-between mt-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{lead.fullName}</h1>
            <p className="text-slate-500 text-sm mt-0.5">{lead.email} · {lead.phone}</p>
          </div>
          <div className="flex items-center gap-3">
            <StatusBadge status={lead.status} size="md" />
            {lead.status === 'failed' && (
              <Button onClick={handleRetry} loading={retrying} size="sm">
                {t('retrySubmission')}
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Lead info */}
        <div className="lg:col-span-2 space-y-5">

          {/* Core fields */}
          <div className="bg-white rounded-xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100">
              <h2 className="font-semibold text-slate-900">{t('leadDetails')}</h2>
            </div>
            <div className="px-5 py-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
              {[
                { label: t('fullName'),       value: lead.fullName },
                { label: t('phone'),          value: lead.phone },
                { label: t('email'),          value: lead.email },
                { label: t('source'),         value: formatSource(lead.source) },
                { label: t('course'),         value: lead.courseName || '—' },
                { label: t('city'),           value: lead.city || '—' },
                { label: t('campaign'),       value: lead.campaignName || '—' },
                { label: t('form'),           value: lead.formName || '—' },
                { label: t('selectedBranch'), value: lead.selectedBranch || '—' },
                { label: t('arboxAccount'), value: lead.resolvedArboxAccountName || '—' },
                { label: t('resolvedBranch'), value: lead.resolvedBranchName ? `${lead.resolvedBranchName} (${lead.resolvedBranchId})` : '—' },
                { label: t('resolvedTeamMember'), value: lead.resolvedAssigneeId ? `${lead.resolvedAssigneeName || '—'} (${lead.resolvedAssigneeId})` : '—' },
                { label: t('resolvedLeadSource'), value: lead.resolvedSourceId ? `${lead.resolvedSourceName || '—'} (${lead.resolvedSourceId})` : '—' },
                { label: t('resolvedLeadStatus'), value: lead.resolvedStatusId ? `${lead.resolvedStatusName || '—'} (${lead.resolvedStatusId})` : '—' },
                { label: t('matchedRule'), value: lead.routingRuleName === 'default' ? 'ברירת מחדל' : lead.routingRuleName === 'retry-saved-destination' ? 'יעד שמור' : lead.routingRuleName || '—' },
                { label: t('message'),        value: lead.message || '—' },
              ].map(f => (
                <div key={f.label}>
                  <span className="text-xs font-medium text-slate-400 uppercase tracking-wide">{f.label}</span>
                  <p className="text-slate-800 mt-0.5 break-all">{f.value}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100">
              <h2 className="font-semibold text-slate-900">{t('leadCourse')}</h2>
            </div>
            <div className="px-5 py-4 flex flex-col sm:flex-row gap-3 sm:items-end">
              <label className="text-sm text-slate-700 flex-1">
                <span className="block text-xs font-medium text-slate-500 mb-1">{t('course')}</span>
                <select
                  value={selectedCourseId}
                  onChange={event => setSelectedCourseId(event.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-200"
                >
                  <option value="">{t('noCourse')}</option>
                  {courses.map(course => (
                    <option
                      key={course.id}
                      value={course.id}
                      disabled={!course.isActive && course.id !== lead.courseId}
                    >
                      {course.isActive ? course.name : `${course.name} — ${t('inactive')}`}
                    </option>
                  ))}
                </select>
                <span className="mt-1 block text-xs text-slate-400">{t('leadCourseHint')}</span>
              </label>
              <Button onClick={handleCourseSave} loading={savingCourse} size="sm">{t('saveCourseForLead')}</Button>
            </div>
          </div>

          {/* Purchase details */}
          <div className="bg-white rounded-xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100">
              <h2 className="font-semibold text-slate-900">{t('purchaseDetails')}</h2>
            </div>
            <div className="px-5 py-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="text-sm text-slate-700">
                  <span className="block text-xs font-medium text-slate-500 mb-1">{t('purchase')}</span>
                  <select
                    value={purchaseStatus}
                    onChange={event => {
                      const nextStatus = event.target.value;
                      setPurchaseStatus(nextStatus);
                      if (nextStatus !== 'purchased') setPurchaseAmount('');
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-200"
                  >
                    <option value="in_progress">{t('purchaseInProgress')}</option>
                    <option value="purchased">{t('purchasePurchased')}</option>
                    <option value="not_relevant">{t('purchaseNotRelevant')}</option>
                  </select>
                </label>

                <label className="text-sm text-slate-700">
                  <span className="block text-xs font-medium text-slate-500 mb-1">{t('purchaseAmount')}</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={purchaseAmount}
                    onChange={event => setPurchaseAmount(event.target.value)}
                    disabled={purchaseStatus !== 'purchased'}
                    placeholder="0.00"
                    dir="ltr"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:bg-slate-50 disabled:text-slate-400"
                  />
                  <span className="mt-1 block text-xs text-slate-400">{t('purchaseAmountHint')}</span>
                </label>
              </div>

              <div className="mt-4 flex justify-end">
                <Button onClick={handlePurchaseSave} loading={savingPurchase} size="sm">
                  {t('savePurchase')}
                </Button>
              </div>
            </div>
          </div>

          {/* Internal notes */}
          <div className="bg-white rounded-xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100">
              <h2 className="font-semibold text-slate-900">{t('internalNotes')}</h2>
              <p className="text-xs text-slate-400 mt-1">{t('internalNotesHint')}</p>
            </div>
            <div className="px-5 py-4">
              <textarea
                value={noteDraft}
                onChange={event => setNoteDraft(event.target.value)}
                placeholder={t('notePlaceholder')}
                rows={3}
                maxLength={4000}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm resize-y focus:outline-none focus:ring-2 focus:ring-indigo-200"
              />
              <div className="mt-3 flex justify-end">
                <Button onClick={handleAddNote} loading={savingNote} size="sm">
                  {t('addNote')}
                </Button>
              </div>

              <div className="mt-4 border-t border-slate-100 pt-4">
                {(lead.notes ?? []).length === 0 ? (
                  <p className="text-sm text-slate-400">{t('noInternalNotes')}</p>
                ) : (
                  <div className="space-y-3">
                    {(lead.notes ?? []).map(note => (
                      <div key={note.id} className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-3">
                        <p className="text-sm text-slate-700 whitespace-pre-wrap break-words">{note.content}</p>
                        <p className="text-xs text-slate-400 mt-2">
                          {new Date(note.createdAt).toLocaleString(dateLocale)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Error message */}
          {lead.errorMessage && (
            <div className="bg-red-50 border border-red-200 rounded-xl px-5 py-4">
              <h3 className="text-sm font-semibold text-red-800 mb-1">{t('error')}</h3>
              <p className="text-sm text-red-700">{formatOperationalMessage(lead.errorMessage)}</p>
            </div>
          )}

          {/* Arbox response */}
          {lead.arboxResponse && lead.arboxResponse !== '{}' && (
            <div className="bg-white rounded-xl border border-slate-200">
              <div className="px-5 py-4 border-b border-slate-100">
                <h2 className="font-semibold text-slate-900">{t('arboxResponse')}</h2>
              </div>
              <pre className="px-5 py-4 text-xs text-slate-700 overflow-x-auto font-mono bg-slate-50 rounded-b-xl">
                {parseJson(lead.arboxResponse)}
              </pre>
            </div>
          )}

          {/* Raw payload */}
          <div className="bg-white rounded-xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="font-semibold text-slate-900">{t('rawPayload')}</h2>
              <button
                onClick={() => setShowRaw(r => !r)}
                className="text-xs text-slate-500 hover:text-slate-700 border border-slate-200 px-2 py-1 rounded"
              >
                {showRaw ? t('hide') : t('show')}
              </button>
            </div>
            {showRaw && (
              <pre className="px-5 py-4 text-xs text-slate-700 overflow-x-auto font-mono bg-slate-50 rounded-b-xl max-h-72">
                {parseJson(lead.rawPayload)}
              </pre>
            )}
          </div>
        </div>

        {/* Right: Event timeline */}
        <div>
          <div className="bg-white rounded-xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-100">
              <h2 className="font-semibold text-slate-900">{t('processingTimeline')}</h2>
            </div>
            <div className="px-5 py-4">
              {lead.events.length === 0 ? (
                <p className="text-sm text-slate-400">{t('noEventsLogged')}</p>
              ) : (
                <ol className="relative border-l border-slate-200 space-y-4 ml-2">
                  {lead.events.map(ev => (
                    <li key={ev.id} className="ml-4">
                      <div className="absolute -left-1.5 w-3 h-3 rounded-full border-2 border-white bg-slate-300 mt-1.5" />
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="text-xs font-semibold text-slate-700">
                          {STEP_LABELS[ev.step] ?? (ev.step === 'csv-import' ? t('importCsv') : ev.step)}
                        </span>
                        <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${EVENT_COLORS[ev.status] ?? 'bg-slate-100 text-slate-600'}`}>
                          {formatStatus(ev.status)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">{formatOperationalMessage(ev.message)}</p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {new Date(ev.createdAt).toLocaleTimeString(dateLocale)}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>

          {/* Meta */}
          <div className="mt-4 bg-white rounded-xl border border-slate-200 px-5 py-4 text-xs text-slate-500 space-y-1">
            <div>ID: <code className="font-mono text-slate-700">{lead.id}</code></div>
            <div>{t('created')}: {new Date(lead.createdAt).toLocaleString(dateLocale)}</div>
            <div>{t('updated')}: {new Date(lead.updatedAt).toLocaleString(dateLocale)}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
