'use client';

import { useEffect, useState } from 'react';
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
  _count: { leads: number; campaigns: number };
}

const EMPTY_COURSE = { id: '', name: '', isActive: true };

export default function CoursesPage() {
  const { t } = useI18n();
  const { toasts, addToast, removeToast } = useToast();
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseForm, setCourseForm] = useState(EMPTY_COURSE);
  const [loading, setLoading] = useState(true);
  const [savingCourse, setSavingCourse] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/courses', { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error('load-failed');
      setCourses(result.data ?? []);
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
              {[t('courseName'), t('campaigns'), t('leads'), t('status'), t('actions')].map(label => (
                <th key={label} className="text-right px-4 py-2.5 text-xs font-medium text-slate-500">{label}</th>
              ))}
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {courses.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-10 text-center text-slate-400">{t('noCourses')}</td></tr>
              ) : courses.map(course => (
                <tr key={course.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">{course.name}</td>
                  <td className="px-4 py-3 text-slate-600">{course._count.campaigns}</td>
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
    </div>
  );
}
