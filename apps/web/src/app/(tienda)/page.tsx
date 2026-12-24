import Link from 'next/link';
import { fmtCutoff, fmtDay } from '@/lib/format';
import type { Shop } from '@/lib/types';
import { call, currentUser } from '@/server/session';
import { Logo } from '@/components/Logo';
import { Catalog } from './Catalog';

export default async function Page() {
  const [shop, user] = await Promise.all([call<Shop>('get_shop'), currentUser()]);
  return (
    <>
      <div className="awning" aria-hidden="true" />
      <header className="flex items-start justify-between gap-4 px-4 pb-4 pt-3">
        <div>
          <h1><Logo className="h-12" /></h1>
          {shop.delivery_date && shop.cutoff_at
            ? <p className="mt-2 text-lg leading-snug">De La Vega a tu casa el <strong>{fmtDay(shop.delivery_date)}</strong>.<br /><span className="text-base text-soft">Pide hasta el {fmtCutoff(shop.cutoff_at)}.</span></p>
            : <p className="mt-2 text-lg">Por ahora no quedan días de despacho con cupo.</p>}
        </div>
        <Link href="/ingresar" className="flex min-h-11 items-center font-semibold text-leaf underline underline-offset-4">{user ? 'Perfil' : 'Ingresar'}</Link>
      </header>
      <Catalog shop={shop} />
    </>
  );
}
