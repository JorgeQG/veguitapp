/** Fotos de 480 px en public/productos/<slug>.webp. El fondo blanco se funde con el color de la ficha. */
export function ProductPhoto({ slug, className = '', lazy }: { slug: string; className?: string; lazy?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element -- ya vienen comprimidas y con tamaño fijo
  return <img src={`/productos/${slug}.webp`} alt="" width={480} height={480} loading={lazy ? 'lazy' : 'eager'} decoding="async" className={`object-contain mix-blend-multiply ${className}`} />;
}
