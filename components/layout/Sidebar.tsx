// components/layout/Sidebar.tsx
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const NAV = [
  { href: '/',           label: 'Dashboard',  icon: '◈' },
  { href: '/leads',      label: 'Leads',      icon: '◎' },
  { href: '/leads/new',  label: 'New Lead',   icon: '＋' },
  { href: '/settings',   label: 'Settings',   icon: '⚙' },
];

export default function Sidebar() {
  const path = usePathname();

  return (
    <aside className="w-56 shrink-0 bg-slate-900 min-h-screen flex flex-col">
      {/* Logo */}
      <div className="px-5 py-5 border-b border-slate-800">
        <span className="text-white font-bold text-base tracking-tight">Arbox Leads</span>
        <span className="block text-slate-400 text-xs mt-0.5">Lead Router</span>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-1">
        {NAV.map(item => {
          const active = item.href === '/'
            ? path === '/'
            : path.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors
                ${active
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
            >
              <span className="text-base">{item.icon}</span>
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="px-5 py-4 border-t border-slate-800">
        <span className="text-slate-600 text-xs">V1 · Rule-based</span>
      </div>
    </aside>
  );
}
