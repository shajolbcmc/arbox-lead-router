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
  _count: { leads: number; campaignMappings: number };
}

interface Campaign {
  id: string;
  name: string;
  campaignId: string;
  source: string;
  courseId: string | null;
  isActive: boolean;
  course: { id: string; name: string; isActive: boolean } | null;
}

interface Mapping {
  id: string;
  source: string;
  campaignId: string;
  campaignName: string;
  courseId: string;
  isActive: boolean;
  course: { id: string; name: string; isActive: boolean };
}

const EMPTY_COURSE = { id: '', name: '', isActive: true };
const EMPTY_MAPPING = {
  id: '',
  managedCampaignId: '',
  source: '',
  campaignId: '',
  campaignName: '',
  courseId: '',
  isActive: true,
};

export default function CoursesPage() {
  const { t, formatSource } = useI18n();
  const { toasts, addToast, removeToast } = useToast();
  const [courses, setCourses] = useState<Course[]>([]);
  const [mappings, setMappings] = useState<Mapping[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [courseForm, setCourseForm] = useState(EMPTY_COURSE);
  const [mappingForm, setMappingForm] = useState(EMPTY_MAPPING);
  const [loading, setLoading] = useState(true);
  const [savingCourse, setSavingCourse] = useState(false);
  const [savingMapping, setSavingMapping] = useState(false);
  const [deletingMappingId, setDeletingMappingId] = useState('');

  const courseOptions = useMemo(() => [
    { value: '', label: t('selectCourse') },
    ...courses.filter(course => course.isActive || course.id === mappingForm.courseId).map(course => ({
      value: course.id,
      label: course.isActive ? course.name : `${course.name} — ${t('inactive')}`,
    })),
  ], [courses, mappingForm.courseId, t]);

  const managedCampaignForMapping = (mapping: Mapping) => campaigns.find(campaign => {
    if (campaign.source !== mapping.source) return false;
    if (campaign.campaignId.trim()) {
      return campaign.campaignId.toLocaleLowerCase('en-US') === mapping.campaignId.toLocaleLowerCase('en-US');
    }
    return campaign.name.toLocaleLowerCase('en-US') === mapping.campaignName.toLocaleLowerCase('en-US');
  });

  const legacyOptionValue = mappingForm.id ? `legacy:${mappingForm.id}` : '';
  const selectedLegacyMapping = mappingForm.id
    ? mappings.find(mapping => mapping.id === mappingForm.id && !managedCampaignForMapping(mapping))
    : undefined;
  const campaignOptions = [
    { value: '', label: t('selectManagedCampaign') },
    ...campaigns
      .filter(campaign => campaign.isActive || campaign.id === mappingForm.managedCampaignId)
      .map(campaign => ({
        value: campaign.id,
        label: `${campaign.name}${campaign.campaignId ? ` — ${campaign.campaignId}` : ''} — ${formatSource(campaign.source)}`,
      })),
    ...(selectedLegacyMapping ? [{
      value: legacyOptionValue,
      label: `${selectedLegacyMapping.campaignName || selectedLegacyMapping.campaignId} — ${t('existingCampaignMapping')}`,
    }] : []),
  ];

  const fetchData = async () => {
    setLoading(true);
    try {
      const [coursesResponse, mappingsResponse, campaignsResponse] = await Promise.all([
        fetch('/api/courses', { cache: 'no-store' }),
        fetch('/api/course-mappings', { cache: 'no-store' }),
        fetch('/api/campaigns?includeLeadCounts=false', { cache: 'no-store' }),
      ]);
      const [coursesResult, mappingsResult, campaignsResult] = await Promise.all([
        coursesResponse.json(),
        mappingsResponse.json(),
        campaignsResponse.json(),
      ]);
      if (!coursesResponse.ok || !coursesResult.success || !mappingsResponse.ok || !mappingsResult.success) {
        throw new Error('load-failed');
      }
      setCourses(coursesResult.data ?? []);
      setMappings(mappingsResult.data ?? []);
      if (campaignsResponse.ok && campaignsResult.success) {
        setCampaigns(campaignsResult.data ?? []);
      } else {
        setCampaigns([]);
        addToast(t('failedToLoadCampaigns'), 'error');
      }
    } catch {
      addToast(t('failedToLoadCourses'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const saveCourse = async () => {
    if (courseForm.name.trim().length < 2) {
      addToast(t('courseNameRequired'), 'error');
      return;
    }
    setSavingCourse(true);
    try {
      const response = await fetch(courseForm.id ? `/api/courses/${courseForm.id}` : '/api/courses', {
        method: courseForm.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: courseForm.name, isActive: courseForm.isActive }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        addToast(result.error || t('failedToSaveCourse'), 'error');
        return;
      }
      addToast(courseForm.id ? t('courseUpdated') : t('courseCreated'), 'success');
      setCourseForm(EMPTY_COURSE);
      await fetchData();
    } catch {
      addToast(t('failedToSaveCourse'), 'error');
    } finally {
      setSavingCourse(false);
    }
  };

  const toggleCourse = async (course: Course) => {
    try {
      const response = await fetch(`/api/courses/${course.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !course.isActive }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        addToast(result.error || t('failedToSaveCourse'), 'error');
        return;
      }
      addToast(t('courseStatusUpdated'), 'success');
      await fetchData();
    } catch {
      addToast(t('failedToSaveCourse'), 'error');
    }
  };

  const handleManagedCampaignChange = (value: string) => {
    if (value.startsWith('legacy:')) {
      setMappingForm(current => ({ ...current, managedCampaignId: value }));
      return;
    }
    const campaign = campaigns.find(item => item.id === value);
    if (!campaign) {
      setMappingForm(current => ({ ...current, managedCampaignId: '', source: '', campaignId: '', campaignName: '' }));
      return;
    }
    setMappingForm(current => ({
      ...current,
      managedCampaignId: campaign.id,
      source: campaign.source,
      campaignId: campaign.campaignId,
      campaignName: campaign.name,
      courseId: campaign.courseId || current.courseId,
    }));
  };

  const saveMapping = async () => {
    if (!mappingForm.courseId || !mappingForm.managedCampaignId) {
      addToast(t('campaignMappingRequired'), 'error');
      return;
    }
    setSavingMapping(true);
    try {
      const response = await fetch(mappingForm.id ? `/api/course-mappings/${mappingForm.id}` : '/api/course-mappings', {
        method: mappingForm.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...mappingForm,
          managedCampaignId: mappingForm.managedCampaignId.startsWith('legacy:') ? '' : mappingForm.managedCampaignId,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        addToast(result.error || t('failedToSaveCampaignMapping'), 'error');
        return;
      }
      addToast(mappingForm.id ? t('campaignMappingUpdated') : t('campaignMappingCreated'), 'success');
      setMappingForm(EMPTY_MAPPING);
      await fetchData();
    } catch {
      addToast(t('failedToSaveCampaignMapping'), 'error');
    } finally {
      setSavingMapping(false);
    }
  };

  const toggleMapping = async (mapping: Mapping) => {
    try {
      const response = await fetch(`/api/course-mappings/${mapping.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !mapping.isActive }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        addToast(result.error || t('failedToSaveCampaignMapping'), 'error');
        return;
      }
      addToast(t('campaignMappingStatusUpdated'), 'success');
      await fetchData();
    } catch {
      addToast(t('failedToSaveCampaignMapping'), 'error');
    }
  };

  const deleteMapping = async (mapping: Mapping) => {
    if (!window.confirm(t('confirmDeleteCampaignMapping'))) return;
    setDeletingMappingId(mapping.id);
    try {
      const response = await fetch(`/api/course-mappings/${mapping.id}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok || !result.success) {
        addToast(result.error || t('failedToDeleteCampaignMapping'), 'error');
        return;
      }
      if (mappingForm.id === mapping.id) setMappingForm(EMPTY_MAPPING);
      addToast(t('campaignMappingDeleted'), 'success');
      await fetchData();
    } catch {
      addToast(t('failedToDeleteCampaignMapping'), 'error');
    } finally {
      setDeletingMappingId('');
    }
  };

  if (loading) return <div className="p-8 text-slate-400 text-sm">{t('loadingCourses')}</div>;

  return (
    <div className="p-8 max-w-6xl">
      <ToastContainer toasts={toasts} removeToast={removeToast} />

      <div className="mb-7">
        <Link href="/settings" className="text-sm text-slate-500 hover:text-slate-700">{t('backToSettings')}</Link>
        <h1 className="text-2xl font-bold text-slate-900 mt-3">{t('courseManagement')}</h1>
        <p className="text-sm text-slate-500 mt-1">{t('courseManagementDescription')}</p>
        <Link href="/campaigns" className="inline-block text-sm text-indigo-600 hover:underline mt-2">
          {t('manageCampaignsSeparately')}
        </Link>
      </div>

      <div className="space-y-7">
        <section className="bg-white rounded-xl border border-slate-200">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="font-semibold text-slate-900">{courseForm.id ? t('editCourse') : t('addCourse')}</h2>
            <p className="text-xs text-slate-500 mt-1">{t('courseFormDescription')}</p>
          </div>
          <div className="px-5 py-4 grid grid-cols-1 md:grid-cols-[1fr_180px_auto] gap-4 items-end">
            <FormInput
              label={t('courseName')}
              name="courseName"
              value={courseForm.name}
              onChange={name => setCourseForm(current => ({ ...current, name }))}
              placeholder={t('courseNamePlaceholder')}
              required
            />
            <Select
              label={t('status')}
              name="courseStatus"
              value={courseForm.isActive ? 'active' : 'inactive'}
              onChange={value => setCourseForm(current => ({ ...current, isActive: value === 'active' }))}
              options={[
                { value: 'active', label: t('active') },
                { value: 'inactive', label: t('inactive') },
              ]}
            />
            <div className="flex gap-2">
              <Button onClick={saveCourse} loading={savingCourse}>{courseForm.id ? t('save') : t('addCourse')}</Button>
              {courseForm.id && (
                <Button variant="secondary" onClick={() => setCourseForm(EMPTY_COURSE)}>{t('cancel')}</Button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto border-t border-slate-100">
            <table className="w-full text-sm">
              <thead><tr className="bg-slate-50 border-b border-slate-100">
                {[t('courseName'), t('campaignMappings'), t('leads'), t('status'), t('actions')].map(label => (
                  <th key={label} className="text-right px-4 py-2.5 text-xs font-medium text-slate-500">{label}</th>
                ))}
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {courses.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-10 text-center text-slate-400">{t('noCourses')}</td></tr>
                ) : courses.map(course => (
                  <tr key={course.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">{course.name}</td>
                    <td className="px-4 py-3 text-slate-600">{course._count.campaignMappings}</td>
                    <td className="px-4 py-3 text-slate-600">{course._count.leads}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-1 rounded-full ${course.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                        {course.isActive ? t('active') : t('inactive')}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <Button size="sm" variant="secondary" onClick={() => setCourseForm({ id: course.id, name: course.name, isActive: course.isActive })}>{t('edit')}</Button>
                        <Button size="sm" variant="ghost" onClick={() => toggleCourse(course)}>{course.isActive ? t('deactivate') : t('activate')}</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white rounded-xl border border-slate-200">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="font-semibold text-slate-900">{mappingForm.id ? t('editCampaignMapping') : t('campaignCourseMapping')}</h2>
            <p className="text-xs text-slate-500 mt-1">{t('campaignCourseMappingDescription')}</p>
          </div>
          <div className="px-5 py-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            <Select
              label={t('campaign')}
              name="mappingCampaign"
              value={mappingForm.managedCampaignId}
              onChange={handleManagedCampaignChange}
              options={campaignOptions}
              hint={t('campaignMappingManagedHint')}
              required
            />
            <Select
              label={t('course')}
              name="mappingCourse"
              value={mappingForm.courseId}
              onChange={courseId => setMappingForm(current => ({ ...current, courseId }))}
              options={courseOptions}
              required
            />
            <Select
              label={t('status')}
              name="mappingStatus"
              value={mappingForm.isActive ? 'active' : 'inactive'}
              onChange={value => setMappingForm(current => ({ ...current, isActive: value === 'active' }))}
              options={[
                { value: 'active', label: t('active') },
                { value: 'inactive', label: t('inactive') },
              ]}
            />
            <div className="flex items-end gap-2">
              <Button onClick={saveMapping} loading={savingMapping}>{mappingForm.id ? t('save') : t('addMapping')}</Button>
              {mappingForm.id && (
                <Button variant="secondary" onClick={() => setMappingForm(EMPTY_MAPPING)}>{t('cancel')}</Button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto border-t border-slate-100">
            <table className="w-full text-sm">
              <thead><tr className="bg-slate-50 border-b border-slate-100">
                {[t('source'), t('campaignId'), t('campaignName'), t('course'), t('status'), t('actions')].map(label => (
                  <th key={label} className="text-right px-4 py-2.5 text-xs font-medium text-slate-500">{label}</th>
                ))}
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {mappings.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-400">{t('noCampaignMappings')}</td></tr>
                ) : mappings.map(mapping => (
                  <tr key={mapping.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-slate-600">{mapping.source ? formatSource(mapping.source) : t('allLeadSources')}</td>
                    <td className="px-4 py-3 text-slate-600" dir="ltr">{mapping.campaignId || '—'}</td>
                    <td className="px-4 py-3 text-slate-600">{mapping.campaignName || '—'}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{mapping.course.name}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-1 rounded-full ${mapping.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                        {mapping.isActive ? t('active') : t('inactive')}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <Button size="sm" variant="secondary" onClick={() => {
                          const managedCampaign = managedCampaignForMapping(mapping);
                          setMappingForm({
                            id: mapping.id,
                            managedCampaignId: managedCampaign?.id || `legacy:${mapping.id}`,
                            source: mapping.source,
                            campaignId: mapping.campaignId,
                            campaignName: mapping.campaignName,
                            courseId: mapping.courseId,
                            isActive: mapping.isActive,
                          });
                        }}>{t('edit')}</Button>
                        <Button size="sm" variant="ghost" onClick={() => toggleMapping(mapping)}>{mapping.isActive ? t('deactivate') : t('activate')}</Button>
                        <Button size="sm" variant="danger" loading={deletingMappingId === mapping.id} onClick={() => deleteMapping(mapping)}>{t('delete')}</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
