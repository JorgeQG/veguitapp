'use client';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="mx-auto max-w-md px-4 py-16"><h1 className="mb-2 text-2xl font-bold">No pudimos cargar esta pantalla</h1><p className="mb-6">Tu información está guardada. Intenta de nuevo.</p><button className="btn-main" onClick={reset}>Reintentar</button></main>;
}
