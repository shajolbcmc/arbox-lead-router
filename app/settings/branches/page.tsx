// app/settings/branches/page.tsx
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Button from '@/components/ui/Button';
import FormInput from '@/components/ui/FormInput';
import ToastContainer, { useToast } from '@/components/ui/ToastContainer';

interface Branch {
  id: string;
  name: string;
  arboxBranchId: string;
  isActive: boolean;
  createdAt: string;
}

const EMPTY = { name: '', arboxBranchId: '', isActive: true };

export default function BranchesPage() {
  const { toasts, addToast, removeToast } = useToast();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  // Form state
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Branch | null>(null);
  const [form, setForm] = useState(EMPTY);

  const fetchBranches = () => {
    fetch('/api/branches')
      .then(r => r.json())
      .then(d => { setBranches(d.data ?? []); setLoading(false); })
      .catch(() => setLoading(false));
  };

  useEffect(() => { fetchBranches(); }, []);

  const set = (key: string) => (val: string) => setForm(f => ({ ...f, [key]: val }));

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY);
    setShowForm(true);
  };

  const openEdit = (b: Branch) => {
    setEditing(b);
    setForm({ name: b.name, arboxBranchId: b.arboxBranchId, isActive: b.isActive });
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!form.name || !form.arboxBranchId) {
      addToast('Branch name and Arbox Branch ID are required.', 'error');
      return;
    }
    setSaving(true);
    try {
      const url = editing ? `/api/branches/${editing.id}` : '/api/branches';
      const method = editing ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (data.success) {
        addToast(editing ? 'Branch updated.' : 'Branch added.', 'success');
        setShowForm(false);
        fetchBranches();
      } else {
        addToast(data.error || 'Failed to save branch.', 'error');
      }
    } catch {
      addToast('Network error.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Delete branch "${name}"? This may break existing routing rules.`)) return;
    setDeleting(id);
    try {
      const res = await fetch(`/api/branches/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        addToast('Branch deleted.', 'info');
        fetchBranches();
      } else {
        addToast(data.error || 'Failed to delete.', 'error');
      }
    } catch {
      addToast('Network error.', 'error');
    } finally {
      setDeleting(null);
    }
  };

  const handleToggle = async (b: Branch) => {
    await fetch(`/api/branches/${b.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !b.isActive }),
    });
    fetchBranches();
  };

  return (
    <div className="p-8 max-w-3xl">
      <ToastContainer toasts={toasts} removeToast={removeToast} />

      <div className="mb-6">
        <Link href="/settings" className="text-sm text-slate-500 hover:text-slate-700">← Back to Settings</Link>
        <div className="flex items-center justify-between mt-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Branch Manager</h1>
            <p className="text-slate-500 text-sm mt-0.5">Manage Arbox branches used for lead routing.</p>
          </div>
          <Button onClick={openAdd} size="sm">+ Add Branch</Button>
        </div>
      </div>

      {/* Add/Edit form */}
      {showForm && (
        <div className="bg-white border border-indigo-200 rounded-xl mb-5">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">{editing ? 'Edit Branch' : 'Add Branch'}</h2>
            <button onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-600 text-lg leading-none">✕</button>
          </div>
          <div className="px-5 py-4 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <FormInput
                label="Branch Name"
                name="name"
                value={form.name}
                onChange={set('name')}
                placeholder="Tel Aviv"
                required
              />
              <FormInput
                label="Arbox Branch / Account ID"
                name="arboxBranchId"
                value={form.arboxBranchId}
                onChange={set('arboxBranchId')}
                placeholder="1042"
                hint="The ID used in the Arbox API"
                required
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                id="isActive"
                type="checkbox"
                checked={form.isActive}
                onChange={e => setForm(f => ({ ...f, isActive: e.target.checked }))}
                className="w-4 h-4 accent-indigo-600"
              />
              <label htmlFor="isActive" className="text-sm text-slate-700">Active</label>
            </div>
            <div className="flex gap-3 pt-1">
              <Button onClick={handleSave} loading={saving} size="sm">
                {editing ? 'Update Branch' : 'Add Branch'}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setShowForm(false)} disabled={saving}>
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Branch list */}
      <div className="bg-white rounded-xl border border-slate-200">
        {loading ? (
          <div className="py-12 text-center text-slate-400 text-sm">Loading branches...</div>
        ) : branches.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-slate-400 text-sm mb-3">No branches configured yet.</p>
            <Button onClick={openAdd} size="sm">Add your first branch</Button>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100">
                {['Branch Name', 'Arbox ID', 'Status', 'Created', 'Actions'].map(h => (
                  <th key={h} className="text-left px-5 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {branches.map(b => (
                <tr key={b.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3 font-medium text-slate-900">{b.name}</td>
                  <td className="px-5 py-3 font-mono text-slate-600 text-xs">{b.arboxBranchId}</td>
                  <td className="px-5 py-3">
                    <button
                      onClick={() => handleToggle(b)}
                      className={`text-xs px-2 py-0.5 rounded-full font-medium border transition-colors ${
                        b.isActive
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                          : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {b.isActive ? 'Active' : 'Inactive'}
                    </button>
                  </td>
                  <td className="px-5 py-3 text-slate-400 text-xs">
                    {new Date(b.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => openEdit(b)}
                        className="text-xs text-indigo-600 hover:text-indigo-700 border border-indigo-200 px-2 py-1 rounded"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDelete(b.id, b.name)}
                        disabled={deleting === b.id}
                        className="text-xs text-red-500 hover:text-red-700 border border-red-200 px-2 py-1 rounded disabled:opacity-50"
                      >
                        {deleting === b.id ? '...' : 'Delete'}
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
