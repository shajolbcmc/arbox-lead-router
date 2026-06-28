import Link from 'next/link';

const links = [
  { href: '/', label: 'Dashboard' },
  { href: '/leads', label: 'Leads' },
  { href: '/leads/new', label: 'New Lead' },
  { href: '/settings', label: 'Settings' }
];

export function Sidebar() {
  return (
    <aside className="border-b border-slate-200 bg-white lg:min-h-screen lg:w-64 lg:border-b-0 lg:border-r">
      <div className="p-5">
        <div className="rounded-xl bg-slate-900 px-4 py-3 text-white">
          <div className="text-lg font-bold">Arbox Router</div>
          <div className="text-xs text-slate-300">Lead automation admin</div>
        </div>
      </div>
      <nav className="flex gap-2 overflow-x-auto px-5 pb-5 lg:block lg:space-y-2">
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="block rounded-lg px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            {link.label}
          </Link>
        ))}
      </nav>
    </aside>
  );
}
