import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Legend, RichText } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linePath, linearTicks, rng, f2, clamp, bernLogLik, type Scale } from './lib';

/*
  Interactivo 1 de m05-l06: la curvatura es información.
  Pregunta: ¿por qué estimar p ≈ 0.01 es "más fácil" (en valor absoluto) que estimar p ≈ 0.5, y qué mide la anchura de la log-verosimilitud?
  Dos paneles con la misma n y dos p verdaderos. Cada uno dibuja ℓ(p) − ℓ(p̂) para una muestra concreta de Bernoulli,
  la parábola osculadora en el máximo (su curvatura es la información observada J = n / (p̂(1 − p̂))) y tres intervalos:
  el de verosimilitud exacto (caída de 1.92), el que implica la parábola (p̂ ± 1.96/√J) y la banda de Cramér-Rao en el p verdadero.
*/

const U_MAX = 2000;
const DROP = 1.92; // ½ · 1.96²

interface PanelData {
  p0: number;
  k: number;
  phat: number;
  boundary: boolean;
  J: number;
  lo: number;
  hi: number;
  xs: number[];
  ll: number[];
  par: number[];
  lrLo: number;
  lrHi: number;
  waldLo: number;
  waldHi: number;
  crLo: number;
  crHi: number;
  crWidth: number;
}

function buildPanel(u: Float64Array, n: number, p0: number, mode: 'common' | 'own'): PanelData {
  let k = 0;
  for (let i = 0; i < n; i++) if (u[i] < p0) k++;
  const phat = k / n;
  const boundary = k === 0 || k === n;
  const J = boundary ? Infinity : n / (phat * (1 - phat));
  const sdRef = mode === 'common' ? Math.sqrt(0.25 / n) : Math.sqrt((p0 * (1 - p0)) / n);
  const W = Math.min(0.5, 4.4 * sdRef);
  const lo = clamp(p0 - W, 0, 1 - 2 * W);
  const hi = lo + 2 * W;
  const N = 360;
  const a = Math.max(lo, 1e-4);
  const b = Math.min(hi, 1 - 1e-4);
  const xs: number[] = [];
  const ll: number[] = [];
  const par: number[] = [];
  const l0 = bernLogLik(k, n, boundary ? (k === 0 ? 1e-9 : 1 - 1e-9) : phat);
  for (let i = 0; i <= N; i++) {
    const p = a + ((b - a) * i) / N;
    xs.push(p);
    ll.push(bernLogLik(k, n, p) - l0);
    par.push(boundary ? NaN : -0.5 * J * (p - phat) ** 2);
  }
  let lrLo = NaN;
  let lrHi = NaN;
  for (let i = 0; i <= N; i++)
    if (ll[i] >= -DROP) {
      if (Number.isNaN(lrLo)) lrLo = xs[i];
      lrHi = xs[i];
    }
  const se = Math.sqrt(1 / J);
  const sdCr = Math.sqrt((p0 * (1 - p0)) / n);
  return {
    p0,
    k,
    phat,
    boundary,
    J,
    lo,
    hi,
    xs,
    ll,
    par,
    lrLo,
    lrHi,
    waldLo: phat - 1.96 * se,
    waldHi: phat + 1.96 * se,
    crLo: p0 - 1.96 * sdCr,
    crHi: p0 + 1.96 * sdCr,
    crWidth: 2 * 1.96 * sdCr,
  };
}

const info = (p: number) => 1 / (p * (1 - p));

export default function CurvatureIsInformation({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [n, setN] = useState(200);
  const [pA, setPA] = useState(0.5);
  const [pB, setPB] = useState(0.01);
  const [seed, setSeed] = useState(12);
  const [mode, setMode] = useState<'common' | 'own'>('common');
  const [refA, wA] = useWidth<HTMLDivElement>(340, 250);
  const [refB, wB] = useWidth<HTMLDivElement>(340, 250);

  const uA = useMemo(() => {
    const g = rng(seed * 7919 + 11);
    return Float64Array.from({ length: U_MAX }, () => g.uniform());
  }, [seed]);
  const uB = useMemo(() => {
    const g = rng(seed * 104729 + 29);
    return Float64Array.from({ length: U_MAX }, () => g.uniform());
  }, [seed]);

  const A = useMemo(() => buildPanel(uA, n, pA, mode), [uA, n, pA, mode]);
  const B = useMemo(() => buildPanel(uB, n, pB, mode), [uB, n, pB, mode]);

  const hP = narrow ? 270 : 300;
  const m = { l: 40, r: 12, t: 14, b: 36 };
  const YMIN = -7.4;
  const YMAX = 0.7;
  const yTicks = [-6, -4, -2, 0].map((v) => ({ v, label: f2(v, 0) }));

  const panel = (d: PanelData, w: number, ref: (el: HTMLDivElement | null) => void, label: string) => {
    const sx: Scale = scaleOf(d.lo, d.hi, m.l, w - m.r);
    const sy: Scale = scaleOf(YMIN, YMAX, hP - m.b, m.t);
    const bar = (a: number, b: number, y: number, color: string, wd = 5) => {
      if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
      return <line x1={sx(Math.max(a, d.lo))} x2={sx(Math.min(b, d.hi))} y1={sy(y)} y2={sy(y)} stroke={color} strokeWidth={wd} strokeLinecap="butt" />;
    };
    return (
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={label} />
        </div>
        <div ref={ref} style={{ minWidth: 0 }}>
          <Frame width={w} height={hP} m={m} sx={sx} sy={sy} xTicks={linearTicks(d.lo, d.hi, 4)} yTicks={yTicks} xLabel="p" yLabel={'ℓ(p) − ℓ(p̂)'} ariaLabel={en ? 'Bernoulli log likelihood and osculating parabola' : 'Log-verosimilitud de una Bernoulli con su parábola osculadora'}>
            <line x1={m.l} x2={w - m.r} y1={sy(-DROP)} y2={sy(-DROP)} stroke="var(--ink-3)" strokeDasharray="3 4" strokeWidth={1} />
            <line x1={sx(d.p0)} x2={sx(d.p0)} y1={m.t} y2={hP - m.b} stroke="var(--ink-2)" strokeDasharray="5 4" strokeWidth={1.4} />
            {!d.boundary && <path d={linePath(d.xs, d.par, sx, sy)} fill="none" stroke="var(--viz-2)" strokeWidth={2.2} strokeDasharray="6 4" />}
            <path d={linePath(d.xs, d.ll, sx, sy)} fill="none" stroke="var(--viz-1)" strokeWidth={2.8} strokeLinejoin="round" />
            {bar(d.lrLo, d.lrHi, -4.7, 'var(--viz-1)')}
            {!d.boundary && bar(d.waldLo, d.waldHi, -5.5, 'var(--viz-2)')}
            {bar(d.crLo, d.crHi, -6.3, 'var(--ink-2)')}
            <circle cx={sx(d.phat)} cy={sy(0)} r={4.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />
            <SvgText x={w - m.r - 6} y={sy(-DROP) - 5} anchor="end" color="var(--ink-3)" size={10}>
              {en ? 'drop 1.92' : 'caída 1.92'}
            </SvgText>
            {d.boundary && (
              <SvgText x={(m.l + w - m.r) / 2} y={m.t + 34} anchor="middle" color="var(--viz-8)" size={11}>
                {en ? `k = ${d.k}: MLE is on the boundary, so no parabola` : `k = ${d.k}: el EMV está en la frontera, no hay parábola`}
              </SvgText>
            )}
          </Frame>
        </div>
      </div>
    );
  };

  const width = (a: number, b: number) => (Number.isFinite(a) && Number.isFinite(b) ? f2(b - a, 3) : en ? 'n/a' : 'n/d');
  const reset = () => {
    setN(200);
    setPA(0.5);
    setPB(0.01);
    setSeed(12);
    setMode('common');
  };

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Same $n$, two $p$ values. Log-likelihood curvature at the maximum is observed information: greater curvature means a narrower interval. Switch to individual zoom to see each curve’s shape.' : 'Misma $n$, dos $p$. La curvatura de la log-verosimilitud en el máximo es la información observada: a más curvatura, intervalo más estrecho. Cambia a «zoom propio» para ver la forma de cada curva.'}
      controls={
        <>
          <Slider label={en ? 'Sample size $n$' : 'Tamaño muestral $n$'} value={n} min={5} max={1000} step={5} onChange={setN} format={(x) => String(x)} />
          <Slider label={en ? 'Left panel $p$' : '$p$ del panel izquierdo'} value={pA} min={0.05} max={0.95} step={0.01} onChange={setPA} format={(x) => f2(x, 2)} color="var(--viz-1)" />
          <Slider label={en ? 'Right panel $p$' : '$p$ del panel derecho'} value={pB} min={0.005} max={0.3} step={0.005} onChange={setPB} format={(x) => f2(x, 3)} color="var(--viz-1)" />
          <Segmented label={en ? 'Horizontal axis' : 'Eje horizontal'} value={mode} options={[{ value: 'common', label: en ? 'Same scale' : 'Misma escala' }, { value: 'own', label: en ? 'Individual zoom' : 'Zoom propio' }]} onChange={setMode} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another sample' : 'Otra muestra'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Successes $k$ (left | right)' : 'Éxitos $k$ (izq | der)'} value={`${A.k} | ${B.k}`} />
          <Readout label={en ? 'Expected information per observation $I(p)=1/(p(1-p))$ (left | right)' : 'Información esperada por observación $I(p)=1/(p(1-p))$ (izq | der)'} value={`${f2(info(A.p0), 2)} | ${f2(info(B.p0), 2)}`} emphasis color="var(--viz-1)" />
          <Readout label={en ? "Observed information $J=-\\ell''(\\hat p)$ (left | right)" : "Información observada $J=-\\ell''(\\hat p)$ (izq | der)"} value={`${f2(A.J, 0)} | ${f2(B.J, 0)}`} color="var(--viz-2)" />
          <Readout label={en ? '95 % interval width: parabola | C-R bound (left)' : 'Anchura del intervalo al 95 %: parábola | cota de C-R (izq)'} value={`${width(A.waldLo, A.waldHi)} | ${f2(A.crWidth, 3)}`} />
          <Readout label={en ? '95 % interval width: parabola | C-R bound (right)' : 'Anchura del intervalo al 95 %: parábola | cota de C-R (der)'} value={`${width(B.waldLo, B.waldHi)} | ${f2(B.crWidth, 3)}`} />
          <Readout label={en ? 'Width relative to $p$ (C-R bound; left | right)' : 'Anchura relativa a $p$ (cota de C-R; izq | der)'} value={`${f2((100 * A.crWidth) / A.p0, 0)} % | ${f2((100 * B.crWidth) / B.p0, 0)} %`} />
        </>
      }
    >
      <div style={{ display: 'grid', gap: '0.6rem', minWidth: 0 }}>
        <div style={twoCols(narrow, 1)}>
          {panel(A, wA, refA, `${en ? 'Left' : 'Izquierda'}: $p = ${f2(pA, 2)}$, $n = ${n}$`)}
          {panel(B, wB, refB, `${en ? 'Right' : 'Derecha'}: $p = ${f2(pB, 3)}$, $n = ${n}$`)}
        </div>
        <Legend
          items={[
            { label: en ? 'log likelihood $\\ell(p)-\\ell(\\hat p)$' : 'log-verosimilitud $\\ell(p)-\\ell(\\hat p)$', color: 'var(--viz-1)', kind: 'line' },
            { label: en ? 'osculating parabola' : 'parábola osculadora', color: 'var(--viz-2)', kind: 'line' },
            { label: en ? 'true $p$ and Cramér–Rao band' : '$p$ verdadero y banda de Cramér-Rao', color: 'var(--ink-2)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
