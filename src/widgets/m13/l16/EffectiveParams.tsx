import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Readout, Callout, RichText, LineChart, num, useNarrow } from '@/widgets/kit';
import { getRF, evalRF, RF_PGRID, RF_N, type RFEngine } from './lib';

/*
  Interactivo 5 de m13-l16: ¿cuántos parámetros usa de verdad el modelo?
  Mismo motor que «Double descent en vivo» (características de Fourier, n = 40, 16 semillas, σ = 0.2).
  El ajuste ridge o de mínima norma es un suavizador lineal: f̂(x₀) = ŝ(x₀)ᵀy. Curth, Jeffares y van der Schaar
  (2023, definición 1) miden los parámetros efectivos sobre un conjunto de entradas I₀ como
  p̂⁰ = (n/|I₀|) Σ_{j∈I₀} ‖ŝ(x⁰_j)‖². Sobre los puntos de entrenamiento es la clásica Σ hⱼ² (= p si p ≤ n con λ = 0);
  sobre puntos nuevos (test) crece hasta el umbral y después BAJA aunque p siga subiendo.
  Izquierda: p̂ de entrenamiento y de test frente a p. Derecha: error de test frente a p̂ de test, separando ramas.
*/

const C_TRAIN = 'var(--viz-3)';
const C_TEST = 'var(--viz-1)';
const C_UNDER = 'var(--viz-2)';
const C_OVER = 'var(--viz-7)';
const SIGMA = 0.2;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export default function EffectiveParams() {
  const narrow = useNarrow();
  const [engine, setEngine] = useState<RFEngine | null>(null);
  const [pi, setPi] = useState(RF_PGRID.indexOf(100));
  const [ridge, setRidge] = useState(false);
  const [logLam, setLogLam] = useState(-2);

  useEffect(() => {
    const t = setTimeout(() => setEngine(getRF('fourier')), 30);
    return () => clearTimeout(t);
  }, []);

  const lam = ridge ? 10 ** logLam : 0;
  const pts = useMemo(() => (engine ? evalRF(engine, SIGMA, lam) : null), [engine, lam]);
  const cur = pts?.[pi];
  const p = RF_PGRID[pi];

  const under = pts ? pts.filter((q) => q.p <= RF_N).map((q) => [clamp(q.pTest, 1, 1e4), clamp(q.test, 0.05, 30)] as [number, number]) : [];
  const over = pts ? pts.filter((q) => q.p >= RF_N).map((q) => [clamp(q.pTest, 1, 1e4), clamp(q.test, 0.05, 30)] as [number, number]) : [];
  // la serie de la rama sobreparametrizada se recorre de p = n hacia p grande: p̂ de test decrece
  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setPi(RF_PGRID.indexOf(100));
        setRidge(false);
        setLogLam(-2);
      }}
      hint="Mueve $p$ por encima de $n = 40$: el número bruto de parámetros sube, el efectivo en test baja. Activa ridge y mira cómo se aplana el pico de $\hat{p}$."
      controls={
        <>
          <Slider label="Características $p$" value={pi} min={0} max={RF_PGRID.length - 1} step={1} onChange={(v) => setPi(Math.round(v))} format={(v) => String(RF_PGRID[Math.round(v)])} />
          <Toggle label="Ridge ($\lambda > 0$)" checked={ridge} onChange={setRidge} />
          <Slider label="$\log_{10}\lambda$" value={logLam} min={-6} max={1} step={0.25} onChange={setLogLam} format={(v) => `λ = ${(10 ** v).toExponential(0).replace('-', '−')}`} disabled={!ridge} />
        </>
      }
      readouts={
        cur ? (
          <>
            <Readout label="Parámetros brutos $p$" value={String(p)} />
            <Readout label="$\hat{p}$ en entrenamiento" value={num(cur.pTrain, 1)} color={C_TRAIN} />
            <Readout label="$\hat{p}$ en test" value={cur.pTest > 1e4 ? cur.pTest.toExponential(1).replace('+', '') : num(cur.pTest, 1)} color={C_TEST} emphasis />
            <Readout label="Error de test" value={cur.test > 1e3 ? cur.test.toExponential(1).replace('+', '') : num(cur.test, 3)} />
            {p > RF_N && !ridge && (
              <Callout tone="info">
                <RichText text={`En entrenamiento $\\hat{p} = n = ${RF_N}$: cada punto predice su propia etiqueta. En test, $\\hat{p}$ baja al subir $p$; el segundo descenso es un descenso de la complejidad efectiva.`} />
              </Callout>
            )}
          </>
        ) : (
          <Readout label="Estado" value="calculando…" />
        )
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start', minHeight: 280 }}>
        <div style={{ minWidth: 0 }}>
          {pts && (
            <LineChart
              height={narrow ? 240 : 290}
              marker={p}
              endDots={false}
              series={[
                { name: 'p̂ en test', points: pts.map((q) => [q.p, clamp(q.pTest, 0.5, 1e4)] as [number, number]), color: C_TEST },
                { name: 'p̂ en entrenamiento', points: pts.map((q) => [q.p, clamp(q.pTrain, 0.5, 1e4)] as [number, number]), color: C_TRAIN },
                { name: 'p̂ = p', points: [[1, 1], [160, 160]], color: 'var(--ink-3)', dashed: true },
              ]}
              x={{ label: 'parámetros brutos p (log)', log: true, domain: [1, 160] }}
              y={{ label: 'parámetros efectivos p̂ (log)', log: true, domain: [0.5, 1e4] }}
            />
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          {pts && (
            <LineChart
              height={narrow ? 240 : 290}
              marker={cur ? clamp(cur.pTest, 1, 1e4) : undefined}
              series={[
                { name: 'p ≤ n', points: under, color: C_UNDER },
                { name: 'p ≥ n (p crece hacia la izquierda)', points: over, color: C_OVER },
              ]}
              x={{ label: 'p̂ en test (log)', log: true, domain: [1, 1e4] }}
              y={{ label: 'error de test (log)', log: true, domain: [0.05, 30] }}
            />
          )}
        </div>
      </div>
    </Widget>
  );
}
