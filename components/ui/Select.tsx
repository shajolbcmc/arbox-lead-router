// components/ui/Select.tsx
'use client';

interface Option { value: string; label: string }

interface Props {
  label: string;
  name: string;
  value: string;
  onChange: (v: string) => void;
  options: Option[];
  hint?: string;
  required?: boolean;
}

export default function Select({ label, name, value, onChange, options, hint, required }: Props) {
  return (
    <div>
      <label htmlFor={name} className="block text-sm font-medium text-slate-700 mb-1">
        {label}{required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      <select
        id={name}
        name={name}
        value={value}
        onChange={e => onChange(e.target.value)}
        required={required}
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900
          focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 bg-white"
      >
        {options.map(o => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}
