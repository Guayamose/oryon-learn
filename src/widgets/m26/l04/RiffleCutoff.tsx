import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { LineChart, Readout, Slider, Widget, num } from '@/widgets/kit';

const MAX_SHUFFLES = 15;
type Point = [number, number];

/** Probabilidad uniforme de r secuencias crecientes, usando Eulerianos normalizados. */
function eulerianDistribution(n: number): number[] {
  let previous = [1];
  for (let size = 2; size <= n; size++) {
    previous = Array.from({ length: size }, (_, k) =>
      ((k + 1) * (previous[k] ?? 0) + (size - k) * (previous[k - 1] ?? 0)) / size,
    );
  }
  return previous;
}

/**
 * Modelo GSR: una permutación con r secuencias crecientes tiene probabilidad
 * C(a+n-r,n)/a^n con a=2^t. Agrupar por r preserva la distancia TV.
 * Bayer y Diaconis (1992), teorema 3 y sección 4:
 * https://www.stat.berkeley.edu/users/aldous/157/Papers/bayer_diaconis.pdf
 */
function exactLaw(n: number, t: number, uniform: number[]) {
  const a = 2 ** t;
  const shuffled = uniform.map((mass, k) => {
    const r = k + 1;
    if (r > a) return 0;
    // n! C(a+n-r,n)/a^n = producto de (1 + (j-r)/a).
    // Logaritmos evitan factoriales enormes y log1p conserva cambios pequeños.
    let logRatio = 0;
    for (let j = 1; j <= n; j++) logRatio += Math.log1p((j - r) / a);
    return mass * Math.exp(logRatio);
  });
  const tv = uniform.reduce((sum, mass, i) => sum + Math.abs(shuffled[i] - mass), 0) / 2;
  return { shuffled, tv };
}

/** La distancia exacta del riffle GSR cae cerca de la escala asintótica n^(3/2). */
export default function RiffleCutoff({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [n, setN] = useState(52);
  const [t, setT] = useState(7);
  const uniform = useMemo(() => eulerianDistribution(n), [n]);
  const laws = useMemo(() => Array.from({ length: MAX_SHUFFLES + 1 }, (_, shuffles) => exactLaw(n, shuffles, uniform)), [n, uniform]);
  const selected = laws[t];
  const tvSeries = [{ name: tr("Distancia TV exacta"), color: 'var(--viz-1)', points: laws.map((law, step): Point => [step, law.tv]) }];
  const risingSeries = [
    { name: tr("Tras los barajados elegidos"), color: 'var(--viz-2)', points: selected.shuffled.map((mass, k): Point => [k + 1, mass]) },
    { name: tr("Orden uniforme"), color: 'var(--viz-1)', dashed: true, points: uniform.map((mass, k): Point => [k + 1, mass]) },
  ];

  return <Widget locale={locale} layout="bottom" onReset={() => { setN(52); setT(7); }} hint={tr("Cambia el tamaño y el número de barajados. Compara la curva de distancia con las distribuciones de secuencias crecientes.")} controls={<>
    <Slider label={tr("Número de cartas, n")} value={n} min={8} max={100} step={1} onChange={setN} />
    <Slider label={tr("Barajados GSR, t")} value={t} min={0} max={MAX_SHUFFLES} step={1} onChange={setT} />
  </>} readouts={<>
    <Readout label={tr("Distancia TV exacta")} value={num(selected.tv, 5)} color="var(--viz-1)" emphasis />
    <Readout label={tr("Escala asintótica 1.5 log₂ n")} value={`${num(1.5 * Math.log2(n), 2)}${en ? " shuffles" : " barajados"}`} />
    <Readout label={tr("Masa calculada")} value={num(selected.shuffled.reduce((a, b) => a + b, 0), 5)} />
  </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      {"\n      "}{tr("Se parte de un orden fijo y se aplican barajados independientes del modelo Gilbert-Shannon-Reeds. La línea une distancias calculadas en números enteros de barajados; la marca vertical indica el valor elegido.")}{"\n    "}</p>
    <LineChart series={tvSeries} x={{ label: tr("barajados"), domain: [0, MAX_SHUFFLES], ticks: 6 }} y={{ label: tr("distancia TV"), domain: [0, 1] }} height={225} marker={t} endDots={false} hover={false} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.4rem 0' }}>
      {"\n      "}{tr("La estadística de secuencias crecientes agrupa los órdenes que tienen la misma probabilidad en este modelo. Su distribución conserva la distancia TV a la baraja uniforme; no es una muestra simulada.")}{"\n    "}</p>
    <LineChart series={risingSeries} x={{ label: tr("número de secuencias crecientes"), domain: [1, n] }} y={{ label: tr("probabilidad") }} height={225} endDots={false} hover={false} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.5rem 0.4rem' }}>
      {"\n      "}{tr("Los números eulerianos cuentan los órdenes de cada grupo; la fórmula exacta del barajado asigna su masa. La escala 1.5 log₂ n describe el centro del corte al crecer n, no un umbral universal para barajas finitas. Fuente:")}{" "}<a href="https://www.stat.berkeley.edu/users/aldous/157/Papers/bayer_diaconis.pdf" target="_blank" rel="noreferrer">{""}{tr("Bayer y Diaconis, 1992")}{""}</a>.
    </p>
  </Widget>;
}
