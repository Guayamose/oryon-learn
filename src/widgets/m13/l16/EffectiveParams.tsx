import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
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

export default function EffectiveParams({ locale }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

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
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setPi(RF_PGRID.indexOf(100));
        setRidge(false);
        setLogLam(-2);
      }}
      hint={tr("Mueve $p$ por encima de $n = 40$: el número bruto de parámetros sube, el efectivo en test baja. Activa ridge y mira cómo se aplana el pico de $\\hat{p}$.", "Move $p$ above $n = 40$: the raw parameter count rises while the effective test count falls. Enable ridge and see how the peak of $\\hat{p}$ flattens.")}
      controls={
        <>
          <Slider label={tr("Características $p$", "Features $p$")} value={pi} min={0} max={RF_PGRID.length - 1} step={1} onChange={(v) => setPi(Math.round(v))} format={(v) => String(RF_PGRID[Math.round(v)])} />
          <Toggle label="Ridge ($\lambda > 0$)" checked={ridge} onChange={setRidge} />
          <Slider label="$\log_{10}\lambda$" value={logLam} min={-6} max={1} step={0.25} onChange={setLogLam} format={(v) => `λ = ${(10 ** v).toExponential(0).replace('-', '−')}`} disabled={!ridge} />
        </>
      }
      readouts={
        cur ? (
          <>
            <Readout label={tr("Parámetros brutos $p$", "Raw parameters $p$")} value={String(p)} />
            <Readout label={tr("$\\hat{p}$ en entrenamiento", "$\\hat{p}$ in training")} value={num(cur.pTrain, 1)} color={C_TRAIN} />
            <Readout label={tr("$\\hat{p}$ en test", "$\\hat{p}$ on test")} value={cur.pTest > 1e4 ? cur.pTest.toExponential(1).replace('+', '') : num(cur.pTest, 1)} color={C_TEST} emphasis />
            <Readout label={tr("Error de test", "Test error")} value={cur.test > 1e3 ? cur.test.toExponential(1).replace('+', '') : num(cur.test, 3)} />
            {p > RF_N && !ridge && (
              <Callout tone="info">
                <RichText text={`${tr("En entrenamiento ", "In training ")}$\\hat{p} = n = ${RF_N}$${tr(": cada punto predice su propia etiqueta. En test, ", ": each point predicts its own label. On test, ")}$\\hat{p}$${tr(" baja al subir ", " falls as ")}$p$${tr("; el segundo descenso es un descenso de la complejidad efectiva.", " increases; the second descent is a decrease in effective complexity.")}`} />
              </Callout>
            )}
          </>
        ) : (
          <Readout label={tr("Estado", "Status")} value={tr("calculando…", "computing…")} />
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
                { name: tr("p̂ en test", "p̂ on test"), points: pts.map((q) => [q.p, clamp(q.pTest, 0.5, 1e4)] as [number, number]), color: C_TEST },
                { name: tr("p̂ en entrenamiento", "p̂ in training"), points: pts.map((q) => [q.p, clamp(q.pTrain, 0.5, 1e4)] as [number, number]), color: C_TRAIN },
                { name: 'p̂ = p', points: [[1, 1], [160, 160]], color: 'var(--ink-3)', dashed: true },
              ]}
              x={{ label: tr("parámetros brutos p (log)", "raw parameters p (log)"), log: true, domain: [1, 160] }}
              y={{ label: tr("parámetros efectivos p̂ (log)", "effective parameters p̂ (log)"), log: true, domain: [0.5, 1e4] }}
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
                { name: tr("p ≥ n (p crece hacia la izquierda)", "p ≥ n (p increases to the left)"), points: over, color: C_OVER },
              ]}
              x={{ label: tr("p̂ en test (log)", "p̂ on test (log)"), log: true, domain: [1, 1e4] }}
              y={{ label: tr("error de test (log)", "test error (log)"), log: true, domain: [0.05, 30] }}
            />
          )}
        </div>
      </div>
    </Widget>
  );
}
