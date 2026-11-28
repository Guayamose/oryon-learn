import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, Button, num, r2 } from '@/widgets/kit';

/** Contraejemplo analítico: un residuo nulo en colocación puede ser grande entre puntos. */
export default function ResidualMap({ locale = 'es' }: { locale?: Locale }) {
  const t = (es: string, en: string) => locale === 'en' ? en : es;
  const [n, setN] = useState(4);
  const [extra, setExtra] = useState(0.125);
  const [showExtra, setShowExtra] = useState(false);
  const nu = 0.02;
  const residual = (x: number, t: number) => (1 + nu * n * n * Math.PI * Math.PI * t) * Math.sin(n * Math.PI * x);
  const scale = 1 + nu * n * n * Math.PI * Math.PI;
  const cells = Array.from({ length: 20 }, (_, j) => Array.from({ length: 40 }, (_, i) => {
    const r = residual((i + 0.5) / 40, (j + 0.5) / 20);
    return <rect key={`${j}-${i}`} x={i * 10} y={(19 - j) * 10} width="10.1" height="10.1"
      fill={r >= 0 ? 'var(--viz-8)' : 'var(--viz-1)'} opacity={r2(Math.abs(r) / scale)} />;
  }));
  return (
    <Widget locale={locale} layout="bottom" hint={t("Cambia el número de nodos y añade un punto entre ellos. El campo es una fórmula exacta, no el resultado de un entrenamiento.", "Change the number of nodes and add a point between them. The field is an exact formula, not a training result.")}
      onReset={() => { setN(4); setExtra(0.125); setShowExtra(false); }}
      controls={<><Slider label={t("Número de intervalos", "Number of intervals")} value={n} min={2} max={8} step={1} onChange={setN} />
        <Slider label={t("Posición del punto adicional", "Extra point position")} value={extra} min={0} max={1} step={0.005} format={(x) => num(x, 3)} onChange={(x) => { setExtra(x); setShowExtra(true); }} />
        <Button onClick={() => setShowExtra(!showExtra)}>{showExtra ? t("Quitar punto", "Remove point") : t("Añadir punto", "Add point")}</Button></>}
      readouts={<><Readout label={t("Residuo en nodos", "Residual at nodes")} value="0" /><Readout label={t("Residuo del punto adicional en t = 0.5", "Extra point residual at t = 0.5")} value={showExtra ? num(residual(extra, 0.5), 3) : t("sin punto", "no point")} /></>}>
      <svg viewBox="0 0 400 200" width="100%" role="img" aria-label={t("Mapa de residuo, espacio horizontal y tiempo vertical", "Residual map, space horizontal and time vertical")}>
        <rect width="400" height="200" fill="var(--viz-surface)" />
        {cells}
        {Array.from({ length: n + 1 }, (_, k) => <circle key={k} cx={r2(400 * k / n)} cy={100} r="5" fill="var(--ink)" stroke="var(--viz-surface)" strokeWidth="2" />)}
        {showExtra && <circle cx={r2(400 * extra)} cy={100} r="6" fill="var(--viz-4)" stroke="var(--ink)" strokeWidth="2" />}
      </svg>
      <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink-2)', fontSize: '0.8rem' }}><span>x = 0</span><span>{t("t: 0 abajo, 1 arriba", "t: 0 bottom, 1 top")}</span><span>x = 1</span></div>
      <p style={{ color: 'var(--ink-2)', fontSize: '0.8rem' }}>{t("Rojo: residuo positivo; azul: negativo. La intensidad se escala con el máximo teórico para cada n. Los puntos de colocación están en t = 0.5.", "Red: positive residual; blue: negative. Intensity is scaled by the theoretical maximum for each n. Collocation points are at t = 0.5.")}</p>
    </Widget>
  );
}
