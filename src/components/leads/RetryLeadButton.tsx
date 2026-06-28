'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';

export function RetryLeadButton({ leadId }: { leadId: string }) {
  const [loading, setLoading] = useState(false);

  async function retry() {
    setLoading(true);
    try {
      const response = await fetch(`/api/leads/${leadId}/retry`, { method: 'POST' });
      if (!response.ok) throw new Error('Retry failed.');
      window.location.reload();
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Retry failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button onClick={retry} disabled={loading} className="px-3 py-1 text-xs">
      {loading ? 'Retrying…' : 'Retry'}
    </Button>
  );
}
