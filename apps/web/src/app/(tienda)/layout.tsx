import { ClientTabs } from '@/components/Chrome';
export default function Layout({ children }: { children: React.ReactNode }) {
  return <><main className="mx-auto max-w-3xl pb-28">{children}</main><ClientTabs /></>;
}
