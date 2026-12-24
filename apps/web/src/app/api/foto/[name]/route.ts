import { call, currentUser } from '@/server/session';

export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const missing = () => new Response('No encontrada', { status: 404 });
  if ((await currentUser())?.role !== 'admin' || !/^[0-9a-f-]{36}\.jpg$/.test(name)) return missing();
  const data = await call<string | null>('admin_scan_photo', { p_path: name });
  if (!data) return missing();
  return new Response(new Uint8Array(Buffer.from(data, 'base64')), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store' } });
}
