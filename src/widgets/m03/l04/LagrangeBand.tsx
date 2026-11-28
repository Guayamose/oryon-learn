import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  FunctionGraph,
  Region,
  Segment,
  PointMark,
  Draggable,
  Slider,
  Segmented,
  Readout,
  LiveTex,
  Legend,
  Callout,
  RichText,
  useNarrow,
  num,
  ROLE,
} from '@/widgets/kit';
import { fval, horner, taylorCoeffs, remainderAt0, fact, sci, VBand, LogGrid, PlotText, panelTitle } from './lib';

/*
  Interactivo 3 de m03-l04: la banda de error de Lagrange.
  Pregunta: ¿cuánto se puede fiar uno de la cota de Lagrange y qué es más eficaz, subir el grado o encoger el intervalo?
  Desarrollo en 0 de eˣ, sen x o ln(1 + x). Arriba, f, Tₙ y la banda Tₙ ± Mₙ₊₁|x|ⁿ⁺¹/(n + 1)! en la que la cota
  garantiza que está f. Abajo, en escala logarítmica, el error real |Rₙ(x)| (calculado como cola de la serie, sin
  cancelación) y la cota. Se elige además el semiancho r de un intervalo [−r, r]: la lectura da el grado mínimo
  que la cota exige para un error 2⁻⁵³ en él, que es lo que decide una librería matemática.
*/

type Fn = 'exp' | 'sin' | 'log1p';

interface Spec {
  label: string;
  tex: string;
  x: [number, number];
  y: [number, number];
  x0: number;
  rs: { value: string; label: string; r: number }[];
  /** cota de |f^{(n+1)}| en el segmento entre 0 y x */
  M: (n: number, x: number) => number;
  /** texto de la cota de la derivada */
  mTex: (n: number) => string;
}

const LN2H = Math.LN2 / 2;
const SPECS: Record<Fn, Spec> = {
  exp: {
    label: 'eˣ',
    tex: 'e^x',
    x: [-4, 4],
    y: [-2, 12],
    x0: 2.2,
    rs: [
      { value: 'a', label: 'ln2/2', r: LN2H },
      { value: 'b', label: '1', r: 1 },
      { value: 'c', label: '2', r: 2 },
      { value: 'd', label: '4', r: 4 },
    ],
    M: (_n, x) => Math.exp(Math.max(0, x)),
    mTex: () => '\\max_{[0, x]} e^t = e^{\\max(0, x)}',
  },
  sin: {
    label: 'sen x',
    tex: '\\sin x',
    x: [-7, 7],
    y: [-2.5, 2.5],
    x0: 3,
    rs: [
      { value: 'a', label: 'π/4', r: Math.PI / 4 },
      { value: 'b', label: 'π/2', r: Math.PI / 2 },
      { value: 'c', label: 'π', r: Math.PI },
      { value: 'd', label: '2π', r: 2 * Math.PI },
    ],
    M: () => 1,
    mTex: () => '1',
  },
  log1p: {
    label: 'ln(1 + x)',
    tex: '\\ln(1 + x)',
    x: [-0.95, 1.6],
    y: [-3, 1.6],
    x0: -0.7,
    rs: [
      { value: 'a', label: '0.1', r: 0.1 },
      { value: 'b', label: '0.25', r: 0.25 },
      { value: 'c', label: '0.4', r: 0.4 },
      { value: 'd', label: '0.6', r: 0.6 },
    ],
    M: (n, x) => fact(n) / (1 + Math.min(0, x)) ** (n + 1),
    mTex: (n) => `\\dfrac{${n}!}{(1 + \\min(0, x))^{${n + 1}}}`,
  },
};
const TC = ROLE.u;
const FC = ROLE.truth;
const EC = ROLE.w;
const BC = ROLE.e1;
const TOL = 2 ** -53;

/** cota de Lagrange de |Rₙ(x)| */
function bound(fn: Fn, n: number, x: number): number {
  const S = SPECS[fn];
  return (S.M(n, x) * Math.abs(x) ** (n + 1)) / fact(n + 1);
}

/** cota uniforme en [−r, r] (el máximo se alcanza en un extremo, porque crece con |x|) */
function supBound(fn: Fn, n: number, r: number): number {
  return Math.max(bound(fn, n, r), bound(fn, n, -r));
}

function minDegree(fn: Fn, r: number): number | null {
  for (let n = 0; n <= 80; n++) if (supBound(fn, n, r) < TOL) return n;
  return null;
}

const L10 = (v: number) => (v > 0 ? Math.max(-19, Math.log10(v)) : -19);

export default function LagrangeBand({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [fn, setFn] = useState<Fn>('exp');
  const [n, setN] = useState(3);
  const [x, setX] = useState(SPECS.exp.x0);
  const [rKey, setRKey] = useState('a');
  const narrow = useNarrow();
  const S = SPECS[fn];
  const r = S.rs.find((o) => o.value === rKey)!.r;

  const c = useMemo(() => taylorCoeffs(fn, 0, 40), [fn]);
  const T = (t: number) => horner(c, t, n);
  const f = (t: number) => fval(fn, t);
  const Rn = remainderAt0(fn, n, x);
  const B = bound(fn, n, x);
  const ratio = Math.abs(Rn) > 0 ? B / Math.abs(Rn) : Infinity;
  const xi = fn === 'exp' && x !== 0 && Math.abs(Rn) > 0 ? Math.log((Math.abs(Rn) * fact(n + 1)) / Math.abs(x) ** (n + 1)) : null;
  const deg = minDegree(fn, r);
  const supB = supBound(fn, n, r);

  const yLo = S.y[0];
  const yHi = S.y[1];
  const clampY = (v: number) => Math.max(yLo - 1, Math.min(yHi + 1, v));
  const status =
    fn === 'log1p' && x < -0.5 && ratio > 100
      ? { tone: 'warn' as const, text: en ? 'For $x < -1/2$ the Lagrange bound grows with $n$ because $|x|/(1 + x) > 1$, even though the series converges to $\\ln(1 + x)$. The bound is sufficient, not necessary: it is not useful here.' : 'Para $x < -1/2$ la cota de Lagrange crece con $n$ porque $|x|/(1 + x) > 1$, aunque la serie sí converge a $\\ln(1 + x)$. La cota es suficiente, no necesaria: aquí no sirve.' }
      : fn === 'log1p' && x > 1
        ? { tone: 'warn' as const, text: en ? 'Outside the radius ($x > 1$): actual error and bound grow with $n$. No degree works.' : 'Fuera del radio ($x > 1$): el error real y la cota crecen con $n$. Ningún grado sirve.' }
        : ratio > 1e3
          ? { tone: 'info' as const, text: en ? `The bound is ${sci(ratio, 2)} times actual error: valid but very pessimistic.` : `La cota es ${sci(ratio, 2)} veces el error real: correcta, pero muy pesimista.` }
          : { tone: 'good' as const, text: en ? 'Actual error remains within the band, as guaranteed by the theorem.' : 'El error real queda dentro de la banda, como garantiza el teorema.' };

  const changeFn = (v: Fn) => {
    setFn(v);
    setX(SPECS[v].x0);
    setRKey('a');
  };

  return (
    <Widget
      locale={locale}
      onReset={() => {
        changeFn('exp');
        setN(3);
      }}
      hint={en ? 'Drag point $x$ along the curve and change the degree. Then choose interval $[-r, r]$ and compare required degrees.' : 'Arrastra el punto $x$ sobre la curva y cambia el grado. Elige después el intervalo $[-r, r]$ y compara los grados necesarios.'}
      controls={
        <>
          <Segmented label={en ? 'Function' : 'Función'} value={fn} options={(['exp', 'sin', 'log1p'] as Fn[]).map((id) => ({ value: id, label: en ? SPECS[id].label.replace('sen ', 'sin ') : SPECS[id].label }))} onChange={(v) => changeFn(v as Fn)} />
          <Slider label={en ? 'Degree $n$' : 'Grado $n$'} value={n} min={0} max={24} step={1} onChange={setN} format={(v) => String(v)} color={TC} />
          <Slider label={en ? 'Point $x$' : 'Punto $x$'} value={x} min={S.x[0]} max={S.x[1]} step={0.01} onChange={setX} format={(v) => num(v, 2)} color={EC} />
          <Segmented label={en ? 'Interval $[-r, r]$' : 'Intervalo $[-r, r]$'} value={rKey} options={S.rs.map((o) => ({ value: o.value, label: o.label }))} onChange={setRKey} />
        </>
      }
      readouts={
        <>
          <LiveTex tex={`\\begin{aligned} |R_{${n}}(x)| &\\le \\frac{M_{${n + 1}}\\,|x|^{${n + 1}}}{${n + 1}!} \\\\ M_{${n + 1}} &= ${S.mTex(n)} \\end{aligned}`} />
          <Readout label={en ? 'Actual error $|R_n(x)|$' : 'Error real $|R_n(x)|$'} value={sci(Math.abs(Rn))} color={EC} />
          <Readout label={en ? 'Lagrange bound' : 'Cota de Lagrange'} value={sci(B)} color={BC} />
          <Readout label={en ? 'Bound / actual error' : 'Cota / error real'} value={Number.isFinite(ratio) ? sci(ratio, 2) : '∞'} />
          {xi !== null && Number.isFinite(xi) && <Readout label={en ? 'Theorem’s $\\xi$ (between 0 and $x$)' : '$\\xi$ del teorema (está entre 0 y $x$)'} value={num(xi, 3)} />}
          <Readout label={en ? `Bound on $[-r, r]$ at degree ${n}` : `Cota en $[-r, r]$ con grado ${n}`} value={sci(supB)} />
          <Readout label={en ? 'Minimum degree for $2^{-53}$ on $[-r, r]$' : 'Grado mínimo para $2^{-53}$ en $[-r, r]$'} value={deg === null ? (en ? 'none' : 'ninguno') : String(deg)} emphasis />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? `$f(x) = ${S.tex}$, $T_{${n}}$ and band $T_{${n}} \\pm$ bound` : `$f(x) = ${S.tex}$, $T_{${n}}$ y la banda $T_{${n}} \\pm$ cota`} />
        </div>
        <Plot x={S.x} y={S.y} equal={false} height={narrow ? 220 : 270} grid="major" margin={{ left: 30, bottom: 22, top: 6, right: 6 }} ariaLabel={en ? 'Taylor polynomial with Lagrange band' : 'Polinomio de Taylor con la banda de Lagrange'}>
          <VBand a={-r} b={r} color="var(--ink-3)" opacity={0.1} />
          <Region f={(t) => clampY(T(t) + bound(fn, n, t))} g={(t) => clampY(T(t) - bound(fn, n, t))} a={S.x[0]} b={S.x[1]} color={BC} opacity={0.16} samples={300} />
          <FunctionGraph f={f} color={FC} width={2.25} samples={400} domain={fn === 'log1p' ? [-0.95, S.x[1]] : undefined} />
          <FunctionGraph f={T} color={TC} width={2.5} samples={400} />
          <Segment from={[x, T(x)]} to={[x, f(x)]} color={EC} width={2.5} />
          <PointMark at={[x, T(x)]} color={TC} r={4} />
          {xi !== null && Number.isFinite(xi) && <PointMark at={[xi, 0]} color={BC} r={4.5} label="\xi" labelOffset={[-9, -13]} />}
          <Draggable
            value={[x, f(x)]}
            onChange={(p) => setX(Math.round(p[0] * 100) / 100)}
            constrain={(p) => {
              const t = Math.min(S.x[1], Math.max(S.x[0], p[0]));
              return [t, f(t)];
            }}
            color={EC}
            r={6.5}
            label="x"
            labelOffset={[-16, -10]}
            name={en ? 'point x' : 'punto x'}
          />
        </Plot>
        <div style={{ ...panelTitle, marginTop: '0.6rem' }}>
          <RichText text={en ? 'Actual error and bound on logarithmic scale' : 'Error real y cota, en escala logarítmica'} />
        </div>
        <Plot x={S.x} y={[-19, 4]} equal={false} height={narrow ? 160 : 180} grid={false} ticks={false} axes={false} margin={{ left: 30, bottom: 6, top: 6, right: 6 }} ariaLabel={en ? 'Actual error and Lagrange bound' : 'Error real y cota de Lagrange'}>
          <VBand a={-r} b={r} color="var(--ink-3)" opacity={0.1} />
          <LogGrid />
          <Segment from={[0, -19]} to={[0, 4]} color="var(--ink-3)" width={1} dashed />
          <Segment from={[S.x[0], Math.log10(TOL)]} to={[S.x[1], Math.log10(TOL)]} color="var(--ink-2)" width={1} dashed />
          <PlotText at={[S.x[1], Math.log10(TOL)]} anchor="end" offset={[-4, -9]}>
            2⁻⁵³
          </PlotText>
          <FunctionGraph f={(t) => L10(bound(fn, n, t))} color={BC} width={2} dashed samples={300} />
          <FunctionGraph f={(t) => L10(Math.abs(remainderAt0(fn, n, t)))} color={EC} width={2.25} samples={300} />
          <Segment from={[x, -19]} to={[x, 4]} color={EC} width={1} dashed opacity={0.7} />
          <PointMark at={[x, L10(Math.abs(Rn))]} color={EC} r={4} />
          <PointMark at={[x, L10(B)]} color={BC} r={4} />
        </Plot>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: '$f$', color: FC, kind: 'line' },
            { label: `$T_{${n}}$`, color: TC, kind: 'line' },
            { label: en ? 'Lagrange band and bound' : 'banda de Lagrange y cota', color: BC, kind: 'dash' },
            { label: en ? 'actual error $|R_n(x)|$' : 'error real $|R_n(x)|$', color: EC, kind: 'line' },
            { label: en ? 'interval $[-r, r]$' : 'intervalo $[-r, r]$', color: 'var(--ink-3)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
