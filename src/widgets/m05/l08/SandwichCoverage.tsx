import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Button, Callout } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, linePath, bandPath, rng, f2, pctf, Phi, gammaSample, poissonSample } from './lib';

/*
  Interactivo 3 de m05-l08: sándwich frente a modelo cuando el modelo miente.
  Pregunta: si ajustas una regresión de Poisson a recuentos sobredispersos, ¿qué error estándar de la pendiente es honesto?
  Datos: x ~ U(−1, 1), μ(x) = exp(0.5 + x) y Y | x binomial negativa con media μ y varianza μ + αμ² (mezcla gamma-Poisson).
  La media está bien especificada, así que el EMV de Poisson de β₁ = 1 es consistente; lo que falla es la varianza.
  Para 9 valores de la sobredispersión α se simulan 300 réplicas y se mide la cobertura del intervalo β̂₁ ± 1.96·SE con el
  SE del modelo, (XᵀWX)⁻¹, y con el sándwich, A⁻¹BA⁻¹. Panel izquierdo: cobertura frente a α, con la curva asintótica
  teórica del modelo. Panel derecho: 30 intervalos de las réplicas para el α elegido, los que fallan en rojo.
*/

const B0 = 0.5;
const B1 = 1;
const ALPHAS = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const R = 300;
const NS = [50, 200, 800];
const SHOW = 30;
const Z = 1.959964;
// color del error estándar del modelo: ámbar, para que no se confunda con el rojo de los intervalos que fallan ni con el azul del sándwich
const C_MOD = 'var(--viz-4)';

interface Rep {
  b1: number;
  seM: number;
  seS: number;
}

/** Ajuste de Poisson con log-enlace (intercepto y pendiente) por Newton, y sus dos errores estándar de la pendiente. */
function fitPoisson(x: Float64Array, y: Float64Array): Rep {
  const n = x.length;
  let sy = 0;
  for (let i = 0; i < n; i++) sy += y[i];
  let b0 = Math.log(Math.max(sy / n, 1e-3));
  let b1 = 0;
  let a00 = 0;
  let a01 = 0;
  let a11 = 0;
  for (let it = 0; it < 50; it++) {
    let u0 = 0;
    let u1 = 0;
    a00 = 0;
    a01 = 0;
    a11 = 0;
    for (let i = 0; i < n; i++) {
      const mu = Math.exp(b0 + b1 * x[i]);
      const r = y[i] - mu;
      u0 += r;
      u1 += r * x[i];
      a00 += mu;
      a01 += mu * x[i];
      a11 += mu * x[i] * x[i];
    }
    const det = a00 * a11 - a01 * a01;
    const d0 = (a11 * u0 - a01 * u1) / det;
    const d1 = (-a01 * u0 + a00 * u1) / det;
    b0 += d0;
    b1 += d1;
    if (Math.abs(d0) + Math.abs(d1) < 1e-10) break;
  }
  // A = XᵀWX y B = Σ (y − μ̂)² x xᵀ en el EMV
  let c00 = 0;
  let c01 = 0;
  let c11 = 0;
  a00 = 0;
  a01 = 0;
  a11 = 0;
  for (let i = 0; i < n; i++) {
    const mu = Math.exp(b0 + b1 * x[i]);
    const r2 = (y[i] - mu) ** 2;
    a00 += mu;
    a01 += mu * x[i];
    a11 += mu * x[i] * x[i];
    c00 += r2;
    c01 += r2 * x[i];
    c11 += r2 * x[i] * x[i];
  }
  const det = a00 * a11 - a01 * a01;
  // fila de la pendiente de A⁻¹: (−a01, a00)/det
  const i10 = -a01 / det;
  const i11 = a00 / det;
  const vS = i10 * i10 * c00 + 2 * i10 * i11 * c01 + i11 * i11 * c11;
  return { b1, seM: Math.sqrt(i11), seS: Math.sqrt(vS) };
}

/** Cobertura asintótica del intervalo con SE del modelo: 2Φ(1.96·√(v_modelo / v_real)) − 1 (cuadratura en x). */
function theoryCoverage(alpha: number): number {
  const K = 400;
  let a00 = 0;
  let a01 = 0;
  let a11 = 0;
  let b00 = 0;
  let b01 = 0;
  let b11 = 0;
  for (let k = 0; k < K; k++) {
    const x = -1 + (2 * (k + 0.5)) / K;
    const mu = Math.exp(B0 + B1 * x);
    const v = mu * (1 + alpha * mu);
    a00 += mu;
    a01 += mu * x;
    a11 += mu * x * x;
    b00 += v;
    b01 += v * x;
    b11 += v * x * x;
  }
  const det = a00 * a11 - a01 * a01;
  const i10 = -a01 / det;
  const i11 = a00 / det;
  const vS = i10 * i10 * b00 + 2 * i10 * i11 * b01 + i11 * i11 * b11;
  return 2 * Phi(Z * Math.sqrt(i11 / vS)) - 1;
}

export default function SandwichCoverage({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [aIdx, setAIdx] = useState(4);
  const [nIdx, setNIdx] = useState(1);
  const [seed, setSeed] = useState(1);
  const [refA, wA] = useWidth<HTMLDivElement>(400, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(320, 240);
  const n = NS[nIdx];
  const alpha = ALPHAS[aIdx];

  const sim = useMemo(() => {
    const g = rng(seed * 104729 + n);
    const x = new Float64Array(n);
    const y = new Float64Array(n);
    const reps: Rep[][] = [];
    for (const a of ALPHAS) {
      const row: Rep[] = [];
      for (let r = 0; r < R; r++) {
        for (let i = 0; i < n; i++) {
          x[i] = 2 * g.uniform() - 1;
          const mu = Math.exp(B0 + B1 * x[i]);
          const G = a > 0 ? a * gammaSample(1 / a, g) : 1;
          y[i] = poissonSample(G * mu, g);
        }
        row.push(fitPoisson(x, y));
      }
      reps.push(row);
    }
    const covM = reps.map((row) => row.filter((q) => Math.abs(q.b1 - B1) <= Z * q.seM).length / R);
    const covS = reps.map((row) => row.filter((q) => Math.abs(q.b1 - B1) <= Z * q.seS).length / R);
    return { reps, covM, covS };
  }, [n, seed]);

  const theory = useMemo(() => {
    const as = Array.from({ length: 81 }, (_, i) => (2 * i) / 80);
    return { as, cov: as.map(theoryCoverage) };
  }, []);

  const cur = useMemo(() => {
    const row = sim.reps[aIdx];
    let m = 0;
    for (const q of row) m += q.b1;
    m /= R;
    let v = 0;
    let sM = 0;
    let sS = 0;
    for (const q of row) {
      v += (q.b1 - m) ** 2;
      sM += q.seM;
      sS += q.seS;
    }
    return { mean: m, sd: Math.sqrt(v / (R - 1)), seM: sM / R, seS: sS / R };
  }, [sim, aIdx]);

  /* panel A: cobertura frente a α */
  const hA = narrow ? 250 : 300;
  const mA = { l: 44, r: 12, t: 16, b: 38 };
  const CLO = 0.5;
  const sxA = scaleOf(0, 2, mA.l, wA - mA.r);
  const syA = scaleOf(CLO, 1, hA - mA.b, mA.t);
  const mc = Z * Math.sqrt((0.95 * 0.05) / R);

  /* panel B: bosque de intervalos */
  const rows = sim.reps[aIdx].slice(0, SHOW);
  const span = Math.max(0.4, ...rows.map((q) => Math.abs(q.b1 - B1) + Z * Math.max(q.seM, q.seS))) * 1.05;
  const hB = narrow ? 300 : 300;
  const mB = { l: 14, r: 12, t: 16, b: 38 };
  const sxB = scaleOf(B1 - span, B1 + span, mB.l, wB - mB.r);
  const syB = scaleOf(0, SHOW, mB.t, hB - mB.b);

  const missM = rows.filter((q) => Math.abs(q.b1 - B1) > Z * q.seM).length;
  const missS = rows.filter((q) => Math.abs(q.b1 - B1) > Z * q.seS).length;

  const reset = () => {
    setAIdx(4);
    setNIdx(1);
    setSeed(1);
  };

  const tone = sim.covM[aIdx] < 0.9 ? 'warn' : 'good';

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? 'Move overdispersion $\\alpha$ from 0 to 2 and compare the curves. With $\\alpha = 0$ data are truly Poisson and both standard errors agree.' : 'Mueve la sobredispersión $\\alpha$ de 0 a 2 y compara las dos curvas. Con $\\alpha = 0$ los datos son Poisson de verdad y los dos errores estándar coinciden.'}
      controls={
        <>
          <Slider label={en ? 'Overdispersion $\\alpha$ (variance $\\mu + \\alpha\\mu^2$)' : 'Sobredispersión $\\alpha$ (varianza $\\mu + \\alpha\\mu^2$)'} value={aIdx} min={0} max={ALPHAS.length - 1} step={1} onChange={(v) => setAIdx(Math.round(v))} format={(v) => f2(ALPHAS[Math.round(v)], 2)} />
          <Segmented label={en ? 'Sample size $n$' : 'Tamaño muestral $n$'} value={String(n)} options={NS.map((k) => ({ value: String(k), label: String(k) }))} onChange={(v) => setNIdx(NS.indexOf(Number(v)))} />
          <div>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another simulation' : 'Otra simulación'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Coverage with model SE' : 'Cobertura con SE del modelo'} value={pctf(sim.covM[aIdx])} emphasis color={C_MOD} />
          <Readout label={en ? 'Coverage with sandwich SE' : 'Cobertura con SE sándwich'} value={pctf(sim.covS[aIdx])} emphasis color="var(--viz-1)" />
          <Readout label={en ? 'Actual standard deviation of $\\hat\\beta_1$' : 'Desviación típica real de $\\hat\\beta_1$'} value={f2(cur.sd, 4)} />
          <Readout label={en ? 'Mean SE: model | sandwich' : 'SE medio: modelo | sándwich'} value={`${f2(cur.seM, 4)} | ${f2(cur.seS, 4)}`} />
          <Readout label={en ? 'Mean $\\hat\\beta_1$ (truth 1)' : 'Media de $\\hat\\beta_1$ (verdad 1)'} value={f2(cur.mean, 4)} />
          <Callout tone={tone}>
            <RichText
              text={
                en
                  ? tone === 'warn'
                    ? `Model SE underestimates actual spread by a factor of ${f2(cur.sd / cur.seM, 2)}: the “95 %” interval covers only ${pctf(sim.covM[aIdx], 0)}. The point estimate remains good.`
                    : alpha === 0
                      ? 'Data are Poisson: the information equality holds and both standard errors estimate the same quantity.'
                      : 'With little overdispersion, model error is still small but already visible in coverage.'
                  : tone === 'warn'
                  ? `El SE del modelo subestima la desviación real un factor ${f2(cur.sd / cur.seM, 2)}: el intervalo «del 95 %» solo cubre el ${pctf(sim.covM[aIdx], 0)}. La estimación puntual sigue siendo buena.`
                  : alpha === 0
                    ? 'Los datos son Poisson: la igualdad de la información se cumple y los dos errores estándar estiman lo mismo.'
                    : 'Con poca sobredispersión el error del modelo todavía es pequeño, pero ya se nota en la cobertura.'
              }
            />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1.15)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `95 % interval coverage for $\\beta_1$ (${R} replicates per point, $n = ${n}$)` : `Cobertura del intervalo al 95 % para $\\beta_1$ (${R} réplicas por punto, $n = ${n}$)`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(0, 2, 4)} yTicks={linearTicks(CLO, 1, 5)} xLabel={en ? 'overdispersion α' : 'sobredispersión α'} ariaLabel={en ? 'Model and sandwich standard-error interval coverage versus overdispersion' : 'Cobertura de los intervalos con error estándar del modelo y sándwich frente a la sobredispersión'}>
              <path d={bandPath([0, 2], [0.95 - mc, 0.95 - mc], [0.95 + mc, 0.95 + mc], sxA, syA)} fill="var(--viz-6)" fillOpacity={0.16} />
              <line x1={sxA(0)} x2={sxA(2)} y1={syA(0.95)} y2={syA(0.95)} stroke="var(--viz-6)" strokeDasharray="4 3" />
              <path d={linePath(theory.as, theory.cov, sxA, syA)} fill="none" stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="5 4" />
              <path d={linePath(ALPHAS, sim.covM, sxA, syA)} fill="none" stroke={C_MOD} strokeWidth={2.4} />
              <path d={linePath(ALPHAS, sim.covS, sxA, syA)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} />
              {ALPHAS.map((a, i) => (
                <g key={a}>
                  <circle cx={sxA(a)} cy={syA(sim.covM[i])} r={i === aIdx ? 5.5 : 3} fill={C_MOD} stroke="var(--viz-surface)" strokeWidth={1.2} />
                  <circle cx={sxA(a)} cy={syA(sim.covS[i])} r={i === aIdx ? 5.5 : 3} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.2} />
                </g>
              ))}
              <line x1={sxA(alpha)} x2={sxA(alpha)} y1={mA.t} y2={hA - mA.b} stroke="var(--ink)" strokeOpacity={0.5} />
              <SvgText x={sxA(0) + 6} y={syA(0.95) - 6} color="var(--viz-6)" size={10.5}>
                nominal 95 %
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'model SE' : 'SE del modelo', color: C_MOD, kind: 'line' },
                { label: en ? 'sandwich SE' : 'SE sándwich', color: 'var(--viz-1)', kind: 'line' },
                { label: en ? 'model, asymptotic theory' : 'modelo, teoría asintótica', color: 'var(--ink-2)', kind: 'dash' },
                { label: en ? '95 % ± Monte Carlo error' : '95 % ± error de Monte Carlo', color: 'var(--viz-6)', kind: 'area' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `${SHOW} replicates with $\\alpha = ${f2(alpha, 2)}$: ${missM} model and ${missS} sandwich intervals fail` : `${SHOW} réplicas con $\\alpha = ${f2(alpha, 2)}$: fallan ${missM} con el modelo y ${missS} con el sándwich`} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(B1 - span, B1 + span, 4)} yTicks={[]} xLabel={en ? 'β₁ (truth is 1)' : 'β₁ (la verdad es 1)'} ariaLabel={en ? 'Confidence intervals for thirty replicates using both standard errors' : 'Intervalos de confianza de treinta réplicas con los dos errores estándar'}>
              <line x1={sxB(B1)} x2={sxB(B1)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1.4} />
              {rows.map((q, i) => {
                const yc = syB(i + 0.5);
                const okM = Math.abs(q.b1 - B1) <= Z * q.seM;
                const okS = Math.abs(q.b1 - B1) <= Z * q.seS;
                return (
                  <g key={i}>
                    <line x1={sxB(q.b1 - Z * q.seS)} x2={sxB(q.b1 + Z * q.seS)} y1={yc - 2.2} y2={yc - 2.2} stroke={okS ? 'var(--viz-1)' : 'var(--viz-8)'} strokeWidth={2.2} strokeLinecap="round" />
                    <line x1={sxB(q.b1 - Z * q.seM)} x2={sxB(q.b1 + Z * q.seM)} y1={yc + 2.2} y2={yc + 2.2} stroke={okM ? C_MOD : 'var(--viz-8)'} strokeWidth={2.2} strokeLinecap="round" />
                    <circle cx={sxB(q.b1)} cy={yc} r={2} fill="var(--ink)" />
                  </g>
                );
              })}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'sandwich (above)' : 'sándwich (arriba)', color: 'var(--viz-1)', kind: 'line' },
                { label: en ? 'model (below)' : 'modelo (abajo)', color: C_MOD, kind: 'line' },
                { label: en ? 'does not cover 1' : 'no cubre el 1', color: 'var(--viz-8)', kind: 'line' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
