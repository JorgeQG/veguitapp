import type { Metadata } from 'next';
import Link from 'next/link';
import { Logo } from '@/components/Logo';
import { login } from '@/server/actions';
import { currentUser, localLoginEnabled, TEST_USERS } from '@/server/session';
export const metadata: Metadata = { title: 'Ingresar' };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const user = await currentUser();
  return (
    <main className="mx-auto max-w-md">
      <div className="awning" aria-hidden="true" />
      <div className="px-4 pb-10 pt-4">
        <Link href="/" className="inline-block"><Logo className="h-12" /></Link>
        <h1 className="mt-6 text-2xl font-bold">¿Con qué perfil quieres probar?</h1>
        <p className="mt-1 text-soft">Ingreso de prueba, sin contraseña. Después será con Google o correo.</p>
        {localLoginEnabled() ? <ul className="mt-5 divide-y divide-line border-y border-line">{TEST_USERS.map((u) => (
          <li key={u.id}><form action={login.bind(null, u.id, next)}><button className="flex min-h-16 w-full items-center justify-between gap-3 text-left hover:bg-mist"><span><strong className="block text-lg">{u.name}</strong><span className="text-soft">{u.does}</span></span>{user?.id === u.id && <span className="font-semibold text-leaf">Actual</span>}</button></form></li>
        ))}</ul> : <p className="mt-6">El ingreso todavía no está habilitado en este sitio.</p>}
      </div>
    </main>
  );
}
