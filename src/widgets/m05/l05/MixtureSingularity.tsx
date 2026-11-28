import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Button, Readout, Legend, RichText } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linePath, bandPath, linearTicks, f2, mixLogLik, emMix2, logNormalPdf, type Mix2, type Tick } from './lib';

/*
  Interactivo 3 de m05-l05: una verosimilitud que explota.
  Pregunta: ¿tiene máximo la log-verosimilitud de una mezcla de dos normales con medias y varianzas libres?
  Se fija la media de la componente 1 en un dato x_j y se encoge su desviación típica σ₁. Para cada σ₁ el resto de
  parámetros (π, μ₂, σ₂ ≥ 0.3) se ajusta por EM (verosimilitud perfil). La curva tiene un máximo local razonable, un valle,
  y después crece sin límite como −log σ₁: el término del dato j vale ≈ log(π/(σ₁√(2π))). Acotar σ ≥ σ_min o regularizar
  devuelve un máximo finito.
*/

const DATA = [-2.1, -1.4, -0.9, -0.3, 0.2, 2.8, 3.5, 4.1];
const E_LO = -6;
const E_HI = 1;
const S2_MIN = 0.3;
const L_LO = -20;
const L_HI = -2;
const XD: [number, number] = [-4, 6];

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = (k: number) =>
  `${k < 0 ? '⁻' : ''}${String(Math.abs(k))
    .split('')
    .map((c) => SUP[Number(c)])
    .join('')}`;
const sigStr = (e: number) => {
  const v = 10 ** e;
  return v >= 0.01 ? f2(v, 3) : v.toExponential(1);
};

/* Inicios de EM para (μ₂, σ₂): la media global y la de cada grupo de datos. El perfil es el máximo sobre (π, μ₂, σ₂),
   así que se toma el mejor de los tres ajustes (con un solo inicio, EM se queda a veces en un máximo local peor y la
   curva perfil salta). */
const MEAN = DATA.reduce((a, b) => a + b, 0) / DATA.length;
const SD = Math.sqrt(DATA.reduce((a, b) => a + (b - MEAN) ** 2, 0) / DATA.length);
const meanOf = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const STARTS: [number, number][] = [
  [MEAN, SD],
  [meanOf(DATA.filter((v) => v > 1)), 1],
  [meanOf(DATA.filter((v) => v < 1)), 1],
];

function profileFit(x: number[], mu1: number, s1: number): Mix2 {
  let best: Mix2 | null = null;
  let bestL = -Infinity;
  for (const [m0, sd0] of STARTS) {
    const f = profileFitFrom(x, mu1, s1, m0, sd0);
    const l = mixLogLik(x, f);
    if (l > bestL) {
      bestL = l;
      best = f;
    }
  }
  return best as Mix2;
}

/** Ajusta (π, μ₂, σ₂) por EM desde (μ₂, σ₂) = (m0, sd0), con la componente 1 fija en N(μ₁, σ₁²); σ₂ ≥ S2_MIN. */
function profileFitFrom(x: number[], mu1: number, s1: number, m0: number, sd0: number): Mix2 {
  const n = x.length;
  let pi = 0.5;
  let mu = m0;
  let s2 = sd0;
  const r = new Float64Array(n);
  for (let it = 0; it < 80; it++) {
    for (let i = 0; i < n; i++) {
      const a = Math.log(pi) + logNormalPdf(x[i], mu1, s1);
      const b = Math.log(1 - pi) + logNormalPdf(x[i], mu, s2);
      const m = Math.max(a, b);
      r[i] = Math.exp(a - m) / (Math.exp(a - m) + Math.exp(b - m));
    }
    let n1 = 0;
    let n2 = 0;
    let m2 = 0;
    for (let i = 0; i < n; i++) {
      n1 += r[i];
      n2 += 1 - r[i];
      m2 += (1 - r[i]) * x[i];
    }
    if (n2 < 1e-9) break;
    mu = m2 / n2;
    let v = 0;
    for (let i = 0; i < n; i++) v += (1 - r[i]) * (x[i] - mu) ** 2;
    s2 = Math.max(S2_MIN, Math.sqrt(v / n2));
    pi = Math.min(0.999, Math.max(0.001, n1 / n));
  }
  return { pi, mu1, s1, mu2: mu, s2 };
}

export default function MixtureSingularity({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [j, setJ] = useState(3);
  const [e, setE] = useState(-1.5);
  const [bound, setBound] = useState(false);
  const [eMin, setEMin] = useState(-1);
  const [refA, wA] = useWidth<HTMLDivElement>(400, 250);
  const [refB, wB] = useWidth<HTMLDivElement>(400, 250);

  const eEff = bound ? Math.max(e, eMin) : e;
  const s1 = 10 ** eEff;
  const xj = DATA[j];

  // ajuste razonable: EM libre con σ ≥ 0.3 desde un inicio sensato (el máximo local «bueno»)
  const good = useMemo(() => emMix2(DATA, { pi: 0.5, mu1: -1, s1: 1, mu2: 3, s2: 1 }, 0.3, 400), []);
  const lGood = useMemo(() => mixLogLik(DATA, good), [good]);

  // curva perfil sobre la rejilla de log10 σ₁
  const E_GRID = useMemo(() => Array.from({ length: 71 }, (_, i) => E_HI - (i * (E_HI - E_LO)) / 70), []);
  const prof = useMemo(() => E_GRID.map((ee) => mixLogLik(DATA, profileFit(DATA, xj, 10 ** ee))), [E_GRID, xj]);

  const fit = useMemo(() => profileFit(DATA, xj, s1), [xj, s1]);
  const ell = mixLogLik(DATA, fit);
  const ell10 = mixLogLik(DATA, profileFit(DATA, xj, Math.min(10, s1 * 10)));
  const peak = fit.pi / (s1 * Math.sqrt(2 * Math.PI)) + (1 - fit.pi) * Math.exp(logNormalPdf(xj, fit.mu2, fit.s2));
  const supBound = bound ? Math.max(lGood, ...prof.filter((_, i) => E_GRID[i] >= eMin - 1e-9)) : Infinity;

  /* ---------- panel A: densidad ---------- */
  const hP = narrow ? 240 : 280;
  const mP = { l: 44, r: 12, t: 16, b: 36 };
  const sxA = scaleOf(XD[0], XD[1], mP.l, wA - mP.r);
  const YTOP = 0.55;
  const syA = scaleOf(0, YTOP, hP - mP.b - 10, mP.t);
  const dens = useMemo(() => {
    const xs: number[] = [];
    for (let i = 0; i <= 480; i++) xs.push(XD[0] + ((XD[1] - XD[0]) * i) / 480);
    for (let k = -40; k <= 40; k++) xs.push(xj + (k / 10) * s1);
    xs.sort((a, b) => a - b);
    const ys = xs.map((x) => fit.pi * Math.exp(logNormalPdf(x, fit.mu1, fit.s1)) + (1 - fit.pi) * Math.exp(logNormalPdf(x, fit.mu2, fit.s2)));
    return { xs, ys };
  }, [fit, xj, s1]);
  const spike = peak > YTOP * 1.02;

  /* ---------- panel B: perfil ---------- */
  const sxB = scaleOf(E_HI, E_LO, mP.l, wB - mP.r);
  const syB = scaleOf(L_LO, L_HI, hP - mP.b, mP.t);
  const eTicks: Tick[] = [1, 0, -1, -2, -3, -4, -5, -6].map((v) => ({ v, label: v === 1 ? '10' : v === 0 ? '1' : v === -1 ? '0.1' : `10${sup(v)}` }));
  const above = E_GRID.map((_, i) => Math.max(prof[i], lGood));

  const reset = () => {
    setJ(3);
    setE(-1.5);
    setBound(false);
    setEMin(-1);
  };

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Anchor component 1 at an observation and lower $\\sigma_1$ to $10^{-6}$: log likelihood (other parameters refitted by EM) eventually exceeds the reasonable maximum and keeps growing. Enable $\\sigma \\ge \\sigma_{\\min}$ to see the problem disappear.' : 'Ancla la componente 1 en un dato y baja $\\sigma_1$ hasta $10^{-6}$: la log-verosimilitud (el resto de parámetros se reajusta por EM) acaba por superar el máximo razonable y no se detiene. Activa la cota $\\sigma \\ge \\sigma_{\\min}$ para ver cómo desaparece el problema.'}
      controls={
        <>
          <Slider label={en ? 'Observation anchoring mean $\\mu_1$' : 'Dato donde se ancla la media $\\mu_1$'} value={j} min={0} max={DATA.length - 1} step={1} onChange={setJ} format={(v) => `x${v + 1} = ${f2(DATA[v], 1)}`} />
          <Slider label={en ? 'Component 1 standard deviation $\\sigma_1$' : 'Desviación típica $\\sigma_1$ de la componente 1'} value={e} min={E_LO} max={E_HI} step={0.05} onChange={setE} format={sigStr} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}>
            <Button onClick={() => setE(0)}>σ₁ = 1</Button>
            <Button onClick={() => setE(-3)}>σ₁ = 10⁻³</Button>
            <Button onClick={() => setE(-6)} variant="primary">
              σ₁ = 10⁻⁶
            </Button>
          </div>
          <Toggle label={en ? 'Bound all deviations: $\\sigma \\ge \\sigma_{\\min}$' : 'Acotar todas las desviaciones: $\\sigma \\ge \\sigma_{\\min}$'} checked={bound} onChange={setBound} />
          <Slider label={en ? 'Bound $\\sigma_{\\min}$' : 'Cota $\\sigma_{\\min}$'} value={eMin} min={-4} max={0} step={0.1} onChange={setEMin} disabled={!bound} format={(v) => f2(10 ** v, 4)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Effective $\\sigma_1$' : '$\\sigma_1$ efectiva'} value={sigStr(eEff)} />
          <Readout label={en ? 'Mixture $\\ell(\\theta)$' : '$\\ell(\\theta)$ de la mezcla'} value={f2(ell, 2)} emphasis color="var(--viz-1)" />
          <Readout label={en ? 'Reasonable fit $\\ell$ (EM, local maximum)' : '$\\ell$ del ajuste razonable (EM, máximo local)'} value={f2(lGood, 2)} color="var(--viz-2)" />
          <Readout label={en ? 'Difference from reasonable fit' : 'Diferencia con el ajuste razonable'} value={f2(ell - lGood, 2)} emphasis />
          <Readout label={en ? 'Density peak height at $x_j$' : 'Altura del pico de la densidad en $x_j$'} value={peak >= 1e4 ? peak.toExponential(1) : f2(peak, 2)} />
          <Readout label={en ? '$\\ell(\\sigma_1) - \\ell(10\\,\\sigma_1)$ (tends to $\\ln 10 = 2.30$)' : '$\\ell(\\sigma_1) - \\ell(10\\,\\sigma_1)$ (tiende a $\\ln 10 = 2.30$)'} value={s1 >= 1 ? (en ? 'n/a' : 'n/d') : f2(ell - ell10, 2)} />
          {bound && <Readout label={en ? 'Bounded curve maximum (finite)' : 'Máximo de la curva con la cota (finito)'} value={f2(supBound, 2)} emphasis color="var(--viz-5)" />}
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            {`${en ? 'Mixture density with' : 'Densidad de la mezcla con'} μ₁ = ${f2(xj, 1)}, σ₁ = ${sigStr(eEff)} ${en ? 'and' : 'y'} π = ${f2(fit.pi, 2)}`}
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hP} m={mP} sx={sxA} sy={syA} xTicks={linearTicks(XD[0], XD[1], 5)} yTicks={linearTicks(0, 0.5, 5)} xLabel="x" ariaLabel={en ? 'Density of two-normal mixture and data' : 'Densidad de la mezcla de dos normales y datos'}>
              <path d={bandPath(dens.xs, dens.xs.map(() => 0), dens.ys, sxA, syA)} fill="var(--viz-1)" fillOpacity={0.14} />
              <path d={linePath(dens.xs, dens.ys, sxA, syA)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} />
              {DATA.map((x, i) => (
                <circle key={i} cx={sxA(x)} cy={hP - mP.b - 4} r={i === j ? 6.5 : 4.6} fill={i === j ? 'var(--viz-2)' : 'var(--ink)'} stroke="var(--viz-surface)" strokeWidth={1.5} />
              ))}
              {spike && (
                <g>
                  <path d={`M${sxA(xj) - 6},${mP.t + 18}L${sxA(xj)},${mP.t + 5}L${sxA(xj) + 6},${mP.t + 18}Z`} fill="var(--viz-1)" />
                  <SvgText x={sxA(xj) + (xj > 3 ? -10 : 10)} y={mP.t + 16} anchor={xj > 3 ? 'end' : 'start'} color="var(--viz-1)" size={10.5}>
                    {`${en ? 'peak' : 'pico'} ${peak >= 1e4 ? peak.toExponential(1) : f2(peak, 1)}`}
                  </SvgText>
                </g>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'mixture density' : 'densidad de la mezcla', color: 'var(--viz-1)', kind: 'line' },
                { label: en ? 'anchored observation' : 'dato anclado', color: 'var(--viz-2)', kind: 'dot' },
                { label: en ? 'other observations' : 'otros datos', color: 'var(--ink)', kind: 'dot' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Profile log likelihood versus $\\sigma_1$ (component narrows to the right)' : 'Log-verosimilitud perfil frente a $\\sigma_1$ (la componente se estrecha hacia la derecha)'} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hP} m={mP} sx={sxB} sy={syB} xTicks={eTicks} yTicks={linearTicks(L_LO, L_HI, 4)} xLabel={en ? 'σ₁ (log scale)' : 'σ₁ (escala logarítmica)'} ariaLabel={en ? 'Profile log likelihood versus anchored component standard deviation' : 'Log-verosimilitud perfil frente a la desviación típica de la componente anclada'}>
              {bound && <rect x={sxB(eMin)} y={mP.t} width={Math.max(0, sxB(E_LO) - sxB(eMin))} height={hP - mP.t - mP.b} fill="var(--viz-8)" fillOpacity={0.13} />}
              <path d={bandPath(E_GRID, E_GRID.map(() => lGood), above, sxB, syB)} fill="var(--viz-5)" fillOpacity={0.22} />
              <line x1={mP.l} x2={wB - mP.r} y1={syB(lGood)} y2={syB(lGood)} stroke="var(--viz-2)" strokeWidth={1.8} strokeDasharray="6 4" />
              <SvgText x={mP.l + 6} y={syB(lGood) - 6} color="var(--viz-2)" size={10.5}>
                {en ? 'reasonable local maximum' : 'máximo local razonable'}
              </SvgText>
              <path d={linePath(E_GRID, prof, sxB, syB)} fill="none" stroke="var(--viz-1)" strokeWidth={2.6} />
              {bound && (
                <SvgText x={Math.min(wB - mP.r - 4, sxB(eMin) + 6)} y={mP.t + 14} color="var(--viz-8)" size={10.5}>
                  {en ? 'forbidden' : 'prohibido'}
                </SvgText>
              )}
              <line x1={sxB(eEff)} x2={sxB(eEff)} y1={mP.t} y2={hP - mP.b} stroke="var(--ink)" strokeWidth={1.3} />
              <circle cx={sxB(eEff)} cy={syB(Math.max(L_LO, Math.min(L_HI, ell)))} r={5.6} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.6} />
              {ell > L_HI && (
                <SvgText x={sxB(eEff)} y={mP.t + 11} anchor="middle" color="var(--viz-1)" size={10.5}>
                  {`ℓ = ${f2(ell, 1)} ↑`}
                </SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'profile $\\ell_p(\\sigma_1)$' : 'perfil $\\ell_p(\\sigma_1)$', color: 'var(--viz-1)', kind: 'line' },
                { label: en ? 'reasonable local maximum' : 'máximo local razonable', color: 'var(--viz-2)', kind: 'dash' },
                { label: en ? 'exceeds reasonable fit' : 'supera al razonable', color: 'var(--viz-5)', kind: 'area' },
                ...(bound ? [{ label: en ? 'forbidden region' : 'región prohibida', color: 'var(--viz-8)', kind: 'area' as const }] : []),
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
