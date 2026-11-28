import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Toggle, Button, Readout, Legend, RichText, LiveTex } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linePath, linearTicks, f2, grid, FAMILIES, type FamKey } from './lib';

/*
  Interactivo 2 de m05-l07: la log-partición lo sabe todo.
  Pregunta: ¿de dónde salen la media y la varianza de una familia exponencial?
  El lector desliza el parámetro natural η y ve A(η) con su tangente (pendiente = E[T]) y su parábola osculatriz
  (curvatura = Var[T]); a la derecha, la distribución de X en ese η con su media y ±1 desviación típica, calculadas
  sumando la distribución (no derivando), para que se vea que coinciden. Con «Ajustar a datos», una recta de pendiente
  T̄ toca a A en el EMV: ∇A(η̂) = T̄ es la igualación de momentos.
*/

const FAM_OPTS: { value: FamKey; label: string }[] = [
  { value: 'bern', label: 'Bernoulli' },
  { value: 'pois', label: 'Poisson' },
  { value: 'normal', label: 'Normal' },
  { value: 'expo', label: 'Exponencial' },
];
const ETA_SLIDER: Record<FamKey, [number, number, number]> = {
  bern: [-4.5, 4.5, 0.8],
  pois: [-1.5, 2.3, 0.7],
  normal: [-2.5, 2.5, 0.6],
  expo: [-3.5, -0.2, -1.2],
};
const TBAR0: Record<FamKey, number> = { bern: 0.3, pois: 4.2, normal: -1.1, expo: 2.2 };
const COL_A = 'var(--ink)';
const COL_TAN = 'var(--viz-2)';
const COL_CURV = 'var(--viz-3)';
const COL_FIT = 'var(--viz-5)';
const COL_DIST = 'var(--viz-1)';

/** Media y varianza de X calculadas a partir de la masa o la densidad (sin derivar A). */
function momentsByIntegration(key: FamKey, eta: number) {
  const F = FAMILIES[key];
  let m0 = 0;
  let m1 = 0;
  let m2 = 0;
  if (F.discrete) {
    const hi = key === 'bern' ? 1 : Math.ceil(Math.exp(eta) + 14 * Math.sqrt(Math.exp(eta)) + 25);
    for (let x = 0; x <= hi; x++) {
      const p = F.pdf(x, eta);
      m0 += p;
      m1 += p * x;
      m2 += p * x * x;
    }
  } else {
    const [lo, hi] = key === 'normal' ? [eta - 12, eta + 12] : [0, 45 / -eta];
    const n = 4000;
    const hh = (hi - lo) / n;
    for (let i = 0; i <= n; i++) {
      const x = lo + i * hh;
      const w = i === 0 || i === n ? 1 : i % 2 ? 4 : 2;
      const p = F.pdf(x, eta) * w;
      m0 += p;
      m1 += p * x;
      m2 += p * x * x;
    }
    m0 *= hh / 3;
    m1 *= hh / 3;
    m2 *= hh / 3;
  }
  const mean = m1 / m0;
  return { mean, variance: m2 / m0 - mean * mean };
}

export default function LogPartition({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [fam, setFam] = useState<FamKey>('bern');
  const [eta, setEta] = useState(ETA_SLIDER.bern[2]);
  const [fit, setFit] = useState(false);
  const [tbar, setTbar] = useState(TBAR0.bern);
  const [refA, wA] = useWidth<HTMLDivElement>(400, 250);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 240);

  const F = FAMILIES[fam];
  const a = F.A(eta);
  const d1 = F.dA(eta);
  const d2 = F.d2A(eta);
  const hstep = 1e-3;
  const fd1 = (F.A(eta + hstep) - F.A(eta - hstep)) / (2 * hstep);
  const fd2 = (F.A(eta + hstep) - 2 * a + F.A(eta - hstep)) / (hstep * hstep);
  const mom = useMemo(() => momentsByIntegration(fam, eta), [fam, eta]);
  const etaHat = F.etaOfMean(tbar);

  const changeFam = (k: FamKey) => {
    setFam(k);
    setEta(ETA_SLIDER[k][2]);
    setTbar(TBAR0[k]);
  };
  const reset = () => {
    changeFam('bern');
    setFit(false);
  };

  /* ---------- panel A: la log-partición ---------- */
  const HA = narrow ? 270 : 330;
  const mA = { l: 40, r: 12, t: 16, b: 34 };
  const [e0, e1] = F.etaRange;
  const [a0, a1] = F.aRange;
  const sxA = scaleOf(e0, e1, mA.l, wA - mA.r);
  const syA = scaleOf(a0, a1, HA - mA.b, mA.t);
  const EG = useMemo(() => grid(e0, F.boundary !== undefined ? F.boundary - 1e-3 : e1, 260), [e0, e1, F.boundary]);
  const AG = EG.map((t) => F.A(t));
  const tan = [e0, e1].map((s) => a + d1 * (s - eta));
  const parab = EG.map((s) => a + d1 * (s - eta) + 0.5 * d2 * (s - eta) ** 2);
  const parabWin = EG.map((s, i) => (Math.abs(s - eta) < 1.6 / Math.sqrt(Math.max(d2, 0.05)) ? parab[i] : NaN));
  const fitLine = [e0, e1].map((s) => F.A(etaHat) + tbar * (s - etaHat));

  /* ---------- panel B: la distribución de X ---------- */
  const HB = narrow ? 230 : 330;
  const mB = { l: 40, r: 12, t: 16, b: 34 };
  const [x0, x1] = F.xRange(eta);
  const sxB = scaleOf(x0, x1, mB.l, wB - mB.r);
  const XG = useMemo(() => (F.discrete ? [] : grid(Math.max(x0, fam === 'expo' ? 0 : x0), x1, 240)), [F.discrete, x0, x1, fam]);
  const ints = F.discrete ? Array.from({ length: Math.floor(x1) + 1 }, (_, i) => i) : [];
  const dens = F.discrete ? ints.map((x) => F.pdf(x, eta)) : XG.map((x) => F.pdf(x, eta));
  const yMax = Math.max(0.2, ...dens) * 1.32;
  const syB = scaleOf(0, yMax, HB - mB.b, mB.t);
  const sd = Math.sqrt(mom.variance);
  const barY = syB(yMax * 0.9);
  const bw = Math.max(3, Math.min(26, (sxB(1) - sxB(0)) * 0.62));

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Slide $\\eta$: tangent slope is the mean and curvature is variance. Enable Fit data and find where the slope equals $\\bar T$: that is the MLE.' : 'Desliza $\\eta$: la pendiente de la tangente es la media y la curvatura, la varianza. Activa «Ajustar a datos» y busca dónde la pendiente iguala a $\\bar T$: ahí está el EMV.'}
      controls={
        <>
          <Segmented label={en ? 'Family' : 'Familia'} value={fam} options={en ? FAM_OPTS.map((o) => ({ ...o, label: o.value === 'expo' ? 'Exponential' : o.label })) : FAM_OPTS} onChange={changeFam} />
          <Slider label={en ? 'Natural parameter $\\eta$' : 'Parámetro natural $\\eta$'} value={eta} min={ETA_SLIDER[fam][0]} max={ETA_SLIDER[fam][1]} step={0.01} onChange={setEta} format={(v) => f2(v, 2)} color={COL_TAN} />
          <Toggle label={en ? 'Fit data: empirical mean $\\bar T$' : 'Ajustar a datos: media empírica $\\bar T$'} checked={fit} onChange={setFit} color={COL_FIT} />
          {fit && (
            <>
              <Slider label={en ? 'Observed $\\bar T$' : '$\\bar T$ observada'} value={tbar} min={F.meanRange[0]} max={F.meanRange[1]} step={0.01} onChange={setTbar} format={(v) => f2(v, 2)} color={COL_FIT} />
              <Button variant="primary" onClick={() => setEta(Math.min(ETA_SLIDER[fam][1], Math.max(ETA_SLIDER[fam][0], etaHat)))}>
                {en ? 'Move η to MLE' : 'Llevar η al EMV'}
              </Button>
            </>
          )}
        </>
      }
      readouts={
        <>
          <LiveTex tex={`${F.aTex},\\qquad ${F.paramTex(eta)}`} />
          <Readout label={en ? "Slope $A'(\\eta)$ (finite differences)" : "Pendiente $A'(\\eta)$ (diferencias finitas)"} value={f2(fd1, 4)} color={COL_TAN} />
          <Readout label={en ? 'Mean $\\E_\\eta[T]$ (summing distribution)' : 'Media $\\E_\\eta[T]$ (sumando la distribución)'} value={f2(mom.mean, 4)} emphasis />
          <Readout label={en ? "Curvature $A''(\\eta)$ (finite differences)" : "Curvatura $A''(\\eta)$ (diferencias finitas)"} value={f2(fd2, 4)} color={COL_CURV} />
          <Readout label={en ? 'Variance $\\Var_\\eta[T]$ (summing distribution)' : 'Varianza $\\Var_\\eta[T]$ (sumando la distribución)'} value={f2(mom.variance, 4)} emphasis />
          <Readout label={en ? "Fisher information $I(\\eta) = A''(\\eta)$" : "Información de Fisher $I(\\eta) = A''(\\eta)$"} value={f2(d2, 4)} />
          {fit && <Readout label={en ? "$\\hat\\eta$ with $A'(\\hat\\eta) = \\bar T$ | slope − $\\bar T$" : "$\\hat\\eta$ con $A'(\\hat\\eta) = \\bar T$ | pendiente − $\\bar T$"} value={`${f2(etaHat, 3)} | ${f2(d1 - tbar, 3)}`} color={COL_FIT} emphasis={Math.abs(d1 - tbar) < 0.01 * Math.max(1, Math.abs(tbar))} />}
        </>
      }
    >
      <div style={twoCols(narrow, 1.15)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Log-partition $A(\\eta)$, tangent and osculating parabola' : 'La log-partición $A(\\eta)$, su tangente y su parábola osculatriz'} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame
              width={wA}
              height={HA}
              m={mA}
              sx={sxA}
              sy={syA}
              xTicks={linearTicks(e0, e1, 5)}
              yTicks={linearTicks(a0, a1, 4)}
              xLabel={en ? 'η (natural parameter)' : 'η (parámetro natural)'}
              ariaLabel={en ? 'Log-partition A versus natural parameter, with tangent and osculating parabola at selected point' : 'Log-partición A en función del parámetro natural, con la tangente y la parábola osculatriz en el punto elegido'}
              overlay={
                <SvgText x={Math.min(Math.max(sxA(eta), mA.l + 30), wA - mA.r - 30)} y={HA - mA.b - 6} anchor="middle" color={COL_TAN} size={10.5}>
                  η
                </SvgText>
              }
            >
              {F.boundary !== undefined && (
                <g>
                  <rect x={sxA(F.boundary)} y={mA.t} width={Math.max(0, wA - mA.r - sxA(F.boundary))} height={HA - mA.b - mA.t} fill="var(--ink-3)" opacity={0.13} />
                  <SvgText x={sxA(F.boundary) - 4} y={mA.t + 14} anchor="end" color="var(--ink-3)" size={10}>
                    A = ∞ →
                  </SvgText>
                </g>
              )}
              <path d={linePath(EG, parabWin, sxA, syA)} fill="none" stroke={COL_CURV} strokeWidth={2} strokeDasharray="6 4" />
              <path d={linePath([e0, e1], tan, sxA, syA)} fill="none" stroke={COL_TAN} strokeWidth={2} />
              {fit && <path d={linePath([e0, e1], fitLine, sxA, syA)} fill="none" stroke={COL_FIT} strokeWidth={1.8} strokeDasharray="3 4" />}
              <path d={linePath(EG, AG, sxA, syA)} fill="none" stroke={COL_A} strokeWidth={2.6} />
              {fit && <circle cx={sxA(etaHat)} cy={syA(F.A(etaHat))} r={5} fill="var(--viz-surface)" stroke={COL_FIT} strokeWidth={2.2} />}
              <line x1={sxA(eta)} x2={sxA(eta)} y1={syA(a)} y2={HA - mA.b} stroke={COL_TAN} strokeDasharray="2 3" />
              <circle cx={sxA(eta)} cy={syA(a)} r={5.5} fill={COL_TAN} stroke="var(--viz-surface)" strokeWidth={1.5} />
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: '$A(\\eta)$', color: COL_A, kind: 'line' },
                { label: en ? 'tangent: slope $= \\E[T]$' : 'tangente: pendiente $= \\E[T]$', color: COL_TAN, kind: 'line' },
                { label: en ? 'parabola: curvature $= \\Var[T]$' : 'parábola: curvatura $= \\Var[T]$', color: COL_CURV, kind: 'dash' },
                ...(fit ? [{ label: en ? 'line with slope $\\bar T$ (touches at $\\hat\\eta$)' : 'recta de pendiente $\\bar T$ (toca en $\\hat\\eta$)', color: COL_FIT, kind: 'dash' as const }] : []),
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Distribution of $X$ at this $\\eta$ (${fam === 'expo' ? 'Exponential' : F.label})` : `La distribución de $X$ en ese $\\eta$ (${F.label})`} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={HB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(Math.max(x0, fam === 'bern' ? 0 : x0), fam === 'bern' ? 1 : x1, fam === 'bern' ? 1 : 5)} yTicks={linearTicks(0, yMax, 4)} xLabel="x" ariaLabel={en ? 'Mass or density of X at selected natural parameter, with mean and standard deviation' : 'Masa o densidad de X en el parámetro natural elegido, con su media y su desviación típica'}>
              {F.discrete
                ? ints.map((x, i) => <rect key={x} x={sxB(x) - bw / 2} y={syB(dens[i])} width={bw} height={Math.max(0, syB(0) - syB(dens[i]))} fill={COL_DIST} fillOpacity={0.55} />)
                : [<path key="d" d={`${linePath(XG, dens, sxB, syB)}L${sxB(XG[XG.length - 1])},${syB(0)}L${sxB(XG[0])},${syB(0)}Z`} fill={COL_DIST} fillOpacity={0.22} stroke={COL_DIST} strokeWidth={2} />]}
              <line x1={sxB(mom.mean)} x2={sxB(mom.mean)} y1={barY} y2={HB - mB.b} stroke={COL_TAN} strokeWidth={2.4} />
              <line x1={sxB(mom.mean - sd)} x2={sxB(mom.mean + sd)} y1={barY} y2={barY} stroke={COL_CURV} strokeWidth={3} strokeLinecap="round" />
              {fit && <line x1={sxB(tbar)} x2={sxB(tbar)} y1={syB(yMax * 0.8)} y2={HB - mB.b} stroke={COL_FIT} strokeWidth={1.8} strokeDasharray="3 4" />}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: F.discrete ? (en ? 'mass $p(x \\given \\eta)$' : 'masa $p(x \\given \\eta)$') : (en ? 'density $p(x \\given \\eta)$' : 'densidad $p(x \\given \\eta)$'), color: COL_DIST, kind: 'area' },
                { label: en ? 'mean' : 'media', color: COL_TAN, kind: 'line' },
                { label: en ? 'mean ± standard deviation' : 'media ± desviación típica', color: COL_CURV, kind: 'line' },
                ...(fit ? [{ label: '$\\bar T$', color: COL_FIT, kind: 'dash' as const }] : []),
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
