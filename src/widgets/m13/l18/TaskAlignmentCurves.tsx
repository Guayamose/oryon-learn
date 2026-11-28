import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, LineChart, num, rng, useNarrow } from '@/widgets/kit';
import { laplaceSpec, modes, canatarEg, simCircle, simGauss, N_SIM, RIDGE } from './lib';

/*
  Interactivo 3 de m13-l18: curvas de aprendizaje por alineamiento tarea-kernel.
  Modelo explícito (el de la celda «Curvas de aprendizaje: teoría de Canatar et al. frente a simulación»): kernel
  periódico de Laplace en la circunferencia, k(Δ) = cosh((π − |Δ|)/ℓ)/cosh(π/ℓ), cuyas autofunciones son 1, √2 cos kφ y
  √2 sen kφ con autovalores c_k = (1 + ℓ²k²)⁻¹ / Σ_j (1 + ℓ²j²)⁻¹. Objetivo f* = √(2(1 − ρ)) cos φ + √(2ρ) cos Kφ
  (energía 1 − ρ en la frecuencia 1 y ρ en la K). Teoría: ecuación (4) de Canatar, Bordelon y Pehlevan (2021) sin
  ruido y con ridge λ = 1e-4 (estimador (K + λI)⁻¹y). Simulación: regresión kernel con n puntos uniformes en la
  circunferencia (10 repeticiones) o con rasgos gaussianos del mismo espectro (6 repeticiones), el caso en que la
  teoría es exacta en el límite.
*/

const ELLS = [0.1, 0.15, 0.2, 0.3, 0.5, 0.75, 1, 1.5];
const N_THEORY = Array.from({ length: 46 }, (_, i) => 10 ** (i * (Math.log10(512) / 45)));
const C_CUR = 'var(--viz-1)';
const C_ALN = 'var(--viz-3)';
const C_MIS = 'var(--viz-8)';
const C_SIM = 'var(--viz-5)';
const YMIN = 1e-6;
const clampY = (v: number) => Math.max(YMIN, v);
type SimKind = 'circle' | 'gauss';

function nToReach(eta: Float64Array, v2: Float64Array, target: number) {
  for (let n = 1; n <= 4096; n = Math.ceil(n * 1.05)) if (canatarEg(n, eta, v2) <= target) return n;
  return Infinity;
}

export default function TaskAlignmentCurves({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [rho, setRho] = useState(0.5);
  const [Khi, setKhi] = useState(8);
  const [ei, setEi] = useState(3); // ℓ = 0.3
  const [kind, setKind] = useState<SimKind>('circle');
  const [sim, setSim] = useState<[number, number][]>([]);
  const ell = ELLS[ei];

  const spec = useMemo(() => laplaceSpec(ell), [ell]);
  const theory = useMemo(() => {
    const cur = modes(spec, rho, Khi);
    const aln = modes(spec, 0, Khi);
    const mis = modes(spec, 1, Khi);
    return {
      cur: N_THEORY.map((n) => [n, clampY(canatarEg(n, cur.eta, cur.v2))] as [number, number]),
      aln: N_THEORY.map((n) => [n, clampY(canatarEg(n, aln.eta, aln.v2))] as [number, number]),
      mis: N_THEORY.map((n) => [n, clampY(canatarEg(n, mis.eta, mis.v2))] as [number, number]),
      n01: nToReach(cur.eta, cur.v2, 0.01),
      n01a: nToReach(aln.eta, aln.v2, 0.01),
      e64: canatarEg(64, cur.eta, cur.v2),
    };
  }, [spec, rho, Khi]);

  useEffect(() => {
    let alive = true;
    setSim([]);
    const pts: [number, number][] = [];
    let i = 0;
    const step = () => {
      if (!alive || i >= N_SIM.length) return;
      const n = N_SIM[i];
      const R = rng(1000 + n + 7 * Khi + Math.round(100 * ell));
      const e = kind === 'circle' ? simCircle(n, ell, rho, Khi, 10, R) : simGauss(n, ell, rho, Khi, 6, R);
      pts.push([n, clampY(e)]);
      setSim([...pts]);
      i++;
      setTimeout(step, 0);
    };
    const t = setTimeout(step, 30);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [ell, rho, Khi, kind]);

  const ratio = spec[Khi] / spec[1];
  const last = sim.length ? sim[sim.length - 1] : null;
  const thAtLast = last ? canatarEg(last[0], modes(spec, rho, Khi).eta, modes(spec, rho, Khi).v2) : null;

  let status: { tone: 'info' | 'warn' | 'good'; text: string } | null = null;
  if (rho > 0.5) status = { tone: 'warn', text: (en ? `Misaligned target. Most of its energy is at frequency ${Khi}, whose eigenvalue is ${num(ratio, 3)} times that of frequency 1. The theory calls for around ${Number.isFinite(theory.n01) ? theory.n01 : "more than 4096"} examples to get below 0.01, compared with ${theory.n01a} if all the energy were at frequency 1.` : `Objetivo desalineado: la mayor parte de su energía está en la frecuencia ${Khi}, cuyo autovalor es ${num(ratio, 3)} veces el de la frecuencia 1. Según la teoría necesitas unos ${Number.isFinite(theory.n01) ? theory.n01 : 'más de 4096'} ejemplos para bajar de 0.01, frente a ${theory.n01a} si toda la energía estuviera en la frecuencia 1.`) };
  else if (rho === 0) status = { tone: 'good', text: (en ? `Target aligned with the largest nonconstant eigenvalue. The theory calls for ${theory.n01a} examples to reach an error of 0.01.` : `Objetivo alineado con el autovalor más grande no constante: la teoría pide ${theory.n01a} ejemplos para un error de 0.01.`) };
  else status = { tone: 'info', text: (en ? `With $n$ examples, learning primarily covers modes with $c_k \\gg \\kappa/n$, around $n/2$ frequencies. Frequency 1 is learned quickly. Frequency ${Khi}, with ${num(100 * rho, 0)}% of the energy, is learned only once $n$ is well above $2 \\cdot ${Khi}$. It controls the tail error, requiring ${Number.isFinite(theory.n01) ? theory.n01 : "more than 4096"} examples to get below 0.01, compared with ${theory.n01a} for the aligned target.` : `Con $n$ ejemplos se aprenden sobre todo los modos con $c_k \\gg \\kappa/n$, unas $n/2$ frecuencias. La parte de frecuencia 1 se aprende enseguida; la de frecuencia ${Khi}, con un ${num(100 * rho, 0)} % de la energía, solo cuando $n$ supera de sobra $2 \\cdot ${Khi}$, y es la que marca el error en la cola: ${Number.isFinite(theory.n01) ? theory.n01 : 'más de 4096'} ejemplos para bajar de 0.01 frente a ${theory.n01a} con el objetivo alineado.`) };

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setRho(0.5);
        setKhi(8);
        setEi(3);
        setKind('circle');
      }}
      hint={en ? "Split target energy between frequencies 1 and K and compare the curve with the reference curves. Then change the bandwidth." : "Reparte la energía del objetivo entre las frecuencias 1 y K y compara la curva con las de referencia. Después cambia el ancho de banda."}
      controls={
        <>
          <Slider label={en ? "Energy at the high frequency $\\rho$" : "Energía en la frecuencia alta $\\rho$"} value={rho} min={0} max={1} step={0.05} onChange={setRho} format={(v) => num(v, 2)} color={C_CUR} />
          <Slider label={en ? "High frequency $K$" : "Frecuencia alta $K$"} value={Khi} min={2} max={16} step={1} onChange={(v) => setKhi(Math.round(v))} format={(v) => String(Math.round(v))} />
          <Slider label={en ? "Kernel bandwidth $\\ell$" : "Ancho de banda $\\ell$ del kernel"} value={ei} min={0} max={ELLS.length - 1} step={1} onChange={(v) => setEi(Math.round(v))} format={(v) => num(ELLS[Math.round(v)], 2)} />
          <Segmented<SimKind>
            label={en ? "Simulation" : "Simulación"}
            value={kind}
            onChange={setKind}
            options={[
              { value: 'circle', label: (en ? "points on the circle" : 'puntos en la circunferencia') },
              { value: 'gauss', label: (en ? "Gaussian features" : 'rasgos gaussianos') },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Predicted error at $n = 64$" : "Error predicho con $n = 64$"} value={theory.e64.toExponential(2).replace('-', '−')} color={C_CUR} emphasis />
          <Readout label={en ? "Theoretical $n$ for error 0.01 (current / aligned target)" : "$n$ para error 0.01 (teoría): este objetivo / alineado"} value={`${Number.isFinite(theory.n01) ? theory.n01 : '> 4096'}  /  ${theory.n01a}`} />
          <Readout label={`$\\lambda_{${Khi}} / \\lambda_1$`} value={num(ratio, 4)} />
          {last && thAtLast !== null && <Readout label={(en ? `Simulated / theoretical at $n = ${last[0]}$` : `Simulado / teórico en $n = ${last[0]}$`)} value={`${last[1].toExponential(1).replace('-', '−')}  /  ${thAtLast.toExponential(1).replace('-', '−')}`} color={C_SIM} />}
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.6fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 270 : 330}
            endDots={false}
            series={[
              { name: (en ? "theory (current target)" : 'teoría: este objetivo'), points: theory.cur, color: C_CUR },
              { name: (en ? "theory (all energy at k = 1)" : 'teoría: todo en k = 1'), points: theory.aln, color: C_ALN, dashed: true },
              { name: (en ? `theory (all energy at k = ${Khi})` : `teoría: todo en k = ${Khi}`), points: theory.mis, color: C_MIS, dashed: true },
              { name: kind === 'circle' ? (en ? "simulation on the circle" : 'simulación en la circunferencia') : (en ? "simulation with Gaussian features" : 'simulación con rasgos gaussianos'), points: sim, color: C_SIM },
            ]}
            x={{ label: (en ? "training examples n (log scale)" : 'ejemplos de entrenamiento n (escala log)'), log: true, domain: [1, 512] }}
            y={{ label: (en ? `generalization error (λ = ${RIDGE})` : `error de generalización (λ = ${RIDGE})`), log: true, domain: [YMIN, 3] }}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 200 : 240}
            marker={Khi}
            endDots={false}
            series={[{ name: (en ? "eigenvalue c_k" : 'autovalor c_k'), points: Array.from({ length: 25 }, (_, k) => [k, spec[k]] as [number, number]), color: 'var(--viz-7)' }]}
            x={{ label: (en ? "frequency k" : 'frecuencia k'), domain: [0, 24] }}
            y={{ label: (en ? "c_k (log scale)" : 'c_k (escala log)'), log: true, domain: [1e-4, 0.5] }}
          />
          <div style={{ fontSize: '0.8rem', color: 'var(--ink-3)', marginTop: 4 }}>
            <RichText text={(en ? `Kernel spectrum at $\\ell = ${num(ell, 2)}$. The vertical line marks the high frequency $K = ${Khi}$.` : `Espectro del kernel con $\\ell = ${num(ell, 2)}$; la línea vertical marca la frecuencia alta $K = ${Khi}$.`)} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
