import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Draggable, Segment, Label, Select, Segmented, Button, LiveTex, Readout, Callout, RichText, useNarrow } from '@/widgets/kit';
import LogLog, { LLLegend, sci } from './LogLog';
import { analyzeStencil, stencilApprox, toFrac, STENCIL_DERIVS, U64 } from './lib';
import { useMounted } from './useMounted';

/*
  Interactivo 3 de m09-l13: constructor de fórmulas de diferencias.
  Pregunta: ¿qué fórmula sale de unos nodos cualesquiera y cuánto vale?
  El lector arrastra los nodos s_j (en unidades de h, rejilla de 1/4) y elige la derivada m. Los pesos se calculan
  con el algoritmo de Fornberg (lib.ts), el orden y la constante del error con la tabla de Taylor (los momentos
  Σ w_j s_j^k / k!), y la fórmula se prueba en float64 sobre g(x) = e^{sin x} en x0 = 0.6, cuyas derivadas exactas
  salen de la fórmula integral de Cauchy. El modelo de error es |C| |g^(k)| h^p + Σ|w_j| u |g| / h^m.
*/

type PresetKey = 'cen3' | 'fwd' | 'one3' | 'c4' | 'irr' | 'sec' | 'third';
const PRESETS: Record<PresetKey, { label: string; s: number[]; m: number }> = {
  cen3: { label: 'Tres nodos simétricos, f′', s: [-1, 0, 1], m: 1 },
  fwd: { label: 'Progresiva, f′', s: [0, 1], m: 1 },
  one3: { label: 'Unilateral de 3 nodos, f′', s: [0, 1, 2], m: 1 },
  c4: { label: 'Centrada de 4 nodos, f′', s: [-2, -1, 1, 2], m: 1 },
  irr: { label: 'Nodos irregulares, f′', s: [-1, 0, 0.5, 2], m: 1 },
  sec: { label: 'Segunda derivada, 3 nodos', s: [-1, 0, 1], m: 2 },
  third: { label: 'Tercera derivada, 4 nodos', s: [-2, -1, 1, 2], m: 3 },
};
const SMAX = 4;
const MAXN = 7;
const PRIME = ['', '′', '″', '‴'];

function texNum(v: number) {
  if (Math.abs(v) < 1e-12) return '0';
  const f = toFrac(v, 5000);
  if (f && f[1] !== 1) return `${f[0] < 0 ? '-' : ''}\\tfrac{${Math.abs(f[0])}}{${f[1]}}`;
  if (f) return String(f[0]);
  return v.toPrecision(4);
}
function plainNum(v: number) {
  if (Math.abs(v) < 1e-12) return '0';
  const f = toFrac(v, 5000);
  const s = f ? (f[1] === 1 ? String(f[0]) : `${f[0]}/${f[1]}`) : v.toPrecision(3);
  return s.replace('-', '−');
}
const sNode = (s: number) => (s === 0 ? 'x' : `x${s > 0 ? '+' : '-'}${Math.abs(s) === 1 ? '' : texNum(Math.abs(s))}h`);

export default function StencilBuilder({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const [preset, setPreset] = useState<PresetKey>('cen3');
  const [s, setS] = useState<number[]>(PRESETS.cen3.s);
  const [m, setM] = useState(PRESETS.cen3.m);
  const [sel, setSel] = useState<number | null>(null);

  const mounted = useMounted();
  const info = useMemo(() => analyzeStencil(s, m), [s, m]);
  const order = s.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);

  const curve = useMemo(() => {
    if (!info) return null;
    const exact = STENCIL_DERIVS[m];
    const pts: [number, number][] = [];
    let best: [number, number] = [NaN, Infinity];
    // el error medido a pasos pequeños es ruido de redondeo y depende del último bit de Math.exp y Math.sin, que
    // cambia entre el motor del servidor y el del navegador: se calcula solo en el cliente
    for (let k = -80; mounted && k <= 0; k++) {
      const h = 10 ** (k / 10);
      const e = Math.abs(stencilApprox(s, info.weights, m, h) - exact) / Math.abs(exact);
      pts.push([h, Math.max(e, 1e-17)]);
      if (e < best[1]) best = [h, e];
    }
    // modelo: |C| |g^(k)| h^p + Σ|w| u |g| / h^m, en relativo
    const p = info.order;
    const gk = Number.isFinite(info.leadDeriv) ? Math.abs(STENCIL_DERIVS[info.leadDeriv]) : NaN;
    const A = Math.abs(info.constant) * gk;
    const B = info.amp * U64 * Math.abs(STENCIL_DERIVS[0]);
    const hStar = Number.isFinite(p) && A > 0 ? ((m * B) / (p * A)) ** (1 / (p + m)) : NaN;
    const model: [number, number][] = [];
    if (Number.isFinite(hStar))
      for (let k = -80; k <= 0; k += 2) {
        const h = 10 ** (k / 10);
        model.push([h, (A * h ** p + B / h ** m) / Math.abs(exact)]);
      }
    const eStar = Number.isFinite(hStar) ? (A * hStar ** p + B / hStar ** m) / Math.abs(exact) : NaN;
    return { pts, best, model, hStar, eStar };
  }, [info, s, m, mounted]);

  const choose = (k: PresetKey) => {
    setPreset(k);
    setS(PRESETS[k].s);
    setM(PRESETS[k].m);
    setSel(null);
  };
  const addNode = () => {
    if (s.length >= MAXN) return;
    const cands = [1, -1, 2, -2, 3, -3, 4, -4, 0, 0.5, -0.5, 1.5, -1.5];
    const free = cands.find((c) => !s.some((v) => Math.abs(v - c) < 1e-9));
    if (free !== undefined) {
      setS([...s, free]);
      setSel(s.length);
    }
  };
  const removeNode = () => {
    if (s.length <= 1) return;
    const i = sel ?? s.length - 1;
    setS(s.filter((_, j) => j !== i));
    setSel(null);
  };

  const maxW = info ? Math.max(...info.weights.map((w) => Math.abs(w)), 1e-12) : 1;
  const formula = info
    ? `f^{(${m})}(x) \\approx \\frac{1}{h${m > 1 ? `^${m}` : ''}}\\Big[${order
        .map(([v, i], j) => {
          const w = info.weights[i];
          const t = texNum(w);
          const sign = j === 0 ? (t.startsWith('-') ? '-' : '') : t.startsWith('-') ? ' - ' : ' + ';
          return `${sign}${t.replace(/^-/, '')}\\,f(${sNode(v)})`;
        })
        .join('')}\\Big]`
    : '';
  const errTex =
    info && Number.isFinite(info.order)
      ? `\\text{error} \\approx ${texNum(info.constant)}\\,h^{${info.order}}\\,f^{(${info.leadDeriv})}(x)`
      : info
        ? (locale === 'en' ? '\\text{exact for all tested polynomials}' : '\\text{exacta para todos los polinomios probados}')
        : '';

  return (
    <Widget locale={locale}
      onReset={() => choose('cen3')}
      hint={tr("Arrastra los nodos sobre la recta (en unidades de $h$). Los pesos, el orden y el error se recalculan mientras los mueves.", "Drag the nodes along the line (in units of $h$). Weights, order and error update as you move them.")}
      controls={
        <>
          <Select label={tr("Plantilla de partida", "Starting stencil")} value={preset} options={(Object.keys(PRESETS) as PresetKey[]).map((k) => ({ value: k, label: locale === 'en' ? ({ cen3: 'Three symmetric nodes, f′', fwd: 'Forward, f′', one3: 'One-sided, 3 nodes, f′', c4: 'Centered, 4 nodes, f′', irr: 'Irregular nodes, f′', sec: 'Second derivative, 3 nodes', third: 'Third derivative, 4 nodes' })[k] : PRESETS[k].label }))} onChange={choose} />
          <Segmented
            label={tr("Derivada", "Derivative")}
            value={String(m) as '1' | '2' | '3'}
            options={[
              { value: '1', label: "$f'$" },
              { value: '2', label: "$f''$" },
              { value: '3', label: "$f'''$" },
            ]}
            onChange={(v) => setM(Number(v))}
          />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={addNode} disabled={s.length >= MAXN}>
              {tr("Añadir nodo", "Add node")}
            </Button>
            <Button onClick={removeNode} disabled={s.length <= 1}>
              {sel !== null ? tr("Quitar el elegido", "Remove selected") : tr("Quitar el último", "Remove last")}
            </Button>
          </div>
        </>
      }
      readouts={
        info ? (
          <>
            <Readout label={tr("Nodos", "Nodes")} value={String(s.length)} />
            <Readout label={tr("Orden de precisión $p$", "Accuracy order $p$")} value={Number.isFinite(info.order) ? String(info.order) : tr("exacta", "exact")} emphasis />
            <Readout label={tr("Constante del error $C$", "Error constant $C$")} value={plainNum(info.constant)} />
            <Readout label={tr("Amplificación del redondeo $\\sum_j \\abs{w_j}$", "Rounding amplification $\\sum_j \\abs{w_j}$")} value={plainNum(info.amp)} />
            {curve && Number.isFinite(curve.hStar) && <Readout label={tr("Paso óptimo (modelo)", "Optimal step (model)")} value={sci(curve.hStar)} />}
            {curve && Number.isFinite(curve.hStar) && <Readout label={tr("Error mínimo (modelo)", "Minimum error (model)")} value={sci(curve.eStar)} />}
            {curve && <Readout label={tr("Mejor h medido", "Best measured h")} value={mounted ? sci(curve.best[0]) : '…'} />}
            {curve && <Readout label={tr("Mejor error medido", "Best measured error")} value={mounted ? sci(curve.best[1]) : '…'} />}
          </>
        ) : (
          <Callout tone="warn">
            <RichText text={locale === 'en' ? `With ${s.length} node${s.length === 1 ? '' : 's'} one cannot approximate $f^{(${m})}$: at least ${m + 1} distinct nodes are needed.` : `Con ${s.length} nodo${s.length === 1 ? '' : 's'} no se puede aproximar $f^{(${m})}$: hacen falta al menos ${m + 1} nodos distintos.`} />
          </Callout>
        )
      }
    >
      <Plot x={[-SMAX - 0.6, SMAX + 0.6]} y={[-1.55, 1.45]} equal={false} height={narrow ? 150 : 170} grid={false} axes={false} ticks={false} ariaLabel={tr("Nodos de la plantilla sobre la recta y sus pesos", "Stencil nodes on the line and their weights")}>
        <Segment from={[-SMAX - 0.3, 0]} to={[SMAX + 0.3, 0]} color="var(--viz-axis)" width={1.25} />
        {[-4, -3, -2, -1, 0, 1, 2, 3, 4].map((k) => (
          <g key={k}>
            <Segment from={[k, -0.07]} to={[k, 0.07]} color="var(--viz-axis)" width={1} />
            <Label at={[k, 0]} offset={[-6, 26]} text={k === 0 ? 'x' : String(k)} color="var(--ink-3)" size={11} />
          </g>
        ))}
        {info &&
          s.map((v, i) => {
            const w = info.weights[i];
            const y = (w / maxW) * 1.05;
            return (
              <g key={`w${i}`}>
                <Segment from={[v, 0]} to={[v, y]} color={w >= 0 ? 'var(--viz-1)' : 'var(--viz-8)'} width={narrow ? 5 : 7} opacity={0.8} />
                <Label at={[v, y]} offset={[-12, y >= 0 ? -22 : 6]} text={plainNum(w)} color={w >= 0 ? 'var(--viz-1)' : 'var(--viz-8)'} size={11} />
              </g>
            );
          })}
        {s.map((v, i) => (
          <Draggable
            key={`d${i}`}
            value={[v, 0]}
            r={narrow ? 6 : 7}
            color={sel === i ? 'var(--accent)' : 'var(--ink-2)'}
            name={`${tr('nodo', 'node')} ${i + 1}`}
            onDragStart={() => setSel(i)}
            constrain={(p) => [Math.max(-SMAX, Math.min(SMAX, Math.round(p[0] * 4) / 4)), 0]}
            onChange={(p) => {
              if (s.some((u, j) => j !== i && Math.abs(u - p[0]) < 1e-9)) return;
              const next = [...s];
              next[i] = p[0];
              setS(next);
            }}
          />
        ))}
      </Plot>
      {info && (
        <div style={{ overflowX: 'auto', minWidth: 0 }}>
          <LiveTex tex={formula} />
          <LiveTex tex={errTex} />
        </div>
      )}
      {curve && (
        <>
          <LLLegend
            items={[
              { label: `${tr('error medido de', 'measured error of')} f${PRIME[m]}(0.6), f = e^(sin x)`, color: 'var(--viz-5)' },
              { label: tr("modelo truncamiento + redondeo", "truncation + rounding model"), color: 'var(--ink-3)', kind: 'dash' },
            ]}
          />
          <LogLog
            x={{ domain: [1e-8, 1], label: tr("paso h", "step h") }}
            y={{ domain: [1e-17, 10], label: tr("error relativo", "relative error") }}
            series={[
              { name: tr("modelo", "model"), points: curve.model, color: 'var(--ink-3)', kind: 'dash', width: 1.5 },
              { name: tr("medido", "measured"), points: curve.pts, color: 'var(--viz-5)', width: 2 },
            ]}
            marks={Number.isFinite(curve.best[1]) ? [{ at: curve.best, color: 'var(--viz-5)', hollow: true }] : []}
            height={narrow ? 200 : 230}
            xStep={narrow ? 2 : 1}
            ariaLabel={tr("Error relativo de la fórmula construida frente al paso h", "Relative error of the constructed formula versus step h")}
          />
        </>
      )}
    </Widget>
  );
}
