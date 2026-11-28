import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Callout, RichText, Legend, Player, useStepper, useWidth, useNarrow, r2, num, VIZ } from '@/widgets/kit';
import { TREE, edgeCosts, gValues, idaTrace, optimalCost, treeLayout } from './lib';

/*
  Interactivo 1 de m10-l03: los umbrales de IDA*.
  Pregunta: ¿cuántas iteraciones hace IDA* y de qué depende?
  Modelo explícito: un árbol de 22 nodos con costes enteros y h admisible (lib.ts), C* = 9 por la rama derecha y una
  meta subóptima G′ (coste 10) más a la izquierda. En modo «reales» cada arista se encarece 0.02 + 0.22·frac(i·φ):
  h sigue siendo admisible y los empates de f desaparecen. Cada paso del reproductor es una iteración: los nodos con
  f ≤ umbral se expanden, los generados con f > umbral se podan y el menor f podado fija el siguiente umbral.
  Con el salto δ, el siguiente umbral es max(menor f podado, umbral + δ): menos iteraciones, coste ≤ C* + δ.
*/

const LAYOUT = treeLayout();

/** A* sobre el mismo árbol (sin duplicados): nodos generados hasta extraer la primera meta */
function astarGenerated(g: number[]): number {
  const open = [0];
  let generated = 1;
  while (open.length) {
    open.sort((a, b) => g[a] + TREE[a].h - (g[b] + TREE[b].h) || g[b] - g[a]);
    const n = open.shift()!;
    if (TREE[n].goal) return generated;
    for (const c of TREE[n].children) {
      open.push(c);
      generated++;
    }
  }
  return generated;
}

export default function IdaThresholds({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<'int' | 'real'>('int');
  const [delta, setDelta] = useState(0);
  const [ref, width] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();
  const real = mode === 'real';

  const costs = useMemo(() => edgeCosts(real), [real]);
  const g = useMemo(() => gValues(costs), [costs]);
  const f = useMemo(() => TREE.map((n) => g[n.id] + n.h), [g]);
  const iters = useMemo(() => idaTrace(g, delta), [g, delta]);
  const cStar = optimalCost(g);
  const aStar = useMemo(() => astarGenerated(g), [g]);
  const stepper = useStepper(iters.length, { interval: 1100 });
  const k = Math.min(stepper.step, iters.length - 1);
  const it = iters[k];
  const last = iters[iters.length - 1];
  const genPer = iters.map((x) => x.expanded.length + x.pruned.length);
  const cumGen = genPer.slice(0, k + 1).reduce((a, b) => a + b, 0);
  const totalGen = genPer.reduce((a, b) => a + b, 0);
  const distinct = new Set(f.filter((v) => v <= cStar + 1e-9).map((v) => v.toFixed(6))).size;
  const nextT = Number.isFinite(it.nextMin) ? Math.max(it.nextMin, it.t + delta) : NaN;
  const fmt = (v: number) => (real ? num(v, 2) : String(Math.round(v)));

  const expanded = new Set(it.expanded);
  const pruned = new Set(it.pruned);
  const argNext = it.pruned.find((id) => Math.abs(f[id] - it.nextMin) < 1e-9);

  // geometría del árbol
  const W = width;
  const R = narrow ? 13 : 15;
  const padX = R + 6;
  const rowH = narrow ? 54 : 62;
  const top = R + 6;
  const treeH = top + LAYOUT.depth * rowH + R + 22;
  const X = (id: number) => r2(padX + LAYOUT.x[id] * (W - 2 * padX));
  const Y = (id: number) => r2(top + TREE[id].depth * rowH);

  // barra de umbrales
  const fLo = 3.5;
  const fHi = Math.max(...f) + 0.3;
  const barTop = treeH + 8;
  const bx = (v: number) => r2(padX + ((v - fLo) / (fHi - fLo)) * (W - 2 * padX));
  const barH = 62;
  const H = barTop + barH;

  const stateColor = (id: number) => (expanded.has(id) ? VIZ(1) : pruned.has(id) ? VIZ(2) : 'var(--ink-3)');

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setMode('int');
        setDelta(0);
        stepper.reset();
      }}
      hint={en ? String.raw`Advance iteration by iteration. Then switch to real costs and compare the iteration count; finally increase $\delta$.` : String.raw`Avanza iteración a iteración. Después cambia a costes reales y compara el número de iteraciones; por último, sube $\delta$.`}
      controls={
        <>
          <Segmented
            label={en ? 'Edge costs' : 'Costes de las aristas'}
            value={mode}
            options={[
              { value: 'int', label: en ? 'integers' : 'enteros' },
              { value: 'real', label: en ? 'real numbers' : 'reales' },
            ]}
            onChange={(v) => {
              setMode(v);
              stepper.reset();
            }}
          />
          <Slider
            label={en ? String.raw`Minimum threshold jump $\delta$` : String.raw`Salto mínimo del umbral $\delta$`}
            value={delta}
            min={0}
            max={3}
            step={0.05}
            onChange={(v) => {
              setDelta(v);
              stepper.reset();
            }}
            format={(v) => num(v, 2)}
            color={VIZ(2)}
          />
          <Player locale={locale} stepper={stepper} label={(s) => `${en ? 'iteration' : 'iteración'} ${Math.min(s, iters.length - 1) + 1} ${en ? 'of' : 'de'} ${iters.length}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Threshold this iteration' : 'Umbral de esta iteración'} value={fmt(it.t)} color={VIZ(1)} emphasis />
          <Readout label={en ? 'Next threshold' : 'Siguiente umbral'} value={Number.isFinite(nextT) && it.found < 0 ? fmt(nextT) : (en ? '(end)' : '(fin)')} color={VIZ(2)} />
          <Readout label={en ? 'Nodes generated this iteration' : 'Nodos generados en esta iteración'} value={String(genPer[k])} />
          <Readout label={en ? 'Cumulative generated by IDA*' : 'Generados acumulados por IDA*'} value={`${cumGen} (total ${totalGen})`} />
          <Readout label={en ? 'Generated by A* in this tree' : 'Generados por A* en este árbol'} value={String(aStar)} />
          <Readout label={en ? String.raw`Distinct $f \le C^*$ values` : String.raw`Valores distintos de $f \le C^*$`} value={String(distinct)} />
          <Readout label={en ? 'Cost found / $C^*$' : 'Coste encontrado / $C^*$'} value={`${fmt(g[last.found])} / ${fmt(cStar)}`} emphasis={g[last.found] > cStar + 1e-9} />
          {g[last.found] > cStar + 1e-9 ? (
            <Callout tone="warn">
              <RichText text={en ? `With $\\delta = ${num(delta, 2)}$, the threshold jumps above $C^*$ and depth-first search finds G′ first: cost ${fmt(g[last.found])}, within bound $C^* + \\delta = ${fmt(cStar + delta)}$.` : `Con $\\delta = ${num(delta, 2)}$ el umbral salta por encima de $C^*$ y la búsqueda en profundidad encuentra antes G′: coste ${fmt(g[last.found])}, dentro de la cota $C^* + \\delta = ${fmt(cStar + delta)}$.`} />
            </Callout>
          ) : (
            <Callout tone={iters.length > 8 ? 'warn' : 'info'}>
              <RichText
                text={
                  en ? (iters.length > 8
                    ? `${iters.length} iterations: each adds very few nodes because almost no two $f$ values are equal. IDA* generates ${totalGen} nodes versus ${aStar} for A*.`
                    : `${iters.length} iterations reach $C^* = ${fmt(cStar)}$. IDA* generates ${totalGen} nodes versus ${aStar} for A*, storing only the current path. In a small tree repetition matters; with high branching, the final iteration dominates.`) : iters.length > 8
                    ? `${iters.length} iteraciones: cada una añade muy pocos nodos porque casi no hay dos valores de $f$ iguales. IDA∗ genera ${totalGen} nodos frente a ${aStar} de A∗.`
                    : `${iters.length} iteraciones para llegar a $C^* = ${fmt(cStar)}$. IDA∗ genera ${totalGen} nodos frente a ${aStar} de A∗, guardando solo el camino actual. En un árbol tan pequeño repetir pesa; con ramificación grande, la última iteración domina el total.`
                }
              />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={en ? 'Search tree with nodes expanded and pruned by IDA* in the current iteration' : 'Árbol de búsqueda con los nodos expandidos y podados por IDA* en la iteración actual'} style={{ display: 'block' }}>
          {/* aristas */}
          {TREE.filter((n) => n.parent >= 0).map((n) => {
            const on = expanded.has(n.parent) && (expanded.has(n.id) || pruned.has(n.id));
            const x1 = X(n.parent);
            const y1 = Y(n.parent);
            const x2 = X(n.id);
            const y2 = Y(n.id);
            return (
              <g key={`e${n.id}`}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={on ? 'var(--ink-2)' : 'var(--viz-axis)'} strokeWidth={on ? 1.6 : 1} opacity={on ? 0.9 : 0.5} />
                {!(narrow && real) && (
                  <text
                    x={r2((x1 + x2) / 2 + (x2 >= x1 ? 5 : -5))}
                    y={r2((y1 + y2) / 2 + 3)}
                    textAnchor={x2 >= x1 ? 'start' : 'end'}
                    fontSize={narrow ? 9.5 : 10.5}
                    fill="var(--viz-text)"
                    style={{ paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}
                  >
                    {real ? num(costs[n.id], 2) : String(costs[n.id])}
                  </text>
                )}
              </g>
            );
          })}
          {/* nodos */}
          {TREE.map((n) => {
            const ex = expanded.has(n.id);
            const pr = pruned.has(n.id);
            const isNext = n.id === argNext;
            const found = n.id === it.found;
            const x = X(n.id);
            const y = Y(n.id);
            return (
              <g key={n.id} opacity={ex || pr ? 1 : 0.32}>
                {n.goal && <circle cx={x} cy={y} r={R + 4} fill="none" stroke={found ? VIZ(5) : 'var(--ink-3)'} strokeWidth={found ? 3 : 1.2} />}
                <circle
                  cx={x}
                  cy={y}
                  r={R}
                  fill={ex ? VIZ(1) : 'var(--viz-surface)'}
                  stroke={stateColor(n.id)}
                  strokeWidth={isNext ? 3 : 1.6}
                  strokeDasharray={pr && !isNext ? '3 2' : undefined}
                >
                  <title>{`${n.name}: g = ${fmt(g[n.id])}, h = ${n.h}, f = ${fmt(f[n.id])}`}</title>
                </circle>
                <text x={x} y={r2(y + 3.6)} textAnchor="middle" fontSize={real ? (narrow ? 8.6 : 9.6) : 11.5} fontWeight={600} fill={ex ? 'var(--viz-surface)' : 'var(--viz-text)'} style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {fmt(f[n.id])}
                </text>
                {(n.goal || n.id === 0) && (
                  <text x={x} y={r2(n.id === 0 ? y + 3.6 : y + R + 15)} dx={n.id === 0 ? R + 6 : 0} textAnchor={n.id === 0 ? 'start' : 'middle'} fontSize={11} fontWeight={600} fill="var(--viz-text)">
                    {n.name}
                  </text>
                )}
              </g>
            );
          })}
          {/* barra de umbrales: todos los valores de f del árbol */}
          <line x1={bx(fLo)} y1={barTop + 26} x2={bx(fHi)} y2={barTop + 26} stroke="var(--viz-axis)" strokeWidth={1.2} />
          {Array.from({ length: Math.floor(fHi) - 3 }, (_, i) => 4 + i).map((v) => (
            <text key={`l${v}`} x={bx(v)} y={barTop + 44} textAnchor="middle" fontSize={10.5} fill="var(--viz-text)">
              {v}
            </text>
          ))}
          {TREE.map((n) => (
            <line key={`t${n.id}`} x1={bx(f[n.id])} y1={barTop + 18} x2={bx(f[n.id])} y2={barTop + 34} stroke={stateColor(n.id)} strokeWidth={expanded.has(n.id) || pruned.has(n.id) ? 2 : 1.2} opacity={expanded.has(n.id) || pruned.has(n.id) ? 1 : 0.45} />
          ))}
          <line x1={bx(it.t)} y1={barTop + 6} x2={bx(it.t)} y2={barTop + 38} stroke={VIZ(1)} strokeWidth={2.5} />
          <text x={bx(it.t)} y={barTop + 4} textAnchor={bx(it.t) > W - 70 ? 'end' : 'middle'} fontSize={10.5} fontWeight={600} fill="var(--viz-text)">
            {en ? 'threshold' : 'umbral'}
          </text>
          {Number.isFinite(nextT) && it.found < 0 && (
            <line x1={bx(nextT)} y1={barTop + 10} x2={bx(nextT)} y2={barTop + 38} stroke={VIZ(2)} strokeWidth={2} strokeDasharray="4 3" />
          )}
          <path d={`M${bx(cStar)},${barTop + 50} l-5,8 h10 z`} fill="var(--ink-2)" />
          <text x={bx(cStar) + 8} y={barTop + 59} fontSize={10.5} fill="var(--viz-text)">
            C*
          </text>
        </svg>
        {/* nodos generados por iteración */}
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 46, marginTop: 6 }} aria-label={en ? 'Nodes generated each iteration' : 'Nodos generados en cada iteración'}>
          {genPer.map((v, i) => (
            <button
              type="button"
              key={i}
              title={`${en ? 'iteration' : 'iteración'} ${i + 1}: ${v} ${en ? 'nodes' : 'nodos'}`}
              aria-label={`${en ? 'Go to iteration' : 'Ir a la iteración'} ${i + 1}: ${v} ${en ? 'nodes' : 'nodos'}`}
              onClick={() => stepper.setStep(i)}
              style={{ flex: '1 1 0', minWidth: 0, maxWidth: 28, height: `${(v / Math.max(...genPer, 1)) * 100}%`, background: i === k ? VIZ(1) : `color-mix(in srgb, ${VIZ(1)} 35%, var(--viz-surface))`, cursor: 'pointer', borderRadius: 2, border: 0, padding: 0 }}
            />
          ))}
        </div>
        <div style={{ font: '400 0.72rem var(--font-sans)', color: 'var(--ink-3)', marginTop: 2 }}>{en ? 'nodes generated each iteration (select a bar to go there)' : 'nodos generados en cada iteración (pulsa una barra para ir a ella)'}</div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'expanded: $f \\le$ threshold' : 'expandido: $f \\le$ umbral', color: VIZ(1), kind: 'dot' },
            { label: en ? 'generated and pruned: $f >$ threshold' : 'generado y podado: $f >$ umbral', color: VIZ(2), kind: 'dash' },
            { label: en ? 'not generated this iteration' : 'no generado en esta iteración', color: 'var(--ink-3)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
