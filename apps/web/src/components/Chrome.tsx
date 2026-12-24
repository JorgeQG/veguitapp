'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { logout } from '@/server/actions';
import { Logo } from '@/components/Logo';
import { useCart } from '@/lib/cart';

const isOn = (path: string, href: string) => (href === '/' || href === '/admin' ? path === href : path.startsWith(href));

export function ClientTabs() {
  const path = usePathname();
  const count = Object.values(useCart()).reduce((a, b) => a + b, 0);
  const tabs = [['/', 'Feria'], ['/pedido', count ? `Carro (${count})` : 'Carro'], ['/mis-pedidos', 'Mis pedidos']] as const;
  return (
    <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto grid max-w-3xl grid-cols-3">
        {tabs.map(([href, label]) => (
          <li key={href}><Link href={href} aria-current={isOn(path, href) ? 'page' : undefined}
            className="grid min-h-14 place-items-center border-t-4 border-transparent font-medium text-soft aria-[current=page]:border-leaf aria-[current=page]:font-bold aria-[current=page]:text-ink">{label}</Link></li>
        ))}
      </ul>
    </nav>
  );
}

export function StaffHeader({ name, tabs = [] }: { name: string; tabs?: readonly (readonly [string, string])[] }) {
  const path = usePathname();
  return (
    <header className="no-print sticky top-0 z-20 bg-leaf text-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2">
        <Logo tone="blanco" className="h-6 sm:h-9" />
        <form action={logout} className="flex items-center gap-1 text-sm sm:gap-3"><span className="whitespace-nowrap">{name}</span><button className="min-h-11 px-2 font-semibold underline underline-offset-4">Salir</button></form>
      </div>
      {tabs.length > 0 && <nav aria-label="Admin" className="no-bar overflow-x-auto bg-leaf-dark"><ul className="mx-auto flex max-w-6xl px-2">
        {tabs.map(([href, label]) => <li key={href}><Link href={href} aria-current={isOn(path, href) ? 'page' : undefined}
          className="flex min-h-12 items-center whitespace-nowrap border-b-4 border-transparent px-3 font-medium aria-[current=page]:border-white aria-[current=page]:font-bold">{label}</Link></li>)}
      </ul></nav>}
    </header>
  );
}
