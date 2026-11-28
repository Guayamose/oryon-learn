import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { Widget, Segmented, Readout, Callout, RichText, Legend, Player, useStepper, useWidth, useNarrow, r2, VIZ } from '@/widgets/kit';
import { REL, twoPass, type SmallCsp, type TwoPassEvent } from './lib';

/*
  Interactivo 1 de m10-l10: dos pasadas sobre un árbol.
  Pregunta: ¿por qué un CSP con grafo en árbol se resuelve sin retroceder, y qué lo estropea?
  CSP de 8 variables con dominios en {1, 2, 3, 4} y restricciones binarias en las aristas de un árbol
  (se leen de arriba abajo: «X₁ |a−b|≥2 X₂» es |x₁ − x₂| ≥ 2). Pasada 1: consistencia de arco direccional
  a lo largo del orden elegido; pasada 2: asignación en ese orden con retroceso cronológico, valores de
  menor a mayor. Con el orden desde la raíz el teorema garantiza cero callejones sin salida; con el orden
  desde las hojas (anchura 2) o con una arista que cierra un ciclo, aparecen retrocesos.
  Datos: la instancia es fija (encontrada por búsqueda para que poda y retrocesos sean visibles); todo lo
  demás lo calcula twoPass (lib.ts) en vivo.
*/

const CSP: SmallCsp = {
  n: 8,
  domains: [[1, 2, 3, 4], [1, 2, 3, 4], [3, 4], [1, 2, 4], [2, 3, 4], [1, 2, 4], [1, 2, 3, 4], [1, 2, 3, 4]],
  cons: [
    { a: 0, b: 1, rel: 'far' },
    { a: 0, b: 2, rel: 'adj' },
    { a: 1, b: 3, rel: 'par' },
    { a: 1, b: 4, rel: 'gt' },
    { a: 2, b: 5, rel: 'sum5' },
    { a: 2, b: 6, rel: 'lt' },
    { a: 4, b: 7, rel: 'sum5' },
  ],
};
const EXTRA = { a: 3, b: 5, rel: 'gt' as const };
const ROOT_FIRST = [0, 1, 2, 3, 4, 5, 6, 7];
const LEAVES_FIRST = [7, 6, 5, 4, 3, 2, 1, 0];

// posiciones relativas (x en [0, 1], nivel)
const POS: [number, number][] = [
  [0.5, 0],
  [0.27, 1],
  [0.73, 1],
  [0.13, 2],
  [0.4, 2],
  [0.6, 2],
  [0.87, 2],
  [0.4, 3],
];
const sub = (i: number) => String.fromCharCode(0x2081 + i);
const name = (i: number) => `X${sub(i)}`;
const tex = (i: number) => `X_{${i + 1}}`;

type Mode = 'tree' | 'cycle';
type Ord = 'root' | 'leaves';

function describe(e: TwoPassEvent | undefined, phase: 1 | 2): string {
  if (!e) return '';
  switch (e.kind) {
    case 'revise': {
      const head = `Pasada 1. Se revisa $${tex(e.i)}$ contra $${tex(e.j)}$, que va después en el orden: `;
      return e.removed.length
        ? `${head}los valores ${e.removed.join(', ')} de $${tex(e.i)}$ no tienen ningún apoyo en $D(${tex(e.j)})$ y se eliminan.`
        : `${head}todos sus valores tienen apoyo; no se poda nada.`;
    }
    case 'wipe':
      return `El dominio de $${tex(e.i)}$ se ha vaciado: el problema no tiene solución.`;
    case 'try':
      return e.ok
        ? `Pasada 2. $${tex(e.x)} = ${e.v}$ es compatible con todos sus vecinos ya asignados.`
        : `Pasada 2. $${tex(e.x)} = ${e.v}$ choca con $${tex(e.blocker!)}$, ya asignada: se prueba el siguiente valor.`;
    case 'assign':
      return `Se fija $${tex(e.x)} = ${e.v}$.`;
    case 'deadend':
      return `**Callejón sin salida**: ningún valor de $${tex(e.x)}$ es compatible con lo asignado. Hay que retroceder.`;
    case 'back':
      return `Se retrocede a $${tex(e.x)}$ para probar su siguiente valor.`;
    case 'solved':
      return phase === 2 ? 'Todas las variables asignadas: solución encontrada.' : '';
    case 'unsat':
      return 'No hay solución.';
  }
}

function describeEn(e: TwoPassEvent | undefined, phase: 1 | 2): string {
  if (!e) return '';
  switch (e.kind) {
    case 'revise': {
      const head = `Pass 1. Revise $${tex(e.i)}$ against $${tex(e.j)}$, which appears later in the order: `;
      return e.removed.length
        ? `${head}the values ${e.removed.join(', ')} of $${tex(e.i)}$ have no support in $D(${tex(e.j)})$ and are removed.`
        : `${head}all its values have support; nothing is pruned.`;
    }
    case 'wipe':
      return `El dominio of $${tex(e.i)}$ is empty: the problem has no solution.`;
    case 'try':
      return e.ok
        ? `Pass 2. $${tex(e.x)} = ${e.v}$ is compatible with all already assigned neighbors.`
        : `Pass 2. $${tex(e.x)} = ${e.v}$ conflicts with $${tex(e.blocker!)}$, already assigned: try the next value.`;
    case 'assign':
      return `Assign $${tex(e.x)} = ${e.v}$.`;
    case 'deadend':
      return `**Callejón sin salida**: ningún valor of $${tex(e.x)}$ is compatible with the assignments. Backtrack.`;
    case 'back':
      return `Backtrack to $${tex(e.x)}$ to try its next value.`;
    case 'solved':
      return phase === 2 ? 'All variables assigned: solution found.' : '';
    case 'unsat':
      return 'No solution.';
  }
}

export default function TreeTwoPass({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [mode, setMode] = useState<Mode>('tree');
  const [ord, setOrd] = useState<Ord>('root');
  const [ref, width] = useWidth<HTMLDivElement>(640, 280);
  const narrow = useNarrow();

  const csp = useMemo<SmallCsp>(() => (mode === 'tree' ? CSP : { ...CSP, cons: [...CSP.cons, EXTRA] }), [mode]);
  const order = ord === 'root' ? ROOT_FIRST : LEAVES_FIRST;
  const res = useMemo(() => twoPass(csp, order), [csp, order]);
  const events = res.events;
  const st = useStepper(events.length, { interval: 650, startAtEnd: true });
  useEffect(() => {
    st.setPlaying(false);
    st.setStep(events.length - 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events]);
  const step = Math.min(st.step, events.length - 1);

  // estado tras los eventos 0..step
  const view = useMemo(() => {
    const prunedVals: Set<number>[] = csp.domains.map(() => new Set<number>());
    const tried: Set<number>[] = csp.domains.map(() => new Set<number>());
    const val: number[] = new Array(csp.n).fill(-1);
    let deadEnds = 0;
    let backs = 0;
    let lastRevise = -1;
    let phase: 1 | 2 = 1;
    for (let s = 0; s <= step; s++) {
      const e = events[s];
      if (e.kind === 'revise') {
        e.removed.forEach((v) => prunedVals[e.i].add(v));
        lastRevise = e.con;
      } else if (e.kind === 'try') {
        phase = 2;
        tried[e.x].add(e.v);
      } else if (e.kind === 'assign') val[e.x] = e.v;
      else if (e.kind === 'deadend') {
        deadEnds++;
        tried[e.x].clear();
        val[e.x] = -1;
      } else if (e.kind === 'back') {
        backs++;
        val[e.x] = -1;
      }
    }
    return { prunedVals, tried, val, deadEnds, backs, lastRevise, phase };
  }, [events, step, csp]);

  const cur = events[step];
  const active = new Set<number>();
  if (cur?.kind === 'revise') {
    active.add(cur.i);
    active.add(cur.j);
  } else if (cur && 'x' in cur) active.add(cur.x);

  // geometría
  const W = Math.max(300, width);
  const cell = narrow ? 13 : 16;
  const chipW = 4 * cell;
  const levelGap = narrow ? 78 : 84;
  const top = 26;
  const H = top + 3 * levelGap + 46;
  const P = (i: number): [number, number] => [r2(16 + POS[i][0] * (W - 32)), r2(top + POS[i][1] * levelGap)];

  const edgeEls: ReactElement[] = [];
  csp.cons.forEach((c, ci) => {
    const [x1, y1] = P(c.a);
    const [x2, y2] = P(c.b);
    const isExtra = ci >= CSP.cons.length;
    const hot = view.lastRevise === ci && cur?.kind === 'revise';
    const mx = r2((x1 + x2) / 2);
    const my = r2((y1 + y2) / 2);
    let d: string;
    if (isExtra) {
      const cy = r2(Math.max(y1, y2) + levelGap * 0.75);
      d = `M ${x1} ${r2(y1 + 18 + cell)} Q ${mx} ${cy} ${x2} ${r2(y2 + 18 + cell)}`;
    } else d = `M ${x1} ${r2(y1 + 17 + cell)} L ${x2} ${r2(y2 - 12)}`;
    edgeEls.push(
      <path key={`e${ci}`} d={d} fill="none" stroke={isExtra ? VIZ(8) : hot ? 'var(--accent)' : 'var(--ink-3)'} strokeWidth={hot ? 2.6 : 1.4} strokeDasharray={isExtra ? '5 4' : undefined} />,
    );
    const lx = isExtra ? mx : mx;
    const ly = isExtra ? r2((2 * (Math.max(y1, y2) + 18 + cell) + 2 * (Math.max(y1, y2) + levelGap * 0.75)) / 4 + 4) : my;
    const lab = REL[c.rel].label;
    edgeEls.push(
      <text key={`l${ci}`} x={lx} y={r2(ly + 3)} textAnchor="middle" style={{ font: `600 ${narrow ? 9 : 10.5}px var(--font-sans)`, fill: isExtra ? VIZ(8) : 'var(--ink-2)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 4 }}>
        {lab}
      </text>,
    );
  });

  const nodeEls = Array.from({ length: csp.n }, (_, i) => {
    const [x, y] = P(i);
    const pos = order.indexOf(i);
    const isActive = active.has(i);
    return (
      <g key={`n${i}`}>
        <circle cx={x} cy={y} r={12} fill={view.val[i] >= 0 ? `color-mix(in srgb, ${VIZ(1)} 30%, var(--viz-surface))` : 'var(--viz-surface)'} stroke={isActive ? 'var(--accent)' : VIZ(1)} strokeWidth={isActive ? 2.8 : 1.5} />
        <text x={x} y={r2(y + 4)} textAnchor="middle" style={{ font: `650 ${narrow ? 10 : 11}px var(--font-sans)`, fill: 'var(--ink)' }}>
          {name(i)}
        </text>
        <text x={r2(x + 15)} y={r2(y - 9)} style={{ font: `500 9px var(--font-sans)`, fill: 'var(--ink-3)' }}>
          {pos + 1}
        </text>
        {[1, 2, 3, 4].map((v, k) => {
          const inDom = csp.domains[i].includes(v);
          const pr = view.prunedVals[i].has(v);
          const assigned = view.val[i] === v;
          const triedBad = view.tried[i].has(v) && !assigned;
          const cx = r2(x - chipW / 2 + k * cell);
          const cy = r2(y + 15);
          const fill = assigned ? 'var(--accent)' : !inDom ? 'transparent' : pr ? `color-mix(in srgb, ${VIZ(8)} 22%, var(--viz-surface))` : 'var(--viz-surface)';
          return (
            <g key={v} opacity={inDom ? 1 : 0.4}>
              <rect x={cx} y={cy} width={cell - 1} height={cell - 1} rx={2} fill={fill} stroke={inDom ? 'var(--ink-3)' : 'var(--viz-grid)'} strokeWidth={0.8} strokeDasharray={inDom ? undefined : '2 2'} />
              <text x={r2(cx + (cell - 1) / 2)} y={r2(cy + cell - 4)} textAnchor="middle" style={{ font: `600 ${narrow ? 9 : 10}px var(--font-sans)`, fill: assigned ? 'var(--viz-surface)' : inDom && !pr ? (triedBad ? 'var(--ink-3)' : 'var(--ink)') : 'var(--ink-3)' }}>
                {v}
              </text>
              {inDom && pr && <line x1={r2(cx + 2)} y1={r2(cy + cell - 3)} x2={r2(cx + cell - 3)} y2={r2(cy + 2)} stroke={VIZ(8)} strokeWidth={1.6} />}
            </g>
          );
        })}
      </g>
    );
  });

  const last = events[events.length - 1];
  const finished = step === events.length - 1;
  const verdict =
    mode === 'tree' && ord === 'root'
      ? tr("Árbol con el orden desde la raíz: anchura 1, el teorema garantiza cero callejones sin salida.", "Tree with root-first order: width 1, the theorem guarantees zero dead ends.")
      : ord === 'leaves'
        ? tr("Orden desde las hojas: cada padre tiene dos vecinos anteriores (anchura 2) y la consistencia de arco ya no basta.", "Leaf-first order: each parent has two earlier neighbors (width 2), so arc consistency no longer suffices.")
        : tr("La arista roja cierra un ciclo: $X_6$ tiene ahora dos vecinos anteriores, $X_3$ y $X_4$ (anchura 2), y la consistencia direccional ya no basta.", "The red edge closes a cycle: $X_6$ now has two earlier neighbors, $X_3$ and $X_4$ (width 2), so directional consistency no longer suffices.");

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setMode('tree');
        setOrd('root');
      }}
      hint={tr("Reproduce las dos pasadas. Después cambia el orden o añade la arista que cierra un ciclo y vuelve a reproducir.", "Play both passes. Then change the order or add the edge closing a cycle and play again.")}
      controls={
        <>
          <Segmented<Mode>
            label={tr("Grafo", "Graph")}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'tree', label: tr("Árbol", "Tree") },
              { value: 'cycle', label: tr("Árbol + arista X₄ > X₆", "Tree + edge X₄ > X₆") },
            ]}
          />
          <Segmented<Ord>
            label={tr("Orden de las variables", "Variable order")}
            value={ord}
            onChange={setOrd}
            options={[
              { value: 'root', label: tr("Desde la raíz", "Root first") },
              { value: 'leaves', label: tr("Desde las hojas", "Leaves first") },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Anchura del orden", "Order width")} value={String(res.width)} />
          <Readout label={tr("Valores podados en la pasada 1", "Values pruned in pass 1")} value={String(res.pruned)} />
          <Readout label={tr("Callejones sin salida hasta este paso", "Dead ends up to this step")} value={(locale === 'en' ? `${view.deadEnds} (of ${res.deadEnds} total)` : `${view.deadEnds} (de ${res.deadEnds} en total)`)} emphasis />
          <Readout label={tr("Comprobaciones de restricciones en la pasada 2", "Constraint checks in pass 2")} value={String(res.checks)} />
          <Callout tone={finished ? (res.deadEnds === 0 ? 'good' : 'warn') : cur?.kind === 'deadend' ? 'warn' : 'info'}>
            <RichText text={finished && last?.kind === 'solved' ? (locale === 'en' ? `${verdict} Solution with ${res.deadEnds} dead ends.` : `${verdict} Solución con ${res.deadEnds} callejones sin salida.`) : locale === 'en' ? describeEn(cur, view.phase) : describe(cur, view.phase)} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }} role="img" aria-label={tr("Árbol de restricciones con los dominios de cada variable", "Constraint tree with each variable’s domain")}>
          {edgeEls}
          {nodeEls}
        </svg>
        <Player locale={locale} stepper={st} label={(k) => (locale === 'en' ? `step ${k + 1} / ${events.length}${view.phase === 1 ? ' · pass 1' : ' · pass 2'}` : `paso ${k + 1} / ${events.length}${view.phase === 1 ? ' · pasada 1' : ' · pasada 2'}`)} />
        <div style={{ marginTop: '0.4rem' }}>
          <Legend
            items={[
              { label: tr("valor podado por la consistencia direccional", "value pruned by directional consistency"), color: VIZ(8), kind: 'area' },
              { label: tr("valor asignado", "assigned value"), color: 'var(--accent)', kind: 'area' },
              { label: tr("restricción que cierra el ciclo", "constraint closing the cycle"), color: VIZ(8), kind: 'dash' },
              { label: tr("etiqueta de una arista: a es la variable de arriba y b la de abajo", "edge label: a is the upper variable and b the lower"), color: 'var(--ink-2)', kind: 'line' },
              { label: tr("el número pequeño junto a cada variable es su posición en el orden", "the small number beside each variable is its position in the order"), color: 'var(--ink-3)', kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
