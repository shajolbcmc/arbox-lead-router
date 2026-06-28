const styles: Record<string, string> = {
  sent: 'bg-emerald-100 text-emerald-700',
  failed: 'bg-rose-100 text-rose-700',
  duplicate: 'bg-amber-100 text-amber-700',
  invalid: 'bg-slate-200 text-slate-700',
  pending: 'bg-blue-100 text-blue-700',
  success: 'bg-emerald-100 text-emerald-700',
  skipped: 'bg-slate-100 text-slate-600'
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${styles[status] ?? styles.pending}`}>{status}</span>;
}
