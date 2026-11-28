import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, PointMark, Curve, Slider, Segmented, Readout, Legend, Callout, RichText, useNarrow, num, type Vec2 } from '@/widgets/kit';
import { PhiSf, Phi, sigmoid, logit, dprimeFromAuc, PlotText } from './lib';

/*
  Interactivo 3 de m11-l07: umbral óptimo con costes.
  Pregunta: ¿cuándo funciona la regla p* = c_FP / (c_FP + c_FN)?
  Modelo explícito: puntuación s con negativos ~ N(0, 1) y positivos ~ N(d', 1), d' = √2 Φ⁻¹(0.95) (AUC 0.95), prevalencia π.
  Tres modelos que ordenan igual (funciones crecientes de s) y solo difieren en la calibración:
    - calibrado: q(s) = P(Y = 1 | s) = σ(d' s − d'²/2 + logit π);
    - entrenado con clases equilibradas (prevalencia efectiva 0.5): q(s) = σ(d' s − d'²/2);
    - sobreconfiado: logit q(s) = 2 · logit P(Y = 1 | s).
  Coste esperado por caso con el umbral t sobre q: C(t) = c_FP (1 − π) FPR(t) + c_FN π (1 − TPR(t)), con FPR y TPR en
  el umbral de puntuación s_t = q⁻¹(t). Se dibuja C(t) frente a t (eje logit), la regla p* y el mínimo real de cada curva.
*/

const D = dprimeFromAuc(0.95);
const PIS: Record<string, number> = { p005: 0.005, p02: 0.02, p10: 0.1, p30: 0.3 };
type PiKey = keyof typeof PIS;
const X0 = logit(0.0005);
const X1 = logit(0.9995);
const TICKS = [0.001, 0.01, 0.1, 0.5, 0.9, 0.99, 0.999];

type Model = { key: string; name: string; color: string; sOf: (lt: number, pi: number) => number };
// s_t: el umbral de puntuación que corresponde a logit(t) = lt para cada modelo
const MODELS: Model[] = [
  { key: 'cal', name: 'calibrado', color: 'var(--viz-1)', sOf: (lt, pi) => (lt - logit(pi) + (D * D) / 2) / D },
  { key: 'bal', name: 'entrenado al 50 %', color: 'var(--viz-2)', sOf: (lt) => (lt + (D * D) / 2) / D },
  { key: 'over', name: 'sobreconfiado', color: 'var(--viz-5)', sOf: (lt, pi) => (lt / 2 - logit(pi) + (D * D) / 2) / D },
];

const costAtS = (s: number, pi: number, cfp: number, cfn: number) => cfp * (1 - pi) * PhiSf(s) + cfn * pi * Phi(s - D);

export default function CostThresholdExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const displayName = (m: Model) => en ? (({ cal: 'calibrated', bal: 'trained at 50%', over: 'overconfident' } as Record<string, string>)[m.key] ?? m.name) : m.name;
  const narrow = useNarrow();
  const [cfp, setCfp] = useState(1);
  const [cfn, setCfn] = useState(10);
  const [piKey, setPiKey] = useState<PiKey>('p02');
  const pi = PIS[piKey];
  const pStar = cfp / (cfp + cfn);

  const data = useMemo(() => {
    const n = 400;
    return MODELS.map((m) => {
      const pts: Vec2[] = [];
      let best: Vec2 = [0, Infinity];
      for (let k = 0; k <= n; k++) {
        const lt = X0 + ((X1 - X0) * k) / n;
        const c = costAtS(m.sOf(lt, pi), pi, cfp, cfn);
        pts.push([lt, c]);
        if (c < best[1]) best = [lt, c];
      }
      // refinamiento del mínimo con sección áurea en el intervalo vecino
      let a = best[0] - (X1 - X0) / n;
      let b = best[0] + (X1 - X0) / n;
      const g = (Math.sqrt(5) - 1) / 2;
      for (let it = 0; it < 60; it++) {
        const x1 = b - g * (b - a);
        const x2 = a + g * (b - a);
        if (costAtS(m.sOf(x1, pi), pi, cfp, cfn) < costAtS(m.sOf(x2, pi), pi, cfp, cfn)) b = x2;
        else a = x1;
      }
      const lo = (a + b) / 2;
      const cMin = costAtS(m.sOf(lo, pi), pi, cfp, cfn);
      const cStar = costAtS(m.sOf(logit(pStar), pi), pi, cfp, cfn);
      return { ...m, pts, tMin: sigmoid(lo), ltMin: lo, cMin, cStar };
    });
  }, [pi, cfp, cfn, pStar]);

  const allNeg = cfn * pi;
  const allPos = cfp * (1 - pi);
  const yMax = Math.max(allNeg, allPos) * 1.08;
  const XPAD = narrow ? 1.9 : 1.4; // hueco a la izquierda para las marcas del eje y
  const yStep = (() => {
    const raw = yMax / 4;
    const p = 10 ** Math.floor(Math.log10(raw));
    const m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  })();
  const yTicks: number[] = [];
  for (let v = yStep; v < yMax * 0.97; v += yStep) yTicks.push(v);

  const bayes = data[0].cMin;
  const reset = () => {
    setCfp(1);
    setCfn(10);
    setPiKey('p02');
  };
  const H = narrow ? 260 : 320;

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Change costs and prevalence. The vertical line is the rule $p^* = c_{FP}/(c_{FP}+c_{FN})$; dots mark each model’s true cost-minimizing threshold." : "Cambia los costes y la prevalencia. La línea vertical es la regla $p^* = c_{FP}/(c_{FP}+c_{FN})$; los puntos marcan el umbral que de verdad minimiza el coste de cada modelo."}
      controls={
        <>
          <Slider label={en ? "False-negative cost $c_{FN}$" : "Coste de un falso negativo $c_{FN}$"} value={cfn} min={1} max={100} step={1} onChange={setCfn} format={(v) => num(v, 0)} />
          <Slider label={en ? "False-positive cost $c_{FP}$" : "Coste de un falso positivo $c_{FP}$"} value={cfp} min={1} max={20} step={1} onChange={setCfp} format={(v) => num(v, 0)} />
          <Segmented label={en ? "Prevalence $\\pi$" : "Prevalencia $\\pi$"} value={piKey} onChange={(v) => setPiKey(v as PiKey)} options={[{ value: 'p005', label: '0.5 %' }, { value: 'p02', label: '2 %' }, { value: 'p10', label: '10 %' }, { value: 'p30', label: '30 %' }]} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Rule $p^*$" : "Regla $p^*$"} value={num(pStar, 4)} emphasis />
          {data.map((m) => (
            <Readout key={m.key} label={`${en ? 'Optimal threshold' : 'Umbral óptimo'}, ${displayName(m)}`} value={num(m.tMin, m.tMin < 0.01 ? 4 : 3)} color={m.color} />
          ))}
          {data.map((m) => (
            <Readout key={`c${m.key}`} label={`${en ? 'Cost at' : 'Coste con'} $p^*$, ${displayName(m)}`} value={`${num(m.cStar, 4)} (+${num((100 * (m.cStar - bayes)) / bayes, 0)} %)`} color={m.color} />
          ))}
          <Readout label={en ? "Minimum cost (same for all three)" : "Coste mínimo (el mismo para los tres)"} value={num(bayes, 4)} />
          <Callout tone="info">
            <RichText text={en ? "All three models rank identically: their curves share the same shifted minimum. Only the calibrated model reaches it at $p^*$." : "Los tres modelos ordenan igual: sus curvas tienen el mismo mínimo, desplazado. Solo el calibrado lo alcanza en $p^*$."} />
          </Callout>
        </>
      }
    >
      <div style={{ fontFamily: 'var(--font-sans)', fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-2)', margin: '0 0 0.2rem 0.2rem' }}>
        <RichText text={en ? "Expected cost per case versus threshold $t$ applied to each model’s probability" : "Coste esperado por caso según el umbral $t$ aplicado a la probabilidad que da cada modelo"} />
      </div>
      <Plot x={[X0 - XPAD, X1]} y={[-yMax * 0.09, yMax]} equal={false} height={H} grid={false} axes={false} ticks={false} margin={{ left: 4, bottom: 4, top: 8, right: 10 }} ariaLabel={en ? "Expected cost versus threshold for three models" : "Coste esperado frente al umbral para tres modelos"}>
        {yTicks.map((v) => (
          <g key={v}>
            <Segment from={[X0, v]} to={[X1, v]} color="var(--viz-grid)" width={1} />
            <PlotText at={[X0, v]} anchor="end" offset={[-5, 0]} style={{ fontWeight: 400, fontSize: 11, fill: 'var(--viz-text)' }}>
              {num(v, yStep < 0.01 ? 3 : yStep < 0.1 ? 2 : 1)}
            </PlotText>
          </g>
        ))}
        {TICKS.map((p) => (
          <g key={p}>
            <Segment from={[logit(p), 0]} to={[logit(p), yMax * 0.015]} color="var(--viz-axis)" width={1} />
            <PlotText at={[logit(p), 0]} offset={[0, 12]} style={{ fontWeight: 400, fontSize: narrow ? 9.5 : 11, fill: 'var(--viz-text)' }}>
              {String(p)}
            </PlotText>
          </g>
        ))}
        <Segment from={[X0, 0]} to={[X1, 0]} color="var(--viz-axis)" width={1.25} />
        <Segment from={[logit(pStar), 0]} to={[logit(pStar), yMax]} color="var(--ink)" width={1.5} dashed />
        <PlotText at={[logit(pStar), yMax]} anchor={pStar > 0.5 ? 'end' : 'start'} offset={[pStar > 0.5 ? -6 : 6, 8]}>
          {`p* = ${num(pStar, 3)}`}
        </PlotText>
        <Segment from={[X0, bayes]} to={[X1, bayes]} color="var(--ink-3)" width={1} opacity={0.6} />
        {data.map((m) => (
          <Curve key={m.key} points={m.pts} color={m.color} width={2.25} />
        ))}
        {data.map((m) => (
          <PointMark key={`m${m.key}`} at={[m.ltMin, m.cMin]} color={m.color} r={5.5} />
        ))}
        {data.map((m) => (
          <PointMark key={`s${m.key}`} at={[logit(pStar), m.cStar]} color={m.color} r={4.5} hollow />
        ))}
      </Plot>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            ...MODELS.map((m) => ({ label: displayName(m), color: m.color, kind: 'line' as const })),
            { label: en ? 'rule $p^*$ (circles: cost at $p^*$)' : 'regla $p^*$ (círculos: coste en $p^*$)', color: 'var(--ink)', kind: 'dash' as const },
            { label: en ? 'minimum achievable cost' : 'coste mínimo alcanzable', color: 'var(--ink-3)', kind: 'line' as const },
          ]}
        />
      </div>
    </Widget>
  );
}
