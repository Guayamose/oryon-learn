import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, LineChart, Callout, RichText, ControlGroup, useNarrow, num, rng, ROLE } from '@/widgets/kit';
import { fTrue, legRowX, lstsqFast, dot, permutation, quantile, bestApproxError, sci } from './lib';
import { PanelTitle } from './ui';

/*
  Interactivo 2 de m11-l03: laboratorio de curvas de aprendizaje.
  Pregunta: ¿cuándo ayudan más datos?
  Modelo explícito: x ~ U(0, 1), y = sin(2πx) + σ ε, una muestra de tamaño N. Como learning_curve de scikit-learn con
  ShuffleSplit: 20 particiones aleatorias 80/20; en cada una se ajusta un polinomio de grado M (base de Legendre) con los
  n primeros ejemplos del bloque de entrenamiento, para varios n, y se mide el error en ese subconjunto y en el 20 %
  reservado. Se dibujan la mediana y el rango intercuartílico entre particiones. Las rectas de referencia son exactas:
  σ² (error irreducible) y σ² + ∫(f − Π_M f)², el mejor error posible con grado M (asíntota cuando n → ∞).
*/

const R = 20;
const VAL_FRAC = 0.2;
const Y_LO = 1e-3;
const Y_HI = 1e2;
const clampLog = (v: number) => Math.min(Y_HI, Math.max(Y_LO, v));

type Preset = 'bias' | 'ok' | 'var';
const PRESETS: Record<Preset, { label: string; M: number }> = {
  bias: { label: 'Alto sesgo (M = 1)', M: 1 },
  ok: { label: 'Equilibrado (M = 4)', M: 4 },
  var: { label: 'Alta varianza (M = 11)', M: 11 },
};

function trainSizes(N: number) {
  const nTr = N - Math.round(VAL_FRAC * N);
  const lo = 4;
  const out: number[] = [];
  const K = 16;
  for (let k = 0; k < K; k++) {
    const v = Math.round(lo * (nTr / lo) ** (k / (K - 1)));
    if (!out.includes(v)) out.push(v);
  }
  return out;
}

export default function LearningCurveLab({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const labels: Record<Preset, string> = { bias: 'High bias (M = 1)', ok: 'Balanced (M = 4)', var: 'High variance (M = 11)' };
  const narrow = useNarrow();
  const [N, setN] = useState(80);
  const [sigma, setSigma] = useState(0.3);
  const [M, setM] = useState(11);
  const [seed, setSeed] = useState(3);

  // x y ruido estándar fijos por semilla: al mover σ cambian solo las y
  const base = useMemo(() => {
    const g = rng(seed);
    const x = Array.from({ length: 400 }, () => g.uniform());
    const e = Array.from({ length: 400 }, () => g.normal());
    return { x, e };
  }, [seed]);

  const result = useMemo(() => {
    const x = base.x.slice(0, N);
    const y = x.map((v, i) => fTrue(v) + sigma * base.e[i]);
    const rows = x.map((v) => legRowX(v, M));
    const sizes = trainSizes(N);
    const nVal = Math.round(VAL_FRAC * N);
    const tr: number[][] = sizes.map(() => []);
    const va: number[][] = sizes.map(() => []);
    for (let r = 0; r < R; r++) {
      const perm = permutation(N, 7000 + 13 * r + seed);
      const valIdx = perm.slice(0, nVal);
      const trIdx = perm.slice(nVal);
      sizes.forEach((n, k) => {
        const idx = trIdx.slice(0, n);
        const w = lstsqFast(idx.map((i) => rows[i]), idx.map((i) => y[i]));
        let st = 0;
        for (const i of idx) st += (dot(rows[i], w) - y[i]) ** 2;
        let sv = 0;
        for (const i of valIdx) sv += (dot(rows[i], w) - y[i]) ** 2;
        tr[k].push(st / n);
        va[k].push(sv / nVal);
      });
    }
    const stat = (v: number[][]) => v.map((a) => ({ med: quantile(a, 0.5), lo: quantile(a, 0.25), hi: quantile(a, 0.75) }));
    return { sizes, tr: stat(tr), va: stat(va) };
  }, [base, N, sigma, M, seed]);

  const approx = useMemo(() => bestApproxError(M), [M]);
  const floor = sigma * sigma;
  const bestPossible = floor + approx;
  const last = result.sizes.length - 1;
  const trL = result.tr[last].med;
  const vaL = result.va[last].med;
  const gap = vaL - trL;
  const relGap = gap / vaL;
  // pendiente de la validación en el último tramo: cociente entre el error con el último n y con la mitad
  const kHalf = result.sizes.findIndex((n) => n >= result.sizes[last] / 2);
  const drop = result.va[kHalf].med / vaL;

  const preset = (Object.keys(PRESETS) as Preset[]).find((k) => PRESETS[k].M === M);
  const p = M + 1;

  const diagnosis = (() => {
    if (en) {
      if (relGap < 0.25 && vaL > 1.5 * floor)
        return { tone: 'warn' as const, text: `High bias: curves have met (${Math.round(100 * relGap)}% gap) at ${num(vaL / floor, 1)} times irreducible error. More data cannot lower error below ${num(bestPossible, 3)}, the sum of irreducible and approximation errors: more capacity or better features are needed.` };
      if (relGap < 0.25) return { tone: 'good' as const, text: 'Both curves are close and near irreducible error $\\sigma^2$: this model cannot improve much with more data or capacity.' };
      return { tone: 'info' as const, text: `High variance: a ${Math.round(100 * relGap)}% gap remains and validation still falls (×${num(drop, 2)} since halfway). More data help, as do lower capacity or regularization.` };
    }
    if (relGap < 0.25 && vaL > 1.5 * floor)
      return { tone: 'warn' as const, text: `Alto sesgo: las curvas se han juntado (hueco del ${Math.round(100 * relGap)} %) a un nivel ${num(vaL / floor, 1)} veces el error irreducible. Más datos no bajarán de ${num(bestPossible, 3)}, el error irreducible más el de aproximación: hace falta más capacidad o mejores variables.` };
    if (relGap < 0.25) return { tone: 'good' as const, text: 'Las dos curvas están juntas y cerca del error irreducible $\\sigma^2$: este modelo ya no puede mejorar mucho, ni con más datos ni con más capacidad.' };
    return { tone: 'info' as const, text: `Alta varianza: queda un hueco del ${Math.round(100 * relGap)} % y la validación aún baja (×${num(drop, 2)} desde la mitad del recorrido). Más datos ayudan; también reducir la capacidad o regularizar.` };
  })();

  return (
    <Widget
      onReset={() => {
        setN(80);
        setSigma(0.3);
        setM(11);
        setSeed(3);
      }}
      hint={en ? 'Choose a model and see whether curves meet high up (bias) or leave a gap closing as n grows (variance).' : 'Elige un modelo y mira si las curvas se juntan arriba (sesgo) o dejan un hueco que se cierra al crecer n (varianza).'}
      controls={
        <>
          <Segmented
            label={en ? 'Capacity' : 'Capacidad'}
            value={preset ?? ('' as Preset)}
            options={(Object.keys(PRESETS) as Preset[]).map((k) => ({ value: k, label: en ? labels[k] : PRESETS[k].label }))}
            onChange={(k) => setM(PRESETS[k].M)}
          />
          <Slider label={en ? 'Degree $M$' : 'Grado $M$'} value={M} min={0} max={12} step={1} onChange={setM} format={(v) => `${v}  (p = ${v + 1})`} />
          <ControlGroup title={en ? 'Data' : 'Datos'}>
            <Slider label={en ? 'Sample size $N$' : 'Tamaño de la muestra $N$'} value={N} min={40} max={400} step={20} onChange={setN} format={(v) => `${v}`} />
            <Slider label={en ? 'Noise $\\sigma$' : 'Ruido $\\sigma$'} value={sigma} min={0.05} max={0.6} step={0.05} onChange={setSigma} />
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'New data' : 'Nuevos datos'}</Button>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Parameters $p$' : 'Parámetros $p$'} value={`${p}`} />
          <Readout label={`${en ? 'Training' : 'Entrenamiento'} n = ${result.sizes[last]}`} value={num(trL, 4)} color={ROLE.data} />
          <Readout label={`${en ? 'Validation' : 'Validación'} n = ${result.sizes[last]}`} value={num(vaL, 4)} color="var(--viz-5)" />
          <Readout label={en ? 'Irreducible error $\\sigma^2$' : 'Error irreducible $\\sigma^2$'} value={num(floor, 4)} />
          <Readout label={en ? 'Best possible error at degree $M$' : 'Mejor error posible con grado $M$'} value={num(bestPossible, 4)} />
          <Callout tone={diagnosis.tone}>
            <RichText text={diagnosis.text} />
          </Callout>
        </>
      }
    >
      <PanelTitle text={en ? `Learning curves: median and quartiles of ${R} 80/20 splits (log scale)` : `Curvas de aprendizaje: mediana y cuartiles de ${R} particiones 80/20 (escala log)`} />
      <LineChart
        height={narrow ? 280 : 340}
        endDots={false}
        x={{ label: en ? 'training examples n' : 'ejemplos de entrenamiento n', domain: [0, result.sizes[last]] }}
        y={{ log: true, domain: [Y_LO, Y_HI], format: (v) => sci(v, 0).replace('1 · ', '') }}
        series={[
          {
            name: en ? 'training' : 'entrenamiento',
            color: ROLE.data,
            points: result.sizes.map((n, k) => [n, clampLog(result.tr[k].med)]),
            band: result.sizes.map((n, k) => [n, clampLog(result.tr[k].lo), clampLog(result.tr[k].hi)]),
          },
          {
            name: en ? 'validation' : 'validación',
            color: 'var(--viz-5)',
            points: result.sizes.map((n, k) => [n, clampLog(result.va[k].med)]),
            band: result.sizes.map((n, k) => [n, clampLog(result.va[k].lo), clampLog(result.va[k].hi)]),
          },
          { name: en ? 'best possible at degree M' : 'mejor posible con grado M', color: ROLE.truth, dashed: true, points: [[0, clampLog(bestPossible)], [result.sizes[last], clampLog(bestPossible)]] },
          { name: '$\\sigma^2$', color: 'var(--ink-3)', dashed: true, points: [[0, floor], [result.sizes[last], floor]] },
        ]}
      />
      <div style={{ font: '0.78rem var(--font-sans)', color: 'var(--ink-3)', margin: '0.35rem 0 0' }}>
        <RichText text={en ? 'With $n \\le p$ the polynomial interpolates: training error is 0 and drawn on the lower edge; values above 100 appear on the upper edge.' : 'Con $n \\le p$ el polinomio interpola: el error de entrenamiento es 0 y se dibuja en el borde inferior; los valores por encima de 100, en el superior.'} />
      </div>
    </Widget>
  );
}
