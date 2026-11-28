import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, Slider, Button, Readout, Legend, RichText, Player, useStepper, rng, ROLE, type Vec2 } from '@/widgets/kit';
import { cantorF, cantorQ, Bars, panelTitle, useNarrow, fx } from './lib';

/*
  Interactivo 3 de m04-l04: la escalera del diablo.
  Pregunta: ¿puede una función de distribución continua no tener densidad?
  Arriba, la construcción: F_n es la función de distribución de la uniforme sobre C_n (2^n intervalos de longitud
  3^(-n)); converge uniformemente a la función de Cantor F, continua, creciente y plana casi en todas partes.
  Abajo, el histograma de muestras de la ley de Cantor (dígitos ternarios 0 o 2 al azar) con 3^m casillas: si
  hubiera densidad, las alturas se estabilizarían; aquí las casillas ocupadas suben como (3/2)^m sin límite.
*/

const N = 6000;
const START = 3; // nivel inicial: ya se ven los huecos y la diferencia entre F_n y F
const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
/** Exponente tipográfico: 3 y −2 → «³», «⁻²». */
const sup = (k: number) => [...String(k)].map((c) => SUP[c] ?? c).join('');

function intervals(n: number): [number, number][] {
  let cur: [number, number][] = [[0, 1]];
  for (let k = 0; k < n; k++) {
    const next: [number, number][] = [];
    for (const [a, b] of cur) {
      const t = (b - a) / 3;
      next.push([a, a + t], [b - t, b]);
    }
    cur = next;
  }
  return cur;
}

export default function CantorStaircase({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const stepper = useStepper(8, { interval: 1100 });
  const level = stepper.step;
  const { setStep } = stepper;
  useEffect(() => setStep(START), [setStep]);
  const [m, setM] = useState(4);
  const [seed, setSeed] = useState(11);
  const narrow = useNarrow();

  // aproximación F_n: poligonal a través de los extremos de los intervalos de C_n
  const ints = useMemo(() => intervals(level), [level]);
  const poly = useMemo<Vec2[]>(() => {
    const pts: Vec2[] = [[0, 0]];
    ints.forEach(([a, b], k) => {
      pts.push([a, k / ints.length], [b, (k + 1) / ints.length]);
    });
    pts.push([1, 1]);
    return pts;
  }, [ints]);
  const limit = useMemo<Vec2[]>(() => Array.from({ length: 701 }, (_, i) => [i / 700, cantorF(i / 700)] as Vec2), []);

  // muestras de la ley de Cantor
  const samples = useMemo(() => {
    const r = rng(seed);
    return Array.from({ length: N }, () => cantorQ(r.uniform()));
  }, [seed]);

  const bins = 3 ** m;
  const hist = useMemo(() => {
    const c = new Array(bins).fill(0);
    for (const s of samples) c[Math.min(bins - 1, Math.floor(s * bins))]++;
    const dens = c.map((k) => k / (N / bins)); // densidad estimada = (k/N) / (1/bins)
    return { dens, occupied: c.filter((k) => k > 0).length };
  }, [samples, bins]);
  const hMax = 1.5 ** m;
  const yTop = Math.max(2, Math.max(...hist.dens) * 1.12);
  const strip = -0.13;

  const margin = { left: 34, right: 12, top: 10, bottom: 24 };

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        stepper.setPlaying(false);
        stepper.setStep(START);
        setM(4);
        setSeed(11);
      }}
      hint={en ? "Advance level $n$ to see how $F$ is built and increase histogram resolution $m$: do the heights stabilize?" : "Avanza el nivel $n$ para ver cómo se construye $F$ y sube la resolución $m$ del histograma: ¿se estabilizan las alturas?"}
      controls={
        <>
          <Player locale={localeOverride} stepper={stepper} label={(s) => `n = ${s}`} />
          <Slider label={en ? "Resolution $m$" : "Resolución $m$"} value={m} min={1} max={6} step={1} onChange={setM} format={(v) => `${v}  (${3 ** v} ${en ? "bins" : "casillas"})`} color="var(--viz-3)" />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "New samples" : "Nuevas muestras"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Intervals of $C_n$" : "Intervalos de $C_n$"} value={`${2 ** level} ${en ? "of length" : "de longitud"} 3${sup(-level)}`} />
          <Readout label={en ? "Lebesgue measure of $C_n$" : "Medida de Lebesgue de $C_n$"} value={`(2/3)${sup(level)} = ${fx((2 / 3) ** level, 4)}`} />
          <Readout label={en ? "Bound on $\\sup_x \\abs{F - F_n}$" : "Cota de $\\sup_x \\abs{F - F_n}$"} value={`2${sup(-level)} = ${fx(2 ** -level, 4)}`} />
          <Readout label={en ? "Occupied histogram bins" : "Casillas ocupadas del histograma"} value={`${hist.occupied} ${en ? "of" : "de"} ${bins}`} />
          <Readout label={en ? "Height of each occupied bin" : "Altura de cada casilla ocupada"} value={`(3/2)${sup(m)} = ${fx(hMax, 2)}`} emphasis />
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "$F_n$ (blue) converges to the Cantor function $F$ (gray); below is the set $C_n$ supporting the mass" : "$F_n$ (azul) converge a la función de Cantor $F$ (gris); debajo, el conjunto $C_n$ que soporta la masa"} />
        </div>
        <Plot x={[0, 1]} y={[-0.19, 1.06]} equal={false} height={narrow ? 250 : 300} grid="major" xStep={0.25} yStep={0.25} margin={margin} ariaLabel={en ? "Approximations to the Cantor function" : "Aproximaciones de la función de Cantor"}>
          <Curve points={limit} color={ROLE.truth} width={2} dashed opacity={0.8} />
          <Curve points={poly} color={ROLE.u} width={2.5} />
          {ints.map(([a, b], k) => (
            <Segment key={k} from={[a, strip]} to={[b, strip]} color="var(--viz-3)" width={7} opacity={0.9} />
          ))}
        </Plot>
      </div>
      <div style={{ marginTop: '0.4rem', minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? `Estimated density with $3^{${m}}$ bins, from ${N} samples of the Cantor law` : `Densidad estimada con $3^{${m}}$ casillas, a partir de ${N} muestras de la ley de Cantor`} />
        </div>
        <Plot x={[0, 1]} y={[0, yTop]} equal={false} height={narrow ? 170 : 200} grid={false} margin={margin} ariaLabel={en ? "Histogram of the Cantor law" : "Histograma de la ley de Cantor"}>
          <Bars x0s={hist.dens.map((_, b) => b / bins)} x1s={hist.dens.map((_, b) => (b + 1) / bins)} hs={hist.dens} color="var(--viz-3)" gap={m >= 4 ? 0 : 1} />
          <Segment from={[0, 1]} to={[1, 1]} color="var(--ink)" width={1.5} dashed />
        </Plot>
      </div>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: '$F_n$', color: ROLE.u, kind: 'line' },
            { label: (en ? "Cantor function $F$" : 'función de Cantor $F$'), color: ROLE.truth, kind: 'dash' },
            { label: (en ? "$C_n$ and samples" : '$C_n$ y muestras'), color: 'var(--viz-3)', kind: 'area' },
            { label: (en ? "uniform density (height 1)" : 'densidad uniforme (altura 1)'), color: 'var(--ink)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
