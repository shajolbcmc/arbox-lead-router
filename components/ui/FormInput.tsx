// components/ui/FormInput.tsx
'use client';

interface Props {
  label: string;
  name: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  required?: boolean;
  hint?: string;
  masked?: boolean;
  disabled?: boolean;
}

export default function FormInput({
  label, name, type = 'text', value, onChange,
  placeholder, required, hint, masked, disabled,
}: Props) {
  return (
    <div>
      <label htmlFor={name} className="block text-sm font-medium text-slate-700 mb-1">
        {label}{required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      <input
        id={name}
        name={name}
        type={masked ? 'password' : type}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900
          placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2
          focus:ring-indigo-200 disabled:bg-slate-50 disabled:text-slate-400"
      />
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}
