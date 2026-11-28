import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  FunctionGraph,
  Segment,
  Slider,
  Segmented,
  Toggle,
  Readout,
  Legend,
  Callout,
  RichText,
  LineChart,
  useNarrow,
  num,
  ROLE,
} from '@/widgets/kit';
import { Rects, PlotText, studentPdf, normalPdf, studentAbsMoment, normalAbsMoment, cumulativeFromZero, lookupLog, fmtPow10, supNum, type RectSpec } from './lib';

/*
  Interactivo 3 de m03-l02: ¿converge la cola?
  Pregunta: ¿para qué p tiene área finita x^(−p) cerca de 0 y cerca de ∞, y qué tiene eso que ver con las medias?
  Modo «Potencias»: el lector mueve p, R y ε y ve las áreas ∫₁^R x^(−p) y ∫_ε^1 x^(−p) y su evolución al crecer R
  y 1/ε. Descubre el umbral p = 1 en los dos sentidos (opuestos). Con el cambio u = ln x el integrando pasa a ser
  e^((1−p)u): el caso frontera p = 1 es la constante 1, cuya área crece linealmente en ln R.
  Modo «Momentos»: la cola de |x|^k p_ν(x) en la t de Student se comporta como x^(k−ν−1), así que E|X|^k existe si y
  solo si ν > k. Con ν = 1 (Cauchy) ni siquiera existe la media: ∫_{−R}^{R} |x| p(x) dx crece como (2/π) ln R.
*/

const LOGMAX = 6;
const YCAP = 14;
const XMAX = 5;
const UMAX = LOGMAX * Math.LN10;

/** corta una curva creciente donde sale por arriba (y = top), en lugar de aplastarla contra el borde:
    una curva aplastada parece estabilizarse, que es justo lo contrario de lo que pasa */
function cutAt(pts: [number, number][], top: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    if (y <= top) {
      out.push([x, y]);
      continue;
    }
    if (i > 0) {
      const [x0, y0] = pts[i - 1];
      const t = (top - y0) / (y - y0);
      // eje x logarítmico: interpola en log x para que el corte caiga sobre la curva dibujada
      out.push([x0 > 0 ? Math.exp(Math.log(x0) + t * (Math.log(x) - Math.log(x0))) : x0 + t * (x - x0), top]);
    }
    break;
  }
  return out;
}

function tailArea(p: number, R: number) {
  return Math.abs(p - 1) < 1e-9 ? Math.log(R) : (Math.pow(R, 1 - p) - 1) / (1 - p);
}
function originArea(p: number, eps: number) {
  return Math.abs(p - 1) < 1e-9 ? -Math.log(eps) : (1 - Math.pow(eps, 1 - p)) / (1 - p);
}

const fmtArea = (v: number) => {
  if (!Number.isFinite(v)) return '∞';
  if (v < 1e5) return num(v, 3);
  const e = Math.floor(Math.log10(v));
  return `${(v / 10 ** e).toFixed(2)}·10${supNum('^' + e)}`;
};

/** rectángulos finos bajo f entre a y b (malla uniforme o geométrica), recortados a la altura visible */
function strips(f: (x: number) => number, a: number, b: number, n: number, top: number, geometric = false): RectSpec[] {
  const out: RectSpec[] = [];
  if (b <= a) return out;
  for (let i = 0; i < n; i++) {
    const x0 = geometric ? a * Math.pow(b / a, i / n) : a + ((b - a) * i) / n;
    const x1 = geometric ? a * Math.pow(b / a, (i + 1) / n) : a + ((b - a) * (i + 1)) / n;
    const mid = geometric ? Math.sqrt(x0 * x1) : (x0 + x1) / 2;
    out.push({ x0, x1, y0: 0, y1: Math.min(top, f(mid)) });
  }
  return out;
}

const caption = (t: string) => (
  <div style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
    <RichText text={t} />
  </div>
);

type KKey = '1' | '2' | '3' | '4';

export default function ImproperTail({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<'powers' | 'moments'>('powers');
  const [p, setP] = useState(1.5);
  const [lr, setLr] = useState(1);
  const [le, setLe] = useState(1);
  const [logScale, setLogScale] = useState(false);
  const [nu, setNu] = useState(1);
  const [k, setK] = useState<KKey>('1');
  const [lrM, setLrM] = useState(3);
  const narrow = useNarrow();

  const reset = () => {
    setMode('powers');
    setP(1.5);
    setLr(1);
    setLe(1);
    setLogScale(false);
    setNu(1);
    setK('1');
    setLrM(3);
  };

  /* ---------------- potencias ---------------- */
  const R = Math.pow(10, lr);
  const eps = Math.pow(10, -le);
  const I = tailArea(p, R);
  const J = originArea(p, eps);
  const tailLim = p > 1 + 1e-9 ? 1 / (p - 1) : Infinity;
  const origLim = p < 1 - 1e-9 ? 1 / (1 - p) : Infinity;
  const powCurves = useMemo(() => {
    const tail: [number, number][] = [];
    const orig: [number, number][] = [];
    for (let i = 0; i <= 300; i++) {
      const t = Math.pow(10, (LOGMAX * i) / 300);
      tail.push([t, tailArea(p, t)]);
      orig.push([t, originArea(p, 1 / t)]);
    }
    return { tail: cutAt(tail, YCAP), orig: cutAt(orig, YCAP) };
  }, [p]);
  const g = (x: number) => Math.pow(x, -p);
  const gu = (u: number) => Math.exp((1 - p) * u);

  /* ---------------- momentos ---------------- */
  const kk = Number(k);
  const RM = Math.pow(10, lrM);
  const tables = useMemo(() => {
    if (mode !== 'moments') return null;
    return {
      t: cumulativeFromZero((x) => 2 * Math.pow(x, kk) * studentPdf(x, nu), 10 ** LOGMAX, 50),
      z: cumulativeFromZero((x) => 2 * Math.pow(x, kk) * normalPdf(x), 10 ** LOGMAX, 50),
    };
  }, [mode, nu, kk]);
  const exact = studentAbsMoment(kk, nu);
  const exactZ = normalAbsMoment(kk);
  const yTopM = Number.isFinite(exact) ? Math.min(30, Math.max(4, exactZ * 2, exact * 1.3)) : Math.max(8, exactZ * 2.5);
  const clip = (pts: [number, number][]) => cutAt(pts, yTopM);
  const MR = tables ? lookupLog(tables.t, RM) : 0;
  const tailExp = nu + 1 - kk;
  const finite = nu > kk + 1e-9;
  const fmax = [0.42, 0.62, 1.1, 2.2][kk - 1];
  const integrand = (x: number) => Math.pow(Math.abs(x), kk) * studentPdf(x, nu);
  const integrandZ = (x: number) => Math.pow(Math.abs(x), kk) * normalPdf(x);
  const isCauchy = Math.abs(nu - 1) < 1e-9;

  const plotH = narrow ? 215 : 250;
  const chartH = narrow ? 235 : 270;
  const twoCols = narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)';

  let stage;
  let controls;
  let readouts;
  if (mode === 'powers') {
    const origStrips = logScale ? strips(gu, Math.log(eps), 0, 120, 6) : strips(g, eps, 1, 160, 6, true);
    const tailStrips = logScale ? strips(gu, 0, Math.log(R), 120, 6) : strips(g, 1, Math.min(R, XMAX + 0.2), 120, 6);
    const verdict = Math.abs(p - 1) < 1e-9
      ? { tone: 'warn' as const, text: en ? '$p = 1$: both areas grow logarithmically, $\\ln R$ and $\\ln(1/\\varepsilon)$, without bound. This is the exact boundary.' : '$p = 1$: las dos áreas crecen como un logaritmo, $\\ln R$ y $\\ln(1/\\varepsilon)$, sin cota. Es la frontera exacta.' }
      : p > 1
        ? { tone: 'info' as const, text: en ? `$p > 1$: the tail converges to $1/(p - 1) = ${num(tailLim, 3)}$ and the origin diverges. No $p$ makes $\\int_0^\\infty x^{-p}\\,\\mathrm{d}x$ finite.` : `$p > 1$: la cola converge a $1/(p - 1) = ${num(tailLim, 3)}$ y el origen diverge. Ningún $p$ hace finita $\\int_0^\\infty x^{-p}\\,\\mathrm{d}x$.` }
        : { tone: 'info' as const, text: en ? `$p < 1$: the origin converges to $1/(1 - p) = ${num(origLim, 3)}$ and the tail diverges. No $p$ makes $\\int_0^\\infty x^{-p}\\,\\mathrm{d}x$ finite.` : `$p < 1$: el origen converge a $1/(1 - p) = ${num(origLim, 3)}$ y la cola diverge. Ningún $p$ hace finita $\\int_0^\\infty x^{-p}\\,\\mathrm{d}x$.` };
    stage = (
      <div style={{ display: 'grid', gridTemplateColumns: twoCols, gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          {caption(logScale ? (en ? 'In $u = \\ln x$, the area is that of $e^{(1-p)u}$' : 'En $u = \\ln x$, el área es la de $e^{(1-p)u}$') : (en ? 'Integrand $x^{-p}$ and both areas' : 'El integrando $x^{-p}$ y las dos áreas'))}
          {logScale ? (
            <Plot x={[-UMAX, UMAX]} y={[-0.25, 4]} equal={false} height={plotH} grid="major" xStep={4} yStep={1} margin={{ left: 26, bottom: 20, top: 6, right: 8 }} ariaLabel={en ? 'Integrand exp((1 − p)u) in variable u = ln x' : 'Integrando exp((1 − p)u) en la variable u = ln x'}>
              <Rects rects={origStrips} fill={ROLE.e1} fillOpacity={0.35} />
              <Rects rects={tailStrips} fill={ROLE.e2} fillOpacity={0.35} />
              <Segment from={[-UMAX, 1]} to={[UMAX, 1]} color="var(--ink-3)" width={1} dashed />
              <FunctionGraph f={gu} domain={[-UMAX, UMAX]} color="var(--ink)" width={2} />
              <PlotText at={[-UMAX, 1]} anchor="start" offset={[4, -10]} style={{ fontWeight: 400, fontSize: 11 }}>{en ? 'p = 1: constant 1' : 'p = 1: la constante 1'}</PlotText>
            </Plot>
          ) : (
            <Plot x={[-0.1, XMAX]} y={[-0.25, 4]} equal={false} height={plotH} grid="major" xStep={1} yStep={1} margin={{ left: 26, bottom: 20, top: 6, right: 8 }} ariaLabel={en ? 'Integrand x to the power −p' : 'Integrando x elevado a −p'}>
              <Rects rects={origStrips} fill={ROLE.e1} fillOpacity={0.35} />
              <Rects rects={tailStrips} fill={ROLE.e2} fillOpacity={0.35} />
              <FunctionGraph f={g} domain={[0.01, XMAX]} color="var(--ink)" width={2} samples={500} />
              {R > XMAX && (
                <PlotText at={[XMAX, 1.4]} anchor="end" offset={[-4, 0]} style={{ fontWeight: 400, fontSize: 11 }}>
                  {en ? `tail continues to ${supNum(fmtPow10(lr))} →` : `la cola sigue hasta ${supNum(fmtPow10(lr))} →`}
                </PlotText>
              )}
            </Plot>
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          {caption(en ? 'Accumulated area as $R$ and $1/\\varepsilon$ increase' : 'Área acumulada al alejar $R$ y $1/\\varepsilon$')}
          <LineChart
            height={chartH}
            series={[
              { name: en ? 'tail ∫₁ᴿ' : 'cola ∫₁ᴿ', points: powCurves.tail, color: ROLE.e2 },
              { name: en ? 'origin ∫ε¹' : 'origen ∫ε¹', points: powCurves.orig, color: ROLE.e1 },
              ...(tailLim < YCAP ? [{ name: en ? 'tail limit' : 'límite cola', points: [[1, tailLim], [10 ** LOGMAX, tailLim]] as [number, number][], color: ROLE.e2, dashed: true }] : []),
              ...(origLim < YCAP ? [{ name: en ? 'origin limit' : 'límite origen', points: [[1, origLim], [10 ** LOGMAX, origLim]] as [number, number][], color: ROLE.e1, dashed: true }] : []),
            ]}
            x={{ label: en ? 'R or 1/ε' : 'R  o  1/ε', domain: [1, 10 ** LOGMAX], log: true }}
            y={{ label: en ? 'area' : 'área', domain: [0, YCAP] }}
            marker={R}
            endDots={false}
          />
        </div>
      </div>
    );
    controls = (
      <>
        <Slider label={en ? 'Exponent $p$' : 'Exponente $p$'} value={p} min={0.2} max={2.5} step={0.01} onChange={setP} format={(v) => num(v, 2)} color={ROLE.w} />
        <Toggle label={en ? 'View in $u = \\ln x$' : 'Ver en $u = \\ln x$'} checked={logScale} onChange={setLogScale} />
        <Slider label={en ? 'Tail: up to $R$' : 'Cola: hasta $R$'} value={lr} min={0} max={LOGMAX} step={0.05} onChange={setLr} format={(v) => supNum(fmtPow10(v))} color={ROLE.e2} />
        <Slider label={en ? 'Origin: from $\\varepsilon$' : 'Origen: desde $\\varepsilon$'} value={le} min={0} max={LOGMAX} step={0.05} onChange={setLe} format={(v) => supNum(`1/${fmtPow10(v)}`)} color={ROLE.e1} />
      </>
    );
    readouts = (
      <>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(3, minmax(0, 1fr))', gap: '0 1.25rem' }}>
          <Readout label="$\int_1^R x^{-p}\,\mathrm{d}x$" value={fmtArea(I)} color={ROLE.e2} />
          <Readout label="$\int_\varepsilon^1 x^{-p}\,\mathrm{d}x$" value={fmtArea(J)} color={ROLE.e1} />
          <Readout label={en ? 'Limits: tail, origin' : 'Límites: cola, origen'} value={`${fmtArea(tailLim)},  ${fmtArea(origLim)}`} emphasis />
        </div>
        <Callout tone={verdict.tone}>
          <RichText text={verdict.text} />
        </Callout>
      </>
    );
  } else {
    stage = (
      <div style={{ display: 'grid', gridTemplateColumns: twoCols, gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          {caption(`${en ? 'Integrand' : 'Integrando'} $|x|^{${kk}}\\,p(x)$`)}
          <Plot x={[-8, 8]} y={[-0.04 * fmax, fmax]} equal={false} height={plotH} grid="major" xStep={2} yStep={fmax / 4 > 0.3 ? 0.5 : 0.1} margin={{ left: 30, bottom: 20, top: 6, right: 8 }} ariaLabel={en ? 'Moment integrand for Student t and normal distributions' : 'Integrando del momento para la t de Student y la normal'}>
            <Rects rects={strips(integrand, -8, 8, 160, fmax)} fill={ROLE.u} fillOpacity={0.2} />
            <FunctionGraph f={integrandZ} domain={[-8, 8]} color="var(--ink-2)" width={1.5} dashed />
            <FunctionGraph f={integrand} domain={[-8, 8]} color={ROLE.u} width={2} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          {caption(en ? `$\\int_{-R}^{R} |x|^{${kk}}\\,p(x)\\,\\mathrm{d}x$ as $R$ grows` : `$\\int_{-R}^{R} |x|^{${kk}}\\,p(x)\\,\\mathrm{d}x$ al crecer $R$`)}
          <LineChart
            height={chartH}
            series={[
              { name: isCauchy ? 'Cauchy' : `t, ν = ${num(nu, 2)}`, points: tables ? clip(tables.t) : [], color: ROLE.u },
              { name: 'normal', points: tables ? clip(tables.z) : [], color: 'var(--ink-2)', dashed: true },
              ...(Number.isFinite(exact) && exact < yTopM ? [{ name: en ? 't-distribution E|X|ᵏ' : 'E|X|ᵏ de la t', points: [[1, exact], [10 ** LOGMAX, exact]] as [number, number][], color: ROLE.e2, dashed: true }] : []),
            ]}
            x={{ label: 'R', domain: [1, 10 ** LOGMAX], log: true }}
            y={{ label: en ? 'truncated integral' : 'integral truncada', domain: [0, yTopM] }}
            marker={RM}
            endDots={false}
          />
        </div>
      </div>
    );
    controls = (
      <>
        <Slider label={en ? 'Degrees of freedom $\\nu$' : 'Grados de libertad $\\nu$'} value={nu} min={0.5} max={6} step={0.05} onChange={setNu} format={(v) => (Math.abs(v - 1) < 1e-9 ? '1 (Cauchy)' : num(v, 2))} color={ROLE.u} />
        <Slider label={en ? 'Truncation $R$' : 'Truncamiento $R$'} value={lrM} min={0} max={LOGMAX} step={0.05} onChange={setLrM} format={(v) => supNum(fmtPow10(v))} color={ROLE.e2} />
        <Segmented label={en ? 'Moment $\\E|X|^k$' : 'Momento $\\E|X|^k$'} value={k} options={[{ value: '1', label: 'k = 1' }, { value: '2', label: 'k = 2' }, { value: '3', label: 'k = 3' }, { value: '4', label: 'k = 4' }]} onChange={setK} />
      </>
    );
    readouts = (
      <>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(3, minmax(0, 1fr))', gap: '0 1.25rem' }}>
          <Readout label={en ? 'Tail exponent $q = \\nu + 1 - k$' : 'Exponente de la cola $q = \\nu + 1 - k$'} value={num(tailExp, 2)} emphasis />
          <Readout label="$\int_{-R}^{R} |x|^k p(x)\,\mathrm{d}x$" value={fmtArea(MR)} color={ROLE.u} />
          <Readout label={en ? 'Exact $\\E|X|^k$' : '$\\E|X|^k$ exacto'} value={finite ? num(exact, 4) : '∞'} color={ROLE.e2} />
        </div>
        <Callout tone={finite ? 'good' : 'warn'}>
          <RichText
            text={
              finite
                ? (en ? `$|x|^${kk} p(x) \\sim C x^{-q}$ with $q = ${num(tailExp, 2)} > 1$: the tail is integrable and $\\E|X|^${kk}$ finite. All normal moments exist.` : `$|x|^${kk} p(x) \\sim C x^{-q}$ con $q = ${num(tailExp, 2)} > 1$: la cola es integrable y $\\E|X|^${kk}$ es finito. En la normal existen todos los momentos.`)
                : isCauchy && kk === 1
                  ? (en ? 'Cauchy: $|x|\\,p(x) \\sim 1/(\\pi x)$, a tail with $q = 1$. The truncated integral grows as $(2/\\pi)\\ln R$: the mean does not exist.' : 'Cauchy: $|x|\\,p(x) \\sim 1/(\\pi x)$, una cola con $q = 1$. La integral truncada crece como $(2/\\pi)\\ln R$: la media no existe.')
                  : (en ? `$q = ${num(tailExp, 2)} \\le 1$: the tail is not integrable and $\\E|X|^${kk} = \\infty$. We need $\\nu > ${kk}$.` : `$q = ${num(tailExp, 2)} \\le 1$: la cola no es integrable y $\\E|X|^${kk} = \\infty$. Hace falta $\\nu > ${kk}$.`)
            }
          />
        </Callout>
      </>
    );
  }

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={mode === 'powers' ? (en ? 'Cross $p = 1$ and move $R$ and $\\varepsilon$ outward: which curve stabilizes? Enable $u = \\ln x$ to see why.' : 'Cruza $p = 1$ y aleja $R$ y $\\varepsilon$: ¿qué curva se estabiliza? Activa $u = \\ln x$ para ver por qué.') : (en ? 'Move $\\nu$ to $k$ or below and watch the truncated integral stop stabilizing.' : 'Lleva $\\nu$ hasta $k$ o por debajo y mira cómo la integral truncada deja de estabilizarse.')}
      controls={
        <>
          <Segmented
            label={en ? 'Mode' : 'Modo'}
            value={mode}
            options={[
              { value: 'powers', label: en ? 'Powers' : 'Potencias' },
              { value: 'moments', label: en ? 'Moments' : 'Momentos' },
            ]}
            onChange={setMode}
          />
          {controls}
        </>
      }
      readouts={readouts}
    >
      {stage}
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={
            mode === 'powers'
              ? [
                  { label: en ? 'area at the origin, $[\\varepsilon, 1]$' : 'área en el origen, $[\\varepsilon, 1]$', color: ROLE.e1, kind: 'area' },
                  { label: en ? 'tail area, $[1, R]$' : 'área de la cola, $[1, R]$', color: ROLE.e2, kind: 'area' },
                ]
              : [
                  { label: en ? 'Student t with $\\nu$ degrees of freedom' : 't de Student con $\\nu$ grados de libertad', color: ROLE.u, kind: 'line' },
                  { label: en ? 'standard normal, for reference' : 'normal estándar, como referencia', color: 'var(--ink-2)', kind: 'dash' },
                ]
          }
        />
      </div>
    </Widget>
  );
}
