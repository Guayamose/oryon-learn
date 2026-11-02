import { useEffect, useMemo, useState } from 'react';
import { Widget, Plot, FunctionGraph, Segment, PointMark, Select, Segmented, Slider, LiveTex, LineChart, Callout, RichText, useNarrow, num } from '@/widgets/kit';
import { LADDER, LADDER_N, evalRule, ruleWithEvals, type LadderKey, type MethodKey } from './lib';

/*
  Interactivo 1 de m09-l11: la escalera del error.
  Pregunta: ¿cuántas evaluaciones necesita cada regla y de qué depende?
  Error relativo frente a evaluaciones (log-log) de trapecio, Simpson, Gauss-Legendre y Clenshaw-Curtis sobre
  cinco integrandos. Las pendientes son los órdenes; en el periódico el trapecio se desploma y gana a todos.
  Todos los valores se calculan en vivo con las reglas de lib.ts (las mismas que las celdas de la lección).
*/

const METHODS: { key: MethodKey; label: string; color: string }[] = [
  { key: 'trap', label: 'Trapecio', color: 'var(--viz-2)' },
  { key: 'simp', label: 'Simpson', color: 'var(--viz-3)' },
  { key: 'gauss', label: 'Gauss-Legendre', color: 'var(--viz-1)' },
  { key: 'cc', label: 'Clenshaw-Curtis', color: 'var(--viz-5)' },
];
const FLOOR = 1e-16;

export default function QuadratureErrorLadder() {
  const narrow = useNarrow();
  const [key, setKey] = useState<LadderKey>('smooth');
  const [show, setShow] = useState<MethodKey>('gauss');
  const [iN, setIN] = useState(LADDER_N.indexOf(9));
  const p = LADDER[key];
  const N = LADDER_N[iN];
  // Los errores cercanos al redondeo difieren en el último bit entre el servidor y el navegador (exp, cos, sumas);
  // la gráfica log-log y la tabla se pintan solo tras montar para no provocar avisos de hidratación.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  const data = useMemo(() => {
    const rel = (v: number) => Math.max(FLOOR, Math.abs(v - p.exact) / Math.abs(p.exact));
    return METHODS.map((m) => {
      const seen = new Set<number>();
      const pts: [number, number][] = [];
      for (const n of LADDER_N) {
        const r = evalRule(m.key, n, p.f, p.a, p.b);
        if (seen.has(r.evals)) continue;
        seen.add(r.evals);
        pts.push([r.evals, rel(r.value)]);
      }
      return { ...m, pts, rel };
    });
  }, [p]);

  const stats = data.map((m) => {
    const now = evalRule(m.key, N, p.f, p.a, p.b);
    const dbl = evalRule(m.key, 2 * now.evals - 1, p.f, p.a, p.b);
    const e1 = m.rel(now.value);
    const e2 = m.rel(dbl.value);
    // orden aparente p con e ∝ n^(−p): n = subintervalos (trapecio, Simpson, C-C) o nodos (Gauss)
    const nOf = (ev: number) => (m.key === 'gauss' ? ev : Math.max(1, ev - 1));
    const order = e1 > 1e-14 && e2 > 1e-14 ? Math.log(e1 / e2) / Math.log(nOf(dbl.evals) / nOf(now.evals)) : null;
    const hit = m.pts.find(([, e]) => e <= 1e-10);
    return { ...m, evals: now.evals, err: e1, order, to10: hit ? hit[0] : null };
  });

  const nodes = ruleWithEvals(show, N).nodes(p.a, p.b);
  const col = METHODS.find((m) => m.key === show)!.color;

  // dominio vertical de la gráfica de f
  const [ylo, yhi] = useMemo(() => {
    let hi = 0;
    for (let i = 0; i <= 300; i++) hi = Math.max(hi, p.f(p.a + ((p.b - p.a) * i) / 300));
    return [-0.08 * hi, 1.12 * hi];
  }, [p]);

  return (
    <Widget
      onReset={() => {
        setKey('smooth');
        setShow('gauss');
        setIN(LADDER_N.indexOf(9));
      }}
      hint="Cambia de integrando y compara pendientes: −2 es el trapecio, −4 Simpson; las curvas que se doblan hacia abajo convergen más deprisa que cualquier potencia."
      controls={
        <>
          <Select label="Integrando" value={key} options={(Object.keys(LADDER) as LadderKey[]).map((k) => ({ value: k, label: LADDER[k].label }))} onChange={setKey} />
          <LiveTex tex={p.tex} />
          <Segmented label="Nodos que se dibujan" value={show} options={METHODS.map((m) => ({ value: m.key, label: m.key === 'gauss' ? 'Gauss' : m.key === 'cc' ? 'C-C' : m.key === 'trap' ? 'Trap.' : 'Simp.' }))} onChange={setShow} />
          <Slider label="Evaluaciones de f (aprox.)" value={iN} min={0} max={LADDER_N.length - 1} step={1} onChange={(v) => setIN(Math.round(v))} format={(v) => String(LADDER_N[Math.round(v)])} />
        </>
      }
      readouts={
        <>
          <Callout tone="info">
            <RichText text={p.note} />
          </Callout>
        </>
      }
    >
      <Plot x={[p.a === 0 ? -0.05 * p.b : p.a, p.b]} y={[ylo, yhi]} equal={false} height={narrow ? 150 : 170} grid ticks={!narrow} ariaLabel="Integrando con los nodos de la regla elegida">
        <Segment from={[p.a, 0]} to={[p.b, 0]} color="var(--viz-axis)" width={1.25} />
        {nodes.x.map((x, i) => (
          <Segment key={`s${i}`} from={[x, 0]} to={[x, p.f(x)]} color={col} width={1.25} opacity={0.55} />
        ))}
        <FunctionGraph f={p.f} color="var(--ink-2)" width={2} samples={600} />
        {nodes.x.length <= 120 && nodes.x.map((x, i) => <PointMark key={`p${i}`} at={[x, p.f(x)]} color={col} r={nodes.x.length > 40 ? 2.2 : 3.4} />)}
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <LineChart
          height={narrow ? 250 : 290}
          marker={stats.find((s) => s.key === show)!.evals}
          series={data.map((m) => ({ name: m.label, points: ready ? m.pts : [], color: m.color }))}
          x={{ label: 'evaluaciones de f', log: true, domain: [2, 1100] }}
          y={{ label: 'error relativo', log: true, domain: [FLOOR, 10] }}
        />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.6fr) repeat(3, minmax(0, 1fr))', gap: '0.2rem 0.75rem', marginTop: '0.6rem', font: '500 0.78rem var(--font-sans)', color: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' }}>
        <span />
        <span title="error relativo con el presupuesto actual">error ahora</span>
        <span title="orden aparente al duplicar las evaluaciones">orden aparente</span>
        <span title="evaluaciones para error relativo 1e-10">evals. hasta 10⁻¹⁰</span>
        {stats.map((s) => (
          <Row key={s.key} s={s} ready={ready} />
        ))}
      </div>
    </Widget>
  );
}

function Row({ s, ready }: { s: { label: string; color: string; err: number; order: number | null; to10: number | null }; ready: boolean }) {
  return (
    <>
      <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', minWidth: 0, color: 'var(--ink)' }}>
        <span style={{ width: 10, height: 10, borderRadius: 5, background: s.color, flex: '0 0 auto' }} />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.label}</span>
      </span>
      <span>{!ready ? '·' : s.err <= FLOOR ? '< 1e−16' : s.err.toExponential(1).replace('-', '−')}</span>
      <span>{!ready || s.order === null ? '·' : num(s.order, 1)}</span>
      <span>{!ready ? '·' : s.to10 === null ? '> 1025' : String(s.to10)}</span>
    </>
  );
}
