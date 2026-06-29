// components/ui/SettingsCard.tsx
'use client';

interface Props {
  title: string;
  description?: string;
  children: React.ReactNode;
}

export default function SettingsCard({ title, description, children }: Props) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <div className="px-6 py-4 border-b border-slate-100">
        <h3 className="text-base font-semibold text-slate-900">{title}</h3>
        {description && <p className="text-sm text-slate-500 mt-0.5">{description}</p>}
      </div>
      <div className="px-6 py-5 space-y-4">{children}</div>
    </div>
  );
}
