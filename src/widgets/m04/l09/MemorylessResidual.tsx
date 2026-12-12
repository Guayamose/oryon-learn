import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Segment,
  Curve,
  FunctionGraph,
  PointMark,
  Slider,
  Button,
  Readout,
  Callout,
  Legend,
  RichText,
  ROLE,
  rng,
  type Vec2,
} from '@/widgets/kit';
import { PlotText, panelTitle, twoCols, useNarrow, num, gammaSf, gammaPdf, sampleGamma } from './lib';

/*
  Interactivo de m04-l09: falta de memoria y vida residual.
  Pregunta: si ya llevas s esperando, ¿cómo cambia lo que te queda? Para una espera T ~ Gamma(k, 1): k = 1 es la exponencial
  (la única con falta de memoria); k < 1 tiene riesgo decreciente (cuanto más esperas, más te queda) y k > 1 creciente.
  Izquierda: la supervivencia desde cero y la condicionada Pr(T > s + t | T > s), con la estimación de una simulación.
  Derecha: riesgo h(t) multiplicado por E[T] y vida residual media m(t) dividida por E[T] = k: valen exactamente 1 solo en la exponencial.
*/

const TMAX = 8;
const NS = 4000;

export default function MemorylessResidual({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const narrow = useNarrow();
  const [k, setK] = useState(2);
  const [s, setS] = useState(1.5);
  const [tp, setTp] = useState(1.5);
  const [seed, setSeed] = useState(3);

  const sf = (x: number) => gammaSf(k, 1, x);
  const Ss = sf(s);

  // integral de la cola ∫_t^∞ S(u) du en una rejilla fina, para la vida residual media
  const resid = useMemo(() => {
    const dx = 0.02;
    const top = 70 + 12 * k;
    const n = Math.ceil(top / dx);
    const S = new Float64Array(n + 1);
    for (let i = 0; i <= n; i++) S[i] = gammaSf(k, 1, i * dx);
    const I = new Float64Array(n + 1);
    for (let i = n - 1; i >= 0; i--) I[i] = I[i + 1] + 0.5 * dx * (S[i] + S[i + 1]);
    const at = (t: number) => {
      const j = Math.min(n - 1, Math.max(0, Math.floor(t / dx)));
      const f = t / dx - j;
      const iv = I[j] * (1 - f) + I[j + 1] * f;
      const sv = S[j] * (1 - f) + S[j + 1] * f;
      return sv > 1e-300 ? iv / sv : NaN;
    };
    return at;
  }, [k]);

  const sims = useMemo(() => {
    const g = rng(seed * 17);
    return Array.from({ length: NS }, () => sampleGamma(g, k));
  }, [k, seed]);
  const surv = sims.filter((v) => v > s);
  const empCond = useMemo(() => {
    const pts: Vec2[] = [];
    if (surv.length < 25) return pts;
    for (let i = 0; i <= 32; i++) {
      const t = (TMAX * i) / 32;
      let c = 0;
      for (const v of surv) if (v - s > t) c++;
      pts.push([t, c / surv.length]);
    }
    return pts;
  }, [surv, s]);

  const cond = (t: number) => sf(s + t) / Ss;
  const hazard = (t: number) => gammaPdf(k, 1, t) / sf(t);
  const mrl = resid(s);
  const mem = Math.abs(k - 1) < 0.03;
  const diff = cond(tp) - sf(tp);

  const status = (() => {
    if (mem) return { tone: 'good' as const, text: (en ? "With $k = 1$ the wait is exponential: both curves coincide, the hazard is constant and mean residual life does not depend on how long you have waited." : 'Con $k = 1$ la espera es exponencial: las dos curvas coinciden, el riesgo es constante y la vida residual media no depende de cuánto lleves esperando.') };
    if (k < 1) return { tone: 'warn' as const, text: (en ? "With $k < 1$ the hazard decreases: someone who has waited a long time is among the slow cases and has longer left than a newcomer (the conditional curve is above)." : 'Con $k < 1$ el riesgo decrece: quien ya ha esperado mucho es de los «lentos» y le queda más que a alguien recién llegado (la curva condicionada queda por encima).') };
    return { tone: 'info' as const, text: (en ? "With $k > 1$ the hazard increases (wear): someone who has waited has less time left than a newcomer (the conditional curve is below)." : 'Con $k > 1$ el riesgo crece (desgaste): quien ya ha esperado tiene menos por delante que uno recién llegado (la curva condicionada queda por debajo).') };
  })();

  const plotH = narrow ? 240 : 280;
  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setK(2);
        setS(1.5);
        setTp(1.5);
        setSeed(3);
      }}
      hint={en ? "Move $k$ to $1$: the two curves on the left overlap and those on the right flatten at $1$. Any other $k$ breaks memorylessness in one direction or the other." : "Lleva $k$ hasta $1$: las dos curvas de la izquierda se superponen y las de la derecha se aplanan en $1$. Cualquier otro $k$ rompe la falta de memoria, hacia un lado o hacia el otro."}
      controls={
        <>
          <Slider label={en ? "Shape $k$ of Gamma$(k, 1)$ (1 = exponential)" : "Forma $k$ de la Gamma$(k, 1)$ (1 = exponencial)"} value={k} min={0.3} max={5} step={0.05} onChange={setK} color={ROLE.v} />
          <Slider label={en ? "Time already waited $s$" : "Tiempo ya esperado $s$"} value={s} min={0} max={5} step={0.1} onChange={setS} color={ROLE.e1} />
          <Slider label={en ? "Additional time $t$" : "Tiempo adicional $t$"} value={tp} min={0} max={TMAX - 0.5} step={0.1} onChange={setTp} color={ROLE.e2} />
          <Button onClick={() => setSeed((x) => x + 1)}>{en ? "New simulation" : "Nueva simulación"}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\Pr(T > t)$ (from zero)" : "$\\Pr(T > t)$ (desde cero)"} value={num(sf(tp), 4)} emphasis color="var(--ink-2)" />
          <Readout label="$\Pr(T > s + t \mid T > s)$" value={num(cond(tp), 4)} emphasis color={ROLE.v} />
          <Readout label={en ? "Difference (conditional − unconditional)" : "Diferencia (condicionada − incondicional)"} value={num(diff, 4)} />
          <Readout label={`${en ? "Simulation" : "Simulación"}: $\\Pr(T - s > t \\mid T > s)$ ${en ? "with" : "con"} ${surv.length} ${en ? "survivors" : "supervivientes"}`} value={surv.length >= 25 ? num(surv.filter((v) => v - s > tp).length / surv.length, 4) : (en ? "too few data" : 'pocos datos')} color={ROLE.w} />
          <Readout label={en ? "Mean residual life $\\mathbb{E}[T - s \\mid T > s]$" : "Vida residual media $\\mathbb{E}[T - s \\mid T > s]$"} value={num(mrl, 3)} />
          <Readout label={en ? "Mean from zero $\\mathbb{E}[T] = k$" : "Media desde cero $\\mathbb{E}[T] = k$"} value={num(k, 3)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Survival from zero and survival conditional on $T > s$" : "Supervivencia desde cero y supervivencia condicionada a $T > s$"} />
          </div>
          <Plot x={[-0.5, TMAX + 0.1]} y={[-0.12, 1.08]} equal={false} height={plotH} grid={false} axes={false} ticks={false} margin={{ left: 8, bottom: 6, top: 8, right: 10 }} ariaLabel={en ? "Unconditional and conditional survival" : "Supervivencia incondicional y condicionada"}>
            {[0, 2, 4, 6, 8].map((e) => (
              <g key={e}>
                <Segment from={[e, 0]} to={[e, 1]} color="var(--viz-grid)" width={1} />
                <PlotText at={[e, -0.07]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                  {String(e)}
                </PlotText>
              </g>
            ))}
            {[0, 0.5, 1].map((e) => (
              <g key={e}>
                <Segment from={[-0.5, e]} to={[TMAX + 0.1, e]} color="var(--viz-grid)" width={1} />
                <PlotText at={[-0.45, e]} anchor="start" offset={[0, -8]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                  {String(e)}
                </PlotText>
              </g>
            ))}
            <FunctionGraph f={sf} domain={[0, TMAX]} color="var(--ink-2)" width={2.25} dashed samples={160} />
            <FunctionGraph f={cond} domain={[0, TMAX]} color={ROLE.v} width={3} samples={160} />
            {empCond.map((p, i) => (
              <PointMark key={i} at={p} color={ROLE.w} r={2.8} />
            ))}
            <Segment from={[tp, 0]} to={[tp, 1]} color={ROLE.e2} width={1.25} opacity={0.6} />
            <PointMark at={[tp, sf(tp)]} color="var(--ink-2)" r={5} hollow />
            <PointMark at={[tp, cond(tp)]} color={ROLE.v} r={5.5} />
          </Plot>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: '$\\Pr(T > t)$', color: 'var(--ink-2)', kind: 'dash' },
                { label: '$\\Pr(T > s + t \\mid T > s)$', color: ROLE.v, kind: 'line' },
                { label: (en ? "simulation" : 'simulación'), color: ROLE.w, kind: 'dot' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Hazard $h(t)\\,\\mathbb{E}[T]$ and residual life $m(t)/\\mathbb{E}[T]$ (both $1$ for the exponential)" : "Riesgo $h(t)\\,\\mathbb{E}[T]$ y vida residual $m(t)/\\mathbb{E}[T]$ (valen $1$ en la exponencial)"} />
          </div>
          <Plot x={[-0.5, TMAX + 0.1]} y={[-0.4, 3.2]} equal={false} height={plotH} grid={false} axes={false} ticks={false} margin={{ left: 8, bottom: 6, top: 8, right: 10 }} ariaLabel={en ? "Normalized hazard and residual life" : "Riesgo y vida residual normalizados"}>
            {[0, 2, 4, 6, 8].map((e) => (
              <g key={e}>
                <Segment from={[e, 0]} to={[e, 3]} color="var(--viz-grid)" width={1} />
                <PlotText at={[e, -0.24]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                  {String(e)}
                </PlotText>
              </g>
            ))}
            {[0, 1, 2, 3].map((e) => (
              <g key={e}>
                <Segment from={[-0.5, e]} to={[TMAX + 0.1, e]} color={e === 1 ? 'var(--viz-axis)' : 'var(--viz-grid)'} width={e === 1 ? 1.5 : 1} />
                <PlotText at={[-0.45, e]} anchor="start" offset={[0, -8]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
                  {String(e)}
                </PlotText>
              </g>
            ))}
            <Curve points={Array.from({ length: 161 }, (_, i) => [0.02 + ((TMAX - 0.02) * i) / 160, hazard(0.02 + ((TMAX - 0.02) * i) / 160) * k] as Vec2)} color={ROLE.e1} width={2.75} />
            <Curve points={Array.from({ length: 161 }, (_, i) => [(TMAX * i) / 160, resid((TMAX * i) / 160) / k] as Vec2)} color={ROLE.e2} width={2.75} />
            <Segment from={[s, 0]} to={[s, 3]} color={ROLE.e1} width={1.25} opacity={0.6} dashed />
            {Number.isFinite(mrl) && <PointMark at={[s, mrl / k]} color={ROLE.e2} r={5.5} />}
            {s > 0.02 && Number.isFinite(hazard(s)) && <PointMark at={[s, Math.min(3.1, hazard(s) * k)]} color={ROLE.e1} r={5.5} />}
          </Plot>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'hazard $h(t) = f(t)/S(t)$' : 'riesgo $h(t) = f(t)/S(t)$', color: ROLE.e1, kind: 'line' },
                { label: en ? 'mean residual life $m(t)$' : 'vida residual media $m(t)$', color: ROLE.e2, kind: 'line' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
