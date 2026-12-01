// components/layout/Sidebar.tsx
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useI18n } from '@/lib/i18n/useI18n';
import type { TranslationKey } from '@/lib/i18n/translations';

const NAV: Array<{ href: string; labelKey: TranslationKey; icon: string }> = [
  { href: '/',                  labelKey: 'dashboard',     icon: '◈' },
  { href: '/leads',             labelKey: 'leads',         icon: '◎' },
  { href: '/leads/new',         labelKey: 'newLead',       icon: '＋' },
  { href: '/campaigns',         labelKey: 'campaignManagement', icon: '◉' },
  { href: '/settings',          labelKey: 'settings',      icon: '⚙' },
  { href: '/settings/facebook', labelKey: 'facebookConnection', icon: '↳' },
  { href: '/settings/branches', labelKey: 'branchManager', icon: '▦' },
  { href: '/settings/routing',  labelKey: 'routingRules',  icon: '⇄' },
  { href: '/settings/courses',  labelKey: 'courseManagement', icon: '◫' },
];

export default function Sidebar() {
  const path = usePathname();
  const { t } = useI18n();

  return (
    <aside className="w-56 shrink-0 bg-slate-900 min-h-screen flex flex-col">
      {/* Logo */}
      <div className="px-5 py-5 border-b border-slate-800">
        <span className="text-white font-bold text-base tracking-tight">{t('appName')}</span>
        <span className="block text-slate-400 text-xs mt-0.5">{t('appSubtitle')}</span>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-1">
        {NAV.map(item => {
          const active = item.href === '/'
            ? path === '/'
            : item.href === '/settings'
              ? path === '/settings'
              : path === item.href || path.startsWith(`${item.href}/`);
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
              <span aria-hidden="true" className="text-base">{item.icon}</span>
              {t(item.labelKey)}
            </Link>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="px-5 py-4 border-t border-slate-800">
        <span className="text-slate-600 text-xs">{t('versionLabel')}</span>
      </div>
    </aside>
  );
}
