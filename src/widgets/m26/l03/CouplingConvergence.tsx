import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Button, LineChart, Player, Readout, Widget, num, rng, useNarrow, useStepper } from '@/widgets/kit';

const HORIZON = 100;
type Pair = [number, number];

/** Antes del encuentro las copias usan sorteos independientes; después comparten cada sorteo. */
function sample(seed: number) {
  const random = rng(seed);
  let x = 0;
  let y = random.uniform() < 0.5 ? 0 : 1;
  let meeting = x === y ? 0 : Infinity;
  const pairs: Pair[] = [[x, y]];
  for (let t = 1; t <= HORIZON; t++) {
    if (x === y) {
      if (random.uniform() < 0.05) x = 1 - x;
      y = x;
    } else {
      if (random.uniform() < 0.05) x = 1 - x;
      if (random.uniform() < 0.05) y = 1 - y;
    }
    if (x === y && meeting === Infinity) meeting = t;
    pairs.push([x, y]);
  }
  return { pairs, meeting };
}

/** Acoplamiento clásico y su cota, con supervivencia y distancia calculadas exactamente. */
export default function CouplingConvergence({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [seed, setSeed] = useState(1);
  const stepper = useStepper(HORIZON + 1, { interval: 500 });
  const narrow = useNarrow();
  const walk = useMemo(() => sample(seed), [seed]);
  const n = stepper.step;
  const survival = 0.5 * 0.905 ** n;
  const tv = 0.5 * 0.9 ** n;
  const first = Math.max(0, n - (narrow ? 4 : 7));
  const recent = walk.pairs.slice(first, n + 1);
  const series = useMemo(() => [
    { name: tr("Probabilidad exacta de no encuentro"), color: 'var(--viz-2)', points: Array.from({ length: HORIZON + 1 }, (_, t): Pair => [t, 0.5 * 0.905 ** t]) },
    { name: tr("Distancia exacta a la estacionaria"), color: 'var(--viz-1)', points: Array.from({ length: HORIZON + 1 }, (_, t): Pair => [t, 0.5 * 0.9 ** t]) },
  ], [locale]);
  return <Widget locale={locale} layout="bottom" onReset={() => { setSeed(1); stepper.reset(); }} hint={tr("Avanza la pareja y cambia la muestra. El gráfico compara probabilidades teóricas, no una estimación de esa trayectoria.")} controls={<>
    <Button onClick={() => { setSeed((s) => s + 1); stepper.reset(); }}>{""}{tr("Otra pareja")}{""}</Button>
    <div style={{ gridColumn: '1 / -1', minWidth: 0 }}><Player locale={locale} stepper={stepper} label={(t) => `${en ? "step " : "paso "}${t}`} /></div>
  </>} readouts={<>
    <Readout label={tr("Estado de X")} value={String(walk.pairs[n][0])} color="var(--viz-1)" />
    <Readout label={tr("Estado de Y")} value={String(walk.pairs[n][1])} color="var(--viz-2)" />
    <Readout label={tr("Encuentro en la muestra")} value={walk.meeting <= n ? `${en ? "step " : "paso "}${walk.meeting}` : tr("todavía no")} />
    <Readout label={tr("P(T > n), exacta")} value={num(survival, 4)} color="var(--viz-2)" />
    <Readout label={tr("Distancia TV, exacta")} value={num(tv, 4)} color="var(--viz-1)" />
  </>}>
    <div style={{ padding: '0.4rem', color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
      {"\n      "}{tr("X empieza en 0; Y empieza con la distribución estacionaria uniforme. Si empiezan distintos, las copias son independientes hasta coincidir y luego comparten los pasos.")}{"\n    "}</div>
    <div style={{ overflowX: 'auto', padding: '0 0.4rem 0.6rem' }}>
      <table style={{ borderCollapse: 'collapse', width: '100%', textAlign: 'center', fontSize: 'var(--text-sm)' }}>
        <thead><tr><th scope="col">{""}{tr("Paso")}{""}</th>{recent.map((_, i) => <th key={i} scope="col">{first + i}</th>)}</tr></thead>
        <tbody><tr><th scope="row">X</th>{recent.map((pair, i) => <td key={i} style={{ padding: '0.3rem', color: 'var(--ink)' }}>{pair[0]}</td>)}</tr>
          <tr><th scope="row">Y</th>{recent.map((pair, i) => <td key={i} style={{ padding: '0.3rem', color: 'var(--ink)' }}>{pair[1]}</td>)}</tr></tbody>
      </table>
    </div>
    <LineChart series={series} x={{ label: tr("paso n"), domain: [0, HORIZON] }} y={{ label: tr("probabilidad"), domain: [0, 0.5] }} height={260} marker={n} endDots={false} hover={false} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.5rem 0.4rem' }}>
      {"\n      "}{tr("Las curvas proceden de la matriz con probabilidad 0,05 de cambiar de estado. Mientras están separados, la probabilidad de seguir separados un paso es 0,95² + 0,05² = 0,905. La mitad de las parejas empieza separada; por eso P(T > n) = 0,5 · 0,905ⁿ. La distancia TV es 0,5 · 0,9ⁿ y queda por debajo de esa cota.")}{"\n    "}</p>
  </Widget>;
}
