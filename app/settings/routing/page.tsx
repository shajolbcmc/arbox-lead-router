// app/settings/routing/page.tsx
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Button from '@/components/ui/Button';
import FormInput from '@/components/ui/FormInput';
import Select from '@/components/ui/Select';
import ToastContainer, { useToast } from '@/components/ui/ToastContainer';

interface Branch { id: string; name: string; arboxBranchId: string; isActive: boolean; }
interface RoutingRule {
  id: string;
  name: string;
  priority: number;
  field: string;
  operator: string;
  value: string;
  branchId: string;
  isActive: boolean;
  branch: Branch;
  createdAt: string;
}

const FIELD_OPTIONS = [
  { value: 'source',          label: 'Source (facebook/website/manual)' },
  { value: 'campaign_name',   label: 'Campaign Name' },
  { value: 'form_name',       label: 'Form Name' },
  { value: 'city',            label: 'City' },
  { value: 'selected_branch', label: 'Selected Branch (user input)' },
];

const OPERATOR_OPTIONS = [
  { value: 'equals',      label: 'Equals (exact match)' },
  { value: 'contains',    label: 'Contains' },
  { value: 'starts_with', label: 'Starts With' },
  { value: 'regex',       label: 'Regex' },
];

const EMPTY_FORM = {
  name: '', priority: '0', field: 'campaign_name',
  operator: 'contains', value: '', branchId: '', isActive: true,
};

export default function RoutingPage() {
  const { toasts, addToast, removeToast } = useToast();
  const [rules, setRules] = useState<RoutingRule[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<RoutingRule | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const fetchAll = () => {
    setLoading(true);
    Promise.all([
      fetch('/api/routing-rules').then(r => r.json()),
      fetch('/api/branches').then(r => r.json()),
    ]).then(([rulesData, branchData]) => {
      setRules(rulesData.data ?? []);
      setBranches(branchData.data ?? []);
      setLoading(false);
    }).catch(() => setLoading(false));
  };

  useEffect(() => { fetchAll(); }, []);

  const branchOptions = branches
    .filter(b => b.isActive)
    .map(b => ({ value: b.id, label: `${b.name} (${b.arboxBranchId})` }));

  const set = (key: string) => (val: string) => setForm(f => ({ ...f, [key]: val }));

  const openAdd = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, branchId: branchOptions[0]?.value ?? '' });
    setShowForm(true);
  };

  const openEdit = (r: RoutingRule) => {
    setEditing(r);
    setForm({
      name: r.name,
      priority: String(r.priority),
      field: r.field,
      operator: r.operator,
      value: r.value,
      branchId: r.branchId,
      isActive: r.isActive,
    });
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!form.name || !form.value || !form.branchId) {
      addToast('Name, value, and target branch are required.', 'error');
      return;
    }
    setSaving(true);
    try {
      const url = editing ? `/api/routing-rules/${editing.id}` : '/api/routing-rules';
      const method = editing ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (data.success) {
        addToast(editing ? 'Rule updated.' : 'Rule added.', 'success');
        setShowForm(false);
        fetchAll();
      } else {
        addToast(data.error || 'Failed to save rule.', 'error');
      }
    } catch {
      addToast('Network error.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Delete rule "${name}"?`)) return;
    await fetch(`/api/routing-rules/${id}`, { method: 'DELETE' });
    addToast('Rule deleted.', 'info');
    fetchAll();
  };

  const handleToggle = async (r: RoutingRule) => {
    await fetch(`/api/routing-rules/${r.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !r.isActive }),
    });
    fetchAll();
  };

  return (
    <div className="p-8 max-w-4xl">
      <ToastContainer toasts={toasts} removeToast={removeToast} />

      <div className="mb-6">
        <Link href="/settings" className="text-sm text-slate-500 hover:text-slate-700">← Back to Settings</Link>
        <div className="flex items-center justify-between mt-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Routing Rules</h1>
            <p className="text-slate-500 text-sm mt-0.5">
              Rules are evaluated top-down by priority (highest first). First match wins.
            </p>
          </div>
          <Button onClick={openAdd} size="sm" disabled={branches.length === 0}>
            + Add Rule
          </Button>
        </div>
        {branches.length === 0 && !loading && (
          <div className="mt-3 text-sm text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-4 py-2">
            ⚠ You need to add branches before creating routing rules.{' '}
            <Link href="/settings/branches" className="underline">Add branches →</Link>
          </div>
        )}
      </div>

      {/* How it works info */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl px-5 py-4 mb-5 text-sm text-blue-800">
        <p className="font-semibold mb-1">How routing works</p>
        <p>Each incoming lead is tested against active rules in priority order (highest priority first).
          The first matching rule determines the target Arbox branch.
          If no rule matches, the system uses the first active branch as a fallback.</p>
        <p className="mt-2 font-mono text-xs bg-blue-100 rounded px-2 py-1 inline-block">
          IF [field] [operator] [value] → send to [branch]
        </p>
      </div>

      {/* Add/Edit form */}
      {showForm && (
        <div className="bg-white border border-indigo-200 rounded-xl mb-5 shadow-sm">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">{editing ? 'Edit Rule' : 'Add Rule'}</h2>
            <button onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-600">✕</button>
          </div>
          <div className="px-5 py-4 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <FormInput
                label="Rule Name"
                name="name"
                value={form.name}
                onChange={set('name')}
                placeholder="Tel Aviv Campaign"
                required
              />
              <FormInput
                label="Priority"
                name="priority"
                type="number"
                value={form.priority}
                onChange={set('priority')}
                hint="Higher number = evaluated first. Use 10, 20, 30..."
              />
            </div>

            <div className="grid grid-cols-3 gap-4">
              <Select
                label="Field"
                name="field"
                value={form.field}
                onChange={set('field')}
                options={FIELD_OPTIONS}
              />
              <Select
                label="Operator"
                name="operator"
                value={form.operator}
                onChange={set('operator')}
                options={OPERATOR_OPTIONS}
              />
              <FormInput
                label="Value"
                name="value"
                value={form.value}
                onChange={set('value')}
                placeholder="Tel Aviv"
                required
                hint={form.operator === 'regex' ? 'Regex pattern (case-insensitive)' : 'Case-insensitive match'}
              />
            </div>

            {branchOptions.length > 0 && (
              <Select
                label="Target Branch"
                name="branchId"
                value={form.branchId}
                onChange={set('branchId')}
                options={branchOptions}
                required
              />
            )}

            <div className="flex items-center gap-2">
              <input
                id="ruleActive"
                type="checkbox"
                checked={form.isActive}
                onChange={e => setForm(f => ({ ...f, isActive: e.target.checked }))}
                className="w-4 h-4 accent-indigo-600"
              />
              <label htmlFor="ruleActive" className="text-sm text-slate-700">Active</label>
            </div>

            {/* Live preview */}
            {form.field && form.operator && form.value && (
              <div className="bg-slate-50 rounded-lg px-4 py-3 text-xs text-slate-600 border border-slate-200 font-mono">
                IF lead.{form.field} {form.operator} &quot;{form.value}&quot; →{' '}
                {branchOptions.find(b => b.value === form.branchId)?.label ?? 'no branch selected'}
              </div>
            )}

            <div className="flex gap-3 pt-1">
              <Button onClick={handleSave} loading={saving} size="sm">
                {editing ? 'Update Rule' : 'Add Rule'}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setShowForm(false)} disabled={saving}>
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Rules list */}
      <div className="bg-white rounded-xl border border-slate-200">
        {loading ? (
          <div className="py-12 text-center text-slate-400 text-sm">Loading rules...</div>
        ) : rules.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-slate-400 text-sm mb-3">No routing rules yet. All leads will go to the default branch.</p>
            {branches.length > 0 && <Button onClick={openAdd} size="sm">Add first rule</Button>}
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100">
                {['Priority', 'Name', 'Condition', 'Target Branch', 'Status', 'Actions'].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {rules.map(rule => (
                <tr key={rule.id} className={`hover:bg-slate-50 ${!rule.isActive ? 'opacity-50' : ''}`}>
                  <td className="px-4 py-3 font-mono text-slate-600 font-bold">{rule.priority}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{rule.name}</td>
                  <td className="px-4 py-3">
                    <code className="text-xs bg-slate-100 text-slate-700 px-2 py-1 rounded font-mono">
                      {rule.field} {rule.operator} &quot;{rule.value}&quot;
                    </code>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    <div>{rule.branch?.name}</div>
                    <div className="text-xs text-slate-400 font-mono">{rule.branch?.arboxBranchId}</div>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => handleToggle(rule)}
                      className={`text-xs px-2 py-0.5 rounded-full font-medium border transition-colors ${
                        rule.isActive
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                          : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {rule.isActive ? 'Active' : 'Inactive'}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => openEdit(rule)}
                        className="text-xs text-indigo-600 hover:text-indigo-700 border border-indigo-200 px-2 py-1 rounded"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDelete(rule.id, rule.name)}
                        className="text-xs text-red-500 hover:text-red-700 border border-red-200 px-2 py-1 rounded"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
