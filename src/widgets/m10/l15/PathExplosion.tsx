import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, Button, LineChart, Legend, useNarrow, useWidth, VIZ, r2, fmtCount } from '@/widgets/kit';
import { simulate, expectedDfs, expectedBfs, mergedFormula, type Strategy, type Variant } from './lib';

/*
  Interactivo 3 de m10-l15: la explosión de caminos.
  Pregunta: ¿cuánto cuesta llegar a un fallo profundo y qué lo abarata?
  Modelo explícito (lib.ts): un bucle de n iteraciones con b ramas por iteración; la rama b − 1 es la de «progreso» y el
  fallo exige tomarla en todas las iteraciones, así que solo 1 de los b^n caminos lo alcanza. Las estrategias se simulan
  de verdad sobre el árbol de ejecución (orden de los hijos aleatorio con semilla); las curvas de profundidad y anchura
  son las esperanzas exactas de ese modelo (comprobadas contra la simulación). La fórmula fusionada se construye como
  DAG con hash-consing en mergedFormula y se mide su tamaño como DAG y como árbol.
*/

const CAP = 100000;
const N_MAX = 30;

const STRAT_LABEL: Record<Strategy, string> = { dfs: 'Profundidad', bfs: 'Anchura', cov: 'Cobertura nueva' };

export default function PathExplosion() {
  const narrow = useNarrow();
  const [n, setN] = useState(10);
  const [b, setB] = useState(3);
  const [strat, setStrat] = useState<Strategy>('cov');
  const [variant, setVariant] = useState<Variant>('loop');
  const [seed, setSeed] = useState(1);
  const [treeRef, treeW] = useWidth<HTMLDivElement>(420, 240);

  const sim = useMemo(() => simulate(b, n, strat, variant, seed, CAP), [b, n, strat, variant, seed]);
  const merged = useMemo(() => mergedFormula(b, n), [b, n]);
  const curves = useMemo(() => {
    const ns = Array.from({ length: N_MAX }, (_, i) => i + 1);
    const mf = ns.map((k) => mergedFormula(b, k));
    return [
      { name: `caminos, ${b}ⁿ`, points: ns.map((k) => [k, b ** k] as [number, number]), color: VIZ(8) },
      { name: 'profundidad (esperanza)', points: ns.map((k) => [k, expectedDfs(b, k)] as [number, number]), color: VIZ(1) },
      { name: 'anchura (esperanza)', points: ns.map((k) => [k, expectedBfs(b, k)] as [number, number]), color: VIZ(2), dashed: true },
      { name: 'fórmula fusionada, como árbol', points: ns.map((k, i) => [k, mf[i].tree] as [number, number]), color: VIZ(7) },
      { name: 'fórmula fusionada, como DAG', points: ns.map((k, i) => [k, mf[i].dag] as [number, number]), color: VIZ(3) },
    ];
  }, [b]);

  /* ---------- árbol: los primeros niveles ---------- */
  const leavesMax = narrow ? 32 : 64;
  let D = 1;
  while (D < n && b ** (D + 1) <= leavesMax) D++;
  const expandedAt = useMemo(() => {
    const m = new Map<string, number>();
    if (!sim) return m;
    sim.expanded.forEach((e, i) => {
      if (e.depth <= D && !m.has(`${e.depth}:${e.id}`)) m.set(`${e.depth}:${e.id}`, i);
    });
    return m;
  }, [sim, D]);
  const W = treeW;
  const rowH = narrow ? 30 : 36;
  const H = (D + 1) * rowH + 30;
  const px = (d: number, id: number) => r2(12 + ((id + 0.5) / b ** d) * (W - 24));
  const py = (d: number) => r2(12 + d * rowH);
  const total = sim ? sim.iters : null;
  const isBugPath = (d: number, id: number) => id === b ** d - 1;
  const nodes: { d: number; id: number }[] = [];
  for (let d = 0; d <= D; d++) for (let id = 0; id < b ** d; id++) nodes.push({ d, id });
  const order = (d: number, id: number) => expandedAt.get(`${d}:${id}`);
  const shade = (k: number | undefined) => {
    if (k === undefined || total === null) return 'var(--viz-surface)';
    const f = Math.min(1, k / Math.max(1, total));
    return `color-mix(in srgb, ${VIZ(1)} ${Math.round(85 - 55 * f)}%, var(--viz-surface))`;
  };

  const reset = () => {
    setN(10);
    setB(3);
    setStrat('cov');
    setVariant('loop');
    setSeed(1);
  };

  const exp = strat === 'dfs' ? expectedDfs(b, n) : strat === 'bfs' ? expectedBfs(b, n) : null;
  const statesNoMerge = (b ** (n + 1) - 1) / (b - 1);
  const fmtBig = (x: number) => (x < 1e6 ? fmtCount(Math.round(x)) : x.toExponential(2).replace('e+', ' · 10^'));

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint="Sube n y mira la escala: cada iteración multiplica por b. Después cambia a «máquina de etapas» con «Cobertura nueva»."
      controls={
        <>
          <div style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '4px 16px' }}>
            <Slider label="iteraciones del bucle, n" value={n} min={2} max={N_MAX} step={1} onChange={(v) => setN(Math.round(v))} format={(v) => String(Math.round(v))} />
            <Slider label="ramas por iteración, b" value={b} min={2} max={4} step={1} onChange={(v) => setB(Math.round(v))} format={(v) => String(Math.round(v))} />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: '6px 14px', alignItems: 'end' }}>
            <Segmented label="Estrategia" value={strat} options={(['dfs', 'bfs', 'cov'] as Strategy[]).map((s) => ({ value: s, label: STRAT_LABEL[s] }))} onChange={setStrat} />
            <Segmented
              label="Programa"
              value={variant}
              options={[
                { value: 'loop', label: 'Bucle uniforme' },
                { value: 'fsm', label: 'Máquina de etapas' },
              ]}
              onChange={setVariant}
            />
            <Button onClick={() => setSeed((s) => s + 1)}>Otra semilla</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="Caminos" value={`${b}^${n} = ${fmtBig(b ** n)}`} emphasis color={VIZ(8)} />
          <Readout label={`${STRAT_LABEL[strat]}: iteraciones hasta el fallo`} value={total === null ? `> ${fmtCount(CAP)} (sin llegar)` : fmtCount(total)} color={VIZ(1)} />
          {exp !== null && <Readout label="Esperanza en este modelo" value={fmtBig(exp)} />}
          <Readout label="Estados sin fusión · con fusión" value={`${fmtBig(statesNoMerge)} · ${n + 1}`} />
          <Readout label="Fórmula fusionada: DAG · árbol" value={`${fmtCount(merged.dag)} · ${fmtBig(merged.tree)} nodos`} color={VIZ(3)} />
        </>
      }
    >
      <div style={{ display: 'grid', gap: 12, minWidth: 0 }}>
        <div ref={treeRef} style={{ minWidth: 0 }}>
          <div style={{ font: '600 12.5px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>
            Árbol de ejecución, primeros {D} de {n} niveles: en azul, las iteraciones ejecutadas (más oscuro, antes)
          </div>
          <svg width={W} height={H} role="img" aria-label="Árbol de ejecución con los estados explorados" style={{ display: 'block' }}>
            {nodes
              .filter((u) => u.d > 0)
              .map(({ d, id }) => {
                const p = Math.floor(id / b);
                const bug = isBugPath(d, id);
                return <line key={`e${d}-${id}`} x1={px(d - 1, p)} y1={py(d - 1)} x2={px(d, id)} y2={py(d)} stroke={bug ? VIZ(8) : 'var(--viz-grid)'} strokeWidth={bug ? 2.2 : 1} />;
              })}
            {nodes.map(({ d, id }) => {
              const k = order(d, id);
              const r = Math.max(2.5, Math.min(7, (W - 24) / b ** d / 3));
              return <circle key={`n${d}-${id}`} cx={px(d, id)} cy={py(d)} r={r2(r)} fill={shade(k)} stroke={isBugPath(d, id) ? VIZ(8) : k !== undefined ? VIZ(1) : 'var(--ink-3)'} strokeWidth={1.2} />;
            })}
            {D < n && (
              <text x={r2(W / 2)} y={r2(py(D) + 26)} textAnchor="middle" style={{ font: '11px var(--font-sans)', fill: 'var(--ink-3)' }}>
                {narrow ? `… ${n - D} niveles más; el fallo, a la derecha` : `… ${n - D} niveles más; el fallo está en la hoja más a la derecha del nivel ${n}`}
              </text>
            )}
          </svg>
          <Legend
            items={[
              { label: 'iteración ejecutada', color: VIZ(1), kind: 'dot' },
              { label: 'camino de progreso (lleva al fallo)', color: VIZ(8), kind: 'line' },
            ]}
          />
        </div>
        <Callout tone={total === null ? 'warn' : variant === 'fsm' && strat === 'cov' ? 'good' : 'info'}>
          {total === null
            ? `${STRAT_LABEL[strat]} no alcanza el fallo en ${fmtCount(CAP)} iteraciones: el árbol tiene ${fmtBig(statesNoMerge)} estados.`
            : variant === 'loop' && strat === 'cov'
              ? 'En el bucle uniforme todas las iteraciones ejecutan las mismas líneas: tras la primera no hay cobertura nueva y la heurística degenera en profundidad.'
              : variant === 'fsm' && strat === 'cov'
                ? `Cada etapa tiene código propio: la rama de progreso siempre cubre líneas nuevas y la heurística la sigue. ${fmtCount(total)} iteraciones, lineal en n.`
                : `${STRAT_LABEL[strat]} ha ejecutado ${fmtCount(total)} iteraciones de ${fmtBig(statesNoMerge - b ** n)} posibles.`}
        </Callout>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 12.5px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>Coste frente a n con b = {b} (escala logarítmica; la línea vertical es tu n)</div>
          <LineChart series={curves} x={{ label: 'iteraciones del bucle, n', domain: [1, N_MAX] }} y={{ label: 'tamaño', log: true }} height={narrow ? 230 : 270} marker={n} />
        </div>
      </div>
    </Widget>
  );
}
