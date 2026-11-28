import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, RichText, LineChart, ROLE, rng, num, useNarrow } from '@/widgets/kit';
import { fcount, fp, firstCollision, geomGrid, lnNoCollision, pCollisionApprox, pCollisionCurve, pCollisionExact, pCollisionUnion } from './lib';

/*
  Interactivo 3 de m04-l01: colisiones en un hash de b bits.
  Pregunta: ¿cuántos elementos hacen falta para que dos compartan hash? ¿Hacia N/2 o hacia √N?
  Cada prueba inserta valores uniformes de b bits hasta la primera colisión; la función de distribución empírica de ese
  instante da la frecuencia de colisión para todos los n a la vez. Se compara con la fórmula exacta
  1 − ∏(1 − i/N), la aproximación 1 − exp(−n²/2N) y la cota de la unión n(n−1)/2N. Con el eje normalizado n/√N todas
  las curvas, para cualquier b, caen sobre una sola: la escala de la colisión es √N.
*/

const C_EXACT = ROLE.u;
const C_APPROX = ROLE.e1;
const C_UNION = 'var(--viz-7)'; // violeta, como S₁ en la figura de Venn
const C_EMP = ROLE.w;

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const pow10 = (v: number) => {
  const e = Math.round(Math.log10(v));
  if (Math.abs(v - 10 ** e) > 1e-9 * v) return String(v);
  if (e >= 0 && e < 4) return String(v);
  if (e < 0) return String(v);
  return '10' + String(e).split('').map((ch) => SUP[Number(ch)]).join('');
};

export default function HashCollisions({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [b, setB] = useState(20);
  const [r, setR] = useState(0); // log2(n / √N)
  const [norm, setNorm] = useState<'n' | 'ratio'>('n');
  const [target, setTarget] = useState(200);
  const [times, setTimes] = useState<number[]>([]);
  const narrow = useNarrow();
  const sim = useRef<{ b: number; g: ReturnType<typeof rng>; times: number[] } | null>(null);

  const N = 2 ** b;
  const rootN = Math.sqrt(N);
  const rc = Math.max(r, -(b / 2 - 1));
  const n = Math.min(N, Math.max(2, Math.round(rootN * 2 ** rc)));

  // simulación en trozos de unos 20 ms para no bloquear la página
  useEffect(() => {
    if (!sim.current || sim.current.b !== b) {
      sim.current = { b, g: rng(31337 + b), times: [] };
      setTimes([]);
    }
    const st = sim.current;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const step = () => {
      if (!alive) return;
      const t0 = performance.now();
      while (st.times.length < target && performance.now() - t0 < 20) st.times.push(firstCollision(b, st.g.uniform));
      setTimes(st.times.slice());
      if (st.times.length < target) timer = setTimeout(step, 0);
    };
    timer = setTimeout(step, 0);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [b, target]);

  const sorted = useMemo(() => times.slice().sort((x, y) => x - y), [times]);
  const ecdf = (m: number) => {
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid] <= m) lo = mid + 1;
      else hi = mid;
    }
    return sorted.length ? lo / sorted.length : NaN;
  };

  const grid = useMemo(() => {
    const lo = norm === 'ratio' ? Math.max(1, Math.round(0.02 * rootN)) : 1;
    const hi = Math.min(N, Math.ceil((norm === 'ratio' ? 12 : 16) * rootN));
    return geomGrid(lo, hi, 150);
  }, [N, rootN, norm]);
  const exact = useMemo(() => pCollisionCurve(grid, N), [grid, N]);

  const xv = (m: number) => (norm === 'ratio' ? m / rootN : m);
  const series = [
    { name: en?'exact':'exacta', points: grid.map((m, i) => [xv(m), exact[i]] as [number, number]), color: C_EXACT },
    { name: en?'approximation $1 - e^{-n^2/2N}$':'aproximación $1 - e^{-n^2/2N}$', points: grid.map((m) => [xv(m), pCollisionApprox(m, N)] as [number, number]), color: C_APPROX, dashed: true },
    { name: en?'union bound $n(n-1)/2N$':'cota de la unión $n(n-1)/2N$', points: grid.map((m) => [xv(m), pCollisionUnion(m, N)] as [number, number]), color: C_UNION, dashed: true },
    ...(sorted.length > 0 ? [{ name: `${en?'simulation':'simulación'} (${sorted.length} ${en?'trials':'pruebas'})`, points: grid.map((m) => [xv(m), ecdf(m)] as [number, number]), color: C_EMP }] : []),
  ];

  const pe = pCollisionExact(n, N);
  const pa = pCollisionApprox(n, N);
  const pu = pCollisionUnion(n, N);
  const pemp = ecdf(n);
  const se = sorted.length ? 1.96 * Math.sqrt((pe * (1 - pe)) / sorted.length) : NaN;
  const qe = Math.exp(lnNoCollision(n, N));
  const qa = Math.exp(-(n * n) / (2 * N));
  const n50 = 1.1774 * rootN;

  const status =
    pu >= 1
      ? { tone: 'warn' as const, text: en?'The union bound is already 1: true but uninformative.':'La cota de la unión ya vale 1: es cierta pero no informa.' }
      : qe > 0 && (qa / qe > 1.5 || qa / qe < 1 / 1.5)
        ? { tone: 'warn' as const, text: en?'Here $n^3$ is no longer small relative to $N^2$, as the approximation requires: its **no**-collision probability differs from exact by a factor above 1.5. Use the exact formula.':'Aquí $n^3$ ya no es pequeño frente a $N^2$, que es lo que exige la aproximación: la probabilidad de **no** colisionar que da difiere de la exacta en un factor mayor que 1.5. Usa la fórmula exacta.' }
        : null;

  const ticksFmt = norm === 'ratio' ? (v: number) => String(Number(v.toPrecision(2))) : pow10;

  return (
    <Widget locale={localeOverride}
      layout="side"
      onReset={() => {
        setB(20);
        setR(0);
        setNorm('n');
        setTarget(200);
      }}
      hint={en?'The simulation runs in your browser. Change $b$ with the $n$ axis and then $n/\\sqrt{N}$: what happens to the curves?':'La simulación se hace en tu navegador. Cambia $b$ con el eje $n$ y luego con el eje $n/\\sqrt{N}$: ¿qué ocurre con las curvas?'}
      controls={
        <>
          <Slider label={en?'Hash bits $b$':'Bits del hash $b$'} value={b} min={8} max={32} step={1} onChange={(v) => { setB(v); setTarget(200); }} format={(v) => `${v} (N = ${fcount(2 ** v)})`} color={C_EXACT} />
          <Slider label={en?'Inserted elements $n$':'Elementos insertados $n$'} value={rc} min={-(b / 2 - 1)} max={3.5} step={0.05} onChange={setR} format={() => fcount(n)} color={C_APPROX} />
          <Segmented label={en?'Horizontal axis':'Eje horizontal'} value={norm} onChange={setNorm} options={[{ value: 'n', label: '$n$' }, { value: 'ratio', label: '$n/\\sqrt{N}$' }]} />
          <Button onClick={() => setTarget((t) => Math.min(1000, t + 200))} disabled={target >= 1000 || times.length < target} title={en?'Add 200 more trials to the estimate':'Añade 200 pruebas más a la estimación'}>
            {times.length < target ? `${en?'Simulating':'Simulando'} ${times.length}/${target}` : (en?'Add 200 trials':'Añadir 200 pruebas')}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={en?'Exact $\\Pr(\\text{collision})$':'$\\Pr(\\text{colisión})$ exacta'} value={fp(pe)} emphasis color={C_EXACT} />
          <Readout label={en?'Approximation $1 - e^{-n^2/2N}$':'Aproximación $1 - e^{-n^2/2N}$'} value={fp(pa)} color={C_APPROX} />
          <Readout label={en?'Union bound':'Cota de la unión'} value={fp(pu)} color={C_UNION} />
          <Readout label={`${en?'Simulated':'Simulada'} (${sorted.length} ${en?'trials':'pruebas'})`} value={sorted.length ? `${fp(pemp)} ± ${num(se, 3)}` : (en?'simulating…':'simulando…')} color={C_EMP} />
          <Readout label={en?'$N = 2^b$ and $\\sqrt{N}$':'$N = 2^b$ y $\\sqrt{N}$'} value={`${fcount(N)} ${en?'and':'y'} ${fcount(rootN)}`} />
          <Readout label="$n/N$" value={`${num((100 * n) / N, n / N < 1e-3 ? 4 : 2)} %`} />
          <Readout label={en?'$n$ for $50\\,\\%$ collision':'$n$ para $50\\,\\%$ de colisión'} value={`${fcount(n50)} ≈ 1.18 √N`} />
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <LineChart
        height={narrow ? 250 : 330}
        series={series}
        marker={xv(n)}
        endDots={false}
        x={{ label: norm === 'ratio' ? 'n / √N' : (en?'n inserted elements':'n elementos insertados'), log: true, domain: [xv(grid[0]), xv(grid[grid.length - 1])], format: ticksFmt }}
        y={{ label: en?'collision probability':'probabilidad de colisión', domain: [0, 1], format: (v) => num(v, 1) }}
      />
    </Widget>
  );
}
