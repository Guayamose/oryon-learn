import ScalingCurves from './ScalingCurves';
import rows from './scaling_all.json';

/** Curvas agregadas a partir de las tres familias evaluadas. */
export default function ScalingBCAct({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  return <ScalingCurves rows={rows} locale={locale} />;
}
