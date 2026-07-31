// components/ui/StatCard.tsx
'use client';

interface Props {
  label: string;
  value: number;
  suffix?: string;
  color?: 'default' | 'green' | 'red' | 'amber' | 'slate' | 'blue';
}

const COLOR_MAP: Record<string, { value: string; border: string; bg: string }> = {
  default: { value: 'text-slate-900', border: 'border-slate-200', bg: 'bg-white' },
  green:   { value: 'text-emerald-700', border: 'border-emerald-200', bg: 'bg-emerald-50' },
  red:     { value: 'text-red-700',     border: 'border-red-200',     bg: 'bg-red-50'     },
  amber:   { value: 'text-amber-700',   border: 'border-amber-200',   bg: 'bg-amber-50'   },
  slate:   { value: 'text-slate-600',   border: 'border-slate-200',   bg: 'bg-slate-50'   },
  blue:    { value: 'text-blue-700',    border: 'border-blue-200',    bg: 'bg-blue-50'    },
};

export default function StatCard({ label, value, suffix = '', color = 'default' }: Props) {
  const c = COLOR_MAP[color];
  return (
    <div className={`rounded-xl border ${c.border} ${c.bg} px-5 py-4`}>
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className={`mt-1 text-3xl font-bold tabular-nums ${c.value}`}>{value.toLocaleString()}{suffix}</p>
    </div>
  );
}
