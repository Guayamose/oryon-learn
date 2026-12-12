import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Readout, RichText, Button, Callout, rng } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, stepArea, density, mean, sdev, f2, pctf, COL } from './lib';

/*
  Interactivo 4 de m05-l24: CUPED, la varianza que desaparece.
  Pregunta: ¿cuánto ruido de una métrica se puede quitar usando lo que ya se sabía de cada usuario antes del experimento?
  Modelo estandarizado: X ~ N(0,1) (métrica previa), Y = ρ X + √(1−ρ²) ε + δ·T, con T = 1 en el brazo de tratamiento.
  Estimadores sobre 400 experimentos repetidos con n usuarios por brazo:
    - sin ajuste:  Ȳ_T − Ȳ_C, de varianza 2/n;
    - CUPED:       (Ȳ_T − Ȳ_C) − θ̂ (X̄_T − X̄_C), con θ̂ = Cov(X, Y)/Var(X) calculado con ambos brazos, de varianza (1 − ρ²)·2/n.
  Con la casilla «covariable posterior» la covariable se mide DESPUÉS y el tratamiento la desplaza (X' = X + 0.8·T): el ajuste resta
  parte del efecto y el estimador se sesga. La aleatorización no protege de ajustar por una consecuencia del tratamiento.
*/

const NS = [25, 50, 100, 200, 400, 800];
const REPS = 400;
const GAMMA = 0.8;
const DEFAULTS = { rho: 0.7, ni: 3, delta: 0.2, post: false };
const C_RAW = 'var(--viz-7)';
const C_ADJ = 'var(--viz-3)';
const ZA = 1.959964;
const ZB = 0.841621;

export default function CupedVariance({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [rho, setRho] = useState(DEFAULTS.rho);
  const [ni, setNi] = useState(DEFAULTS.ni);
  const [delta, setDelta] = useState(DEFAULTS.delta);
  const [post, setPost] = useState(DEFAULTS.post);
  const [seed, setSeed] = useState(0);
  const [refA, wA] = useWidth<HTMLDivElement>(540, 260);
  const n = NS[ni];
  const N = 2 * n;

  const base = useMemo(() => {
    const r = rng(24000 + n + 31 * seed);
    const z = new Float64Array(REPS * N);
    const e = new Float64Array(REPS * N);
    for (let i = 0; i < z.length; i++) {
      z[i] = r.normal();
      e[i] = r.normal();
    }
    return { z, e };
  }, [n, N, seed]);

  const sim = useMemo(() => {
    const raw: number[] = [];
    const adj: number[] = [];
    const sq = Math.sqrt(1 - rho * rho);
    for (let k = 0; k < REPS; k++) {
      let sx = 0;
      let sy = 0;
      let sxx = 0;
      let sxy = 0;
      let xT = 0;
      let yT = 0;
      for (let i = 0; i < N; i++) {
        const t = i >= n ? 1 : 0;
        const z0 = base.z[k * N + i];
        const x = post ? z0 + GAMMA * t : z0;
        const y = rho * z0 + sq * base.e[k * N + i] + delta * t;
        sx += x;
        sy += y;
        sxx += x * x;
        sxy += x * y;
        if (t) {
          xT += x;
          yT += y;
        }
      }
      const mx = sx / N;
      const my = sy / N;
      const theta = (sxy / N - mx * my) / (sxx / N - mx * mx);
      const dX = (2 * xT) / N - (2 * (sx - xT)) / N;
      const dY = (2 * yT) / N - (2 * (sy - yT)) / N;
      raw.push(dY);
      adj.push(dY - theta * dX);
    }
    const all = [...raw, ...adj];
    const lo0 = Math.min(...all);
    const hi0 = Math.max(...all);
    const pad = 0.05 * (hi0 - lo0 + 1e-9);
    const lo = lo0 - pad;
    const hi = hi0 + pad;
    const dR = density(raw, lo, hi, 40);
    const dA = density(adj, lo, hi, 40);
    const ymax = Math.max(...dR.heights, ...dA.heights) * 1.1;
    return { raw, adj, lo, hi, dR, dA, ymax };
  }, [base, rho, delta, post, n, N]);

  /* una muestra para el diagrama de dispersión */
  const sample = useMemo(() => {
    const sq = Math.sqrt(1 - rho * rho);
    const pts: { x: number; y: number; t: number }[] = [];
    let sx = 0;
    let sy = 0;
    let sxx = 0;
    let sxy = 0;
    for (let i = 0; i < N; i++) {
      const t = i >= n ? 1 : 0;
      const z0 = base.z[i];
      const x = post ? z0 + GAMMA * t : z0;
      const y = rho * z0 + sq * base.e[i] + delta * t;
      sx += x;
      sy += y;
      sxx += x * x;
      sxy += x * y;
      if (i < 90 || (i >= n && i < n + 90)) pts.push({ x, y, t });
    }
    const mx = sx / N;
    const my = sy / N;
    const theta = (sxy / N - mx * my) / (sxx / N - mx * mx);
    return { pts, theta, mx, my };
  }, [base, rho, delta, post, n, N]);

  const mR = mean(sim.raw);
  const mA = mean(sim.adj);
  const sR = sdev(sim.raw);
  const sA = sdev(sim.adj);
  const seRaw = Math.sqrt(2 / n);
  const seAdj = Math.sqrt((2 * (1 - rho * rho)) / n);
  const nRaw = (2 * (ZA + ZB) ** 2) / (delta * delta);
  const nAdj = nRaw * (1 - rho * rho);
  const biasAdj = mA - delta;
  const mcErr = sA / Math.sqrt(REPS);

  const mP = { l: 36, r: 10, t: 12, b: 34 };
  const hP = narrow ? 250 : 300;
  const sxP = scaleOf(-3.4, 3.4 + (post ? GAMMA : 0), mP.l, wA - mP.r);
  const syP = scaleOf(-3.6, 3.6, hP - mP.b, mP.t);
  const mH = { l: 36, r: 10, t: 12, b: 34 };
  const hH = narrow ? 250 : 300;
  const sxH = scaleOf(sim.lo, sim.hi, mH.l, wA - mH.r);
  const syH = scaleOf(0, sim.ymax, hH - mH.b, mH.t);
  const aR = stepArea(sim.dR.centers, sim.dR.heights, sim.dR.w, sxH, syH);
  const aA = stepArea(sim.dA.centers, sim.dA.heights, sim.dA.w, sxH, syH);

  const verdict = en
    ? post
      ? { tone: 'warn' as const, text: `**Post-treatment covariate.** In this model treatment shifts $X$ by ${GAMMA}, and adjustment subtracts $\\hat\\theta\\,\\Delta X$ from the effect. The simulated adjusted mean is ${f2(mA, 3)} versus the true ${f2(delta, 2)} (difference ${f2(biasAdj, 3)}, Monte Carlo error ${f2(mcErr, 3)}). Post-treatment adjustment can bias the effect.` }
      : { tone: 'info' as const, text: `**Compare the adjustment.** With the fixed optimal coefficient, theory gives variance ratio $1 - \\rho^2 = ${f2(1 - rho * rho, 3)}$; the simulated ratio with an estimated coefficient is ${f2((sA / sR) ** 2, 3)}. ${delta === 0 ? 'Sample size for 80% power is not applicable when the target effect is zero.' : `The fixed-coefficient formula predicts ${pctf(1 - nAdj / nRaw, 0)} fewer users for the same power.`}` }
    : post
    ? { tone: 'warn' as const, text: `**Covariable posterior.** En este modelo el tratamiento mueve $X$ en ${GAMMA} y el ajuste resta $\\hat\\theta\\,\\Delta X$ al efecto. La media ajustada simulada es ${f2(mA, 3)} frente al valor verdadero ${f2(delta, 2)} (diferencia ${f2(biasAdj, 3)}, error de Monte Carlo ${f2(mcErr, 3)}). Ajustar una variable posterior puede sesgar el efecto.` }
    : { tone: 'info' as const, text: `**Compara el ajuste.** Con el coeficiente óptimo fijo, la teoría da el cociente de varianzas $1 - \\rho^2 = ${f2(1 - rho * rho, 3)}$; el cociente simulado con coeficiente estimado es ${f2((sA / sR) ** 2, 3)}. ${delta === 0 ? 'El tamaño para una potencia del 80 % no aplica cuando el efecto buscado es cero.' : `La fórmula con coeficiente fijo predice un ${pctf(1 - nAdj / nRaw, 0)} menos de usuarios para la misma potencia.`}` };

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setRho(DEFAULTS.rho);
        setNi(DEFAULTS.ni);
        setDelta(DEFAULTS.delta);
        setPost(DEFAULTS.post);
        setSeed(0);
      }}
      hint={en ? 'Increase correlation $\\rho$ and compare the simulated widths with the fixed-coefficient prediction $\\sqrt{1-\\rho^2}$. Enable the post-treatment covariate and compare the adjusted mean with the true effect.' : 'Sube la correlación $\\rho$ y compara las anchuras simuladas con la predicción $\\sqrt{1-\\rho^2}$ para coeficiente fijo. Activa la covariable posterior y compara la media ajustada con el efecto verdadero.'}
      controls={
        <>
          <Slider label={en ? 'Correlation $\\rho$ between prior and experiment metrics' : 'Correlación $\\rho$ entre la métrica previa y la del experimento'} value={rho} min={0} max={0.98} step={0.01} onChange={setRho} format={(v) => v.toFixed(2)} />
          <Slider label={en ? 'Users per arm $n$' : 'Usuarios por brazo $n$'} value={ni} min={0} max={NS.length - 1} step={1} onChange={(v) => setNi(Math.round(v))} format={(v) => String(NS[Math.round(v)])} />
          <Slider label={en ? 'True effect $\\delta$ (standard deviations)' : 'Efecto verdadero $\\delta$ (en desviaciones típicas)'} value={delta} min={0} max={0.5} step={0.01} onChange={setDelta} format={(v) => v.toFixed(2)} />
          <Toggle label={en ? 'Covariate is measured after and affected by treatment' : 'La covariable se mide después y el tratamiento la afecta'} checked={post} onChange={setPost} color={COL.bad} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another 400 experiments' : 'Otros 400 experimentos'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Standard error, unadjusted | CUPED (theory)' : 'Error estándar sin ajuste | CUPED (teoría)'} value={`${f2(seRaw, 3)} | ${f2(seAdj, 3)}`} />
          <Readout label={en ? 'Simulated SD, unadjusted | CUPED' : 'Desv. típica simulada sin ajuste | CUPED'} value={`${f2(sR, 3)} | ${f2(sA, 3)}`} />
          <Readout label={en ? '95 % CI half-width: unadjusted | CUPED' : 'Semianchura del IC al 95 %: sin ajuste | CUPED'} value={`±${f2(ZA * seRaw, 3)} | ±${f2(ZA * seAdj, 3)}`} />
          <Readout label={en ? '$n$ per arm for 80 % power: unadjusted | CUPED' : '$n$ por brazo para 80 % de potencia: sin ajuste | CUPED'} value={delta > 0.005 ? `${Math.ceil(nRaw).toLocaleString(en ? 'en-US' : 'es-ES')} | ${Math.ceil(nAdj).toLocaleString(en ? 'en-US' : 'es-ES')}` : (en ? 'not applicable for $\\delta = 0$' : 'con $\\delta = 0$ no aplica')} />
          <Readout label={en ? 'Mean estimates: unadjusted | CUPED (truth)' : 'Media de las estimaciones: sin ajuste | CUPED (verdad)'} value={`${f2(mR, 3)} | ${f2(mA, 3)} (${f2(delta, 2)})`} emphasis={post} />
          <Callout tone={verdict.tone}>
            <RichText text={verdict.text} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? (post ? "Post-treatment covariate $X'$ versus metric $Y$ (one sample)" : 'Prior metric $X$ versus experiment metric $Y$ (one sample)') : (post ? 'Covariable posterior $X\'$ frente a la métrica $Y$ (una muestra)' : 'Métrica previa $X$ frente a la métrica del experimento $Y$ (una muestra)')} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hP} m={mP} sx={sxP} sy={syP} xTicks={linearTicks(-3, 3, 6)} yTicks={linearTicks(-3, 3, 6)} xLabel={en ? (post ? "X' (measured after, affected by treatment)" : 'X (before experiment)') : (post ? 'X\' (medida después, afectada por el tratamiento)' : 'X (antes del experimento)')} ariaLabel={en ? 'Scatter plot of prior and experiment metrics' : 'Diagrama de dispersión de la métrica previa y la métrica del experimento'}>
              {sample.pts.map((q, i) => (
                q.t
                  ? <rect key={i} x={sxP(q.x) - (narrow ? 2.6 : 3.2)} y={syP(q.y) - (narrow ? 2.6 : 3.2)} width={narrow ? 5.2 : 6.4} height={narrow ? 5.2 : 6.4} fill={COL.trt} fillOpacity={0.7} />
                  : <circle key={i} cx={sxP(q.x)} cy={syP(q.y)} r={narrow ? 2.6 : 3.2} fill={COL.ctrl} fillOpacity={0.7} />
              ))}
              <line x1={sxP(-3.4)} x2={sxP(3.4 + (post ? GAMMA : 0))} y1={syP(sample.my + sample.theta * (-3.4 - sample.mx))} y2={syP(sample.my + sample.theta * (3.4 + (post ? GAMMA : 0) - sample.mx))} stroke="var(--ink)" strokeWidth={2} />
              <SvgText x={mP.l + 6} y={mP.t + 12} size={10.5}>
                {`${en ? 'fitted slope' : 'pendiente ajustada'} θ = ${f2(sample.theta, 2)}`}
              </SvgText>
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? 'Estimated effect across 400 repeated experiments (line: true effect)' : 'Efecto estimado en 400 experimentos repetidos (línea: efecto verdadero)'} />
          </div>
          <Frame width={wA} height={hH} m={mH} sx={sxH} sy={syH} xTicks={linearTicks(sim.lo, sim.hi, narrow ? 4 : 6)} yTicks={[]} xLabel={en ? 'estimated effect' : 'efecto estimado'} ariaLabel={en ? 'Estimated effect distribution with and without prior covariate adjustment' : 'Distribución del efecto estimado con y sin ajuste por la covariable previa'}>
            <path d={aR.fill} fill={C_RAW} fillOpacity={0.22} stroke="none" />
            <path d={aR.line} fill="none" stroke={C_RAW} strokeWidth={1.8} />
            <path d={aA.fill} fill={C_ADJ} fillOpacity={0.3} stroke="none" />
            <path d={aA.line} fill="none" stroke={C_ADJ} strokeWidth={2.2} strokeDasharray="6 3" />
            <line x1={sxH(delta)} x2={sxH(delta)} y1={mH.t} y2={hH - mH.b} stroke="var(--ink)" strokeWidth={1.6} strokeDasharray="5 3" />
          </Frame>
        </div>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <ul style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem 1rem', padding: 0, listStyle: 'none' }}>
          <li><svg width="18" height="12" aria-hidden="true"><circle cx="9" cy="6" r="4" fill={COL.ctrl} /></svg> {en ? 'control arm' : 'brazo de control'}</li>
          <li><svg width="18" height="12" aria-hidden="true"><rect x="5" y="2" width="8" height="8" fill={COL.trt} /></svg> {en ? 'treatment arm' : 'brazo de tratamiento'}</li>
          {([
            [en ? 'unadjusted' : 'sin ajuste', C_RAW, undefined],
            ['CUPED', C_ADJ, '6 3'],
            [en ? 'true effect' : 'efecto verdadero', 'var(--ink)', '5 3'],
          ] as const).map(([label, color, dash]) => <li key={label}><svg width="20" height="12" aria-hidden="true"><line x1="0" y1="6" x2="20" y2="6" stroke={color} strokeWidth="2" strokeDasharray={dash} /></svg> {label}</li>)}
        </ul>
      </div>
    </Widget>
  );
}
