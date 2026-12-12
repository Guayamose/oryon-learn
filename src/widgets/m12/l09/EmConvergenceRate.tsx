import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { num, panelTitle, weightData, weightEM, weightLL, weightMLE, weightRate } from './lib';
import { ChartFrame, useChart, pathOf } from './chart';

/*
  Interactivo 3 de m12-l09: cuando EM se vuelve lento.
  Modelo explícito (lib.ts): p(x | π) = π N(x; −Δ/2, 1) + (1 − π) N(x; Δ/2, 1), solo π desconocido.
  Datos: 400 puntos, round(400 w) cuantiles exactos de N(−Δ/2, 1) y el resto de N(Δ/2, 1).
  Tasa teórica: fracción de información faltante 1 − I_obs/I_c en π*, con I_c = n/(π*(1 − π*)) e I_obs = −ℓ''(π*).
  Tasa empírica: cociente de errores sucesivos |π_{k+1} − π*| / |π_k − π*| medido en los iterados de EM.
*/

const CAP = 6000;
const DGRID = Array.from({ length: 48 }, (_, i) => 0.3 + 0.1 * i);
const DEMP = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];

function run(delta: number, w: number, p0: number) {
  const { f1, f2 } = weightData(delta, w);
  const ps = weightMLE(f1, f2);
  const rate = weightRate(f1, f2, ps);
  const traj = [p0];
  let p = p0;
  for (let k = 0; k < CAP; k++) {
    p = weightEM(f1, f2, p);
    traj.push(p);
    if (Math.abs(p - ps) < 1e-12) break;
  }
  const err = traj.map((v) => Math.abs(v - ps));
  // tasa empírica: mediana de los cocientes de errores sucesivos mientras el error está entre 1e-3 y 1e-10
  const rs: number[] = [];
  for (let k = 1; k < err.length; k++) if (err[k - 1] < 1e-3 && err[k] > 1e-10 && err[k - 1] > 0) rs.push(err[k] / err[k - 1]);
  rs.sort((a, b) => a - b);
  const emp = rs.length ? rs[Math.floor(rs.length / 2)] : NaN;
  return { f1, f2, ps, rate, traj, err, emp };
}

export default function EmConvergenceRate({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [delta, setDelta] = useState(1.5);
  const [w, setW] = useState(0.3);
  const [tauExp, setTauExp] = useState(6);

  const R = useMemo(() => run(delta, w, 0.9), [delta, w]);
  const curve = useMemo(
    () =>
      DGRID.map((d) => {
        const { f1, f2 } = weightData(d, w);
        return [d, weightRate(f1, f2, weightMLE(f1, f2))] as [number, number];
      }),
    [w],
  );
  const emp = useMemo(() => DEMP.map((d) => [d, run(d, w, 0.9).emp] as [number, number]), [w]);

  const itConv = R.err.findIndex((e) => e < 1e-8);
  const lls = R.traj.map((p) => weightLL(R.f1, R.f2, p));
  const tau = 10 ** -tauExp;
  let kStop = -1;
  for (let k = 1; k < lls.length; k++)
    if (Math.abs(lls[k] - lls[k - 1]) < tau) {
      kStop = k;
      break;
    }
  const errStop = kStop >= 0 ? R.err[kStop] : NaN;
  const stepStop = kStop >= 1 ? Math.abs(R.traj[kStop] - R.traj[kStop - 1]) : NaN;
  const predicted = (stepStop * R.rate) / (1 - R.rate);

  const kMax = Math.max(10, Math.min(R.err.length - 1, itConv > 0 ? Math.ceil(itConv * 1.15) : R.err.length - 1));
  const logErr = R.err.slice(0, kMax + 1).map((e, k) => [k, Math.log10(Math.max(e, 1e-14))] as [number, number]);
  const theory = [0, kMax].map((k) => [k, Math.log10(R.err[0]) + k * Math.log10(R.rate)] as [number, number]);
  const yLo = Math.max(-13, Math.min(...logErr.map((p) => p[1])) - 0.5);
  const c1 = useChart([0, kMax], [yLo, 0.3], 210, { l: 46, r: 10, t: 8, b: 30 });
  const c2 = useChart([0.3, 5], [0, 1.02], 190, { l: 46, r: 10, t: 8, b: 30 });

  return (
    <Widget
      onReset={() => {
        setDelta(1.5);
        setW(0.3);
        setTauExp(6);
      }}
      hint={en ? "Bring the two components together (small Δ) and watch the error decrease flatten. Then tighten or relax the stopping criterion." : "Junta las dos componentes (Δ pequeño) y mira cómo se aplana la caída del error. Después endurece o relaja el criterio de parada."}
      controls={
        <>
          <Slider label={en ? "Separation $\\Delta$ between the means" : "Separación $\\Delta$ entre las medias"} value={delta} min={0.5} max={5} step={0.05} onChange={setDelta} format={(v) => num(v, 2)} />
          <Slider label={en ? "True weight of the left component $w$" : "Peso real de la componente izquierda $w$"} value={w} min={0.1} max={0.5} step={0.01} onChange={setW} format={(v) => num(v, 2)} />
          <Slider label={en ? "Stopping criterion: $|\\ell_k - \\ell_{k-1}| < 10^{-\\tau}$, $\\tau$" : "Criterio de parada: $|\\ell_k - \\ell_{k-1}| < 10^{-\\tau}$, $\\tau$"} value={tauExp} min={2} max={10} step={1} onChange={setTauExp} format={(v) => String(v)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "MLE $\\pi^\\star$" : "EMV $\\pi^\\star$"} value={num(R.ps, 4)} />
          <Readout label={en ? "Fraction of missing information $1 - I_{\\mathrm{obs}}/I_c$" : "Fracción de información faltante $1 - I_{\\mathrm{obs}}/I_c$"} value={num(R.rate, 4)} emphasis color="var(--ink-2)" />
          <Readout label={en ? "Empirical EM rate" : "Tasa empírica de EM"} value={num(R.emp, 4)} color="var(--viz-1)" />
          <Readout label={en ? "Iterations until $|\\pi_k - \\pi^\\star| < 10^{-8}$" : "Iteraciones hasta $|\\pi_k - \\pi^\\star| < 10^{-8}$"} value={itConv > 0 ? String(itConv) : `${en ? "more than" : "más de"} ${CAP}`} />
          <Readout label={en ? "Criterion stops at iteration" : "El criterio para en la iteración"} value={kStop >= 0 ? String(kStop) : (en ? 'n/a' : 'n/d')} color="var(--viz-2)" />
          <Readout label={en ? "Actual error at stopping $|\\pi_k - \\pi^\\star|$" : "Error real al parar $|\\pi_k - \\pi^\\star|$"} value={kStop >= 0 ? errStop.toExponential(1).replace('-', '−') : (en ? 'n/a' : 'n/d')} color="var(--viz-2)" />
          <Readout label={en ? "Last step $|\\pi_k - \\pi_{k-1}|$" : "Último paso $|\\pi_k - \\pi_{k-1}|$"} value={kStop >= 1 ? stepStop.toExponential(1).replace('-', '−') : (en ? 'n/a' : 'n/d')} />
          <Callout tone={errStop > 30 * stepStop ? 'warn' : 'info'}>
            <RichText
              text={en ? `Error remaining at stopping is about $\\lambda/(1-\\lambda) = ${num(R.rate / (1 - R.rate), 1)}$ times the last step (prediction: ${predicted.toExponential(1).replace('-', '−')}). With overlapping components, a tiny step does not mean proximity.` : `El error que queda al parar es unas $\\lambda/(1-\\lambda) = ${num(R.rate / (1 - R.rate), 1)}$ veces el último paso (predicción: ${predicted.toExponential(1).replace('-', '−')}). Con componentes solapadas, un paso diminuto no significa estar cerca.`}
            />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? "Error $\\log_{10}|\\pi_k - \\pi^\\star|$ versus iteration $k$" : "Error $\\log_{10}|\\pi_k - \\pi^\\star|$ frente a la iteración $k$"} />
      </div>
      <ChartFrame c={c1} xLabel={en ? "iteration k" : "iteración k"} ariaLabel={en ? "EM error on a log scale versus iteration" : "Error de EM en escala logarítmica frente a la iteración"} fmtY={(v) => (v === 0 ? '1' : `1e${v}`.replace('-', '−'))}>
        <path d={pathOf(theory, c1.sx, c1.sy)} fill="none" stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="5 4" />
        <path d={pathOf(logErr, c1.sx, c1.sy)} fill="none" stroke="var(--viz-1)" strokeWidth={2.2} />
        {kStop >= 0 && kStop <= kMax && (
          <>
            <line x1={c1.sx(kStop)} x2={c1.sx(kStop)} y1={c1.sy(yLo)} y2={c1.sy(0.3)} stroke="var(--viz-2)" strokeWidth={1.6} strokeDasharray="5 4" />
            <circle cx={c1.sx(kStop)} cy={c1.sy(Math.log10(Math.max(errStop, 1e-14)))} r={5} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1.5} />
          </>
        )}
      </ChartFrame>
      <Legend
        items={[
          { label: 'EM', color: 'var(--viz-1)' },
          { label: (en ? 'slope $\\log_{10}\\lambda$ with $\\lambda = 1 - I_{\\mathrm{obs}}/I_c$' : 'pendiente $\\log_{10}\\lambda$ con $\\lambda = 1 - I_{\\mathrm{obs}}/I_c$'), color: 'var(--ink-2)', kind: 'dash' },
          { label: (en ? 'where criterion stops' : 'donde para el criterio'), color: 'var(--viz-2)', kind: 'dash' },
        ]}
      />
      <div style={{ ...panelTitle, marginTop: '0.6rem' }}>
        <RichText text={en ? "Linear rate versus separation: theory (line) and measurement (points)" : "Tasa lineal frente a la separación: teoría (línea) y medida (puntos)"} />
      </div>
      <ChartFrame c={c2} xLabel={en ? "separation Δ" : "separación Δ"} ariaLabel={en ? "EM rate versus separation" : "Tasa de EM frente a la separación"} xTicks={[0.5, 1, 2, 3, 4, 5]} yTicks={[0, 0.25, 0.5, 0.75, 1]}>
        <path d={pathOf(curve, c2.sx, c2.sy)} fill="none" stroke="var(--ink-2)" strokeWidth={2} />
        <line x1={c2.sx(delta)} x2={c2.sx(delta)} y1={c2.sy(0)} y2={c2.sy(1.02)} stroke="var(--viz-2)" strokeWidth={1.4} strokeDasharray="5 4" />
        {emp.map((p) => (Number.isFinite(p[1]) ? <circle key={p[0]} cx={c2.sx(p[0])} cy={c2.sy(p[1])} r={4} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.2} /> : null))}
        <circle cx={c2.sx(delta)} cy={c2.sy(R.rate)} r={5.5} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1.5} />
      </ChartFrame>
      <Legend
        items={[
          { label: (en ? 'missing information fraction' : 'fracción de información faltante'), color: 'var(--ink-2)' },
          { label: (en ? 'rate measured in iterates' : 'tasa medida en los iterados'), color: 'var(--viz-1)', kind: 'dot' },
          { label: (en ? 'current separation' : 'separación actual'), color: 'var(--viz-2)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
