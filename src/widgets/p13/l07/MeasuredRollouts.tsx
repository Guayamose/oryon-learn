import PolicyRollouts, { type Episode } from './PolicyRollouts';
import episodes from './rollouts-data.json';

/** Cinco escenas fijadas antes de inspeccionar resultados; cuatro políticas reales. */
export default function MeasuredRollouts({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  return <PolicyRollouts episodes={episodes as Episode[]} locale={locale} />;
}
