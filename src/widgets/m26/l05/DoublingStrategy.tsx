import { useMemo, useState } from 'react';
import { BarChart, Button, Curve, Legend, Plot, Readout, Slider, Widget, num, pct, r2, rng, usePlot } from '@/widgets/kit';

const SIMULATIONS = 2000;
type Point = [number, number];

/** Marcas en el borde del gráfico, separadas de las trayectorias y de la línea cero. */
function PathAxes({ count, loss, yMin }: { count: number; loss: number; yMin: number }) {
  const { sx, sy } = usePlot();
  const levels = [0, Math.round(-loss / 2), -loss].filter((v, i, a) => a.indexOf(v) === i);
  return <g aria-hidden="true" fill="var(--ink-2)" fontSize="11">
    {levels.map((v) => <text key={v} x={r2(sx(0) - 8)} y={r2(sy(v) + 4)} textAnchor="end">{num(v, 0)}</text>)}
    {Array.from({ length: count + 1 }, (_, i) => <text key={i} x={r2(sx(i))} y={r2(sy(yMin) - 5)} textAnchor="middle">{i}</text>)}
  </g>;
}

/** Número de apuestas posibles antes de un primer triunfo con capital y mesa finitos. */
function rounds(capital: number, limit: number) {
  let losses = 0;
  let stake = 1;
  let count = 0;
  while (stake <= limit && losses + stake <= capital) {
    losses += stake;
    stake *= 2;
    count++;
  }
  return count;
}

/** Estrategia finita de doblar: ganancias frecuentes, pérdidas raras y media teórica cero. */
export default function DoublingStrategy() {
  const [capital, setCapital] = useState(31);
  const [limit, setLimit] = useState(16);
  const [seed, setSeed] = useState(2605);
  const count = rounds(capital, limit);
  const failureProbability = 2 ** -count;
  const loss = 2 ** count - 1;
  const yMin = -loss - Math.max(5, (loss + 3) * 0.16);
  const yMax = Math.max(3, (loss + 3) * 0.09);
  const samples = useMemo(() => {
    const random = rng(seed);
    return Array.from({ length: SIMULATIONS }, () => {
      let profit = 0;
      let active = true;
      const path = [0];
      for (let k = 0; k < count; k++) {
        if (active) {
          if (random.uniform() < 0.5) { profit += 2 ** k; active = false; }
          else profit -= 2 ** k;
        }
        path.push(profit);
      }
      return { path, profit };
    });
  }, [count, seed]);
  const failures = samples.filter((s) => s.profit < 0).length;
  const empiricalMean = samples.reduce((sum, s) => sum + s.profit, 0) / SIMULATIONS;
  const visible = samples.slice(0, 19);
  const failedExample = samples.find((s) => s.profit < 0);
  if (failedExample && !visible.includes(failedExample)) visible.push(failedExample);
  return <Widget layout="bottom" onReset={() => { setCapital(31); setLimit(16); setSeed(2605); }} hint="Reduce capital o límite de mesa. Compara la ganancia frecuente con la pérdida menos frecuente y cambia la semilla." controls={<>
    <Slider label="Capital inicial" value={capital} min={1} max={255} step={1} onChange={setCapital} />
    <Slider label="Apuesta máxima de la mesa" value={limit} min={1} max={128} step={1} onChange={setLimit} />
    <Button onClick={() => setSeed((s) => s + 1)}>Nueva muestra</Button>
  </>} readouts={<>
    <Readout label="Apuestas posibles antes de parar" value={String(count)} />
    <Readout label="Probabilidad exacta de perder todas" value={pct(failureProbability, 3)} />
    <Readout label="Media empírica" value={num(empiricalMean, 3)} />
    <Readout label="Media teórica" value="0.000" emphasis />
  </>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      Cada partida usa una moneda justa. Se apuesta 1 y se dobla después de cada pérdida; la partida termina al ganar o cuando la siguiente apuesta supera el capital restante o el límite de la mesa.
    </p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>Ganancia neta según el número de apuestas:</p>
    <Plot x={[-1.4, count + 0.4]} y={[yMin, yMax]} equal={false} axes={false} grid="major" margin={{ left: 12, right: 15, top: 12, bottom: 12 }} height={230} ariaLabel="Trayectorias seleccionadas de ganancia neta">
      <PathAxes count={count} loss={loss} yMin={yMin} />
      {visible.map((s, i) => <Curve key={i} points={s.path.map((value, k): Point => [k, value])} color={s.profit < 0 ? 'var(--viz-8)' : 'var(--viz-1)'} width={s.profit < 0 ? 2.5 : 1.2} opacity={s.profit < 0 ? 1 : 0.5} />)}
    </Plot>
    <Legend items={[{ label: 'Gana una unidad', color: 'var(--viz-1)' }, { label: 'Agota las apuestas permitidas', color: 'var(--viz-8)' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      Se muestran las primeras 19 partidas y, si no contienen ninguna pérdida, se añade una cuando existe; esa selección facilita verla y no representa su frecuencia.
    </p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>Frecuencia entre las partidas simuladas:</p>
    <BarChart data={[
      { label: 'Gana 1', value: (SIMULATIONS - failures) / SIMULATIONS },
      { label: `Pierde ${loss}`, value: failures / SIMULATIONS },
    ]} y={{ domain: [0, 1] }} height={200} color="var(--viz-1)" format={(v) => pct(v, 1)} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      En {SIMULATIONS} partidas se observaron {failures} pérdidas. La media empírica fluctúa: un triunfo da +1 y perder las {count} apuestas da −{loss}. La media teórica es (1 − 2⁻ʰ) − (2ʰ − 1)2⁻ʰ = 0, con h igual al número de apuestas posibles.
    </p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.4rem' }}>
      Sin límites, el primer triunfo ocurre casi seguramente y su tiempo medio es 2, pero las apuestas acumuladas no son integrables y el proceso parado no es uniformemente integrable. Por eso no se puede concluir que la ganancia esperada sea cero aplicando parada opcional sin comprobar sus hipótesis.
    </p>
  </Widget>;
}
