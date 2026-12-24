import type { Metadata } from 'next';
import type { Shop } from '@/lib/types';
import { call, currentUser } from '@/server/session';
import { Checkout } from './Checkout';
export const metadata: Metadata = { title: 'Tu carro' };
export default async function Page() {
  const [shop, user] = await Promise.all([call<Shop>('get_shop'), currentUser()]);
  return <Checkout shop={shop} signedIn={user?.role === 'client'} />;
}
