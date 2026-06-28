'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';

export function LeadStatusActions({ leadId }: { leadId: string }) {
  const [loading, setLoading] = useState<string | null>(null);

  async function updateStatus(status: 'duplicate' | 'invalid') {
    setLoading(status);
    try {
      const response = await fetch(`/api/leads/${leadId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      const json = await response.json();
      if (!response.ok || !json.ok) throw new Error(json.error ?? 'Status update failed.');
      window.location.reload();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Status update failed.');
    } finally {
      setLoading(null);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" className="bg-amber-600" disabled={Boolean(loading)} onClick={() => updateStatus('duplicate')}>
        {loading === 'duplicate' ? 'Saving…' : 'Mark Duplicate'}
      </Button>
      <Button type="button" className="bg-slate-600" disabled={Boolean(loading)} onClick={() => updateStatus('invalid')}>
        {loading === 'invalid' ? 'Saving…' : 'Mark Invalid'}
      </Button>
    </div>
  );
}
