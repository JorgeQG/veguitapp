import Link from 'next/link';
export default function NotFound() {
  return <main className="mx-auto max-w-md px-4 py-16"><h1 className="mb-2 text-2xl font-bold">No encontramos esa página</h1><p className="mb-6">Puede que el enlace esté incompleto o que el pedido sea de otra cuenta.</p><Link href="/" className="btn-main">Ir a la feria</Link></main>;
}
