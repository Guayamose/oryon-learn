import { useEffect, useId, useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Toggle, Segmented, Readout, Callout, RichText, Player, useStepper, useWidth, r2 } from '@/widgets/kit';
import { TVARS, TCOLOR, bit, popcount, maskText, buildCfg, iterate, type CfgOptions, type Mask } from './lib';

/*
  Interactivo 2 de m01-l07: iteración de Kleene sobre un grafo de flujo.
  Pregunta: ¿por qué un análisis de flujo de datos termina, y qué solución calcula?
  Un programa de 8 nodos con una fuente no confiable (input) y un sumidero (db.execute). El estado del análisis asigna a
  cada nodo el conjunto de variables contaminadas a su salida. La iteración X₀ = ⊥, X₁ = F(X₀), ... se reproduce paso
  a paso; a la derecha, el diagrama de Hasse de los subconjuntos de {u, t, q, n} muestra la trayectoria del nodo
  seleccionado, que sube por el retículo hasta estabilizarse. Bucle, saneador, orden de las sentencias, punto de
  partida (⊥ o ⊤) y una función de transferencia no monótona cambian el punto fijo, o impiden que exista el límite.
*/

const OPT0: CfgOptions = { loop: true, sanitizer: false, swap: false, nonMonotone: false };
const FULL = (1 << TVARS.length) - 1;

/** subconjuntos de cada rango del retículo, en orden estable */
const RANKS: Mask[][] = [0, 1, 2, 3, 4].map((r) =>
  Array.from({ length: 16 }, (_, m) => m)
    .filter((m) => popcount(m) === r)
    .sort((a, b) => {
      // orden lexicográfico por los índices de sus elementos: ut, uq, un, tq, tn, qn
      const ea = TVARS.map((_, i) => i).filter((i) => a & (1 << i));
      const eb = TVARS.map((_, i) => i).filter((i) => b & (1 << i));
      for (let i = 0; i < ea.length; i++) if (ea[i] !== eb[i]) return ea[i] - eb[i];
      return 0;
    }),
);

function Chips({ m, x, y, size = 15 }: { m: Mask; x: number; y: number; size?: number }) {
  return (
    <g transform={`translate(${r2(x)}, ${r2(y)})`}>
      {TVARS.map((v, i) => {
        const on = (m & bit(v)) !== 0;
        return (
          <g key={v} transform={`translate(${i * (size + 3)}, 0)`}>
            <rect width={size} height={size} rx={3.5} fill={on ? TCOLOR[v] : 'none'} stroke={on ? TCOLOR[v] : 'var(--line-strong)'} strokeWidth={1.2} />
            <text x={r2(size / 2)} y={r2(size / 2 + 4)} textAnchor="middle" style={{ font: `700 ${size < 15 ? 9.5 : 10.5}px var(--font-mono)`, fill: on ? 'var(--surface)' : 'var(--ink-3)' }}>
              {v}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export default function KleeneIterationCFG({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [opts, setOpts] = useState<CfgOptions>(OPT0);
  const [fromTop, setFromTop] = useState(false);
  const [sel, setSel] = useState(3);
  const [boxRef, W] = useWidth<HTMLDivElement>(720);
  const uid = useId().replace(/:/g, '');

  const cfg = useMemo(() => buildCfg(opts), [opts]);
  const it = useMemo(() => iterate(cfg, fromTop), [cfg, fromTop]);
  const stepper = useStepper(it.states.length, { interval: 700, startAtEnd: true });
  const key = `${opts.loop}${opts.sanitizer}${opts.swap}${opts.nonMonotone}${fromTop}`;
  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(it.states.length - 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const k = Math.min(stepper.step, it.states.length - 1);
  const X = it.states[k];
  const prev = k > 0 ? it.states[k - 1] : null;
  const bits = X.reduce((s, m) => s + popcount(m), 0);
  const height = cfg.stmts.length * TVARS.length;
  const sinkIn = X[7];
  const sinkTainted = (sinkIn & bit('q')) !== 0;
  const isFixed = it.stableAt !== null && k >= it.stableAt;
  const traj = it.states.slice(0, k + 1).map((s) => s[sel]);

  const stacked = W < 640;
  const colW = stacked ? W : Math.floor((W - 16) / 2);

  /* ---------------- grafo de flujo ---------------- */
  const cw = colW;
  const L = 30;
  const Rm = 30;
  const bh = 30;
  const gap = 15;
  const top = 10;
  const bx = L;
  const bwid = Math.max(220, cw - L - Rm);
  const cH = top + cfg.stmts.length * (bh + gap) + 4;
  const yTop = (i: number) => top + i * (bh + gap);
  const yMid = (i: number) => yTop(i) + bh / 2;
  const chipSize = 15;
  const chipsW = TVARS.length * (chipSize + 3) - 3;
  const right = bx + bwid;

  const seqEdges = cfg.edges.filter(([a, b]) => b === a + 1);
  const hasBack = cfg.edges.some(([a, b]) => a === 6 && b === 3);
  const markerId = `arr-${uid}`;

  /* ---------------- diagrama de Hasse ---------------- */
  const hw = colW;
  const hTop = 16;
  const rankGap = stacked ? 56 : 66;
  const nodeW = Math.min(56, Math.floor((hw - 10) / 6) - 6);
  const nodeH = 22;
  const hH = hTop + 4 * rankGap + nodeH + 50;
  const pos = new Map<Mask, [number, number]>();
  RANKS.forEach((ms, r) => {
    ms.forEach((m, i) => {
      const x = (hw * (i + 0.5)) / ms.length;
      const y = hTop + (4 - r) * rankGap + nodeH / 2;
      pos.set(m, [r2(x), r2(y)]);
    });
  });
  const hasseEdges: [Mask, Mask][] = [];
  for (let m = 0; m < 16; m++) for (let i = 0; i < 4; i++) if (!(m & (1 << i))) hasseEdges.push([m, m | (1 << i)]);
  const visited = new Set(traj);
  const cur = traj[traj.length - 1];
  const moves: { a: Mask; b: Mask; up: boolean }[] = [];
  for (let i = 1; i < traj.length; i++) if (traj[i] !== traj[i - 1]) moves.push({ a: traj[i - 1], b: traj[i], up: (traj[i] & traj[i - 1]) === traj[i - 1] });
  const C_UP = 'var(--viz-1)';
  const C_DOWN = 'var(--viz-5)';

  const toggle = (patch: Partial<CfgOptions>) => setOpts({ ...opts, ...patch });

  return (
    <Widget
      locale={locale}
      layout="bottom"
      hint={en ? 'Play the iteration or drag the timeline. Select a graph node to follow its set in the lattice.' : 'Reproduce la iteración o arrastra la línea de tiempo. Pulsa un nodo del grafo para seguir su conjunto en el retículo.'}
      onReset={() => {
        setOpts(OPT0);
        setFromTop(false);
        setSel(3);
      }}
      controls={
        <>
          <Toggle label={en ? 'Loop (edge 7 → 4)' : 'Bucle (arista 7 → 4)'} checked={opts.loop} onChange={(v) => toggle({ loop: v })} color="var(--ink-2)" />
          <Toggle label={en ? 'Sanitizer: t = escape(u)' : 'Saneador: t = escape(u)'} checked={opts.sanitizer} onChange={(v) => toggle({ sanitizer: v })} color={TCOLOR.t} />
          <Toggle label={en ? 'Swap lines 5 and 6' : 'Intercambiar las líneas 5 y 6'} checked={opts.swap} onChange={(v) => toggle({ swap: v })} color="var(--ink-2)" />
          <Toggle label={en ? 'Non-monotone transfer at q = q + t' : 'Transferencia no monótona en q = q + t'} checked={opts.nonMonotone} onChange={(v) => toggle({ nonMonotone: v })} color="var(--viz-8)" />
          <Segmented
            label={en ? 'Starting point' : 'Punto de partida'}
            value={fromTop ? 'top' : 'bot'}
            onChange={(v) => setFromTop(v === 'top')}
            options={[
              { value: 'bot', label: en ? '$\\bot$: nothing tainted' : '$\\bot$: nada contaminado' },
              { value: 'top', label: en ? '$\\top$: everything tainted' : '$\\top$: todo contaminado' },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? `node ${sel + 1} after ${k} steps` : `nodo ${sel + 1} tras ${k} pasos`} value={maskText(X[sel])} emphasis />
          <Readout label={en ? 'tainted bits' : 'bits contaminados'} value={`${bits} ${en ? 'of' : 'de'} ${height}`} />
          <Readout
            label={en ? 'stabilizes in' : 'estabiliza en'}
            value={it.stableAt !== null ? `${it.stableAt} ${en ? 'steps' : 'pasos'}` : it.cycle ? (en ? `never (cycle of period ${it.cycle.period})` : `nunca (ciclo de periodo ${it.cycle.period})`) : en ? 'over 40' : 'más de 40'}
            color={it.stableAt === null ? 'var(--danger-ink)' : undefined}
          />
          <Readout label={en ? 'q tainted at sink' : 'q contaminada en el sumidero'} value={sinkTainted ? (en ? 'yes: alarm' : 'sí: alarma') : 'no'} color={sinkTainted ? 'var(--viz-8)' : 'var(--viz-3)'} />
        </>
      }
    >
      <div ref={boxRef} style={{ width: '100%' }}>
        <div style={{ display: 'grid', gridTemplateColumns: stacked ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: 16 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginBottom: 2 }}>{en ? 'Control-flow graph: tainted variables at each node’s output' : 'Grafo de flujo: variables contaminadas a la salida de cada nodo'}</div>
            <svg width={cw} height={cH} role="img" aria-label={en ? 'Program control-flow graph with the tainted variable set at each node' : 'Grafo de flujo de control del programa con el conjunto de variables contaminadas en cada nodo'} style={{ display: 'block' }}>
              <defs>
                <marker id={markerId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--ink-3)" />
                </marker>
              </defs>
              {seqEdges.map(([a, b]) => (
                <line key={`s${a}`} x1={bx + 40} y1={yTop(a) + bh} x2={bx + 40} y2={yTop(b) - 1.5} stroke="var(--ink-3)" strokeWidth={1.4} markerEnd={`url(#${markerId})`} />
              ))}
              {hasBack && (
                <path
                  d={`M ${bx} ${yMid(6)} H ${12} V ${yMid(3)} H ${bx - 1.5}`}
                  fill="none"
                  stroke="var(--ink-2)"
                  strokeWidth={1.6}
                  strokeDasharray="5 3"
                  markerEnd={`url(#${markerId})`}
                />
              )}
              <path d={`M ${right} ${yMid(3)} H ${cw - 10} V ${yMid(7)} H ${right + 1.5}`} fill="none" stroke="var(--ink-3)" strokeWidth={1.4} markerEnd={`url(#${markerId})`} />
              {cfg.stmts.map((s, i) => {
                const changed = prev !== null && prev[i] !== X[i];
                const isSel = i === sel;
                const kind = s.kind;
                const accent = kind === 'source' ? 'var(--viz-8)' : kind === 'sanitize' ? 'var(--viz-3)' : kind === 'xor' ? 'var(--viz-8)' : i === 7 ? 'var(--viz-7)' : null;
                return (
                  <g
                    key={i}
                    role="button"
                    tabIndex={0}
                    aria-label={en ? `Node ${i + 1}: ${s.code}. Tainted: ${maskText(X[i])}` : `Nodo ${i + 1}: ${s.code}. Contaminadas: ${maskText(X[i])}`}
                    onClick={() => setSel(i)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSel(i);
                      }
                    }}
                    style={{ cursor: 'pointer', outline: 'none' }}
                  >
                    <rect
                      x={bx}
                      y={yTop(i)}
                      width={bwid}
                      height={bh}
                      rx={7}
                      fill={changed ? 'color-mix(in srgb, var(--accent) 16%, var(--surface))' : 'var(--surface)'}
                      stroke={isSel ? 'var(--ink)' : changed ? 'var(--accent)' : 'var(--line-strong)'}
                      strokeWidth={isSel ? 2.4 : changed ? 2 : 1.2}
                    />
                    {accent && <rect x={bx} y={yTop(i)} width={5} height={bh} rx={2} fill={accent} />}
                    <text x={bx + 13} y={yMid(i) + 4} style={{ font: '650 10.5px var(--font-sans)', fill: 'var(--ink-3)' }}>
                      {i + 1}
                    </text>
                    <text x={bx + 27} y={yMid(i) + 4.5} style={{ font: '12.5px var(--font-mono)', fill: 'var(--ink)' }}>
                      {s.code}
                    </text>
                    <Chips m={X[i]} x={right - chipsW - 7} y={yMid(i) - chipSize / 2} size={chipSize} />
                  </g>
                );
              })}
            </svg>
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-3)', marginBottom: 2 }}>
              {en ? 'Subset lattice of' : 'Retículo de subconjuntos de'} {'{u, t, q, n}'}: {en ? 'path of node' : 'trayectoria del nodo'} {sel + 1}
            </div>
            <svg width={hw} height={hH} role="img" aria-label={en ? `Hasse diagram with the path of node ${sel + 1}: ${traj.map(maskText).join(', ')}` : `Diagrama de Hasse con la trayectoria del nodo ${sel + 1}: ${traj.map(maskText).join(', ')}`} style={{ display: 'block' }}>
              {hasseEdges.map(([a, b]) => {
                const [x1, y1] = pos.get(a)!;
                const [x2, y2] = pos.get(b)!;
                return <line key={`h${a}-${b}`} x1={x1} y1={y1 - nodeH / 2} x2={x2} y2={y2 + nodeH / 2} stroke="var(--line-strong)" strokeWidth={1} opacity={0.7} />;
              })}
              {moves.map((mv, i) => {
                const [x1, y1] = pos.get(mv.a)!;
                const [x2, y2] = pos.get(mv.b)!;
                const dy = mv.up ? -1 : 1;
                return (
                  <line
                    key={`m${i}`}
                    x1={x1}
                    y1={r2(y1 + (dy * nodeH) / 2)}
                    x2={x2}
                    y2={r2(y2 - (dy * nodeH) / 2)}
                    stroke={mv.up ? C_UP : C_DOWN}
                    strokeWidth={3.2}
                    strokeLinecap="round"
                    opacity={0.85}
                  />
                );
              })}
              {Array.from(pos.entries()).map(([m, [x, y]]) => {
                const v = visited.has(m);
                const isCur = m === cur;
                const label = m === 0 ? '∅' : TVARS.filter((t) => m & bit(t));
                return (
                  <g key={`p${m}`}>
                    {isCur && <rect x={r2(x - nodeW / 2 - 4)} y={r2(y - nodeH / 2 - 4)} width={nodeW + 8} height={nodeH + 8} rx={9} fill="none" stroke="var(--ink)" strokeWidth={2.2} />}
                    <rect
                      x={r2(x - nodeW / 2)}
                      y={r2(y - nodeH / 2)}
                      width={nodeW}
                      height={nodeH}
                      rx={6}
                      fill={v ? 'color-mix(in srgb, var(--viz-1) 18%, var(--surface))' : 'var(--surface)'}
                      stroke={v ? 'var(--viz-1)' : 'var(--line-strong)'}
                      strokeWidth={v ? 1.6 : 1}
                    />
                    <text x={x} y={r2(y + 4.5)} textAnchor="middle" style={{ font: '700 12px var(--font-mono)' }}>
                      {typeof label === 'string' ? (
                        <tspan fill="var(--ink-2)">{label}</tspan>
                      ) : (
                        label.map((t) => (
                          <tspan key={t} fill={TCOLOR[t]}>
                            {t}
                          </tspan>
                        ))
                      )}
                    </text>
                  </g>
                );
              })}
              <text x={4} y={r2(hTop + 4 * rankGap + nodeH + 22)} style={{ font: '11px var(--font-sans)', fill: 'var(--ink-3)' }}>
                {en ? '⊥ = ∅ below, ⊤ above; each edge adds one variable' : '⊥ = ∅ abajo, ⊤ arriba; cada arista añade una variable'}
              </text>
              <g transform={`translate(4, ${r2(hTop + 4 * rankGap + nodeH + 38)})`} style={{ font: '11px var(--font-sans)', fill: 'var(--ink-3)' }}>
                <line x1={0} y1={0} x2={18} y2={0} stroke={C_UP} strokeWidth={3.2} strokeLinecap="round" />
                <text x={24} y={4}>{en ? 'path rises' : 'la trayectoria sube'}</text>
                <line x1={136} y1={0} x2={154} y2={0} stroke={C_DOWN} strokeWidth={3.2} strokeLinecap="round" />
                <text x={160} y={4}>{en ? 'falls' : 'baja'}</text>
              </g>
            </svg>
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <Player
          locale={locale}
          stepper={stepper}
          label={(s) => (s === 0 ? `X0 = ${fromTop ? '⊤' : '⊥'}` : `X${s} = F(X${s - 1})`)}
        />
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        {it.stableAt === null ? (
          <Callout tone="warn">
            <RichText
              text={en ? `The exclusive-or transfer function is not monotone: two tainted inputs give a clean output. The path rises and falls through the lattice and the state repeats every ${it.cycle?.period ?? '?'} steps: the iteration does not terminate.` : `La función de transferencia «o exclusivo» no es monótona: dos entradas contaminadas dan una salida limpia. La trayectoria sube y baja por el retículo y el estado se repite cada ${it.cycle?.period ?? '?'} pasos: la iteración no termina.`}
            />
          </Callout>
        ) : isFixed ? (
          <Callout tone={fromTop ? 'info' : 'good'}>
            <RichText
              text={
                en ? (fromTop
                  ? `From $\\top$ the iteration descends to the **greatest** fixed point. Compare it with the least: ${opts.loop ? 'here $n$ remains “tainted” through circular reasoning ($n = n + 1$ inside the loop)' : 'here they coincide, because without a loop there is no circular reasoning'}${opts.sanitizer && opts.loop ? ', and so does $q$: the analysis would raise a false alarm at db.execute(q)' : ''}.`
                  : `Fixed point: $F(X_{${it.stableAt}}) = X_{${it.stableAt}}$ after ${it.stableAt} steps, well below the bound ${height} (the lattice height). This is the **least** fixed point: what can be justified from the source.`) : fromTop
                  ? `Desde $\\top$ la iteración baja hasta el **mayor** punto fijo. Compáralo con el menor: aquí ${
                      opts.loop ? 'la variable $n$ queda «contaminada» por un razonamiento circular ($n = n + 1$ dentro del bucle)' : 'coinciden, porque sin bucle no hay razonamientos circulares'
                    }${opts.sanitizer && opts.loop ? ', y $q$ también: el análisis daría una falsa alarma en db.execute(q)' : ''}.`
                  : `Punto fijo: $F(X_{${it.stableAt}}) = X_{${it.stableAt}}$ tras ${it.stableAt} pasos, muy por debajo de la cota ${height} (altura del retículo). Es el **menor** punto fijo: lo que se puede justificar desde la fuente.`
              }
            />
          </Callout>
        ) : (
          <Callout tone="info">
            <RichText text={en ? `Step ${k}: each application of $F$ recalculates all nodes from the previous state. The highlighted nodes have just changed.` : `Paso ${k}: cada aplicación de $F$ recalcula todos los nodos a partir del estado anterior. Los nodos resaltados acaban de cambiar.`} />
          </Callout>
        )}
      </div>
    </Widget>
  );
}
