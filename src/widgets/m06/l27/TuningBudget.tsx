import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Readout, Callout, RichText, LineChart, num, rng } from '@/widgets/kit';
import { useMounted } from './lib';

/*
  Interactivo 3 de m06-l27: el presupuesto de ajuste cambia el ganador.
  Pregunta: si cada optimizador se ajusta con K pruebas de búsqueda aleatoria, ¿quién gana, y depende de K y del
  espacio de búsqueda?
  Tres métodos con superficies de respuesta sintéticas (pérdida de validación en función de sus hiperparámetros en
  escala logarítmica), inspiradas en la forma típica de esas superficies: un valle en la tasa efectiva y una cornisa
  de divergencia a la derecha.
   - SGD con momentum: 2 hiperparámetros (η, 1 − β). Mejor valor 0.300.
   - Adam: 4 (η, 1 − β₁, 1 − β₂, ε). Valle ancho, mejor 0.295 con ε pequeño; con ε grande Adam se comporta como
     momentum con η/ε y alcanza 0.287 (la inclusión de Choi et al.: el método más general nunca pierde si se ajusta todo).
   - Método X («el del paper»): 3, mejor 0.278 pero con un valle estrecho y más alto fuera de él.
  Para cada espacio se sortea una bolsa de 4000 configuraciones; el mejor de K pruebas (con reemplazo) tiene una
  distribución exacta a partir de la bolsa ordenada. Con ruido entre semillas, la elección se hace con una semilla
  y se informa (a) el valor observado, sesgado a la baja, o (b) el valor reevaluado con otras semillas.
*/

const CH = 2.3; // pérdida de un modelo que diverge (azar con 10 clases)
type Box = [number, number][];
type Method = 'sgd' | 'adam' | 'x';
type SpaceId = 'wide' | 'narrow' | 'paper' | 'defaults';

const NAMES: Record<Method, string> = { sgd: 'SGD con momentum', adam: 'Adam', x: 'Método X' };
const COLORS: Record<Method, string> = { sgd: 'var(--viz-1)', adam: 'var(--viz-2)', x: 'var(--viz-5)' };

const sq = (x: number) => x * x;
const pos = (x: number) => Math.max(0, x);
function lossOf(m: Method, h: number[]): number {
  if (m === 'sgd') {
    const [lr, omb] = h;
    const eff = lr - omb + 1.0; // la tasa efectiva η/(1 − β) óptima es 10^{-1}
    if (eff > 0.55) return CH;
    return Math.min(CH, 0.3 + 0.03 * sq(eff) + 0.02 * sq(omb + 1));
  }
  if (m === 'adam') {
    const [lr, o1, o2, eps] = h;
    const big = eps > -3;
    const d = big ? lr - eps + 0.5 : lr + 3.5; // η* = 10^{-3.5} con ε pequeño; η/ε ≈ 10^{-0.5} con ε grande
    if (d > 0.8) return CH;
    const base = big ? 0.287 + 0.015 * sq(pos(eps + 1)) + 0.03 * sq(pos(-1 - eps)) : 0.295;
    return Math.min(CH, base + 0.022 * sq(d) + 0.01 * sq(o1 + 1) + 0.006 * sq(pos(o2 + 3)));
  }
  const [lr, o, tau] = h;
  if (lr + 2.5 > 0.35) return CH;
  return Math.min(CH, 0.278 + 0.12 * sq(lr + 2.5) + 0.05 * sq(o + 1.3) + 0.09 * sq(tau));
}

const SPACES: Record<SpaceId, { label: string; box: Record<Method, Box | null>; defaults?: Partial<Record<Method, number[]>>; note: string }> = {
  wide: {
    label: 'Amplio',
    box: { sgd: [[-4, 0], [-3, 0]], adam: [[-5, -1], [-3, 0], [-4, -1], [-10, 0]], x: [[-5, -1], [-3, 0], [-2, 2]] },
    note: 'El mismo espacio amplio para todos. Con pocas pruebas gana el método con el valle más ancho; con muchas, el de mejor óptimo.',
  },
  narrow: {
    label: 'Estrecho',
    box: { sgd: [[-2.5, -0.5], [-1.5, -0.5]], adam: [[-4.5, -2.5], [-1.5, -0.5], [-3.5, -2], [-9, -6]], x: [[-3, -2], [-1.8, -0.8], [-0.5, 0.5]] },
    note: 'Espacios estrechos y bien centrados para todos: la diferencia entre métodos aparece enseguida, pero Adam no explora ε grande.',
  },
  paper: {
    label: 'Como en el paper',
    box: { sgd: [[-4, 0], [-3, 0]], adam: [[-5, -1], [-3, 0], [-4, -1], [-10, 0]], x: [[-3, -2], [-1.8, -0.8], [-0.5, 0.5]] },
    note: 'El método propio con un espacio estrecho (que su autor ya conoce) y las líneas base con uno amplio: con el mismo K, la comparación favorece a X.',
  },
  defaults: {
    label: 'Bases por defecto',
    box: { sgd: null, adam: null, x: [[-3, -2], [-1.8, -0.8], [-0.5, 0.5]] },
    defaults: { sgd: [-1.5, -1], adam: [-3, -1, -3, -8] },
    note: 'Las líneas base con sus valores por defecto (una sola configuración) y el método propio ajustado: la trampa más común.',
  },
};

const YTOP = 0.45;
const POOL = 4000;
const REPS = 300;
const KS = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192, 256];

interface Curve {
  mean: number[]; // E[mejor de K] (verdadero, sin ruido de semilla)
  lo: number[];
  hi: number[];
  observed: number[]; // con ruido: valor observado del elegido
  reeval: number[]; // con ruido: valor verdadero del elegido
}

function curveFor(m: Method, space: SpaceId, noise: number, seed: number): Curve {
  const sp = SPACES[space];
  const r = rng(seed);
  const box = sp.box[m];
  const pool: number[] = [];
  if (!box) {
    const v = lossOf(m, sp.defaults![m]!);
    for (let i = 0; i < POOL; i++) pool.push(v);
  } else {
    for (let i = 0; i < POOL; i++) pool.push(lossOf(m, box.map(([a, b]) => a + (b - a) * r.uniform())));
  }
  const sorted = [...pool].sort((a, b) => a - b);
  const mean: number[] = [];
  const lo: number[] = [];
  const hi: number[] = [];
  for (const K of KS) {
    // P(mínimo de K con reemplazo = i-ésimo menor) = (1 − (i−1)/N)^K − (1 − i/N)^K
    let e = 0;
    let cum = 0;
    let q25 = NaN;
    let q75 = NaN;
    for (let i = 1; i <= POOL; i++) {
      const p = Math.pow(1 - (i - 1) / POOL, K) - Math.pow(1 - i / POOL, K);
      e += p * sorted[i - 1];
      cum += p;
      if (Number.isNaN(q25) && cum >= 0.25) q25 = sorted[i - 1];
      if (Number.isNaN(q75) && cum >= 0.75) q75 = sorted[i - 1];
    }
    mean.push(e);
    lo.push(q25);
    hi.push(q75);
  }
  // sesgo del ganador: Monte Carlo con ruido de semilla
  const observed: number[] = [];
  const reeval: number[] = [];
  for (const K of KS) {
    let so = 0;
    let sr = 0;
    for (let rep = 0; rep < REPS; rep++) {
      let bestObs = Infinity;
      let bestTrue = Infinity;
      for (let j = 0; j < K; j++) {
        const tv = pool[Math.floor(r.uniform() * POOL)];
        const ov = tv + (tv < CH ? noise * r.normal() : 0);
        if (ov < bestObs) {
          bestObs = ov;
          bestTrue = tv;
        }
      }
      so += bestObs;
      sr += bestTrue;
    }
    observed.push(so / REPS);
    reeval.push(sr / REPS);
  }
  return { mean, lo, hi, observed, reeval };
}

type View = 'true' | 'bias';

export default function TuningBudget({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const methodName = (m: Method) => en ? ({ sgd: 'SGD with momentum', adam: 'Adam', x: 'Method X' } as const)[m] : NAMES[m];
  const spaceLabels: Record<SpaceId, string> = { wide: 'Wide', narrow: 'Narrow', paper: 'As in the paper', defaults: 'Default baselines' };
  const spaceNotes: Record<SpaceId, string> = { wide: 'The same wide space for all methods. With few trials the method with the widest valley wins; with many, the one with the best optimum.', narrow: 'Narrow, well-centered spaces for all: method differences appear quickly, but Adam does not explore large ε.', paper: 'The proposed method uses a narrow space already known to its author, while baselines use a wide space: with the same K the comparison favors X.', defaults: 'Baselines use defaults (one configuration) while the proposed method is tuned: the most common trap.' };
  const [space, setSpace] = useState<SpaceId>('wide');
  const [kIdx, setKIdx] = useState(4);
  const [noise, setNoise] = useState(0.004);
  const [view, setView] = useState<View>('true');
  const [bands, setBands] = useState(true);
  const mounted = useMounted();

  const curves = useMemo(() => {
    if (!mounted) return null;
    const out = {} as Record<Method, Curve>;
    (['sgd', 'adam', 'x'] as Method[]).forEach((m, i) => (out[m] = curveFor(m, space, noise, 101 + 17 * i)));
    return out;
  }, [mounted, space, noise]);

  const K = KS[kIdx];
  const methods: Method[] = ['sgd', 'adam', 'x'];

  // lo que se sale por arriba se dibuja pegado al borde (la lectura da el valor real)
  const cl = (v: number) => Math.min(YTOP, v);
  const series = !curves
    ? []
    : view === 'true'
      ? methods.map((m) => ({
          name: methodName(m),
          color: COLORS[m],
          points: KS.map((k, i) => [k, cl(curves[m].mean[i])] as [number, number]),
          band: bands ? KS.map((k, i) => [k, cl(curves[m].lo[i]), cl(curves[m].hi[i])] as [number, number, number]) : undefined,
        }))
      : methods.flatMap((m) => [
          { name: (en ? `${methodName(m)}: observed` : `${NAMES[m]}: observado`), color: COLORS[m], dashed: true, points: KS.map((k, i) => [k, cl(curves[m].observed[i])] as [number, number]) },
          { name: (en ? `${methodName(m)}: reevaluated` : `${NAMES[m]}: reevaluado`), color: COLORS[m], points: KS.map((k, i) => [k, cl(curves[m].reeval[i])] as [number, number]) },
        ]);

  const at = (m: Method) => (curves ? curves[m].mean[kIdx] : NaN);
  const ranking = curves ? [...methods].sort((a, b) => at(a) - at(b)) : [];
  // primer K en el que X supera a Adam (en valor esperado)
  const cross = curves ? KS.find((_, i) => curves.x.mean[i] < curves.adam.mean[i]) : undefined;

  const reset = () => {
    setSpace('wide');
    setKIdx(4);
    setNoise(0.004);
    setView('true');
    setBands(true);
  };

  let status = en ? spaceNotes[space] : SPACES[space].note;
  if (view === 'bias') status = (en ? "With many trials, the best observed value is below what the selected configuration achieves with other seeds: noise was also selected. Always report the reevaluated value." : 'Con muchas pruebas, el mejor valor observado está por debajo de lo que el elegido da con otras semillas: has seleccionado también el ruido. Informa siempre el valor reevaluado.');

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Move budget $K$ and change the search space: see when the curves cross. In “Winner’s bias”, compare the observed and reevaluated values." : "Mueve el presupuesto $K$ y cambia el espacio de búsqueda: mira cuándo se cruzan las curvas. En «Sesgo del ganador», compara lo observado con lo reevaluado."}
      controls={
        <>
          <Segmented<SpaceId> label={en ? "Search space" : "Espacio de búsqueda"} value={space} onChange={setSpace} options={(Object.keys(SPACES) as SpaceId[]).map((s) => ({ value: s, label: en ? spaceLabels[s] : SPACES[s].label }))} />
          <Slider label={en ? "Trials per method $K$" : "Pruebas por método $K$"} value={kIdx} min={0} max={KS.length - 1} step={1} onChange={setKIdx} format={(i) => String(KS[i])} />
          <Slider label={en ? "Seed noise (standard deviation)" : "Ruido entre semillas (desviación típica)"} value={noise} min={0} max={0.015} step={0.0005} onChange={setNoise} format={(v) => num(v, 4)} />
          <Segmented<View> label={en ? "Display" : "Qué se muestra"} value={view} onChange={setView} options={[{ value: 'true', label: (en ? "Best of K" : 'Mejor de K') }, { value: 'bias', label: (en ? "Winner’s bias" : 'Sesgo del ganador') }]} />
          {view === 'true' && <Toggle label={en ? "25–75% band" : "Banda del 25 al 75 %"} checked={bands} onChange={setBands} />}
        </>
      }
      readouts={
        <>
          {methods.map((m) => (
            <Readout
              key={m}
              label={(en ? `${methodName(m)}: best of ${K}` : `${NAMES[m]}: mejor de ${K}`)}
              value={curves ? (view === 'true' ? num(at(m), 4) : `${num(curves[m].observed[kIdx], 4)} → ${num(curves[m].reeval[kIdx], 4)}`) : '…'}
              color={COLORS[m]}
              emphasis={ranking[0] === m}
            />
          ))}
          <Readout label={en ? "Best to worst at this $K$" : "De mejor a peor con este $K$"} value={curves ? ranking.map((m) => (m === 'sgd' ? 'SGD' : m === 'adam' ? 'Adam' : 'X')).join(', ') : '…'} />
          <Readout label={en ? "X overtakes Adam from" : "X supera a Adam desde"} value={cross === undefined ? (en ? "never (K ≤ 256)" : 'nunca (K ≤ 256)') : `K = ${cross}`} />
          <Callout tone={space === 'paper' || space === 'defaults' ? 'warn' : 'info'}>
            <RichText text={status} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 2 }}>
          <RichText text={view === 'true' ? (en ? "Expected validation loss of the best of $K$ random trials (lower is better)" : 'Pérdida de validación esperada del mejor de $K$ pruebas aleatorias (menos es mejor)') : (en ? "Dashed: observed value of the selected configuration; solid: the same selection, reevaluated" : 'Discontinua: valor observado del elegido; continua: el mismo elegido, reevaluado')} />
        </div>
        {curves ? (
          <LineChart height={320} series={series} marker={K} endDots={false} x={{ label: (en ? "trials per method K" : 'pruebas por método K'), log: true, domain: [1, 256] }} y={{ domain: [0.27, YTOP], label: (en ? "loss" : 'pérdida') }} />
        ) : (
          <div style={{ height: 340 }} />
        )}
      </div>
    </Widget>
  );
}
