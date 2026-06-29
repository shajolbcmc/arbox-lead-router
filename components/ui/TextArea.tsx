// components/ui/TextArea.tsx
'use client';

interface Props {
  label: string;
  name: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  hint?: string;
  rows?: number;
  required?: boolean;
}

export default function TextArea({ label, name, value, onChange, placeholder, hint, rows = 4, required }: Props) {
  return (
    <div>
      <label htmlFor={name} className="block text-sm font-medium text-slate-700 mb-1">
        {label}{required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      <textarea
        id={name}
        name={name}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        rows={rows}
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900
          placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2
          focus:ring-indigo-200 font-mono resize-y"
      />
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}
