import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Segment,
  FunctionGraph,
  PointMark,
  Select,
  Slider,
  Readout,
  Callout,
  RichText,
  Legend,
  LineChart,
  Player,
  useStepper,
  useNarrow,
  usePlot,
} from '@/widgets/kit';
import { PlotText, Rect, sci, px } from './lib';

/*
  Interactivo 4 de m03-l05: cuando la compacidad falla.
  Pregunta: ¿por qué hacen falta cerrado y acotado para que toda sucesión tenga una subsucesión convergente en el
  conjunto, y por qué ni eso basta en dimensión infinita?
  En los conjuntos de ℝ el panel aplica la bisección de la demostración de Bolzano-Weierstrass a los primeros N términos:
  en cada paso se queda con la mitad que contiene más términos y elige el siguiente término de la subsucesión dentro.
  En [0, 1] el límite cae en el conjunto; en (0, 1] cae en 0, que falta; en ℚ ∩ [0, 1] cae en 1/√2, que no es
  racional; en ℝ la sucesión x_n = n se escapa de todo intervalo acotado. En la bola de ℓ2, los e_n están a distancia
  √2 dos a dos y ninguna subsucesión es de Cauchy. Debajo, una función continua en el conjunto que no alcanza su
  supremo (y la misma función, en [0, 1], sí lo alcanza).
*/

type Key = 'closed' | 'halfopen' | 'rationals' | 'reals' | 'l2';
const PHI = (Math.sqrt(5) - 1) / 2;
const INV_SQRT2 = Math.SQRT1_2;
const N = 600;

interface SetSpec {
  label: string;
  setTex: string;
  seqTex: string;
  fTex: string;
  term: (n: number) => number;
  f: (x: number) => number;
  dom: [number, number];
  /** intervalo inicial de la bisección (null si no existe ninguno acotado) */
  start: [number, number] | null;
  inSet: (x: number) => boolean;
  sup: number;
  supAt: number | null;
  attained: boolean;
  why: string;
}

const trunc = (n: number) => {
  const d = Math.min(n, 15);
  return Math.floor(INV_SQRT2 * 10 ** d) / 10 ** d;
};
const tent = (x: number) => 1 - Math.abs(x - INV_SQRT2);

const SETS: Record<Exclude<Key, 'l2'>, SetSpec> = {
  closed: {
    label: '[0, 1] (compacto)',
    setTex: '[0, 1]',
    seqTex: 'x_n = \\{n\\varphi\\}',
    fTex: 'f(x) = 1 - |x - 1/\\sqrt 2|',
    term: (n) => (n * PHI) % 1,
    f: tent,
    dom: [0, 1],
    start: [0, 1],
    inSet: (x) => x >= 0 && x <= 1,
    sup: 1,
    supAt: INV_SQRT2,
    attained: true,
    why: 'Cerrado y acotado: la bisección siempre acaba en un punto del conjunto y $f$ alcanza su máximo en $1/\\sqrt 2$.',
  },
  halfopen: {
    label: '(0, 1]',
    setTex: '(0, 1]',
    seqTex: 'x_n = 1/n',
    fTex: 'f(x) = 1 - x',
    term: (n) => 1 / n,
    f: (x) => 1 - x,
    dom: [0, 1],
    start: [0, 1],
    inSet: (x) => x > 0 && x <= 1,
    sup: 1,
    supAt: 0,
    attained: false,
    why: 'Acotado pero no cerrado: toda subsucesión de $1/n$ converge a 0, que no está en el conjunto, y $f$ se acerca a 1 sin alcanzarlo.',
  },
  rationals: {
    label: 'ℚ ∩ [0, 1]',
    setTex: '\\mathbb{Q} \\cap [0, 1]',
    seqTex: 'x_n = \\lfloor 10^n/\\sqrt 2 \\rfloor / 10^n',
    fTex: 'f(x) = 1 - |x - 1/\\sqrt 2|',
    term: trunc,
    f: tent,
    dom: [0, 1],
    start: [0, 1],
    inSet: (x) => Math.abs(x - INV_SQRT2) > 1e-12 && x >= 0 && x <= 1,
    sup: 1,
    supAt: INV_SQRT2,
    attained: false,
    why: 'No es cerrado en $\\mathbb{R}$: las truncaciones decimales de $1/\\sqrt 2$ son racionales, pero su límite no. La misma $f$ que en $[0, 1]$ ya no alcanza su supremo.',
  },
  reals: {
    label: 'ℝ',
    setTex: '\\mathbb{R}',
    seqTex: 'x_n = n',
    fTex: 'f(x) = x^2/(1 + x^2)',
    term: (n) => n,
    f: (x) => (x * x) / (1 + x * x),
    dom: [-2, 30],
    start: null,
    inSet: () => true,
    sup: 1,
    supAt: null,
    attained: false,
    why: 'Cerrado pero no acotado: cualquier intervalo $[-M, M]$ contiene solo un número finito de términos de $x_n = n$, así que ninguna subsucesión es acotada ni, por tanto, convergente.',
  },
};

interface Bisection {
  intervals: [number, number][];
  picks: number[]; // índices n (desde 1) de la subsucesión
  counts: number[];
}

function bisect(term: (n: number) => number, start: [number, number], depth: number): Bisection {
  const xs = Array.from({ length: N }, (_, i) => term(i + 1));
  let [lo, hi] = start;
  const intervals: [number, number][] = [[lo, hi]];
  const counts: number[] = [xs.filter((x) => x >= lo && x <= hi).length];
  const picks: number[] = [];
  let last = 0; // último índice elegido (n)
  const firstIn = (a: number, b: number) => {
    for (let n = last + 1; n <= N; n++) if (xs[n - 1] >= a && xs[n - 1] <= b) return n;
    return 0;
  };
  const n0 = firstIn(lo, hi);
  if (n0) {
    picks.push(n0);
    last = n0;
  }
  for (let j = 1; j <= depth; j++) {
    const mid = (lo + hi) / 2;
    let cl = 0;
    let cr = 0;
    for (let n = last + 1; n <= N; n++) {
      const x = xs[n - 1];
      if (x >= lo && x <= mid) cl++;
      else if (x > mid && x <= hi) cr++;
    }
    if (cl + cr === 0) break;
    if (cl >= cr) hi = mid;
    else lo = mid;
    intervals.push([lo, hi]);
    counts.push(Math.max(cl, cr));
    const n = firstIn(lo, hi);
    if (!n) break;
    picks.push(n);
    last = n;
  }
  return { intervals, picks, counts };
}

const DEPTH = 9;
const C_SET = 'var(--viz-1)';
const C_SEQ = 'var(--ink-3)';
const C_SUB = 'var(--viz-5)';
const C_F = 'var(--viz-2)';
const C_BAD = 'var(--viz-8)';

/** Matriz de coordenadas de e_1, …, e_n (una fila por término). */
function BasisGrid({ n, hi }: { n: number; hi: number }) {
  const { sx, sy } = usePlot();
  const cells = [];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const on = i === j;
      const x0 = px(sx(j));
      const y0 = px(sy(n - i));
      const w = px(sx(j + 1) - sx(j) - 2);
      const h = px(sy(n - i - 1) - sy(n - i) - 2);
      cells.push(
        <rect key={`${i}-${j}`} x={x0 + 1} y={y0 + 1} width={Math.max(1, w)} height={Math.max(1, h)} rx={2} fill={on ? (i === hi ? C_SUB : C_SET) : 'var(--viz-grid)'} fillOpacity={on ? 0.9 : 0.5} />,
      );
    }
  return <g>{cells}</g>;
}

export default function CompactnessFailures() {
  const [key, setKey] = useState<Key>('halfopen');
  const [dim, setDim] = useState(8);
  const stepper = useStepper(DEPTH + 1, { interval: 700, startAtEnd: true });
  const narrow = useNarrow();
  const j = stepper.step;

  const S = key === 'l2' ? null : SETS[key];
  const bis = useMemo(() => (S && S.start ? bisect(S.term, S.start, DEPTH) : null), [S]);

  const reset = () => {
    setKey('halfopen');
    setDim(8);
    stepper.setPlaying(false);
    stepper.setStep(DEPTH);
  };

  const controls = (
    <>
      <Select
        label="Conjunto"
        value={key}
        options={[
          ...(Object.keys(SETS) as Exclude<Key, 'l2'>[]).map((k) => ({ value: k as Key, label: SETS[k].label })),
          { value: 'l2' as Key, label: 'Bola unidad cerrada de ℓ²' },
        ]}
        onChange={(k) => {
          setKey(k);
          stepper.setPlaying(false);
          stepper.setStep(DEPTH);
        }}
      />
      {key === 'l2' ? (
        <Slider label="Dimensión $n$ de la truncación" value={dim} min={2} max={14} step={1} onChange={(v) => setDim(Math.round(v))} format={(v) => String(Math.round(v))} />
      ) : (
        <Player stepper={stepper} label={(s) => `bisección: paso ${s}`} />
      )}
    </>
  );

  if (key === 'l2') {
    const fe = Array.from({ length: dim }, (_, i) => [i + 1, 1 - 1 / (i + 1)] as [number, number]);
    return (
      <Widget
        onReset={reset}
        hint="Aumenta la dimensión: en cada $\mathbb{R}^n$ la bola es compacta y $f$ alcanza su máximo en $\vb{e}_n$, pero el máximo se escapa hacia coordenadas cada vez más lejanas."
        controls={controls}
        readouts={
          <>
            <Readout label="$\|\vb{e}_i - \vb{e}_j\|_2$ para $i \neq j$" value="√2 ≈ 1.414" emphasis />
            <Readout label={`Máximo de $f$ en la bola de $\\mathbb{R}^{${dim}}$`} value={`1 − 1/${dim} = ${sci(1 - 1 / dim)}`} />
            <Readout label="$\sup f$ en la bola de $\ell^2$" value="1, no se alcanza" />
            <Callout tone="warn">
              <RichText text="Cerrada y acotada, pero no compacta: los $\vb{e}_n$ están a distancia $\sqrt 2$ dos a dos, así que ninguna subsucesión es de Cauchy. Y la función continua $f(\vb{x}) = \sum_k (1 - 1/k)\,x_k^2$ tiene supremo 1 sin máximo: $f(\vb{x}) = 1$ exigiría $\sum_k x_k^2/k = 0$ con $\|\vb{x}\|_2 = 1$." />
            </Callout>
          </>
        }
      >
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'center' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
              <RichText text={`Coordenadas de $\\vb{e}_1, \\dots, \\vb{e}_{${dim}}$ (una fila por término)`} />
            </div>
            <Plot x={[0, dim]} y={[0, dim]} height={narrow ? 260 : 300} grid={false} axes={false} ticks={false} ariaLabel="Matriz de coordenadas de los vectores de la base canónica">
              <BasisGrid n={dim} hi={dim - 1} />
            </Plot>
          </div>
          <div style={{ minWidth: 0 }}>
            <LineChart
              height={narrow ? 220 : 300}
              series={[
                { name: 'f(eₖ) = 1 − 1/k', points: fe, color: C_SUB },
                { name: 'sup f = 1', points: [[1, 1], [Math.max(2, dim), 1]], color: 'var(--ink-2)', dashed: true },
              ]}
              x={{ label: 'k', domain: [1, Math.max(2, dim)] }}
              y={{ label: 'f', domain: [0, 1.1] }}
            />
          </div>
        </div>
      </Widget>
    );
  }

  const spec = S!;
  const [da, db] = spec.dom;
  const pad = (db - da) * 0.04;
  const shown = bis ? bis.intervals.slice(0, j + 1) : [];
  const picks = bis ? bis.picks.slice(0, j + 1) : [];
  const cur = shown[shown.length - 1];
  const L = cur ? (cur[0] + cur[1]) / 2 : NaN;
  const finalL = bis ? (bis.intervals[bis.intervals.length - 1][0] + bis.intervals[bis.intervals.length - 1][1]) / 2 : NaN;
  const limitIn = bis ? spec.inSet(key === 'halfopen' ? 0 : key === 'rationals' ? INV_SQRT2 : finalL) : false;
  const termsShown = key === 'reals' ? 30 : key === 'closed' ? 160 : 40;
  const terms = Array.from({ length: termsShown }, (_, i) => spec.term(i + 1)).filter((x) => x >= da - pad && x <= db + pad);
  const yLine = 0.55;
  const rowY = (r: number) => 0.2 - r * 0.14;
  const yMin = rowY(DEPTH) - 0.12;

  const status = spec.attained
    ? { tone: 'good' as const, text: spec.why }
    : { tone: 'warn' as const, text: spec.why };

  return (
    <Widget
      onReset={reset}
      hint="Elige un conjunto y reproduce la bisección: en cada paso se conserva la mitad con más términos y se elige uno dentro. ¿Dónde acaba el límite?"
      controls={controls}
      readouts={
        <>
          <Readout label="Sucesión" value={spec.seqTex} tex />
          {bis && cur && (
            <>
              <Readout label={`Intervalo del paso ${shown.length - 1}`} value={`[${cur[0].toFixed(4)}, ${cur[1].toFixed(4)}]`} />
              <Readout label="Términos dentro (de los 600 primeros)" value={String(bis.counts[shown.length - 1])} />
              <Readout
                label="Subsucesión $n_1 < n_2 < \cdots$"
                value={picks.length > 3 ? `…, ${picks.slice(-3).join(', ')}` : picks.join(', ')}
              />
              <Readout label="Límite de la subsucesión" value={key === 'halfopen' ? '0' : key === 'rationals' ? '1/√2 ≈ 0.70711' : `≈ ${L.toFixed(5)}`} emphasis />
              <Readout label={`¿Está en $${spec.setTex}$?`} value={limitIn ? 'sí' : 'no'} color={limitIn ? undefined : C_BAD} />
            </>
          )}
          <Readout label={`$\\sup f$ en $${spec.setTex}$`} value={spec.attained ? '1, se alcanza' : '1, no se alcanza'} color={spec.attained ? undefined : C_BAD} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
        <RichText text={`El conjunto $${spec.setTex}$, los primeros términos de $${spec.seqTex}$ y los intervalos de la bisección`} />
      </div>
      <Plot x={[da - pad, db + pad]} y={[yMin, 0.85]} equal={false} height={narrow ? 210 : 250} grid={false} axes={false} ticks={false} ariaLabel="Recta real con el conjunto, la sucesión y la bisección">
        {/* el conjunto */}
        {key === 'rationals' ? (
          <Segment from={[0, yLine]} to={[1, yLine]} color={C_SET} width={3} dashed />
        ) : key === 'reals' ? (
          <Segment from={[da - pad, yLine]} to={[db + pad, yLine]} color={C_SET} width={3} />
        ) : (
          <Segment from={[0, yLine]} to={[1, yLine]} color={C_SET} width={3} />
        )}
        {key !== 'reals' && (
          <>
            <PointMark at={[0, yLine]} color={C_SET} r={4.5} hollow={key === 'halfopen'} />
            <PointMark at={[1, yLine]} color={C_SET} r={4.5} />
            <PlotText at={[0, yLine]} offset={[0, -16]}>
              0
            </PlotText>
            <PlotText at={[1, yLine]} offset={[0, -16]}>
              1
            </PlotText>
          </>
        )}
        {key === 'reals' &&
          [0, 10, 20, 30].map((t) => (
            <PlotText key={t} at={[t, yLine]} offset={[0, -16]}>
              {String(t)}
            </PlotText>
          ))}
        {/* términos */}
        {terms.map((x, i) => (
          <Segment key={i} from={[x, yLine - 0.09]} to={[x, yLine + 0.09]} color={C_SEQ} width={1.25} opacity={0.65} />
        ))}
        {/* escalera de la bisección */}
        {shown.map((iv, r) => (
          <Rect key={r} x0={iv[0]} x1={iv[1]} y0={rowY(r) - 0.045} y1={rowY(r) + 0.045} fill={r === shown.length - 1 ? C_SUB : C_SET} opacity={r === shown.length - 1 ? 0.75 : 0.28} rx={2} />
        ))}
        {picks.map((n, r) => (
          <PointMark key={`p${r}`} at={[spec.term(n), yLine]} color={C_SUB} r={r === picks.length - 1 ? 5 : 3.5} />
        ))}
        {bis && (
          <>
            <Segment from={[finalL, rowY(DEPTH) - 0.06]} to={[finalL, yLine + 0.2]} color={limitIn ? C_SUB : C_BAD} width={1.25} dashed />
            {!limitIn && <PointMark at={[finalL, yLine]} color={C_BAD} r={5} hollow />}
          </>
        )}
        {!bis && (
          <PlotText at={[(da + db) / 2, rowY(3)]} style={{ fontWeight: 500 }}>
            ningún intervalo acotado contiene infinitos términos
          </PlotText>
        )}
      </Plot>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0.2rem 0.25rem' }}>
        <RichText text={`Una función continua en el conjunto: $${spec.fTex}$`} />
      </div>
      <Plot x={[da - pad, db + pad]} y={[-0.08, 1.15]} equal={false} height={narrow ? 150 : 170} grid={false} axes={false} ticks={false} ariaLabel="Gráfica de la función continua y su supremo">
        <Segment from={[da - pad, 0]} to={[db + pad, 0]} color="var(--viz-axis)" width={1} />
        <Segment from={[da - pad, 1]} to={[db + pad, 1]} color="var(--ink-3)" width={1.25} dashed />
        <PlotText at={[db + pad, 1]} anchor="end" offset={[-4, -11]} style={{ fontWeight: 500, fontSize: 11 }}>
          sup f = 1
        </PlotText>
        <FunctionGraph f={spec.f} domain={key === 'reals' ? [da - pad, db + pad] : [0, 1]} color={C_F} width={2.25} samples={600} />
        {terms.slice(0, 14).map((x, i) => (
          <PointMark key={i} at={[x, spec.f(x)]} color={C_SEQ} r={2.5} />
        ))}
        {spec.supAt !== null && <PointMark at={[spec.supAt, 1]} color={spec.attained ? C_F : C_BAD} r={5} hollow={!spec.attained} />}
      </Plot>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: 'conjunto', color: C_SET, kind: 'line' },
            { label: 'términos $x_n$', color: C_SEQ, kind: 'line' },
            { label: 'subsucesión e intervalo actual', color: C_SUB, kind: 'dot' },
            { label: 'límite o máximo que falta', color: C_BAD, kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
