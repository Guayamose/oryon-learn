import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Slider, Widget } from '@/widgets/kit';

/** Contrasta la precisión mostrada con un error estándar declarado. */
export default function SignificantDigits({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [digits, setDigits] = useState(2);
  const rows = [{ name: 'A', mean: 84.274, se: 0.34 }, { name: 'B', mean: 84.561, se: 0.41 }];
  return <Widget locale={locale} layout="bottom" hint={tr("Cambia los decimales. El gris marca posiciones posteriores a la primera cifra significativa del error estándar; no elimina el error de redondeo.")} onReset={() => setDigits(2)} controls={<Slider label={tr("Decimales en porcentaje")} value={digits} min={0} max={4} step={1} onChange={setDigits} />}>
    <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', fontVariantNumeric: 'tabular-nums' }}><thead><tr><th>{""}{tr("Método")}{""}</th><th>{""}{tr("Media (%)")}{""}</th><th>{""}{tr("Error estándar (puntos porcentuales)")}{""}</th></tr></thead><tbody>{rows.map(row => {
      const value = row.mean.toFixed(digits); const split = Math.min(digits, Math.max(0, Math.ceil(-Math.log10(row.se))));
      const cut = digits ? value.length - (digits - split) : value.length;
      return <tr key={row.name}><td>{row.name}</td><td>{value.slice(0, cut)}<span style={{ color: 'var(--ink-muted)' }}>{value.slice(cut)}</span></td><td>{row.se}</td></tr>;
    })}</tbody></table></div>
  </Widget>;
}
