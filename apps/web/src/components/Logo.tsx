/** Se genera con scripts/build-brand.mjs. Reglas de uso en brand/guia-de-marca.html. */
const FILE = { color: 'logo', blanco: 'logo-blanco', 'una-tinta': 'logo-una-tinta' } as const;
export function Logo({ tone = 'color', className = '' }: { tone?: keyof typeof FILE; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- SVG estático
  return <img src={`/marca/${FILE[tone]}.svg`} alt="Veguitapp" width={1754} height={256} className={`block w-auto ${className}`} />;
}
