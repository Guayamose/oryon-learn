import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, pct, panelTitle, scaleOf, linearTicks, SvgText, TXT } from './lib';
import { normCdf, normInv } from './core';

/*
  Interactivo 4 de m12-l19: la falacia de la tasa base.
  Pregunta: ¿por qué un detector con 99 % de sensibilidad y 99 % de especificidad produce casi solo falsas alarmas
  cuando la prevalencia es de 1 entre 10 000, aunque su curva ROC no cambie?
  Modelo explícito (binormal): puntuaciones de normales N(0, 1) y de anomalías N(d, 1). Umbral τ: TPR = Φ(d − τ),
  FPR = 1 − Φ(τ). Con prevalencia π, la precisión es πTPR / (πTPR + (1 − π)FPR) (teorema de Bayes). La curva ROC
  depende solo de d; la curva PR, de d y de π. La precisión media es Σ (R_k − R_{k−1}) P_k sobre 800 umbrales.
*/

const INIT = { lp: -2, tpr: 0.99, d: 2 * normInv(0.99) };
const EV = 100000;

export default function BaseRateAlerts({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(700, 260);
  const [lp, setLp] = useState(INIT.lp);
  const [tpr, setTpr] = useState(INIT.tpr);
  const [d, setD] = useState(INIT.d);

  const pi = Math.pow(10, lp);
  const tau = d - normInv(tpr);
  const fpr = 1 - normCdf(tau);
  const prec = (pi * tpr) / (pi * tpr + (1 - pi) * fpr);

  const curves = useMemo(() => {
    const roc: [number, number][] = [];
    const pr: [number, number][] = [];
    let ap = 0;
    let prevR = 0;
    const n = 800;
    for (let i = 0; i <= n; i++) {
      const t = d + 6 - ((d + 12) * i) / n; // de umbral alto a bajo
      const R = normCdf(d - t);
      const F = 1 - normCdf(t);
      roc.push([F, R]);
      const P = R > 0 ? (pi * R) / (pi * R + (1 - pi) * F) : 1;
      pr.push([R, P]);
      ap += (R - prevR) * P;
      prevR = R;
    }
    return { roc, pr, ap, auc: normCdf(d / Math.SQRT2) };
  }, [d, pi]);

  const alerts = EV * (pi * tpr + (1 - pi) * fpr);
  const real = EV * pi * tpr;
  const falsePerReal = (1 - prec) / prec;

  const W = Math.max(260, w);
  const gap = 12;
  const cols = narrow ? 1 : 3;
  const Wp = narrow ? W : Math.floor((W - 2 * gap) / 3);
  const Hp = narrow ? 230 : 250;
  const m = { l: 44, r: 12, t: 12, b: 34 };
  const x = scaleOf(0, 1, m.l, Wp - m.r);
  const y = scaleOf(0, 1, Hp - m.b, m.t);
  const path = (pts: [number, number][]) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p[0])},${y(p[1])}`).join('');

  const axes = (xl: string, yl: string) => (
    <>
      {linearTicks(0, 1, 4).map((tk) => (
        <g key={tk.v}>
          <line x1={m.l} x2={Wp - m.r} y1={y(tk.v)} y2={y(tk.v)} stroke="var(--viz-grid)" />
          <line y1={m.t} y2={Hp - m.b} x1={x(tk.v)} x2={x(tk.v)} stroke="var(--viz-grid)" />
          <text x={m.l - 5} y={y(tk.v) + 3.8} textAnchor="end" style={TXT}>
            {tk.label}
          </text>
          <text x={x(tk.v)} y={Hp - m.b + 14} textAnchor="middle" style={TXT}>
            {tk.label}
          </text>
        </g>
      ))}
      <text x={(m.l + Wp - m.r) / 2} y={Hp - 3} textAnchor="middle" style={{ ...TXT, fill: 'var(--ink-2)' }}>
        {xl}
      </text>
      <text x={10} y={(m.t + Hp - m.b) / 2} textAnchor="middle" transform={`rotate(-90 10 ${(m.t + Hp - m.b) / 2})`} style={{ ...TXT, fill: 'var(--ink-2)' }}>
        {yl}
      </text>
    </>
  );

  // waffle: 20 × 20 alertas
  const NW = 20;
  const cell = Math.floor((Math.min(Wp, Hp) - 20) / NW);
  const nReal = Math.round(prec * NW * NW);
  const wx = (Wp - cell * NW) / 2;

  const msg =
    pi > 0.05
      ? (en ? 'With high prevalence, most alerts are true: the detector appears excellent.' : 'Con una prevalencia alta, la mayoría de las alertas son reales: el detector parece excelente.')
      : prec < 0.1
        ? (en ? `ROC has not moved, but precision is ${pct(prec, 1)}: the analyst receives ${num(falsePerReal, falsePerReal < 10 ? 1 : 0)} false alarms per true alert. The fallacy is looking at sensitivity and specificity without prevalence.` : `La ROC no se ha movido, pero la precisión es ${pct(prec, 1)}: el analista recibe ${num(falsePerReal, falsePerReal < 10 ? 1 : 0)} falsas alarmas por cada alerta real. La falacia es mirar la sensibilidad y la especificidad sin la prevalencia.`)
        : (en ? `With $\\pi = ${num(pi * 100, pi < 0.001 ? 2 : 1)}\\,\\%$ precision is already ${pct(prec, 0)}. Keep lowering $\\pi$: ROC does not change, but PR does.` : `Con $\\pi = ${num(pi * 100, pi < 0.001 ? 2 : 1)}\\,\\%$ la precisión ya es ${pct(prec, 0)}. Sigue bajando $\\pi$: la ROC no cambia, la curva PR sí.`);

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setLp(INIT.lp);
        setTpr(INIT.tpr);
        setD(INIT.d);
      }}
      hint={en ? "Lower prevalence from 10% to 0.01% with a fixed detector and see which curve changes." : "Baja la prevalencia de 10 % a 0.01 % con el detector fijo y mira qué curva cambia."}
      controls={
        <>
          <Slider label={en ? "Prevalence $\\pi$ (logarithmic scale)" : "Prevalencia $\\pi$ (escala logarítmica)"} value={lp} min={-4} max={-1} step={0.05} onChange={setLp} format={(v) => (Math.pow(10, v) >= 0.001 ? `${num(Math.pow(10, v) * 100, Math.pow(10, v) >= 0.01 ? 1 : 2)} %` : `${num(Math.pow(10, v) * 100, 3)} %`)} color="var(--viz-8)" />
          <Slider label={en ? "Sensitivity (TPR) at operating point" : "Sensibilidad (TPR) del punto de trabajo"} value={tpr} min={0.5} max={0.999} step={0.001} onChange={setTpr} format={(v) => pct(v, 1)} color="var(--viz-2)" />
          <Slider label={en ? "Detector separation $d$" : "Separación del detector $d$"} value={d} min={1} max={6} step={0.05} onChange={setD} format={(v) => num(v, 2)} color="var(--viz-1)" />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button
              onClick={() => {
                setD(INIT.d);
                setTpr(0.99);
              }}
              title={en ? "99% sensitivity and 99% specificity" : "99 % de sensibilidad y 99 % de especificidad"}
            >
              Detector 99 % / 99 %
            </Button>
            <Button onClick={() => setLp(-4)}>{en ? "Prevalence 1 in 10,000" : "Prevalencia 1 de 10 000"}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Specificity (1 − FPR)" : "Especificidad (1 − FPR)"} value={pct(1 - fpr, 2)} />
          <Readout label={en ? "ROC-AUC (independent of $\\pi$)" : "ROC-AUC (no depende de $\\pi$)"} value={num(curves.auc, 4)} color="var(--viz-1)" />
          <Readout label={en ? "PR-AUC (average precision)" : "PR-AUC (precisión media)"} value={num(curves.ap, 4)} color="var(--viz-5)" emphasis />
          <Readout label={en ? "Precision at operating point" : "Precisión en el punto de trabajo"} value={pct(prec, prec < 0.1 ? 2 : 1)} emphasis color="var(--viz-8)" />
          <Readout label={en ? "Per 100,000 events: alerts · true" : "Por cada 100 000 eventos: alertas · reales"} value={`${num(alerts, alerts < 100 ? 1 : 0)} · ${num(real, real < 100 ? 1 : 0)}`} />
          <Readout label={en ? "False alarms per true alert" : "Falsas alarmas por cada alerta real"} value={num(falsePerReal, falsePerReal < 10 ? 2 : 0)} emphasis color="var(--viz-8)" />
          <Callout tone={prec < 0.1 ? 'warn' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap, alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "ROC curve (independent of prevalence)" : "Curva ROC (no depende de la prevalencia)"} />
          </div>
          <svg viewBox={`0 0 ${Wp} ${Hp}`} width={Wp} height={Hp} role="img" aria-label={en ? "ROC curve of binormal detector" : "Curva ROC del detector binormal"} style={{ display: 'block', maxWidth: '100%' }}>
            {axes('tasa de falsos positivos', 'sensibilidad')}
            <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} stroke="var(--ink-3)" strokeDasharray="4 3" />
            <path d={path(curves.roc)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} />
            <circle cx={x(fpr)} cy={y(tpr)} r={5.5} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1.5} />
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "PR curve (depends on prevalence)" : "Curva PR (depende de la prevalencia)"} />
          </div>
          <svg viewBox={`0 0 ${Wp} ${Hp}`} width={Wp} height={Hp} role="img" aria-label={en ? "Precision–recall curve" : "Curva de precisión y sensibilidad"} style={{ display: 'block', maxWidth: '100%' }}>
            {axes('sensibilidad (recall)', 'precisión')}
            <line x1={x(0)} x2={x(1)} y1={y(pi)} y2={y(pi)} stroke="var(--ink-3)" strokeDasharray="4 3" />
            <path d={path(curves.pr)} fill="none" stroke="var(--viz-5)" strokeWidth={2.4} />
            <circle cx={x(tpr)} cy={y(prec)} r={5.5} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1.5} />
            <SvgText x={Wp - m.r - 2} y={y(pi) - 5} anchor="end" color="var(--ink-2)" size={10}>
              azar: precisión = π
            </SvgText>
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `400 alerts: ${nReal} true (red) and ${NW * NW - nReal} false` : `400 alertas: ${nReal} reales (rojo) y ${NW * NW - nReal} falsas`} />
          </div>
          <svg viewBox={`0 0 ${Wp} ${Hp}`} width={Wp} height={Hp} role="img" aria-label={en ? "Grid of true and false alerts" : "Rejilla de alertas reales y falsas"} style={{ display: 'block', maxWidth: '100%' }}>
            {Array.from({ length: NW * NW }, (_, i) => {
              const r = Math.floor(i / NW);
              const c = i % NW;
              const real_ = i < nReal;
              return <rect key={i} x={Math.round((wx + c * cell) * 100) / 100} y={10 + r * cell} width={cell - 2} height={cell - 2} rx={2} fill={real_ ? 'var(--viz-8)' : 'var(--ink-3)'} fillOpacity={real_ ? 1 : 0.28} />;
            })}
          </svg>
        </div>
      </div>
      <Legend
        items={[
          { label: 'ROC', color: 'var(--viz-1)', kind: 'line' },
          { label: 'PR', color: 'var(--viz-5)', kind: 'line' },
          { label: (en ? 'operating point' : 'punto de trabajo'), color: 'var(--viz-2)', kind: 'dot' },
          { label: (en ? 'true alert' : 'alerta real'), color: 'var(--viz-8)', kind: 'dot' },
          { label: (en ? 'false alarm' : 'falsa alarma'), color: 'var(--ink-3)', kind: 'dot' },
        ]}
      />
    </Widget>
  );
}
